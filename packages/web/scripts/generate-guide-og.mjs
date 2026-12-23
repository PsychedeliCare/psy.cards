#!/usr/bin/env node
/**
 * Draws the sharing images of /guides/chemsex, one per language, to
 * public/assets/guides/chemsex-<locale>.jpg (1200 × 630).
 *
 * Usage: node --experimental-strip-types scripts/generate-guide-og.mjs
 */
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { drawMolecule } from "../src/lib/molecule-svg.ts";

const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const asset = (file) => pathToFileURL(path.join(web, "public", file)).href;

// Left to right; the last entry lies on top, so the middle card comes last.
const cards = [
  { id: "methamphetamine", color: "#f47a42", angle: -27 },
  { id: "poppers", color: "#4fc3b0", angle: 27 },
  { id: "4-mmc", color: "#f9ba3f", angle: -18 },
  { id: "cocaine", color: "#b881b9", angle: 18 },
  { id: "mdma", color: "#99c659", angle: -9 },
  { id: "ketamine", color: "#898cc8", angle: 9 },
  { id: "ghb", color: "#dd568c", angle: 0 },
];

const escape = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;");

function molecule(id) {
  const { viewBox, bonds, labels } = drawMolecule(id);
  const text = labels.map((label) => {
    const parts = label.parts.map((part) => (part.sub ? `<tspan font-size="10" dy="4">${part.text}</tspan>` : `<tspan>${part.text}</tspan>`)).join("");
    const hydrogen = label.hydrogenAbove || label.hydrogenBelow
      ? `<text x="${label.x}" y="${label.y + (label.hydrogenAbove ? -14 : 14)}" text-anchor="middle" dominant-baseline="central">H</text>` : "";
    return `<text x="${label.x}" y="${label.y}" text-anchor="${label.anchor}" dominant-baseline="central">${parts}</text>${hydrogen}`;
  }).join("");
  return `<svg viewBox="${viewBox}">${bonds.map((d) => `<path d="${d}"/>`).join("")}${text}</svg>`;
}

const page = (locale, cover) => `<!doctype html><html lang="${locale}"><meta charset="utf-8"><style>
@font-face { font-family: Satoshi; src: url("${asset("fontshare/fonts/Satoshi-Variable.woff2")}"); font-weight: 300 900; }
* { box-sizing: border-box; margin: 0; }
body { position: relative; width: 1200px; height: 630px; overflow: hidden; color: #f5f5f5; font-family: Satoshi, sans-serif;
  background: radial-gradient(620px 520px at 76% 46%, #dd568c3d, transparent 72%), radial-gradient(520px 420px at 100% 100%, #898cc83d, transparent 72%), radial-gradient(560px 420px at 0% 0%, #f47a4226, transparent 72%), #0b0b0c; }
.edge { position: absolute; inset: 0 0 auto; height: 10px; background: linear-gradient(90deg, #f47a42, #f9ba3f, #99c659, #63addd, #898cc8, #b881b9, #dd568c); }
.text { position: absolute; left: 64px; top: 0; bottom: 0; width: 510px; display: flex; flex-direction: column; justify-content: center; }
.kicker { color: #c9c9cd; font-size: 25px; font-weight: 500; line-height: 1.25; text-wrap: balance; }
h1 { margin: 10px 0 22px -6px; padding-bottom: 4px; font-size: 126px; font-weight: 900; letter-spacing: -0.055em; line-height: 1; width: max-content; padding-right: 0.06em;
  background: linear-gradient(95deg, #f47a42, #f9ba3f 26%, #99c659 52%, #63addd 78%, #898cc8); -webkit-background-clip: text; color: transparent; }
.sub { font-size: 37px; font-weight: 700; letter-spacing: -0.02em; line-height: 1.16; text-wrap: balance; }
.by { display: flex; align-items: center; gap: 16px; margin-top: 46px; font-size: 24px; font-weight: 500; color: #c9c9cd; }
.by img { width: 50px; }
.by b { color: #f5f5f5; font-weight: 800; }
.fan { position: absolute; left: 897px; top: 326px; scale: 0.95; }
.card { position: absolute; width: 212px; height: 299px; left: -106px; top: -190px; padding: 22px 20px; border: 4px solid #fff; border-radius: 22px; transform-origin: 106px 470px;
  display: grid; place-items: center; box-shadow: 0 18px 44px -12px #000000b3; }
svg { width: 100%; height: 100%; overflow: visible; }
path { fill: none; stroke: #fff; stroke-width: 3.2; stroke-linecap: round; stroke-linejoin: round; }
text { fill: #fff; font: 700 17px Satoshi; }
</style>
<div class="edge"></div>
<div class="text">
  <p class="kicker">${escape(cover.kicker)}</p>
  <h1>${escape(cover.title)}</h1>
  <p class="sub">${escape(cover.sub)}</p>
  <p class="by"><img src="${asset("favicon.png")}" alt=""><span><b>Uli Mühlan</b> · UPK Basel</span></p>
</div>
<div class="fan">${cards.map(({ id, color, angle }) => `<div class="card" style="transform:${angle ? `rotate(${angle}deg)` : "translateY(-8px) scale(1.05)"};background:linear-gradient(160deg,color-mix(in oklab,${color},white 10%),color-mix(in oklab,${color},black 16%))">${molecule(id)}</div>`).join("")}</div>
</html>`;

const temp = await mkdtemp(path.join(tmpdir(), "guide-og-"));
const browser = await chromium.launch().catch(() => chromium.launch({ channel: "chrome" }));
try {
  const tab = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  for (const locale of ["en", "fr", "de", "it", "es", "pt", "pl", "ga"]) {
    const copy = JSON.parse(await readFile(path.join(web, `../shared/i18n/guides/chemsex/${locale}.json`), "utf8"));
    const file = path.join(temp, `${locale}.html`);
    await writeFile(file, page(locale, copy.slides.cover));
    await tab.goto(pathToFileURL(file).href);
    await tab.evaluate(() => document.fonts.ready);
    await tab.screenshot({ path: path.join(web, `public/assets/guides/chemsex-${locale}.jpg`), type: "jpeg", quality: 90 });
    console.log(`chemsex-${locale}.jpg`);
  }
} finally {
  await browser.close();
  await rm(temp, { recursive: true, force: true });
}
