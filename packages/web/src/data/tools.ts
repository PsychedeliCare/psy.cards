/**
 * The mini-apps of the Tools section (`/tools/<slug>`).
 *
 * A slug must never equal a card detail slug (`DETAIL_SLUGS` in
 * lib/card-routes.ts): the worker and the service worker map
 * `/<anything>/<detail>` to a substance page. scripts/tools-registry.test.mjs
 * enforces it.
 */

export type ToolId =
  | "sos"
  | "logbook"
  | "calm"
  | "buddy"
  | "tolerance"
  | "powder"
  | "mushrooms"
  | "market"
  | "prompts";

export type Tool = {
  id: ToolId;
  slug: string;
  /** Phosphor icon name, without the `ph:` prefix. */
  icon: string;
  /** Class that sets `--hue` (see global.css). */
  hue: string;
  /** Tools whose copy states safety guidance and awaits expert review. */
  unreviewed: boolean;
};

export const tools: Tool[] = [
  { id: "sos", slug: "sos", icon: "siren-fill", hue: "status-dangerous", unreviewed: true },
  { id: "logbook", slug: "logbook", icon: "notebook-fill", hue: "group-dissociative", unreviewed: false },
  { id: "calm", slug: "calm", icon: "wind-bold", hue: "group-depressant", unreviewed: true },
  { id: "buddy", slug: "buddy", icon: "qr-code-bold", hue: "group-empathogen", unreviewed: false },
  { id: "tolerance", slug: "tolerance", icon: "hourglass-medium-fill", hue: "group-psychedelic", unreviewed: true },
  { id: "powder", slug: "powder", icon: "scales-fill", hue: "group-stimulant", unreviewed: true },
  { id: "mushrooms", slug: "mushrooms", icon: "plant-fill", hue: "group-psychedelic", unreviewed: true },
  { id: "market", slug: "market", icon: "shopping-cart-simple-fill", hue: "group-cannabinoid", unreviewed: false },
  { id: "prompts", slug: "prompts", icon: "cards-three-fill", hue: "group-opioid", unreviewed: false },
];

export const toolBySlug = new Map(tools.map((tool) => [tool.slug, tool]));

export function toolPath(slug?: string): string {
  return slug ? `/tools/${slug}` : "/tools";
}
