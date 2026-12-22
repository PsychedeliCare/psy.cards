/**
 * Everything a two-sided substance card needs, resolved at build time:
 * TripSit dosing/timing for the most common route, authored harm reduction
 * content (localized, falling back to English per field) and the sourced
 * ratings (acute toxicity margin, dependence, spacing).
 */
import comboPriority from "../../../../packages/shared/data/combo-priority.json";
import hrData from "../../../../packages/shared/data/harm-reduction.json";
import {
  TRIPSIT_REVIEW_META,
  isSpecialCardExtension,
  resolveExtensionSources,
  type CardGroupOrKind,
  type CardKind,
  type ReviewMeta,
} from "../../../../packages/shared/lib/extension-types";
import type { Duration } from "../../../../drugs/types/tripsit";
import { buildDoseCharts, type DoseRouteChart } from "../lib/dose-chart";
import type { Locale } from "../i18n/locales";
import { localePath } from "../i18n/locales";
import { getCardEntryByKey, getColumns, sortPair } from "./config";
import { getInteraction } from "./combos";
import type { IconName, StatusKey } from "./definitions";
import { getDrugByKey } from "./drugs";
import {
  getExtensionSources,
  getExtensionSubstance,
  getExtensionSubstances,
  getSubstanceReviewMeta,
} from "./extensions";
import { getAftercare, getAftercareSourceRegistry, type AftercareItem } from "./aftercare";
import { getPlasticity, type Plasticity } from "./neuroplasticity";
import { pairSlug } from "./slug";

const contentModules = import.meta.glob<Record<string, SubstanceContent>>(
  "../../../../packages/shared/i18n/content/*/harm-reduction.json",
  { eager: true, import: "default" }
);

const extContentModules = import.meta.glob<Record<string, SubstanceContent>>(
  "../../../../packages/shared/i18n/extensions/*/harm-reduction.json",
  { eager: true, import: "default" }
);

const specialExtContentModules = import.meta.glob<Record<string, SubstanceContent>>(
  "../../../../packages/shared/i18n/extensions/*/special-harm-reduction.json",
  { eager: true, import: "default" }
);

export type RiskItem = { icon: string; title: string; text: string };
export type EffectItem = { icon: string; label: string };
export type BreakdownRow = { label: string; value: string };
export type ContraindicationItem = {
  label: string;
  statusKey?: "dangerous" | "serotoninsyndrome" | "unsafe";
  targetSlug?: string;
  note?: string;
};
export type ContraindicationsBlock = {
  avoid: ContraindicationItem[];
  caution?: string[];
  note?: string;
};

export type SubstanceContent = {
  /** The one thing to know before anything else: shown first on the card. */
  key?: string;
  /** Structured rows replacing single-substance mg charts on mixtures or non-psychoactive preparations. */
  breakdown?: BreakdownRow[];
  dose?: string;
  prepare?: string;
  marginNote?: string;
  spacing?: { value: string; label: string; text: string };
  dependence?: string;
  risks?: RiskItem[];
  effects?: EffectItem[];
  overdose?: { signs: string[]; actions: string[] };
  /** High-risk interactions & medical contraindications for non-matrix special cards. */
  contraindications?: ContraindicationsBlock;
};

export type SourceId = string;
export type Source = { author: string; title: string; publication?: string; url?: string };

export type Margin = {
  ratio: number;
  source: SourceId;
  extrapolated?: boolean;
  atLeast?: boolean;
  compound?: string;
};

export type Personal =
  | { kind: "mgPerKg"; male: number; female: number; source: SourceId }
  | { kind: "perKgChart" }
  | { kind: "referenceWeight"; weightKg: number }
  | { kind: "caffeine"; singleMgPerKg: number; singleMaxMg: number; dailyMg: number; source: SourceId }
  | { kind: "bac"; gramsPerUnit: number; rMale: number; rFemale: number; limitPermille: number; source: SourceId };

type SubstanceData = {
  doseFrom?: string | null;
  primaryRoute: string | null;
  margin: Margin | null;
  marginDanger?: boolean;
  dependence: { level: number; nutt?: number; nuttDrug?: string; editorial?: boolean };
  spacing: { pattern?: string; unit?: "week" | "month" };
  personal?: Personal;
  sourceIds?: string[];
};

export type GableRow = {
  name: string;
  key?: string;
  route: string;
  ratio: number;
  extrapolated?: boolean;
  atLeast?: boolean;
};

export type TimingValue = { value: string; unit: string };

export type AvoidCombo = {
  key: string;
  label: string;
  href: string;
  slug: string;
  statusKey: StatusKey;
  statusLabel: string;
  icon: IconName;
  review: ReviewMeta;
};

export type CardData = {
  key: string;
  group: CardGroupOrKind | "unknown";
  cardKind: CardKind;
  excludeFromMatrix: boolean;
  review: ReviewMeta;
  content: SubstanceContent;
  primary?: DoseRouteChart;
  otherRoutes: DoseRouteChart[];
  /** Name of the compound whose dosing stands in for a drug class. */
  referenceName?: string;
  doseNote?: string;
  timing: { onset?: TimingValue; duration?: TimingValue; after?: TimingValue };
  /** Only for substances studied directly. */
  plasticity?: Plasticity;
  /** Peer-reviewed aftercare and recovery guidance shown in Test & prepare. */
  aftercare: AftercareItem[];
  margin: Margin | null;
  marginDanger: boolean;
  dependence: SubstanceData["dependence"];
  spacing: SubstanceData["spacing"];
  personal?: Personal;
  avoid: AvoidCombo[];
  /** Pairs rated "caution": listed compactly under the ones to avoid. */
  caution: AvoidCombo[];
  gable: GableRow[];
  sources: Array<Source & { id: string }>;
};

const allSources: Record<string, Source> = {
  ...(hrData.sources as Record<string, Source>),
};
for (const [id, src] of Object.entries(getExtensionSources())) {
  allSources[id] = {
    author: src.author,
    title: src.title,
    publication: src.publication ?? (src.year ? String(src.year) : undefined),
    url: src.url ?? (src.doi ? `https://doi.org/${src.doi.replace(/^https?:\/\/doi\.org\//i, "")}` : undefined),
  };
}
for (const [id, src] of Object.entries(getAftercareSourceRegistry())) {
  if (!allSources[id]) {
    allSources[id] = {
      author: src.author,
      title: src.title,
      publication: src.publication,
      url: src.url,
    };
  }
}

const substances: Record<string, SubstanceData> = {
  ...(hrData.substances as Record<string, SubstanceData>),
};
for (const ext of getExtensionSubstances()) {
  if (ext.harmReduction) {
    substances[ext.key] = ext.harmReduction as SubstanceData;
  }
}

const AVOID_STATUSES: StatusKey[] = ["dangerous", "serotoninsyndrome", "unsafe"];

/** Within a severity, the substances people most often have around come first. */
function comboRank(key: string): number {
  const index = comboPriority.indexOf(key);
  return index === -1 ? comboPriority.length : index;
}

function contentFor(locale: Locale): Record<string, SubstanceContent> {
  // Vite shortens glob keys to relative paths; match on the stable suffix.
  const coreSuffix = `/i18n/content/${locale}/harm-reduction.json`;
  const coreMatch = Object.entries(contentModules).find(([path]) => path.endsWith(coreSuffix));
  const extSuffix = `/i18n/extensions/${locale}/harm-reduction.json`;
  const extMatch = Object.entries(extContentModules).find(([path]) => path.endsWith(extSuffix));
  const specialSuffix = `/i18n/extensions/${locale}/special-harm-reduction.json`;
  const specialMatch = Object.entries(specialExtContentModules).find(([path]) => path.endsWith(specialSuffix));
  return { ...(coreMatch?.[1] ?? {}), ...(extMatch?.[1] ?? {}), ...(specialMatch?.[1] ?? {}) };
}

/** Locale text wins field by field; anything untranslated falls back to English. */
function mergeContent(base: SubstanceContent = {}, overlay: SubstanceContent = {}): SubstanceContent {
  return {
    ...base,
    ...overlay,
    breakdown: overlay.breakdown ?? base.breakdown,
    spacing: overlay.spacing ? { ...base.spacing!, ...overlay.spacing } : base.spacing,
    overdose: overlay.overdose ? { ...base.overdose!, ...overlay.overdose } : base.overdose,
    risks: base.risks?.map((risk, index) => ({ ...risk, ...overlay.risks?.[index], icon: risk.icon })),
    effects: base.effects?.map((effect, index) => ({ ...effect, ...overlay.effects?.[index], icon: effect.icon })),
    contraindications: overlay.contraindications
      ? {
          ...base.contraindications,
          ...overlay.contraindications,
          avoid: base.contraindications?.avoid?.map((item, idx) => ({
            ...item,
            ...overlay.contraindications?.avoid?.[idx],
            statusKey: item.statusKey,
            targetSlug: item.targetSlug,
          })) ?? overlay.contraindications.avoid,
        }
      : base.contraindications,
  };
}

function routeKey(route: string): string {
  return route.toLowerCase().replace(/[^a-z]/g, "");
}

function pickTiming(duration: Duration | undefined, route: string | null): TimingValue | undefined {
  if (!duration) return undefined;
  const entries = Object.entries(duration).filter(
    (entry): entry is [string, string] => entry[0] !== "_unit" && typeof entry[1] === "string" && Boolean(entry[1])
  );
  if (!entries.length) return undefined;
  const wanted = route ? routeKey(route) : "";
  const match =
    entries.find(([key]) => routeKey(key) === wanted) ??
    entries.find(([key]) => key === "value") ??
    entries[0]!;
  return { value: match[1].replace(/-/g, "–"), unit: duration._unit };
}

export function getHarmReductionSource(id: string): Source | undefined {
  return allSources[id];
}

export function getCardData(key: string, locale: Locale): CardData {
  const data = substances[key];
  if (!data) throw new Error(`Missing harm reduction data for "${key}"`);
  const content = mergeContent(contentFor("en")[key], locale === "en" ? undefined : contentFor(locale)[key]);
  const ext = getExtensionSubstance(key);
  const review = getSubstanceReviewMeta(key);

  const ownDrug = getDrugByKey(key, locale);
  const doseDrug = data.doseFrom === undefined ? ownDrug : data.doseFrom ? getDrugByKey(data.doseFrom, locale) : undefined;
  const charts = doseDrug?.formatted_dose ? buildDoseCharts(doseDrug.formatted_dose) : [];
  const wanted = data.primaryRoute ? routeKey(data.primaryRoute) : "";
  const primary =
    charts.find((chart) => routeKey(chart.route) === wanted) ??
    charts.find((chart) => chart.chartable) ??
    charts[0];
  const timingDrug = ownDrug?.formatted_duration ? ownDrug : doseDrug;
  const timingRoute = primary?.route ?? data.primaryRoute;

  const cardEntry = getCardEntryByKey(locale, key);
  const excludeFromMatrix = isSpecialCardExtension(ext) || Boolean(cardEntry?.excludeFromMatrix);
  const cardKind: CardKind = ext?.cardKind ?? cardEntry?.cardKind ?? "substance";
  const comboRoute = localePath(locale, "/combos");
  const combos = excludeFromMatrix
    ? []
    : getColumns(locale)
        .filter((other) => other.key !== key)
        .flatMap((other): AvoidCombo[] => {
          const { definition, review: comboReview } = getInteraction(key, other.key, locale);
          if (![...AVOID_STATUSES, "caution"].includes(definition.statusKey)) return [];
          const [a, b] = sortPair(locale, key, other.key);
          const slug = pairSlug(a, b);
          return [{
            key: other.key,
            label: other.label,
            slug,
            href: `${comboRoute}?combo=${slug}`,
            statusKey: definition.statusKey,
            statusLabel: definition.label,
            icon: definition.icon,
            review: comboReview,
          }];
        })
        .sort(
          (a, b) =>
            AVOID_STATUSES.indexOf(a.statusKey) - AVOID_STATUSES.indexOf(b.statusKey) ||
            comboRank(a.key) - comboRank(b.key)
        );
  const avoid = combos.filter((combo) => combo.statusKey !== "caution");
  const caution = combos.filter((combo) => combo.statusKey === "caution");

  const aftercare = getAftercare(key, locale);

  const sourceIds = new Set<string>(review.origin === "tripsit" ? ["tripsit"] : []);
  if (data.margin?.source) sourceIds.add(data.margin.source);
  else if (data.margin || data.marginDanger) sourceIds.add("gable2004");
  if (data.dependence.nutt !== undefined) sourceIds.add("nutt2007");
  if (data.personal && "source" in data.personal) sourceIds.add(data.personal.source);
  if (key === "alcohol") sourceIds.add("ukcmo2016");
  if (key === "caffeine") sourceIds.add("efsa2015");
  for (const id of data.sourceIds ?? []) sourceIds.add(id);
  for (const item of aftercare) {
    for (const src of item.sources) sourceIds.add(src.id);
  }

  const seenTitles = new Set<string>();
  const resolvedSources: Array<Source & { id: string }> = [];
  for (const id of sourceIds) {
    const source = getHarmReductionSource(id);
    if (!source || seenTitles.has(source.title)) continue;
    seenTitles.add(source.title);
    resolvedSources.push({ id, ...source });
  }

  if (ext?.sources?.length) {
    for (const [idx, citation] of resolveExtensionSources(
      { sources: ext.sources },
      getExtensionSources()
    ).entries()) {
      if (seenTitles.has(citation.title)) continue;
      seenTitles.add(citation.title);
      resolvedSources.push({
        id: `${ext.key}-src-${idx + 1}`,
        author: citation.author,
        title: citation.title,
        publication: citation.publication ?? (citation.year ? String(citation.year) : undefined),
        url: citation.url || undefined,
      });
    }
  }

  return {
    key,
    group: cardEntry?.group ?? ext?.group ?? "unknown",
    cardKind,
    excludeFromMatrix,
    review: review ?? TRIPSIT_REVIEW_META,
    content,
    primary,
    otherRoutes: charts.filter((chart) => chart !== primary),
    referenceName: data.doseFrom && doseDrug ? doseDrug.pretty_name : undefined,
    doseNote: doseDrug?.dose_note?.replace(/^\s*note:\s*/i, "").trim() || undefined,
    timing: {
      onset: pickTiming(timingDrug?.formatted_onset, timingRoute),
      duration: pickTiming(timingDrug?.formatted_duration, timingRoute),
      after: pickTiming(timingDrug?.formatted_aftereffects, timingRoute),
    },
    plasticity: getPlasticity(key, locale),
    aftercare,
    margin: data.margin,
    marginDanger: Boolean(data.marginDanger),
    dependence: data.dependence,
    spacing: data.spacing,
    personal: data.personal,
    avoid,
    caution,
    gable: (hrData.gable2004 as GableRow[]).map((row) =>
      row.name === "Isobutyl nitrite" && !row.key && substances["poppers"]
        ? { ...row, key: "poppers" }
        : row
    ),
    sources: resolvedSources,
  };
}
