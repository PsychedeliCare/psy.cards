#!/usr/bin/env node
/**
 * Checks that every dose.wiki page the cards and subjective-experience cards
 * link to still answers HTTP 200. Run by hand before a release:
 *
 *   node packages/shared/scripts/check-dosewiki-links.mjs
 *
 * Sends sequential HEAD requests with a polite pause. It is not part of the
 * build or unit tests, which must work offline.
 */
import { readFileSync } from "node:fs";

const data = JSON.parse(readFileSync(new URL("../data/dosewiki.json", import.meta.url), "utf8"));
const effects = JSON.parse(readFileSync(new URL("../data/subjective-effects.json", import.meta.url), "utf8"));
const PAUSE_MS = 350;
const TIMEOUT_MS = 15_000;

const unmatched = new Set(data.unmatchedEffects ?? []);
const urls = new Set();

for (const path of Object.values(data.hubs ?? {})) {
  urls.add(`${data.base}/${path}`);
}
for (const slug of Object.values(data.substances ?? {})) {
  urls.add(`${data.base}/${slug}`);
}
for (const slug of Object.values(data.categories ?? {})) {
  urls.add(`${data.base}/category/${slug}`);
}
for (const slug of Object.values(data.articles ?? {})) {
  urls.add(`${data.base}/articles/${slug}`);
}
for (const id of Object.keys(effects)) {
  if (unmatched.has(id)) continue;
  const slug = data.effectSlugs?.[id] ?? id;
  urls.add(`${data.base}/effects/${slug}`);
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
      headers: { "user-agent": "psy.cards-link-check/1.0 (+https://psy.cards)" },
    });
    status = response.status;
  } catch (error) {
    status = error.name === "TimeoutError" ? "timeout" : "no answer";
  }
  if (status !== 200) dead.push({ url, status });
  process.stdout.write(status === 200 ? "." : "x");
  await sleep(PAUSE_MS);
}

console.log(`\n${urls.size - dead.length} of ${urls.size} dose.wiki links answer.`);
for (const { url, status } of dead) console.log(`  ${status}  ${url}`);
if (dead.length > 0) {
  console.log("Fix the slugs in packages/shared/data/dosewiki.json, or move dead effects to `unmatchedEffects`, and set `checked` to today.");
  process.exitCode = 1;
}
