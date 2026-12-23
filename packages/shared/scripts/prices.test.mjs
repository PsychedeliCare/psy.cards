/**
 * Shape checks for the Market tool's data: official price and purity
 * snapshots (data/prices.json), law reform organisations (data/advocacy.json)
 * and the KnowDrugs link map (data/knowdrugs.json). A figure without a
 * source, or a link that leaves the mapped site, must not reach the page.
 */
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

const dataDir = new URL("../data/", import.meta.url);
const readJson = (name) => JSON.parse(readFileSync(new URL(name, dataDir), "utf8"));

const prices = readJson("prices.json");
const advocacy = readJson("advocacy.json");
const knowdrugs = readJson("knowdrugs.json");
const { organisations } = readJson("organisations.json");

const SUBSTANCES = [
  "lsd", "mushrooms", "dmt", "mescaline", "dox", "nbomes", "2c-x", "2c-t-x", "5-meo-xxt", "cannabis",
  "ketamine", "mxe", "dxm", "nitrous", "amphetamines", "mdma", "cocaine", "caffeine", "alcohol", "ghb/gbl",
  "opioids", "tramadol", "benzodiazepines", "maois", "ssris",
];
// Each product needs a name in i18n/ui/*.json (`cart.products`); see web data/market.ts `productKey`.
const PRODUCTS = [
  "herbal cannabis", "cannabis resin", "cocaine powder", "amphetamine", "heroin", "heroin (brown)", "heroin (white)",
  "ecstasy tablet", "ecstasy", "MDMA powder", "LSD unit", "ketamine", "mushrooms",
];
// Cards added on top of the 25: one file per substance in data/extensions/substances.
const EXTENSION_SUBSTANCES = readdirSync(new URL("extensions/substances/", dataDir))
  .filter((name) => name.endsWith(".json"))
  .map((name) => JSON.parse(readFileSync(new URL(`extensions/substances/${name}`, dataDir), "utf8")).key ?? name.slice(0, -5));
const UNITS = ["g", "tablet", "dose"];
const PURITY_UNITS = ["%", "% THC", "mg/tablet", "µg/dose"];
const BASES = ["national-reports", "user-survey", "police-seizures", "drug-checking", "methodology"];
const PRICE_STATS = ["min", "max", "mean", "median", "mode", "typical"];
const PURITY_KEYS = [...PRICE_STATS, "unit", "n", "expressedAs", "iqrLow", "iqrHigh"];
const FOCUS = [
  "cannabis", "psychedelics", "decriminalisation", "regulation", "harm-reduction-policy", "human-rights", "users-rights",
];
const LOCALES = ["en", "fr", "de", "it", "es", "pt", "pl", "ga"];
const THIS_YEAR = Number(prices.asOf.slice(0, 4));

const productKey = (product) =>
  product
    .replace(/[()]/g, "")
    .split(/\s+/)
    .map((word, index) =>
      index === 0 ? word[0].toLowerCase() + word.slice(1) : word[0].toUpperCase() + word.slice(1).toLowerCase(),
    )
    .join("")
    .replace(/^mDMA/, "mdma")
    .replace(/^lSD/, "lsd");

test("price sources say who published them, how they were measured and where to read them", () => {
  for (const [id, source] of Object.entries(prices.sources)) {
    assert.ok(source.title && source.publisher, `${id}: title and publisher`);
    assert.match(source.url, /^https:\/\//, `${id}: url`);
    assert.ok(BASES.includes(source.basis), `${id}: basis ${source.basis}`);
    assert.ok(source.licence, `${id}: licence or terms of reuse`);
    assert.ok(source.year >= 2015 && source.year <= THIS_YEAR, `${id}: year ${source.year}`);
  }
  assert.ok(prices.caveat.text && prices.sources[prices.caveat.source], "the comparability caveat quotes a source");
});

test("every country has a legality file and a currency", () => {
  const codes = Object.keys(prices.countries);
  assert.ok(codes.length > 0);
  for (const code of codes) {
    assert.match(code, /^[A-Z]{2}$/);
    assert.ok(existsSync(new URL(`legality/${code}.json`, dataDir)), `${code}: no legality file, so no country to show it for`);
    assert.match(prices.countries[code].currency, /^[A-Z]{3}$/);
    assert.ok(prices.countries[code].items.length > 0, `${code}: no rows`);
  }
});

for (const [code, country] of Object.entries(prices.countries)) {
  test(`${code}: every figure is sourced, dated and in range`, () => {
    country.items.forEach((item, index) => {
      const at = `${code}[${index}] ${item.product}`;
      assert.ok(SUBSTANCES.includes(item.substance), `${at}: substance ${item.substance}`);
      assert.ok(PRODUCTS.includes(item.product), `${at}: unknown product`);
      assert.ok(UNITS.includes(item.unit), `${at}: unit ${item.unit}`);
      assert.ok(prices.sources[item.source], `${at}: source ${item.source}`);
      assert.notEqual(prices.sources[item.source].basis, "methodology", `${at}: a methodology note is not a data source`);
      assert.ok(item.year >= 2015 && item.year <= THIS_YEAR, `${at}: year ${item.year}`);
      assert.ok(item.price || item.purity, `${at}: neither price nor purity`);

      if (item.price) {
        const keys = Object.keys(item.price);
        assert.ok(keys.length > 0 && keys.every((key) => PRICE_STATS.includes(key)), `${at}: price keys ${keys}`);
        for (const key of keys) {
          assert.ok(Number.isFinite(item.price[key]) && item.price[key] > 0, `${at}: price.${key}`);
        }
        ordered(item.price, at, "price");
      }

      if (item.purity) {
        const { unit, n, expressedAs, ...stats } = item.purity;
        assert.ok(Object.keys(item.purity).every((key) => PURITY_KEYS.includes(key)), `${at}: purity keys`);
        assert.ok(PURITY_UNITS.includes(unit), `${at}: purity unit ${unit}`);
        assert.ok(Object.keys(stats).length > 0, `${at}: purity without a figure`);
        for (const [key, value] of Object.entries(stats)) {
          assert.ok(Number.isFinite(value) && value >= 0, `${at}: purity.${key}`);
          if (unit.startsWith("%")) assert.ok(value <= 100, `${at}: purity.${key} is ${value} %`);
        }
        if (n !== undefined) assert.ok(Number.isInteger(n) && n > 0, `${at}: sample count`);
        if (expressedAs !== undefined) assert.ok(typeof expressedAs === "string" && expressedAs, `${at}: expressedAs`);
        ordered(stats, at, "purity");
      }
    });
  });
}

function ordered(stats, at, what) {
  const { min, max } = stats;
  if (min !== undefined && max !== undefined) assert.ok(min <= max, `${at}: ${what} min above max`);
  for (const key of ["mean", "median", "mode", "typical", "iqrLow", "iqrHigh"]) {
    const value = stats[key];
    if (value === undefined) continue;
    if (min !== undefined) assert.ok(value >= min, `${at}: ${what}.${key} below min`);
    if (max !== undefined) assert.ok(value <= max, `${at}: ${what}.${key} above max`);
  }
}

test("every product has a name in every language", () => {
  for (const locale of LOCALES) {
    const ui = JSON.parse(readFileSync(new URL(`../i18n/ui/${locale}.json`, import.meta.url), "utf8"));
    for (const product of PRODUCTS) {
      assert.ok(ui.cart.products[productKey(product)], `${locale}: cart.products.${productKey(product)} (${product})`);
    }
    for (const unit of UNITS) assert.ok(ui.cart.units[unit], `${locale}: cart.units.${unit}`);
  }
});

test("law reform organisations are described in every language and cite where the facts come from", () => {
  const ids = new Set();
  for (const org of advocacy.organisations) {
    assert.ok(!ids.has(org.id), `duplicate id ${org.id}`);
    ids.add(org.id);
    assert.match(org.country, /^([A-Z]{2})$/, `${org.id}: country`);
    if (org.country !== "EU") {
      assert.ok(existsSync(new URL(`legality/${org.country}.json`, dataDir)), `${org.id}: country ${org.country}`);
    }
    assert.match(org.url, /^https:\/\//, `${org.id}: url`);
    assert.ok(org.focus.length > 0 && org.focus.every((focus) => FOCUS.includes(focus)), `${org.id}: focus ${org.focus}`);
    for (const locale of LOCALES) assert.ok(org.description[locale]?.trim(), `${org.id}: ${locale} description`);
    assert.ok(org.sources.length > 0 && org.sources.every((url) => /^https:\/\//.test(url)), `${org.id}: sources`);
    assert.match(org.verified, /^\d{4}-\d{2}/, `${org.id}: verified date`);
  }
  // Some groups both help people and lobby. An id in both lists must be the same organisation.
  const help = new Map(organisations.map((org) => [org.id, org]));
  const host = (url) => new URL(url).hostname.replace(/^www\./, "");
  for (const org of advocacy.organisations) {
    const twin = help.get(org.id);
    if (twin) assert.equal(host(twin.url), host(org.url), `${org.id}: the help service and the advocacy group differ`);
  }
});

test("KnowDrugs links are plain paths on the mapped site, for known substances and services", () => {
  assert.equal(knowdrugs.base, "https://knowdrugs.app");
  assert.ok(knowdrugs.locales.includes(knowdrugs.fallbackLocale));
  const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  for (const locale of knowdrugs.locales) assert.match(knowdrugs.paths.substances[locale] ?? "", slug, `${locale}: substances path`);
  assert.match(knowdrugs.paths.services, slug);
  for (const [key, value] of Object.entries(knowdrugs.substances)) {
    assert.ok(SUBSTANCES.includes(key) || EXTENSION_SUBSTANCES.includes(key), `substance ${key} is not on a card`);
    assert.match(value, slug, `${key}: slug`);
  }
  for (const [locale, slugs] of Object.entries(knowdrugs.substanceSlugs)) {
    assert.ok(knowdrugs.locales.includes(locale), `substanceSlugs.${locale}`);
    for (const [key, value] of Object.entries(slugs)) {
      assert.ok(knowdrugs.substances[key], `${locale}.${key}: no default slug`);
      assert.match(value, slug, `${locale}.${key}: slug`);
    }
  }
  // KnowDrugs lists testing and counselling services on the same pages ("test & talk").
  const help = new Set(organisations.map((org) => org.id));
  for (const [id, value] of Object.entries(knowdrugs.services)) {
    assert.ok(help.has(id), `service ${id} is not in organisations.json`);
    assert.match(value, slug, `${id}: slug`);
  }
});
