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

test("red emergency box opens recovery resources without initial police link, and country selector sits at the bottom of country-specific cards only", () => {
  const cardFront = readFileSync(new URL("src/components/card/CardFront.astro", webRoot), "utf8");
  const cardBack = readFileSync(new URL("src/components/card/CardBack.astro", webRoot), "utf8");
  const cardPopovers = readFileSync(new URL("src/components/card/CardPopovers.astro", webRoot), "utf8");
  const comboModal = readFileSync(new URL("src/scripts/combo-modal.ts", webRoot), "utf8");
  const toolModal = readFileSync(new URL("src/scripts/tool-modal.ts", webRoot), "utf8");

  // Emergency box on card back: clickable (.psy-tile--tap + .psy-tap -> callingPopover), no initial "Will police come?".
  assert.ok(
    cardBack.includes('class="psy-tile psy-tile--emergency psy-tile--tap psy-span-12"'),
    "CardBack emergency box must be a clickable .psy-tile--tap"
  );
  assert.ok(
    /psy-emergency__open\s+psy-tap[\s\S]*?popovertarget=\{callingPopover\}/.test(cardBack),
    "CardBack emergency box must trigger callingPopover via .psy-tap"
  );
  assert.ok(
    !cardBack.includes("policeQuestion"),
    'CardBack initial emergency box must not show "Will police come?"'
  );

  // Country selector on card faces: in CardBack footer, never in CardFront (dosage).
  assert.ok(
    !cardFront.includes("country-picker") && !cardFront.includes("data-country-button"),
    "CardFront (dosage) must not include the country selector"
  );
  const backFooter = cardBack.split('<footer class="psy-foot')[1] ?? "";
  assert.ok(
    backFooter.includes('popovertarget="country-picker"') && backFooter.includes("data-country-button"),
    "CardBack must include the country selector in its bottom footer"
  );
  const backBeforeFooter = cardBack.split('<footer class="psy-foot')[0] ?? "";
  assert.ok(
    !backBeforeFooter.includes("data-country-button"),
    "CardBack must not keep a duplicate country selector inside upper tiles"
  );

  // Emergency detail popover: includes recovery-position illustrations and "Will police come?".
  assert.ok(
    cardPopovers.includes('class="psy-recovery__art"') && cardPopovers.includes("sos.recoveryTitle"),
    "Emergency detail popover must render the ERC recovery-position illustrations"
  );
  assert.ok(
    cardPopovers.includes("card.policeQuestion"),
    'Emergency detail popover must keep "Will police come?" inside the expanded emergency resources'
  );

  // Country selector in detail popovers: excluded from dosage/body, included at the bottom of help, emergency, legal.
  const bodyPopover = cardPopovers.split('data-popover-slug="body"')[1]?.split('data-popover-slug="ld50"')[0] ?? "";
  assert.ok(
    !bodyPopover.includes("data-country-button"),
    "Body / dosage personaliser popover must not include the country selector"
  );
  const dosesPopover = cardPopovers.split('data-popover-slug="doses"')[1]?.split('data-popover-slug="body"')[0] ?? "";
  assert.ok(
    !dosesPopover.includes("data-country-button"),
    "Doses popover must not include the country selector"
  );
  for (const slug of ["help", "emergency", "legal"]) {
    const section = cardPopovers.split(`data-popover-slug="${slug}"`)[1]?.split("<!-- ")[0] ?? "";
    const footer = section.split('<footer class="psy-popover__foot">')[1] ?? "";
    assert.ok(
      footer.includes('popovertarget="country-picker"') && footer.includes("data-country-button"),
      `${slug} detail card must include the country selector in its bottom footer`
    );
  }

  // Country picker must never be made inert by open card modals or tool dialogs.
  assert.ok(
    comboModal.includes("[data-country-picker]"),
    "combo-modal.ts must exempt [data-country-picker] from background inertness"
  );
  assert.ok(
    toolModal.includes('persistent-elements", "[data-country-picker]"'),
    "tool-modal.ts must mark [data-country-picker] as a persistent element on ui-dialog"
  );
});
