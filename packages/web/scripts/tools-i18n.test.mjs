/**
 * Every language must offer the same strings with the same named
 * `{placeholders}`: a missing key prints raw text on an emergency screen, a
 * missing placeholder prints "{country}". Also checks that the keys the Tools
 * code asks for exist.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";

const LOCALES = ["en", "fr", "de", "it", "es", "pt", "pl", "ga"];
const root = new URL("../", import.meta.url);
const load = (dir, locale) =>
  JSON.parse(readFileSync(new URL(`../shared/i18n/${dir}/${locale}.json`, root), "utf8"));

/** Flattens to `path → string`; arrays become `path.0`, `path.1`. */
function flatten(node, path = "", out = new Map()) {
  if (typeof node === "string") out.set(path, node);
  else if (Array.isArray(node)) node.forEach((item, index) => flatten(item, `${path}.${index}`, out));
  else if (node && typeof node === "object") {
    for (const [key, value] of Object.entries(node)) flatten(value, path ? `${path}.${key}` : key, out);
  }
  return out;
}

const placeholders = (text) => [...new Set(text.match(/\{[a-zA-Z0-9_]+\}/g) ?? [])].sort();

for (const dir of ["tools", "ui"]) {
  const en = flatten(load(dir, "en"));

  for (const locale of LOCALES.slice(1)) {
    const other = flatten(load(dir, locale));

    test(`${dir}/${locale}.json has the same keys as English`, () => {
      const missing = [...en.keys()].filter((key) => !other.has(key));
      const extra = [...other.keys()].filter((key) => !en.has(key));
      assert.deepEqual({ missing, extra }, { missing: [], extra: [] });
    });

    test(`${dir}/${locale}.json keeps every placeholder`, () => {
      const wrong = [];
      for (const [key, text] of en) {
        const translated = other.get(key);
        if (translated === undefined) continue;
        if (placeholders(text).join() !== placeholders(translated).join()) wrong.push(key);
      }
      assert.deepEqual(wrong, []);
    });

    test(`${dir}/${locale}.json has no empty string`, () => {
      assert.deepEqual([...other].filter(([, text]) => !text.trim()).map(([key]) => key), []);
    });
  }
}

function files(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const url = new URL(`${name}`, dir);
    if (statSync(url).isDirectory()) files(new URL(`${name}/`, dir), out);
    else if (/\.(astro|ts)$/.test(name)) out.push(url);
  }
  return out;
}

const toolSources = [
  ...files(new URL("src/components/tools/", root)),
  ...files(new URL("src/scripts/tools/", root)),
  ...files(new URL("src/views/tools/", root)),
  new URL("src/views/ExtrasPage.astro", root),
  new URL("src/components/DoseClock.astro", root),
  new URL("src/scripts/dose-clock.ts", root),
  new URL("src/scripts/intake-guard.ts", root),
  new URL("src/scripts/market-cart.ts", root),
  new URL("src/i18n/page-tools.ts", root),
];

/** String-literal keys only; keys built at run time are checked by the build. */
function keysUsed(pattern) {
  const used = new Map();
  for (const url of toolSources) {
    const source = readFileSync(url, "utf8");
    for (const match of source.matchAll(pattern)) {
      used.set(match[1], url.pathname.split("/src/")[1]);
    }
  }
  return used;
}

test("every tools string the code asks for exists", () => {
  const en = load("tools", "en");
  const lookup = (key) => key.split(".").reduce((node, part) => node?.[part], en);
  const used = keysUsed(/\b(?:tt\.text|tt\.list|tt|ttList)\(\s*"([a-zA-Z0-9_.]+)"/g);
  assert.ok(used.size > 50, "the pattern no longer finds the keys");
  const missing = [...used].filter(([key]) => lookup(key) === undefined).map(([key, file]) => `${key} (${file})`);
  assert.deepEqual(missing, []);
});

test("every interface string the Tools code asks for exists", () => {
  const en = load("ui", "en");
  const lookup = (key) => key.split(".").reduce((node, part) => node?.[part], en);
  const used = new Map([
    ...keysUsed(/\bui\(\s*"([a-zA-Z0-9_.]+)"/g),
    ...keysUsed(/\bt(?:Format)?\(\s*locale,\s*ui,\s*"([a-zA-Z0-9_.]+)"/g),
  ]);
  assert.ok(used.size > 10, "the pattern no longer finds the keys");
  const missing = [...used].filter(([key]) => typeof lookup(key) !== "string").map(([key, file]) => `${key} (${file})`);
  assert.deepEqual(missing, []);
});
