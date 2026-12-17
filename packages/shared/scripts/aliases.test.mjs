/**
 * Alternative names lead people to a safety card, so every substance needs some
 * and no name may lead to two different cards.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { LIST_ALIAS_LIMIT, aliasKey, displayAliases, searchAliases } from "../lib/aliases.ts";

const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const curated = readJson("../data/aliases.json").substances;
const drugs = readJson("../../../drugs/drugs.json");
const structures = readJson("../data/substances.json");
const keyAlias = { dxm: "dextromethorphan", "ghb/gbl": "ghb" };

const extensionDir = "../data/extensions/substances/";
const extensions = readdirSync(new URL(extensionDir, import.meta.url)).map((name) => readJson(extensionDir + name));
const upstream = Object.fromEntries([
  ...Object.keys(structures).map((key) => {
    const drug = drugs[key] ?? drugs[keyAlias[key]];
    return [key, [...(drug?.aliases ?? []), ...(drug?.properties?.aliases ?? [])]];
  }),
  ...extensions.map((ext) => [ext.key, ext.drug.aliases]),
]);

test("curated names belong to known substances", () => {
  for (const key of Object.keys(curated)) assert.ok(upstream[key], `${key} is not a substance`);
});

test("every substance has names to show", () => {
  for (const [key, names] of Object.entries(upstream)) {
    assert.ok(displayAliases(curated[key], names, key).length >= 4, `${key} has too few names`);
  }
});

test("curated names are all displayed, once", () => {
  for (const [key, entry] of Object.entries(curated)) {
    assert.deepEqual(displayAliases(entry, [], "").slice(0, entry.names.length), entry.names, key);
  }
});

test("no name leads to two substances", () => {
  const owner = new Map();
  for (const [key, names] of Object.entries(upstream)) {
    for (const name of new Set(searchAliases(curated[key], names).map(aliasKey))) {
      assert.equal(owner.get(name) ?? key, key, `"${name}" is used by ${owner.get(name)} and ${key}`);
      owner.set(name, key);
    }
  }
});

test("well-known slang is visible in the list", () => {
  const listed = (key) => displayAliases(curated[key], upstream[key], key).slice(0, LIST_ALIAS_LIMIT);
  assert.ok(listed("amphetamines").includes("speed"));
  assert.ok(listed("5-meo-xxt").includes("bufo"));
  for (const name of ["m-cat", "meow meow", "meph", "drone"]) assert.ok(listed("x-mmc").includes(name), name);
});
