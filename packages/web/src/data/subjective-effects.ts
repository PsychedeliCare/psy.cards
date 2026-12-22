import metaRaw from "../../../shared/data/subjective-effects.json";
import enEffects from "../../../shared/i18n/content/en/subjective-effects.json";
import type { Locale } from "../i18n/locales";
import { getColumnByKey } from "./config";
import { dosewikiEffectUrl } from "./dosewiki";

export type EffectCategory =
  | "visual"
  | "cognitive"
  | "physical"
  | "auditory"
  | "tactile"
  | "disconnective"
  | "transpersonal"
  | "multisensory";

export type SubjectiveEffectMeta = {
  pwKey: string;
  url: string;
  category: EffectCategory;
  substances: string[];
};

export type SubjectiveEffectCopy = {
  name: string;
  description: string;
};

export type SubjectiveEffectSubstanceRef = {
  key: string;
  slug: string;
  label: string;
  group: string;
};

export type SubjectiveEffectItem = {
  id: string;
  pwKey: string;
  name: string;
  description: string;
  category: EffectCategory;
  url: string;
  dosewikiUrl?: string;
  substances: SubjectiveEffectSubstanceRef[];
};

export type SubstanceEffectPill = {
  id: string;
  name: string;
  url: string;
  category: EffectCategory;
};

const metaById = metaRaw as Record<string, SubjectiveEffectMeta>;
const enById = enEffects as Record<string, SubjectiveEffectCopy>;

const localeModules = import.meta.glob<Record<string, SubjectiveEffectCopy>>(
  "../../../shared/i18n/content/*/subjective-effects.json",
  { eager: true, import: "default" }
);

function getLocaleCopyMap(locale: Locale): Record<string, SubjectiveEffectCopy> {
  if (locale === "en") return enById;
  const suffix = `/i18n/content/${locale}/subjective-effects.json`;
  for (const [path, mod] of Object.entries(localeModules)) {
    if (path.endsWith(suffix)) return mod;
  }
  return enById;
}

export function effectSlug(label: string): string {
  return label
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Category display order when grouping or sorting subjective effects. */
export const EFFECT_CATEGORY_ORDER: EffectCategory[] = [
  "visual",
  "cognitive",
  "physical",
  "auditory",
  "tactile",
  "disconnective",
  "transpersonal",
  "multisensory",
];

/**
 * Resolves a substance's PsychonautWiki `pweffects` map into localized,
 * clickable effect pills for the Effects detail card.
 */
export function getSubstanceEffectPills(
  pwEffects: Record<string, string> | undefined,
  locale: Locale
): SubstanceEffectPill[] {
  if (!pwEffects) return [];
  const copyMap = getLocaleCopyMap(locale);
  const pills: SubstanceEffectPill[] = [];

  for (const [rawLabel, rawUrl] of Object.entries(pwEffects)) {
    const id = effectSlug(rawLabel);
    const meta = metaById[id];
    const copy = copyMap[id] ?? enById[id];
    pills.push({
      id,
      name: copy?.name ?? rawLabel,
      url: meta?.url ?? rawUrl,
      category: meta?.category ?? "cognitive",
    });
  }

  return pills;
}

/**
 * Builds the full localized subjective effects dictionary served at
 * `/data/effects/<locale>.json` for on-demand Subjective Experience cards.
 */
export function getSubjectiveEffectsCatalog(
  locale: Locale
): Record<string, SubjectiveEffectItem> {
  const copyMap = getLocaleCopyMap(locale);
  const catalog: Record<string, SubjectiveEffectItem> = {};

  for (const [id, meta] of Object.entries(metaById)) {
    const localCopy = copyMap[id];
    const fallbackCopy = enById[id];
    const substances: SubjectiveEffectSubstanceRef[] = [];

    for (const key of meta.substances) {
      const col = getColumnByKey(locale, key);
      if (!col) continue;
      substances.push({
        key: col.key,
        slug: col.slug,
        label: col.label,
        group: col.group,
      });
    }

    const dwUrl = dosewikiEffectUrl(id);
    catalog[id] = {
      id,
      pwKey: meta.pwKey,
      name: localCopy?.name || fallbackCopy?.name || meta.pwKey,
      description: localCopy?.description || fallbackCopy?.description || "",
      category: meta.category,
      url: meta.url,
      ...(dwUrl ? { dosewikiUrl: dwUrl } : {}),
      substances,
    };
  }

  return catalog;
}
