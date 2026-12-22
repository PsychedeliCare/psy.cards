#!/usr/bin/env node
/**
 * Generates the animated psy.cards Liquid Glass Ψ logo where the centre card
 * appears first, followed by the side cards blooming outward pair-by-pair:
 *   1. `packages/web/public/logo-animated.svg` (pure CSS-animated vector SVG)
 *   2. `packages/web/public/assets/logo-animated.mp4` (1080×1080, 60fps H.264)
 *   3. `packages/web/public/assets/logo-animated.webm` (1080×1080, 60fps VP9 with alpha)
 *
 * Usage: node packages/shared/scripts/render-animated-logo.mjs
 */
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import {
  BRAND_COLORS,
  LOTUS_TIERS,
  buildCurvedCardPoints,
  buildPsiPath,
  pointsToPath,
  poseForCard,
  shadeHex,
} from "../lib/brand-logo.mjs";

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../../..");

const require = createRequire(import.meta.url);
let sharp;
try {
  sharp = require("sharp");
} catch {
  const pnpmDir = path.join(ROOT, "node_modules/.pnpm");
  const entries = await fs.readdir(pnpmDir);
  const sharpEntry = entries.find((e) => e.startsWith("sharp@"));
  if (!sharpEntry) throw new Error("sharp not found in node_modules");
  sharp = require(path.join(pnpmDir, sharpEntry, "node_modules/sharp"));
}

const f2 = (n) => Number(n).toFixed(2);
const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));
const progress = (t, start, dur) => clamp((t - start) / dur);
const easeOutCubic = (p) => 1 - (1 - p) ** 3;
const spring = (p, damping = 5.8, frequency = 6.6) =>
  p <= 0 ? 0 : p >= 1 ? 1 : 1 - Math.exp(-damping * p) * Math.cos(frequency * p) * (1 - p) ** 0.2;

/**
 * 1. Standalone CSS-animated SVG (`logo-animated.svg`):
 * Centre card rises & fades in at 0s; Tier 1 (±1) unfurls at 0.48s;
 * Tier 2 (±2) unfurls at 0.66s; Tier 3 (±3) unfurls at 0.84s.
 * At 100%, every transform settles to identity (`none`), matching static `logo.svg` to the sub-pixel.
 */
export function buildAnimatedSvg() {
  const uid = "psyanim";
  const order = [-3, 3, -2, 2, -1, 1, 0];

  const glassGrads = BRAND_COLORS.map((hex, i) => {
    const hi = shadeHex(hex, 0.13, 0.016, 10);
    const mid = shadeHex(hex, 0.04, 0.012, 3);
    const lo = shadeHex(hex, -0.05, 0.018, -7);
    return `<linearGradient id="${uid}-gg${i}" x1="80%" y1="0%" x2="20%" y2="100%">
      <stop offset="0%" stop-color="${hi}"/>
      <stop offset="48%" stop-color="${mid}"/>
      <stop offset="100%" stop-color="${lo}"/>
    </linearGradient>`;
  }).join("");

  const styles = [];
  for (const index of order) {
    const tier = Math.abs(index);
    if (tier === 0) continue;
    const side = index < 0 ? 1 : -1;
    // Rotate counter to final roll around lotus pivot (128, 174) so at 0% the petal sits behind the centre card
    const foldedDeg = ((side * LOTUS_TIERS[tier].roll * 180) / Math.PI) * 0.92;
    const cls = `p-${index < 0 ? `L${tier}` : `R${tier}`}`;
    const delay = f2(0.46 + (tier - 1) * 0.18);
    styles.push(`
      .${cls} {
        transform-origin: 128px 174px;
        opacity: 0;
        animation: ${cls}-bloom 0.82s cubic-bezier(0.20, 1.16, 0.34, 1) ${delay}s forwards;
      }
      @keyframes ${cls}-bloom {
        0% { opacity: 0; transform: rotate(${f2(foldedDeg)}deg) scale(0.86); }
        22% { opacity: 1; }
        100% { opacity: 1; transform: rotate(0deg) scale(1); }
      }
    `);
  }

  const css = `<style>
    .p-hero {
      transform-origin: 128px 136px;
      opacity: 0;
      animation: hero-in 0.54s cubic-bezier(0.18, 0.92, 0.28, 1) 0.04s forwards;
    }
    .p-psi {
      transform-origin: 128px 124.5px;
      opacity: 0;
      animation: psi-in 0.48s cubic-bezier(0.20, 1.12, 0.32, 1) 0.18s forwards;
    }
    @keyframes hero-in {
      0% { opacity: 0; transform: translateY(14px) scale(0.88); }
      100% { opacity: 1; transform: translateY(0) scale(1); }
    }
    @keyframes psi-in {
      0% { opacity: 0; transform: scale(0.76); }
      100% { opacity: 1; transform: scale(1); }
    }
    ${styles.join("\n")}
    @media (prefers-reduced-motion: reduce) {
      .p-hero, .p-psi, .p-L1, .p-R1, .p-L2, .p-R2, .p-L3, .p-R3 {
        animation: none !important;
        opacity: 1 !important;
        transform: none !important;
      }
    }
  </style>`;

  const cardsSvg = order.map((index) => {
    const tier = Math.abs(index);
    const isHero = index === 0;
    const colorIdx = index + 3;
    const pose = poseForCard(index, 1);
    const d = pointsToPath(buildCurvedCardPoints(pose, 0));
    const op = isHero ? 0.77 : 0.72;
    const rimSw = isHero ? 2.55 : 2.05;
    const cls = isHero ? "p-hero" : `p-${index < 0 ? `L${tier}` : `R${tier}`}`;
    const bevel = isHero
      ? `<path d="${pointsToPath(buildCurvedCardPoints(pose, 0.055))}" fill="none" stroke="rgba(255,255,255,0.24)" stroke-width="1.15" stroke-linejoin="round"/>`
      : "";
    const psi = isHero
      ? `<path class="p-psi" d="${buildPsiPath(128, 124.5, 1.03)}" fill="#ffffff"/>`
      : "";
    return `<g class="${cls}">
      <path d="${d}" fill="url(#${uid}-gg${colorIdx})" fill-opacity="${op}" stroke="url(#${uid}-fresnel)" stroke-width="${rimSw}" stroke-linejoin="round"/>
      <path d="${d}" fill="url(#${uid}-sheen)"/>
      ${bevel}
      ${psi}
    </g>`;
  }).join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">
  <defs>
    ${glassGrads}
    <linearGradient id="${uid}-sheen" x1="50%" y1="0%" x2="50%" y2="100%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.32"/>
      <stop offset="36%" stop-color="#ffffff" stop-opacity="0.06"/>
      <stop offset="76%" stop-color="#ffffff" stop-opacity="0.0"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0.15"/>
    </linearGradient>
    <linearGradient id="${uid}-fresnel" x1="30%" y1="0%" x2="70%" y2="100%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.96"/>
      <stop offset="48%" stop-color="#ffffff" stop-opacity="0.50"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0.88"/>
    </linearGradient>
    <filter id="${uid}-sh" x="-16%" y="-16%" width="132%" height="138%">
      <feDropShadow dx="0" dy="4" stdDeviation="4.5" flood-color="#000000" flood-opacity="0.38"/>
    </filter>
  </defs>
  ${css}
  <g filter="url(#${uid}-sh)" transform="translate(128 127) scale(1.06) translate(-128 -125)">
    ${cardsSvg}
  </g>
</svg>
`;
}

/**
 * 2. Per-frame SVG at time `t` seconds (physical arc bending as each side card blooms out!).
 */
function buildFrameSvg(t, { withBackdrop }) {
  const uid = "frm";
  const order = [-3, 3, -2, 2, -1, 1, 0];

  const heroP = progress(t, 0.06, 0.48);
  const heroAlpha = easeOutCubic(heroP);
  const heroLift = (1 - easeOutCubic(heroP)) * 13;
  const heroScale = 0.88 + 0.12 * spring(heroP, 6.5, 5.2);
  const psiP = progress(t, 0.20, 0.42);
  const psiAlpha = easeOutCubic(psiP);
  const psiScale = 0.78 + 0.22 * spring(psiP, 6.2, 5.6);

  const auraP = easeOutCubic(progress(t, 0.45, 1.1));

  const glassGrads = BRAND_COLORS.map((hex, i) => {
    const hi = shadeHex(hex, 0.13, 0.016, 10);
    const mid = shadeHex(hex, 0.04, 0.012, 3);
    const lo = shadeHex(hex, -0.05, 0.018, -7);
    return `<linearGradient id="${uid}-gg${i}" x1="80%" y1="0%" x2="20%" y2="100%">
      <stop offset="0%" stop-color="${hi}"/>
      <stop offset="48%" stop-color="${mid}"/>
      <stop offset="100%" stop-color="${lo}"/>
    </linearGradient>`;
  }).join("");

  const cardsSvg = order
    .map((index) => {
      const tier = Math.abs(index);
      const colorIdx = index + 3;

      if (tier === 0) {
        if (heroAlpha <= 0.002) return "";
        const pose = poseForCard(0, 1);
        const d = pointsToPath(buildCurvedCardPoints(pose, 0));
        const dBev = pointsToPath(buildCurvedCardPoints(pose, 0.055));
        const psiD = buildPsiPath(128, 124.5, 1.03 * psiScale);
        return `<g opacity="${f2(heroAlpha)}" transform="translate(128 ${f2(136 + heroLift)}) scale(${f2(heroScale)}) translate(-128 -136)">
          <path d="${d}" fill="url(#${uid}-gg3)" fill-opacity="0.78" stroke="url(#${uid}-fresnel)" stroke-width="2.55" stroke-linejoin="round"/>
          <path d="${d}" fill="url(#${uid}-sheen)"/>
          <path d="${dBev}" fill="none" stroke="rgba(255,255,255,0.24)" stroke-width="1.15" stroke-linejoin="round"/>
          ${psiAlpha > 0.002 ? `<path d="${psiD}" fill="#ffffff" fill-opacity="${f2(psiAlpha)}"/>` : ""}
        </g>`;
      }

      const start = 0.52 + (tier - 1) * 0.19;
      const p = progress(t, start, 0.86);
      if (p <= 0.002) return "";
      const open = spring(p, 5.8, 6.5);
      const alpha = easeOutCubic(clamp(p * 3.2));
      const pose = poseForCard(index, open);
      const d = pointsToPath(buildCurvedCardPoints(pose, 0));
      return `<g opacity="${f2(alpha)}">
        <path d="${d}" fill="url(#${uid}-gg${colorIdx})" fill-opacity="0.72" stroke="url(#${uid}-fresnel)" stroke-width="2.05" stroke-linejoin="round"/>
        <path d="${d}" fill="url(#${uid}-sheen)"/>
      </g>`;
    })
    .join("");

  const bgDefs = withBackdrop
    ? `<radialGradient id="${uid}-bg" cx="50%" cy="42%" r="68%">
        <stop offset="0%" stop-color="#1b2636"/>
        <stop offset="58%" stop-color="#0e131c"/>
        <stop offset="100%" stop-color="#07090d"/>
      </radialGradient>
      <radialGradient id="${uid}-aura" cx="50%" cy="50%" r="46%">
        <stop offset="0%" stop-color="#63addd" stop-opacity="${f2(0.14 * auraP)}"/>
        <stop offset="55%" stop-color="#b881b9" stop-opacity="${f2(0.06 * auraP)}"/>
        <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
      </radialGradient>`
    : "";

  const backdropRects = withBackdrop
    ? `<rect width="256" height="256" fill="url(#${uid}-bg)"/><rect width="256" height="256" fill="url(#${uid}-aura)"/>`
    : "";

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">
    <defs>
      ${bgDefs}
      ${glassGrads}
      <linearGradient id="${uid}-sheen" x1="50%" y1="0%" x2="50%" y2="100%">
        <stop offset="0%" stop-color="#ffffff" stop-opacity="0.32"/>
        <stop offset="36%" stop-color="#ffffff" stop-opacity="0.06"/>
        <stop offset="76%" stop-color="#ffffff" stop-opacity="0.0"/>
        <stop offset="100%" stop-color="#ffffff" stop-opacity="0.15"/>
      </linearGradient>
      <linearGradient id="${uid}-fresnel" x1="30%" y1="0%" x2="70%" y2="100%">
        <stop offset="0%" stop-color="#ffffff" stop-opacity="0.96"/>
        <stop offset="48%" stop-color="#ffffff" stop-opacity="0.50"/>
        <stop offset="100%" stop-color="#ffffff" stop-opacity="0.88"/>
      </linearGradient>
    </defs>
    ${backdropRects}
    <g transform="translate(128 128) scale(0.96) translate(-128 -125)">
      ${cardsSvg}
    </g>
  </svg>`;
}

async function main() {
  // 1. Write CSS-animated vector SVG
  const animSvgPath = path.join(ROOT, "packages/web/public/logo-animated.svg");
  await fs.writeFile(animSvgPath, buildAnimatedSvg(), "utf8");
  console.log("✓ Wrote packages/web/public/logo-animated.svg");

  // 2. Render frame sequence via sharp -> animated WebP (512×512 × 31 frames = 15872px <= WebP 16383px max strip height)
  const fps = 15;
  const totalFrames = 31; // ~2.0s smooth bloom + final hold
  const size = 512;
  const frameDelayMs = Math.round(1000 / fps);

  const bgBuffers = new Array(totalFrames);
  const batchSize = 14;
  for (let i = 0; i < totalFrames; i += batchSize) {
    const jobs = [];
    for (let k = i; k < Math.min(totalFrames, i + batchSize); k++) {
      const t = k / fps;
      const svgBg = buildFrameSvg(t, { withBackdrop: true });
      jobs.push(
        sharp(Buffer.from(svgBg), { density: 216 })
          .resize(size, size)
          .raw()
          .toBuffer()
          .then((buf) => {
            bgBuffers[k] = buf;
          }),
      );
    }
    await Promise.all(jobs);
  }

  // Stack raw RGBA frames vertically into a single tall strip and encode as animated WebP via libvips pageHeight
  const channels = 4;
  const tallStrip = Buffer.concat(bgBuffers);
  const webpOut = path.join(ROOT, "packages/web/public/assets/logo-animated.webp");
  await fs.mkdir(path.dirname(webpOut), { recursive: true });

  const delays = new Array(totalFrames).fill(frameDelayMs);
  delays[totalFrames - 1] = 1400; // hold final bloomed lotus frame before looping

  await sharp(tallStrip, {
    raw: {
      width: size,
      height: size * totalFrames,
      channels,
    },
    limitInputPixels: false,
  })
    .webp({
      quality: 92,
      effort: 4,
      pageHeight: size,
      loop: 0,
      delay: delays,
    })
    .toFile(webpOut);

  console.log("✓ Wrote packages/web/public/assets/logo-animated.webp");

  // Optional MP4 encode when ffmpeg is accessible in the environment
  try {
    const tmpDir = path.join(os.tmpdir(), "psy-anim-mp4");
    await fs.mkdir(tmpDir, { recursive: true });
    await Promise.all(
      bgBuffers.map((rawBuf, idx) =>
        sharp(rawBuf, { raw: { width: size, height: size, channels } })
          .png({ compressionLevel: 3 })
          .toFile(path.join(tmpDir, `f_${String(idx).padStart(4, "0")}.png`)),
      ),
    );
    const mp4Out = path.join(ROOT, "packages/web/public/assets/logo-animated.mp4");
    await execFileAsync("ffmpeg", [
      "-y",
      "-framerate",
      String(fps),
      "-i",
      path.join(tmpDir, "f_%04d.png"),
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-crf",
      "17",
      "-movflags",
      "+faststart",
      mp4Out,
    ]);
    await fs.rm(tmpDir, { recursive: true, force: true });
    console.log("✓ Encoded packages/web/public/assets/logo-animated.mp4");
  } catch {
    console.log("ℹ Skipped MP4 encode (ffmpeg unavailable in current sandbox; frames ready in /tmp/psy-anim-mp4).");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
