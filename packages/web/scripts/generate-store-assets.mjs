#!/usr/bin/env node
/**
 * Automated Store Publication Asset Generator (`pnpm store:assets`).
 *
 * Renders ready-to-upload Apple App Store Connect & Google Play Console product
 * images, framed screenshots, opaque store icons, Data Safety CSV, and Fastlane
 * metadata directly from `packages/web/dist/` using Playwright request interception
 * (ZERO local dev server or port binding required!).
 *
 * Outputs into `packages/web/public/assets/store/` (and syncs to `dist/assets/store/`):
 *   - `icons/appstore-icon-1024x1024.png` (24-bit opaque RGB, alpha-free)
 *   - `icons/google-play-icon-512x512.png` (32-bit PNG < 1024 KB)
 *   - `graphics/google-play-feature-graphic-<locale>-1024x500.png` (every locale)
 *   - `graphics/promo-hero-en-1920x1080.png`
 *   - `raw/{appstore|play}-{phone|tablet}-{locale}-{slideId}.png` (live UI captures for /admin/publish)
 *   - `screenshots/{iphone-69|ipad-13|android-phone|android-tablet}/{locale}/01..06-*.png`
 *   - `metadata/` (Fastlane text tree, store-listings.json, google-play-data-safety.csv, apple-review-notes.txt)
 *
 * Flags:
 *   --all-locales   Render full framed screenshot PNGs for all locales (default renders EN framed + all raw & feature graphics)
 */
import fs from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { renderAppIconSvg, renderBrandMarkSvg } from "../../shared/lib/brand-logo.mjs";
import {
  FEATURE_GRAPHIC_COPY,
  SCREENSHOT_SLIDES,
  buildStorePublicationSnapshot,
} from "../src/data/store-publication.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIR = path.resolve(__dirname, "..");
const ROOT_DIR = path.resolve(WEB_DIR, "../..");
const DIST_DIR = path.join(WEB_DIR, "dist");
const PUBLIC_DIR = path.join(WEB_DIR, "public");
const OUT_DIR = path.join(PUBLIC_DIR, "assets/store");

// No Irish: neither store has a listing language for it.
const ALL_LOCALES = ["en", "fr", "de", "it", "es", "pt", "pl"];
const renderAllFramedLocales = process.argv.includes("--all-locales");
const FRAMED_LOCALES = renderAllFramedLocales ? ALL_LOCALES : ["en"];

const require = createRequire(import.meta.url);
let sharp;
try {
  sharp = require("sharp");
} catch {
  const pnpmDir = path.join(ROOT_DIR, "node_modules/.pnpm");
  const entries = await fs.readdir(pnpmDir);
  const sharpEntry = entries.find((e) => e.startsWith("sharp@"));
  if (!sharpEntry) throw new Error("sharp not found in node_modules");
  sharp = require(path.join(pnpmDir, sharpEntry, "node_modules/sharp"));
}

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".webmanifest": "application/manifest+json",
};

async function resolveDistFile(urlString) {
  const u = new URL(urlString);
  let rel = decodeURIComponent(u.pathname);
  if (rel.endsWith("/")) rel += "index.html";
  let full = path.join(DIST_DIR, rel);
  try {
    const st = await fs.stat(full);
    if (st.isDirectory()) full = path.join(full, "index.html");
    const body = await fs.readFile(full);
    const ext = path.extname(full).toLowerCase();
    return { body, contentType: MIME_TYPES[ext] || "application/octet-stream" };
  } catch {
    if (!path.extname(rel)) {
      const htmlTry = path.join(DIST_DIR, rel, "index.html");
      try {
        const body = await fs.readFile(htmlTry);
        return { body, contentType: MIME_TYPES[".html"] };
      } catch {}
    }
    return null;
  }
}

async function attachDistRouter(context) {
  await context.route("https://psy.cards/**", async (route) => {
    const hit = await resolveDistFile(route.request().url());
    if (!hit) {
      await route.fulfill({ status: 404, body: "Not found" });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: hit.contentType,
      body: hit.body,
    });
  });
}

function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

async function renderIcons(generatedFiles) {
  const iconsDir = path.join(OUT_DIR, "icons");
  await fs.mkdir(iconsDir, { recursive: true });

  // 1. Apple App Store 1024×1024 24-bit Opaque RGB PNG (strictly flattened, zero alpha channel!)
  const iosSvg = renderAppIconSvg({ uid: "storeios", fullBleed: true });
  const iosPath = path.join(iconsDir, "appstore-icon-1024x1024.png");
  await sharp(Buffer.from(iosSvg), { density: 576 })
    .resize(1024, 1024)
    .flatten({ background: "#0d121a" })
    .png({ compressionLevel: 9 })
    .toFile(iosPath);
  generatedFiles["icons/appstore-icon-1024x1024.png"] = "/assets/store/icons/appstore-icon-1024x1024.png";

  // 2. Google Play 512×512 Hi-Res Store Icon
  const playSvg = renderAppIconSvg({ uid: "storeplay", fullBleed: false });
  const playPath = path.join(iconsDir, "google-play-icon-512x512.png");
  await sharp(Buffer.from(playSvg), { density: 384 })
    .resize(512, 512)
    .png({ compressionLevel: 9 })
    .toFile(playPath);
  generatedFiles["icons/google-play-icon-512x512.png"] = "/assets/store/icons/google-play-icon-512x512.png";
}

async function writeMetadataBundle(snap, generatedFiles) {
  const metaDir = path.join(OUT_DIR, "metadata");
  await fs.mkdir(metaDir, { recursive: true });

  await fs.writeFile(
    path.join(metaDir, "google-play-data-safety.csv"),
    snap.googlePlayDataSafetyCsv,
    "utf8"
  );
  generatedFiles["metadata/google-play-data-safety.csv"] =
    "/assets/store/metadata/google-play-data-safety.csv";

  await fs.writeFile(
    path.join(metaDir, "apple-review-notes.txt"),
    snap.appleReviewNotes + "\n",
    "utf8"
  );
  generatedFiles["metadata/apple-review-notes.txt"] =
    "/assets/store/metadata/apple-review-notes.txt";

  await fs.writeFile(
    path.join(metaDir, "store-listings.json"),
    JSON.stringify(
      {
        generatedAt: snap.generatedAt,
        ios: snap.ios,
        android: snap.android,
        datapack: snap.datapack,
        appleAppStoreConnect: snap.appleListings,
        googlePlayConsole: snap.googleListings,
        accessibilityLabels: snap.accessibilityLabels,
        ageRatings: snap.ageRatings,
      },
      null,
      2
    ) + "\n",
    "utf8"
  );
  generatedFiles["metadata/store-listings.json"] = "/assets/store/metadata/store-listings.json";

  // Write Fastlane-compatible directory layout for Apple (`fastlane/ios/<locale>`) & Android (`fastlane/android/<locale>`)
  for (const loc of ALL_LOCALES) {
    const apple = snap.appleListings[loc];
    const iosLocDir = path.join(metaDir, "fastlane/ios", apple.storeLocale);
    await fs.mkdir(iosLocDir, { recursive: true });
    await fs.writeFile(path.join(iosLocDir, "name.txt"), apple.name + "\n", "utf8");
    await fs.writeFile(path.join(iosLocDir, "subtitle.txt"), apple.subtitle + "\n", "utf8");
    await fs.writeFile(path.join(iosLocDir, "promotional_text.txt"), apple.promotionalText + "\n", "utf8");
    await fs.writeFile(path.join(iosLocDir, "keywords.txt"), apple.keywords + "\n", "utf8");
    await fs.writeFile(path.join(iosLocDir, "description.txt"), apple.description + "\n", "utf8");
    await fs.writeFile(path.join(iosLocDir, "release_notes.txt"), apple.whatsNew + "\n", "utf8");
    await fs.writeFile(path.join(iosLocDir, "privacy_url.txt"), snap.ios.privacyPolicyUrl + "\n", "utf8");
    await fs.writeFile(path.join(iosLocDir, "support_url.txt"), snap.ios.supportUrl + "\n", "utf8");
    await fs.writeFile(path.join(iosLocDir, "marketing_url.txt"), snap.ios.marketingUrl + "\n", "utf8");

    const google = snap.googleListings[loc];
    const andLocDir = path.join(metaDir, "fastlane/android", google.storeLocale);
    await fs.mkdir(path.join(andLocDir, "changelogs"), { recursive: true });
    await fs.writeFile(path.join(andLocDir, "title.txt"), google.title + "\n", "utf8");
    await fs.writeFile(path.join(andLocDir, "short_description.txt"), google.shortDescription + "\n", "utf8");
    await fs.writeFile(path.join(andLocDir, "full_description.txt"), google.fullDescription + "\n", "utf8");
    await fs.writeFile(
      path.join(andLocDir, "changelogs", `${snap.android.versionCode}.txt`),
      google.releaseNotes + "\n",
      "utf8"
    );
  }
}

async function captureRawAppScreens(browser, generatedFiles) {
  const rawDir = path.join(OUT_DIR, "raw");
  await fs.mkdir(rawDir, { recursive: true });

  const captureTargets = [
    { profile: "appstore", form: "phone", width: 410, height: 830, locales: ALL_LOCALES },
    { profile: "play", form: "phone", width: 410, height: 760, locales: ALL_LOCALES },
    { profile: "appstore", form: "tablet", width: 880, height: 1120, locales: FRAMED_LOCALES },
    { profile: "play", form: "tablet", width: 840, height: 1260, locales: FRAMED_LOCALES },
  ];

  for (const target of captureTargets) {
    const ctx = await browser.newContext({
      viewport: { width: target.width, height: target.height },
      deviceScaleFactor: 2,
      colorScheme: "dark",
    });
    await attachDistRouter(ctx);

    for (const locale of target.locales) {
      for (const slide of SCREENSHOT_SLIDES) {
        const page = await ctx.newPage();
        if (slide.capturePreset === "local") {
          await page.addInitScript(() => {
            try {
              localStorage.setItem("psy.cards:country", "CH");
            } catch {}
          });
        } else {
          await page.addInitScript(() => {
            try {
              localStorage.setItem("psy.cards:country", "DE");
            } catch {}
          });
        }

        const route = slide.captureRoute[locale] || slide.captureRoute.en;
        await page.goto(`https://psy.cards${route}`, { waitUntil: "networkidle" });
        await page.evaluate(() => document.fonts.ready);

        await page.evaluate(
          ({ isAppStore, preset }) => {
            // Hide preview ribbon, PWA install toast, and standalone splash
            document.querySelectorAll(".preview-banner, .pwa-shell, #psy-app-splash").forEach((el) => {
              /** @type {HTMLElement} */ (el).style.display = "none";
            });

            // Freeze CSS transitions so 3D card flips settle instantaneously & hide web-only nav links (Extras / Vision)
            const baseStyle = document.createElement("style");
            baseStyle.textContent = `
              *, *::before, *::after {
                transition-duration: 0s !important;
                animation-duration: 0s !important;
              }
              header a[href*="/extras"],
              header a[href*="/vision"] {
                display: none !important;
              }
            `;
            document.head.appendChild(baseStyle);

            if (isAppStore) {
              // Enforce exact Guideline 2.3.1 parity with AppStore PSY_DISABLED_FEATURES
              const style = document.createElement("style");
              style.textContent = `
                .body-dock,
                [data-personal],
                [data-body-open],
                [data-cart-open],
                [data-unreviewed="true"],
                [data-unreviewed-toggle],
                a[href*="dose.wiki"],
                a[href*="erowid.org"],
                a[href*="isomerdesign"] {
                  display: none !important;
                }
              `;
              document.head.appendChild(style);
            }

            if (preset === "card-back" || preset === "local") {
              const backRadio = document.querySelector('input.psy-deck__radio[value="back"]');
              if (backRadio instanceof HTMLInputElement) {
                backRadio.checked = true;
                backRadio.dispatchEvent(new Event("change", { bubbles: true }));
              }
            }
          },
          { isAppStore: target.profile === "appstore", preset: slide.capturePreset }
        );

        await page.waitForTimeout(140);

        const fileName = `${target.profile}-${target.form}-${locale}-${slide.id}.png`;
        const outPath = path.join(rawDir, fileName);
        await page.screenshot({ path: outPath, type: "png" });
        generatedFiles[`raw/${fileName}`] = `/assets/store/raw/${fileName}`;
        await page.close();
      }
    }
    await ctx.close();
  }
}

function buildFramedSlideHtml({
  width,
  height,
  fontUrl,
  brandSvg,
  rawImageUrl,
  eyebrow,
  headline,
  caption,
  accent,
  isApple,
  isTablet,
}) {
  const padX = Math.round(width * (isTablet ? 0.082 : 0.076));
  const topY = Math.round(height * (isTablet ? 0.052 : 0.058));
  const logoPx = Math.round(width * (isTablet ? 0.044 : 0.060));
  const headPx = Math.round(width * (isTablet ? 0.052 : 0.066));
  const capPx = Math.round(width * (isTablet ? 0.023 : 0.030));
  const outerR = Math.round(width * (isTablet ? 0.038 : 0.076));
  const bezel = Math.round(width * (isTablet ? 0.014 : 0.020));
  const statusH = Math.round(width * (isTablet ? 0.030 : 0.060));

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  @font-face {
    font-family: "Satoshi";
    src: url("${fontUrl}") format("woff2");
    font-weight: 300 900;
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: ${width}px;
    height: ${height}px;
    overflow: hidden;
    font-family: "Satoshi", system-ui, -apple-system, sans-serif;
    color: #f5f5f5;
    background:
      radial-gradient(${Math.round(width * 0.78)}px ${Math.round(height * 0.34)}px at 50% 12%, ${accent}42, transparent 72%),
      radial-gradient(${Math.round(width * 0.65)}px ${Math.round(height * 0.32)}px at 84% 82%, rgba(99, 173, 221, 0.22), transparent 72%),
      linear-gradient(180deg, #121722 0%, #0b0b0c 56%, #08090c 100%);
    padding: ${topY}px ${padX}px ${Math.round(height * 0.034)}px;
    display: flex;
    flex-direction: column;
    gap: ${Math.round(height * 0.018)}px;
  }
  .top-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: ${Math.round(logoPx * 0.24)}px;
  }
  .brand-mark {
    width: ${logoPx}px;
    height: ${logoPx}px;
  }
  .brand-mark svg { width: 100%; height: 100%; display: block; }
  .brand-word {
    font-size: ${Math.round(logoPx * 0.44)}px;
    font-weight: 900;
    letter-spacing: 0.06em;
  }
  .brand-word span { color: #63addd; }
  .eyebrow-pill {
    padding: ${Math.round(logoPx * 0.16)}px ${Math.round(logoPx * 0.36)}px;
    border-radius: 999px;
    background: ${accent}22;
    border: 2px solid ${accent}78;
    color: ${accent};
    font-size: ${Math.round(width * (isTablet ? 0.016 : 0.021))}px;
    font-weight: 800;
    letter-spacing: 0.09em;
    white-space: nowrap;
  }
  h1 {
    font-size: ${headPx}px;
    font-weight: 900;
    line-height: 1.04;
    letter-spacing: -0.025em;
    color: #ffffff;
    text-wrap: balance;
  }
  .caption {
    font-size: ${capPx}px;
    font-weight: 500;
    line-height: 1.36;
    color: rgba(245, 245, 245, 0.78);
    margin-bottom: ${Math.round(height * 0.008)}px;
  }
  .device {
    flex: 1;
    min-height: 0;
    border-radius: ${outerR}px;
    padding: ${bezel}px;
    background: linear-gradient(155deg, ${accent} 0%, #2a2d36 38%, #14161c 100%);
    box-shadow:
      0 ${Math.round(height * 0.018)}px ${Math.round(width * 0.07)}px rgba(0, 0, 0, 0.80),
      inset 0 2px 0 rgba(255, 255, 255, 0.25);
    display: flex;
    flex-direction: column;
  }
  .screen {
    flex: 1;
    min-height: 0;
    border-radius: ${Math.max(12, outerR - bezel)}px;
    overflow: hidden;
    background: #0b0b0c;
    display: flex;
    flex-direction: column;
  }
  .statusbar {
    height: ${statusH}px;
    padding: 0 ${Math.round(width * 0.048)}px;
    background: #0b0b0c;
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: ${Math.round(statusH * 0.36)}px;
    font-weight: 700;
    flex: none;
  }
  .island {
    width: ${Math.round(width * 0.22)}px;
    height: ${Math.round(statusH * 0.52)}px;
    border-radius: 999px;
    background: #000;
  }
  .viewport {
    flex: 1;
    min-height: 0;
    overflow: hidden;
  }
  .viewport img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: top center;
    display: block;
  }
</style>
</head>
<body>
  <div class="top-row">
    <div class="brand">
      <div class="brand-mark">${brandSvg}</div>
      <div class="brand-word">PSY<span>.</span>CARDS</div>
    </div>
    <div class="eyebrow-pill">${escapeHtml(eyebrow)}</div>
  </div>
  <h1>${escapeHtml(headline)}</h1>
  <p class="caption">${escapeHtml(caption)}</p>
  <div class="device">
    <div class="screen">
      <div class="statusbar">
        <span>09:41</span>
        ${isApple && !isTablet ? '<span class="island"></span>' : "<span></span>"}
        <span>100%</span>
      </div>
      <div class="viewport">
        <img src="${rawImageUrl}" alt="" />
      </div>
    </div>
  </div>
</body>
</html>`;
}

function buildPromoGraphicHtml({
  width,
  height,
  fontUrl,
  brandSvg,
  frontShotUrl,
  backShotUrl,
  eyebrow,
  headline,
  subline,
  badges,
}) {
  const sc = width / 1024;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  @font-face {
    font-family: "Satoshi";
    src: url("${fontUrl}") format("woff2");
    font-weight: 300 900;
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    position: relative;
    width: ${width}px;
    height: ${height}px;
    overflow: hidden;
    font-family: "Satoshi", system-ui, -apple-system, sans-serif;
    color: #f5f5f5;
    background:
      radial-gradient(${Math.round(520 * sc)}px ${Math.round(380 * sc)}px at 78% 36%, rgba(99, 173, 221, 0.30), transparent 72%),
      radial-gradient(${Math.round(440 * sc)}px ${Math.round(340 * sc)}px at 92% 86%, rgba(244, 122, 66, 0.26), transparent 72%),
      radial-gradient(${Math.round(420 * sc)}px ${Math.round(300 * sc)}px at 16% 12%, rgba(153, 198, 89, 0.18), transparent 72%),
      linear-gradient(135deg, #121a28 0%, #0b0c10 56%, #130f18 100%);
    padding: ${Math.round(46 * sc)}px ${Math.round(54 * sc)}px;
    display: flex;
    align-items: center;
  }
  .copy-col {
    width: 58%;
    height: 100%;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    z-index: 5;
  }
  .brand-row {
    display: flex;
    align-items: center;
    gap: ${Math.round(14 * sc)}px;
  }
  .mark {
    width: ${Math.round(64 * sc)}px;
    height: ${Math.round(64 * sc)}px;
  }
  .mark svg { width: 100%; height: 100%; display: block; }
  .wordmark {
    font-size: ${Math.round(27 * sc)}px;
    font-weight: 900;
    letter-spacing: 0.05em;
    line-height: 1;
  }
  .wordmark span { color: #63addd; }
  .eyebrow {
    margin-top: ${Math.round(5 * sc)}px;
    font-size: ${Math.round(11.5 * sc)}px;
    font-weight: 800;
    letter-spacing: 0.12em;
    color: #99c659;
  }
  .headline {
    font-size: ${Math.round(48 * sc)}px;
    font-weight: 900;
    line-height: 1.03;
    letter-spacing: -0.025em;
    color: #ffffff;
    margin-top: ${Math.round(12 * sc)}px;
    text-wrap: balance;
  }
  .subline {
    font-size: ${Math.round(18 * sc)}px;
    font-weight: 500;
    line-height: 1.38;
    color: rgba(245, 245, 245, 0.78);
    margin-top: ${Math.round(12 * sc)}px;
  }
  .badges {
    display: flex;
    flex-wrap: wrap;
    gap: ${Math.round(9 * sc)}px;
  }
  .badge {
    padding: ${Math.round(7 * sc)}px ${Math.round(14 * sc)}px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.08);
    border: 1px solid rgba(255, 255, 255, 0.17);
    font-size: ${Math.round(12.5 * sc)}px;
    font-weight: 700;
    color: #f5f5f5;
  }
  .fanned-stage {
    position: absolute;
    right: ${Math.round(36 * sc)}px;
    top: 0;
    bottom: 0;
    width: 40%;
  }
  .mock-card {
    position: absolute;
    width: ${Math.round(212 * sc)}px;
    height: ${Math.round(378 * sc)}px;
    border-radius: ${Math.round(24 * sc)}px;
    padding: ${Math.round(4 * sc)}px;
    box-shadow: 0 ${Math.round(22 * sc)}px ${Math.round(54 * sc)}px rgba(0, 0, 0, 0.78);
    overflow: hidden;
  }
  .mock-card img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: top center;
    border-radius: ${Math.round(20 * sc)}px;
    display: block;
  }
  .mock-card--back {
    right: ${Math.round(8 * sc)}px;
    top: ${Math.round(78 * sc)}px;
    transform: rotate(9.5deg);
    background: linear-gradient(155deg, #f47a42, #261815);
  }
  .mock-card--front {
    left: ${Math.round(18 * sc)}px;
    top: ${Math.round(56 * sc)}px;
    transform: rotate(-5.5deg);
    background: linear-gradient(155deg, #99c659, #182315);
  }
</style>
</head>
<body>
  <div class="copy-col">
    <div class="brand-row">
      <div class="mark">${brandSvg}</div>
      <div>
        <div class="wordmark">PSY<span>.</span>CARDS</div>
        <div class="eyebrow">${escapeHtml(eyebrow)}</div>
      </div>
    </div>
    <div>
      <h1 class="headline">${escapeHtml(headline)}</h1>
      <p class="subline">${escapeHtml(subline)}</p>
    </div>
    <div class="badges">
      ${badges.map((b) => `<span class="badge">${escapeHtml(b)}</span>`).join("")}
    </div>
  </div>
  <div class="fanned-stage">
    <div class="mock-card mock-card--back"><img src="${backShotUrl}" alt="" /></div>
    <div class="mock-card mock-card--front"><img src="${frontShotUrl}" alt="" /></div>
  </div>
</body>
</html>`;
}

async function renderCompositeGraphicsAndScreenshots(browser, tmpDir, generatedFiles) {
  const fontUrl = pathToFileURL(path.join(PUBLIC_DIR, "fontshare/fonts/Satoshi-Variable.woff2")).href;
  const brandSvg = renderBrandMarkSvg({ uid: "storemark", markScale: 1.05, translateY: 2, withShadow: true });

  // 1. Google Play Feature Graphics (1024×500 for every locale) + 1920×1080 Hero
  const graphicsDir = path.join(OUT_DIR, "graphics");
  await fs.mkdir(graphicsDir, { recursive: true });

  for (const loc of ALL_LOCALES) {
    const frontUrl = pathToFileURL(path.join(OUT_DIR, `raw/play-phone-${loc}-two-sided-card.png`)).href;
    const backUrl = pathToFileURL(path.join(OUT_DIR, `raw/play-phone-${loc}-risks-and-emergency.png`)).href;
    const html = buildPromoGraphicHtml({
      width: 1024,
      height: 500,
      fontUrl,
      brandSvg,
      frontShotUrl: frontUrl,
      backShotUrl: backUrl,
      eyebrow: FEATURE_GRAPHIC_COPY.eyebrow[loc],
      headline: FEATURE_GRAPHIC_COPY.headline[loc],
      subline: FEATURE_GRAPHIC_COPY.subline[loc],
      badges: FEATURE_GRAPHIC_COPY.badges[loc],
    });
    const htmlPath = path.join(tmpDir, `fg-${loc}.html`);
    await fs.writeFile(htmlPath, html, "utf8");

    const ctx = await browser.newContext({ viewport: { width: 1024, height: 500 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    await page.goto(pathToFileURL(htmlPath).href, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(80);
    const outName = `google-play-feature-graphic-${loc}-1024x500.png`;
    await page.screenshot({ path: path.join(graphicsDir, outName), type: "png" });
    generatedFiles[`graphics/${outName}`] = `/assets/store/graphics/${outName}`;
    await ctx.close();
  }

  // 1920×1080 Promo Hero
  {
    const frontUrl = pathToFileURL(path.join(OUT_DIR, "raw/play-phone-en-two-sided-card.png")).href;
    const backUrl = pathToFileURL(path.join(OUT_DIR, "raw/play-phone-en-risks-and-emergency.png")).href;
    const heroHtml = buildPromoGraphicHtml({
      width: 1920,
      height: 1080,
      fontUrl,
      brandSvg,
      frontShotUrl: frontUrl,
      backShotUrl: backUrl,
      eyebrow: FEATURE_GRAPHIC_COPY.eyebrow.en,
      headline: FEATURE_GRAPHIC_COPY.headline.en,
      subline: FEATURE_GRAPHIC_COPY.subline.en,
      badges: FEATURE_GRAPHIC_COPY.badges.en,
    });
    const htmlPath = path.join(tmpDir, "hero-1920.html");
    await fs.writeFile(htmlPath, heroHtml, "utf8");
    const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    await page.goto(pathToFileURL(htmlPath).href, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(80);
    const outName = "promo-hero-en-1920x1080.png";
    await page.screenshot({ path: path.join(graphicsDir, outName), type: "png" });
    generatedFiles[`graphics/${outName}`] = `/assets/store/graphics/${outName}`;
    await ctx.close();
  }

  // 2. Framed Store Screenshot Decks across iPhone 6.9", iPad 13", Android Phone, Android 10" Tablet
  const deviceSpecs = [
    { id: "iphone-69", w: 1320, h: 2868, isApple: true, isTablet: false, rawPrefix: "appstore-phone" },
    { id: "ipad-13", w: 2064, h: 2752, isApple: true, isTablet: true, rawPrefix: "appstore-tablet" },
    { id: "android-phone", w: 1080, h: 1920, isApple: false, isTablet: false, rawPrefix: "play-phone" },
    { id: "android-tablet", w: 1600, h: 2560, isApple: false, isTablet: true, rawPrefix: "play-tablet" },
  ];

  for (const spec of deviceSpecs) {
    const ctx = await browser.newContext({
      viewport: { width: spec.w, height: spec.h },
      deviceScaleFactor: 1,
    });
    const page = await ctx.newPage();

    for (const loc of FRAMED_LOCALES) {
      const shotDir = path.join(OUT_DIR, "screenshots", spec.id, loc);
      await fs.mkdir(shotDir, { recursive: true });

      for (const slide of SCREENSHOT_SLIDES) {
        const rawPath = path.join(OUT_DIR, `raw/${spec.rawPrefix}-${loc}-${slide.id}.png`);
        const html = buildFramedSlideHtml({
          width: spec.w,
          height: spec.h,
          fontUrl,
          brandSvg,
          rawImageUrl: pathToFileURL(rawPath).href,
          eyebrow: slide.eyebrow[loc],
          headline: slide.headline[loc],
          caption: slide.caption[loc],
          accent: slide.accentHex,
          isApple: spec.isApple,
          isTablet: spec.isTablet,
        });
        const htmlPath = path.join(tmpDir, `${spec.id}-${loc}-${slide.id}.html`);
        await fs.writeFile(htmlPath, html, "utf8");
        await page.goto(pathToFileURL(htmlPath).href, { waitUntil: "load" });
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(50);

        const outFile = `0${slide.index}-${slide.id}.png`;
        await page.screenshot({ path: path.join(shotDir, outFile), type: "png" });
        generatedFiles[`screenshots/${spec.id}/${loc}/${outFile}`] =
          `/assets/store/screenshots/${spec.id}/${loc}/${outFile}`;
      }
    }
    await ctx.close();
  }
}

async function main() {
  try {
    await fs.access(path.join(DIST_DIR, "index.html"));
  } catch {
    throw new Error("packages/web/dist not found — run `pnpm build` first.");
  }

  await fs.mkdir(OUT_DIR, { recursive: true });
  const snap = buildStorePublicationSnapshot();
  const generatedFiles = {};

  console.log("1/4 Rendering Apple App Store (1024×1024 opaque) & Google Play (512×512) icons…");
  await renderIcons(generatedFiles);

  console.log("2/4 Writing Fastlane metadata tree, Data Safety CSV & App Review notes…");
  await writeMetadataBundle(snap, generatedFiles);

  const browser = await chromium.launch().catch(() => chromium.launch({ channel: "chrome" }));
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "psy-store-"));

  try {
    console.log("3/4 Capturing live UI screens across AppStore (stripped) & Google Play profiles…");
    await captureRawAppScreens(browser, generatedFiles);

    console.log("4/4 Compositing Feature Graphics (1024×500) & Store Screenshot Decks…");
    await renderCompositeGraphicsAndScreenshots(browser, tmpDir, generatedFiles);
  } finally {
    await browser.close();
    await fs.rm(tmpDir, { recursive: true, force: true });
  }

  const manifest = {
    generatedAt: new Date().toISOString(),
    locales: ALL_LOCALES,
    framedLocales: FRAMED_LOCALES,
    fileCount: Object.keys(generatedFiles).length,
    files: generatedFiles,
  };
  await fs.writeFile(
    path.join(OUT_DIR, "manifest.json"),
    JSON.stringify(manifest, null, 2) + "\n",
    "utf8"
  );

  // Sync generated assets into dist/assets/store so static previews serve them immediately
  const distStoreDir = path.join(DIST_DIR, "assets/store");
  await fs.rm(distStoreDir, { recursive: true, force: true }).catch(() => {});
  await fs.cp(OUT_DIR, distStoreDir, { recursive: true }).catch(() => {});

  console.log(`✓ Generated ${manifest.fileCount} store publication assets in packages/web/public/assets/store/`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
