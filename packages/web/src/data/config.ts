import type { Locale } from "../i18n/locales";
import { getDrugLabel, getLocaleBundle } from "../i18n/load-locale";
import combogenConfig from "../../../../combogen/config.json";
import enTranslations from "../../../../drugs/translations/en.json";
import {
  TRIPSIT_REVIEW_META,
  isSpecialCardExtension,
  type CardGroupOrKind,
  type CardKind,
  type ReviewMeta,
} from "../../../../packages/shared/lib/extension-types";
import { getExtensionSubstances, getSpecialCardExtensions } from "./extensions";
import { keyToSlug } from "./slug";

export type GroupName =
  | "psychedelic"
  | "dissociative"
  | "stimulant"
  | "depressant"
  | "antidepressant"
  | "empathogen"
  | "opioid"
  | "cannabinoid";

export type Column = {
  key: string;
  label: string;
  slug: string;
  group: GroupName;
  review: ReviewMeta;
};

export type CardEntry = {
  key: string;
  label: string;
  slug: string;
  group: CardGroupOrKind;
  cardKind: CardKind;
  excludeFromMatrix: boolean;
  review: ReviewMeta;
};

const labelToKey: Record<string, string> = {};
for (const [key, label] of Object.entries(enTranslations.drugs)) {
  labelToKey[label] = key;
}

const groupNames = combogenConfig.groupNames as GroupName[];

const groupOverrides: Record<string, GroupName> = {
  cannabis: "cannabinoid",
  mdma: "empathogen",
  opioids: "opioid",
  tramadol: "opioid",
};

export const visibleGroupOrder: GroupName[] = [
  "stimulant",
  "empathogen",
  "psychedelic",
  "dissociative",
  "depressant",
  "opioid",
  "cannabinoid",
];

const groupOrder: GroupName[] = ["antidepressant", ...visibleGroupOrder];

function buildColumns(locale: Locale): Column[] {
  const bundle = getLocaleBundle(locale);
  const baseColumns: Column[] = combogenConfig.tableOrder.flatMap(
    (groupLabels, groupIndex) =>
      groupLabels.map((label) => {
        const key = labelToKey[label] ?? label.toLowerCase();
        const localizedLabel = bundle.drugLabels[key] ?? label;
        return {
          key,
          label: localizedLabel,
          slug: keyToSlug(key),
          group: groupOverrides[key] ?? groupNames[groupIndex]!,
          review: TRIPSIT_REVIEW_META,
        } satisfies Column;
      })
  );

  const byKey = new Map<string, Column>(baseColumns.map((col) => [col.key, col]));
  const combined: Column[] = [...baseColumns];

  for (const ext of getExtensionSubstances()) {
    if (isSpecialCardExtension(ext)) continue;
    const localizedLabel = bundle.drugLabels[ext.key] ?? ext.label;
    if (ext.mode === "enrich" && byKey.has(ext.key)) {
      const existing = byKey.get(ext.key)!;
      existing.label = localizedLabel;
      continue;
    }
    if (byKey.has(ext.key)) {
      // Upstream combogen/config.json now includes this key; upstream wins to avoid duplicates.
      continue;
    }
    const newCol: Column = {
      key: ext.key,
      label: localizedLabel,
      slug: ext.slug ?? keyToSlug(ext.key),
      group: ext.group as GroupName,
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

  const originalOrder = new Map<string, number>(
    combined.map((column, index) => [column.key, index])
  );

  return [...combined].sort((a, b) => {
    const groupA = groupOrder.indexOf(a.group);
    const groupB = groupOrder.indexOf(b.group);
    const safeGroupA = groupA === -1 ? groupOrder.length : groupA;
    const safeGroupB = groupB === -1 ? groupOrder.length : groupB;

    if (safeGroupA !== safeGroupB) return safeGroupA - safeGroupB;
    return (originalOrder.get(a.key) ?? 0) - (originalOrder.get(b.key) ?? 0);
  });
}

const columnsCache = new Map<Locale, Column[]>();

export function getColumns(locale: Locale = "en"): Column[] {
  if (!columnsCache.has(locale)) {
    columnsCache.set(locale, buildColumns(locale));
  }
  return columnsCache.get(locale)!;
}

/** @deprecated Use getColumns(locale) */
export const columns = getColumns("en");

export function getColumnBySlug(locale: Locale, slug: string): Column | undefined {
  return getColumns(locale).find((c) => c.slug === slug);
}

export function getColumnByKey(locale: Locale, key: string): Column | undefined {
  return getColumns(locale).find((c) => c.key === key);
}

export const columnBySlug = new Map(columns.map((c) => [c.slug, c]));
export const columnByKey = new Map(columns.map((c) => [c.key, c]));

export function getColumnIndex(locale: Locale, key: string): number {
  return getColumns(locale).findIndex((c) => c.key === key);
}

export function sortPair(locale: Locale, keyA: string, keyB: string): [string, string] {
  const ia = getColumnIndex(locale, keyA);
  const ib = getColumnIndex(locale, keyB);
  if (ia === -1 || ib === -1) return [keyA, keyB];
  return ia <= ib ? [keyA, keyB] : [keyB, keyA];
}

export function getGroupLabels(locale: Locale): Record<GroupName, string> {
  const ui = getLocaleBundle(locale).ui as {
    groups: Record<GroupName, string>;
  };
  return ui.groups;
}

export const groupLabels: Record<GroupName, string> = getGroupLabels("en");

/** The ten substances the combo chart opens with; the rest are added on demand. */
export const commonSubstanceKeys = [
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
] as const;

export const commonSubstanceKeySet = new Set<string>(commonSubstanceKeys);

export function getDisplayLabel(locale: Locale, key: string): string {
  return getDrugLabel(locale, key) ?? getCardEntryByKey(locale, key)?.label ?? key;
}

const specialEntriesCache = new Map<Locale, CardEntry[]>();
const allCardEntriesCache = new Map<Locale, CardEntry[]>();

export function getSpecialCardEntries(locale: Locale = "en"): CardEntry[] {
  if (!specialEntriesCache.has(locale)) {
    const bundle = getLocaleBundle(locale);
    const entries: CardEntry[] = getSpecialCardExtensions().map((ext) => {
      const cardKind: CardKind = ext.cardKind ?? "mixture";
      return {
        key: ext.key,
        label: bundle.drugLabels[ext.key] ?? ext.label,
        slug: ext.slug ?? keyToSlug(ext.key),
        group: ext.group,
        cardKind,
        excludeFromMatrix: true,
        review: ext.review,
      };
    });
    specialEntriesCache.set(locale, entries);
  }
  return specialEntriesCache.get(locale)!;
}

export function getCardEntries(locale: Locale = "en"): CardEntry[] {
  if (!allCardEntriesCache.has(locale)) {
    const matrixEntries: CardEntry[] = getColumns(locale).map((col) => ({
      ...col,
      cardKind: "substance",
      excludeFromMatrix: false,
    }));
    allCardEntriesCache.set(locale, [...matrixEntries, ...getSpecialCardEntries(locale)]);
  }
  return allCardEntriesCache.get(locale)!;
}

export function getCardEntryBySlug(locale: Locale, slug: string): CardEntry | undefined {
  return getCardEntries(locale).find((entry) => entry.slug === slug);
}

export function getCardEntryByKey(locale: Locale, key: string): CardEntry | undefined {
  return getCardEntries(locale).find((entry) => entry.key === key);
}

export function getCardKindLabel(locale: Locale, cardKind: CardKind): string | undefined {
  if (cardKind === "substance") return undefined;
  const ui = getLocaleBundle(locale).ui as {
    cardKinds?: Record<string, string>;
  };
  return ui.cardKinds?.[cardKind];
}

export function getCardGroupOrKindLabel(
  locale: Locale,
  entry?: Pick<CardEntry, "group" | "cardKind">
): string | undefined {
  if (!entry) return undefined;
  if (entry.cardKind !== "substance") {
    return getCardKindLabel(locale, entry.cardKind) ?? entry.cardKind;
  }
  return getGroupLabels(locale)[entry.group as GroupName];
}
