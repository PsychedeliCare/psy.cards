/**
 * Server/build-only generator and memoized registry for content-hashed static
 * data packs emitted under `/data/<locale>/<pack>.<hash>.json` and
 * `/data/local/<cc>.<hash>.json`.
 *
 * NEVER import this module from client scripts (`src/scripts/*`, `src/lib/*`).
 */
import { createHash } from "node:crypto";
import { locales, type Locale } from "../i18n/locales";
import type {
  CombosPack,
  CompactComboEntry,
  LocaleDataUrls,
} from "../lib/data-pack-types";
import type { ComboSubstanceData } from "./combo-card-data";
import { getInteraction, type Source } from "./combos";
import { getColumns, sortPair } from "./config";
import { resolveStatus, type Definition, type StatusKey } from "./definitions";
import { getLocalInfo, listLocalInfoCountries } from "./local-info";
import { buildSearchPack } from "./search-index";
import { keyToSlug, pairSlug } from "./slug";
import { getSubjectiveEffectsCatalog } from "./subjective-effects";
import { getSubstanceStructure } from "./substances";
import { getToolsData } from "./tools-data";

export type LocalePackKind = "combos" | "search" | "effects" | "tools";

export type DataPackAsset = {
  name: string;
  hash: string;
  url: string;
  json: string;
};

const LOCALE_PACK_KINDS: readonly LocalePackKind[] = [
  "combos",
  "search",
  "effects",
  "tools",
];

function packHash(json: string): string {
  return createHash("sha256").update(json).digest("hex").slice(0, 8);
}

function isDefaultTripsitReview(review: {
  origin: string;
  verificationStatus: string;
  lastUpdated?: string;
  reviewer?: string;
}): boolean {
  return (
    review.origin === "tripsit" &&
    review.verificationStatus === "peer-reviewed" &&
    !review.lastUpdated &&
    !review.reviewer
  );
}

export function buildCombosPack(locale: Locale): CombosPack {
  const columns = getColumns(locale);
  const definitions = {} as Record<StatusKey, Definition>;
  definitions.unknown = resolveStatus(undefined, locale);

  const substances: Record<string, ComboSubstanceData> = {};
  const order: string[] = [];
  const slugToKey: Record<string, string> = {};

  for (const col of columns) {
    const slug = col.slug ?? keyToSlug(col.key);
    const smiles = getSubstanceStructure(col.key)?.smiles;
    order.push(col.key);
    slugToKey[slug] = col.key;
    substances[col.key] = {
      key: col.key,
      label: col.label,
      slug,
      group: col.group,
      review: col.review,
      ...(smiles ? { smiles } : {}),
    };
  }

  const sources: Source[] = [];
  const sourceIndex = new Map<string, number>();
  const internSource = (src: Source): number => {
    const key = JSON.stringify(src);
    const existing = sourceIndex.get(key);
    if (existing !== undefined) return existing;
    const index = sources.length;
    sourceIndex.set(key, index);
    sources.push(src);
    return index;
  };

  const pairs: Record<string, CompactComboEntry> = {};

  for (let i = 0; i < columns.length; i++) {
    for (let j = i + 1; j < columns.length; j++) {
      const a = columns[i]!;
      const b = columns[j]!;
      const [keyA, keyB] = sortPair(locale, a.key, b.key);
      const interaction = getInteraction(keyA, keyB, locale);

      definitions[interaction.definition.statusKey] = interaction.definition;

      const entry: CompactComboEntry = {
        s: interaction.definition.statusKey,
      };
      if (interaction.note) entry.n = interaction.note;
      if (interaction.sources && interaction.sources.length > 0) {
        entry.src = interaction.sources.map(internSource);
      }
      if (!isDefaultTripsitReview(interaction.review)) {
        entry.r = interaction.review;
      }

      pairs[pairSlug(keyA, keyB)] = entry;
    }
  }

  return {
    definitions,
    substances,
    order,
    slugToKey,
    sources,
    pairs,
  };
}

const localePackCache = new Map<string, DataPackAsset>();
const localPackCache = new Map<string, DataPackAsset>();
let cachedLocalHashes: Record<string, string> | undefined;

export function getLocalePackAsset(
  locale: Locale,
  kind: LocalePackKind
): DataPackAsset {
  const cacheKey = `${locale}:${kind}`;
  const cached = localePackCache.get(cacheKey);
  if (cached) return cached;

  let payload: unknown;
  switch (kind) {
    case "combos":
      payload = buildCombosPack(locale);
      break;
    case "search":
      payload = buildSearchPack(locale);
      break;
    case "effects":
      payload = getSubjectiveEffectsCatalog(locale);
      break;
    case "tools":
      payload = getToolsData(locale);
      break;
  }

  const json = JSON.stringify(payload);
  const hash = packHash(json);
  const name = `${kind}.${hash}`;
  const asset: DataPackAsset = {
    name,
    hash,
    url: `/data/${locale}/${name}.json`,
    json,
  };
  localePackCache.set(cacheKey, asset);
  return asset;
}

export function getLocalPackAsset(country: string): DataPackAsset | undefined {
  const cc = country.toLowerCase();
  const cached = localPackCache.get(cc);
  if (cached) return cached;

  const info = getLocalInfo(cc);
  if (!info) return undefined;

  const json = JSON.stringify(info);
  const hash = packHash(json);
  const name = `${cc}.${hash}`;
  const asset: DataPackAsset = {
    name,
    hash,
    url: `/data/local/${name}.json`,
    json,
  };
  localPackCache.set(cc, asset);
  return asset;
}

export function getLocaleDataUrls(locale: Locale): LocaleDataUrls {
  return {
    combos: getLocalePackAsset(locale, "combos").url,
    search: getLocalePackAsset(locale, "search").url,
    effects: getLocalePackAsset(locale, "effects").url,
    tools: getLocalePackAsset(locale, "tools").url,
  };
}

export function getLocalHashes(): Record<string, string> {
  if (cachedLocalHashes) return cachedLocalHashes;
  const hashes: Record<string, string> = {};
  const codes = listLocalInfoCountries()
    .map((code) => code.toLowerCase())
    .sort();
  for (const cc of codes) {
    const asset = getLocalPackAsset(cc);
    if (asset) hashes[cc] = asset.hash;
  }
  cachedLocalHashes = hashes;
  return hashes;
}

export function listLocalePackEntries(): Array<{
  locale: Locale;
  pack: string;
  json: string;
}> {
  const entries: Array<{ locale: Locale; pack: string; json: string }> = [];
  for (const locale of locales) {
    for (const kind of LOCALE_PACK_KINDS) {
      const asset = getLocalePackAsset(locale, kind);
      entries.push({ locale, pack: asset.name, json: asset.json });
    }
  }
  return entries;
}

export function listLocalPackEntries(): Array<{ file: string; json: string }> {
  const entries: Array<{ file: string; json: string }> = [];
  const codes = listLocalInfoCountries()
    .map((code) => code.toLowerCase())
    .sort();
  for (const cc of codes) {
    const asset = getLocalPackAsset(cc);
    if (asset) entries.push({ file: asset.name, json: asset.json });
  }
  return entries;
}
