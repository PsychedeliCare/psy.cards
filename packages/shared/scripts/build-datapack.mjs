#!/usr/bin/env node
/**
 * Builds the offline data pack shared by the native apps.
 *
 * iOS:     packages/ios/PsyCards/Resources/DataPack/{locale}/*.json
 *          packages/ios/PsyCards/{locale}.lproj/Localizable.strings
 *          packages/ios/PsyCards/Resources/Assets.xcassets/Phosphor/*
 * Android: packages/android/app/src/main/assets/datapack/{locale}/*.json
 *          (including ui.json: flattened UI strings, named {placeholders})
 *          packages/android/app/src/main/res/drawable/ph_*.xml
 *          (Android outputs are skipped until packages/android exists.)
 *
 * Card data mirrors packages/web/src/data/harm-reduction.ts (getCardData) and
 * reuses the web's own dose parser, so every platform shows the same numbers.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildDoseCharts, formatDoseTick, getRouteIcon, getRouteLabel } from "../../web/src/lib/dose-chart.ts";
import { statusIcons } from "../../web/src/data/status-icons.ts";
import { getEffectIllustrationKey } from "../../web/src/lib/effect-illustrations.ts";
import {
  TRIPSIT_REVIEW_META,
  UNREVIEWED_EXTENSION_META,
  canonicalPairKey,
  combineReviewMeta,
  isSpecialCardExtension,
  normalizeReviewMeta,
  resolveExtensionSources,
} from "../lib/extension-types.ts";
import { LIST_ALIAS_LIMIT, displayAliases, searchAliases } from "../lib/aliases.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const monorepoRoot = path.resolve(__dirname, "../../..");
const sharedRoot = path.resolve(__dirname, "..");
const iosRoot = path.join(monorepoRoot, "packages/ios/PsyCards");
const dataPackRoot = path.join(iosRoot, "Resources/DataPack");
const iosPhosphorRoot = path.join(iosRoot, "Resources/Assets.xcassets/Phosphor");
const iosHologramsRoot = path.join(iosRoot, "Resources/Assets.xcassets/Holograms");
const iosRecoveryRoot = path.join(iosRoot, "Resources/Assets.xcassets/Recovery");
const androidRoot = path.join(monorepoRoot, "packages/android/app/src/main");
const hasAndroid = fs.existsSync(path.join(monorepoRoot, "packages/android"));

const LOCALES = ["en", "fr", "de", "it", "es", "pt", "pl", "ga"];
const DATAPACK_VERSION = 2;

const groupOverrides = {
  cannabis: "cannabinoid",
  mdma: "empathogen",
  opioids: "opioid",
  tramadol: "opioid",
};

const visibleGroupOrder = [
  "stimulant",
  "empathogen",
  "psychedelic",
  "dissociative",
  "depressant",
  "opioid",
  "cannabinoid",
];

const groupOrder = ["antidepressant", ...visibleGroupOrder];

const keyAlias = {
  dxm: "dextromethorphan",
  "ghb/gbl": "ghb",
};

const faToIcon = {
  "fa-arrow-up": "arrow-fat-line-up",
  "fa-dot-circle-o": "arrow-fat-line-right",
  "fa-arrow-down": "arrow-fat-line-down",
  "fa-warning": "warning",
  "fa-heartbeat": "heartbeat",
  "fa-times": "warning-octagon",
  "fa-flash": "flash",
  "fa-question": "question",
};

const legendOrder = [
  "Dangerous",
  "Unsafe",
  "Caution",
  "Low Risk & Synergy",
  "Low Risk & No Synergy",
  "Low Risk & Decrease",
];

/** Card "Don't mix with" chips (web AVOID_STATUSES), most severe first. */
const AVOID_STATUSES = ["dangerous", "serotoninsyndrome", "unsafe"];

/** Within a severity, the substances people most often mix come first (web comboRank). */
const comboPriority = readJson("packages/shared/data/combo-priority.json");
const comboRank = (key) => {
  const index = comboPriority.indexOf(key);
  return index === -1 ? comboPriority.length : index;
};

/** Ten substances the combo matrix opens with (web data/config.ts commonSubstanceKeys). */
const COMMON_SUBSTANCE_KEYS = [
  "amphetamines",
  "cocaine",
  "mdma",
  "lsd",
  "mushrooms",
  "ketamine",
  "alcohol",
  "ghb/gbl",
  "benzodiazepines",
  "cannabis",
];
const COMMON_SUBSTANCE_KEY_SET = new Set(COMMON_SUBSTANCE_KEYS);

/** Eleven default substances shown on empty search (web scripts/search-palette.ts). */
const DEFAULT_SEARCH_KEYS = [
  "amphetamines",
  "cocaine",
  "caffeine",
  "mdma",
  "lsd",
  "mushrooms",
  "ketamine",
  "alcohol",
  "ghb/gbl",
  "benzodiazepines",
  "cannabis",
];

/** Display order for categorized subjective effects (web data/subjective-effects.ts). */
const EFFECT_CATEGORY_ORDER = [
  "visual",
  "cognitive",
  "physical",
  "auditory",
  "tactile",
  "disconnective",
  "transpersonal",
  "multisensory",
];

/** Gable rows whose key is a class keep the paper's compound name (web MarginChart). */
const GABLE_COMPOUND_KEYS = new Set(["opioids", "amphetamines", "benzodiazepines", "ssris", "mushrooms"]);

/** Phosphor icons used by card chrome on every platform (web CardFront/CardBack/CardPopovers/TimelinePopover/Combos). */
const UI_ICONS = [
  "scales-fill",
  "shield-warning-fill",
  "user-fill",
  "sparkle-fill",
  "clock-fill",
  "skull-fill",
  "chart-bar-horizontal-fill",
  "test-tube-fill",
  "arrows-clockwise-bold",
  "arrows-counter-clockwise-bold",
  "calendar-dots-fill",
  "link-break-fill",
  "info-bold",
  "warning-fill",
  "prohibit-fill",
  "siren-fill",
  "phone-call-fill",
  "wine-fill",
  "caret-down-bold",
  "caret-up-bold",
  "timer-fill",
  "hourglass-medium-fill",
  "moon-stars-fill",
  "gender-male-bold",
  "gender-female-bold",
  "minus-bold",
  "plus-bold",
  "x-bold",
  "timer",
  "hourglass-medium",
  "pill",
  "github-logo-fill",
  "book-open-text-fill",
  "flask-fill",
  "globe-hemisphere-west-fill",
  "list-bullets-bold",
  "magnifying-glass-bold",
  "caret-left-bold",
  "caret-right-bold",
  "cards-fill",
  "grid-nine-fill",
  "gear-six-fill",
  "record-fill",
  "hand-heart-fill",
  "gavel-fill",
  "first-aid-kit-fill",
  "phone-fill",
  "arrow-square-out-bold",
  "arrow-up-right-bold",
  "arrow-left-bold",
  "arrows-out-simple-bold",
  "sliders-horizontal-bold",
  "sun-horizon-fill",
  "brain-fill",
  "eye-bold",
  "eye-slash-bold",
  "check-bold",
  "shopping-cart-simple-fill",
  "squares-four-fill",
  "aperture-bold",
  "pill-fill",
  "drop-fill",
  "person-simple-bold",
  "first-aid-fill",
  "clipboard-text-fill",
  "cloud-arrow-down-fill",
  "cloud-check-fill",
  "wifi-slash-bold",
  "compass-fill",
  "arrows-left-right-bold",
  "arrow-counter-clockwise-bold",
  "check-circle-fill",
  "shield-check-fill",
];

const LEGAL_STATUSES = ["legal", "medical", "decriminalised", "grey", "illegal", "unknown"];

/** The first dialable number in a field like "112 or 999" (web local-info.ts). */
function dialable(value) {
  return value?.match(/\+?\d[\d\s-]*\d|\d/)?.[0].trim();
}

/** A product name as an i18n key: "heroin (brown)" → "heroinBrown" (web data/market.ts). */
function productKey(product) {
  return product
    .replace(/[()]/g, "")
    .trim()
    .split(/\s+/)
    .map((word, index) => (index === 0 ? word.toLowerCase() : word[0].toUpperCase() + word.slice(1).toLowerCase()))
    .join("");
}

/** KnowDrugs has no Italian or Portuguese edition; such locales get its fallback (web data/market.ts). */
function knowdrugsLocale(knowdrugs, locale) {
  return knowdrugs.locales.includes(locale) ? locale : knowdrugs.fallbackLocale;
}

/** The substance's page on knowdrugs.app in the reader's language, if it has one. */
function knowdrugsSubstanceUrl(knowdrugs, key, locale) {
  const slug = knowdrugs.substances?.[key];
  if (!slug) return null;
  const kd = knowdrugsLocale(knowdrugs, locale);
  const seg = knowdrugs.paths?.substances?.[kd];
  if (!seg) return null;
  return `${knowdrugs.base}/${kd}/${seg}/${knowdrugs.substanceSlugs?.[kd]?.[key] ?? slug}`;
}

/** A service's KnowDrugs page per site language. */
function knowdrugsServiceUrls(knowdrugs, organisationId, locales) {
  const slug = knowdrugs.services?.[organisationId];
  if (!slug) return null;
  return Object.fromEntries(
    locales.map((locale) => [locale, `${knowdrugs.base}/${knowdrugsLocale(knowdrugs, locale)}/${knowdrugs.paths.services}/${slug}`])
  );
}

/** Direct substance monograph URL on dose.wiki, if mapped. */
function dosewikiMonographUrl(dosewiki, key) {
  const slug = dosewiki.substances?.[key];
  return slug ? `${dosewiki.base}/${slug}` : null;
}

/** Primary dose.wiki URL for a substance card (monograph first, category directory fallback). */
function dosewikiSubstanceUrl(dosewiki, key) {
  const monograph = dosewikiMonographUrl(dosewiki, key);
  if (monograph) return monograph;
  const category = dosewiki.categories?.[key];
  return category ? `${dosewiki.base}/category/${category}` : null;
}

/** Deep link to a section anchor on a dose.wiki substance monograph. */
function dosewikiSectionUrl(dosewiki, key, section) {
  const monograph = dosewikiMonographUrl(dosewiki, key);
  const anchor = dosewiki.sections?.[section];
  return monograph && anchor ? `${monograph}#${anchor}` : null;
}

/** Dedicated Effect Index feature/intensity-scale article on dose.wiki (e.g. DMT, DXM). */
function dosewikiArticleUrl(dosewiki, key) {
  const slug = dosewiki.articles?.[key];
  return slug ? `${dosewiki.base}/articles/${slug}` : null;
}

/** Subjective-effect article URL on dose.wiki unless listed in unmatchedEffects. */
function dosewikiEffectUrl(dosewiki, effectId, unmatchedSet) {
  if (!effectId || unmatchedSet.has(effectId)) return null;
  const slug = dosewiki.effectSlugs?.[effectId] ?? effectId;
  return `${dosewiki.base}/effects/${slug}`;
}

/** Official price and purity snapshots for a country (web data/local-info.ts). */
function buildLocalMarket(prices, code) {
  const market = prices?.countries?.[code.toUpperCase()];
  if (!market) return null;
  const sources = prices.sources ?? {};
  return {
    currency: market.currency,
    items: (market.items ?? []).map((row) => {
      const source = sources[row.source];
      return {
        substance: row.substance,
        product: row.product,
        productKey: productKey(row.product),
        unit: row.unit,
        price: row.price ?? null,
        purity: row.purity ?? null,
        year: row.year,
        sourceTitle: source?.publisher ?? row.source,
        sourceUrl: source?.page ?? source?.url ?? "",
      };
    }),
  };
}

/** Reform organisations for a country, then Europe-wide ones (web data/market.ts). */
function buildAdvocacy(advocacyOrgs, code) {
  const country = code.toUpperCase();
  const mapOrg = ({ id, name, country: c, url, focus, description }) => ({
    id,
    name,
    country: c,
    url,
    focus: focus ?? [],
    description: description ?? {},
  });
  const local = advocacyOrgs.filter((org) => org.country === country).map(mapOrg);
  const europe = advocacyOrgs.filter((org) => org.country === "EU").map(mapOrg);
  return [...local, ...europe];
}

/**
 * Country-specific card data (legal status, emergency numbers, harm
 * reduction organisations, market snapshots, and reform groups), shared by
 * every locale. Mirrors packages/web/src/data/local-info.ts (getLocalInfo).
 */
function buildLocalInfo(prices, advocacyFile, knowdrugs) {
  const dir = path.join(sharedRoot, "data/legality");
  const files = fs.existsSync(dir)
    ? fs.readdirSync(dir).filter((name) => /^[A-Z]{2}\.json$/.test(name) && name !== "ZZ.json")
    : [];
  const organisations = readSharedJsonIfExists("data/organisations.json", { organisations: [] }).organisations ?? [];
  const advocacyOrgs = advocacyFile?.organisations ?? [];
  const score = (org) => (org.featured ? 4 : 0) + (org.scope === "national" ? 2 : org.scope === "online" ? 1 : 0);
  const countries = {};
  for (const name of files.sort()) {
    const file = JSON.parse(fs.readFileSync(path.join(dir, name), "utf8"));
    const code = file.country.toUpperCase();
    const sources = file.sources ?? {};
    const substances = {};
    for (const [key, entry] of Object.entries(file.substances ?? {})) {
      substances[key] = {
        status: LEGAL_STATUSES.includes(entry.status) ? entry.status : "unknown",
        note: entry.note ?? null,
        confidence: entry.confidence ?? null,
        sources: (entry.sources ?? []).flatMap((id) => (sources[id] ? [{ title: sources[id].title, url: sources[id].url ?? null }] : [])),
      };
    }
    countries[code] = {
      country: code,
      name: file.name,
      asOf: file.asOf,
      summary: file.summary ?? null,
      emergency: {
        number: dialable(file.emergency?.ambulance) ?? dialable(file.emergency?.general) ?? "112",
        general: file.emergency?.general ?? null,
        poison: dialable(file.emergency?.poisonControl?.phone)
          ? { name: file.emergency.poisonControl.name, phone: dialable(file.emergency.poisonControl.phone) }
          : null,
        poisonNote: file.poisonControlNote ?? null,
      },
      callingForHelp: file.callingForHelp ?? null,
      drugChecking: file.drugChecking ?? null,
      substances,
      organisations: organisations
        .filter((org) => org.country?.toUpperCase() === code)
        .sort((a, b) => score(b) - score(a))
        .map((org) => ({
          id: org.id,
          name: org.name,
          city: org.city ?? null,
          scope: org.scope,
          services: org.services ?? [],
          url: org.url ?? null,
          phone: org.phone ?? null,
          substances: org.substances ?? ["all"],
          featured: Boolean(org.featured),
          description: org.description ?? {},
          knowdrugs: knowdrugsServiceUrls(knowdrugs, org.id, LOCALES),
        })),
      market: buildLocalMarket(prices, code),
      advocacy: buildAdvocacy(advocacyOrgs, code),
    };
  }
  return { countries };
}

function readJson(relativePath) {
  return JSON.parse(fs.readFileSync(path.join(monorepoRoot, relativePath), "utf8"));
}

function readSharedJson(relativePath) {
  return JSON.parse(fs.readFileSync(path.join(sharedRoot, relativePath), "utf8"));
}

function readSharedJsonIfExists(relativePath, fallback) {
  const file = path.join(sharedRoot, relativePath);
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : fallback;
}

function writeJson(filePath, data) {
  const raw = JSON.stringify(data, null, 2) + "\n";
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, raw);
  return raw;
}

function writeCompactMapJson(filePath, map) {
  const lines = Object.entries(map).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`);
  const raw = `{\n${lines.join(",\n")}\n}\n`;
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, raw);
  return raw;
}

function hashFileEntry(logicalPath, raw) {
  const sha256 = crypto.createHash("sha256").update(raw, "utf8").digest("hex");
  const size = Buffer.byteLength(raw, "utf8");
  const slug = logicalPath.replace(/\.json$/, "").replace(/\//g, "__");
  return {
    sha256,
    size,
    url: `/datapack/files/${slug}.${sha256.slice(0, 8)}.json`,
  };
}

function uniqueStrings(values) {
  const seen = new Set();
  const out = [];
  for (const value of values) {
    if (typeof value !== "string") continue;
    const trimmed = value.trim();
    if (!trimmed) continue;
    const lower = trimmed.toLocaleLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    out.push(trimmed);
  }
  return out;
}

function overlayText(value) {
  if (value && typeof value === "object" && "text" in value) return value.text;
  return value;
}

/** Same semantics as the web's applyOverlayValue (packages/web/src/data/drugs.ts). */
function applyOverlay(base, overlay) {
  if (overlay === undefined || overlay === null) return base;
  if (typeof overlay === "object" && "text" in overlay) return overlay.text;
  if (Array.isArray(base) && Array.isArray(overlay)) {
    return overlay.map((item, i) => {
      if (item && typeof item === "object" && "text" in item) return item.text;
      return base[i] ?? item;
    });
  }
  if (base && typeof base === "object" && !Array.isArray(base) && typeof overlay === "object" && !Array.isArray(overlay)) {
    const result = { ...base };
    for (const [key, value] of Object.entries(overlay)) {
      result[key] = applyOverlay(base[key], value);
    }
    return result;
  }
  return base;
}

function keyToSlug(key) {
  return key.replace(/\//g, "-");
}

function toTitleCase(text) {
  return text.replace(/\b\w+/g, (word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase());
}

function loadDrugOverlays(locale) {
  const overlays = {};
  for (const rel of [`i18n/content/${locale}/drugs`, `i18n/extensions/${locale}/drugs`]) {
    const dir = path.join(sharedRoot, rel);
    if (!fs.existsSync(dir)) continue;
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".json"))) {
      const key = file.replace(/\.json$/, "").replace(/__/g, "/");
      overlays[key] = { ...(overlays[key] ?? {}), ...JSON.parse(fs.readFileSync(path.join(dir, file), "utf8")) };
    }
  }
  return overlays;
}

function loadExtensions() {
  const manifest = readSharedJsonIfExists("data/extensions/manifest.json", { schemaVersion: 1, substances: [] });
  const sourcesFile = readSharedJsonIfExists("data/extensions/sources.json", { schemaVersion: 1, sources: {} });
  const combosFile = readSharedJsonIfExists("data/extensions/combos.json", { schemaVersion: 1, pairs: {} });
  const dir = path.join(sharedRoot, "data/extensions/substances");
  const discovered = new Map();
  if (fs.existsSync(dir)) {
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
      const raw = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
      if (!raw?.key) continue;
      discovered.set(raw.key, {
        ...raw,
        review: normalizeReviewMeta(raw.review, "extension"),
        sources: Array.isArray(raw.sources) ? raw.sources : [],
      });
    }
  }
  const substances = [];
  const byKey = new Map();
  for (const key of [...(manifest.substances ?? []), ...(manifest.specialCards ?? [])]) {
    const entry = discovered.get(key);
    if (!entry || byKey.has(entry.key)) continue;
    byKey.set(entry.key, entry);
    substances.push(entry);
  }
  for (const [key, entry] of [...discovered.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    if (byKey.has(key)) continue;
    byKey.set(key, entry);
    substances.push(entry);
  }
  const sources = { ...(sourcesFile.sources ?? {}) };
  for (const entry of substances) {
    for (const src of entry.sources ?? []) {
      if (src && typeof src === "object" && typeof src.id === "string" && !sources[src.id]) {
        sources[src.id] = src;
      }
    }
  }
  const pairs = {};
  for (const [rawKey, entry] of Object.entries(combosFile.pairs ?? {})) {
    const parts = rawKey.split("|");
    if (parts.length !== 2) continue;
    pairs[canonicalPairKey(parts[0], parts[1])] = {
      ...entry,
      review: normalizeReviewMeta(entry.review, "extension"),
    };
  }
  return { manifest, substances, byKey, sources, pairs };
}

function deepMergePlain(base, patch) {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) return patch ?? base;
  if (!base || typeof base !== "object" || Array.isArray(base)) return structuredClone(patch);
  const out = { ...base };
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue;
    out[k] =
      v && typeof v === "object" && !Array.isArray(v) && out[k] && typeof out[k] === "object" && !Array.isArray(out[k])
        ? deepMergePlain(out[k], v)
        : v;
  }
  return out;
}

function flattenMessages(obj, prefix = "") {
  const out = [];
  for (const [key, value] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === "object" && !Array.isArray(value)) {
      out.push(...flattenMessages(value, full));
    } else if (typeof value === "string") {
      out.push([full, value]);
    }
  }
  return out;
}

function getNested(obj, dotted) {
  return dotted.split(".").reduce((current, part) => (current && typeof current === "object" ? current[part] : undefined), obj);
}

function makeT(ui) {
  return (key, vars = {}) => {
    const value = getNested(ui, key);
    let text = typeof value === "string" ? value : key;
    for (const [name, replacement] of Object.entries(vars)) text = text.replaceAll(`{${name}}`, replacement);
    return text;
  };
}

/**
 * Named `{placeholders}` are kept verbatim: the apps substitute them by name,
 * so translations may reorder arguments freely.
 */
function iosStringValue(value) {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n");
}

function resolveStatus(raw, localeBundle, comboDefs, combogen) {
  const rewrite = combogen.rewriteInteraction ?? {};
  const interactionClass = combogen.interactionClass;
  const lower = (raw ?? "").toLowerCase();
  const normalised = rewrite[lower] ?? (raw ? lower : "fallback");
  const [statusKey, faIcon] = interactionClass[normalised] ?? interactionClass.fallback;
  const labelByRaw = Object.fromEntries(comboDefs.map((d) => [d.status.toLowerCase(), d.status]));
  const emojiByRaw = Object.fromEntries(comboDefs.map((d) => [d.status.toLowerCase(), d.emoji]));
  const definitionByRaw = Object.fromEntries(comboDefs.map((d) => [d.status.toLowerCase(), d.definition]));

  const localizedLabel =
    localeBundle.tripsit.interactions?.[normalised] ?? localeBundle.tripsit.interactions?.[raw] ?? null;
  const statusOverlay = localeBundle.statusDefinitions[normalised];
  const fallbackOverlay = localeBundle.statusDefinitions.fallback;

  return {
    statusKey,
    icon: faToIcon[faIcon] ?? "question",
    rawStatus: normalised,
    label:
      localizedLabel ??
      labelByRaw[normalised] ??
      (normalised === "fallback" ? localeBundle.ui.status?.unknown ?? "Unknown" : normalised),
    emoji: emojiByRaw[normalised] ?? "",
    definition:
      overlayText(statusOverlay) ??
      definitionByRaw[normalised] ??
      overlayText(fallbackOverlay) ??
      localeBundle.ui.status?.unknownDefinition ??
      "Interaction data is unavailable for this pair.",
  };
}

function buildColumns(localeBundle, combogen, enLabelToKey, extensions) {
  const labelToKey = {};
  for (const [key, label] of Object.entries(localeBundle.tripsit.drugs)) labelToKey[label] = key;

  const groupNames = combogen.groupNames;
  const baseColumns = combogen.tableOrder.flatMap((groupLabels, groupIndex) =>
    groupLabels.map((label) => {
      const key = enLabelToKey[label] ?? labelToKey[label] ?? label.toLowerCase();
      return {
        key,
        label: localeBundle.drugLabels[key] ?? label,
        slug: keyToSlug(key),
        group: groupOverrides[key] ?? groupNames[groupIndex],
        review: TRIPSIT_REVIEW_META,
      };
    })
  );

  const byKey = new Map(baseColumns.map((col) => [col.key, col]));
  const combined = [...baseColumns];

  for (const ext of extensions.substances) {
    if (isSpecialCardExtension(ext)) continue;
    const localizedLabel = localeBundle.drugLabels[ext.key] ?? ext.label;
    if (ext.mode === "enrich" && byKey.has(ext.key)) {
      byKey.get(ext.key).label = localizedLabel;
      continue;
    }
    if (byKey.has(ext.key)) continue;
    const newCol = {
      key: ext.key,
      label: localizedLabel,
      slug: ext.slug ?? keyToSlug(ext.key),
      group: ext.group,
      review: ext.review,
    };
    byKey.set(ext.key, newCol);
    if (ext.insertAfter) {
      const idx = combined.findIndex((c) => c.key === ext.insertAfter);
      if (idx !== -1) {
        combined.splice(idx + 1, 0, newCol);
        continue;
      }
    }
    combined.push(newCol);
  }

  const originalOrder = new Map(combined.map((column, index) => [column.key, index]));
  const rank = (group) => {
    const index = groupOrder.indexOf(group);
    return index === -1 ? groupOrder.length : index;
  };
  return [...combined].sort(
    (a, b) => rank(a.group) - rank(b.group) || (originalOrder.get(a.key) ?? 0) - (originalOrder.get(b.key) ?? 0)
  );
}

function buildSpecialEntries(localeBundle, extensions) {
  return extensions.substances
    .filter((ext) => isSpecialCardExtension(ext))
    .map((ext) => ({
      key: ext.key,
      label: localeBundle.drugLabels[ext.key] ?? ext.label,
      slug: ext.slug ?? keyToSlug(ext.key),
      group: ext.group,
      cardKind: ext.cardKind ?? "mixture",
      excludeFromMatrix: true,
      review: ext.review,
    }));
}

function getDrug(drugs, key, overlays) {
  const base = drugs[key] ?? (keyAlias[key] ? drugs[keyAlias[key]] : undefined);
  if (!base) return undefined;
  const overlay = overlays[key];
  return overlay ? applyOverlay(structuredClone(base), overlay) : base;
}

/** First non-unit entry of a TripSit duration object (web SubstanceListCard). */
function firstDurationValue(duration) {
  if (!duration) return undefined;
  const entry = Object.entries(duration).find(([key, value]) => key !== "_unit" && typeof value === "string" && value);
  return entry?.[1];
}

function listMetaFor(drug) {
  const onset = firstDurationValue(drug?.formatted_onset);
  const duration = firstDurationValue(drug?.formatted_duration);
  const doseMap = drug?.formatted_dose ?? {};
  const oral = doseMap.Oral ?? doseMap.oral;
  const commonDose = oral?.Common ?? oral?.common;
  return {
    onset: onset ? `${onset}${drug.formatted_onset._unit ? ` ${drug.formatted_onset._unit}` : ""}` : null,
    duration: duration ? `${duration}${drug.formatted_duration._unit ? ` ${drug.formatted_duration._unit}` : ""}` : null,
    commonDose: commonDose ?? null,
  };
}

function buildSubstance(key, column, drug, substances, classDescriptions, enClassDescriptions, slangIndex, ext) {
  const structure = substances[key];
  const props = drug?.properties ?? {};
  const prettyName = drug?.pretty_name ?? column.label;
  const aliases = displayAliases(curatedAliases[key], upstreamAliases(drug), prettyName);
  const categories = [
    ...(Array.isArray(drug?.categories) ? drug.categories : []),
    ...(Array.isArray(props.categories) ? props.categories : []),
  ];

  return {
    key,
    slug: column.slug,
    label: column.label,
    prettyName,
    group: column.group,
    cardKind: ext?.cardKind ?? "substance",
    excludeFromMatrix: isSpecialCardExtension(ext),
    origin: column.review.origin,
    verificationStatus: column.review.verificationStatus,
    peerReviewed: column.review.peerReviewed,
    lastUpdated: column.review.lastUpdated ?? null,
    aliases,
    listAliases: aliases.slice(0, LIST_ALIAS_LIMIT),
    listMeta: listMetaFor(drug),
    searchTerms: uniqueStrings([
      key,
      column.label,
      drug?.pretty_name,
      ...searchAliases(curatedAliases[key], upstreamAliases(drug)),
      ...(ext?.searchOnlyAliases ?? []),
      ...categories,
      ...(slangIndex[key] ?? []),
    ]),
    summary: props.summary ?? null,
    isClass: Boolean(ext?.isClass) || key in enClassDescriptions || key in classDescriptions,
    classDescription: overlayText(classDescriptions[key]) ?? overlayText(enClassDescriptions[key]) ?? ext?.classDescription ?? null,
    dose: drug?.formatted_dose ?? null,
    doseNote: typeof props.dose === "string" ? props.dose : null,
    onset: drug?.formatted_onset ?? null,
    duration: drug?.formatted_duration ?? null,
    afterEffects: props["after-effects"] ?? null,
    effects: drug?.formatted_effects ?? null,
    avoid: props.avoid ?? null,
    halfLife: props["half-life"] ?? null,
    molecule: structure
      ? {
          smiles: structure.smiles,
          compound: structure.compound,
          representative: Boolean(structure.representative),
          assetName: `molecule_${keyToSlug(key).replace(/-/g, "_")}`,
        }
      : null,
  };
}

/** Column keys that differ from the combo dataset's (web i18n/key-aliases.ts). */
const matrixKeyAlias = { dxm: "dextromethorphan" };
const reverseMatrixKeyAlias = { dextromethorphan: "dxm" };
const resolveMatrixKey = (key) => matrixKeyAlias[key] ?? key;

/** Mirrors the web's getInteraction (packages/web/src/data/combos.ts). */
function buildCombos(columns, combos, localeBundle, comboDefs, combogen, extensions, comboSlangLookup) {
  const keys = columns.map((c) => c.key);
  const reviewByKey = new Map(columns.map((c) => [c.key, c.review]));
  const matrix = {};
  const pairs = [];

  for (let i = 0; i < keys.length; i++) {
    for (let j = 0; j < keys.length; j++) {
      if (i === j) continue;
      const a = keys[i];
      const b = keys[j];
      const dataA = resolveMatrixKey(a);
      const dataB = resolveMatrixKey(b);
      const ab = combos[dataA]?.[dataB];
      const ba = combos[dataB]?.[dataA];
      const upstreamEntry =
        ab && ba ? { status: ab.status ?? ba.status, note: ab.note ?? ba.note, sources: ab.sources ?? ba.sources } : ab ?? ba;

      const extEntry =
        extensions.pairs[canonicalPairKey(a, b)] ?? extensions.pairs[canonicalPairKey(dataA, dataB)];
      const subReviewA = reviewByKey.get(a) ?? TRIPSIT_REVIEW_META;
      const subReviewB = reviewByKey.get(b) ?? TRIPSIT_REVIEW_META;

      const useExtension = Boolean(extEntry) && (!upstreamEntry?.status || Boolean(extEntry?.overrideUpstream));
      let entry;
      let entryReview;

      if (useExtension && extEntry) {
        const resolvedSources = resolveExtensionSources(extEntry, extensions.sources).map(({ author, title, url }) => ({
          author,
          title,
          url,
        }));
        entry = {
          status: extEntry.status,
          note: extEntry.note,
          sources: resolvedSources,
        };
        entryReview = extEntry.review;
      } else if (upstreamEntry?.status) {
        entry = upstreamEntry;
        entryReview = TRIPSIT_REVIEW_META;
      } else {
        entry = undefined;
        entryReview =
          subReviewA.origin === "extension" || subReviewB.origin === "extension"
            ? UNREVIEWED_EXTENSION_META
            : TRIPSIT_REVIEW_META;
      }

      const review = combineReviewMeta(entryReview, subReviewA, subReviewB);
      const lastUpdated =
        review.origin === "extension"
          ? review.lastUpdated ?? subReviewA.lastUpdated ?? subReviewB.lastUpdated ?? null
          : null;

      // Overlay notes are keyed by sorted column/dataset keys, then column order.
      const [first, second] = i < j ? [a, b] : [b, a];
      const note =
        overlayText(localeBundle.comboNotes[[a, b].sort().join("|")]) ??
        overlayText(localeBundle.comboNotes[[dataA, dataB].sort().join("|")]) ??
        overlayText(localeBundle.comboNotes[`${first}|${second}`]) ??
        entry?.note ??
        null;
      const statusInput =
        entry?.status && entry.status.toLowerCase() !== "unknown" ? entry.status : undefined;
      const definition = resolveStatus(statusInput, localeBundle, comboDefs, combogen);
      const cell = {
        a,
        b,
        statusKey: definition.statusKey,
        label: definition.label,
        icon: definition.icon,
        emoji: definition.emoji,
        definition: definition.definition,
        note,
        sources: entry?.sources ?? [],
        origin: review.origin,
        verificationStatus: review.verificationStatus,
        peerReviewed: review.peerReviewed,
        lastUpdated,
      };

      matrix[a] ??= {};
      matrix[a][b] = {
        statusKey: cell.statusKey,
        label: cell.label,
        icon: cell.icon,
        origin: review.origin,
        verificationStatus: review.verificationStatus,
        peerReviewed: review.peerReviewed,
        lastUpdated,
      };
      if (i < j) {
        const pairSlang = comboSlangLookup.forPair(a, b);
        pairs.push({
          id: `${keyToSlug(a)}~${keyToSlug(b)}`,
          ...cell,
          primarySlang: pairSlang.primarySlang,
          slang: pairSlang.slang,
          searchTerms: pairSlang.searchTerms,
        });
      }
    }
  }

  const legend = legendOrder.map((raw) => resolveStatus(raw, localeBundle, comboDefs, combogen));
  return { matrix, pairs, legend };
}

/**
 * Extracts substance-level search aliases from Wikipedia combos-extended.json
 * (entriesById + single-substance source-term searchDocuments, matching web search-palette.ts).
 */
function buildSlangIndex(extended) {
  const index = {};
  const addTerms = (rawKey, terms) => {
    if (!rawKey || !terms.length) return;
    const targets = [rawKey, ...(reverseMatrixKeyAlias[rawKey] ? [reverseMatrixKeyAlias[rawKey]] : [])];
    for (const key of targets) {
      index[key] ??= [];
      index[key].push(...terms);
    }
  };

  for (const doc of extended?.searchDocuments ?? []) {
    if (!doc || typeof doc !== "object") continue;
    const sourceKeys = doc.sourceTermTripSitKeys ?? [];
    if (doc.kind === "source-term" && sourceKeys.length === 1) {
      addTerms(sourceKeys[0], uniqueStrings([doc.label, doc.normalized]));
    }
  }

  for (const entry of Object.values(extended?.entriesById ?? {})) {
    if (!entry || typeof entry !== "object") continue;
    const terms = uniqueStrings([...(entry.slang ?? []), ...(entry.intoxicationNames ?? [])]);
    for (const key of entry.tripSitKeys ?? []) {
      addTerms(key, terms);
    }
  }

  for (const key of Object.keys(index)) index[key] = uniqueStrings(index[key]);
  return index;
}

/**
 * Mirrors packages/web/src/data/combo-slang.ts (exact-pair primarySlang) and
 * packages/web/src/scripts/search-palette.ts (all pair slang + search keywords).
 */
function buildComboSlangLookup(extended) {
  const comboOrder = extended?.tripSit?.comboKeys ?? [];
  const entriesById = extended?.entriesById ?? {};
  const byPair = extended?.byPair ?? {};
  const searchDocs = extended?.searchDocuments ?? [];

  const extendedPairKey = (keyA, keyB) => {
    const indexA = comboOrder.indexOf(keyA);
    const indexB = comboOrder.indexOf(keyB);
    const safeA = indexA === -1 ? Number.MAX_SAFE_INTEGER : indexA;
    const safeB = indexB === -1 ? Number.MAX_SAFE_INTEGER : indexB;
    return safeA <= safeB ? `${keyA}|${keyB}` : `${keyB}|${keyA}`;
  };

  const entryDisplayNames = (entry) => {
    const slang = uniqueStrings(entry.slang ?? []);
    if (slang.length > 0) return slang;
    return uniqueStrings(entry.intoxicationNames ?? []);
  };

  const entryKeywords = (entry) => {
    const slotTerms = (entry.sourceSlots ?? []).flatMap((slot) => [
      slot.plain,
      ...(slot.terms ?? []).flatMap((term) => [term.source, term.normalized, term.matchedTerm]),
    ]);
    return uniqueStrings([
      entry.combinationKey,
      entry.comment,
      ...(entry.slang ?? []),
      ...(entry.intoxicationNames ?? []),
      ...slotTerms,
    ]);
  };

  const isExactPairEntry = (entry, kA, kB) => {
    const keys = entry.tripSitKeys ?? [];
    if (keys.length === 2 && keys.includes(kA) && keys.includes(kB)) return true;
    return (entry.pairKeys?.length ?? 0) === 1;
  };

  const docSlangByPair = new Map();
  const docKeywordsByPair = new Map();
  for (const doc of searchDocs) {
    if (!doc || typeof doc !== "object") continue;
    const slangValues = uniqueStrings([doc.label]);
    const keywordValues = uniqueStrings([doc.label, doc.normalized, doc.combinationKey]);
    for (const pairKey of doc.pairKeys ?? []) {
      if ((doc.kind === "slang" || doc.kind === "intoxication-name") && slangValues.length) {
        const list = docSlangByPair.get(pairKey) ?? [];
        list.push(...slangValues);
        docSlangByPair.set(pairKey, list);
      }
      if (keywordValues.length) {
        const list = docKeywordsByPair.get(pairKey) ?? [];
        list.push(...keywordValues);
        docKeywordsByPair.set(pairKey, list);
      }
    }
  }

  return {
    forPair(a, b) {
      const dataA = resolveMatrixKey(a);
      const dataB = resolveMatrixKey(b);
      const candidates = [
        [extendedPairKey(a, b), a, b],
        ...(dataA !== a || dataB !== b ? [[extendedPairKey(dataA, dataB), dataA, dataB]] : []),
      ];

      const exactNames = [];
      const allSlang = [];
      const allKeywords = [];
      const seenEntryIds = new Set();

      for (const [pairKey, kA, kB] of candidates) {
        for (const id of byPair[pairKey] ?? []) {
          if (seenEntryIds.has(id)) continue;
          seenEntryIds.add(id);
          const entry = entriesById[id];
          if (!entry) continue;
          if (isExactPairEntry(entry, kA, kB)) {
            exactNames.push(...entryDisplayNames(entry));
          }
          allSlang.push(...(entry.slang ?? []), ...(entry.intoxicationNames ?? []));
          allKeywords.push(...entryKeywords(entry));
        }
        allSlang.push(...(docSlangByPair.get(pairKey) ?? []));
        allKeywords.push(...(docKeywordsByPair.get(pairKey) ?? []));
      }

      const exactUnique = uniqueStrings(exactNames);
      const slang = uniqueStrings([...exactUnique, ...allSlang]);
      const searchTerms = uniqueStrings([...slang, ...allKeywords]);
      return {
        primarySlang: exactUnique[0] ?? null,
        slang,
        searchTerms,
      };
    },
  };
}

function buildSosUiStrings(locale) {
  const enTools = readSharedJsonIfExists("i18n/tools/en.json", {});
  const locTools = locale === "en" ? enTools : readSharedJsonIfExists(`i18n/tools/${locale}.json`, {});
  const pickList = (locArr, enArr) => {
    const base = Array.isArray(enArr) ? enArr : [];
    const over = Array.isArray(locArr) && locArr.length === base.length ? locArr : base;
    return Object.fromEntries(over.map((item, index) => [String(index + 1), String(item || base[index] || "")]));
  };
  return {
    title: locTools.hub?.names?.sos ?? enTools.hub?.names?.sos ?? "Emergency",
    recoveryTitle: locTools.sos?.recoveryTitle ?? enTools.sos?.recoveryTitle ?? "Recovery position",
    recoveryLead: locTools.sos?.recoveryLead ?? enTools.sos?.recoveryLead ?? "",
    recovery: pickList(locTools.sos?.recovery, enTools.sos?.recovery),
    whileWaiting: locTools.sos?.whileWaiting ?? enTools.sos?.whileWaiting ?? "While you wait",
    steps: pickList(locTools.sos?.steps, enTools.sos?.steps),
    tellTitle: locTools.sos?.tellTitle ?? enTools.sos?.tellTitle ?? "What to tell paramedics",
    tell: pickList(locTools.sos?.tell, enTools.sos?.tell),
    tellNote: locTools.sos?.tellNote ?? enTools.sos?.tellNote ?? "",
  };
}

function buildLocaleBundle(locale) {
  const ui = {
    ...readSharedJson(`i18n/ui/${locale}.json`),
    sos: buildSosUiStrings(locale),
  };
  // Languages TripSit lacks or whose labels we corrected (web: i18n/load-locale.ts).
  const tripsit = readSharedJsonIfExists(`i18n/tripsit/${locale}.json`, null) ?? readJson(`drugs/translations/${locale}.json`);
  return {
    locale,
    ui,
    t: makeT(ui),
    tripsit,
    drugLabels: {
      ...tripsit.drugs,
      ...readSharedJson(`i18n/content/${locale}/drug-labels.json`),
      ...readSharedJsonIfExists(`i18n/extensions/${locale}/drug-labels.json`, {}),
      ...readSharedJsonIfExists(`i18n/extensions/${locale}/special-drug-labels.json`, {}),
    },
    comboNotes: {
      ...readSharedJson(`i18n/content/${locale}/combo-notes.json`),
      ...readSharedJsonIfExists(`i18n/extensions/${locale}/combo-notes.json`, {}),
    },
    statusDefinitions: readSharedJson(`i18n/content/${locale}/status-definitions.json`),
    classDescriptions: {
      ...readSharedJson(`i18n/content/${locale}/class-descriptions.json`),
      ...readSharedJsonIfExists(`i18n/extensions/${locale}/class-descriptions.json`, {}),
      ...readSharedJsonIfExists(`i18n/extensions/${locale}/special-class-descriptions.json`, {}),
    },
    drugOverlays: loadDrugOverlays(locale),
    harmReduction: {
      ...readSharedJsonIfExists(`i18n/content/${locale}/harm-reduction.json`, {}),
      ...readSharedJsonIfExists(`i18n/extensions/${locale}/harm-reduction.json`, {}),
      ...readSharedJsonIfExists(`i18n/extensions/${locale}/special-harm-reduction.json`, {}),
    },
    subjectiveEffects: readSharedJsonIfExists(`i18n/content/${locale}/subjective-effects.json`, {}),
    neuroplasticity: readSharedJsonIfExists(`i18n/content/${locale}/neuroplasticity.json`, {}),
    aftercare: readSharedJsonIfExists(`i18n/content/${locale}/aftercare.json`, {}),
  };
}

/* ---------------------------------------------------------------- Cards */

const round = (n) => Math.round(n * 100) / 100;

function routeKey(route) {
  return route.toLowerCase().replace(/[^a-z]/g, "");
}

/** Locale text wins field by field; anything untranslated falls back to English (web mergeContent). */
function mergeContent(base = {}, overlay = {}) {
  return {
    ...base,
    ...overlay,
    breakdown: overlay.breakdown ?? base.breakdown,
    spacing: overlay.spacing ? { ...base.spacing, ...overlay.spacing } : base.spacing,
    overdose: overlay.overdose ? { ...base.overdose, ...overlay.overdose } : base.overdose,
    risks: base.risks?.map((risk, index) => ({ ...risk, ...overlay.risks?.[index], icon: risk.icon })),
    effects: base.effects?.map((effect, index) => ({ ...effect, ...overlay.effects?.[index], icon: effect.icon })),
    contraindications: overlay.contraindications
      ? {
          ...base.contraindications,
          ...overlay.contraindications,
          avoid:
            base.contraindications?.avoid?.map((item, idx) => ({
              ...item,
              ...overlay.contraindications?.avoid?.[idx],
              statusKey: item.statusKey,
              targetSlug: item.targetSlug,
            })) ?? overlay.contraindications.avoid,
        }
      : base.contraindications,
  };
}

function pickTiming(duration, route) {
  if (!duration) return null;
  const entries = Object.entries(duration).filter(
    ([key, value]) => key !== "_unit" && typeof value === "string" && Boolean(value)
  );
  if (!entries.length) return null;
  const wanted = route ? routeKey(route) : "";
  const match = entries.find(([key]) => routeKey(key) === wanted) ?? entries.find(([key]) => key === "value") ?? entries[0];
  return { value: match[1].replace(/-/g, "–"), unit: duration._unit };
}

/**
 * Serialises a web DoseRouteChart and adds the label/tick candidates that
 * DoseScale.astro derives. Apps run the same overlap-free placement
 * (web spreadLabels) against measured text widths.
 */
function chartForApps(chart, t) {
  const base = { route: chart.route, routeLabel: getRouteLabel(chart.route, t), routeIcon: getRouteIcon(chart.route) };
  if (!chart.chartable) {
    return { ...base, chartable: false, rows: chart.rows.map(({ level, amount }) => ({ level, amount })) };
  }

  const levelLabel = (level) => {
    const value = t(`doseChart.${level}`);
    return value === `doseChart.${level}` ? level : value;
  };
  const labels = chart.segments.map((segment) => ({
    text: levelLabel(segment.level),
    pos: round(segment.isPoint ? segment.left : segment.center),
    color: segment.color,
    priority: segment.level === "common" ? 3 : segment.level === "threshold" ? 0 : 1,
  }));

  const tickMap = new Map();
  chart.segments.forEach((segment, index) => {
    const priority = segment.level === "common" ? 3 : index === 0 ? 2 : 1;
    const add = (value) => {
      const existing = tickMap.get(value);
      if (!existing || existing.priority < priority) {
        tickMap.set(value, { value, text: formatDoseTick(value), pos: round((value / chart.scaleMax) * 100), priority, suffix: "" });
      }
    };
    add(segment.start);
    if (segment.openEnd) {
      const tick = tickMap.get(segment.start);
      tick.text = `${formatDoseTick(segment.start)}+`;
      tick.suffix = "+";
    } else if (!segment.isPoint) {
      add(segment.end);
    }
  });

  return {
    ...base,
    chartable: true,
    unit: chart.unit,
    perKg: chart.unit.endsWith("/kg"),
    scaleMax: chart.scaleMax,
    segments: chart.segments.map((segment) => ({
      level: segment.level,
      amount: segment.amount,
      color: segment.color,
      left: round(segment.left),
      width: round(segment.width),
      start: segment.start,
      end: segment.end,
      openEnd: segment.openEnd,
      isPoint: segment.isPoint,
    })),
    labels,
    ticks: [...tickMap.values()].sort((a, b) => a.value - b.value),
  };
}

const curatedAliases = JSON.parse(fs.readFileSync(path.join(sharedRoot, "data/aliases.json"), "utf8")).substances;

/** TripSit or extension names of a factsheet (web data/drugs.ts). */
function upstreamAliases(drug) {
  const more = drug?.properties?.aliases;
  return [...(drug?.aliases ?? []), ...(Array.isArray(more) ? more : [])];
}

function effectIconResolver() {
  const icons = readJson("packages/web/src/data/effect-icons.json");
  const aliases = readJson("packages/web/src/data/phosphor-icon-aliases.json");
  const fallback = icons._default ?? "circle-dot";
  return (effect) => {
    const icon = icons[effect] ?? fallback;
    return `${aliases[icon] ?? icon}-fill`;
  };
}

function effectSlug(label) {
  return label
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Mirrors the web's data/neuroplasticity.ts (getPlasticity). */
function buildPlasticity(key, data, localeBundle, enBundle) {
  const entry = data.substances[key];
  if (!entry) return null;
  const source = (id) => {
    if (!data.sources[id]) throw new Error(`Unknown neuroplasticity source "${id}"`);
    return { id, ...data.sources[id] };
  };
  const texts = localeBundle.neuroplasticity[key];
  const fallback = enBundle.neuroplasticity[key];
  return {
    window: entry.window && { ...entry.window, source: source(entry.window.source) },
    findings: entry.findings.map((finding, index) => ({
      species: finding.species,
      text: texts?.[index] ?? fallback?.[index] ?? "",
      source: source(finding.source),
    })),
    review: source(data.reviewSource),
  };
}

function shortAftercareLabel(source) {
  if (source.label) return source.label;
  const authors = source.author.split(", ");
  const surname = (name) => name.replace(/\s+[A-Z]+$/, "");
  const year = source.publication?.match(/(\d{4})$/)?.[1];
  const names =
    authors.length === 1 && !source.author.endsWith("et al.")
      ? surname(authors[0])
      : authors.length === 2 && !source.author.endsWith("et al.")
        ? authors.map(surname).join(" & ")
        : `${surname(authors[0])} et al.`;
  return year ? `${names}, ${year}` : names;
}

/** Mirrors the web's data/aftercare.ts (getAftercare). */
function buildAftercare(key, aftercareFile, localeBundle, enBundle, iconSet) {
  const itemIds = aftercareFile?.substances?.[key] ?? [];
  if (!itemIds.length) return [];
  const itemsMeta = aftercareFile?.items ?? {};
  const sourcesMeta = aftercareFile?.sources ?? {};
  const localTexts = localeBundle.aftercare ?? {};
  const enTexts = enBundle.aftercare ?? {};

  return itemIds.map((itemId) => {
    const meta = itemsMeta[itemId];
    if (!meta) throw new Error(`Unknown aftercare item "${itemId}" for "${key}"`);
    const localCopy = localTexts[itemId] ?? {};
    const enCopy = enTexts[itemId] ?? {};
    const title = localCopy.title || enCopy.title;
    const text = localCopy.text || enCopy.text;
    if (!title || !text) throw new Error(`Missing English aftercare text for "${itemId}"`);
    const note = localCopy.note || enCopy.note || null;
    if (meta.icon) iconSet.add(meta.icon);
    const sources = (meta.sourceIds ?? []).map((srcId) => {
      const src = sourcesMeta[srcId];
      if (!src) throw new Error(`Unknown aftercare source "${srcId}" in "${itemId}"`);
      return {
        id: srcId,
        label: shortAftercareLabel(src),
        author: src.author,
        title: src.title,
        publication: src.publication ?? null,
        url: src.url,
      };
    });
    return {
      id: itemId,
      icon: meta.icon ?? null,
      title,
      text,
      note,
      noteKind: meta.noteKind ?? "evidence",
      sources,
    };
  });
}

function buildCards({ localeBundle, enBundle, columns, specialEntries = [], matrix, drugs, hr, substancesData, subjectiveEffectsMeta, neuroplasticity, aftercareFile, reagentsFile, effectIcon, iconSet, extensions, knowdrugs, dosewiki }) {
  const { t } = localeBundle;
  const en = enBundle.harmReduction;
  const local = localeBundle.locale === "en" ? {} : localeBundle.harmReduction;
  const allEntries = [
    ...columns.map((c) => ({ ...c, cardKind: "substance", excludeFromMatrix: false })),
    ...specialEntries,
  ];
  const labelOf = Object.fromEntries(allEntries.map((entry) => [entry.key, entry.label]));
  const cards = {};

  for (const column of allEntries) {
    const { key } = column;
    const excludeFromMatrix = Boolean(column.excludeFromMatrix);
    const cardKind = column.cardKind ?? "substance";
    const data = hr.substances[key];
    if (!data) throw new Error(`Missing harm reduction data for "${key}"`);
    const content = mergeContent(en[key], local[key]);
    for (const risk of content.risks ?? []) iconSet.add(risk.icon);
    for (const effect of content.effects ?? []) iconSet.add(effect.icon);

    const ownDrug = getDrug(drugs, key, localeBundle.drugOverlays);
    const doseDrug =
      data.doseFrom === undefined ? ownDrug : data.doseFrom ? getDrug(drugs, data.doseFrom, localeBundle.drugOverlays) : undefined;
    const charts = doseDrug?.formatted_dose ? buildDoseCharts(doseDrug.formatted_dose) : [];
    const wanted = data.primaryRoute ? routeKey(data.primaryRoute) : "";
    const primary =
      charts.find((chart) => routeKey(chart.route) === wanted) ?? charts.find((chart) => chart.chartable) ?? charts[0];
    const timingDrug = ownDrug?.formatted_duration ? ownDrug : doseDrug;
    const timingRoute = primary?.route ?? data.primaryRoute;
    const primaryApp = primary ? chartForApps(primary, t) : null;

    const avoid = excludeFromMatrix
      ? []
      : columns
          .filter((other) => other.key !== key)
          .flatMap((other) => {
            const cell = matrix[key]?.[other.key] ?? matrix[other.key]?.[key];
            if (!cell || !AVOID_STATUSES.includes(cell.statusKey)) return [];
            return [{
              key: other.key,
              label: other.label,
              statusKey: cell.statusKey,
              statusLabel: cell.label,
              icon: cell.icon,
              origin: cell.origin,
              verificationStatus: cell.verificationStatus,
              peerReviewed: cell.peerReviewed,
              lastUpdated: cell.lastUpdated ?? null,
            }];
          })
          .sort(
            (a, b) =>
              AVOID_STATUSES.indexOf(a.statusKey) - AVOID_STATUSES.indexOf(b.statusKey) ||
              comboRank(a.key) - comboRank(b.key)
          );

    const caution = excludeFromMatrix
      ? []
      : columns
          .filter((other) => other.key !== key)
          .flatMap((other) => {
            const cell = matrix[key]?.[other.key] ?? matrix[other.key]?.[key];
            if (!cell || cell.statusKey !== "caution") return [];
            return [{
              key: other.key,
              label: other.label,
              statusKey: cell.statusKey,
              statusLabel: cell.label,
              icon: cell.icon,
              origin: cell.origin,
              verificationStatus: cell.verificationStatus,
              peerReviewed: cell.peerReviewed,
              lastUpdated: cell.lastUpdated ?? null,
            }];
          })
          .sort((a, b) => comboRank(a.key) - comboRank(b.key));

    const aftercare = buildAftercare(key, aftercareFile, localeBundle, enBundle, iconSet);

    const sourceIds = new Set(column.review.origin === "tripsit" ? ["tripsit"] : []);
    if (data.margin?.source) sourceIds.add(data.margin.source);
    else if (data.margin || data.marginDanger) sourceIds.add("gable2004");
    if (data.dependence.nutt !== undefined) sourceIds.add("nutt2007");
    if (data.personal && "source" in data.personal) sourceIds.add(data.personal.source);
    if (key === "alcohol") sourceIds.add("ukcmo2016");
    if (key === "caffeine") sourceIds.add("efsa2015");
    for (const id of data.sourceIds ?? []) sourceIds.add(id);
    for (const item of aftercare) {
      for (const src of item.sources) sourceIds.add(src.id);
    }

    const seenTitles = new Set();
    const resolvedSources = [];
    for (const id of sourceIds) {
      const source = hr.sources[id];
      if (!source || seenTitles.has(source.title)) continue;
      seenTitles.add(source.title);
      resolvedSources.push({ id, ...source });
    }
    const ext = extensions.byKey.get(key);
    if (ext?.sources?.length) {
      for (const [idx, citation] of resolveExtensionSources({ sources: ext.sources }, extensions.sources).entries()) {
        if (seenTitles.has(citation.title)) continue;
        seenTitles.add(citation.title);
        resolvedSources.push({
          id: `${ext.key}-src-${idx + 1}`,
          author: citation.author,
          title: citation.title,
          publication: citation.publication ?? (citation.year ? String(citation.year) : undefined),
          url: citation.url || undefined,
        });
      }
    }

    let personal = data.personal ?? null;
    if (personal?.kind === "perKgChart") {
      const common = primaryApp?.chartable ? primaryApp.segments.find((segment) => segment.level === "common") : undefined;
      personal = { ...personal, minMgPerKg: common?.start ?? null, maxMgPerKg: common?.end ?? null };
    }

    // Details under the card (web SubstanceCard .psy-details).
    const displayName = (ownDrug?.pretty_name ?? labelOf[key] ?? key).replace(/^N2O$/, "N₂O");
    const props = ownDrug?.properties ?? {};
    const effects = (ownDrug?.formatted_effects ?? []).map((effect) => {
      const icon = effectIcon(effect);
      iconSet.add(icon);
      return { text: toTitleCase(effect), icon };
    });
    const doseCharts = ownDrug?.formatted_dose ? buildDoseCharts(ownDrug.formatted_dose).map((chart) => chartForApps(chart, t)) : [];
    for (const chart of [primaryApp, ...charts.map((chart) => chartForApps(chart, t)), ...doseCharts]) {
      if (chart) iconSet.add(chart.routeIcon);
    }

    const rawReagent = reagentsFile?.substances?.[key];
    const reagents = rawReagent
      ? {
          reactions: (rawReagent.reactions ?? []).map((r) => ({
            reagent: r.reagent,
            label: reagentsFile?.reagents?.[r.reagent]?.label ?? r.reagent,
            role: reagentsFile?.reagents?.[r.reagent]?.role ?? "confirm",
            colors: r.colors ?? [],
            colorKey: r.colorKey,
            none: Boolean(r.none),
          })),
          strips: rawReagent.strips ?? [],
          caveatKey: rawReagent.caveatKey ?? null,
        }
      : null;

    cards[key] = {
      key,
      slug: column.slug,
      group: column.group,
      cardKind,
      excludeFromMatrix,
      origin: column.review.origin,
      verificationStatus: column.review.verificationStatus,
      peerReviewed: column.review.peerReviewed,
      lastUpdated: column.review.lastUpdated ?? null,
      displayName,
      groupLabel:
        cardKind !== "substance"
          ? localeBundle.ui.cardKinds?.[cardKind] ?? cardKind
          : localeBundle.ui.groups?.[column.group] ?? column.group,
      aliases: displayAliases(curatedAliases[key], upstreamAliases(ownDrug), displayName),
      content,
      primary: primaryApp,
      otherRoutes: charts.filter((chart) => chart !== primary).map((chart) => chartForApps(chart, t)),
      referenceName: data.doseFrom && doseDrug ? doseDrug.pretty_name : null,
      doseNote: doseDrug?.dose_note?.replace(/^\s*note:\s*/i, "").trim() || null,
      timing: {
        onset: pickTiming(timingDrug?.formatted_onset, timingRoute),
        duration: pickTiming(timingDrug?.formatted_duration, timingRoute),
        after: pickTiming(timingDrug?.formatted_aftereffects, timingRoute),
      },
      plasticity: buildPlasticity(key, neuroplasticity, localeBundle, enBundle),
      aftercare,
      reagents,
      margin: data.margin ?? null,
      marginDanger: Boolean(data.marginDanger),
      dependence: data.dependence,
      spacing: data.spacing ?? {},
      personal,
      avoid,
      caution,
      sources: resolvedSources,
      details: {
        summary:
          props.summary ??
          overlayText(localeBundle.classDescriptions[key]) ??
          overlayText(enBundle.classDescriptions[key]) ??
          ext?.classDescription ??
          null,
        isClassFallback: !ownDrug && (Boolean(ext?.isClass) || key in enBundle.classDescriptions),
        warning: props.warning ?? null,
        avoidText: props.avoid ?? null,
        testKits: props["test-kits"] ?? null,
        effects,
        pwEffects: Object.entries(ownDrug?.pweffects ?? {}).map(([rawLabel, url]) => {
          const id = effectSlug(rawLabel);
          const meta = subjectiveEffectsMeta[id];
          const category = meta?.category ?? "cognitive";
          const localCopy = localeBundle.subjectiveEffects[id] ?? enBundle.subjectiveEffects[id];
          return {
            id,
            label: localCopy?.name ?? rawLabel,
            url: meta?.url ?? url,
            category,
            illustrationKey: getEffectIllustrationKey(id, category),
            description: localCopy?.description ?? null,
          };
        }),
        links: {
          experiences: ownDrug?.links?.experiences ?? null,
          pihkal: ownDrug?.links?.pihkal ?? null,
          tihkal: ownDrug?.links?.tihkal ?? null,
        },
        doseCharts,
        doseNote: ownDrug?.dose_note ?? null,
        hasStructure: Boolean(substancesData[key]),
        knowdrugsUrl: knowdrugsSubstanceUrl(knowdrugs, key, localeBundle.locale),
        dosewikiUrl: dosewikiSubstanceUrl(dosewiki, key),
        dosewikiArticleUrl: dosewikiArticleUrl(dosewiki, key),
        dosewikiReagentsUrl: dosewikiSectionUrl(dosewiki, key, "reagents"),
        dosewikiEffectsUrl: dosewikiSectionUrl(dosewiki, key, "effects"),
      },
    };
  }
  return cards;
}

/**
 * Mirrors packages/web/src/data/subjective-effects.ts (getSubjectiveEffectsCatalog),
 * exported per locale as `{locale}/effects.json` for Subjective Experience cards.
 */
function buildEffectsCatalog(localeBundle, enBundle, columns, subjectiveEffectsMeta, dosewiki) {
  const colByKey = new Map(columns.map((c) => [c.key, c]));
  const unmatchedSet = new Set(dosewiki.unmatchedEffects ?? []);
  const effects = {};

  for (const [id, meta] of Object.entries(subjectiveEffectsMeta)) {
    const localCopy = localeBundle.subjectiveEffects[id];
    const fallbackCopy = enBundle.subjectiveEffects[id];
    const substances = [];
    for (const key of meta.substances ?? []) {
      const col = colByKey.get(key);
      if (!col) continue;
      substances.push({
        key: col.key,
        slug: col.slug,
        label: col.label,
        group: col.group,
      });
    }
    effects[id] = {
      id,
      pwKey: meta.pwKey,
      name: localCopy?.name || fallbackCopy?.name || meta.pwKey,
      description: localCopy?.description || fallbackCopy?.description || "",
      category: meta.category,
      url: meta.url,
      dosewikiUrl: dosewikiEffectUrl(dosewiki, id, unmatchedSet),
      illustrationKey: getEffectIllustrationKey(id, meta.category),
      substances,
    };
  }

  return {
    locale: localeBundle.locale,
    categoryOrder: EFFECT_CATEGORY_ORDER,
    effects,
  };
}

/* ------------------------------------------- Effect Vector Illustrations */

function parseSvgAttrs(attrText) {
  const attrs = {};
  for (const match of attrText.matchAll(/([a-zA-Z0-9_-]+)="([^"]*)"/g)) {
    attrs[match[1]] = match[2];
  }
  return attrs;
}

function parseRole(className, motifKey) {
  const map = { "fx-line": "line", "fx-accent": "accent", "fx-ghost": "ghost", "fx-dot": "dot" };
  const role = map[className];
  if (!role) throw new Error(`Unknown illustration class "${className}" in "${motifKey}"`);
  return role;
}

function parseRotateTransform(value, motifKey) {
  if (!value) return undefined;
  const match = value.match(/^rotate\(\s*([+-]?[\d.]+)(?:[\s,]+([+-]?[\d.]+)[\s,]+([+-]?[\d.]+))?\s*\)$/);
  if (!match) throw new Error(`Unsupported primitive transform "${value}" in "${motifKey}"`);
  return {
    angle: Number(match[1]),
    cx: match[2] !== undefined ? Number(match[2]) : 0,
    cy: match[3] !== undefined ? Number(match[3]) : 0,
  };
}

function parsePoints(raw, tx = 0, ty = 0) {
  return raw
    .trim()
    .split(/\s+/)
    .map((pair) => {
      const [x, y] = pair.split(",").map(Number);
      return [round(x + tx), round(y + ty)];
    });
}

function parseIllustrationSvgFragment(fragment, motifKey, tx = 0, ty = 0) {
  const primitives = [];
  const tokenRe = /<g\b([^>]*)>([\s\S]*?)<\/g>|<([a-z]+)\b([^>]*?)\/>/g;
  for (const match of fragment.matchAll(tokenRe)) {
    if (match[1] !== undefined) {
      const gAttrs = parseSvgAttrs(match[1]);
      let gx = tx;
      let gy = ty;
      if (gAttrs.transform) {
        const tm = gAttrs.transform.match(/^translate\(\s*([+-]?[\d.]+)[\s,]+([+-]?[\d.]+)\s*\)$/);
        if (!tm) throw new Error(`Unsupported <g> transform "${gAttrs.transform}" in "${motifKey}"`);
        gx += Number(tm[1]);
        gy += Number(tm[2]);
      }
      primitives.push(...parseIllustrationSvgFragment(match[2], motifKey, gx, gy));
      continue;
    }

    const tag = match[3];
    const attrs = parseSvgAttrs(match[4]);
    const role = parseRole(attrs.class, motifKey);
    const dash = attrs["stroke-dasharray"]
      ? attrs["stroke-dasharray"].trim().split(/[\s,]+/).map(Number)
      : undefined;
    const rotate = parseRotateTransform(attrs.transform, motifKey);

    let primitive;
    if (tag === "circle") {
      primitive = {
        type: "circle",
        role,
        cx: round(Number(attrs.cx) + tx),
        cy: round(Number(attrs.cy) + ty),
        r: Number(attrs.r),
      };
    } else if (tag === "ellipse") {
      primitive = {
        type: "ellipse",
        role,
        cx: round(Number(attrs.cx) + tx),
        cy: round(Number(attrs.cy) + ty),
        rx: Number(attrs.rx),
        ry: Number(attrs.ry),
      };
    } else if (tag === "rect") {
      primitive = {
        type: "rect",
        role,
        x: round(Number(attrs.x) + tx),
        y: round(Number(attrs.y) + ty),
        width: Number(attrs.width),
        height: Number(attrs.height),
        ...(attrs.rx !== undefined ? { rx: Number(attrs.rx) } : {}),
        ...(attrs.ry !== undefined ? { ry: Number(attrs.ry) } : {}),
      };
    } else if (tag === "polygon" || tag === "polyline") {
      primitive = {
        type: tag,
        role,
        points: parsePoints(attrs.points, tx, ty),
      };
    } else if (tag === "line") {
      primitive = {
        type: "line",
        role,
        x1: round(Number(attrs.x1) + tx),
        y1: round(Number(attrs.y1) + ty),
        x2: round(Number(attrs.x2) + tx),
        y2: round(Number(attrs.y2) + ty),
      };
    } else if (tag === "path") {
      if (tx !== 0 || ty !== 0) {
        throw new Error(`Translated <path> not supported in "${motifKey}"`);
      }
      primitive = {
        type: "path",
        role,
        d: attrs.d,
      };
    } else {
      throw new Error(`Unsupported illustration tag <${tag}> in "${motifKey}"`);
    }

    if (rotate) {
      primitive.rotate = {
        angle: rotate.angle,
        cx: round(rotate.cx + tx),
        cy: round(rotate.cy + ty),
      };
    }
    if (dash) primitive.dash = dash;
    primitives.push(primitive);
  }
  return primitives;
}

/**
 * Parses the 48 minimalist 280 × 112 vector illustrations from
 * packages/web/src/lib/effect-illustrations.ts into structured primitives
 * for native SwiftUI and Jetpack Compose rendering.
 */
function buildEffectIllustrations() {
  const srcPath = path.join(monorepoRoot, "packages/web/src/lib/effect-illustrations.ts");
  const src = fs.readFileSync(srcPath, "utf8");

  const illusBlock = src.match(/const ILLUSTRATIONS:[\s\S]*?=\s*\{([\s\S]*?)\n\};/);
  if (!illusBlock) throw new Error("Could not locate ILLUSTRATIONS map in effect-illustrations.ts");

  const illustrations = {};
  const entryRe = /(?:"([a-z0-9-]+)"|([a-z][a-z0-9-]*))\s*:\s*`([\s\S]*?)`,/g;
  for (const match of illusBlock[1].matchAll(entryRe)) {
    const key = match[1] ?? match[2];
    const primitives = parseIllustrationSvgFragment(match[3], key);
    if (!primitives.length) throw new Error(`No vector primitives parsed for illustration "${key}"`);
    illustrations[key] = primitives;
  }

  const fallbackBlock = src.match(/const CATEGORY_FALLBACK:[\s\S]*?=\s*\{([\s\S]*?)\n\};/);
  if (!fallbackBlock) throw new Error("Could not locate CATEGORY_FALLBACK map in effect-illustrations.ts");

  const categoryFallback = {};
  for (const match of fallbackBlock[1].matchAll(/([a-z]+)\s*:\s*"([a-z0-9-]+)"/g)) {
    categoryFallback[match[1]] = match[2];
  }

  return {
    viewBox: [280, 112],
    categoryFallback,
    illustrations,
  };
}

/* ---------------------------------------------------------------- Icons */

function phosphorBody(name, iconify) {
  const icon = iconify.icons[name];
  if (icon) return icon.body;
  const alias = iconify.aliases?.[name];
  if (alias) return phosphorBody(alias.parent, iconify);
  throw new Error(`Unknown Phosphor icon "${name}"`);
}

function pathsFromBody(body) {
  const paths = [];
  for (const match of body.matchAll(/<path([^>]*)\/?>/g)) {
    const attrs = match[1];
    const d = attrs.match(/\sd="([^"]+)"/)?.[1];
    if (!d) continue;
    const opacity = attrs.match(/opacity="([^"]+)"/)?.[1];
    paths.push({ d, opacity: opacity ? Number(opacity) : 1 });
  }
  if (!paths.length) throw new Error(`No paths in icon body: ${body.slice(0, 80)}`);
  return paths;
}

function svgDocument(paths) {
  const body = paths
    .map(({ d, opacity }) => `<path fill="#000000"${opacity < 1 ? ` fill-opacity="${opacity}"` : ""} d="${d}"/>`)
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 256 256">${body}</svg>\n`;
}

function vectorDrawable(paths) {
  const body = paths
    .map(
      ({ d, opacity }) =>
        `    <path android:fillColor="#FF000000"${opacity < 1 ? ` android:fillAlpha="${opacity}"` : ""} android:pathData="${d}" />`
    )
    .join("\n");
  return `<?xml version="1.0" encoding="utf-8"?>
<!-- Phosphor Icons (MIT). Generated by packages/shared/scripts/build-datapack.mjs. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="256"
    android:viewportHeight="256">
${body}
</vector>
`;
}

function writeIcons(iconSet, substancesData) {
  const iconify = readJson("packages/web/node_modules/@iconify-json/ph/icons.json");
  const icons = [...iconSet].sort().map((name) => ({ asset: `ph-${name}`, paths: pathsFromBody(phosphorBody(name, iconify)) }));
  // Combo status icons are Phosphor duotone; the secondary layer sits at 20% (web Icon.astro).
  for (const [name, duo] of Object.entries(statusIcons)) {
    icons.push({ asset: `status-${name}`, paths: [{ d: duo.secondary, opacity: 0.2 }, { d: duo.primary, opacity: 1 }] });
  }

  fs.rmSync(iosPhosphorRoot, { recursive: true, force: true });
  writeJson(path.join(iosPhosphorRoot, "Contents.json"), {
    info: { author: "xcode", version: 1 },
    properties: { "provides-namespace": false },
  });
  for (const { asset, paths } of icons) {
    const dir = path.join(iosPhosphorRoot, `${asset}.imageset`);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `${asset}.svg`), svgDocument(paths));
    writeJson(path.join(dir, "Contents.json"), {
      images: [{ filename: `${asset}.svg`, idiom: "universal" }],
      info: { author: "xcode", version: 1 },
      properties: { "preserves-vector-representation": true, "template-rendering-intent": "template" },
    });
  }
  syncIosHolograms();
  syncIosRecovery();

  if (hasAndroid) {
    const hologramSlugs = syncAndroidHolograms();
    const recoveryCount = syncAndroidRecovery();
    writeAndroidAssetIndex(icons.map(({ asset }) => asset), substancesData, hologramSlugs, recoveryCount);
    const drawables = path.join(androidRoot, "res/drawable");
    fs.mkdirSync(drawables, { recursive: true });
    for (const file of fs.readdirSync(drawables)) {
      if (/^(ph|status)_.*\.xml$/.test(file)) fs.rmSync(path.join(drawables, file));
    }
    for (const { asset, paths } of icons) {
      fs.writeFileSync(path.join(drawables, `${asset.replace(/-/g, "_")}.xml`), vectorDrawable(paths));
    }
  }
  return icons.length;
}

/**
 * Copies the web's monochrome transparent hologram masks (`public/assets/holograms/<slug>.png`)
 * into iOS `Resources/Assets.xcassets/Holograms/hologram_<slug>.imageset`.
 */
function syncIosHolograms() {
  const srcDir = path.join(monorepoRoot, "packages/web/public/assets/holograms");
  fs.rmSync(iosHologramsRoot, { recursive: true, force: true });
  if (!fs.existsSync(srcDir)) return;
  fs.mkdirSync(iosHologramsRoot, { recursive: true });
  writeJson(path.join(iosHologramsRoot, "Contents.json"), {
    info: { author: "xcode", version: 1 },
    properties: { "provides-namespace": false },
  });
  for (const file of fs.readdirSync(srcDir).filter((f) => f.endsWith(".png")).sort()) {
    const slug = file.replace(/\.png$/, "");
    const assetName = `hologram_${slug.replace(/-/g, "_")}`;
    const dir = path.join(iosHologramsRoot, `${assetName}.imageset`);
    fs.mkdirSync(dir, { recursive: true });
    fs.copyFileSync(path.join(srcDir, file), path.join(dir, `${assetName}.png`));
    writeJson(path.join(dir, "Contents.json"), {
      images: [{ filename: `${assetName}.png`, idiom: "universal" }],
      info: { author: "xcode", version: 1 },
      properties: { "template-rendering-intent": "original" },
    });
  }
}

/**
 * Copies the web's monochrome transparent hologram masks (`public/assets/holograms/<slug>.png`)
 * into Android `res/drawable-nodpi/hologram_<slug>.png` for iridescent Compose rendering.
 */
function syncAndroidHolograms() {
  const srcDir = path.join(monorepoRoot, "packages/web/public/assets/holograms");
  const dstDir = path.join(androidRoot, "res/drawable-nodpi");
  fs.mkdirSync(dstDir, { recursive: true });
  for (const file of fs.readdirSync(dstDir)) {
    if (/^hologram_.*\.png$/.test(file)) fs.rmSync(path.join(dstDir, file));
  }
  if (!fs.existsSync(srcDir)) return [];
  const slugs = [];
  for (const file of fs.readdirSync(srcDir).filter((f) => f.endsWith(".png")).sort()) {
    const slug = file.replace(/\.png$/, "");
    const resName = `hologram_${slug.replace(/-/g, "_")}`;
    fs.copyFileSync(path.join(srcDir, file), path.join(dstDir, `${resName}.png`));
    slugs.push(slug);
  }
  return slugs;
}

function syncIosRecovery() {
  const srcDir = path.join(monorepoRoot, "packages/web/public/assets/tools");
  fs.rmSync(iosRecoveryRoot, { recursive: true, force: true });
  if (!fs.existsSync(srcDir)) return;
  fs.mkdirSync(iosRecoveryRoot, { recursive: true });
  writeJson(path.join(iosRecoveryRoot, "Contents.json"), {
    info: { author: "xcode", version: 1 },
    properties: { "provides-namespace": false },
  });
  for (const step of [1, 2, 3, 4]) {
    const src = path.join(srcDir, `recovery-${step}.png`);
    if (!fs.existsSync(src)) continue;
    const assetName = `recovery_${step}`;
    const dir = path.join(iosRecoveryRoot, `${assetName}.imageset`);
    fs.mkdirSync(dir, { recursive: true });
    fs.copyFileSync(src, path.join(dir, `${assetName}.png`));
    writeJson(path.join(dir, "Contents.json"), {
      images: [{ filename: `${assetName}.png`, idiom: "universal" }],
      info: { author: "xcode", version: 1 },
      properties: { "template-rendering-intent": "template" },
    });
  }
}

function syncAndroidRecovery() {
  const srcDir = path.join(monorepoRoot, "packages/web/public/assets/tools");
  const dstDir = path.join(androidRoot, "res/drawable-nodpi");
  fs.mkdirSync(dstDir, { recursive: true });
  for (const file of fs.readdirSync(dstDir)) {
    if (/^recovery_\d+\.png$/.test(file)) fs.rmSync(path.join(dstDir, file));
  }
  if (!fs.existsSync(srcDir)) return 0;
  let count = 0;
  for (const step of [1, 2, 3, 4]) {
    const src = path.join(srcDir, `recovery-${step}.png`);
    if (!fs.existsSync(src)) continue;
    fs.copyFileSync(src, path.join(dstDir, `recovery_${step}.png`));
    count += 1;
  }
  return count;
}

/**
 * Resource ids by name, so the app never resolves drawables reflectively
 * (which would also defeat resource shrinking).
 */
function writeAndroidAssetIndex(iconAssets, substances, hologramSlugs = [], recoveryCount = 0) {
  const resName = (asset) => asset.replace(/-/g, "_");
  const icons = iconAssets.map((asset) => `        "${asset.replace(/^(ph|status)-/, "$1:")}" to R.drawable.${resName(asset)},`);
  const molecules = Object.keys(substances).map((key) => {
    const asset = `molecule_${keyToSlug(key).replace(/-/g, "_")}`;
    return `        "${asset}" to R.drawable.${asset},`;
  });
  const holograms = hologramSlugs.map((slug) => {
    const asset = `hologram_${slug.replace(/-/g, "_")}`;
    return `        "${slug}" to R.drawable.${asset},`;
  });
  const recoverySteps = Array.from({ length: recoveryCount }, (_, index) => `        R.drawable.recovery_${index + 1},`);
  const source = `// Generated by packages/shared/scripts/build-datapack.mjs. Do not edit directly.
package cards.psy.app.generated

import cards.psy.app.R

/** Phosphor icons (\`ph:<name>\`) and duotone combo status icons (\`status:<name>\`). */
object GeneratedIcons {
    val byName: Map<String, Int> = mapOf(
${icons.join("\n")}
    )
}

/** Prerendered molecule structures, keyed by the data pack's \`assetName\`. */
object GeneratedMolecules {
    val byAsset: Map<String, Int> = mapOf(
${molecules.join("\n")}
    )
}

/** Transparent substance hologram linework masks, keyed by substance \`slug\`. */
object GeneratedHolograms {
    val bySlug: Map<String, Int> = mapOf(
${holograms.join("\n")}
    )
}

/** ERC 4-step recovery-position monochrome engraving masks. */
object GeneratedRecovery {
    val steps: List<Int> = listOf(
${recoverySteps.join("\n")}
    )
}
`;
  const out = path.join(androidRoot, "kotlin/cards/psy/app/generated/GeneratedAssets.kt");
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, source);
}

/* -------------------------------------------------------------- Strings */

function writeIosStrings(locale, ui) {
  const lines = ["/* Generated by packages/shared/scripts/build-datapack.mjs. Do not edit directly. */"];
  for (const [key, value] of flattenMessages(ui)) lines.push(`"${key}" = "${iosStringValue(value)}";`);
  lines.push("");
  const out = path.join(iosRoot, `${locale}.lproj/Localizable.strings`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, lines.join("\n"));
}

/**
 * Android reads UI strings from the data pack (like the web's `t()`), so the
 * in-app language, dynamic keys (`card.dependenceLevels.3`) and named
 * placeholders behave exactly as on the other platforms.
 */
function writeAndroidStrings(locale, ui) {
  if (!hasAndroid) return;
  writeJson(path.join(androidRoot, "assets/datapack", locale, "ui.json"), Object.fromEntries(flattenMessages(ui)));
}

/* ----------------------------------------------------------------- Main */

function main() {
  const combogen = readJson("combogen/config.json");
  const baseDrugs = readJson("drugs/drugs.json");
  const combos = readJson("drugs/combos.json");
  const comboDefs = readJson("drugs/combo_definitions.json");
  const baseSubstancesData = readSharedJson("data/substances.json");
  const baseHr = readSharedJson("data/harm-reduction.json");
  const subjectiveEffectsMeta = readSharedJsonIfExists("data/subjective-effects.json", {});
  const neuroplasticity = readSharedJson("data/neuroplasticity.json");
  const aftercareFile = readSharedJson("data/aftercare.json");
  const reagentsFile = readSharedJsonIfExists("data/reagents.json", { reagents: {}, substances: {} });
  const prices = readSharedJsonIfExists("data/prices.json", { sources: {}, countries: {} });
  const advocacyFile = readSharedJsonIfExists("data/advocacy.json", { organisations: [] });
  const knowdrugs = readSharedJsonIfExists("data/knowdrugs.json", {
    base: "https://knowdrugs.app",
    locales: ["en"],
    fallbackLocale: "en",
    paths: { substances: {}, services: "test-talk" },
    substances: {},
    substanceSlugs: {},
    services: {},
  });
  const dosewiki = readSharedJsonIfExists("data/dosewiki.json", {
    base: "https://dose.wiki",
    sections: {},
    hubs: {},
    substances: {},
    categories: {},
    articles: {},
    effectSlugs: {},
    unmatchedEffects: [],
  });
  const toolsFile = readSharedJsonIfExists("data/tools.json", {});
  const mushroomStrains = (toolsFile?.mushrooms?.strains ?? []).map(({ id, species, kind, multiplier }) => ({
    id,
    species,
    kind,
    multiplier: { low: multiplier.low, high: multiplier.high },
  }));
  const extensions = loadExtensions();

  const drugs = { ...baseDrugs };
  const substancesData = { ...baseSubstancesData };
  const hr = {
    ...baseHr,
    sources: { ...baseHr.sources },
    substances: { ...baseHr.substances },
    gable2004: baseHr.gable2004.map((row) => ({ ...row })),
  };

  for (const [id, src] of Object.entries(extensions.sources)) {
    hr.sources[id] = {
      author: src.author,
      title: src.title,
      publication: src.publication ?? (src.year ? String(src.year) : undefined),
      url: src.url ?? (src.doi ? `https://doi.org/${src.doi.replace(/^https?:\/\/doi\.org\//i, "")}` : undefined),
    };
  }
  for (const [id, src] of Object.entries(aftercareFile.sources ?? {})) {
    if (!hr.sources[id]) {
      hr.sources[id] = {
        author: src.author,
        title: src.title,
        ...(src.publication ? { publication: src.publication } : {}),
        ...(src.url ? { url: src.url } : {}),
      };
    }
  }
  for (const ext of extensions.substances) {
    if (ext.drug) {
      drugs[ext.key] = ext.mode === "enrich" && drugs[ext.key] ? deepMergePlain(drugs[ext.key], ext.drug) : ext.drug;
    }
    if (ext.structure) {
      substancesData[ext.key] = {
        smiles: ext.structure.smiles,
        compound: ext.structure.compound,
        ...(ext.structure.representative ? { representative: true } : {}),
      };
    }
    if (ext.harmReduction) {
      hr.substances[ext.key] = ext.harmReduction;
    }
  }
  if (hr.substances.poppers) {
    hr.gable2004 = hr.gable2004.map((row) =>
      row.name === "Isobutyl nitrite" && !row.key ? { ...row, key: "poppers" } : row
    );
  }

  const extendedCombos = readSharedJson("data/combos-extended.json");
  const slangIndex = buildSlangIndex(extendedCombos);
  const comboSlangLookup = buildComboSlangLookup(extendedCombos);
  const effectIcon = effectIconResolver();
  const enLabelToKey = Object.fromEntries(Object.entries(readJson("drugs/translations/en.json").drugs).map(([key, label]) => [label, key]));
  const enBundle = buildLocaleBundle("en");
  const iconSet = new Set(UI_ICONS);

  const outputRoots = [dataPackRoot, ...(hasAndroid ? [path.join(androidRoot, "assets/datapack")] : [])];
  const manifestFiles = {};
  const manifest = {
    version: DATAPACK_VERSION,
    contentHash: "",
    generatedAt: new Date().toISOString(),
    locales: LOCALES,
    substanceCount: 0,
    coreSubstanceCount: 0,
    extensionSubstanceCount: 0,
    countryCount: 0,
    effectCount: Object.keys(subjectiveEffectsMeta).length,
    illustrationCount: 0,
    timezoneCount: 0,
    files: manifestFiles,
  };

  for (const locale of LOCALES) {
    const localeBundle = locale === "en" ? enBundle : buildLocaleBundle(locale);
    const columns = buildColumns(localeBundle, combogen, enLabelToKey, extensions);
    const specialEntries = buildSpecialEntries(localeBundle, extensions);
    const substanceList = columns.map((column) =>
      buildSubstance(
        column.key,
        column,
        getDrug(drugs, column.key, localeBundle.drugOverlays),
        substancesData,
        localeBundle.classDescriptions,
        enBundle.classDescriptions,
        slangIndex,
        extensions.byKey.get(column.key)
      )
    );
    const specialSubstanceList = specialEntries.map((entry) =>
      buildSubstance(
        entry.key,
        entry,
        getDrug(drugs, entry.key, localeBundle.drugOverlays),
        substancesData,
        localeBundle.classDescriptions,
        enBundle.classDescriptions,
        slangIndex,
        extensions.byKey.get(entry.key)
      )
    );
    const { matrix, pairs, legend } = buildCombos(columns, combos, localeBundle, comboDefs, combogen, extensions, comboSlangLookup);
    const cards = buildCards({ localeBundle, enBundle, columns, specialEntries, matrix, drugs, hr, substancesData, subjectiveEffectsMeta, neuroplasticity, aftercareFile, reagentsFile, effectIcon, iconSet, extensions, knowdrugs, dosewiki });
    const effectsCatalog = buildEffectsCatalog(localeBundle, enBundle, columns, subjectiveEffectsMeta, dosewiki);
    const labelOf = Object.fromEntries([...columns, ...specialEntries].map((column) => [column.key, column.label]));
    const flattenedUi = Object.fromEntries(flattenMessages(localeBundle.ui));

    const files = {
      "substances.json": {
        locale,
        groups: visibleGroupOrder,
        groupLabels: {
          ...(localeBundle.ui.groups ?? {}),
          ...(localeBundle.ui.cardKinds?.mixture ? { mixture: localeBundle.ui.cardKinds.mixture } : {}),
          ...(localeBundle.ui.cardKinds?.["non-psychoactive"]
            ? { "non-psychoactive": localeBundle.ui.cardKinds["non-psychoactive"] }
            : {}),
        },
        substances: substanceList,
        specialSubstances: specialSubstanceList,
      },
      "combos.json": {
        locale,
        columns: columns.map(({ key, slug, label, group, review }) => ({
          key,
          slug,
          label,
          group,
          common: COMMON_SUBSTANCE_KEY_SET.has(key),
          origin: review.origin,
          verificationStatus: review.verificationStatus,
          peerReviewed: review.peerReviewed,
          lastUpdated: review.lastUpdated ?? null,
        })),
        matrix,
        pairs,
        legend,
      },
      "cards.json": {
        locale,
        sources: hr.sources,
        gable: hr.gable2004.map((row) => ({
          ...row,
          label: row.key && !GABLE_COMPOUND_KEYS.has(row.key) ? labelOf[row.key] ?? row.name : row.name,
        })),
        mushroomStrains,
        cards,
      },
      "effects.json": effectsCatalog,
      "meta.json": {
        locale,
        siteTitle: localeBundle.ui.meta?.siteTitle ?? "psy.cards",
        siteDescription: localeBundle.ui.meta?.siteDescription ?? "",
        disclaimer: localeBundle.ui.landing?.disclaimer ?? "",
        about: localeBundle.ui.landing?.about ?? "",
        commonSubstanceKeys: COMMON_SUBSTANCE_KEYS,
        defaultSearchKeys: DEFAULT_SEARCH_KEYS,
        effectCategoryOrder: EFFECT_CATEGORY_ORDER,
      },
      "ui.json": flattenedUi,
    };

    for (const [name, data] of Object.entries(files)) {
      let raw = "";
      for (const root of outputRoots) {
        raw = writeJson(path.join(root, locale, name), data);
      }
      manifestFiles[`${locale}/${name}`] = hashFileEntry(`${locale}/${name}`, raw);
    }
    writeIosStrings(locale, localeBundle.ui);
    manifest.substanceCount = substanceList.length;
    manifest.coreSubstanceCount = substanceList.filter((s) => s.origin === "tripsit").length;
    manifest.extensionSubstanceCount = substanceList.filter((s) => s.origin === "extension").length;
    console.log(`Wrote ${locale} datapack (${substanceList.length} substances: ${manifest.coreSubstanceCount} core + ${manifest.extensionSubstanceCount} ext, ${Object.keys(cards).length} cards, ${Object.keys(effectsCatalog.effects).length} effects)`);
  }

  const local = buildLocalInfo(prices, advocacyFile, knowdrugs);
  manifest.countryCount = Object.keys(local.countries).length;
  let localRaw = "";
  for (const root of outputRoots) localRaw = writeJson(path.join(root, "local.json"), local);
  manifestFiles["local.json"] = hashFileEntry("local.json", localRaw);
  console.log(`Wrote local info (${manifest.countryCount} countries)`);

  const effectIllustrations = buildEffectIllustrations();
  manifest.illustrationCount = Object.keys(effectIllustrations.illustrations).length;
  let illusRaw = "";
  for (const root of outputRoots) illusRaw = writeJson(path.join(root, "effect-illustrations.json"), effectIllustrations);
  manifestFiles["effect-illustrations.json"] = hashFileEntry("effect-illustrations.json", illusRaw);
  console.log(`Wrote effect illustrations (${manifest.illustrationCount} motifs)`);

  const timezoneCoords = readJson("packages/web/src/data/timezone-coords.json");
  manifest.timezoneCount = Object.keys(timezoneCoords).length;
  let tzRaw = "";
  for (const root of outputRoots) tzRaw = writeCompactMapJson(path.join(root, "timezone-coords.json"), timezoneCoords);
  manifestFiles["timezone-coords.json"] = hashFileEntry("timezone-coords.json", tzRaw);
  console.log(`Wrote timezone coords (${manifest.timezoneCount} zones)`);

  const hashSummary = Object.keys(manifestFiles)
    .sort()
    .map((key) => `${key}:${manifestFiles[key].sha256}`)
    .join("\n");
  manifest.contentHash = crypto.createHash("sha256").update(hashSummary, "utf8").digest("hex");

  for (const root of outputRoots) writeJson(path.join(root, "manifest.json"), manifest);
  const iconCount = writeIcons(iconSet, substancesData);
  console.log(`Wrote ${iconCount} vector icons${hasAndroid ? " (iOS + Android)" : " (iOS)"}`);
  console.log(`Data pack ready at ${outputRoots.join(", ")}`);
}

main();
