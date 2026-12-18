/**
 * Constants of the Tools section and where each comes from
 * (`packages/shared/data/tools.json`). Nothing here is typed into a
 * component: a number without a source does not ship.
 */
import data from "../../../../packages/shared/data/tools.json";
import type { ToolId } from "./tools";

export type ToolSource = { title: string; url?: string; note?: string };

type Coin = { id: string; currency: "CHF" | "EUR"; label: string; massG: number; source: string };

export type ToolConstants = {
  asOf: string;
  sources: Record<string, ToolSource>;
  pages: Record<ToolId, string[]>;
  sos: { compressionsPerMinute: { low: number; high: number }; sources: string[] };
  tolerance: {
    a: number;
    b: number;
    minDays: number;
    curveSources: string[];
    lsdUgPerPsilocybinMg: number;
    equivalenceSource: string;
    mushroomPsilocybinMgPerG: { low: number; high: number; source: string };
    /** What the human studies found, in days without use. */
    studies: { largelyGoneDays: number; goneDays: { low: number; high: number }; sources: string[] };
    sources: string[];
  };
  powder: {
    card: { widthMm: number; heightMm: number; source: string };
    coins: Coin[];
    bulkDensityGPerCm3: { fluffy: number; medium: number; dense: number; source: string };
    discHeightMm: number;
    volumetricBelowMg: number;
    volumetricSources: string[];
    sources: string[];
  };
  calm: {
    breathing: { inhaleSeconds: number; exhaleSeconds: number; minutes: number; source: string };
    sources: string[];
  };
};

export const toolConstants = data as unknown as ToolConstants;

/** Sources listed under a tool, in the order tools.json gives. */
export function toolSources(tool: ToolId): ToolSource[] {
  return (toolConstants.pages[tool] ?? []).flatMap((id) => {
    const source = toolConstants.sources[id];
    return source ? [source] : [];
  });
}
