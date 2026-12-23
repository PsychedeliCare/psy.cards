/**
 * Shared client-side routing helpers for nested substance card URLs:
 *
 *   /<substance>
 *   /<substance>/<detail>                  (e.g. /lsd/effects, /lsd/ld50, /lsd/body)
 *   /<substance>/effects/<effect-id>       (e.g. /lsd/effects/acuity-enhancement)
 *
 * Also supports locale prefixes (/fr, /de, /it) and /burning-mountain prefixes.
 * SSR and OpenGraph always serve the top-level /<substance> card.
 */

export const DETAIL_SLUGS = [
  "about",
  "body",
  "doses",
  "ld50",
  "spacing",
  "timeline",
  "effects",
  "prepare",
  "combinations",
  "dependence",
  "help",
  "emergency",
  "legal",
] as const;

export type DetailSlug = (typeof DETAIL_SLUGS)[number];

const DETAIL_SLUG_SET = new Set<string>(DETAIL_SLUGS);
const LOCALES = new Set(["fr", "de", "it", "es", "pt", "pl", "ga"]);
const BURNING_MOUNTAIN = "burning-mountain";

const RESERVED_SEGMENTS = new Set([
  "_astro",
  "about",
  "admin",
  "assets",
  "cache",
  "card",
  "combo-data",
  "combos",
  "compare",
  "data",
  "extras",
  "fontshare",
  "guides",
  "improvements",
  "logo",
  "preview",
  "print",
  "print-cards",
  "questionnaires",
  "sources",
  "substances",
  "tools",
  "vision",
  "wheel",
]);

export type ParsedCardRoute = {
  /** Leading prefix before the substance slug, e.g. "", "/fr", "/burning-mountain", "/fr/burning-mountain". */
  prefix: string;
  /** Substance URL slug, e.g. "lsd", "ghb-gbl". */
  substanceSlug: string;
  /** Base path for the substance itself, e.g. "/lsd", "/fr/lsd". */
  substancePath: string;
  /** Optional Level-1 detail card slug, e.g. "effects", "ld50", "body". */
  detailSlug?: DetailSlug;
  /** Optional Level-2 subjective experience slug (when detailSlug === "effects"). */
  effectId?: string;
};

export function isSafeSlug(slug: string): boolean {
  return /^[a-z0-9-]+(?:~[a-z0-9-]+)?$/.test(slug);
}

export function isDetailSlug(segment: string): segment is DetailSlug {
  return DETAIL_SLUG_SET.has(segment);
}

export function parseCardRoute(pathname: string): ParsedCardRoute | null {
  const segments = pathname.split("/").filter(Boolean);
  if (segments.length === 0) return null;

  let index = 0;
  const prefixParts: string[] = [];

  if (LOCALES.has(segments[index]!)) {
    prefixParts.push(segments[index]!);
    index += 1;
  }

  if (segments[index] === BURNING_MOUNTAIN) {
    prefixParts.push(segments[index]!);
    index += 1;
  }

  const rest = segments.slice(index);
  if (rest.length === 0 || rest.length > 3) return null;

  const substanceSlug = rest[0]!;
  if (
    !substanceSlug ||
    substanceSlug.includes(".") ||
    RESERVED_SEGMENTS.has(substanceSlug) ||
    LOCALES.has(substanceSlug) ||
    !isSafeSlug(substanceSlug)
  ) {
    return null;
  }

  const prefix = prefixParts.length > 0 ? `/${prefixParts.join("/")}` : "";
  const substancePath = `${prefix}/${substanceSlug}`;

  if (rest.length === 1) {
    return { prefix, substanceSlug, substancePath };
  }

  const detail = rest[1]!;
  if (!isDetailSlug(detail)) return null;

  if (rest.length === 2) {
    return { prefix, substanceSlug, substancePath, detailSlug: detail };
  }

  // Only /effects/<effect-id> has a third level.
  if (detail !== "effects") return null;
  const effectId = rest[2]!;
  if (!effectId || effectId.includes(".") || !/^[a-z0-9-]+$/.test(effectId)) return null;

  return {
    prefix,
    substanceSlug,
    substancePath,
    detailSlug: detail,
    effectId,
  };
}

export function buildCardRoute(
  substancePath: string,
  detailSlug?: DetailSlug,
  effectId?: string,
): string {
  const cleanBase = substancePath.length > 1 ? substancePath.replace(/\/+$/, "") : substancePath;
  if (!detailSlug) return cleanBase;
  if (detailSlug === "effects" && effectId) {
    return `${cleanBase}/${detailSlug}/${encodeURIComponent(effectId)}`;
  }
  return `${cleanBase}/${detailSlug}`;
}
