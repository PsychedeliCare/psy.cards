import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { PWA_GLOB_IGNORES, PWA_GLOB_PATTERNS } from "../src/pwa-config.ts";

const webRoot = new URL("../", import.meta.url);
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function parsePngHeader(filePath) {
  const bytes = readFileSync(filePath);
  assert.ok(bytes.length >= 33, `PNG file too short (${bytes.length} bytes)`);
  assert.ok(bytes.subarray(0, 8).equals(PNG_SIGNATURE), "invalid PNG signature");
  const ihdrLength = bytes.readUInt32BE(8);
  const ihdrType = bytes.subarray(12, 16).toString("ascii");
  assert.equal(ihdrType, "IHDR", "first PNG chunk must be IHDR");
  assert.equal(ihdrLength, 13, "IHDR chunk length must be 13");
  return {
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
    bitDepth: bytes.readUInt8(24),
    colorType: bytes.readUInt8(25),
  };
}

test("all 4 ERC recovery-position engraving masks exist as 1200x750 (16:10) alpha PNGs", () => {
  for (const step of [1, 2, 3, 4]) {
    const pngUrl = new URL(`public/assets/tools/recovery-${step}.png`, webRoot);
    assert.ok(
      existsSync(pngUrl),
      `missing recovery-position mask at public/assets/tools/recovery-${step}.png`
    );
    const header = parsePngHeader(pngUrl);
    assert.equal(header.width, 1200, `recovery-${step}.png: width must be 1200`);
    assert.equal(header.height, 750, `recovery-${step}.png: height must be 750`);
    assert.ok(
      header.colorType === 6 || header.colorType === 4,
      `recovery-${step}.png: expected alpha PNG colorType 6 or 4, got ${header.colorType}`
    );
  }
});

test("Sos.astro and tools.css render recovery visuals as flat monochrome ink masks (non-holographic) and keep them in offline PWA cache", () => {
  const sos = readFileSync(new URL("src/components/tools/Sos.astro", webRoot), "utf8");
  const css = readFileSync(new URL("src/styles/tools.css", webRoot), "utf8");

  assert.ok(!sos.includes("const figures ="), "old stick-figure SVG array must be removed");
  assert.ok(
    sos.includes('class="tl-recovery__art"'),
    "Sos.astro must render .tl-recovery__art for each recovery step"
  );
  assert.ok(
    sos.includes("--recovery-mask: url(/assets/tools/recovery-${index + 1}.png)"),
    "Sos.astro must wire /assets/tools/recovery-1..4.png masks"
  );

  const artBlock = css.match(/\.tl-recovery__art\s*\{([^}]+)\}/);
  assert.ok(artBlock, "tools.css must define .tl-recovery__art");
  const rules = artBlock[1];
  assert.ok(rules.includes("aspect-ratio: 16 / 10"), ".tl-recovery__art must reserve 16 / 10 aspect-ratio");
  assert.ok(
    rules.includes("background-color: var(--color-fg)"),
    ".tl-recovery__art must use flat monochrome var(--color-fg) ink"
  );
  assert.ok(
    !/gradient|mix-blend-mode|--sheen|--holo/i.test(rules),
    ".tl-recovery__art must be strictly non-holographic (no gradients, blend modes, or sheen)"
  );
  assert.ok(
    /\.tl-recovery\s*\{[^}]*minmax\(min\(100%,\s*172px\),\s*1fr\)/s.test(css),
    ".tl-recovery must size columns to fit a 2x2 grid inside the A6 ToolCard without clipping"
  );
  assert.ok(
    /@media\s+print[\s\S]*\.tl-pcard:has\(\.tl-recovery\)[\s\S]*\.tl-recovery__art[\s\S]*print-color-adjust:\s*exact/s.test(css),
    "tools.css must include @media print unclipped overflow and ink preservation for .tl-recovery"
  );

  // Offline PWA precache verification for emergency /tools/sos diagrams.
  assert.ok(
    PWA_GLOB_PATTERNS.some((pattern) => pattern.includes("png")),
    "PWA glob patterns must include .png assets"
  );
  assert.ok(
    !PWA_GLOB_IGNORES.some((ignore) => ignore.includes("assets/tools")),
    "PWA glob ignores must not exclude assets/tools/ emergency diagrams"
  );
});
