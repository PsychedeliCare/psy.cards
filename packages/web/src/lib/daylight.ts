/**
 * Daylight along a stretch of time: a sky colour for every height of the sun,
 * and the sunrises and sunsets in between. Pure functions: the sun's position
 * is passed in, so nothing here depends on the browser.
 */

export type SunEvent = { type: "sunrise" | "sunset"; time: number };

/** The sun's height above the horizon, in degrees, at a time in ms. */
export type SunAltitude = (time: number) => number;

/** Dark enough all the way that white marks stay readable on top. */
const SKY: [altitude: number, rgb: [number, number, number]][] = [
  [-18, [13, 17, 38]],
  [-12, [24, 28, 66]],
  [-7, [58, 45, 104]],
  [-3, [128, 62, 112]],
  [0, [186, 82, 78]],
  [4, [190, 112, 62]],
  [10, [98, 122, 150]],
  [22, [52, 112, 170]],
];
/** Sunrise and sunset: the sun's upper edge on the horizon, with refraction. */
const HORIZON = -0.833;

export function skyColor(altitude: number): string {
  const next = SKY.findIndex(([limit]) => altitude < limit);
  if (next === 0) return `rgb(${SKY[0]![1].join(" ")})`;
  if (next === -1) return `rgb(${SKY.at(-1)![1].join(" ")})`;
  const [fromAltitude, from] = SKY[next - 1]!;
  const [toAltitude, to] = SKY[next]!;
  const share = (altitude - fromAltitude) / (toAltitude - fromAltitude);
  return `rgb(${from.map((channel, i) => Math.round(channel + (to[i]! - channel) * share)).join(" ")})`;
}

export function skyGradient(start: number, end: number, altitude: SunAltitude): string {
  // Twilight lasts about half an hour: sample well below that on long charts.
  const steps = Math.min(240, Math.max(12, Math.ceil((end - start) / (12 * 60_000))));
  const stops = Array.from({ length: steps + 1 }, (_, i) => {
    const share = i / steps;
    return `${skyColor(altitude(start + (end - start) * share))} ${(share * 100).toFixed(2)}%`;
  });
  return `linear-gradient(90deg, ${stops.join(", ")})`;
}

/** Finds each crossing of the horizon, to the minute. None in polar day or night. */
export function sunEvents(start: number, end: number, altitude: SunAltitude): SunEvent[] {
  const step = 10 * 60_000;
  const above = (time: number) => altitude(time) > HORIZON;
  const events: SunEvent[] = [];
  for (let from = start; from < end; from += step) {
    let low = from;
    let high = Math.min(from + step, end);
    const wasAbove = above(low);
    if (above(high) === wasAbove) continue;
    while (high - low > 30_000) {
      const middle = (low + high) / 2;
      if (above(middle) === wasAbove) low = middle;
      else high = middle;
    }
    events.push({ type: wasAbove ? "sunset" : "sunrise", time: high });
  }
  return events;
}

const MINUTE = 60_000;
const TICK_STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 180, 240, 360, 720, 1440].map((minutes) => minutes * MINUTE);

/** Round clock times between start and end, at most `max` of them. */
export function clockTicks(start: number, end: number, offsetMs: number, max: number): number[] {
  const step = TICK_STEPS.find((candidate) => (end - start) / candidate <= max) ?? TICK_STEPS.at(-1)!;
  const ticks: number[] = [];
  for (let time = Math.ceil((start + offsetMs) / step) * step - offsetMs; time <= end; time += step) ticks.push(time);
  return ticks;
}
