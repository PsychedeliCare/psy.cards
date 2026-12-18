/**
 * The Tools section's routes must never collide with a card's: the worker and
 * the service worker read `/<substance>/<detail>` as a card page.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { tools, toolBySlug, toolPath } from "../src/data/tools.ts";
import { DETAIL_SLUGS, parseCardRoute } from "../src/lib/card-routes.ts";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const en = JSON.parse(read("../../shared/i18n/tools/en.json"));

test("tool slugs are unique, plain and not a card detail slug", () => {
  assert.equal(toolBySlug.size, tools.length, "duplicate slug");
  for (const tool of tools) {
    assert.match(tool.slug, /^[a-z]+$/);
    assert.ok(!DETAIL_SLUGS.includes(tool.slug), `${tool.slug} is a card detail slug`);
  }
});

test("/tools and every tool page are not read as a substance card", () => {
  for (const prefix of ["", "/fr", "/de", "/it"]) {
    assert.equal(parseCardRoute(`${prefix}/tools`), null, `${prefix}/tools`);
    for (const tool of tools) {
      assert.equal(parseCardRoute(`${prefix}${toolPath(tool.slug)}`), null, `${prefix}${toolPath(tool.slug)}`);
    }
  }
});

test("the worker reserves the tools segment too", () => {
  const worker = read("../src/worker.js");
  assert.match(worker, /["']tools["']/, "worker.js does not mention the tools segment");
});

test("every tool has a component, a name, a tagline and a sources list", () => {
  const constants = JSON.parse(read("../../shared/data/tools.json"));
  for (const tool of tools) {
    const component = `${tool.id[0].toUpperCase()}${tool.id.slice(1)}.astro`;
    assert.ok(existsSync(new URL(`../src/components/tools/${component}`, import.meta.url)), `missing ${component}`);
    assert.ok(en.hub.names[tool.id], `hub.names.${tool.id}`);
    assert.ok(en.hub.taglines[tool.id], `hub.taglines.${tool.id}`);
    assert.ok(Array.isArray(constants.pages[tool.id]), `tools.json pages.${tool.id}`);
  }
});

test("tools that state safety guidance cite at least one source", () => {
  const constants = JSON.parse(read("../../shared/data/tools.json"));
  for (const tool of tools.filter((tool) => tool.unreviewed)) {
    assert.ok(constants.pages[tool.id].length > 0, `${tool.id} shows no sources`);
  }
});
