/**
 * Renders a guide as Instagram carousel videos (HDR, 4:5).
 *
 *   pnpm carousel chemsex                       every slide, every language
 *   pnpm carousel chemsex --lang de --slides ghb,survey
 *   pnpm carousel chemsex --preview             contact sheets instead of videos
 *   pnpm carousel chemsex --rebuild             build the website first
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { launch, openComposition, problems, seek } from "./browser.mjs";
import { compose } from "./compose.mjs";
import { FPS, MAX_SLIDES, OUT, PACKAGE, WORK } from "./config.mjs";
import { buildGuide, readGuide } from "./guide.mjs";
import { contactSheet } from "./preview.mjs";
import { renderVideo } from "./render.mjs";

const { values: options, positionals: [name] } = parseArgs({
  allowPositionals: true,
  options: { lang: { type: "string" }, slides: { type: "string" }, preview: { type: "boolean" }, rebuild: { type: "boolean" } },
});
if (!name || !existsSync(join(PACKAGE, "decks", `${name}.mjs`))) {
  console.error("Usage: pnpm carousel <guide> [--lang en,de] [--slides cover,ghb] [--preview] [--rebuild]");
  process.exit(1);
}
const { default: deck } = await import(`../decks/${name}.mjs`);
const languages = options.lang?.split(",") ?? deck.languages;
const wanted = options.slides?.split(",") ?? deck.slides.map(({ id }) => id);
const unknown = [...languages.filter((l) => !deck.copy[l]), ...wanted.filter((id) => !deck.slides.some((s) => s.id === id))];
if (unknown.length) throw new Error(`Not in the deck: ${unknown.join(", ")}`);
if (deck.slides.length > MAX_SLIDES) throw new Error(`Instagram allows ${MAX_SLIDES} slides, the deck has ${deck.slides.length}.`);

buildGuide(deck.guide, languages, options.rebuild);
const browser = await launch();
const jobs = [];
let failed = false;

const guides = {};
for (const lang of languages) guides[lang] = await readGuide(browser, deck.guide, lang);

for (const lang of languages) {
  const guide = guides[lang];
  for (const [index, slide] of deck.slides.entries()) {
    if (!wanted.includes(slide.id)) continue;
    const directory = join(WORK, name, lang, slide.id);
    const job = { directory, deck, guide, lang, slide, index };
    // The largest text size at which the slide fits.
    let issues = [];
    let seconds;
    for (let e = slide.e ?? 38; e >= 26; e -= 1) {
      ({ seconds } = compose({ ...job, e }));
      const page = await openComposition(browser, directory);
      issues = [...page.errors, ...await problems(page)];
      await page.context().close();
      if (!issues.length) { job.e = e; break; }
    }
    const number = String(index + 1).padStart(2, "0");
    console.log(`${lang} ${number} ${slide.id}: ${seconds} s, text unit ${job.e ?? "none fits"}`);
    if (issues.length) { failed = true; console.log(issues.slice(0, 8).map((issue) => `   ${issue}`).join("\n")); }
    jobs.push({ ...job, seconds, output: join(OUT, name, lang, `${number}-${slide.id}.mp4`) });
  }
}

if (options.preview) {
  for (const job of jobs) console.log(await contactSheet(browser, job, { openComposition, seek }));
}
await browser.close();
if (failed) { console.error("Some slides don't fit; nothing was rendered."); process.exit(1); }
if (!options.preview) {
  for (const job of jobs) {
    const started = Date.now();
    const { brightest } = await renderVideo(job, FPS);
    console.log(`${job.output} (${((Date.now() - started) / 1000).toFixed(0)} s, peak ${brightest} nits)`);
  }
}
