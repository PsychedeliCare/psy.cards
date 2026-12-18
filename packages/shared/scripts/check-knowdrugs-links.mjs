#!/usr/bin/env node
/**
 * Checks that every KnowDrugs page the cards link to still answers. Run by
 * hand before a release:
 *
 *   node packages/shared/scripts/check-knowdrugs-links.mjs
 *
 * It asks for each page's headers only (HEAD), one at a time with a pause,
 * and reads nothing from the pages: KnowDrugs' terms forbid copying its
 * content, and the site should not notice this check. It is not part of the
 * build or the tests, which must work offline.
 */
import { readFileSync } from "node:fs";

const data = JSON.parse(readFileSync(new URL("../data/knowdrugs.json", import.meta.url), "utf8"));
const PAUSE_MS = 600;
const TIMEOUT_MS = 15_000;

const urls = new Set();
for (const locale of data.locales) {
  for (const [key, slug] of Object.entries(data.substances)) {
    urls.add(`${data.base}/${locale}/${data.paths.substances[locale]}/${data.substanceSlugs[locale]?.[key] ?? slug}`);
  }
  for (const slug of Object.values(data.services)) {
    urls.add(`${data.base}/${locale}/${data.paths.services}/${slug}`);
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const dead = [];

for (const url of urls) {
  let status;
  try {
    const response = await fetch(url, {
      method: "HEAD",
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "user-agent": "link-check" },
    });
    status = response.status;
  } catch (error) {
    status = error.name === "TimeoutError" ? "timeout" : "no answer";
  }
  if (status !== 200) dead.push({ url, status });
  process.stdout.write(status === 200 ? "." : "x");
  await sleep(PAUSE_MS);
}

console.log(`\n${urls.size - dead.length} of ${urls.size} links answer.`);
for (const { url, status } of dead) console.log(`  ${status}  ${url}`);
if (dead.length > 0) {
  console.log("Fix the slugs in packages/shared/data/knowdrugs.json, or remove the entry, and set `checked` to today.");
  process.exitCode = 1;
}
