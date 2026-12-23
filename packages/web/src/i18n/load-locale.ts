import type { Locale } from "./locales";
import { mergeDrugLabels } from "./merge";

import enUi from "../../../../packages/shared/i18n/ui/en.json";
import frUi from "../../../../packages/shared/i18n/ui/fr.json";
import deUi from "../../../../packages/shared/i18n/ui/de.json";
import itUi from "../../../../packages/shared/i18n/ui/it.json";
import esUi from "../../../../packages/shared/i18n/ui/es.json";
import ptUi from "../../../../packages/shared/i18n/ui/pt.json";
import plUi from "../../../../packages/shared/i18n/ui/pl.json";
import gaUi from "../../../../packages/shared/i18n/ui/ga.json";

import enTripsit from "../../../../drugs/translations/en.json";
import frTripsit from "../../../../drugs/translations/fr.json";
import deTripsit from "../../../../drugs/translations/de.json";
import itTripsit from "../../../../drugs/translations/it.json";
// TripSit has no Portuguese and its Spanish needs corrections: ours are in i18n/tripsit.
import esTripsit from "../../../../packages/shared/i18n/tripsit/es.json";
import ptTripsit from "../../../../packages/shared/i18n/tripsit/pt.json";
import plTripsit from "../../../../packages/shared/i18n/tripsit/pl.json";
import gaTripsit from "../../../../packages/shared/i18n/tripsit/ga.json";

import enDrugLabels from "../../../../packages/shared/i18n/content/en/drug-labels.json";
import frDrugLabels from "../../../../packages/shared/i18n/content/fr/drug-labels.json";
import deDrugLabels from "../../../../packages/shared/i18n/content/de/drug-labels.json";
import itDrugLabels from "../../../../packages/shared/i18n/content/it/drug-labels.json";
import esDrugLabels from "../../../../packages/shared/i18n/content/es/drug-labels.json";
import ptDrugLabels from "../../../../packages/shared/i18n/content/pt/drug-labels.json";
import plDrugLabels from "../../../../packages/shared/i18n/content/pl/drug-labels.json";
import gaDrugLabels from "../../../../packages/shared/i18n/content/ga/drug-labels.json";

import enComboNotes from "../../../../packages/shared/i18n/content/en/combo-notes.json";
import frComboNotes from "../../../../packages/shared/i18n/content/fr/combo-notes.json";
import deComboNotes from "../../../../packages/shared/i18n/content/de/combo-notes.json";
import itComboNotes from "../../../../packages/shared/i18n/content/it/combo-notes.json";
import esComboNotes from "../../../../packages/shared/i18n/content/es/combo-notes.json";
import ptComboNotes from "../../../../packages/shared/i18n/content/pt/combo-notes.json";
import plComboNotes from "../../../../packages/shared/i18n/content/pl/combo-notes.json";
import gaComboNotes from "../../../../packages/shared/i18n/content/ga/combo-notes.json";

import enStatusDefs from "../../../../packages/shared/i18n/content/en/status-definitions.json";
import frStatusDefs from "../../../../packages/shared/i18n/content/fr/status-definitions.json";
import deStatusDefs from "../../../../packages/shared/i18n/content/de/status-definitions.json";
import itStatusDefs from "../../../../packages/shared/i18n/content/it/status-definitions.json";
import esStatusDefs from "../../../../packages/shared/i18n/content/es/status-definitions.json";
import ptStatusDefs from "../../../../packages/shared/i18n/content/pt/status-definitions.json";
import plStatusDefs from "../../../../packages/shared/i18n/content/pl/status-definitions.json";
import gaStatusDefs from "../../../../packages/shared/i18n/content/ga/status-definitions.json";

import enClassDesc from "../../../../packages/shared/i18n/content/en/class-descriptions.json";
import frClassDesc from "../../../../packages/shared/i18n/content/fr/class-descriptions.json";
import deClassDesc from "../../../../packages/shared/i18n/content/de/class-descriptions.json";
import itClassDesc from "../../../../packages/shared/i18n/content/it/class-descriptions.json";
import esClassDesc from "../../../../packages/shared/i18n/content/es/class-descriptions.json";
import ptClassDesc from "../../../../packages/shared/i18n/content/pt/class-descriptions.json";
import plClassDesc from "../../../../packages/shared/i18n/content/pl/class-descriptions.json";
import gaClassDesc from "../../../../packages/shared/i18n/content/ga/class-descriptions.json";

import type { UiMessages } from "./ui";

export type TripsitTranslation = {
  title: string;
  app: string;
  support: string;
  drugs: Record<string, string>;
  interactions: Record<string, string>;
};

export type OverlayEntry = {
  _source?: string;
  text: string;
};

export type LocaleBundle = {
  locale: Locale;
  ui: UiMessages;
  tripsit: TripsitTranslation;
  drugLabels: Record<string, string>;
  comboNotes: Record<string, OverlayEntry>;
  statusDefinitions: Record<string, OverlayEntry>;
  classDescriptions: Record<string, OverlayEntry>;
  drugOverlays: Record<string, Record<string, unknown>>;
};

const uiByLocale: Record<Locale, UiMessages> = {
  en: enUi,
  fr: frUi,
  de: deUi,
  it: itUi,
  es: esUi,
  pt: ptUi,
  pl: plUi,
  ga: gaUi,
};

const tripsitByLocale: Record<Locale, TripsitTranslation> = {
  en: enTripsit,
  fr: frTripsit,
  de: deTripsit,
  it: itTripsit,
  es: esTripsit,
  pt: ptTripsit,
  pl: plTripsit,
  ga: gaTripsit,
};

const drugLabelsAugment: Record<Locale, Record<string, string>> = {
  en: enDrugLabels,
  fr: frDrugLabels,
  de: deDrugLabels,
  it: itDrugLabels,
  es: esDrugLabels,
  pt: ptDrugLabels,
  pl: plDrugLabels,
  ga: gaDrugLabels,
};

const comboNotesByLocale = {
  en: enComboNotes,
  fr: frComboNotes,
  de: deComboNotes,
  it: itComboNotes,
  es: esComboNotes,
  pt: ptComboNotes,
  pl: plComboNotes,
  ga: gaComboNotes,
} as Record<Locale, Record<string, OverlayEntry>>;

const statusDefsByLocale = {
  en: enStatusDefs,
  fr: frStatusDefs,
  de: deStatusDefs,
  it: itStatusDefs,
  es: esStatusDefs,
  pt: ptStatusDefs,
  pl: plStatusDefs,
  ga: gaStatusDefs,
} as Record<Locale, Record<string, OverlayEntry>>;

const classDescByLocale = {
  en: enClassDesc,
  fr: frClassDesc,
  de: deClassDesc,
  it: itClassDesc,
  es: esClassDesc,
  pt: ptClassDesc,
  pl: plClassDesc,
  ga: gaClassDesc,
} as Record<Locale, Record<string, OverlayEntry>>;

const drugOverlayModules = import.meta.glob<Record<string, unknown>>(
  "../../../../packages/shared/i18n/content/*/drugs/*.json",
  { eager: true, import: "default" }
);

const extDrugOverlayModules = import.meta.glob<Record<string, unknown>>(
  "../../../../packages/shared/i18n/extensions/*/drugs/*.json",
  { eager: true, import: "default" }
);

const extDrugLabelModules = import.meta.glob<Record<string, string>>(
  "../../../../packages/shared/i18n/extensions/*/drug-labels.json",
  { eager: true, import: "default" }
);

const extSpecialDrugLabelModules = import.meta.glob<Record<string, string>>(
  "../../../../packages/shared/i18n/extensions/*/special-drug-labels.json",
  { eager: true, import: "default" }
);

const extComboNoteModules = import.meta.glob<Record<string, OverlayEntry>>(
  "../../../../packages/shared/i18n/extensions/*/combo-notes.json",
  { eager: true, import: "default" }
);

const extClassDescModules = import.meta.glob<Record<string, OverlayEntry>>(
  "../../../../packages/shared/i18n/extensions/*/class-descriptions.json",
  { eager: true, import: "default" }
);

const extSpecialClassDescModules = import.meta.glob<Record<string, OverlayEntry>>(
  "../../../../packages/shared/i18n/extensions/*/special-class-descriptions.json",
  { eager: true, import: "default" }
);

function findLocaleGlob<T>(
  modules: Record<string, T>,
  suffix: string
): T | undefined {
  const match = Object.entries(modules).find(([path]) => path.endsWith(suffix));
  return match?.[1];
}

function drugFileKeyToMatrixKey(filename: string): string {
  return filename.replace(/\.json$/, "").replace(/__/g, "/");
}

function loadDrugOverlays(locale: Locale): Record<string, Record<string, unknown>> {
  // Vite rewrites glob keys to the shortest relative path, so match the
  // stable suffix rather than the literal pattern prefix.
  const overlays: Record<string, Record<string, unknown>> = {};

  const coreSuffix = `/i18n/content/${locale}/drugs/`;
  for (const [path, mod] of Object.entries(drugOverlayModules)) {
    const at = path.indexOf(coreSuffix);
    if (at === -1) continue;
    const filename = path.slice(at + coreSuffix.length);
    const key = drugFileKeyToMatrixKey(filename);
    overlays[key] = mod;
  }

  const extSuffix = `/i18n/extensions/${locale}/drugs/`;
  for (const [path, mod] of Object.entries(extDrugOverlayModules)) {
    const at = path.indexOf(extSuffix);
    if (at === -1) continue;
    const filename = path.slice(at + extSuffix.length);
    const key = drugFileKeyToMatrixKey(filename);
    overlays[key] = { ...(overlays[key] ?? {}), ...mod };
  }

  return overlays;
}

const drugOverlaysCache = new Map<Locale, Record<string, Record<string, unknown>>>();
const mergedComboNotesCache = new Map<Locale, Record<string, OverlayEntry>>();
const mergedClassDescCache = new Map<Locale, Record<string, OverlayEntry>>();
const localeBundleCache = new Map<Locale, LocaleBundle>();

export function getDrugOverlays(locale: Locale): Record<string, Record<string, unknown>> {
  if (!drugOverlaysCache.has(locale)) {
    drugOverlaysCache.set(locale, loadDrugOverlays(locale));
  }
  return drugOverlaysCache.get(locale)!;
}

function getMergedComboNotes(locale: Locale): Record<string, OverlayEntry> {
  if (!mergedComboNotesCache.has(locale)) {
    const ext = findLocaleGlob(
      extComboNoteModules,
      `/i18n/extensions/${locale}/combo-notes.json`
    );
    mergedComboNotesCache.set(
      locale,
      ext ? { ...comboNotesByLocale[locale], ...ext } : comboNotesByLocale[locale]
    );
  }
  return mergedComboNotesCache.get(locale)!;
}

function getMergedClassDescriptions(locale: Locale): Record<string, OverlayEntry> {
  if (!mergedClassDescCache.has(locale)) {
    const ext = findLocaleGlob(
      extClassDescModules,
      `/i18n/extensions/${locale}/class-descriptions.json`
    );
    const special = findLocaleGlob(
      extSpecialClassDescModules,
      `/i18n/extensions/${locale}/special-class-descriptions.json`
    );
    mergedClassDescCache.set(locale, {
      ...classDescByLocale[locale],
      ...(ext ?? {}),
      ...(special ?? {}),
    });
  }
  return mergedClassDescCache.get(locale)!;
}

export function getLocaleBundle(locale: Locale): LocaleBundle {
  if (!localeBundleCache.has(locale)) {
    const tripsit = tripsitByLocale[locale];
    const extDrugLabels = findLocaleGlob(
      extDrugLabelModules,
      `/i18n/extensions/${locale}/drug-labels.json`
    );
    const extSpecialDrugLabels = findLocaleGlob(
      extSpecialDrugLabelModules,
      `/i18n/extensions/${locale}/special-drug-labels.json`
    );
    const drugLabels = mergeDrugLabels(tripsit.drugs, {
      ...drugLabelsAugment[locale],
      ...(extDrugLabels ?? {}),
      ...(extSpecialDrugLabels ?? {}),
    });

    localeBundleCache.set(locale, {
      locale,
      ui: uiByLocale[locale],
      tripsit,
      drugLabels,
      comboNotes: getMergedComboNotes(locale),
      statusDefinitions: statusDefsByLocale[locale],
      classDescriptions: getMergedClassDescriptions(locale),
      drugOverlays: getDrugOverlays(locale),
    });
  }
  return localeBundleCache.get(locale)!;
}

export function getUiMessages(locale: Locale): UiMessages {
  return uiByLocale[locale];
}

export function getComboNote(locale: Locale, pairKey: string): string | undefined {
  const entry = getMergedComboNotes(locale)[pairKey];
  return entry?.text;
}

export function getStatusDefinition(locale: Locale, statusKey: string): string | undefined {
  return statusDefsByLocale[locale][statusKey]?.text;
}

export function getClassDescription(locale: Locale, key: string): string | undefined {
  return getMergedClassDescriptions(locale)[key]?.text;
}

export function getInteractionLabel(locale: Locale, normalizedStatus: string): string | undefined {
  return tripsitByLocale[locale].interactions[normalizedStatus];
}

export function getDrugLabel(locale: Locale, key: string): string | undefined {
  const bundle = getLocaleBundle(locale);
  return bundle.drugLabels[key];
}
