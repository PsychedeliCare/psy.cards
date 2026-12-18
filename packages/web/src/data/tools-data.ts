/**
 * What the tools need to know about each substance, taken from the cards:
 * name, primary dose levels, timing and spacing. Served as
 * `/data/tools/<locale>.json` (pages/data/tools) so the logbook, the dose
 * clock and the calculators never restate a number the card doesn't show.
 */
import { getColumns } from "./config";
import { getCardData } from "./harm-reduction";
import { buildEffectTimeline } from "../lib/effect-curve";
import type { DoseLevel } from "../lib/dose-chart";
import type { ToolTiming } from "../lib/tools/dose-phase";
import type { Locale } from "../i18n/locales";

export type ToolSubstance = {
  key: string;
  slug: string;
  label: string;
  group: string;
  /** Unit and route of the card's primary dose scale. */
  unit?: string;
  route?: string;
  /** Compound whose doses stand in for a class, e.g. "2C-B" for 2C-x. */
  reference?: string;
  /** Start and end of each dose level; an open-ended level ends with `null`. */
  levels?: Partial<Record<DoseLevel, [number, number | null]>>;
  timing?: ToolTiming;
  spacing?: { pattern: string; unit: "week" | "month" };
};

export type ToolsData = { locale: Locale; substances: ToolSubstance[] };

const round = (value: number) => Math.round(value * 100) / 100;

const cache = new Map<Locale, ToolsData>();

export function getToolsData(locale: Locale): ToolsData {
  const cached = cache.get(locale);
  if (cached) return cached;

  const substances = getColumns(locale).map((column): ToolSubstance => {
    const card = getCardData(column.key, locale);
    const primary = card.primary?.chartable ? card.primary : undefined;
    const timeline = buildEffectTimeline(card.timing);
    const levels: ToolSubstance["levels"] = {};
    for (const segment of primary?.segments ?? []) {
      levels[segment.level] = [segment.start, segment.openEnd ? null : segment.end];
    }
    return {
      key: column.key,
      slug: column.slug,
      label: column.label,
      group: column.group,
      ...(primary ? { unit: primary.unit, route: primary.route, levels } : {}),
      ...(card.referenceName && primary ? { reference: card.referenceName } : {}),
      ...(timeline
        ? {
            timing: {
              onset: round(timeline.peak.start),
              peakEnd: round(timeline.peak.end),
              end: round(timeline.end.avg),
              endMax: round(timeline.end.max),
              ...(timeline.afterEnd !== undefined ? { afterEnd: round(timeline.afterEnd) } : {}),
            },
          }
        : {}),
      ...(card.spacing.pattern && card.spacing.unit
        ? { spacing: { pattern: card.spacing.pattern, unit: card.spacing.unit } }
        : {}),
    };
  });

  const data: ToolsData = { locale, substances };
  cache.set(locale, data);
  return data;
}
