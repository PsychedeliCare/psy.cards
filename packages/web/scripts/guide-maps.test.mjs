/**
 * /guides/maps: every chapter exists in English and has the shape the page
 * renders, translations keep that shape, links between chapters lead
 * somewhere, and the adaptation keeps its promises (no dose figures, the
 * street names all map to something).
 */
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { CHAPTER_IDS, SUBSTANCE_SLUGS, structure, validateChapter } from "./guide-maps-schema.mjs";

const LOCALES = ["en", "fr", "de", "it", "es", "pt", "pl", "ga"];
const guide = new URL("../../shared/i18n/guides/maps/", import.meta.url);
const json = (url) => JSON.parse(readFileSync(url, "utf8"));
const chapterUrl = (locale, id) => new URL(`chapters/${locale}/${id}.json`, guide);
const chapterIds = (locale) => {
  const dir = new URL(`chapters/${locale}/`, guide);
  return existsSync(dir) ? readdirSync(dir).filter((name) => name.endsWith(".json")).map((name) => name.slice(0, -5)) : [];
};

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
const english = new Map(CHAPTER_IDS.filter((id) => existsSync(chapterUrl("en", id))).map((id) => [id, json(chapterUrl("en", id))]));

test("every chapter has an English file, and nothing else is in the folder", () => {
  assert.deepEqual(chapterIds("en").sort(), [...CHAPTER_IDS].sort());
});

for (const [id, chapter] of english) {
  test(`chapters/en/${id}.json has the shape the page renders`, () => {
    assert.deepEqual(validateChapter(chapter, { id }), []);
  });
}

test("links to a section of a chapter lead to a section that exists", () => {
  const broken = [];
  for (const [id, chapter] of english) {
    for (const [path, text] of flatten(chapter)) {
      for (const match of text.matchAll(/\]\(chapter:([a-z0-9-]+)#([a-z0-9-]+)\)/g)) {
        const target = english.get(match[1]);
        if (!target?.sections.some((section) => section.id === match[2])) broken.push(`${id} ${path}: ${match[0]}`);
      }
    }
  }
  assert.deepEqual(broken, []);
});

test("checklist ids are unique within a chapter and stable keys for saved ticks", () => {
  const keys = [];
  for (const [id, chapter] of english) {
    for (const section of chapter.sections) {
      for (const block of section.blocks) if (block.type === "checklist") keys.push(`${id}/${block.id}`);
    }
  }
  assert.equal(new Set(keys).size, keys.length);
  assert.ok(keys.length >= 10, `only ${keys.length} checklists`);
});

// The site's cards carry doses from TripSit, checked and dated. The manual's
// 2017 figures are left out on purpose, in every chapter.
test("no chapter prints a dose", () => {
  const dose = /\b\d+(?:[.,]\d+)?\s?(?:mg|µg|μg|mcg|ug|micrograms?|milligrams?|ml|mL|g\/kg|mg\/kg)\b/;
  const found = [];
  for (const [id, chapter] of english) {
    for (const [path, text] of flatten(chapter)) if (dose.test(text)) found.push(`${id} ${path}: ${text.match(dose)[0]}`);
  }
  assert.deepEqual(found, []);
});

for (const locale of LOCALES.slice(1)) {
  for (const id of chapterIds(locale)) {
    test(`chapters/${locale}/${id}.json keeps the structure of the English chapter`, () => {
      assert.ok(english.has(id), `${id} is not a chapter`);
      const translated = json(chapterUrl(locale, id));
      assert.deepEqual(validateChapter(translated, { id, english: false }), []);
      const expected = structure(english.get(id));
      const actual = structure(translated);
      const different = [...new Set([...expected.keys(), ...actual.keys()])].filter((key) => expected.get(key) !== actual.get(key));
      assert.deepEqual(different, []);
    });
  }

  // An empty file is a translation that has not started: the page shows English.
  test(`${locale}.json has the keys and placeholders of English`, () => {
    const en = flatten(json(new URL("en.json", guide)));
    const other = flatten(json(new URL(`${locale}.json`, guide)));
    if (other.size === 0) return;
    assert.deepEqual(
      {
        missing: [...en.keys()].filter((key) => !other.has(key)),
        extra: [...other.keys()].filter((key) => !en.has(key)),
        placeholders: [...en].filter(([key, text]) => other.has(key) && placeholders(text).join() !== placeholders(other.get(key)).join()).map(([key]) => key),
        empty: [...other].filter(([, text]) => !text.trim()).map(([key]) => key),
      },
      { missing: [], extra: [], placeholders: [], empty: [] },
    );
  });
}

test("the street names all name a substance the list knows", () => {
  const data = json(new URL("../src/data/guides/maps-street-names.json", import.meta.url));
  const languages = data.languages.map((language) => language.id);
  assert.deepEqual([...languages].sort(), ["de", "en", "es", "fr", "nl", "pt"]);
  const problems = [];
  for (const language of data.languages) {
    const seen = new Set();
    for (const entry of language.entries) {
      const at = `${language.id}: ${entry.name}`;
      if (!entry.name?.trim() || !entry.substance?.trim()) problems.push(`${at} is incomplete`);
      if (!(entry.substance in data.substances)) problems.push(`${at} names "${entry.substance}", which is not in substances`);
      const key = `${entry.name}→${entry.substance}`.toLowerCase();
      if (seen.has(key)) problems.push(`${at} is listed twice`);
      seen.add(key);
    }
    if (language.entries.length < 20) problems.push(`${language.id} has only ${language.entries.length} names`);
  }
  for (const [substance, slug] of Object.entries(data.substances)) {
    if (slug !== null && !SUBSTANCE_SLUGS.includes(slug)) problems.push(`${substance} points to the unknown card "${slug}"`);
  }
  assert.deepEqual(problems, []);
});
