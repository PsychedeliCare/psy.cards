/**
 * Price and purity snapshots, reform organisations and KnowDrugs links.
 *
 * - `packages/shared/data/prices.json`: what official monitoring recorded,
 *   per country. A snapshot with a date, never a live price.
 * - `packages/shared/data/advocacy.json`: organisations campaigning for drug
 *   policy reform, kept apart from help services.
 * - `packages/shared/data/knowdrugs.json`: page slugs on knowdrugs.app. Links
 *   only: nothing is fetched or copied from that site.
 */
import pricesFile from "../../../../packages/shared/data/prices.json";
import advocacyFile from "../../../../packages/shared/data/advocacy.json";
import knowdrugsFile from "../../../../packages/shared/data/knowdrugs.json";
import type { Locale } from "../i18n/locales";

export type Stats = {
  min?: number;
  max?: number;
  mean?: number;
  median?: number;
  mode?: number;
  typical?: number;
  iqrLow?: number;
  iqrHigh?: number;
};

export type PriceRow = {
  /** Card key, e.g. "cocaine". */
  substance: string;
  /** The product as the data names it, e.g. "cannabis resin". */
  product: string;
  unit: "g" | "tablet" | "dose";
  price?: Stats;
  purity?: Stats & { unit: string; n?: number; expressedAs?: string };
  year: number;
  period?: string;
  source: string;
};

export type PriceSource = {
  title: string;
  publisher: string;
  year: number;
  url: string;
  page?: string;
  licence?: string;
  /** How the figures were gathered: national-reports, user-survey, police-seizures, drug-checking. */
  basis?: string;
  note?: string;
};

type PricesFile = {
  asOf: string;
  caveat: { text: string; source: string };
  sources: Record<string, PriceSource>;
  countries: Record<string, { currency: string; items: PriceRow[] }>;
};

export type AdvocacyOrganisation = {
  id: string;
  name: string;
  /** ISO country code, or "EU" for Europe-wide. */
  country: string;
  url: string;
  focus: string[];
  description: Partial<Record<Locale, string>>;
};

type KnowDrugsFile = {
  base: string;
  locales: string[];
  fallbackLocale: string;
  paths: { substances: Record<string, string>; services: string };
  substances: Record<string, string>;
  substanceSlugs: Record<string, Record<string, string>>;
  services: Record<string, string>;
};

const prices = pricesFile as unknown as PricesFile;
const knowdrugs = knowdrugsFile as unknown as KnowDrugsFile;
const advocacy = (advocacyFile as unknown as { organisations: AdvocacyOrganisation[] }).organisations.map(
  ({ id, name, country, url, focus, description }) => ({ id, name, country, url, focus, description })
);

export const marketAsOf = prices.asOf;
export const marketCaveat = { text: prices.caveat.text, source: prices.sources[prices.caveat.source] };

export function marketCountryCodes(): string[] {
  return Object.keys(prices.countries);
}

export function marketCountry(code: string): { currency: string; items: PriceRow[] } | undefined {
  return prices.countries[code.toUpperCase()];
}

export function marketSource(id: string): PriceSource | undefined {
  return prices.sources[id];
}

/** Sources behind a set of rows, in first-use order. */
export function sourcesOf(rows: PriceRow[]): Array<PriceSource & { id: string }> {
  const ids = [...new Set(rows.map((row) => row.source))];
  return ids.flatMap((id) => (prices.sources[id] ? [{ id, ...prices.sources[id]! }] : []));
}

/** A product name as an i18n key: "heroin (brown)" → "heroinBrown". */
export function productKey(product: string): string {
  return product
    .replace(/[()]/g, "")
    .trim()
    .split(/\s+/)
    .map((word, index) => (index === 0 ? word.toLowerCase() : word[0]!.toUpperCase() + word.slice(1).toLowerCase()))
    .join("");
}

/** Reform organisations of a country, then the Europe-wide ones. */
export function advocacyFor(code: string): { local: AdvocacyOrganisation[]; europe: AdvocacyOrganisation[] } {
  const country = code.toUpperCase();
  return {
    local: advocacy.filter((org) => org.country === country),
    europe: advocacy.filter((org) => org.country === "EU"),
  };
}

export function advocacyCountries(): string[] {
  return [...new Set(advocacy.map((org) => org.country).filter((country) => country !== "EU"))];
}

/** The KnowDrugs edition for a site language: its fallback where it has none (Italian, Portuguese, Irish). */
export function knowdrugsLocale(locale: string): string {
  return knowdrugs.locales.includes(locale) ? locale : knowdrugs.fallbackLocale;
}

/** The substance's page on knowdrugs.app in the reader's language, if it has one. */
export function knowdrugsSubstanceUrl(key: string, locale: Locale): string | undefined {
  const slug = knowdrugs.substances[key];
  if (!slug) return undefined;
  const kd = knowdrugsLocale(locale);
  const path = knowdrugs.paths.substances[kd];
  if (!path) return undefined;
  return `${knowdrugs.base}/${kd}/${path}/${knowdrugs.substanceSlugs[kd]?.[key] ?? slug}`;
}

/** A service's KnowDrugs page per site language. */
export function knowdrugsServiceUrls(organisationId: string, locales: readonly Locale[]): Partial<Record<Locale, string>> | undefined {
  const slug = knowdrugs.services[organisationId];
  if (!slug) return undefined;
  return Object.fromEntries(
    locales.map((locale) => [locale, `${knowdrugs.base}/${knowdrugsLocale(locale)}/${knowdrugs.paths.services}/${slug}`])
  );
}
