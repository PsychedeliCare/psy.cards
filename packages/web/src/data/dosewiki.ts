/**
 * Deep-link resolvers for dose.wiki (packages/shared/data/dosewiki.json).
 *
 * Plain links only: nothing is fetched from dose.wiki at build or run time.
 * dose.wiki publishes English (dose.wiki), Simplified Chinese (zh.dose.wiki),
 * and Russian (ru.dose.wiki), so en/fr/de/it readers link to the English
 * edition (with `hreflang="en"` on non-English pages).
 */
import dosewikiFile from "../../../../packages/shared/data/dosewiki.json";

export type DosewikiSection =
  | "dosage"
  | "effects"
  | "reagents"
  | "pharmacology"
  | "interactions"
  | "tolerance"
  | "harm"
  | "legality"
  | "reports"
  | "sources";

export type DosewikiHub =
  | "substances"
  | "effects"
  | "replications"
  | "reports"
  | "articles"
  | "glossary"
  | "about"
  | "license"
  | "api";

type DosewikiFile = {
  checked: string;
  base: string;
  locales: string[];
  fallbackLocale: string;
  sections: Record<DosewikiSection, string>;
  hubs: Record<DosewikiHub, string>;
  substances: Record<string, string>;
  categories: Record<string, string>;
  articles: Record<string, string>;
  effectSlugs: Record<string, string>;
  unmatchedEffects: string[];
};

const dosewiki = dosewikiFile as unknown as DosewikiFile;
const unmatchedEffectSet = new Set(dosewiki.unmatchedEffects);

export const dosewikiChecked = dosewiki.checked;

/** Direct substance monograph URL on dose.wiki, if the card maps to a monograph. */
export function dosewikiMonographUrl(key: string): string | undefined {
  const slug = dosewiki.substances[key];
  return slug ? `${dosewiki.base}/${slug}` : undefined;
}

/** Category directory URL on dose.wiki for broad pharmacological class cards. */
export function dosewikiCategoryUrl(key: string): string | undefined {
  const slug = dosewiki.categories[key];
  return slug ? `${dosewiki.base}/category/${slug}` : undefined;
}

/** Primary dose.wiki URL for a substance card (monograph first, category directory fallback). */
export function dosewikiSubstanceUrl(key: string): string | undefined {
  return dosewikiMonographUrl(key) ?? dosewikiCategoryUrl(key);
}

/** Deep link to a specific section anchor on a dose.wiki substance monograph. */
export function dosewikiSectionUrl(key: string, section: DosewikiSection): string | undefined {
  const monograph = dosewikiMonographUrl(key);
  const anchor = dosewiki.sections[section];
  return monograph && anchor ? `${monograph}#${anchor}` : undefined;
}

/** Dedicated Effect Index feature/intensity-scale article on dose.wiki (e.g. DMT, DXM). */
export function dosewikiArticleUrl(key: string): string | undefined {
  const slug = dosewiki.articles[key];
  return slug ? `${dosewiki.base}/articles/${slug}` : undefined;
}

/** Subjective-effect article URL on dose.wiki (includes artist replications when available). */
export function dosewikiEffectUrl(effectId: string): string | undefined {
  if (!effectId || unmatchedEffectSet.has(effectId)) return undefined;
  const slug = dosewiki.effectSlugs[effectId] ?? effectId;
  return `${dosewiki.base}/effects/${slug}`;
}

/** Top-level collection or documentation URL on dose.wiki. */
export function dosewikiHubUrl(hub: DosewikiHub): string {
  return `${dosewiki.base}/${dosewiki.hubs[hub]}`;
}

/** Summary counts of psy.cards -> dose.wiki cross-links, used on /compare. */
export function getDosewikiCrosslinkCounts(totalEffectIds: readonly string[]) {
  const monographs = Object.keys(dosewiki.substances).length;
  const categories = Object.keys(dosewiki.categories).length;
  const articles = Object.keys(dosewiki.articles).length;
  const matchedEffects = totalEffectIds.filter((id) => !unmatchedEffectSet.has(id)).length;
  return {
    checked: dosewiki.checked,
    monographs,
    categories,
    totalCardsLinked: monographs + categories,
    articles,
    matchedEffects,
    totalEffects: totalEffectIds.length,
  };
}
