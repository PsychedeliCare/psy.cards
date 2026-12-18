/**
 * Where someone is on a substance's "effects over time" curve, given the time
 * of intake. The numbers come from the card's own timing (lib/effect-curve.ts),
 * so the clock never says more than the card does.
 */

/** Hours since intake, from `buildEffectTimeline`. */
export type ToolTiming = {
  /** Average come-up: when the peak starts. */
  onset: number;
  /** Our estimate of when the peak ends. */
  peakEnd: number;
  /** Average end of the main effects. */
  end: number;
  /** Latest listed end of the main effects. */
  endMax: number;
  /** Latest end of the after-effects. */
  afterEnd?: number;
};

export type ClockPhase = "onset" | "peak" | "comedown" | "after" | "done";

/** Substances without timing count as active for a day. */
export const FALLBACK_ACTIVE_HOURS = 24;

const HOUR = 3_600_000;

export function hoursSince(at: number, now = Date.now()): number {
  return (now - at) / HOUR;
}

export function phaseAt(hours: number, timing: ToolTiming): ClockPhase {
  if (hours < 0) return "onset";
  if (hours < timing.onset) return "onset";
  if (hours < timing.peakEnd) return "peak";
  if (hours < timing.endMax) return "comedown";
  if (timing.afterEnd !== undefined && hours < timing.afterEnd) return "after";
  return "done";
}

/**
 * How long an intake still matters for the clock and for combinations: the
 * main effects, plus after-effects for at most a day after intake. Some cards
 * list after-effects of several days (MDMA, benzodiazepines); a clock that
 * stayed on that long would stop being read.
 */
export function activeHours(timing: ToolTiming | undefined): number {
  if (!timing) return FALLBACK_ACTIVE_HOURS;
  return Math.max(timing.endMax, Math.min(timing.afterEnd ?? 0, FALLBACK_ACTIVE_HOURS));
}

export function isActive(at: number, timing: ToolTiming | undefined, now = Date.now()): boolean {
  const hours = hoursSince(at, now);
  return hours >= 0 && hours < activeHours(timing);
}

/** Main effects are still running (come-up, peak or comedown). */
export function isInMainEffects(at: number, timing: ToolTiming | undefined, now = Date.now()): boolean {
  if (!timing) return false;
  const hours = hoursSince(at, now);
  return hours >= 0 && hours < timing.endMax;
}

/** Share of the main effects that has passed, 0–1. */
export function progress(at: number, timing: ToolTiming, now = Date.now()): number {
  if (!(timing.endMax > 0)) return 1;
  return Math.min(1, Math.max(0, hoursSince(at, now) / timing.endMax));
}

/** "1 h 20" style parts for an elapsed time. */
export function elapsedParts(at: number, now = Date.now()): { hours: number; minutes: number } {
  const total = Math.max(0, Math.floor((now - at) / 60_000));
  return { hours: Math.floor(total / 60), minutes: total % 60 };
}

/** Two intakes whose active windows overlap: one was taken while the other still mattered. */
export function overlaps(
  aAt: number,
  aTiming: ToolTiming | undefined,
  bAt: number,
  bTiming: ToolTiming | undefined,
): boolean {
  return aAt < bAt + activeHours(bTiming) * HOUR && bAt < aAt + activeHours(aTiming) * HOUR;
}
