/** A browser for reading the guide, fitting the text and checking frames. */
import { chromium } from "playwright";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { HEIGHT, WIDTH } from "./config.mjs";

export const launch = () => chromium.launch().catch(() => chromium.launch({ channel: "chrome" }));

export async function openComposition(browser, directory) {
  const context = await browser.newContext({ viewport: { width: WIDTH * 2, height: HEIGHT } });
  const page = await context.newPage();
  page.errors = [];
  page.on("pageerror", (error) => page.errors.push(error.message));
  page.on("console", (message) => message.type() === "error" && page.errors.push(message.text()));
  await page.goto(pathToFileURL(join(directory, "index.html")).href);
  await page.evaluate(() => document.fonts.ready);
  return page;
}

export const seek = (page, seconds) => page.evaluate((t) => {
  window.__timelines.carousel.time(t);
  document.getAnimations().forEach((animation) => (animation.currentTime = t * 1000));
  return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}, seconds);

/** Everything that leaves the frame or runs into something else. */
export const problems = (page) => page.evaluate(() => {
  const found = [];
  const reel = document.querySelector(".pane--picture .reel");
  const foot = reel.querySelector(".reel__foot").getBoundingClientRect();
  const name = (el) => `${el.tagName.toLowerCase()}.${(el.getAttribute("class") ?? "").split(" ")[0]} "${el.textContent.trim().slice(0, 24)}"`;
  for (const el of reel.querySelectorAll(".gd-body, .gd-face, .gd-panel, .gd-half, .gd-lane, .gd-row, .gd-aid, .gd-tile, .gd-motive, .gd-takeaway, .gd-signs li, .gd-phones, .gd-phones a, .gd-callout, .gd-survey__name, .gd-fan__name, .gd-chip, .gd-art, .reel__foot")) {
    if (getComputedStyle(el).display === "none") continue;
    if (el.scrollHeight > el.clientHeight + 3 && getComputedStyle(el).display !== "inline") found.push(`${name(el)} too tall by ${el.scrollHeight - el.clientHeight}`);
    if (el.scrollWidth > el.clientWidth + 3 && getComputedStyle(el).display !== "inline") found.push(`${name(el)} too wide by ${el.scrollWidth - el.clientWidth}`);
  }
  for (const parent of reel.querySelectorAll(".gd-face, .gd-body, .gd-half, .gd-lane, .gd-aid, .gd-row, .gd-levels, .gd-halflife, .gd-hop, .gd-convert")) {
    const parts = [...parent.children].filter((el) => getComputedStyle(el).display !== "none").map((el) => ({ el, box: el.getBoundingClientRect() }));
    for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
      const [a, b] = [parts[i].box, parts[j].box];
      if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 4 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 4) found.push(`${name(parts[i].el)} overlaps ${name(parts[j].el)}`);
    }
  }
  const boxes = [];
  const walker = document.createTreeWalker(reel, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const el = walker.currentNode.parentElement;
    if (!walker.currentNode.data.trim() || el.closest(".gd-mol, .gd-holo, .gd-hop__chips") || !el.getClientRects().length) continue;
    const range = document.createRange();
    range.selectNodeContents(walker.currentNode);
    for (const box of range.getClientRects()) if (box.width > 2) boxes.push({ el, box, text: walker.currentNode.data.trim().slice(0, 20) });
  }
  for (const { box, text, el } of boxes) {
    if (box.left < 40 || box.right > 1044) found.push(`"${text}" leaves the side margin (${Math.round(box.left)}–${Math.round(box.right)})`);
    if (box.bottom > foot.top + 2 && !el.closest(".reel__foot")) found.push(`"${text}" runs into the footer`);
  }
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const [a, b] = [boxes[i].box, boxes[j].box];
    const x = Math.min(a.right, b.right) - Math.max(a.left, b.left);
    const y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    if (x > 4 && y > Math.min(a.height, b.height) * 0.3) found.push(`"${boxes[i].text}" over "${boxes[j].text}"`);
  }
  return [...new Set(found)];
});
