#!/usr/bin/env node
/**
 * Fetches subjective effect descriptions and categories from the PsychonautWiki
 * URLs linked in TripSit's drugs.json (for the 25 curated substances).
 *
 * Writes:
 *   packages/shared/data/subjective-effects.json          (language-independent metadata)
 *   packages/shared/i18n/content/en/subjective-effects.json (English titles + descriptions)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const monorepoRoot = path.resolve(__dirname, "../../..");
const sharedRoot = path.resolve(__dirname, "..");

const drugs = JSON.parse(fs.readFileSync(path.join(monorepoRoot, "drugs/drugs.json"), "utf8"));
const config = JSON.parse(fs.readFileSync(path.join(monorepoRoot, "combogen/config.json"), "utf8"));
const enTripsit = JSON.parse(fs.readFileSync(path.join(monorepoRoot, "drugs/translations/en.json"), "utf8"));

const labelToKey = {};
for (const [k, v] of Object.entries(enTripsit.drugs)) labelToKey[v] = k;
const curatedKeys = config.tableOrder.flat().map((l) => labelToKey[l] ?? l.toLowerCase());
const keyAlias = { dxm: "dextromethorphan", "ghb/gbl": "ghb" };

function toSlug(label) {
  return label
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function titleFromUrl(url) {
  const m = url.match(/\/wiki\/(.+)$/);
  if (!m) return null;
  return decodeURIComponent(m[1]).replace(/_/g, " ");
}

// Collect unique effects across the 25 curated substances
const effectMap = new Map();
for (const key of curatedKeys) {
  const drug = drugs[key] ?? drugs[keyAlias[key]];
  if (!drug?.pweffects) continue;
  for (const [label, url] of Object.entries(drug.pweffects)) {
    const id = toSlug(label);
    if (!effectMap.has(id)) {
      effectMap.set(id, {
        id,
        pwKey: label,
        url,
        wikiTitle: titleFromUrl(url) ?? label,
        substances: [],
      });
    }
    const entry = effectMap.get(id);
    if (!entry.substances.includes(key)) entry.substances.push(key);
  }
}

const effects = [...effectMap.values()].sort((a, b) => a.pwKey.localeCompare(b.pwKey));
console.log(`Found ${effects.length} unique subjective effects.`);

// Fetch in batches of 15 via PsychonautWiki MediaWiki API (exlimit max is 20 for exintro)
const BATCH_SIZE = 15;
const apiResults = new Map(); // id -> { resolvedTitle, missing, extract, categories }

async function fetchBatch(titles) {
  const params = new URLSearchParams({
    action: "query",
    format: "json",
    redirects: "1",
    prop: "extracts|categories",
    exintro: "1",
    explaintext: "1",
    exlimit: "max",
    cllimit: "max",
    titles: titles.join("|"),
  });
  const res = await fetch(`https://psychonautwiki.org/w/api.php?${params.toString()}`, {
    headers: { "user-agent": "psy.cards-data-importer/1.0 (https://psy.cards)" },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

for (let i = 0; i < effects.length; i += BATCH_SIZE) {
  const batch = effects.slice(i, i + BATCH_SIZE);
  const titles = batch.map((e) => e.wikiTitle);
  console.log(`Fetching batch ${Math.floor(i / BATCH_SIZE) + 1}/${Math.ceil(effects.length / BATCH_SIZE)} (${titles.length} pages)...`);
  const data = await fetchBatch(titles);

  const normalized = new Map();
  for (const n of data.query?.normalized ?? []) normalized.set(n.from, n.to);
  const redirects = new Map();
  for (const r of data.query?.redirects ?? []) redirects.set(r.from, r.to);

  const pagesByTitle = new Map();
  for (const page of Object.values(data.query?.pages ?? {})) {
    pagesByTitle.set(page.title, page);
  }

  for (const e of batch) {
    let t = e.wikiTitle;
    if (normalized.has(t)) t = normalized.get(t);
    if (redirects.has(t)) t = redirects.get(t);
    const page = pagesByTitle.get(t);
    apiResults.set(e.id, {
      resolvedTitle: page?.title ?? t,
      missing: Boolean(page?.missing),
      extract: page?.extract ?? "",
      categories: (page?.categories ?? []).map((c) => c.title.replace(/^Category:/, "")),
    });
  }
}

// Classify effect category from PsychonautWiki categories
function classifyCategory(categories, pwKey) {
  const cats = categories.map((c) => c.toLowerCase());
  const has = (needle) => cats.some((c) => c.includes(needle));

  if (has("transpersonal")) return "transpersonal";
  if (has("disconnective")) return "disconnective";
  if (has("multisensory")) return "multisensory";
  if (has("auditory")) return "auditory";
  if (has("tactile")) return "tactile";
  if (has("visual") || has("geometry") || has("hallucinatory") || has("distortion") && /visual|colour|color|vision|depth|perspective|tracer|drift|after image|magnif|brightness|cubism|orbism|scenery|machinescape|entity|entities|hallucination|recursion|transformation|texture|frame rate/i.test(pwKey)) {
    return "visual";
  }
  if (has("cognitive")) return "cognitive";
  if (has("physical")) return "physical";
  if (has("uncomfortable")) return "physical";

  // Fallback heuristics for redirects or sparsely categorized pages
  const lower = pwKey.toLowerCase();
  if (/geometry|visual|colour|color|vision|brightness|tracer|drift|after image|depth|magnif|cubism|orbism|scenery|slicing|machinescape|entit|hallucination|recursion|transformation|texture|frame rate|perspective|acuity/.test(lower)) return "visual";
  if (/auditory/.test(lower)) return "auditory";
  if (/tactile/.test(lower)) return "tactile";
  if (/disconnect|depersonal|derealiz/.test(lower)) return "disconnective";
  if (/unity|spiritual|eternalism|predetermin|self-design|interdependent|inner mechanics|semantic concept|mindfulness|subconscious/.test(lower)) return "transpersonal";
  if (/synaesthesia|synesthesia|gravity|bodily form/.test(lower)) return "multisensory";
  if (/thought|memory|amnesia|analysis|anxiety|creativity|cognitive|conceptual|déjà|deja|delusion|depression|disinhibition|ego|emotion|empathy|focus|immersion|information|irritability|language|laughter|mania|motivation|novelty|paranoia|pattern|bias|meaning|personality|psychosis|rejuvenation|scenarios|simultaneous|suggestibility|time|wakefulness|redosing|impending doom/.test(lower)) return "cognitive";
  return "physical";
}

function stripListIntro(text) {
  // Remove trailing sentences introducing a list below on the wiki page.
  const sentences = text.match(/[^.!?]+(?:[.!?]+|$)/g) ?? [text];
  const kept = [];
  for (const rawSentence of sentences) {
    const s = rawSentence.trim();
    if (!s) continue;
    if (
      /:\s*$/.test(s) ||
      /\b(described|documented|listed|broken down|summarized|summarised|outlined|detailed)\b[^.]*\bbelow\b/i.test(s) ||
      /\b(include|includes|including|follows|following)\s*:?\s*$/i.test(s)
    ) {
      break;
    }
    kept.push(s);
  }
  return kept.join(" ").trim();
}

function cleanExtract(raw) {
  if (!raw) return { description: "" };
  const paragraphs = raw
    .replace(/\r\n/g, "\n")
    .split(/\n+/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter((p) => p.length > 0 && !/^may refer to:?$/i.test(p));

  if (paragraphs.length === 0) return { description: "" };

  const kept = [];
  let totalLen = 0;
  for (let i = 0; i < paragraphs.length && kept.length < 2; i++) {
    const rawPara = paragraphs[i];
    // Stop before a wiki list introducer paragraph or truncated bullet item
    const hitListIntro =
      /:\s*$/.test(rawPara) ||
      /\b(described|documented|listed)\b[^.]*\bbelow\b/i.test(rawPara);

    const cleaned = stripListIntro(rawPara);
    if (cleaned) {
      if (kept.length > 0 && totalLen > 240 && /^this (effect|experience|component) is (most )?commonly induced/i.test(cleaned)) {
        break;
      }
      if (kept.length === 0 || totalLen + cleaned.length <= 560 || totalLen < 180) {
        kept.push(cleaned);
        totalLen += cleaned.length;
      }
    }
    if (hitListIntro) break;
  }

  return {
    description: kept.join("\n\n"),
  };
}

const missingList = [];
const emptyList = [];
const metaOut = {};
const enOut = {};
const categoryCounts = {};

for (const e of effects) {
  const res = apiResults.get(e.id);
  if (res.missing) missingList.push(`${e.pwKey} (${e.wikiTitle})`);
  if (!res.extract) emptyList.push(`${e.pwKey} (${res.resolvedTitle})`);

  const category = classifyCategory(res.categories, e.pwKey);
  categoryCounts[category] = (categoryCounts[category] ?? 0) + 1;

  const { description } = cleanExtract(res.extract);

  metaOut[e.id] = {
    pwKey: e.pwKey,
    url: e.url,
    category,
    substances: e.substances,
  };

  enOut[e.id] = {
    name: e.pwKey,
    description,
  };
}

console.log("Category breakdown:", categoryCounts);
if (missingList.length) console.log("Missing pages:", missingList);
if (emptyList.length) console.log("Empty extracts:", emptyList);

fs.writeFileSync(
  path.join(sharedRoot, "data/subjective-effects.json"),
  JSON.stringify(metaOut, null, 2) + "\n"
);
fs.writeFileSync(
  path.join(sharedRoot, "i18n/content/en/subjective-effects.json"),
  JSON.stringify(enOut, null, 2) + "\n"
);
console.log("Wrote packages/shared/data/subjective-effects.json and packages/shared/i18n/content/en/subjective-effects.json");
