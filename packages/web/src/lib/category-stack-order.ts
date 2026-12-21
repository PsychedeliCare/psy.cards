import type { GroupName } from "../data/config";

export type CategoryStackSortable = {
  key: string;
  group: GroupName;
  displayName: string;
  common?: boolean;
  unreviewed?: boolean;
};

/**
 * Curated lead order within each category stack on /substances so the top card
 * is always a familiar, widely encountered substance and subsequent cards step
 * from common to niche.
 */
export const CATEGORY_STACK_PRIORITY: Record<GroupName, readonly string[]> = {
  stimulant: ["amphetamines", "cocaine", "caffeine"],
  empathogen: ["mdma"],
  psychedelic: ["lsd", "mushrooms", "2c-x", "dmt", "mescaline"],
  dissociative: ["ketamine", "nitrous", "dxm", "mxe"],
  depressant: ["alcohol", "benzodiazepines", "ghb/gbl", "poppers"],
  opioid: ["opioids", "tramadol"],
  cannabinoid: ["cannabis"],
  antidepressant: ["ssris", "maois"],
};

const COMMON_KEYS = new Set<string>([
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
]);

function priorityRank(group: GroupName, key: string): number {
  const idx = CATEGORY_STACK_PRIORITY[group]?.indexOf(key) ?? -1;
  return idx === -1 ? Number.MAX_SAFE_INTEGER : idx;
}

export function compareCategoryStack<T extends CategoryStackSortable>(
  a: T,
  b: T,
  locale: string = "en"
): number {
  const unrevA = Boolean(a.unreviewed);
  const unrevB = Boolean(b.unreviewed);
  if (unrevA !== unrevB) return unrevA ? 1 : -1;

  const rankA = priorityRank(a.group, a.key);
  const rankB = priorityRank(b.group, b.key);
  if (rankA !== rankB) return rankA - rankB;

  const commonA = a.common ?? COMMON_KEYS.has(a.key);
  const commonB = b.common ?? COMMON_KEYS.has(b.key);
  if (commonA !== commonB) return commonA ? -1 : 1;

  return a.displayName.localeCompare(b.displayName, locale, {
    sensitivity: "base",
    numeric: true,
  });
}

export function sortCategoryStack<T extends CategoryStackSortable>(
  items: readonly T[],
  locale: string = "en"
): T[] {
  return [...items].sort((a, b) => compareCategoryStack(a, b, locale));
}
