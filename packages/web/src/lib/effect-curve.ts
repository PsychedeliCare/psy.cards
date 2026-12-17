/**
 * The "effects over time" model: an intensity curve sampled as rounded bars
 * (come-up → peak → comedown → after).
 *
 * - `buildEffectCurve` (card, print) compresses the after-effects into a short
 *   tail, so long ones (MDMA: up to 72 h) don't squash the main experience.
 * - `buildEffectTimeline` (expanded view) keeps real time along its whole
 *   width, so it can be read against a clock.
 */

export type Phase = "onset" | "peak" | "comedown" | "after";

export type TimingInput = { value: string; unit: string } | undefined;
export type Timing = { onset?: TimingInput; duration?: TimingInput; after?: TimingInput };

type Range = { min: number; max: number; avg: number };

export type EffectCurve = {
  bars: { phase: Phase; height: number }[];
  /** Phase spans in % of the chart width. */
  phases: { phase: Phase; start: number; end: number }[];
};

/** All times are hours since intake. */
export type EffectTimeline = EffectCurve & {
  /** Time covered by the chart. */
  span: number;
  /** The after-effects can outlast the chart. */
  continues: boolean;
  onset?: Range;
  /** When the main effects end. */
  end: Range;
  /** Average start and end of the peak; its end is our estimate from the curve. */
  peak: { start: number; end: number };
  /** Latest end of the after-effects. */
  afterEnd?: number;
};

const UNIT_HOURS: Record<string, number> = { seconds: 1 / 3600, minutes: 1 / 60, hours: 1, days: 24 };
const MAIN_BARS = 26;
const AFTER_BARS = 6;
const TIMELINE_BARS = 64;
/** How much of the after-effects the timeline shows, as a share of the main effects. */
const AFTER_SHARE = 0.8;

export function rangeHours(input: TimingInput): Range | undefined {
  if (!input) return undefined;
  const numbers = [...input.value.matchAll(/\d+(?:\.\d+)?/g)].map((match) => Number(match[0]));
  if (!numbers.length) return undefined;
  const scale = UNIT_HOURS[input.unit] ?? 1;
  const min = numbers[0]! * scale;
  const max = (numbers[1] ?? numbers[0]!) * scale;
  return { min, max, avg: (min + max) / 2 };
}

const smooth = (x: number) => x * x * (3 - 2 * x);

function buildModel(timing: Timing) {
  const duration = rangeHours(timing.duration);
  if (!duration) return undefined;
  // TripSit durations count from dosing; keep the come-up within the first 40%.
  const end = duration.avg;
  const onset = Math.min(rangeHours(timing.onset)?.avg ?? 0, end * 0.4);
  const peakEnd = onset + (end - onset) * 0.45;

  const intensity = (t: number) => {
    if (t < onset) return 0.12 + 0.88 * smooth(t / onset);
    if (t < peakEnd) return 1 - 0.06 * Math.sin(((t - onset) / (peakEnd - onset)) * Math.PI);
    return 0.2 + 0.8 * (1 - smooth((t - peakEnd) / (end - peakEnd)));
  };
  const phaseAt = (t: number): Phase => (t < onset ? "onset" : t < peakEnd ? "peak" : t < end ? "comedown" : "after");
  return { duration, onset, peakEnd, end, after: rangeHours(timing.after), intensity, phaseAt };
}

export function buildEffectCurve(timing: Timing): EffectCurve | undefined {
  const model = buildModel(timing);
  if (!model) return undefined;
  const { onset, peakEnd, end, after, intensity, phaseAt } = model;

  const afterBars = (after?.avg ?? 0) > 0 ? AFTER_BARS : 0;
  const total = MAIN_BARS + afterBars;
  const bars: EffectCurve["bars"] = [];
  for (let i = 0; i < MAIN_BARS; i++) {
    const t = ((i + 0.5) / MAIN_BARS) * end;
    bars.push({ phase: phaseAt(t), height: Math.max(0.1, intensity(t)) });
  }
  for (let i = 0; i < afterBars; i++) {
    bars.push({ phase: "after", height: 0.17 * (1 - ((i + 0.5) / afterBars) * 0.6) });
  }

  const main = (MAIN_BARS / total) * 100;
  const at = (hours: number) => (hours / end) * main;
  const phases: EffectCurve["phases"] = [
    { phase: "onset" as Phase, start: 0, end: at(onset) },
    { phase: "peak" as Phase, start: at(onset), end: at(peakEnd) },
    { phase: "comedown" as Phase, start: at(peakEnd), end: main },
    ...(afterBars ? [{ phase: "after" as Phase, start: main, end: 100 }] : []),
  ].filter((phase) => phase.end - phase.start > 0.5);
  return { bars, phases };
}

export function buildEffectTimeline(timing: Timing): EffectTimeline | undefined {
  const model = buildModel(timing);
  if (!model) return undefined;
  const { duration, onset, peakEnd, end, after, intensity, phaseAt } = model;

  const afterMax = after?.max ?? 0;
  // Always reach the longest listed duration.
  const span = Math.max(duration.max, end + Math.min(afterMax, end * AFTER_SHARE));
  const tail = Math.max(span, end + afterMax) - end;

  const bars: EffectCurve["bars"] = [];
  for (let i = 0; i < TIMELINE_BARS; i++) {
    const t = ((i + 0.5) / TIMELINE_BARS) * span;
    const height = t < end ? intensity(t) : 0.2 - 0.14 * ((t - end) / tail);
    bars.push({ phase: phaseAt(t), height });
  }

  const at = (hours: number) => (hours / span) * 100;
  const phases: EffectCurve["phases"] = [
    { phase: "onset" as Phase, start: 0, end: at(onset) },
    { phase: "peak" as Phase, start: at(onset), end: at(peakEnd) },
    { phase: "comedown" as Phase, start: at(peakEnd), end: at(end) },
    { phase: "after" as Phase, start: at(end), end: 100 },
  ].filter((phase) => phase.end - phase.start > 0.5);

  return {
    bars,
    phases,
    span,
    continues: end + afterMax > span + 1e-6,
    onset: rangeHours(timing.onset),
    end: duration,
    peak: { start: onset, end: peakEnd },
    afterEnd: after ? duration.max + after.max : undefined,
  };
}
