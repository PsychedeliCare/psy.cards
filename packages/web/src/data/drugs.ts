import drugsData from "../../../../drugs/drugs.json";
import type { Drug } from "../../../../drugs/types/tripsit";
import type { Locale } from "../i18n/locales";
import { getClassDescription, getLocaleBundle } from "../i18n/load-locale";
import { deepMerge } from "../i18n/merge";
import aliasesData from "../../../../packages/shared/data/aliases.json";
import {
  displayAliases,
  searchAliases,
  type AliasEntry,
} from "../../../../packages/shared/lib/aliases";
import { getDisplayLabel } from "./config";
import { getExtensionSubstance, getExtensionSubstances } from "./extensions";

type DrugsMap = Record<string, Drug>;
const baseDrugs = drugsData as unknown as DrugsMap;

const mergedDrugs: DrugsMap = { ...baseDrugs };
for (const ext of getExtensionSubstances()) {
  if (!ext.drug) continue;
  const existing = mergedDrugs[ext.key];
  if (ext.mode === "enrich" && existing) {
    mergedDrugs[ext.key] = deepMerge(
      existing as unknown as Record<string, unknown>,
      ext.drug
    ) as unknown as Drug;
  } else if (!existing || ext.mode === "add") {
    mergedDrugs[ext.key] = ext.drug as unknown as Drug;
  }
}

const keyAlias: Record<string, string> = {
  dxm: "dextromethorphan",
  "ghb/gbl": "ghb",
};

type OverlayEntry = { _source?: string; text: string };

function applyOverlayValue<T>(base: T, overlay: unknown): T {
  if (overlay === undefined || overlay === null) return base;
  if (typeof overlay === "object" && overlay !== null && "text" in overlay) {
    return (overlay as OverlayEntry).text as T;
  }
  if (Array.isArray(base) && Array.isArray(overlay)) {
    return overlay.map((item, i) => {
      if (typeof item === "object" && item !== null && "text" in item) {
        return item.text;
      }
      return base[i] ?? item;
    }) as T;
  }
  if (
    typeof base === "object" &&
    base !== null &&
    typeof overlay === "object" &&
    overlay !== null &&
    !Array.isArray(base) &&
    !Array.isArray(overlay)
  ) {
    const result = { ...base } as Record<string, unknown>;
    for (const [key, value] of Object.entries(overlay as Record<string, unknown>)) {
      result[key] = applyOverlayValue(
        (base as Record<string, unknown>)[key],
        value
      );
    }
    return result as T;
  }
  return base;
}

function mergeDrugOverlay(drug: Drug, overlay: Record<string, unknown>): Drug {
  return applyOverlayValue(drug, overlay);
}

export function getMergedDrugsMap(): DrugsMap {
  return mergedDrugs;
}

export function getDrugByKey(key: string, locale: Locale = "en"): Drug | undefined {
  const direct = mergedDrugs[key];
  const aliased = keyAlias[key] ? mergedDrugs[keyAlias[key]!] : undefined;
  const base = direct ?? aliased;
  if (!base) return undefined;

  const overlay = getLocaleBundle(locale).drugOverlays[key];
  if (!overlay) return base;
  return mergeDrugOverlay(structuredClone(base), overlay);
}

export function isDrugClass(key: string): boolean {
  const ext = getExtensionSubstance(key);
  if (ext?.isClass) return true;
  const bundle = getLocaleBundle("en");
  return key in bundle.classDescriptions;
}

export function getClassDescriptionText(
  key: string,
  locale: Locale = "en"
): string | undefined {
  return getClassDescription(locale, key) ?? getExtensionSubstance(key)?.classDescription;
}

export function getDisplayName(key: string, locale: Locale = "en"): string {
  const drug = getDrugByKey(key, locale);
  return drug?.pretty_name ?? getDisplayLabel(locale, key);
}

const curatedAliases = aliasesData.substances as Record<string, AliasEntry>;

function upstreamAliases(key: string): unknown[] {
  const drug = mergedDrugs[key] ?? mergedDrugs[keyAlias[key] ?? ""];
  const more: unknown = drug?.properties?.aliases;
  return [...(drug?.aliases ?? []), ...(Array.isArray(more) ? more : [])];
}

/** Alternative names and slang to display, most recognisable first. */
export function getAliases(key: string, locale: Locale = "en"): string[] {
  return displayAliases(curatedAliases[key], upstreamAliases(key), getDisplayName(key, locale));
}

/** Displayed names plus the misspellings and vague terms only the search knows. */
export function getSearchAliases(key: string): string[] {
  const ext = getExtensionSubstance(key);
  const extra = ext?.searchOnlyAliases ?? [];
  const base = searchAliases(curatedAliases[key], upstreamAliases(key));
  return extra.length > 0 ? [...new Set([...base, ...extra])] : base;
}
