/**
 * Puts rendered carousels into the R2 bucket behind psy.cards/preview/instagram.
 *
 *   pnpm carousel:upload chemsex               to Cloudflare
 *   pnpm carousel:upload chemsex --local       to the local bucket of the website preview
 *   pnpm carousel:upload chemsex --lang de
 *
 * Only files that changed are sent. post.json goes last, so the page never
 * lists a video that isn't there yet.
 */
import { execFile, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs, promisify } from "node:util";
import { OUT, PACKAGE, WORK } from "./config.mjs";
import { thumbnail } from "./thumbnail.mjs";

const BUCKET = "psy-cards-social";
const CONFIG = join(PACKAGE, "../web/wrangler.jsonc");
// R2 commands ignore the account in the config and take whichever one is signed in.
const ACCOUNT = readFileSync(CONFIG, "utf8").match(/"account_id":\s*"(\w+)"/)[1];
const run = promisify(execFile);

const { values: options, positionals: [name] } = parseArgs({
  allowPositionals: true,
  options: { lang: { type: "string" }, local: { type: "boolean" } },
});
if (!name || !existsSync(join(PACKAGE, "decks", `${name}.mjs`))) {
  console.error("Usage: pnpm carousel:upload <guide> [--lang en,de] [--local]");
  process.exit(1);
}
const { default: deck } = await import(`../decks/${name}.mjs`);
const where = options.local ? "--local" : "--remote";
// The local bucket has to be written by the version that reads it: the website's.
// Cloudflare needs ours, which knows the sign-in profiles.
const WRANGLER = join(PACKAGE, options.local ? "../web" : ".", "node_modules/.bin/wrangler");
const wrangler = (...args) => run(WRANGLER, [...args, where, "--config", CONFIG], {
  maxBuffer: 1e8, env: { ...process.env, CLOUDFLARE_ACCOUNT_ID: ACCOUNT, WRANGLER_SEND_METRICS: "false", WRANGLER_HIDE_BANNER: "true" },
});
const put = (key, file, type) => wrangler("r2", "object", "put", `${BUCKET}/${key}`, "--file", file, "--content-type", type, "--force");
const hash = (file) => createHash("sha256").update(readFileSync(file)).digest("hex").slice(0, 12);

/** The post as the bucket has it, or nothing if it's new. Any other failure stops the upload. */
async function current(key) {
  try {
    return JSON.parse((await wrangler("r2", "object", "get", `${BUCKET}/${key}`, "--pipe")).stdout);
  } catch (error) {
    if (/specified key does not exist/i.test(`${error.stderr}${error.stdout}`)) return null;
    throw error;
  }
}

for (const lang of options.lang?.split(",") ?? deck.languages) {
  const folder = join(OUT, name, lang);
  const files = existsSync(folder) ? readdirSync(folder).filter((file) => file.endsWith(".mp4")).sort() : [];
  const missing = deck.slides.map(({ id }, i) => `${String(i + 1).padStart(2, "0")}-${id}.mp4`).filter((file) => !files.includes(file));
  if (missing.length) throw new Error(`${lang}: render these first: ${missing.join(", ")}`);

  const texts = JSON.parse(readFileSync(join(PACKAGE, "../shared/i18n/guides", deck.guide, `${lang}.json`), "utf8")).slides;
  const prefix = `${name}/${lang}`;
  const before = await current(`${prefix}/post.json`);
  const thumbs = join(WORK, "thumbnails", name, lang);
  mkdirSync(thumbs, { recursive: true });

  const slides = [];
  const uploads = [];
  for (const [index, { id }] of deck.slides.entries()) {
    const file = `${String(index + 1).padStart(2, "0")}-${id}.mp4`;
    const path = join(folder, file);
    const version = hash(path);
    const image = file.replace(".mp4", ".jpg");
    const seconds = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path], { encoding: "utf8" }));
    slides.push({ id, title: texts[id].title, video: `${prefix}/${file}`, image: `${prefix}/${image}`, version, seconds, bytes: statSync(path).size });
    if (before?.slides.find((slide) => slide.video === `${prefix}/${file}`)?.version === version) continue;
    uploads.push(async () => {
      // The cover is complete from the start, the others once their text is in.
      thumbnail(path, index === 0 ? 0 : seconds * 0.8, join(thumbs, image));
      await put(`${prefix}/${image}`, join(thumbs, image), "image/jpeg");
      await put(`${prefix}/${file}`, path, "video/mp4");
      console.log(`${prefix}/${file}`);
    });
  }
  // The local bucket is one database file, which allows one writer.
  await Promise.all(Array.from({ length: options.local ? 1 : 5 }, async () => { while (uploads.length) await uploads.shift()(); }));

  const post = {
    guide: name, lang, title: texts.cover.title, caption: `${texts.cover.sub}. ${texts.cover.lead}.`,
    postedAt: before?.postedAt ?? new Date().toISOString(), slides,
  };
  const file = join(thumbs, "post.json");
  writeFileSync(file, JSON.stringify(post));
  await put(`${prefix}/post.json`, file, "application/json");
  console.log(`${lang}: ${slides.length} slides are up to date.`);
}
