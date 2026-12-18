/**
 * Tolerance estimate for LSD and psilocybin.
 *
 * The curve is the one public LSD tolerance calculators share:
 *
 *   extra  = lastDose × (a × days^b − 1)
 *   needed = planned + extra        feelsLike = planned − extra
 *
 * No derivation of it has been published, so the page labels it a community
 * estimate. The constants live in packages/shared/data/tools.json. LSD and
 * psilocybin are compared through LSD-equivalents; dried mushrooms are a
 * range because their psilocybin content varies.
 */

export type ToleranceKind = "lsd" | "psilocybin" | "mushrooms";

export type ToleranceConstants = {
  a: number;
  b: number;
  /** The curve is undefined at 0 days; the same day counts as this many. */
  minDays: number;
  lsdUgPerPsilocybinMg: number;
  mushroomPsilocybinMgPerG: { low: number; high: number };
};

export type Range = { low: number; high: number };

export const TOLERANCE_UNITS: Record<ToleranceKind, string> = { lsd: "µg", psilocybin: "mg", mushrooms: "g" };

/** Share of the last dose still counted against the next one; 0 once tolerance is gone. */
export function toleranceFactor(days: number, c: ToleranceConstants): number {
  const elapsed = Math.max(c.minDays, days);
  return Math.max(0, c.a * elapsed ** c.b - 1);
}

/** Days after which the curve reaches zero (about 12 with the shared constants). */
export function baselineDays(c: ToleranceConstants): number {
  return c.a ** (-1 / c.b);
}

/** An amount as LSD-equivalents in µg. */
function toLsd(kind: ToleranceKind, amount: number, c: ToleranceConstants): Range {
  if (kind === "lsd") return { low: amount, high: amount };
  if (kind === "psilocybin") {
    const ug = amount * c.lsdUgPerPsilocybinMg;
    return { low: ug, high: ug };
  }
  return {
    low: amount * c.mushroomPsilocybinMgPerG.low * c.lsdUgPerPsilocybinMg,
    high: amount * c.mushroomPsilocybinMgPerG.high * c.lsdUgPerPsilocybinMg,
  };
}

/** LSD-equivalents (µg) as an amount of `kind`. */
function fromLsd(kind: ToleranceKind, ug: Range, c: ToleranceConstants): Range {
  if (kind === "lsd") return ug;
  const mg = { low: ug.low / c.lsdUgPerPsilocybinMg, high: ug.high / c.lsdUgPerPsilocybinMg };
  if (kind === "psilocybin") return mg;
  // Stronger mushrooms need fewer grams, so the ends swap.
  return { low: mg.low / c.mushroomPsilocybinMgPerG.high, high: mg.high / c.mushroomPsilocybinMgPerG.low };
}

export type ToleranceInput = {
  last: { kind: ToleranceKind; amount: number };
  planned: { kind: ToleranceKind; amount: number };
  /** Days since the last dose. */
  days: number;
};

export type ToleranceEstimate = {
  factor: number;
  /** Days until the curve reaches zero; 0 when already there. */
  daysToBaseline: number;
  /** In the planned substance's unit. */
  extra: Range;
  feelsLike: Range;
  needed: Range;
  /** True when the two substances differ, or mushrooms make the result a range. */
  converted: boolean;
};

export function estimateTolerance(input: ToleranceInput, c: ToleranceConstants): ToleranceEstimate | undefined {
  const { last, planned, days } = input;
  const valid = (value: number) => Number.isFinite(value) && value > 0 && value <= 100_000;
  if (!valid(last.amount) || !valid(planned.amount) || !Number.isFinite(days) || days < 0) return undefined;

  const factor = toleranceFactor(days, c);
  const converted = last.kind !== planned.kind;
  // Same substance: the formula as published, in its own unit.
  const extra = converted
    ? (() => {
        const lsd = toLsd(last.kind, last.amount, c);
        return fromLsd(planned.kind, { low: lsd.low * factor, high: lsd.high * factor }, c);
      })()
    : { low: last.amount * factor, high: last.amount * factor };

  if (!Number.isFinite(extra.low) || !Number.isFinite(extra.high)) return undefined;

  return {
    factor,
    daysToBaseline: Math.max(0, baselineDays(c) - Math.max(c.minDays, days)),
    extra,
    feelsLike: {
      low: Math.max(0, planned.amount - extra.high),
      high: Math.max(0, planned.amount - extra.low),
    },
    needed: { low: planned.amount + extra.low, high: planned.amount + extra.high },
    converted,
  };
}

/** Rounds to what a person can measure: 5 µg, 1 mg, 0.1 g. */
export function roundAmount(kind: ToleranceKind, amount: number): number {
  if (kind === "lsd") return Math.round(amount / 5) * 5;
  if (kind === "psilocybin") return Math.round(amount);
  return Math.round(amount * 10) / 10;
}

/** Points of the curve for a chart: [day, factor] from `minDays` to baseline. */
export function toleranceCurve(c: ToleranceConstants, steps = 48): Array<[number, number]> {
  const end = baselineDays(c);
  return Array.from({ length: steps + 1 }, (_, index) => {
    const day = c.minDays + ((end - c.minDays) * index) / steps;
    return [day, toleranceFactor(day, c)];
  });
}
