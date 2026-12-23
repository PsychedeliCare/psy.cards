/**
 * Guesses which page a visitor wanted from an address that doesn't exist
 * (views/NotFoundPage.astro). No dependencies: runs in the browser and in
 * scripts/suggest-routes.test.mjs.
 *
 * Substance names a letter apart can be very different substances, so this
 * only ever ranks suggestions. Nothing may redirect on its result.
 */
import { DETAIL_SLUGS } from "./card-routes.ts";

export type Destination = {
  id: string;
  /** Path without the language prefix, e.g. `/tools/calm`. Its parent counts as context. */
  path: string;
  href: string;
  /** Names that may be misspelt: slug and labels in every language. */
  names: string[];
  /** Street names and synonyms; short ones (E, K, ice…) only match exactly. */
  aliases?: string[];
  /** Substance cards have detail pages (`/lsd/effects`). */
  card?: boolean;
  /** Substances of the combo chart, in its order. */
  pairSlug?: string;
};

export type Suggestion = {
  id: string;
  href: string;
  score: number;
  /** The two substances, when `id` is "combo". */
  pair?: [string, string];
};

const THRESHOLD = 0.6;
/** Weaker guesses are noise next to a much better one. */
const MAX_GAP = 0.25;
const PAIR_THRESHOLD = 0.75;
const LANGUAGE_SEGMENT = /^[a-z]{2}(?:-[a-z]{2})?$/;
const LOCALES = new Set(["en", "fr", "de", "it", "es", "pt", "pl", "ga"]);
const PAIR_WORDS = /-(?:and|with|vs|x|et|avec|und|mit|e|con|y|com|i|z|agus|le)-/;

/** `Crystal Méth.html` → `crystal-meth`. `~` and `+` survive as pair separators. */
export function normalizeSegment(value: string): string {
  let text = value;
  try {
    text = decodeURIComponent(value);
  } catch {
    // A stray % in the address: match what is there.
  }
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\.(?:html?|php|aspx?)$/, "")
    .replace(/ł/g, "l")
    .replace(/ß/g, "ss")
    .replace(/[+&~]/g, "~")
    .replace(/[^a-z0-9~]+/g, "-")
    .replace(/-*~-*/g, "~")
    .replace(/^[-~]+|[-~]+$/g, "");
}

const squash = (value: string): string => normalizeSegment(value).replace(/[-~]/g, "");

/** Edit distance where swapping two neighbouring letters is a single, cheaper slip. */
function distance(a: string, b: string): number {
  const rows = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) rows[0]![j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1];
      let best = Math.min(rows[i - 1]![j]! + 1, rows[i]![j - 1]! + 1, rows[i - 1]![j - 1]! + (same ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        best = Math.min(best, rows[i - 2]![j - 2]! + 0.75);
      }
      rows[i]![j] = best;
    }
  }
  return rows[a.length]![b.length]!;
}

/** 0 (unrelated) to 1 (same letters and digits). */
export function similarity(typed: string, name: string): number {
  if (!typed || !name) return 0;
  if (typed === name) return 1;
  const shorter = Math.min(typed.length, name.length);
  const longer = Math.max(typed.length, name.length);
  if (shorter < 3) return 0;

  const slips = distance(typed, name);
  const allowed = longer <= 4 ? 1 : longer <= 7 ? 2 : 3;
  let score = slips <= allowed ? 1 - slips / longer : 0;
  if (name.startsWith(typed)) score = Math.max(score, 0.65 + 0.3 * (shorter / longer));
  else if (shorter >= 4 && typed.startsWith(name)) score = Math.max(score, 0.6 + 0.3 * (shorter / longer));
  return score;
}

type Prepared = Destination & { nameKeys: string[]; aliasKeys: string[]; parent: string };

function segmentScore(segment: string, destination: Prepared): number {
  const typed = squash(segment);
  let best = 0;
  for (const name of destination.nameKeys) best = Math.max(best, similarity(typed, name));
  for (const alias of destination.aliasKeys) {
    if (alias === typed) best = Math.max(best, 0.95);
    else if (alias.length >= 5) best = Math.max(best, similarity(typed, alias) * 0.9);
  }
  // `what-is-ketamine`: one word of a longer address says it exactly.
  if (best < 0.85) {
    const words = segment.split(/[-~]/);
    if (words.length > 1 && words.some((word) => word.length > 2 && destination.nameKeys.includes(word))) best = 0.85;
  }
  return best;
}

function scoreAll(segments: string[], destinations: Prepared[]): Array<{ destination: Prepared; score: number }> {
  return destinations.map((destination) => {
    let score = 0;
    segments.forEach((segment, index) => {
      let current = segmentScore(segment, destination);
      if (index < segments.length - 1) current *= 0.7;
      if (current > 0 && index > 0 && destination.parent && squash(segments[index - 1]!) === destination.parent) current += 0.1;
      score = Math.max(score, current);
    });
    return { destination, score };
  });
}

function bestSubstance(segment: string, substances: Prepared[]): { destination: Prepared; score: number } | null {
  let best: { destination: Prepared; score: number } | null = null;
  for (const destination of substances) {
    const score = segmentScore(segment, destination);
    if (score >= PAIR_THRESHOLD && score > (best?.score ?? 0)) best = { destination, score };
  }
  return best;
}

/** `/lsd~mdma`, `/lsd+mdma`, `/lsd-and-mdma`, `/combos/lsd-mdma` or `/lsd/mdma`. */
function findPair(segments: string[], destinations: Prepared[]): { pair: [Prepared, Prepared]; score: number } | null {
  const last = segments.at(-1);
  if (!last) return null;
  const substances = destinations.filter((destination) => destination.pairSlug);

  const candidates: Array<{ halves: [string, string]; minimum: number }> = [];
  const separated = last.includes("~") ? last.split("~") : last.split(PAIR_WORDS);
  if (separated.length === 2) candidates.push({ halves: [separated[0]!, separated[1]!], minimum: PAIR_THRESHOLD });
  else {
    // A bare hyphen is part of many names, so both halves have to be exact.
    const words = last.split("-");
    for (let i = 1; i < words.length; i++) {
      candidates.push({ halves: [words.slice(0, i).join("-"), words.slice(i).join("-")], minimum: 0.95 });
    }
    if (segments.length > 1) candidates.push({ halves: [segments.at(-2)!, last], minimum: 0.95 });
  }

  let best: { pair: [Prepared, Prepared]; score: number } | null = null;
  for (const { halves, minimum } of candidates) {
    const a = bestSubstance(halves[0], substances);
    const b = bestSubstance(halves[1], substances);
    if (!a || !b || a.destination === b.destination) continue;
    const score = Math.min(a.score, b.score);
    if (score < minimum || score <= (best?.score ?? 0)) continue;
    const pair = [a.destination, b.destination].sort((x, y) => substances.indexOf(x) - substances.indexOf(y));
    best = { pair: pair as [Prepared, Prepared], score };
  }
  return best;
}

export function suggestRoutes(
  pathname: string,
  destinations: Destination[],
  { comboRoute = "/combos", limit = 3 }: { comboRoute?: string; limit?: number } = {}
): Suggestion[] {
  const segments = pathname.split("/").map(normalizeSegment).filter(Boolean);
  const isLanguage = LOCALES.has(segments[0] ?? "") || (segments.length > 1 && LANGUAGE_SEGMENT.test(segments[0]!));
  if (isLanguage) segments.shift();
  if (segments.length === 0) return [];

  const prepared: Prepared[] = destinations.map((destination) => ({
    ...destination,
    nameKeys: [...new Set(destination.names.map(squash))].filter(Boolean),
    aliasKeys: [...new Set((destination.aliases ?? []).map(squash))].filter(Boolean),
    parent: squash(destination.path.split("/").filter(Boolean).at(-2) ?? ""),
  }));

  // `/ketamin/effects`: match the substance, then return to the same detail.
  let detail: string | undefined;
  let ranked = scoreAll(segments, prepared);
  const detailIndex = segments.findIndex(
    (segment, index) => index > 0 && DETAIL_SLUGS.some((slug) => similarity(segment, slug) >= PAIR_THRESHOLD)
  );
  if (detailIndex > 0) {
    const withoutDetail = scoreAll(segments.slice(0, detailIndex), prepared);
    if (withoutDetail.some(({ destination, score }) => destination.card && score >= THRESHOLD)) {
      ranked = withoutDetail;
      detail = [...DETAIL_SLUGS].sort(
        (a, b) => similarity(segments[detailIndex]!, b) - similarity(segments[detailIndex]!, a)
      )[0];
    }
  }

  const suggestions: Suggestion[] = ranked
    .filter(({ score }) => score >= THRESHOLD)
    .map(({ destination, score }) => ({
      id: destination.id,
      href: detail && destination.card ? `${destination.href.replace(/\/$/, "")}/${detail}` : destination.href,
      score: Math.min(score, 1),
    }));

  const combo = detail ? null : findPair(segments, prepared);
  if (combo) {
    const [a, b] = combo.pair;
    suggestions.unshift({
      id: "combo",
      href: `${comboRoute}?combo=${a.pairSlug}~${b.pairSlug}`,
      // Two names in one address are never a coincidence: ahead of either alone.
      score: combo.score >= 0.95 ? 1 : 0.99,
      pair: [a.id, b.id],
    });
    for (const half of [a, b]) {
      const single = suggestions.find(({ id }) => id === half.id);
      if (single) single.score = Math.max(single.score, 0.85);
      else suggestions.push({ id: half.id, href: half.href, score: 0.85 });
    }
  }

  suggestions.sort((a, b) => b.score - a.score);
  const top = suggestions[0]?.score ?? 0;
  return suggestions.filter(({ score }) => score >= top - MAX_GAP).slice(0, limit);
}
