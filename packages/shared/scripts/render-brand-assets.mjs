#!/usr/bin/env node
/**
 * Renders the canonical psy.cards Liquid Glass Ψ brand assets across Web, iOS,
 * and Android from `packages/shared/lib/brand-logo.mjs`.
 *
 * Usage: node packages/shared/scripts/render-brand-assets.mjs
 */
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import {
  BRAND_GROUPS,
  buildCurvedCardPoints,
  buildPsiPath,
  pointsToPath,
  poseForCard,
  renderAppIconSvg,
  renderBrandMarkSvg,
  renderMonochromeMarkSvg,
} from "../lib/brand-logo.mjs";

const execFileAsync = promisify(execFile);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../../..");

const require = createRequire(import.meta.url);
let sharp;
try {
  sharp = require("sharp");
} catch {
  // Resolve via web workspace or pnpm virtual store
  const pnpmDir = path.join(ROOT, "node_modules/.pnpm");
  const entries = await fs.readdir(pnpmDir);
  const sharpEntry = entries.find((e) => e.startsWith("sharp@"));
  if (!sharpEntry) throw new Error("sharp not found in node_modules");
  sharp = require(path.join(pnpmDir, sharpEntry, "node_modules/sharp"));
}

let fontkit;
try {
  fontkit = require("fontkit");
} catch {
  const pnpmDir = path.join(ROOT, "node_modules/.pnpm");
  const entries = await fs.readdir(pnpmDir);
  const fkEntry = entries.find((e) => e.startsWith("fontkit@"));
  if (!fkEntry) throw new Error("fontkit not found in node_modules");
  fontkit = require(path.join(pnpmDir, fkEntry, "node_modules/fontkit"));
}

async function renderPngWH(svgString, width, height, outPath, { vbWidth = 256, flattenBg = null } = {}) {
  await fs.mkdir(path.dirname(outPath), { recursive: true });
  let pipeline = sharp(Buffer.from(svgString), {
    density: Math.max(300, Math.round((width / vbWidth) * 144)),
  }).resize(width, height);
  if (flattenBg) {
    pipeline = pipeline.flatten({ background: flattenBg }).removeAlpha();
  }
  await pipeline.png({ compressionLevel: 9 }).toFile(outPath);
}

/** Strips outer `<svg ...>...</svg>` wrapper so a mark can be embedded in a lockup. */
function unwrapSvg(svgString) {
  return svgString.replace(/^<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
}

/**
 * Outlines "PSY.CARDS" using Satoshi-Black.ttf glyph paths so lockup SVGs
 * render identically everywhere without relying on installed fonts.
 */
function buildWordmarkPaths(font, { fontSize, fill, x = 0, baselineY = 0 }) {
  const run = font.layout("PSY.CARDS");
  const s = fontSize / font.unitsPerEm;
  const letterSpacing = 0.03 * fontSize;
  const dotIdx = 3; // "." in "PSY.CARDS"
  const dotPullLeft = -0.02 * fontSize;
  const dotPushRight = 0.035 * fontSize;
  const paths = [];
  let cursorX = 0;

  for (let i = 0; i < run.glyphs.length; i++) {
    const glyph = run.glyphs[i];
    const pos = run.positions[i];
    if (i === dotIdx) cursorX += dotPullLeft;
    const d = glyph.path.toSVG();
    if (d) {
      const gx = x + cursorX + pos.xOffset * s;
      const gy = baselineY - pos.yOffset * s;
      paths.push(
        `<path d="${d}" fill="${fill}" transform="translate(${gx.toFixed(2)} ${gy.toFixed(2)}) scale(${s.toFixed(5)} ${(-s).toFixed(5)})"/>`,
      );
    }
    cursorX += pos.xAdvance * s;
    if (i === dotIdx) cursorX += dotPushRight;
    if (i < run.glyphs.length - 1) cursorX += letterSpacing;
  }

  return {
    svg: paths.join(""),
    width: cursorX,
    capHeight: (font.capHeight || 720) * s,
  };
}

function buildHorizontalLockupSvg(font, { markSvg, wordmarkColor }) {
  const vbW = 960;
  const vbH = 256;
  const markScale = 0.84;
  const markCenterX = 128;
  const markCenterY = 128;
  const fontSize = 112;
  const wm = buildWordmarkPaths(font, { fontSize, fill: wordmarkColor });
  const gap = 36;
  const markVisualWidth = 228 * markScale;
  const contentWidth = markVisualWidth + gap + wm.width;
  const startX = (vbW - contentWidth) / 2;
  const markTranslateX = startX + markVisualWidth / 2;
  const wordmarkX = startX + markVisualWidth + gap;
  const baselineY = vbH / 2 + wm.capHeight / 2;
  const wordmarkPlaced = buildWordmarkPaths(font, {
    fontSize,
    fill: wordmarkColor,
    x: wordmarkX,
    baselineY,
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vbW} ${vbH}"><g transform="translate(${markTranslateX.toFixed(2)} ${markCenterY}) scale(${markScale}) translate(-${markCenterX} -${markCenterY})">${unwrapSvg(markSvg)}</g><g>${wordmarkPlaced.svg}</g></svg>`;
}

function buildStackedLockupSvg(font, { markSvg, wordmarkColor }) {
  const vbW = 640;
  const vbH = 480;
  const markScale = 1.24;
  const fontSize = 86;
  const wm = buildWordmarkPaths(font, { fontSize, fill: wordmarkColor });
  const wordmarkX = (vbW - wm.width) / 2;
  const baselineY = 396;
  const wordmarkPlaced = buildWordmarkPaths(font, {
    fontSize,
    fill: wordmarkColor,
    x: wordmarkX,
    baselineY,
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vbW} ${vbH}"><g transform="translate(320 200) scale(${markScale}) translate(-128 -128)">${unwrapSvg(markSvg)}</g><g>${wordmarkPlaced.svg}</g></svg>`;
}

function buildBrandKitReadme() {
  const swatches = BRAND_GROUPS.map(
    (g) => `  - ${g.name.padEnd(13)} ${g.hex}`,
  ).join("\n");
  return `psy.cards — Brand Kit & Logo Assets
https://psy.cards/downloads

CONTENTS
--------
Brand Mark (transparent background)
  - psy-cards-mark.svg                Full colour Liquid Glass mark (with shadow)
  - psy-cards-mark-flat.svg           Full colour flat vector mark (print / Illustrator)
  - psy-cards-mark-1024.png           Full colour mark, 1024x1024 PNG
  - psy-cards-mark-2048.png           Full colour mark, 2048x2048 PNG
  - psy-cards-mark-white.svg/.png     Monochrome white mark (for dark backgrounds)
  - psy-cards-mark-black.svg/.png     Monochrome black mark (for light backgrounds)

Horizontal Lockups (transparent background, outlined vector typography)
  - psy-cards-lockup-dark.svg/.png    Colour mark + light wordmark (for dark backgrounds)
  - psy-cards-lockup-light.svg/.png   Colour mark + dark wordmark (for light backgrounds)
  - psy-cards-lockup-white.svg/.png   Monochrome white lockup
  - psy-cards-lockup-black.svg/.png   Monochrome black lockup

Stacked Lockups (transparent background, outlined vector typography)
  - psy-cards-stacked-dark.svg/.png   Colour mark + light wordmark (for dark backgrounds)
  - psy-cards-stacked-light.svg/.png  Colour mark + dark wordmark (for light backgrounds)

App & Social Icons
  - psy-cards-appicon.svg/.png        Rounded squircle app icon (transparent corners)
  - psy-cards-icon-square.svg/.png    Full-bleed square avatar (#0B0E14, circular crops)

Animated Assets
  - psy-cards-logo-animated.svg       Pure CSS-animated vector lotus bloom
  - psy-cards-logo-animated.webp      512x512 animated WebP loop
  - psy-cards-logo-animated.mp4       512x512 H.264 MP4 loop (if generated)

BRAND COLOURS (The Drugs Wheel seven-category order)
----------------------------------------------------
${swatches}
  - Ink           #0b0b0c
  - Foreground    #f5f5f5

TYPOGRAPHY
----------
  - Wordmark & UI: Satoshi by Indian Type Foundry (via Fontshare)
    https://www.fontshare.com/fonts/satoshi

USAGE NOTES
-----------
  - Free to use for press, festivals, harm-reduction partners, and community projects.
  - Keep the seven category petals in their original order and colours.
  - Preserve aspect ratio and give the logo clear breathing room on all sides.
  - Do not alter the mark or imply official endorsement without permission.

Source & methodology: https://psy.cards/sources
Project repository:   https://github.com/psychedelicare/psy.cards
`;
}

async function renderPng(svgString, size, outPath, { flattenBg = null } = {}) {
  await fs.mkdir(path.dirname(outPath), { recursive: true });
  let pipeline = sharp(Buffer.from(svgString), { density: Math.max(300, Math.round((size / 256) * 144)) })
    .resize(size, size);
  if (flattenBg) {
    pipeline = pipeline.flatten({ background: flattenBg }).removeAlpha();
  }
  await pipeline.png({ compressionLevel: 9 }).toFile(outPath);
}

/** Android 13+ monochrome adaptive icon vector drawable (108dp × 108dp viewport, 66dp safe zone). */
function buildAndroidMonochromeXml() {
  const order = [-3, 3, -2, 2, -1, 1, 0];
  // Map 256×256 design space into 108×108 adaptive icon safe zone (scale ~0.275 around center 54,54)
  const mapOpts = { scalePx: 17.2, cx: 54, baseY: 70.2, cornerSegs: 5, sideSegs: 8 };
  const petalPaths = order.map((index) => {
    const isHero = index === 0;
    const pose = poseForCard(index, 1);
    const d = pointsToPath(buildCurvedCardPoints(pose, 0, mapOpts));
    const fillAlpha = isHero ? "0.34" : "0.18";
    const strokeW = isHero ? "1.15" : "0.85";
    return `    <path
        android:pathData="${d}"
        android:fillColor="#FFFFFF"
        android:fillAlpha="${fillAlpha}"
        android:strokeColor="#FFFFFF"
        android:strokeWidth="${strokeW}"
        android:strokeLineJoin="round" />`;
  }).join("\n");

  const psiD = buildPsiPath(54, 53.0, 0.285);
  return `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
${petalPaths}
    <path
        android:pathData="${psiD}"
        android:fillColor="#FFFFFF" />
</vector>
`;
}

function buildAndroidLauncherBackgroundXml() {
  return `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:aapt="http://schemas.android.com/aapt"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path android:pathData="M0,0h108v108h-108z">
        <aapt:attr name="android:fillColor">
            <gradient
                android:type="radial"
                android:centerX="54"
                android:centerY="36"
                android:gradientRadius="76">
                <item android:offset="0.0" android:color="#FF28374B" />
                <item android:offset="0.58" android:color="#FF16202E" />
                <item android:offset="1.0" android:color="#FF0B0E14" />
            </gradient>
        </aapt:attr>
    </path>
</vector>
`;
}

async function main() {
  // 1. Standalone vector SVG (Web / shared)
  const markSvg = renderBrandMarkSvg({ uid: "psy", markScale: 1.06, translateY: 2, withShadow: true });
  await fs.writeFile(path.join(ROOT, "packages/web/public/logo.svg"), markSvg + "\n", "utf8");

  // 2. Transparent mark PNGs (600×600: Web favicon.png, iOS Logo.png, Android logo.png)
  // Slightly larger scale (1.08) fills the 600×600 frame cleanly for 14px–64px UI usages
  const uiMarkSvg = renderBrandMarkSvg({ uid: "psymark", markScale: 1.08, translateY: 2, withShadow: true });
  await Promise.all([
    renderPng(uiMarkSvg, 600, path.join(ROOT, "packages/web/public/favicon.png")),
    renderPng(uiMarkSvg, 600, path.join(ROOT, "packages/ios/PsyCards/Resources/Assets.xcassets/Logo.imageset/Logo.png")),
    renderPng(uiMarkSvg, 600, path.join(ROOT, "packages/android/app/src/main/res/drawable-nodpi/logo.png")),
  ]);

  // 3. Web PWA & Apple Touch Icon (512×512 rounded squircle matching existing web manifest)
  const webAppIconSvg = renderAppIconSvg({ uid: "webicon", fullBleed: false });
  await renderPng(webAppIconSvg, 512, path.join(ROOT, "packages/web/public/appicon.png"));

  // 4. iOS Universal AppIcon (1024×1024 full-bleed opaque 24-bit RGB without alpha channel for App Store ITMS-90717 compliance)
  const iosAppIconSvg = renderAppIconSvg({ uid: "iosicon", fullBleed: true });
  await renderPng(
    iosAppIconSvg,
    1024,
    path.join(ROOT, "packages/ios/PsyCards/Resources/Assets.xcassets/AppIcon.appiconset/AppIcon.png"),
    { flattenBg: "#0B0E14" },
  );

  // 5. Android Adaptive Icon Foreground (432×432, scaled to 0.64 inside 108dp viewport so 66dp circular mask frames it cleanly)
  const androidFgSvg = renderBrandMarkSvg({ uid: "andfg", markScale: 0.66, translateY: 1.5, withShadow: true });
  await renderPng(
    androidFgSvg,
    432,
    path.join(ROOT, "packages/android/app/src/main/res/drawable-nodpi/ic_launcher_foreground.png"),
  );

  // 6. Android Adaptive Icon Background & Monochrome vector drawables
  await fs.writeFile(
    path.join(ROOT, "packages/android/app/src/main/res/drawable/ic_launcher_background_gradient.xml"),
    buildAndroidLauncherBackgroundXml(),
    "utf8",
  );
  await fs.writeFile(
    path.join(ROOT, "packages/android/app/src/main/res/drawable/ic_launcher_monochrome.xml"),
    buildAndroidMonochromeXml(),
    "utf8",
  );

  // 7. Brand kit variants for /downloads (packages/web/public/assets/brand/)
  const brandDir = path.join(ROOT, "packages/web/public/assets/brand");
  await fs.mkdir(brandDir, { recursive: true });

  const satoshiPath = path.join(ROOT, "packages/web/public/fontshare/fonts/Satoshi-Black.ttf");
  const font = fontkit.openSync(satoshiPath);

  const flatMarkSvg = renderBrandMarkSvg({ uid: "psyflat", markScale: 1.06, translateY: 2, withShadow: false });
  const monoWhiteSvg = renderMonochromeMarkSvg({ uid: "psyw", color: "#ffffff", markScale: 1.06, translateY: 2 });
  const monoBlackSvg = renderMonochromeMarkSvg({ uid: "psyb", color: "#0b0b0c", markScale: 1.06, translateY: 2 });

  const lockupDarkSvg = buildHorizontalLockupSvg(font, {
    markSvg: renderBrandMarkSvg({ uid: "psyld", markScale: 1.02, translateY: 2, withShadow: false }),
    wordmarkColor: "#f5f5f5",
  });
  const lockupLightSvg = buildHorizontalLockupSvg(font, {
    markSvg: renderBrandMarkSvg({ uid: "psyll", markScale: 1.02, translateY: 2, withShadow: false }),
    wordmarkColor: "#0b0b0c",
  });
  const lockupWhiteSvg = buildHorizontalLockupSvg(font, {
    markSvg: renderMonochromeMarkSvg({ uid: "psylw", color: "#ffffff", markScale: 1.02, translateY: 2 }),
    wordmarkColor: "#ffffff",
  });
  const lockupBlackSvg = buildHorizontalLockupSvg(font, {
    markSvg: renderMonochromeMarkSvg({ uid: "psylb", color: "#0b0b0c", markScale: 1.02, translateY: 2 }),
    wordmarkColor: "#0b0b0c",
  });

  const stackedDarkSvg = buildStackedLockupSvg(font, {
    markSvg: renderBrandMarkSvg({ uid: "psysd", markScale: 1.04, translateY: 2, withShadow: false }),
    wordmarkColor: "#f5f5f5",
  });
  const stackedLightSvg = buildStackedLockupSvg(font, {
    markSvg: renderBrandMarkSvg({ uid: "psysl", markScale: 1.04, translateY: 2, withShadow: false }),
    wordmarkColor: "#0b0b0c",
  });

  const svgFiles = [
    ["psy-cards-mark.svg", markSvg],
    ["psy-cards-mark-flat.svg", flatMarkSvg],
    ["psy-cards-mark-white.svg", monoWhiteSvg],
    ["psy-cards-mark-black.svg", monoBlackSvg],
    ["psy-cards-lockup-dark.svg", lockupDarkSvg],
    ["psy-cards-lockup-light.svg", lockupLightSvg],
    ["psy-cards-lockup-white.svg", lockupWhiteSvg],
    ["psy-cards-lockup-black.svg", lockupBlackSvg],
    ["psy-cards-stacked-dark.svg", stackedDarkSvg],
    ["psy-cards-stacked-light.svg", stackedLightSvg],
    ["psy-cards-appicon.svg", webAppIconSvg],
    ["psy-cards-icon-square.svg", iosAppIconSvg],
  ];

  await Promise.all(
    svgFiles.map(([name, content]) => fs.writeFile(path.join(brandDir, name), content + "\n", "utf8")),
  );

  await Promise.all([
    renderPngWH(markSvg, 1024, 1024, path.join(brandDir, "psy-cards-mark-1024.png"), { vbWidth: 256 }),
    renderPngWH(markSvg, 2048, 2048, path.join(brandDir, "psy-cards-mark-2048.png"), { vbWidth: 256 }),
    renderPngWH(monoWhiteSvg, 1024, 1024, path.join(brandDir, "psy-cards-mark-white-1024.png"), { vbWidth: 256 }),
    renderPngWH(monoBlackSvg, 1024, 1024, path.join(brandDir, "psy-cards-mark-black-1024.png"), { vbWidth: 256 }),
    renderPngWH(lockupDarkSvg, 2400, 640, path.join(brandDir, "psy-cards-lockup-dark-2400.png"), { vbWidth: 960 }),
    renderPngWH(lockupLightSvg, 2400, 640, path.join(brandDir, "psy-cards-lockup-light-2400.png"), { vbWidth: 960 }),
    renderPngWH(lockupWhiteSvg, 2400, 640, path.join(brandDir, "psy-cards-lockup-white-2400.png"), { vbWidth: 960 }),
    renderPngWH(lockupBlackSvg, 2400, 640, path.join(brandDir, "psy-cards-lockup-black-2400.png"), { vbWidth: 960 }),
    renderPngWH(stackedDarkSvg, 1600, 1200, path.join(brandDir, "psy-cards-stacked-dark-1600.png"), { vbWidth: 640 }),
    renderPngWH(stackedLightSvg, 1600, 1200, path.join(brandDir, "psy-cards-stacked-light-1600.png"), { vbWidth: 640 }),
    renderPngWH(webAppIconSvg, 1024, 1024, path.join(brandDir, "psy-cards-appicon-1024.png"), { vbWidth: 256 }),
    renderPngWH(iosAppIconSvg, 1024, 1024, path.join(brandDir, "psy-cards-icon-square-1024.png"), {
      vbWidth: 256,
      flattenBg: "#0B0E14",
    }),
  ]);

  // Bundle complete press kit into psy-cards-brand-kit.zip
  const tmpStageRoot = await fs.mkdtemp(path.join(os.tmpdir(), "psy-brand-kit-"));
  const stageDir = path.join(tmpStageRoot, "psy-cards-brand-kit");
  await fs.mkdir(stageDir, { recursive: true });
  try {
    const brandEntries = await fs.readdir(brandDir);
    for (const entry of brandEntries) {
      if (entry.endsWith(".zip")) continue;
      await fs.copyFile(path.join(brandDir, entry), path.join(stageDir, entry));
    }
    await fs.writeFile(path.join(stageDir, "README.txt"), buildBrandKitReadme(), "utf8");
    const animSvgSrc = path.join(ROOT, "packages/web/public/logo-animated.svg");
    const animWebpSrc = path.join(ROOT, "packages/web/public/assets/logo-animated.webp");
    const animMp4Src = path.join(ROOT, "packages/web/public/assets/logo-animated.mp4");
    await fs.copyFile(animSvgSrc, path.join(stageDir, "psy-cards-logo-animated.svg")).catch(() => {});
    await fs.copyFile(animWebpSrc, path.join(stageDir, "psy-cards-logo-animated.webp")).catch(() => {});
    await fs.copyFile(animMp4Src, path.join(stageDir, "psy-cards-logo-animated.mp4")).catch(() => {});

    const zipOut = path.join(brandDir, "psy-cards-brand-kit.zip");
    await fs.rm(zipOut, { force: true });
    await execFileAsync("/usr/bin/zip", ["-rq", zipOut, "psy-cards-brand-kit"], { cwd: tmpStageRoot });
  } finally {
    await fs.rm(tmpStageRoot, { recursive: true, force: true });
  }

  console.log("✓ Generated all static brand icons across Web, iOS, and Android, plus brand kit & zip.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
