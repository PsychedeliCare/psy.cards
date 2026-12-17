/** Frames of a video next to each other, with the light added on top. */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { WIDTH, WORK } from "./config.mjs";

const TIMES = [0, 0.09, 0.17, 0.27, 0.38, 0.5, 0.72, 1];

export async function contactSheet(browser, { directory, seconds, lang, slide, index }, { openComposition, seek }) {
  const page = await openComposition(browser, directory);
  const shots = [];
  for (const share of TIMES) {
    await seek(page, Math.min(share * seconds, seconds - 0.001));
    shots.push((await page.screenshot()).toString("base64"));
  }
  await page.context().close();
  const sheet = await (await browser.newContext({ viewport: { width: 4 * 540 + 50, height: 2 * 675 + 30 } })).newPage();
  await sheet.setContent(`<style>body{margin:10px;background:#555;display:grid;grid-template-columns:repeat(4,540px);gap:10px}div{position:relative;width:540px;height:675px;overflow:hidden}img{position:absolute;left:0;width:${WIDTH}px}img+img{left:-540px;mix-blend-mode:plus-lighter}</style>
    ${shots.map((shot) => `<div><img src="data:image/png;base64,${shot}"><img src="data:image/png;base64,${shot}"></div>`).join("")}`);
  const folder = join(WORK, "sheets");
  mkdirSync(folder, { recursive: true });
  const path = join(folder, `${lang}-${String(index + 1).padStart(2, "0")}-${slide.id}.jpg`);
  await sheet.screenshot({ path, type: "jpeg", quality: 88 });
  await sheet.context().close();
  return path;
}
