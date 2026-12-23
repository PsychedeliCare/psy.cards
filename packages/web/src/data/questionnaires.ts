/**
 * Structural metadata and multilingual copy loader for the Questionnaires
 * section (/questionnaires/meq-30 and /questionnaires/spsi).
 *
 * Copy lives in packages/shared/i18n/questionnaires/<locale>.json with an
 * automatic fallback overlay onto English so no raw key can ever leak.
 */
import type { Locale } from "../i18n/locales.ts";
import copyDe from "../../../shared/i18n/questionnaires/de.json" with { type: "json" };
import copyEn from "../../../shared/i18n/questionnaires/en.json" with { type: "json" };
import copyFr from "../../../shared/i18n/questionnaires/fr.json" with { type: "json" };
import copyIt from "../../../shared/i18n/questionnaires/it.json" with { type: "json" };
import copyEs from "../../../shared/i18n/questionnaires/es.json" with { type: "json" };
import copyPt from "../../../shared/i18n/questionnaires/pt.json" with { type: "json" };
import copyPl from "../../../shared/i18n/questionnaires/pl.json" with { type: "json" };
import copyGa from "../../../shared/i18n/questionnaires/ga.json" with { type: "json" };

export type QuestionnairesCopy = typeof copyEn;
export type QuestionnaireId = "meq30" | "spsi";
export type QuestionnaireSlug = "meq-30" | "spsi";

export type MeqSubscaleId = "mystical" | "positiveMood" | "transcendence" | "ineffability";
export type SpsiDomainId = "somatic" | "cognitive" | "affective" | "reality" | "perceptual";

export type QuestionnaireMeta = {
  id: QuestionnaireId;
  slug: QuestionnaireSlug;
  path: string;
  hue: string;
  icon: string;
  storageKey: string;
  totalItems: number;
};

export const MEQ30_STORAGE_KEY = "psy.cards:questionnaire:meq30:v1";
export const SPSI_STORAGE_KEY = "psy.cards:questionnaire:spsi:v1";

export const questionnaires: QuestionnaireMeta[] = [
  {
    id: "meq30",
    slug: "meq-30",
    path: "/questionnaires/meq-30",
    hue: "group-psychedelic",
    icon: "ph:sparkle-fill",
    storageKey: MEQ30_STORAGE_KEY,
    totalItems: 30,
  },
  {
    id: "spsi",
    slug: "spsi",
    path: "/questionnaires/spsi",
    hue: "group-dissociative",
    icon: "ph:clipboard-text-fill",
    storageKey: SPSI_STORAGE_KEY,
    totalItems: 32,
  },
];

export const questionnaireBySlug = new Map<QuestionnaireSlug, QuestionnaireMeta>(
  questionnaires.map((q) => [q.slug, q]),
);

/* ---------- MEQ-30 Structure (Barrett, Johnson & Griffiths, 2015) ---------- */

export type MeqSubscaleDef = {
  id: MeqSubscaleId;
  hue: string;
  icon: string;
  items: readonly number[];
};

export const MEQ_SUBSCALES: readonly MeqSubscaleDef[] = [
  {
    id: "mystical",
    hue: "group-psychedelic",
    icon: "ph:planet-duotone",
    items: [4, 5, 6, 9, 14, 15, 16, 18, 20, 21, 23, 24, 25, 26, 28],
  },
  {
    id: "positiveMood",
    hue: "group-empathogen",
    icon: "ph:sun-horizon-duotone",
    items: [2, 8, 12, 17, 27, 30],
  },
  {
    id: "transcendence",
    hue: "group-dissociative",
    icon: "ph:hourglass-low-duotone",
    items: [1, 7, 11, 13, 19, 22],
  },
  {
    id: "ineffability",
    hue: "group-opioid",
    icon: "ph:waveform-duotone",
    items: [3, 10, 29],
  },
] as const;

export const MEQ_SCALE_VALUES = [0, 1, 2, 3, 4, 5] as const;
export type MeqRating = (typeof MEQ_SCALE_VALUES)[number];

export type MeqItemDef = {
  number: number;
  subscale: MeqSubscaleId;
  hue: string;
};

const subscaleByItem = new Map<number, { subscale: MeqSubscaleId; hue: string }>();
for (const sub of MEQ_SUBSCALES) {
  for (const itemNum of sub.items) {
    subscaleByItem.set(itemNum, { subscale: sub.id, hue: sub.hue });
  }
}

export const MEQ_ITEMS: readonly MeqItemDef[] = Array.from({ length: 30 }, (_, index) => {
  const number = index + 1;
  const found = subscaleByItem.get(number);
  if (!found) throw new Error(`MEQ-30 item ${number} missing subscale assignment`);
  return { number, subscale: found.subscale, hue: found.hue };
});

/* ---------- SPSI Structure (Calder & Hasler, 2024 — Version 1.0) ---------- */

export type SpsiDomainDef = {
  id: SpsiDomainId;
  hue: string;
  icon: string;
  items: readonly number[];
};

export const SPSI_DOMAINS: readonly SpsiDomainDef[] = [
  {
    id: "somatic",
    hue: "group-stimulant",
    icon: "ph:heartbeat-duotone",
    items: [1, 2, 3, 4, 5, 6, 7, 8, 9],
  },
  {
    id: "cognitive",
    hue: "group-dissociative",
    icon: "ph:brain-duotone",
    items: [10, 11, 12, 13],
  },
  {
    id: "affective",
    hue: "group-depressant",
    icon: "ph:cloud-rain-duotone",
    items: [14, 15, 16, 17, 18, 19, 20],
  },
  {
    id: "reality",
    hue: "group-opioid",
    icon: "ph:compass-duotone",
    items: [21, 22, 23, 24, 25],
  },
  {
    id: "perceptual",
    hue: "group-cannabinoid",
    icon: "ph:eye-duotone",
    items: [26, 27, 28, 29, 30, 31, 32],
  },
] as const;

export const SPSI_CUSTOM_ITEM_NUMBERS = [33, 34, 35] as const;
export const SPSI_SEVERITY_VALUES = [1, 2, 3] as const;
export const SPSI_IMPACT_VALUES = [-2, -1, 0, 1, 2] as const;
export const SPSI_CAUSALITY_VALUES = [0, 1, 2, 3, 4] as const;
export const SPSI_TOLERABILITY_VALUES = ["good", "moderate", "poor"] as const;

export type SpsiSeverity = (typeof SPSI_SEVERITY_VALUES)[number];
export type SpsiImpact = (typeof SPSI_IMPACT_VALUES)[number];
export type SpsiCausality = (typeof SPSI_CAUSALITY_VALUES)[number];
export type SpsiTolerability = (typeof SPSI_TOLERABILITY_VALUES)[number];

export type SpsiItemDef = {
  number: number;
  domain: SpsiDomainId;
  hue: string;
  /** Item 29 ("substance effects returned without taking again") marks "During" as N/A on the official SPSI form. */
  allowDuring: boolean;
  /** Item 20 assesses suicidal ideation; endorsing it surfaces an immediate non-intrusive support link. */
  sensitiveSupport: boolean;
};

const domainByItem = new Map<number, { domain: SpsiDomainId; hue: string }>();
for (const dom of SPSI_DOMAINS) {
  for (const itemNum of dom.items) {
    domainByItem.set(itemNum, { domain: dom.id, hue: dom.hue });
  }
}

export const SPSI_ITEMS: readonly SpsiItemDef[] = Array.from({ length: 32 }, (_, index) => {
  const number = index + 1;
  const found = domainByItem.get(number);
  if (!found) throw new Error(`SPSI item ${number} missing domain assignment`);
  return {
    number,
    domain: found.domain,
    hue: found.hue,
    allowDuring: number !== 29,
    sensitiveSupport: number === 20,
  };
});

/* ---------- Copy Loader ---------- */

const STRUCTURAL_KEYS = new Set(["url"]);

function overlay(base: unknown, over: unknown): unknown {
  if (Array.isArray(base)) {
    return Array.isArray(over) && over.length === base.length
      ? base.map((item, index) => overlay(item, over[index]))
      : base;
  }
  if (base && typeof base === "object") {
    const translated =
      over && typeof over === "object" && !Array.isArray(over) ? (over as Record<string, unknown>) : {};
    return Object.fromEntries(
      Object.entries(base as Record<string, unknown>).map(([key, value]) => [
        key,
        STRUCTURAL_KEYS.has(key) ? value : overlay(value, translated[key]),
      ]),
    );
  }
  return typeof over === typeof base && over !== "" ? over : base;
}

const byLocale: Record<Locale, unknown> = {
  en: copyEn,
  fr: copyFr,
  de: copyDe,
  it: copyIt,
  es: copyEs,
  pt: copyPt,
  pl: copyPl,
  ga: copyGa,
};

const cache = new Map<Locale, QuestionnairesCopy>();

export function getQuestionnairesCopy(locale: Locale): QuestionnairesCopy {
  let copy = cache.get(locale);
  if (!copy) {
    copy = locale === "en" ? copyEn : (overlay(copyEn, byLocale[locale]) as QuestionnairesCopy);
    cache.set(locale, copy);
  }
  return copy;
}

export function fillTemplate(template: string, vars: Record<string, string | number>): string {
  return Object.entries(vars).reduce(
    (result, [name, value]) => result.replaceAll(`{${name}}`, String(value)),
    template,
  );
}
