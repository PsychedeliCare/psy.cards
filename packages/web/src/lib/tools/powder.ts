/**
 * Arithmetic of the powder tools: how far off a scale is, dosing by volume,
 * and how large a given weight of powder looks at different bulk densities.
 * Constants (coin masses, densities, card size) come from
 * packages/shared/data/tools.json.
 */

export type ScaleCheck = {
  /** Reading minus true mass, in mg; positive when the scale reads high. */
  offsetMg: number;
  percent: number;
};

export function checkScale(officialG: number, readingG: number): ScaleCheck | undefined {
  if (!(officialG > 0) || !(readingG >= 0) || !Number.isFinite(readingG)) return undefined;
  const offsetMg = (readingG - officialG) * 1000;
  return { offsetMg, percent: (offsetMg / (officialG * 1000)) * 100 };
}

/** What a displayed dose could really be if the scale were off by `offsetMg` either way. */
export function doseBounds(doseMg: number, offsetMg: number): { low: number; high: number } {
  const size = Math.abs(offsetMg);
  return { low: Math.max(0, doseMg - size), high: doseMg + size };
}

/** mg per ml of a solution. */
export function concentration(totalMg: number, liquidMl: number): number | undefined {
  if (!(totalMg > 0) || !(liquidMl > 0) || !Number.isFinite(totalMg) || !Number.isFinite(liquidMl)) return undefined;
  const result = totalMg / liquidMl;
  return Number.isFinite(result) ? result : undefined;
}

/** ml to measure for a dose. */
export function volumeFor(doseMg: number, mgPerMl: number): number | undefined {
  if (!(doseMg > 0) || !(mgPerMl > 0) || !Number.isFinite(doseMg) || !Number.isFinite(mgPerMl)) return undefined;
  const result = doseMg / mgPerMl;
  return Number.isFinite(result) ? result : undefined;
}

/**
 * Diameter in mm of a flat disc of powder `heightMm` thick.
 * 1 g/cm³ is 1 mg/mm³, so the volume in mm³ is mass ÷ density.
 */
export function discDiameterMm(massMg: number, densityGPerCm3: number, heightMm: number): number {
  if (!(massMg > 0) || !(densityGPerCm3 > 0) || !(heightMm > 0)) return 0;
  const volume = massMg / densityGPerCm3;
  return 2 * Math.sqrt(volume / (Math.PI * heightMm));
}
