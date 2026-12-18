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

export function formatMoney(value: number, currency: string, locale: string): string {
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      maximumFractionDigits: value < 100 && !Number.isInteger(value) ? 2 : 0,
    }).format(value);
  } catch {
    return `${value} ${currency}`;
  }
}

/** A purity figure with its unit: "86 %", "174 mg", "79 µg", "14 % THC". */
export function formatPurity(value: number, unit: string, locale: string): string {
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: value < 10 ? 1 : 0 }).format(value);
  if (unit === "mg/tablet") return `${number} mg`;
  if (unit === "µg/dose") return `${number} µg`;
  return `${number} ${unit}`;
}
