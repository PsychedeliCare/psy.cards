#!/usr/bin/env node
/**
 * Renders the canonical psy.cards Liquid Glass Ψ brand assets across Web, iOS,
 * and Android from `packages/shared/lib/brand-logo.mjs`.
 *
 * Usage: node packages/shared/scripts/render-brand-assets.mjs
 */
import fs from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildCurvedCardPoints,
  buildPsiPath,
  pointsToPath,
  poseForCard,
  renderAppIconSvg,
  renderBrandMarkSvg,
} from "../lib/brand-logo.mjs";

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

  console.log("✓ Generated all static brand icons across Web, iOS, and Android.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
