/**
 * Offline shape and referential-integrity checks for packages/shared/data/dosewiki.json.
 * Ensures every mapped substance, category, article, section anchor, hub, and
 * subjective-effect slug stays valid and disjoint.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

const dataDir = new URL("../data/", import.meta.url);
const readJson = (name) => JSON.parse(readFileSync(new URL(name, dataDir), "utf8"));

const dosewiki = readJson("dosewiki.json");
const hr = readJson("harm-reduction.json");
const subjectiveEffects = readJson("subjective-effects.json");
const extensionKeys = readdirSync(new URL("extensions/substances/", dataDir))
  .filter((name) => name.endsWith(".json"))
  .map((name) => JSON.parse(readFileSync(new URL(`extensions/substances/${name}`, dataDir), "utf8")).key ?? name.slice(0, -5));

const ALL_SUBSTANCE_KEYS = new Set([...Object.keys(hr.substances), ...extensionKeys]);
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PATH_RE = /^[a-z0-9]+(?:[-/.][a-z0-9]+)*$/;

test("dose.wiki base metadata and hubs are well-formed", () => {
  assert.equal(dosewiki.base, "https://dose.wiki");
  assert.match(dosewiki.checked, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(Array.isArray(dosewiki.locales) && dosewiki.locales.includes(dosewiki.fallbackLocale));
  for (const [key, value] of Object.entries(dosewiki.sections)) {
    assert.match(value, SLUG_RE, `sections.${key}: ${value}`);
  }
  for (const [key, value] of Object.entries(dosewiki.hubs)) {
    assert.match(value, PATH_RE, `hubs.${key}: ${value}`);
  }
});

test("dose.wiki substances, categories, and articles reference known psy.cards cards without overlap", () => {
  const substanceKeys = Object.keys(dosewiki.substances);
  const categoryKeys = Object.keys(dosewiki.categories);
  assert.ok(substanceKeys.length >= 24, "expected at least 24 mapped substance monographs");

  for (const [key, slug] of Object.entries(dosewiki.substances)) {
    assert.ok(ALL_SUBSTANCE_KEYS.has(key), `unknown substance key "${key}"`);
    assert.match(slug, SLUG_RE, `substances.${key}: invalid slug "${slug}"`);
    assert.ok(!(key in dosewiki.categories), `"${key}" cannot appear in both substances and categories`);
  }

  for (const [key, slug] of Object.entries(dosewiki.categories)) {
    assert.ok(ALL_SUBSTANCE_KEYS.has(key), `unknown category card key "${key}"`);
    assert.match(slug, SLUG_RE, `categories.${key}: invalid slug "${slug}"`);
  }

  for (const [key, slug] of Object.entries(dosewiki.articles)) {
    assert.ok(ALL_SUBSTANCE_KEYS.has(key), `unknown article card key "${key}"`);
    assert.match(slug, SLUG_RE, `articles.${key}: invalid slug "${slug}"`);
  }

  assert.ok(categoryKeys.length >= 3, "expected category fallbacks for broad classes");
});

test("dose.wiki subjective-effect overrides cover known effects and never collide with unmatchedEffects", () => {
  const allEffects = new Set(Object.keys(subjectiveEffects));
  const unmatched = new Set(dosewiki.unmatchedEffects);

  assert.equal(unmatched.size, dosewiki.unmatchedEffects.length, "duplicate entries in unmatchedEffects");
  for (const id of unmatched) {
    assert.ok(allEffects.has(id), `unmatchedEffects entry "${id}" is not in subjective-effects.json`);
    assert.ok(!(id in dosewiki.effectSlugs), `"${id}" cannot be in both effectSlugs and unmatchedEffects`);
  }

  for (const [id, slug] of Object.entries(dosewiki.effectSlugs)) {
    assert.ok(allEffects.has(id), `effectSlugs key "${id}" is not in subjective-effects.json`);
    assert.notEqual(id, slug, `effectSlugs.${id} repeats the default slug`);
    assert.match(slug, SLUG_RE, `effectSlugs.${id}: invalid slug "${slug}"`);
  }

  const matchedCount = [...allEffects].filter((id) => !unmatched.has(id)).length;
  assert.ok(matchedCount >= 140, `expected >= 140 matched subjective effects, got ${matchedCount}`);
});
