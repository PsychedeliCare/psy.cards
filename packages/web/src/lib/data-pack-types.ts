/**
 * Client-safe types and pure resolvers for the compiled, content-hashed data
 * packs emitted under `/data/`. Keep this module free of server JSON imports.
 */
import {
  TRIPSIT_REVIEW_META,
  type CardGroupOrKind,
  type CardKind,
  type ReviewMeta,
} from "../../../../packages/shared/lib/extension-types";
import type { ComboCardData, ComboSubstanceData } from "../data/combo-card-data";
import type { Source } from "../data/combos";
import type { Definition, StatusKey } from "../data/definitions";
import { pairSlug, parsePairSlug } from "../data/slug";

export type ComboSubstancePackEntry = ComboSubstanceData & {
  smiles?: string;
};

export type CompactComboEntry = {
  s: StatusKey;
  n?: string;
  src?: number[];
  r?: ReviewMeta;
};

export type CombosPack = {
  definitions: Record<StatusKey, Definition>;
  substances: Record<string, ComboSubstanceData>;
  order: string[];
  slugToKey: Record<string, string>;
  sources: Source[];
  pairs: Record<string, CompactComboEntry>;
};

export type SearchPackItem = {
  id: string;
  kind: "substance" | "combo" | "tool";
  title: string;
  subtitle: string;
  /** Present when kind === "substance". */
  slug?: string;
  /** Present when kind === "combo". */
  comboSlug?: string;
  /** Present when kind === "tool". */
  href?: string;
  typeLabel: string;
  aliases: string[];
  keywords: string[];
  statusKey?: string;
  group?: CardGroupOrKind;
  cardKind?: CardKind;
  hue?: string;
  pairKeys?: [string, string];
  featured?: boolean;
  unreviewed?: boolean;
};

export type SearchPack = {
  items: SearchPackItem[];
};

export type LocaleDataUrls = {
  combos: string;
  search: string;
  effects: string;
  tools: string;
};

export function resolveComboCardFromPack(
  pack: CombosPack,
  slug: string
): ComboCardData | null {
  const parsed = parsePairSlug(slug);
  if (!parsed) return null;

  const rawA = pack.slugToKey[parsed[0]];
  const rawB = pack.slugToKey[parsed[1]];
  if (!rawA || !rawB) return null;

  const indexA = pack.order.indexOf(rawA);
  const indexB = pack.order.indexOf(rawB);
  const [keyA, keyB] =
    indexA !== -1 && indexB !== -1 && indexA > indexB ? [rawB, rawA] : [rawA, rawB];

  const canonicalSlug = pairSlug(keyA, keyB);
  const entry = pack.pairs[canonicalSlug] ?? pack.pairs[slug];
  if (!entry) return null;

  const subA = pack.substances[keyA];
  const subB = pack.substances[keyB];
  if (!subA || !subB) return null;

  const definition = pack.definitions[entry.s] ?? pack.definitions.unknown;
  const sources = entry.src
    ?.map((index) => pack.sources[index])
    .filter((source): source is Source => Boolean(source));
  const review = entry.r ?? TRIPSIT_REVIEW_META;

  return {
    slug: canonicalSlug,
    substances: [subA, subB],
    definition,
    ...(entry.n ? { note: entry.n } : {}),
    ...(sources && sources.length > 0 ? { sources } : {}),
    review,
  };
}

export function resolveComboCardByKeys(
  pack: CombosPack,
  keyA: string,
  keyB: string
): ComboCardData | null {
  if (!pack.substances[keyA] || !pack.substances[keyB]) return null;
  const indexA = pack.order.indexOf(keyA);
  const indexB = pack.order.indexOf(keyB);
  const [first, second] =
    indexA !== -1 && indexB !== -1 && indexA > indexB ? [keyB, keyA] : [keyA, keyB];
  return resolveComboCardFromPack(pack, pairSlug(first, second));
}

export function getComboNoteFromPack(
  pack: CombosPack,
  slug: string
): string | undefined {
  return pack.pairs[slug]?.n;
}
