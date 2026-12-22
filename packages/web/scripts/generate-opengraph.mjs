#!/usr/bin/env node
/**
 * Regenerates `packages/web/public/assets/opengraph.jpg` (1200 × 630), used as
 * both the GitHub README hero screenshot and the site-wide OpenGraph preview.
 *
 * Renders the real built `/combos/` matrix + search modal (desktop) and `/dmt/`
 * substance card (mobile) directly from `packages/web/dist/` via Playwright
 * request interception (no local server or port binding needed), then composites
 * the macOS & iPhone frames, the vector Liquid Glass Ψ lotus mark, and the
 * Satoshi Black `PSY.CARDS` wordmark.
 *
 * Usage: node packages/web/scripts/generate-opengraph.mjs
 */
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { renderBrandMarkSvg } from "../../shared/lib/brand-logo.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIR = path.resolve(__dirname, "..");
const DIST_DIR = path.join(WEB_DIR, "dist");
const PUBLIC_DIR = path.join(WEB_DIR, "public");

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

async function main() {
  try {
    await fs.access(path.join(DIST_DIR, "index.html"));
  } catch {
    throw new Error("packages/web/dist not found — run `pnpm build` first.");
  }

  const browser = await chromium.launch().catch(() => chromium.launch({ channel: "chrome" }));
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "psy-og-"));

  try {
    // 1. Capture live desktop `/combos/` view with Universal Search palette open
    const desktopCtx = await browser.newContext({
      viewport: { width: 1380, height: 760 },
      deviceScaleFactor: 2,
      colorScheme: "dark",
    });
    await attachDistRouter(desktopCtx);
    const desktopPage = await desktopCtx.newPage();
    await desktopPage.goto("https://psy.cards/combos/", { waitUntil: "networkidle" });
    await desktopPage.evaluate(() => document.fonts.ready);
    // Open search palette (Cmd+K / search trigger) if present, and hide any preview ribbon/PWA toast
    await desktopPage.evaluate(() => {
      document.querySelectorAll(".preview-banner, .pwa-shell").forEach((el) => {
        /** @type {HTMLElement} */ (el).style.display = "none";
      });
      const trigger =
        document.querySelector("[data-search-trigger]") ||
        document.querySelector(".search-trigger") ||
        document.querySelector('button[aria-label*="Search" i]');
      if (trigger instanceof HTMLElement) trigger.click();
      else window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", metaKey: true, bubbles: true }));
    });
    await desktopPage.waitForTimeout(260);
    const desktopPngPath = path.join(tmpDir, "desktop.png");
    await desktopPage.screenshot({ path: desktopPngPath, type: "png" });
    await desktopCtx.close();

    // 2. Capture live mobile `/dmt/` card view
    const mobileCtx = await browser.newContext({
      viewport: { width: 390, height: 780 },
      deviceScaleFactor: 2,
      colorScheme: "dark",
    });
    await attachDistRouter(mobileCtx);
    const mobilePage = await mobileCtx.newPage();
    await mobilePage.goto("https://psy.cards/dmt/", { waitUntil: "networkidle" });
    await mobilePage.evaluate(() => document.fonts.ready);
    await mobilePage.evaluate(() => {
      document.querySelectorAll(".pwa-shell").forEach((el) => {
        /** @type {HTMLElement} */ (el).style.display = "none";
      });
    });
    await mobilePage.waitForTimeout(220);
    const mobilePngPath = path.join(tmpDir, "mobile.png");
    await mobilePage.screenshot({ path: mobilePngPath, type: "png" });
    await mobileCtx.close();

    // 3. Composite the 1200×630 hero OpenGraph / GitHub README showcase
    const fontUrl = pathToFileURL(path.join(PUBLIC_DIR, "fontshare/fonts/Satoshi-Variable.woff2")).href;
    const desktopUrl = pathToFileURL(desktopPngPath).href;
    const mobileUrl = pathToFileURL(mobilePngPath).href;
    const logoSvg = renderBrandMarkSvg({ uid: "oglogo", markScale: 1.05, translateY: 2, withShadow: true });

    const html = `<!doctype html>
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
    width: 1200px;
    height: 630px;
    overflow: hidden;
    font-family: "Satoshi", system-ui, -apple-system, sans-serif;
    color: #f5f5f5;
    background:
      radial-gradient(560px 360px at 50% 4%, rgba(56, 139, 218, 0.34), transparent 72%),
      radial-gradient(520px 420px at 96% 86%, rgba(244, 122, 66, 0.30), transparent 72%),
      radial-gradient(480px 380px at 6% 92%, rgba(221, 86, 140, 0.24), transparent 72%),
      #06070a;
  }

  /* Desktop macOS Browser Window */
  .mac-window {
    position: absolute;
    left: 46px;
    top: 18px;
    width: 1108px;
    height: 594px;
    border-radius: 14px;
    overflow: hidden;
    background: #0d0e11;
    border: 1px solid rgba(255, 255, 255, 0.13);
    box-shadow:
      0 30px 80px rgba(0, 0, 0, 0.78),
      inset 0 1px 0 rgba(255, 255, 255, 0.08);
  }
  .mac-bar {
    height: 36px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 14px;
    background: #17181c;
    border-bottom: 1px solid rgba(255, 255, 255, 0.07);
  }
  .mac-dots {
    display: flex;
    gap: 7px;
    width: 140px;
  }
  .mac-dots span {
    width: 10px;
    height: 10px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.16);
  }
  .mac-url {
    width: 390px;
    height: 23px;
    border-radius: 6px;
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(255, 255, 255, 0.08);
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 11.5px;
    font-weight: 600;
    color: rgba(255, 255, 255, 0.78);
    letter-spacing: 0.01em;
  }
  .mac-spacer { width: 140px; }
  .mac-viewport {
    position: relative;
    width: 100%;
    height: calc(100% - 36px);
    overflow: hidden;
  }
  .mac-viewport img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: top center;
    display: block;
  }
  .mac-vignette {
    position: absolute;
    inset: 0;
    background:
      radial-gradient(460px 300px at 47% 64%, rgba(6, 8, 12, 0.56), transparent 78%),
      linear-gradient(180deg, transparent 52%, rgba(6, 8, 12, 0.72) 100%);
    pointer-events: none;
  }

  /* iPhone Mobile Frame on Right */
  .iphone {
    position: absolute;
    right: 62px;
    top: 46px;
    width: 266px;
    height: 556px;
    border-radius: 38px;
    background: #101115;
    border: 2px solid rgba(255, 255, 255, 0.17);
    box-shadow:
      -18px 24px 64px rgba(0, 0, 0, 0.82),
      0 0 0 1px rgba(0, 0, 0, 0.65);
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }
  .iphone-status {
    height: 36px;
    padding: 0 20px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    background: #0b0b0c;
    font-size: 11.5px;
    font-weight: 700;
    color: #f5f5f5;
    position: relative;
    z-index: 2;
  }
  .iphone-island {
    width: 76px;
    height: 21px;
    border-radius: 999px;
    background: #000;
  }
  .iphone-screen {
    flex: 1;
    overflow: hidden;
    position: relative;
  }
  .iphone-screen img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: top center;
    display: block;
  }
  .iphone-bottom-bar {
    height: 44px;
    padding: 6px 14px 10px;
    background: rgba(16, 17, 21, 0.94);
    border-top: 1px solid rgba(255, 255, 255, 0.08);
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .iphone-pill {
    width: 100%;
    height: 26px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.08);
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 11px;
    font-weight: 600;
    color: rgba(255, 255, 255, 0.85);
  }

  /* Centerpiece Brand Overlay (Liquid Glass Ψ Lotus + PSY.CARDS Wordmark) */
  .hero-brand {
    position: absolute;
    left: 50%;
    bottom: 24px;
    transform: translateX(-50%);
    display: flex;
    flex-direction: column;
    align-items: center;
    z-index: 10;
    pointer-events: none;
  }
  .hero-logo {
    width: 376px;
    height: 268px;
    margin-bottom: -24px;
    display: flex;
    align-items: center;
    justify-content: center;
    filter: drop-shadow(0 18px 36px rgba(0, 0, 0, 0.72));
  }
  .hero-logo svg {
    width: 100%;
    height: auto;
    display: block;
  }
  .hero-wordmark {
    font-size: 114px;
    font-weight: 900;
    line-height: 0.94;
    letter-spacing: 0.01em;
    color: #ffffff;
    text-shadow:
      0 10px 36px rgba(0, 0, 0, 0.82),
      0 2px 8px rgba(0, 0, 0, 0.65);
    white-space: nowrap;
  }
</style>
</head>
<body>
  <div class="mac-window">
    <div class="mac-bar">
      <div class="mac-dots"><span></span><span></span><span></span></div>
      <div class="mac-url">psy.cards/combos/</div>
      <div class="mac-spacer"></div>
    </div>
    <div class="mac-viewport">
      <img src="${desktopUrl}" alt="" />
      <div class="mac-vignette"></div>
    </div>
  </div>

  <div class="iphone">
    <div class="iphone-status">
      <span>09:41</span>
      <span class="iphone-island"></span>
      <span>5G 100%</span>
    </div>
    <div class="iphone-screen">
      <img src="${mobileUrl}" alt="" />
    </div>
    <div class="iphone-bottom-bar">
      <div class="iphone-pill">psy.cards</div>
    </div>
  </div>

  <div class="hero-brand">
    <div class="hero-logo">${logoSvg}</div>
    <div class="hero-wordmark">PSY.CARDS</div>
  </div>
</body>
</html>`;

    const compHtmlPath = path.join(tmpDir, "composite.html");
    await fs.writeFile(compHtmlPath, html, "utf8");

    const compCtx = await browser.newContext({
      viewport: { width: 1200, height: 630 },
      deviceScaleFactor: 2,
    });
    const compPage = await compCtx.newPage();
    await compPage.goto(pathToFileURL(compHtmlPath).href, { waitUntil: "load" });
    await compPage.evaluate(() => document.fonts.ready);
    await compPage.waitForTimeout(120);

    // Render at 1200×630 CSS px (1x viewport screenshot or crisp downsampled)
    await compCtx.close();
    const outCtx = await browser.newContext({
      viewport: { width: 1200, height: 630 },
      deviceScaleFactor: 1,
    });
    const outPage = await outCtx.newPage();
    await outPage.goto(pathToFileURL(compHtmlPath).href, { waitUntil: "load" });
    await outPage.evaluate(() => document.fonts.ready);
    await outPage.waitForTimeout(120);

    const outPath = path.join(PUBLIC_DIR, "assets/opengraph.jpg");
    await outPage.screenshot({
      path: outPath,
      type: "jpeg",
      quality: 92,
    });
    await outCtx.close();

    // Keep dist/assets/opengraph.jpg in sync if dist exists
    await fs.copyFile(outPath, path.join(DIST_DIR, "assets/opengraph.jpg")).catch(() => {});
    console.log("✓ Regenerated packages/web/public/assets/opengraph.jpg");
  } finally {
    await browser.close();
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
