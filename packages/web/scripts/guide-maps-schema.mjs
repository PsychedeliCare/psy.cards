/**
 * Shape of a chapter of /guides/maps
 * (packages/shared/i18n/guides/maps/chapters/<locale>/<id>.json), checked by
 * scripts/guide-maps.test.mjs. Also runs on its own:
 *
 *   node scripts/guide-maps-schema.mjs <file.json> [more files]
 */
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { pathToFileURL } from "node:url";

export const CHAPTER_IDS = [
  "forewords", "introduction", "history", "principles", "legal",
  "planning", "recruiting", "roles", "training", "logistics", "care-space",
  "running", "screening", "therapies", "welfare", "partners", "risk",
  "case-studies", "resources", "final-words", "street-names", "research", "drug-effects",
];

/** Cards of the site a chapter may link to with `[label](substance:<slug>)`. */
export const SUBSTANCE_SLUGS = [
  "lsd", "mushrooms", "dmt", "mescaline", "dox", "nbomes", "2c-x", "2c-t-x", "5-meo-xxt", "cannabis",
  "ketamine", "mxe", "dxm", "nitrous", "amphetamines", "mdma", "cocaine", "caffeine",
  "alcohol", "ghb-gbl", "opioids", "tramadol", "benzodiazepines", "maois", "ssris",
  "amanita", "ibogaine", "kanna", "kava", "kratom", "methylphenidate", "pcp", "poppers",
  "pregabalin", "salvia", "synthetic-cannabinoids", "x-mmc",
];

export const TOOL_SLUGS = ["sos", "logbook", "calm", "buddy", "tolerance", "powder", "market", "prompts"];

/** Keys whose values are the same in every language. */
export const STRUCTURAL_KEYS = new Set(["type", "id", "tone", "url", "slug", "authors", "ordered"]);

const TONES = new Set(["tip", "note", "warn", "danger"]);
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const LINK = /\[([^\]]+)\]\(([^)]+)\)/g;

const isText = (value) => typeof value === "string" && value.trim().length > 0;
const words = (text) => text.trim().split(/\s+/).length;

/** Every problem found in one chapter, as `path: message` lines. */
export function validateChapter(chapter, { id = "", english = true } = {}) {
  const errors = [];
  const fail = (path, message) => errors.push(`${path}: ${message}`);

  const text = (value, path, { max, maxWords } = {}) => {
    if (!isText(value)) return fail(path, "must be a non-empty string");
    if (max && english && value.length > max) fail(path, `longer than ${max} characters (${value.length})`);
    if (maxWords && english && words(value) > maxWords) fail(path, `longer than ${maxWords} words (${words(value)})`);
    if (/[—]/.test(value)) fail(path, "no em dashes: use a comma, a colon or two sentences");
    if (/\*\*[^*]*$/.test(value.replace(/\*\*[^*]+\*\*/g, ""))) fail(path, "unbalanced ** marker");
    for (const match of value.matchAll(LINK)) {
      const target = match[2];
      if (/^https?:\/\//.test(target)) continue;
      const [kind, rest = ""] = target.split(":");
      const [name] = rest.split("#");
      if (kind === "chapter" && CHAPTER_IDS.includes(name)) continue;
      if (kind === "substance" && SUBSTANCE_SLUGS.includes(name)) continue;
      if (kind === "tool" && TOOL_SLUGS.includes(name)) continue;
      fail(path, `unknown link target "${target}"`);
    }
  };
  const list = (value, path, check, { min = 1, max = 40 } = {}) => {
    if (!Array.isArray(value)) return fail(path, "must be a list");
    if (value.length < min) fail(path, `needs at least ${min} item(s)`);
    if (value.length > max) fail(path, `has more than ${max} items`);
    value.forEach((item, index) => check(item, `${path}[${index}]`));
  };
  const only = (node, path, allowed) => {
    for (const key of Object.keys(node)) if (!allowed.includes(key)) fail(path, `unknown key "${key}"`);
  };
  const object = (value, path) => {
    if (value && typeof value === "object" && !Array.isArray(value)) return true;
    fail(path, "must be an object");
    return false;
  };

  if (!object(chapter, "chapter")) return errors;
  only(chapter, "chapter", ["title", "short", "summary", "lead", "authors", "takeaways", "sections"]);
  text(chapter.title, "title", { max: 90 });
  text(chapter.short, "short", { max: 28 });
  text(chapter.summary, "summary", { max: 180 });
  text(chapter.lead, "lead", { maxWords: 90 });
  list(chapter.authors, "authors", (name, path) => text(name, path, { max: 60 }), { min: 0, max: 40 });
  list(chapter.takeaways, "takeaways", (item, path) => text(item, path, { max: 170 }), { min: 3, max: 6 });

  const sectionIds = new Set();
  const checklistIds = new Set();

  const blocks = {
    p: (block, path) => {
      only(block, path, ["type", "text"]);
      text(block.text, `${path}.text`, { maxWords: 95 });
    },
    list: (block, path) => {
      only(block, path, ["type", "title", "items", "ordered"]);
      if (block.title !== undefined) text(block.title, `${path}.title`, { max: 80 });
      if (block.ordered !== undefined && typeof block.ordered !== "boolean") fail(`${path}.ordered`, "must be true or false");
      list(block.items, `${path}.items`, (item, at) => text(item, at, { max: 260 }), { max: 14 });
    },
    steps: (block, path) => {
      only(block, path, ["type", "title", "items"]);
      if (block.title !== undefined) text(block.title, `${path}.title`, { max: 80 });
      list(block.items, `${path}.items`, (item, at) => {
        if (!object(item, at)) return;
        only(item, at, ["title", "text"]);
        text(item.title, `${at}.title`, { max: 70 });
        text(item.text, `${at}.text`, { max: 320 });
      }, { min: 2, max: 10 });
    },
    dodont: (block, path) => {
      only(block, path, ["type", "do", "dont"]);
      list(block.do, `${path}.do`, (item, at) => text(item, at, { max: 180 }), { max: 8 });
      list(block.dont, `${path}.dont`, (item, at) => text(item, at, { max: 180 }), { max: 8 });
    },
    checklist: (block, path) => {
      only(block, path, ["type", "id", "title", "items"]);
      if (!SLUG.test(block.id ?? "")) fail(`${path}.id`, "must be a kebab-case id");
      if (checklistIds.has(block.id)) fail(`${path}.id`, `checklist id "${block.id}" is used twice`);
      checklistIds.add(block.id);
      text(block.title, `${path}.title`, { max: 80 });
      list(block.items, `${path}.items`, (item, at) => text(item, at, { max: 150 }), { min: 3, max: 30 });
    },
    callout: (block, path) => {
      only(block, path, ["type", "tone", "title", "text"]);
      if (!TONES.has(block.tone)) fail(`${path}.tone`, "must be tip, note, warn or danger");
      if (block.title !== undefined) text(block.title, `${path}.title`, { max: 70 });
      text(block.text, `${path}.text`, { maxWords: 70 });
    },
    terms: (block, path) => {
      only(block, path, ["type", "items"]);
      list(block.items, `${path}.items`, (item, at) => {
        if (!object(item, at)) return;
        only(item, at, ["term", "text"]);
        text(item.term, `${at}.term`, { max: 70 });
        text(item.text, `${at}.text`, { max: 320 });
      }, { max: 16 });
    },
    timeline: (block, path) => {
      only(block, path, ["type", "items"]);
      list(block.items, `${path}.items`, (item, at) => {
        if (!object(item, at)) return;
        only(item, at, ["when", "title", "text"]);
        text(item.when, `${at}.when`, { max: 24 });
        text(item.title, `${at}.title`, { max: 80 });
        text(item.text, `${at}.text`, { max: 320 });
      }, { min: 2, max: 16 });
    },
    table: (block, path) => {
      only(block, path, ["type", "title", "head", "rows"]);
      if (block.title !== undefined) text(block.title, `${path}.title`, { max: 80 });
      list(block.head, `${path}.head`, (cell, at) => text(cell, at, { max: 40 }), { min: 2, max: 4 });
      list(block.rows, `${path}.rows`, (row, at) => {
        list(row, at, (cell, cellAt) => text(cell, cellAt, { max: 220 }), { min: 2, max: 4 });
        if (Array.isArray(row) && Array.isArray(block.head) && row.length !== block.head.length) fail(at, "has a different number of cells than the head");
      }, { max: 16 });
    },
    cases: (block, path) => {
      only(block, path, ["type", "items"]);
      list(block.items, `${path}.items`, (item, at) => {
        if (!object(item, at)) return;
        only(item, at, ["title", "context", "situation", "response", "lesson"]);
        text(item.title, `${at}.title`, { max: 70 });
        text(item.context, `${at}.context`, { max: 110 });
        text(item.situation, `${at}.situation`, { maxWords: 70 });
        text(item.response, `${at}.response`, { maxWords: 80 });
        text(item.lesson, `${at}.lesson`, { maxWords: 45 });
      }, { max: 16 });
    },
    substances: (block, path) => {
      only(block, path, ["type", "items"]);
      list(block.items, `${path}.items`, (item, at) => {
        if (!object(item, at)) return;
        only(item, at, ["name", "slug", "aka", "what", "care", "risks"]);
        text(item.name, `${at}.name`, { max: 60 });
        if (item.slug !== undefined && !SUBSTANCE_SLUGS.includes(item.slug)) fail(`${at}.slug`, `unknown substance slug "${item.slug}"`);
        if (item.aka !== undefined) text(item.aka, `${at}.aka`, { max: 120 });
        text(item.what, `${at}.what`, { maxWords: 55 });
        text(item.care, `${at}.care`, { maxWords: 60 });
        if (item.risks !== undefined) text(item.risks, `${at}.risks`, { maxWords: 55 });
      }, { max: 30 });
    },
    links: (block, path) => {
      only(block, path, ["type", "title", "items"]);
      if (block.title !== undefined) text(block.title, `${path}.title`, { max: 80 });
      list(block.items, `${path}.items`, (item, at) => {
        if (!object(item, at)) return;
        only(item, at, ["label", "url", "note"]);
        text(item.label, `${at}.label`, { max: 110 });
        if (item.url !== undefined && !/^https?:\/\/\S+$/.test(item.url)) fail(`${at}.url`, "must be an http(s) URL");
        if (item.note !== undefined) text(item.note, `${at}.note`, { max: 200 });
      }, { max: 24 });
    },
  };

  list(chapter.sections, "sections", (section, path) => {
    if (!object(section, path)) return;
    only(section, path, ["id", "title", "blocks"]);
    if (!SLUG.test(section.id ?? "")) fail(`${path}.id`, "must be a kebab-case id");
    if (sectionIds.has(section.id)) fail(`${path}.id`, `section id "${section.id}" is used twice`);
    sectionIds.add(section.id);
    text(section.title, `${path}.title`, { max: 80 });
    list(section.blocks, `${path}.blocks`, (block, at) => {
      if (!object(block, at)) return;
      const check = blocks[block.type];
      if (!check) return fail(`${at}.type`, `unknown block type "${block.type}"`);
      check(block, at);
    }, { max: 8 });
  }, { min: 2, max: 10 });

  if (id && !CHAPTER_IDS.includes(id)) fail("file", `"${id}" is not a chapter id`);
  return errors;
}

/** `path → value` of everything that must not change in a translation. */
export function structure(node, path = "", out = new Map()) {
  if (Array.isArray(node)) {
    out.set(`${path}.length`, node.length);
    node.forEach((item, index) => structure(item, `${path}[${index}]`, out));
  } else if (node && typeof node === "object") {
    for (const [key, value] of Object.entries(node)) {
      const at = path ? `${path}.${key}` : key;
      if (STRUCTURAL_KEYS.has(key)) out.set(at, JSON.stringify(value));
      else structure(value, at, out);
    }
  } else {
    out.set(path, typeof node);
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let failed = false;
  for (const file of process.argv.slice(2)) {
    const id = basename(file, ".json");
    let errors;
    try {
      errors = validateChapter(JSON.parse(readFileSync(file, "utf8")), { id, english: !/\/(fr|de|it|es|pt|pl|ga)\//.test(file) });
    } catch (error) {
      errors = [`not valid JSON: ${error.message}`];
    }
    if (errors.length) failed = true;
    console.log(errors.length ? `✗ ${file}\n  ${errors.join("\n  ")}` : `✓ ${file}`);
  }
  process.exit(failed ? 1 : 0);
}
