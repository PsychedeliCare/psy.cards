/**
 * Project rule: every number shown to a visitor cites a source. The constants
 * of the Tools section live in shared/data/tools.json; this checks that each
 * number sits under a source id that exists, and that the sources are usable.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const data = JSON.parse(readFileSync(new URL("../../shared/data/tools.json", import.meta.url), "utf8"));
const SOURCE_KEY = /source/i;

const idsOf = (value) => (Array.isArray(value) ? value : [value]);

/** Walks a section; `covered` says whether an ancestor already names a source. */
function numbersWithoutSource(node, path, covered, missing) {
  if (typeof node === "number") {
    if (!covered) missing.push(path);
    return;
  }
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    node.forEach((item, index) => numbersWithoutSource(item, `${path}[${index}]`, covered, missing));
    return;
  }
  const own = Object.keys(node).some((key) => SOURCE_KEY.test(key));
  for (const [key, value] of Object.entries(node)) {
    if (SOURCE_KEY.test(key) || key === "$comment") continue;
    numbersWithoutSource(value, `${path}.${key}`, covered || own, missing);
  }
}

function sourceIds(node, found = []) {
  if (!node || typeof node !== "object") return found;
  for (const [key, value] of Object.entries(node)) {
    if (SOURCE_KEY.test(key) && (typeof value === "string" || Array.isArray(value))) found.push(...idsOf(value));
    else sourceIds(value, found);
  }
  return found;
}

test("every source has a title and an https address", () => {
  const entries = Object.entries(data.sources);
  assert.ok(entries.length > 0);
  for (const [id, source] of entries) {
    assert.ok(source.title?.trim(), `${id}: title`);
    assert.match(source.url ?? "", /^https:\/\//, `${id}: url`);
  }
});

test("every number names a source", () => {
  const missing = [];
  for (const [section, value] of Object.entries(data)) {
    if (["sources", "pages", "$comment", "asOf"].includes(section)) continue;
    numbersWithoutSource(value, section, false, missing);
  }
  assert.deepEqual(missing, [], "numbers without a source");
});

test("every source id that is used exists, and every source is used", () => {
  const { sources, pages, ...sections } = data;
  const used = new Set([...sourceIds(sections), ...Object.values(pages).flat()]);
  for (const id of used) assert.ok(sources[id], `unknown source "${id}"`);
  for (const id of Object.keys(sources)) assert.ok(used.has(id), `source "${id}" is never used`);
});

test("a page lists every source its constants rely on", () => {
  for (const [page, ids] of Object.entries(data.pages)) {
    assert.equal(new Set(ids).size, ids.length, `${page}: duplicate source`);
    for (const id of sourceIds(data[page] ?? {})) assert.ok(ids.includes(id), `${page} uses "${id}" without listing it`);
  }
});

test("the constants stay in a sane range", () => {
  const { tolerance, powder, calm, sos, mushrooms } = data;
  assert.ok(tolerance.a > 1 && tolerance.b < 0, "the tolerance curve must fall over time");
  assert.ok(tolerance.minDays >= 1, "days below 1 would divide towards infinity");
  assert.ok(tolerance.mushroomPsilocybinMgPerG.low < tolerance.mushroomPsilocybinMgPerG.high);
  assert.ok(powder.coins.length >= 10);
  assert.equal(new Set(powder.coins.map((coin) => coin.id)).size, powder.coins.length, "duplicate coin id");
  for (const coin of powder.coins) assert.ok(coin.massG > 1 && coin.massG < 20, `${coin.id}: mass ${coin.massG} g`);
  const density = powder.bulkDensityGPerCm3;
  assert.ok(density.fluffy < density.medium && density.medium < density.dense);
  assert.ok(calm.breathing.inhaleSeconds >= 3 && calm.breathing.exhaleSeconds >= calm.breathing.inhaleSeconds);
  assert.deepEqual([sos.compressionsPerMinute.low, sos.compressionsPerMinute.high], [100, 120]);
  assert.ok(
    mushrooms.dryFraction.low > 0 &&
      mushrooms.dryFraction.low < mushrooms.dryFraction.typical &&
      mushrooms.dryFraction.typical < mushrooms.dryFraction.high &&
      mushrooms.dryFraction.high < 0.5,
  );
  assert.ok(mushrooms.strains.length >= 6);
  assert.equal(new Set(mushrooms.strains.map((strain) => strain.id)).size, mushrooms.strains.length, "duplicate strain id");
  const baseline = mushrooms.strains.find((strain) => strain.id === "cubensis");
  assert.ok(baseline && baseline.multiplier.low === 1 && baseline.multiplier.high === 1);
  for (const strain of mushrooms.strains) {
    assert.ok(strain.multiplier.low > 0 && strain.multiplier.low <= strain.multiplier.high, `${strain.id}: multiplier`);
    assert.ok(
      strain.psilocybinMgPerG.low > 0 && strain.psilocybinMgPerG.low <= strain.psilocybinMgPerG.high,
      `${strain.id}: psilocybinMgPerG`,
    );
  }
});
