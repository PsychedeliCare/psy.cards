/** Short, localized durations: "5–15 min", "1–3 h", "1.5 h". */

export type TimingText = { value: string; unit: string };

const UNIT_LABEL: Record<string, string> = { seconds: "s", minutes: "min", hours: "h", days: "d" };

const number = (value: number, locale: string) =>
  new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value);

export const unitLabel = (unit: string) => UNIT_LABEL[unit] ?? unit;

/** A listed range. Minutes become hours when both ends are whole or half hours. */
export function formatTimingRange(input: { value: string; unit: string }, locale: string): TimingText {
  let numbers = [...input.value.matchAll(/\d+(?:\.\d+)?/g)].slice(0, 2).map((match) => Number(match[0]));
  let { unit } = input;
  if (!numbers.length) return { value: input.value, unit: unitLabel(unit) };
  if (unit === "minutes" && numbers.every((n) => n >= 60 && n % 30 === 0)) {
    numbers = numbers.map((n) => n / 60);
    unit = "hours";
  }
  return { value: numbers.map((n) => number(n, locale)).join("–"), unit: unitLabel(unit) };
}

/** An estimate, rounded so it doesn't look more precise than it is. */
export function formatApproxHours(hours: number, locale: string): TimingText {
  const minutes = hours * 60;
  if (minutes < 1) return { value: number(Math.max(1, Math.round(minutes * 6)) * 10, locale), unit: "s" };
  if (minutes < 10) return { value: number(Math.round(minutes), locale), unit: "min" };
  if (minutes < 55) return { value: number(Math.round(minutes / 5) * 5, locale), unit: "min" };
  return { value: number(Math.round(hours * 2) / 2, locale), unit: "h" };
}
