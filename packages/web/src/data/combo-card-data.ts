import type { ReviewMeta } from "../../../../packages/shared/lib/extension-types";
import type { Locale } from "../i18n/locales";
import {
  getColumnByKey,
  getColumnBySlug,
  getColumns,
  sortPair,
  type GroupName,
} from "./config";
import { getInteraction, type Source } from "./combos";
import type { Definition } from "./definitions";
import { keyToSlug, pairSlug, parsePairSlug } from "./slug";
import { getSubstanceStructure } from "./substances";

export type ComboSubstanceData = {
  key: string;
  label: string;
  slug: string;
  group: GroupName;
  review: ReviewMeta;
  smiles?: string;
};

export type ComboCardData = {
  slug: string;
  substances: [ComboSubstanceData, ComboSubstanceData];
  definition: Definition;
  note?: string;
  sources?: Source[];
  review: ReviewMeta;
};

export function getComboCardData(
  keyA: string,
  keyB: string,
  locale: Locale = "en"
): ComboCardData | null {
  const [a, b] = sortPair(locale, keyA, keyB);
  const colA = getColumnByKey(locale, a);
  const colB = getColumnByKey(locale, b);
  if (!colA || !colB) return null;

  const { definition, note, sources, review } = getInteraction(a, b, locale);

  return {
    slug: pairSlug(a, b),
    substances: [
      {
        key: a,
        label: colA.label,
        slug: colA.slug ?? keyToSlug(a),
        group: colA.group,
        review: colA.review,
        ...(getSubstanceStructure(a)?.smiles ? { smiles: getSubstanceStructure(a)!.smiles } : {}),
      },
      {
        key: b,
        label: colB.label,
        slug: colB.slug ?? keyToSlug(b),
        group: colB.group,
        review: colB.review,
        ...(getSubstanceStructure(b)?.smiles ? { smiles: getSubstanceStructure(b)!.smiles } : {}),
      },
    ],
    definition,
    note,
    sources,
    review,
  };
}

export function getComboCardDataBySlug(
  slug: string,
  locale: Locale = "en"
): ComboCardData | null {
  const parsed = parsePairSlug(slug);
  if (!parsed) return null;

  const colA = getColumnBySlug(locale, parsed[0]);
  const colB = getColumnBySlug(locale, parsed[1]);
  if (!colA || !colB) return null;

  return getComboCardData(colA.key, colB.key, locale);
}

export function listComboSlugs(locale: Locale = "en"): string[] {
  const columns = getColumns(locale);
  const slugs: string[] = [];

  for (let i = 0; i < columns.length; i++) {
    for (let j = i + 1; j < columns.length; j++) {
      const a = columns[i]!;
      const b = columns[j]!;
      const [keyA, keyB] = sortPair(locale, a.key, b.key);
      slugs.push(pairSlug(keyA, keyB));
    }
  }

  return slugs;
}
