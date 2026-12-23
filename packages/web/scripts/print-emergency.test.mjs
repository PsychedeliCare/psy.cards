import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const shared = new URL("../../shared/", import.meta.url);
const read = (path) => JSON.parse(readFileSync(new URL(path, shared), "utf8"));
const config = read("data/print-emergency.json");
const LOCALES = ["en", "de", "fr", "it", "es", "pt", "pl", "ga"];
const messages = Object.fromEntries(LOCALES.map((l) => [l, read(`i18n/emergency-cards/${l}.json`)]));
const content = (locale) =>
  Object.assign({}, ...["content", "extensions"].map((dir) => {
    const file = read(`i18n/${dir}/${locale}/harm-reduction.json`);
    return file.substances ?? file;
  }));

const shape = (value) =>
  Array.isArray(value) ? value.map(shape)
  : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shape(v)]))
  : [...String(value).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

test("emergency cards say the same in every language, with the same card references", () => {
  assert.deepEqual(Object.keys(messages.en.faces), config.order);
  for (const locale of LOCALES) assert.deepEqual(shape(messages[locale]), shape(messages.en), locale);
});

test("every substance points to emergency cards and to text that exists in every language", () => {
  for (const locale of LOCALES) {
    const cards = content(locale);
    assert.deepEqual(Object.keys(cards).sort(), Object.keys(config.substances).sort(), locale);
    for (const [key, entry] of Object.entries(config.substances)) {
      assert.ok(entry.cards.length > 0, key);
      for (const id of entry.cards) assert.ok(config.order.includes(id), `${key}: ${id}`);
      for (const i of entry.actions) assert.ok(cards[key].overdose.actions[i], `${locale} ${key} action ${i}`);
      for (const i of entry.skipRisks) assert.ok(cards[key].risks[i], `${locale} ${key} risk ${i}`);
      assert.ok(entry.actions.some((i) => cards[key].overdose.actions[i].includes("112")), `${locale} ${key} must say when to call`);
    }
  }
});
