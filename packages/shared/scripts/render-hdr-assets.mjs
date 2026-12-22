#!/usr/bin/env node
/**
 * Generates compatibility-first 10-bit ISO 21496-1 Gain-Map HDR AVIF assets
 * (SDR sRGB base + Rec.2020 SMPTE ST 2084 PQ alternate + embedded gain map +
 * 10-bit alpha channel) for:
 *   1. Molecule layers:               packages/web/public/assets/hdr/molecules/<slug>.avif
 *   2. Substance illustration layers: packages/web/public/assets/hdr/holograms/<slug>.avif
 *
 * Follows the compatibility-first Gain-Map AVIF workflow from:
 *   https://ics.media/en/entry/251024/
 *
 * Requires `avifenc` and `avifgainmaputil` (libavif >= 1.1).
 */
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import zlib from "node:zlib";

const execFileAsync = promisify(execFile);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const monorepoRoot = path.resolve(__dirname, "../../..");
const sharedRoot = path.resolve(__dirname, "..");
const webPublicAssets = path.join(monorepoRoot, "packages/web/public/assets");

const OUT_SIZE = 512;
const SDR_WHITE_NITS = 203.0;
const CONCURRENCY = 2;

const GROUP_HEX = {
  stimulant: "#f47a42",
  empathogen: "#f9ba3f",
  psychedelic: "#99c659",
  dissociative: "#63addd",
  depressant: "#898cc8",
  opioid: "#b881b9",
  cannabinoid: "#dd568c",
  antidepressant: "#7d8bbd",
  unknown: "#a855f7",
};

const GROUP_OVERRIDES = {
  cannabis: "cannabinoid",
  mdma: "empathogen",
  opioids: "opioid",
  tramadol: "opioid",
};

/* ---------- Minimal zero-dependency 8-bit PNG reader & 16-bit PNG writer ---------- */

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(typeBuf, dataBuf) {
  let c = 0xffffffff;
  for (let i = 0; i < typeBuf.length; i++) {
    c = CRC_TABLE[(c ^ typeBuf[i]) & 0xff] ^ (c >>> 8);
  }
  for (let i = 0; i < dataBuf.length; i++) {
    c = CRC_TABLE[(c ^ dataBuf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function readPngAlpha(filePath) {
  const buf = fs.readFileSync(filePath);
  if (!buf.subarray(0, 8).equals(PNG_SIG)) {
    throw new Error(`Invalid PNG signature: ${filePath}`);
  }
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  const idatChunks = [];

  let pos = 8;
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.subarray(pos + 4, pos + 8).toString("ascii");
    const data = buf.subarray(pos + 8, pos + 8 + len);
    pos += 12 + len;
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === "IDAT") {
      idatChunks.push(data);
    } else if (type === "IEND") {
      break;
    }
  }

  if (bitDepth !== 8 || interlace !== 0 || (colorType !== 6 && colorType !== 4)) {
    throw new Error(
      `Unsupported PNG format in ${filePath}: bitDepth=${bitDepth}, colorType=${colorType}, interlace=${interlace}`
    );
  }

  const bpp = colorType === 6 ? 4 : 2;
  const stride = width * bpp;
  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const recon = new Uint8Array(height * stride);

  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const rowIn = y * (stride + 1) + 1;
    const rowOut = y * stride;
    const prevOut = (y - 1) * stride;
    for (let i = 0; i < stride; i++) {
      const x = raw[rowIn + i];
      const a = i >= bpp ? recon[rowOut + i - bpp] : 0;
      const b = y > 0 ? recon[prevOut + i] : 0;
      const c = y > 0 && i >= bpp ? recon[prevOut + i - bpp] : 0;
      let val = x;
      if (filter === 1) val = (x + a) & 0xff;
      else if (filter === 2) val = (x + b) & 0xff;
      else if (filter === 3) val = (x + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) val = (x + paethPredictor(a, b, c)) & 0xff;
      recon[rowOut + i] = val;
    }
  }

  const alphaOffset = bpp - 1;
  const alpha = new Float32Array(width * height);
  for (let p = 0; p < width * height; p++) {
    alpha[p] = recon[p * bpp + alphaOffset] / 255;
  }
  return { width, height, alpha };
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const out = Buffer.allocUnsafe(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  typeBuf.copy(out, 4);
  data.copy(out, 8);
  out.writeUInt32BE(crc32(typeBuf, data), 8 + data.length);
  return out;
}

/**
 * Writes an unpremultiplied 16-bit RGBA PNG (`width × height`) from normalized
 * `[0, 1]` Float32Arrays `(r, g, b, a)`.
 */
function writePng16Rgba(filePath, width, height, r, g, b, a) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 16; // bit depth 16
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const rowBytes = 1 + width * 8;
  const raw = Buffer.allocUnsafe(height * rowBytes);
  const toU16 = (v) => {
    const clamped = v <= 0 ? 0 : v >= 1 ? 1 : v;
    return Math.round(clamped * 65535);
  };

  for (let y = 0; y < height; y++) {
    const rowStart = y * rowBytes;
    raw[rowStart] = 0; // filter: None
    let offset = rowStart + 1;
    const base = y * width;
    for (let x = 0; x < width; x++) {
      const idx = base + x;
      raw.writeUInt16BE(toU16(r[idx]), offset);
      raw.writeUInt16BE(toU16(g[idx]), offset + 2);
      raw.writeUInt16BE(toU16(b[idx]), offset + 4);
      raw.writeUInt16BE(toU16(a[idx]), offset + 6);
      offset += 8;
    }
  }

  const compressed = zlib.deflateSync(raw, { level: 3 });
  const png = Buffer.concat([
    PNG_SIG,
    makeChunk("IHDR", ihdr),
    makeChunk("IDAT", compressed),
    makeChunk("IEND", Buffer.alloc(0)),
  ]);
  fs.writeFileSync(filePath, png);
}

/* ---------- Resampling, separable Gaussian blur & HDR color science ---------- */

function downsampleArea(src, srcW, srcH, dstW, dstH) {
  const dst = new Float32Array(dstW * dstH);
  const scaleX = srcW / dstW;
  const scaleY = srcH / dstH;
  for (let y = 0; y < dstH; y++) {
    const sy0 = Math.floor(y * scaleY);
    const sy1 = Math.min(srcH, Math.ceil((y + 1) * scaleY));
    for (let x = 0; x < dstW; x++) {
      const sx0 = Math.floor(x * scaleX);
      const sx1 = Math.min(srcW, Math.ceil((x + 1) * scaleX));
      let sum = 0;
      let count = 0;
      for (let sy = sy0; sy < sy1; sy++) {
        const row = sy * srcW;
        for (let sx = sx0; sx < sx1; sx++) {
          sum += src[row + sx];
          count++;
        }
      }
      dst[y * dstW + x] = count > 0 ? sum / count : 0;
    }
  }
  return dst;
}

function gaussianBlur(src, width, height, sigma) {
  const radius = Math.max(1, Math.ceil(sigma * 3));
  const kernel = new Float32Array(radius * 2 + 1);
  let sum = 0;
  for (let i = -radius; i <= radius; i++) {
    const w = Math.exp(-(i * i) / (2 * sigma * sigma));
    kernel[i + radius] = w;
    sum += w;
  }
  for (let i = 0; i < kernel.length; i++) kernel[i] /= sum;

  const tmp = new Float32Array(width * height);
  const dst = new Float32Array(width * height);

  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      let acc = 0;
      for (let k = -radius; k <= radius; k++) {
        const sx = x + k < 0 ? 0 : x + k >= width ? width - 1 : x + k;
        acc += src[row + sx] * kernel[k + radius];
      }
      tmp[row + x] = acc;
    }
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let acc = 0;
      for (let k = -radius; k <= radius; k++) {
        const sy = y + k < 0 ? 0 : y + k >= height ? height - 1 : y + k;
        acc += tmp[sy * width + x] * kernel[k + radius];
      }
      dst[y * width + x] = acc;
    }
  }
  return dst;
}

function clamp(v, lo = 0, hi = 1) {
  return v < lo ? lo : v > hi ? hi : v;
}

function hexToRgb(hex) {
  const clean = hex.replace(/^#/, "");
  const n = Number.parseInt(clean, 16);
  return [((n >> 16) & 0xff) / 255, ((n >> 8) & 0xff) / 255, (n & 0xff) / 255];
}

function srgbToLinear(c) {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function linearToSrgb(c) {
  const v = clamp(c, 0, 1);
  return v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
}

/** Linear Rec.709 / sRGB (D65) -> Linear Rec.2020 (D65), ITU-R BT.2087. */
function linearSrgbToRec2020(r, g, b) {
  return [
    0.6274039 * r + 0.3292830 * g + 0.0433131 * b,
    0.0690973 * r + 0.9195404 * g + 0.0113623 * b,
    0.0163914 * r + 0.0880133 * g + 0.8955953 * b,
  ];
}

/**
 * SMPTE ST 2084 (PQ) OETF encoding from linear light expressed in multiples
 * of ITU-R BT.2408 SDR reference white (1.0 = 203 cd/m²).
 */
function linearSdrMultipleToPq(linearMultiple) {
  const nits = clamp(linearMultiple * SDR_WHITE_NITS, 0, 10000);
  if (nits <= 0) return 0;
  const y = nits / 10000;
  const m1 = 2610 / 16384;
  const m2 = (2523 / 4096) * 128;
  const c1 = 3424 / 4096;
  const c2 = (2413 / 4096) * 32;
  const c3 = (2392 / 4096) * 32;
  const ym1 = Math.pow(y, m1);
  return Math.pow((c1 + c2 * ym1) / (1 + c3 * ym1), m2);
}

/* ---------- Prismatic foil field matching substance-card.css & HologramVisuals ---------- */

const BASE_FOIL_STOPS = [
  [0.0, hexToRgb("#22d3ee")],
  [0.12, hexToRgb("#38bdf8")],
  [0.24, hexToRgb("#a855f7")],
  [0.36, hexToRgb("#ec4899")],
  [0.46, hexToRgb("#fb7185")],
  [0.57, hexToRgb("#facc15")],
  [0.69, hexToRgb("#34d399")],
  [0.80, hexToRgb("#22d3ee")],
  [0.91, hexToRgb("#818cf8")],
  [1.0, hexToRgb("#f472b6")],
];

const SWEEP_STOPS = [
  [0.0, hexToRgb("#22d3ee")],
  [0.17, hexToRgb("#c084fc")],
  [0.33, hexToRgb("#f472b6")],
  [0.50, hexToRgb("#facc15")],
  [0.67, hexToRgb("#34d399")],
  [0.83, hexToRgb("#38bdf8")],
  [1.0, hexToRgb("#22d3ee")],
];

function lerpRgb(a, b, t) {
  const u = 1 - t;
  return [a[0] * u + b[0] * t, a[1] * u + b[1] * t, a[2] * u + b[2] * t];
}

function sampleStops(stops, tRaw) {
  const t = clamp(tRaw, 0, 1);
  for (let i = 0; i < stops.length - 1; i++) {
    const [t0, c0] = stops[i];
    const [t1, c1] = stops[i + 1];
    if (t <= t1) {
      const local = t1 > t0 ? (t - t0) / (t1 - t0) : 0;
      return lerpRgb(c0, c1, local);
    }
  }
  return stops[stops.length - 1][1];
}

function buildFoilStopsForHue(hueRgb) {
  return BASE_FOIL_STOPS.map(([pos, rgb], idx) => {
    if (idx === 0 || idx === BASE_FOIL_STOPS.length - 1) {
      return [pos, lerpRgb(rgb, hueRgb, 0.28)];
    }
    return [pos, rgb];
  });
}

/* ---------- Layer 1: Molecule HDR Gain-Map AVIF synthesis ---------- */

function synthesizeMoleculeBuffers(maskAlpha512) {
  const n = OUT_SIZE * OUT_SIZE;
  const gTight = gaussianBlur(maskAlpha512, OUT_SIZE, OUT_SIZE, 2.8);
  const gWide = gaussianBlur(maskAlpha512, OUT_SIZE, OUT_SIZE, 9.5);

  const alpha = new Float32Array(n);
  const sdrR = new Float32Array(n);
  const sdrG = new Float32Array(n);
  const sdrB = new Float32Array(n);
  const hdrR = new Float32Array(n);
  const hdrG = new Float32Array(n);
  const hdrB = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    const core = maskAlpha512[i];
    const halo = 0.52 * gTight[i] + 0.28 * gWide[i];
    // Bake 0.92 resting alpha directly into the 10-bit AVIF alpha plane so CSS
    // stays at `opacity: 1` (avoiding Chromium's fractional-opacity gain-map bug).
    const a = clamp(0.92 * core + (1 - core) * halo, 0, 1);
    alpha[i] = a > 0.002 ? a : 0;

    // Keep unpremultiplied RGB defined everywhere to prevent dark bilinear fringes.
    sdrR[i] = 1.0;
    sdrG[i] = 1.0;
    sdrB[i] = 1.0;

    // Bond & atom cores reach ~4.4x SDR white (~890 nits), tapering smoothly
    // across the tight inner bloom (~2.1x) and outer aura (~1.25x).
    const hdrMultiple = 1.25 + 0.85 * gTight[i] + 2.30 * core;
    const pq = linearSdrMultipleToPq(hdrMultiple);
    hdrR[i] = pq;
    hdrG[i] = pq;
    hdrB[i] = pq;
  }

  return { alpha, sdrR, sdrG, sdrB, hdrR, hdrG, hdrB };
}

/* ---------- Layer 2: Substance Illustration HDR Gain-Map AVIF synthesis ---------- */

function synthesizeHologramBuffers(maskAlpha512, hueHex) {
  const n = OUT_SIZE * OUT_SIZE;
  const gTight = gaussianBlur(maskAlpha512, OUT_SIZE, OUT_SIZE, 2.4);
  const gSoft = gaussianBlur(maskAlpha512, OUT_SIZE, OUT_SIZE, 6.5);
  const hueRgb = hexToRgb(hueHex);
  const foilStops = buildFoilStopsForHue(hueRgb);

  const alpha = new Float32Array(n);
  const sdrR = new Float32Array(n);
  const sdrG = new Float32Array(n);
  const sdrB = new Float32Array(n);
  const hdrR = new Float32Array(n);
  const hdrG = new Float32Array(n);
  const hdrB = new Float32Array(n);

  for (let y = 0; y < OUT_SIZE; y++) {
    const v = y / (OUT_SIZE - 1);
    for (let x = 0; x < OUT_SIZE; x++) {
      const u = x / (OUT_SIZE - 1);
      const i = y * OUT_SIZE + x;

      const core = maskAlpha512[i];
      const glow = 0.34 * gTight[i] + 0.14 * gSoft[i];
      const a = clamp(core + (1 - core) * glow, 0, 1);
      alpha[i] = a > 0.002 ? a : 0;

      // 128deg linear foil axis + subtle conic sweep + diagonal specular ridge
      const tDiag = ((u + 0.08) * 0.616 + (v + 0.06) * 0.788) / 1.56;
      const baseRgb = sampleStops(foilStops, tDiag);

      const angle = (Math.atan2(v - 0.44, u - 0.54) / (2 * Math.PI) + 1.378) % 1;
      const sweepRgb = sampleStops(SWEEP_STOPS, angle);

      // Screen-like blend in sRGB matching .psy-holo-box
      const screenChannel = (c1, c2, w) => 1 - (1 - c1) * (1 - c2 * w);
      let sr = screenChannel(baseRgb[0], sweepRgb[0], 0.38);
      let sg = screenChannel(baseRgb[1], sweepRgb[1], 0.38);
      let sb = screenChannel(baseRgb[2], sweepRgb[2], 0.38);

      // Specular highlight centered around (0.62, 0.32) + diagonal diffraction crest
      const dx = u - 0.62;
      const dy = v - 0.32;
      const radialSpec = Math.exp(-(dx * dx + dy * dy) / (2 * 0.24 * 0.24));
      const bandDist = (u - 0.52) * 0.72 + (v - 0.42) * 0.54;
      const crest = Math.exp(-(bandDist * bandDist) / (2 * 0.13 * 0.13));
      const specSdr = 0.24 * radialSpec + 0.14 * crest;

      sdrR[i] = clamp(sr + specSdr * (1 - sr * 0.65), 0, 1);
      sdrG[i] = clamp(sg + specSdr * (1 - sg * 0.65), 0, 1);
      sdrB[i] = clamp(sb + specSdr * (1 - sb * 0.65), 0, 1);

      // Wide-gamut Rec.2020 HDR alternate:
      // 1. Convert linear foil color into Rec.2020 and expand chroma into wide gamut
      const lr = srgbToLinear(sr);
      const lg = srgbToLinear(sg);
      const lb = srgbToLinear(sb);
      let [r20, g20, b20] = linearSrgbToRec2020(lr, lg, lb);
      const y20 = 0.2627 * r20 + 0.6780 * g20 + 0.0593 * b20;
      const chromaBoost = 1.32;
      r20 = Math.max(0, y20 + (r20 - y20) * chromaBoost);
      g20 = Math.max(0, y20 + (g20 - y20) * chromaBoost);
      b20 = Math.max(0, y20 + (b20 - y20) * chromaBoost);

      // 2. Drive prismatic foil linework to 2.5x–3.6x SDR luminance and add
      //    a specular HDR glint crest reaching ~4.6x SDR white (~930 nits).
      const colorBoost = 1.55 + 1.35 * core + 0.65 * crest;
      const whiteGlint = (0.55 * radialSpec + 0.85 * Math.pow(crest, 2.2)) * (0.45 + 0.55 * core);

      hdrR[i] = linearSdrMultipleToPq(r20 * colorBoost + whiteGlint);
      hdrG[i] = linearSdrMultipleToPq(g20 * colorBoost + whiteGlint);
      hdrB[i] = linearSdrMultipleToPq(b20 * colorBoost + whiteGlint);
    }
  }

  return { alpha, sdrR, sdrG, sdrB, hdrR, hdrG, hdrB };
}

/* ---------- AVIF + Gain Map encoding via avifenc & avifgainmaputil ---------- */

async function encodeGainMapAvif(buffers, outputPath, workDir, tag, stagedCommands) {
  const sdrPng = path.join(workDir, `${tag}_sdr.png`);
  const hdrPng = path.join(workDir, `${tag}_hdr.png`);
  const sdrAvif = path.join(workDir, `${tag}_sdr.avif`);
  const hdrAvif = path.join(workDir, `${tag}_hdr.avif`);

  writePng16Rgba(sdrPng, OUT_SIZE, OUT_SIZE, buffers.sdrR, buffers.sdrG, buffers.sdrB, buffers.alpha);
  writePng16Rgba(hdrPng, OUT_SIZE, OUT_SIZE, buffers.hdrR, buffers.hdrG, buffers.hdrB, buffers.alpha);

  const q = (s) => `'${String(s).replace(/'/g, "'\\''")}'`;
  if (stagedCommands) {
    stagedCommands.push(
      `avifenc -d 10 -y 444 -s 6 -q 88 --qalpha 92 --cicp 1/13/6 -j 8 ${q(sdrPng)} ${q(sdrAvif)} >/dev/null`,
      `avifenc -d 10 -y 444 -s 6 -q 88 --qalpha 92 --cicp 9/16/9 -j 8 ${q(hdrPng)} ${q(hdrAvif)} >/dev/null`,
      `avifgainmaputil combine ${q(sdrAvif)} ${q(hdrAvif)} ${q(outputPath)} -d 10 -y 444 -s 6 -q 88 --qalpha 92 --qgain-map 82 --downscaling 2 --max-headroom 2.3 -j 8 >/dev/null`
    );
    return;
  }

  await execFileAsync("avifenc", [
    "-d", "10",
    "-y", "444",
    "-s", "6",
    "-q", "88",
    "--qalpha", "92",
    "--cicp", "1/13/6",
    "-j", "4",
    sdrPng,
    sdrAvif,
  ]);
  await execFileAsync("avifenc", [
    "-d", "10",
    "-y", "444",
    "-s", "6",
    "-q", "88",
    "--qalpha", "92",
    "--cicp", "9/16/9",
    "-j", "4",
    hdrPng,
    hdrAvif,
  ]);

  await execFileAsync("avifgainmaputil", [
    "combine",
    sdrAvif,
    hdrAvif,
    outputPath,
    "-d", "10",
    "-y", "444",
    "-s", "6",
    "-q", "88",
    "--qalpha", "92",
    "--qgain-map", "82",
    "--downscaling", "2",
    "--max-headroom", "2.3",
    "-j", "4",
  ]);
}

/* ---------- Substance slug & category discovery ---------- */

function collectSubstanceGroupsBySlug() {
  const combogen = JSON.parse(fs.readFileSync(path.join(monorepoRoot, "combogen/config.json"), "utf8"));
  const enDrugs = JSON.parse(fs.readFileSync(path.join(monorepoRoot, "drugs/translations/en.json"), "utf8")).drugs;
  const substances = JSON.parse(fs.readFileSync(path.join(sharedRoot, "data/substances.json"), "utf8"));
  const manifest = JSON.parse(fs.readFileSync(path.join(sharedRoot, "data/extensions/manifest.json"), "utf8"));

  const labelToKey = Object.fromEntries(Object.entries(enDrugs).map(([k, label]) => [label, k]));
  const keyToSlug = (key) => key.replace(/\//g, "-");

  const groupBySlug = new Map();
  combogen.tableOrder.forEach((groupLabels, idx) => {
    const groupName = combogen.groupNames[idx];
    for (const label of groupLabels) {
      const key = labelToKey[label] ?? label.toLowerCase();
      const slug = keyToSlug(key);
      groupBySlug.set(slug, GROUP_OVERRIDES[key] ?? groupName);
    }
  });

  for (const key of Object.keys(substances)) {
    const slug = keyToSlug(key);
    if (!groupBySlug.has(slug)) {
      groupBySlug.set(slug, GROUP_OVERRIDES[key] ?? "unknown");
    }
  }

  for (const extId of manifest.substances ?? []) {
    const ext = JSON.parse(
      fs.readFileSync(path.join(sharedRoot, `data/extensions/substances/${extId}.json`), "utf8")
    );
    const key = ext.key ?? extId;
    const slug = ext.slug ?? keyToSlug(key);
    if (ext.group) groupBySlug.set(slug, ext.group);
    else if (!groupBySlug.has(slug)) groupBySlug.set(slug, "unknown");
  }

  return groupBySlug;
}

async function runPool(items, limit, worker) {
  let cursor = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      await worker(items[idx], idx);
    }
  });
  await Promise.all(runners);
}

async function main() {
  const stageFlagIdx = process.argv.indexOf("--stage");
  const stageDir = stageFlagIdx !== -1 ? path.resolve(process.argv[stageFlagIdx + 1]) : null;
  const onlyMissing = process.argv.includes("--only-missing");
  const stagedCommands = stageDir ? ["set -euo pipefail"] : null;

  const groupBySlug = collectSubstanceGroupsBySlug();

  const molSrcDir = path.join(webPublicAssets, "molecules");
  const holoSrcDir = path.join(webPublicAssets, "holograms");
  const molOutDir = path.join(webPublicAssets, "hdr/molecules");
  const holoOutDir = path.join(webPublicAssets, "hdr/holograms");

  const molSlugs = fs
    .readdirSync(molSrcDir)
    .filter((f) => f.endsWith(".png"))
    .map((f) => f.slice(0, -4))
    .sort();
  const holoSlugs = fs
    .readdirSync(holoSrcDir)
    .filter((f) => f.endsWith(".png"))
    .map((f) => f.slice(0, -4))
    .sort();

  fs.mkdirSync(molOutDir, { recursive: true });
  fs.mkdirSync(holoOutDir, { recursive: true });

  const tmpBase = fs.existsSync("/tmp") ? "/tmp" : os.tmpdir();
  const workDir = stageDir ?? fs.mkdtempSync(path.join(tmpBase, "psy-hdr-"));
  if (stageDir) fs.mkdirSync(stageDir, { recursive: true });
  let molBytes = 0;
  let holoBytes = 0;

  try {
    await runPool(molSlugs, CONCURRENCY, async (slug) => {
      const molAvif = path.join(molOutDir, `${slug}.avif`);
      if (onlyMissing && fs.existsSync(molAvif)) return;
      const molPng = path.join(molSrcDir, `${slug}.png`);
      const molMask = readPngAlpha(molPng);
      const mol512 = downsampleArea(molMask.alpha, molMask.width, molMask.height, OUT_SIZE, OUT_SIZE);
      const molBuffers = synthesizeMoleculeBuffers(mol512);
      await encodeGainMapAvif(molBuffers, molAvif, workDir, `mol_${slug}`, stagedCommands);
      if (!stageDir) molBytes += fs.statSync(molAvif).size;
    });

    await runPool(holoSlugs, CONCURRENCY, async (slug) => {
      const holoAvif = path.join(holoOutDir, `${slug}.avif`);
      if (onlyMissing && fs.existsSync(holoAvif)) return;
      const holoPng = path.join(holoSrcDir, `${slug}.png`);
      const group = groupBySlug.get(slug) ?? "unknown";
      const hueHex = GROUP_HEX[group] ?? GROUP_HEX.unknown;
      const holoMask = readPngAlpha(holoPng);
      const holo512 = downsampleArea(holoMask.alpha, holoMask.width, holoMask.height, OUT_SIZE, OUT_SIZE);
      const holoBuffers = synthesizeHologramBuffers(holo512, hueHex);
      await encodeGainMapAvif(holoBuffers, holoAvif, workDir, `holo_${slug}`, stagedCommands);
      if (!stageDir) holoBytes += fs.statSync(holoAvif).size;
    });
  } finally {
    if (!stageDir) fs.rmSync(workDir, { recursive: true, force: true });
  }

  if (stageDir && stagedCommands) {
    const scriptPath = path.join(stageDir, "encode.sh");
    fs.writeFileSync(scriptPath, stagedCommands.join("\n") + "\n", { mode: 0o755 });
    console.log(
      `Staged 16-bit SDR+HDR PNG pairs (${molSlugs.length} molecules, ${holoSlugs.length} illustrations) in ${scriptPath}`
    );
    return;
  }

  console.log(
    `HDR gain-map AVIFs generated: ${molSlugs.length} molecules (${(molBytes / 1024).toFixed(1)} KB) + ` +
      `${holoSlugs.length} substance illustrations (${(holoBytes / 1024).toFixed(1)} KB)`
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
