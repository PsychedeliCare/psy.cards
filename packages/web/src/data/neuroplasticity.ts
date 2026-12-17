/** What studies measured about neuroplasticity after a dose (shared/data/neuroplasticity.json). */
import plasticityData from "../../../../packages/shared/data/neuroplasticity.json";
import type { Locale } from "../i18n/locales";

const textModules = import.meta.glob<Record<string, string[]>>(
  "../../../../packages/shared/i18n/content/*/neuroplasticity.json",
  { eager: true, import: "default" }
);

export type PlasticitySpecies = "mouse" | "rat" | "ratCells" | "human";
export type PlasticitySource = { id: string; author: string; title: string; publication: string; url: string };
export type Plasticity = {
  /** Measured in animals only. `closedByDays` is null when nobody tested when it ends. */
  window: { species: "mouse" | "rat"; openDays: number; closedByDays: number | null; source: PlasticitySource } | null;
  findings: { species: PlasticitySpecies; text: string; source: PlasticitySource }[];
  review: PlasticitySource;
};

type RawSubstance = {
  window: { species: string; openDays: number; closedByDays: number | null; source: string } | null;
  findings: { species: string; source: string }[];
};

const sources = plasticityData.sources as Record<string, Omit<PlasticitySource, "id">>;
const substances = plasticityData.substances as Record<string, RawSubstance>;

function source(id: string): PlasticitySource {
  const entry = sources[id];
  if (!entry) throw new Error(`Unknown neuroplasticity source "${id}"`);
  return { id, ...entry };
}

function textsFor(locale: Locale): Record<string, string[]> {
  const suffix = `/i18n/content/${locale}/neuroplasticity.json`;
  return Object.entries(textModules).find(([path]) => path.endsWith(suffix))?.[1] ?? {};
}

export function getPlasticity(key: string, locale: Locale): Plasticity | undefined {
  const entry = substances[key];
  if (!entry) return undefined;
  const texts = textsFor(locale)[key];
  const fallback = textsFor("en")[key];
  return {
    window: entry.window && {
      ...entry.window,
      species: entry.window.species as "mouse" | "rat",
      source: source(entry.window.source),
    },
    findings: entry.findings.map((finding, index) => ({
      species: finding.species as PlasticitySpecies,
      text: texts?.[index] ?? fallback?.[index] ?? "",
      source: source(finding.source),
    })),
    review: source(plasticityData.reviewSource),
  };
}

/** "Nardou et al., 2023", from the first author and the year in the publication line. */
export function shortCitation({ author, publication }: PlasticitySource): string {
  const authors = author.split(", ");
  const surname = (name: string) => name.replace(/\s+[A-Z]+$/, "");
  const year = publication.match(/(\d{4})$/)?.[1];
  const names = authors.length === 2 && !author.endsWith("et al.")
    ? authors.map(surname).join(" & ")
    : `${surname(authors[0]!)} et al.`;
  return year ? `${names}, ${year}` : names;
}
