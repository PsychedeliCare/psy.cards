/** Reads slides, icons and styles from the built guide page. */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { WEB } from "./config.mjs";

const pagePath = (guide, lang) => join(WEB, "dist", lang === "en" ? "" : lang, "guides", guide, "index.html");

export function buildGuide(guide, languages, force) {
  if (!force && languages.every((lang) => existsSync(pagePath(guide, lang)))) return;
  console.log("Building the website, the source of the slides …");
  execFileSync("pnpm", ["build"], { cwd: WEB, stdio: ["ignore", "ignore", "inherit"] });
}

export async function readGuide(browser, guide, lang) {
  const html = readFileSync(pagePath(guide, lang), "utf8");
  const page = await (await browser.newContext({ javaScriptEnabled: true })).newPage();
  await page.route("**/*", (route) => route.abort());
  // Parsed, not run: scripts in a DOMParser document never execute.
  const content = await page.evaluate((source) => {
    const doc = new DOMParser().parseFromString(source, "text/html");
    const symbols = {};
    for (const symbol of doc.querySelectorAll("symbol[id]")) symbols[symbol.id] ??= symbol.outerHTML;
    doc.querySelectorAll("symbol").forEach((symbol) => symbol.remove());
    const slides = {};
    for (const slide of doc.querySelectorAll("[data-guide-slide]")) {
      // Every slide is put on the page twice, so nothing may carry an id.
      [slide, ...slide.querySelectorAll("*")].forEach((el) => ["id", "aria-labelledby", "data-inline-card", "data-combo", "data-substance"].forEach((name) => el.removeAttribute(name)));
      slide.querySelectorAll(".gd-sr, .gd-partners, .gd-start, script").forEach((el) => el.remove());
      slide.querySelectorAll("a").forEach((a) => a.removeAttribute("href"));
      slides[slide.dataset.guideSlide] = { html: slide.outerHTML, hue: slide.dataset.hue, text: slide.textContent.replace(/\s+/g, " ").trim() };
    }
    return { slides, symbols, styles: [...doc.querySelectorAll('link[rel="stylesheet"]')].map((link) => link.getAttribute("href")) };
  }, html);
  await page.context().close();

  // Read here, once: the website may be rebuilt while videos render.
  const fonts = {};
  const css = content.styles.map((href) => readFileSync(join(WEB, "dist", href), "utf8")).join("\n")
    .replace(/url\(\/_astro\/([^)]+)\)/g, (_, file) => {
      if (file.endsWith(".woff2")) fonts[basename(file)] ??= readFileSync(join(WEB, "dist/_astro", basename(file)));
      return `url(assets/${basename(file)})`;
    });
  return { ...content, css, fonts };
}
