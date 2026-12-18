/**
 * Pure arithmetic for the fresh ↔ dried mushroom converter and strain
 * potency comparisons. Constants live in packages/shared/data/tools.json.
 */

export type DryFractionRange = {
  typical: number;
  low: number;
  high: number;
};

export type WeightRange = {
  typical: number;
  low: number;
  high: number;
};

export type StrainPotency = {
  multiplier: { low: number; high: number };
  psilocybinMgPerG: { low: number; high: number };
};

export type MushroomEquivalent = {
  psilocybinMg: { low: number; high: number };
  cubensisEquivG: { low: number; high: number };
};

export type MushroomDoseBand = "below" | "light" | "common" | "strong";

export type MushroomDoseLevels = Partial<
  Record<"threshold" | "light" | "common" | "strong" | "heavy", [number, number | null]>
>;

const MAX_GRAMS = 100_000;

function validPositive(value: number): boolean {
  return Number.isFinite(value) && value > 0 && value <= MAX_GRAMS;
}

/** Converts fresh mushroom weight (g) to dried weight (g) and its water-content range. */
export function freshToDried(freshG: number, dryFraction: DryFractionRange): WeightRange | undefined {
  if (!validPositive(freshG)) return undefined;
  return {
    typical: freshG * dryFraction.typical,
    low: freshG * dryFraction.low,
    high: freshG * dryFraction.high,
  };
}

/** Converts dried mushroom weight (g) to fresh weight (g) and its water-content range. */
export function driedToFresh(driedG: number, dryFraction: DryFractionRange): WeightRange | undefined {
  if (!validPositive(driedG)) return undefined;
  return {
    typical: driedG / dryFraction.typical,
    low: driedG / dryFraction.high,
    high: driedG / dryFraction.low,
  };
}

/** Estimated psilocybin (mg) and equivalent standard P. cubensis (dried g) for a dried amount. */
export function psilocybinEquivalent(driedG: number, strain: StrainPotency): MushroomEquivalent | undefined {
  if (!validPositive(driedG)) return undefined;
  return {
    psilocybinMg: {
      low: driedG * strain.psilocybinMgPerG.low,
      high: driedG * strain.psilocybinMgPerG.high,
    },
    cubensisEquivG: {
      low: driedG * strain.multiplier.low,
      high: driedG * strain.multiplier.high,
    },
  };
}

/** Compares a single standard-cubensis equivalent gram amount against card dose levels. */
export function mushroomDoseBand(grams: number, levels?: MushroomDoseLevels): MushroomDoseBand {
  if (!Number.isFinite(grams) || grams <= 0) return "below";
  const lightStart = levels?.light?.[0] ?? 0.5;
  const commonStart = levels?.common?.[0] ?? 1.5;
  const strongStart = levels?.strong?.[0] ?? 3.5;
  if (grams >= strongStart) return "strong";
  if (grams >= commonStart) return "common";
  if (grams >= lightStart) return "light";
  return "below";
}

/** Dose band span for a cubensis-equivalent range `[lowG, highG]`. */
export function mushroomDoseBands(
  lowG: number,
  highG: number,
  levels?: MushroomDoseLevels,
): { low: MushroomDoseBand; high: MushroomDoseBand } {
  return {
    low: mushroomDoseBand(lowG, levels),
    high: mushroomDoseBand(highG, levels),
  };
}
