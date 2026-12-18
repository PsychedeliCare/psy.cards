/**
 * Wording of a price or purity statistic. The data gives whatever the source
 * gave (a mean, a median, a "typical" value, a range); this picks the main
 * figure and never computes one.
 */

export type StatValues = {
  min?: number;
  max?: number;
  mean?: number;
  median?: number;
  mode?: number;
  typical?: number;
};

export type StatKind = "mean" | "median" | "typical" | "mode";

/** The figure to lead with, and what kind of statistic it is. */
export function mainStat(stats: StatValues | undefined): { kind: StatKind; value: number } | undefined {
  if (!stats) return undefined;
  for (const kind of ["mean", "typical", "median", "mode"] as const) {
    const value = stats[kind];
    if (typeof value === "number" && Number.isFinite(value)) return { kind, value };
  }
  return undefined;
}

export function statRange(stats: StatValues | undefined): { min: number; max: number } | undefined {
  if (!stats || typeof stats.min !== "number" || typeof stats.max !== "number") return undefined;
  return { min: stats.min, max: stats.max };
}

export type DisplayStat =
  | { mode: "point"; kind: StatKind; value: number }
  | { mode: "range"; min: number; max: number }
  | { mode: "max"; max: number };

/** Picks a headline statistic: point statistic first, else min–max range, else upper bound. */
export function displayStat(stats: StatValues | undefined): DisplayStat | undefined {
  const main = mainStat(stats);
  if (main) return { mode: "point", ...main };
  const range = statRange(stats);
  if (range) return { mode: "range", ...range };
  if (stats && typeof stats.max === "number" && Number.isFinite(stats.max)) {
    return { mode: "max", max: stats.max };
  }
  return undefined;
}

export function formatMoney(value: number, currency: string, locale: string, decimals?: number): string {
  const maximumFractionDigits = decimals ?? (value < 100 && !Number.isInteger(value) ? 2 : 0);
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      minimumFractionDigits: maximumFractionDigits,
      maximumFractionDigits,
    }).format(value);
  } catch {
    return `${value} ${currency}`;
  }
}

export function formatMoneyRange(min: number, max: number, currency: string, locale: string): string {
  const needsCents = (min < 100 || max < 100) && (!Number.isInteger(min) || !Number.isInteger(max));
  const decimals = needsCents ? 2 : 0;
  return `${formatMoney(min, currency, locale, decimals)}–${formatMoney(max, currency, locale, decimals)}`;
}

/** A purity figure with its unit: "86 %", "174 mg", "79 µg", "14 % THC". */
export function formatPurity(value: number, unit: string, locale: string): string {
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: value < 10 ? 1 : 0 }).format(value);
  if (unit === "mg/tablet") return `${number} mg`;
  if (unit === "µg/dose") return `${number} µg`;
  return `${number} ${unit}`;
}
