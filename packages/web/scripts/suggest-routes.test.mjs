import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeSegment, suggestRoutes } from "../src/lib/suggest-routes.ts";

const card = (slug, names = [], aliases = [], extra = {}) => ({
  id: slug, path: `/${slug}`, href: `/${slug}`, names: [slug, ...names], aliases, card: true, pairSlug: slug, ...extra,
});
const page = (path, names = [], aliases = []) => ({
  id: path, path, href: path, names: [path.split("/").at(-1), ...names], aliases,
});

const destinations = [
  card("amphetamines", ["Speed"], ["meth", "crystal meth"]),
  card("mdma", [], ["ecstasy", "molly", "E"]),
  card("lsd", [], ["acid", "blotter"]),
  card("mushrooms", ["Champignons", "Pilze"], ["shrooms"]),
  card("dmt"),
  card("2c-x", ["2C-x"], ["2C-B"]),
  card("ketamine", ["Kétamine", "Ketamin"], ["K", "special K"]),
  card("dxm"),
  card("ghb-gbl", ["GHB/GBL"], ["GHB", "GBL"]),
  card("benzodiazepines", ["Benzos"], ["xanax", "valium"]),
  card("tusi", [], ["pink cocaine"], { pairSlug: undefined }),
  page("/substances", ["Substances"], ["drugs", "cards"]),
  page("/combos", ["Combos"], ["combinations", "interactions"]),
  page("/tools", ["Tools"]),
  page("/tools/calm", ["Calm"]),
  page("/tools/mushrooms", ["Mushroom converter"]),
  page("/tools/sos", ["Emergency"], ["overdose"]),
  page("/vision", ["Vision"], ["about", "mission"]),
  page("/legal", ["Legal"]),
];
const suggest = (path) => suggestRoutes(path, destinations);
const ids = (path) => suggest(path).map(({ id }) => id);

test("normalizes what people type and what links do to it", () => {
  assert.equal(normalizeSegment("K%C3%A9tamine.html"), "ketamine");
  assert.equal(normalizeSegment("LSD + MDMA"), "lsd~mdma");
  assert.equal(normalizeSegment("100%"), "100");
});

test("finds misspelt substances", () => {
  for (const [path, id] of [
    ["/ketamin", "ketamine"], ["/kettamine", "ketamine"], ["/ketamnie/", "ketamine"], ["/mushroom", "mushrooms"],
    ["/benzodiazapines", "benzodiazepines"], ["/amphetamine", "amphetamines"], ["/2cx", "2c-x"], ["/ghb", "ghb-gbl"], ["/LSD.html", "lsd"],
  ]) assert.equal(ids(path)[0], id, path);
});

test("knows street names and names in other languages", () => {
  for (const [path, id] of [["/acid", "lsd"], ["/molly", "mdma"], ["/2c-b", "2c-x"], ["/e", "mdma"], ["/champignons", "mushrooms"], ["/crystal-meth", "amphetamines"]]) {
    assert.equal(ids(path)[0], id, path);
  }
});

test("offers every close name when a short one is ambiguous", () => {
  const found = ids("/dmx");
  assert.equal(found[0], "dxm");
  assert.ok(found.includes("dmt"));
});

test("ignores wrong languages, sections and extensions around a name", () => {
  for (const path of ["/en/ketamine", "/fr-ch/ketamine", "/substances/ketamine", "/drugs/ketamine", "/ketamine/nope", "/blog/what-is-ketamine"]) {
    assert.equal(ids(path)[0], "ketamine", path);
  }
  assert.deepEqual(ids("/fr/vision"), ["/vision"]);
});

test("returns to the same detail page", () => {
  assert.equal(suggest("/ketamin/effects")[0].href, "/ketamine/effects");
  assert.equal(suggest("/fr/ketamin/effect")[0].href, "/ketamine/effects");
  assert.equal(suggest("/ketamin/legal")[0].href, "/ketamine/legal");
});

test("uses the section as context", () => {
  assert.equal(ids("/tools/calmm")[0], "/tools/calm");
  assert.equal(ids("/tools/mushroom")[0], "/tools/mushrooms");
  assert.equal(ids("/combo")[0], "/combos");
});

test("recognises combinations in chart order", () => {
  for (const path of ["/lsd~mdma", "/mdma+lsd", "/lsd-and-mdma", "/combos/lsd-mdma", "/lsd/mdma", "/fr/mdma-et-lsd"]) {
    const [first] = suggest(path);
    assert.equal(first.href, "/combos?combo=mdma~lsd", path);
    assert.deepEqual(first.pair, ["mdma", "lsd"]);
  }
  assert.ok(!ids("/ghb-gbl-info").includes("combo"));
  assert.ok(!ids("/lsd~lsd").includes("combo"));
});

test("says nothing rather than something far-fetched", () => {
  for (const path of ["/", "/404", "/fr/", "/wp-admin", "/xyzzy", "/a", "/.env", "/%E0%A4%A"]) assert.deepEqual(ids(path), [], path);
});

test("never returns more than three", () => {
  for (const path of ["/d", "/mushrooms/x/y", "/dmx/lsd/mdma"]) assert.ok(ids(path).length <= 3, path);
});

test("only claims certainty for a combination when both names are exact", () => {
  assert.equal(suggest("/lsd~mdma")[0].score, 1);
  const [first] = suggest("/ketamnie~lsd");
  assert.equal(first.id, "combo");
  assert.ok(first.score < 1);
});
