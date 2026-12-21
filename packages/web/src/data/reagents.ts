/**
 * Colorimetric reagent test data for substance cards.
 *
 * Colors are representative hex values from public harm-reduction reagent
 * tables (ProtestKit, DanceSafe, Reagent Tests UK, TripSit). Expected colors
 * vary with salt form, purity, lighting, and sample size; reagent tests
 * cannot measure dose or detect every adulterant.
 */
import reagentData from "../../../../packages/shared/data/reagents.json";

export type ReagentId = keyof typeof reagentData.reagents;

export type ReagentColorKey =
  | "noReaction"
  | "purpleBlack"
  | "blueGreenBlack"
  | "blue"
  | "pinkPurple"
  | "yellowGreen"
  | "yellowBrown"
  | "brown"
  | "orangeRed"
  | "yellowOlive"
  | "orangeBlack"
  | "yellowRedBrown"
  | "yellowPurple"
  | "greenBlack"
  | "yellow"
  | "yellowPink"
  | "yellowOrange"
  | "greyBlack"
  | "orangeBrown"
  | "green"
  | "yellowRed"
  | "orange"
  | "purple"
  | "greenBlue"
  | "brownPurple";

export type TestStripId = "fentanyl" | "nitazene";

export type ReagentReaction = {
  reagent: ReagentId;
  label: string;
  role: string;
  colors: string[];
  colorKey: ReagentColorKey;
  none: boolean;
};

export type SubstanceReagentInfo = {
  reactions: ReagentReaction[];
  strips: TestStripId[];
  caveatKey?: string;
};

type RawReaction = {
  reagent: string;
  colors: string[];
  colorKey: string;
  none?: boolean;
};

type RawEntry = {
  reactions: RawReaction[];
  strips?: string[];
  caveatKey?: string;
};

const reagentMeta = reagentData.reagents as Record<string, { label: string; role: string }>;
const substanceMap = reagentData.substances as Record<string, RawEntry>;

export function getSubstanceReagents(substanceKey: string): SubstanceReagentInfo | undefined {
  const entry = substanceMap[substanceKey];
  if (!entry) return undefined;
  return {
    reactions: entry.reactions.map((r) => ({
      reagent: r.reagent as ReagentId,
      label: reagentMeta[r.reagent]?.label ?? r.reagent,
      role: reagentMeta[r.reagent]?.role ?? "confirm",
      colors: r.colors,
      colorKey: r.colorKey as ReagentColorKey,
      none: Boolean(r.none),
    })),
    strips: (entry.strips ?? []) as TestStripId[],
    caveatKey: entry.caveatKey,
  };
}

/** Build a CSS background string representing a single colour or A → B transition. */
export function reactionSwatchStyle(reaction: ReagentReaction): string | undefined {
  if (reaction.none || reaction.colors.length === 0) return undefined;
  if (reaction.colors.length === 1) return reaction.colors[0];
  return `linear-gradient(135deg, ${reaction.colors[0]} 0%, ${reaction.colors[0]} 38%, ${reaction.colors[1]} 62%, ${reaction.colors[1]} 100%)`;
}
