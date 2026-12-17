import combosData from "../../../../drugs/combos.json";
import {
  TRIPSIT_REVIEW_META,
  UNREVIEWED_EXTENSION_META,
  combineReviewMeta,
  type ReviewMeta,
} from "../../../../packages/shared/lib/extension-types";
import type { Locale } from "../i18n/locales";
import { getComboNote } from "../i18n/load-locale";
import { resolveMatrixKey } from "../i18n/key-aliases";
import { resolveStatus, type Definition } from "./definitions";
import { sortPair } from "./config";
import {
  getExtensionCombo,
  getResolvedExtensionComboSources,
  getSubstanceReviewMeta,
} from "./extensions";

export type Source = {
  author: string;
  title: string;
  url: string;
};

type ComboEntry = {
  status?: string;
  note?: string;
  sources?: Source[];
};

type CombosMap = Record<string, Record<string, ComboEntry>>;

const combos = combosData as CombosMap;

export type Interaction = {
  definition: Definition;
  note?: string;
  sources?: Source[];
  review: ReviewMeta;
};

export function getInteraction(
  keyA: string,
  keyB: string,
  locale: Locale = "en"
): Interaction {
  // Column keys can differ from the dataset's (e.g. `dxm` vs `dextromethorphan`).
  const dataA = resolveMatrixKey(keyA);
  const dataB = resolveMatrixKey(keyB);
  const ab = combos[dataA]?.[dataB];
  const ba = combos[dataB]?.[dataA];

  let upstreamEntry: ComboEntry | undefined;
  if (ab && ba) {
    upstreamEntry = {
      status: ab.status ?? ba.status,
      note: ab.note ?? ba.note,
      sources: ab.sources ?? ba.sources,
    };
  } else {
    upstreamEntry = ab ?? ba;
  }

  const extEntry =
    getExtensionCombo(keyA, keyB) ?? getExtensionCombo(dataA, dataB);
  const subReviewA = getSubstanceReviewMeta(keyA);
  const subReviewB = getSubstanceReviewMeta(keyB);

  const useExtension =
    Boolean(extEntry) &&
    (!upstreamEntry?.status || Boolean(extEntry?.overrideUpstream));

  let entry: ComboEntry | undefined;
  let entryReview: ReviewMeta;

  if (useExtension && extEntry) {
    const resolvedSources = getResolvedExtensionComboSources(extEntry);
    entry = {
      status: extEntry.status,
      note: extEntry.note,
      sources: resolvedSources.length > 0 ? resolvedSources : undefined,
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

  // Overlay notes are keyed by alphabetically sorted column keys or dataset keys;
  // column-order key is kept as a fallback for older overlay entries.
  const canonicalDataKey = [dataA, dataB].sort().join("|");
  const canonicalColumnKey = [keyA, keyB].sort().join("|");
  const [sortedA, sortedB] = sortPair(locale, keyA, keyB);
  const localizedNote =
    getComboNote(locale, canonicalColumnKey) ??
    getComboNote(locale, canonicalDataKey) ??
    getComboNote(locale, `${sortedA}|${sortedB}`) ??
    entry?.note;

  const statusInput =
    entry?.status && entry.status.toLowerCase() !== "unknown"
      ? entry.status
      : undefined;

  return {
    definition: resolveStatus(statusInput, locale),
    note: localizedNote,
    sources: entry?.sources,
    review,
  };
}

export function listKnownPairs(keys: string[]): Array<[string, string]> {
  const seen = new Set<string>();
  const out: Array<[string, string]> = [];
  for (let i = 0; i < keys.length; i++) {
    for (let j = i + 1; j < keys.length; j++) {
      const a = keys[i]!;
      const b = keys[j]!;
      const id = `${a}|${b}`;
      if (seen.has(id)) continue;
      seen.add(id);
      out.push([a, b]);
    }
  }
  return out;
}
