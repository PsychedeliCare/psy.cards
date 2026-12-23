/**
 * /guides/maps: The Manual of Psychedelic Support (MAPS, 2nd edition, 2017),
 * condensed and made interactive. The manual's text is CC BY-NC 4.0; its art
 * and photos are not, and are not used.
 *
 * Copy lives in packages/shared/i18n/guides/maps: `<locale>.json` for the
 * page itself and `chapters/<locale>/<id>.json` for one chapter each
 * (shape: scripts/guide-maps-schema.mjs). This holds what doesn't change with
 * the language: chapter order, parts, icons, page numbers and link targets.
 */
import type { Locale } from "../../i18n/locales";
import { localePath } from "../../i18n/locales";
import { getColumnBySlug } from "../config";
import { toolBySlug } from "../tools";
import { GUIDE_PATH as CHEMSEX_PATH } from "./chemsex";
import chromeDe from "../../../../shared/i18n/guides/maps/de.json";
import chromeEn from "../../../../shared/i18n/guides/maps/en.json";
import chromeFr from "../../../../shared/i18n/guides/maps/fr.json";
import chromeIt from "../../../../shared/i18n/guides/maps/it.json";
import chromeEs from "../../../../shared/i18n/guides/maps/es.json";
import chromePt from "../../../../shared/i18n/guides/maps/pt.json";
import chromePl from "../../../../shared/i18n/guides/maps/pl.json";
import chromeGa from "../../../../shared/i18n/guides/maps/ga.json";
import streetNameData from "./maps-street-names.json";

export const MAPS_PATH = "/guides/maps";
export const MAPS_ORIGINAL_URL = "https://psychsitter.com/";
export const MAPS_LICENCE_URL = "https://creativecommons.org/licenses/by-nc/4.0/";
export const MAPS_PUBLISHER_URL = "https://maps.org/";
/** Editors, as printed in the manual. */
export const MAPS_EDITORS = ["Annie Oak", "Jon Hanna", "Kaya", "Svea Nielsen", "Twilight", "Zevic Mishor"];
/** Words of the manual's text, to say how much shorter this edition is. */
export const MAPS_SOURCE_WORDS = 127_000;

/* ---------- Copy ---------- */

export type MapsCopy = typeof chromeEn;

export type Block =
  | { type: "p"; text: string }
  | { type: "list"; title?: string; items: string[]; ordered?: boolean }
  | { type: "steps"; title?: string; items: Array<{ title: string; text: string }> }
  | { type: "dodont"; do: string[]; dont: string[] }
  | { type: "checklist"; id: string; title: string; items: string[] }
  | { type: "callout"; tone: "tip" | "note" | "warn" | "danger"; title?: string; text: string }
  | { type: "terms"; items: Array<{ term: string; text: string }> }
  | { type: "timeline"; items: Array<{ when: string; title: string; text: string }> }
  | { type: "table"; title?: string; head: string[]; rows: string[][] }
  | { type: "cases"; items: CaseStudy[] }
  | { type: "substances"; items: SubstanceEntry[] }
  | { type: "links"; title?: string; items: Array<{ label: string; url?: string; note?: string }> };

export type CaseStudy = { title: string; context: string; situation: string; response: string; lesson: string };
export type SubstanceEntry = { name: string; slug?: string; aka?: string; what: string; care: string; risks?: string };

export type Section = { id: string; title: string; blocks: Block[] };

export type ChapterCopy = {
  title: string;
  short: string;
  summary: string;
  lead: string;
  authors: string[];
  takeaways: string[];
  sections: Section[];
};

/** Keys whose values are the same in every language: always read from English. */
const STRUCTURAL_KEYS = new Set(["type", "id", "tone", "url", "slug", "authors", "ordered"]);

/**
 * English with a translation laid over it. A translation that lacks a string,
 * or whose list has another length, shows the English there instead of a gap.
 */
function overlay(base: unknown, over: unknown): unknown {
  if (Array.isArray(base)) {
    return Array.isArray(over) && over.length === base.length ? base.map((item, index) => overlay(item, over[index])) : base;
  }
  if (base && typeof base === "object") {
    const translated = over && typeof over === "object" && !Array.isArray(over) ? (over as Record<string, unknown>) : {};
    return Object.fromEntries(
      Object.entries(base as Record<string, unknown>).map(([key, value]) => [key, STRUCTURAL_KEYS.has(key) ? value : overlay(value, translated[key])]),
    );
  }
  return typeof over === typeof base && over !== "" ? over : base;
}

const chromeByLocale: Record<Locale, unknown> = { en: chromeEn, fr: chromeFr, de: chromeDe, it: chromeIt, es: chromeEs, pt: chromePt, pl: chromePl, ga: chromeGa };
const chromeCache = new Map<Locale, MapsCopy>();

export function getMapsCopy(locale: Locale): MapsCopy {
  let copy = chromeCache.get(locale);
  if (!copy) {
    copy = locale === "en" ? chromeEn : (overlay(chromeEn, chromeByLocale[locale]) as MapsCopy);
    chromeCache.set(locale, copy);
  }
  return copy;
}

const chapterFiles = import.meta.glob<ChapterCopy>("../../../../shared/i18n/guides/maps/chapters/*/*.json", { eager: true, import: "default" });

function chapterFile(locale: Locale, id: string): ChapterCopy | undefined {
  return chapterFiles[`../../../../shared/i18n/guides/maps/chapters/${locale}/${id}.json`];
}

/* ---------- Structure ---------- */

export type PartId = keyof MapsCopy["chapters"]["parts"];

export type ChapterMeta = {
  id: string;
  /** 1–17 for the numbered chapters. */
  number?: number;
  appendix?: "A" | "B";
  part: PartId;
  /** Phosphor icon. */
  icon: string;
  /** Pages of the printed manual. */
  pages: [number, number];
};

export const parts: Array<{ id: PartId; hue: string }> = [
  { id: "ground", hue: "group-dissociative" },
  { id: "build", hue: "group-empathogen" },
  { id: "run", hue: "group-psychedelic" },
  { id: "learn", hue: "group-opioid" },
];

export const chapters: ChapterMeta[] = [
  { id: "forewords", part: "ground", icon: "ph:quotes-duotone", pages: [1, 11] },
  { id: "introduction", part: "ground", icon: "ph:compass-duotone", pages: [13, 16] },
  { id: "history", number: 1, part: "ground", icon: "ph:clock-counter-clockwise-duotone", pages: [19, 35] },
  { id: "principles", number: 2, part: "ground", icon: "ph:hand-heart-duotone", pages: [37, 47] },
  { id: "legal", number: 3, part: "ground", icon: "ph:scales-duotone", pages: [49, 57] },
  { id: "planning", number: 4, part: "build", icon: "ph:map-trifold-duotone", pages: [59, 65] },
  { id: "recruiting", number: 5, part: "build", icon: "ph:users-three-duotone", pages: [67, 77] },
  { id: "roles", number: 6, part: "build", icon: "ph:first-aid-kit-duotone", pages: [79, 85] },
  { id: "training", number: 7, part: "build", icon: "ph:chalkboard-teacher-duotone", pages: [87, 103] },
  { id: "logistics", number: 8, part: "build", icon: "ph:package-duotone", pages: [105, 131] },
  { id: "care-space", number: 9, part: "build", icon: "ph:tent-duotone", pages: [133, 145] },
  { id: "running", number: 10, part: "run", icon: "ph:clipboard-text-duotone", pages: [147, 155] },
  { id: "screening", number: 11, part: "run", icon: "ph:stethoscope-duotone", pages: [157, 165] },
  { id: "therapies", number: 12, part: "run", icon: "ph:flower-lotus-duotone", pages: [167, 183] },
  { id: "welfare", number: 13, part: "run", icon: "ph:heart-duotone", pages: [185, 189] },
  { id: "partners", number: 14, part: "run", icon: "ph:handshake-duotone", pages: [191, 197] },
  { id: "risk", number: 15, part: "run", icon: "ph:shield-check-duotone", pages: [199, 211] },
  { id: "case-studies", number: 16, part: "learn", icon: "ph:book-open-text-duotone", pages: [213, 261] },
  { id: "resources", number: 17, part: "learn", icon: "ph:link-duotone", pages: [263, 273] },
  { id: "final-words", part: "learn", icon: "ph:sparkle-duotone", pages: [275, 278] },
  { id: "street-names", appendix: "A", part: "learn", icon: "ph:translate-duotone", pages: [279, 301] },
  { id: "research", appendix: "B", part: "learn", icon: "ph:chart-bar-duotone", pages: [303, 329] },
  { id: "drug-effects", part: "learn", icon: "ph:flask-duotone", pages: [331, 377] },
];

const partHue = new Map(parts.map((part) => [part.id, part.hue]));

/** The eight cards of "The essentials", all drawn from chapter 2. */
export const essentials: Array<{ id: string; icon: string; hue: string; chapter: string; section?: string }> = [
  { id: "sitter", icon: "ph:armchair-duotone", hue: "group-psychedelic", chapter: "principles", section: "environment" },
  { id: "needs", icon: "ph:drop-duotone", hue: "group-dissociative", chapter: "principles", section: "environment" },
  { id: "listen", icon: "ph:ear-duotone", hue: "group-empathogen", chapter: "principles", section: "listening" },
  { id: "difficult", icon: "ph:waves-duotone", hue: "group-depressant", chapter: "principles", section: "difficult" },
  { id: "medical", icon: "ph:first-aid-kit-duotone", hue: "status-dangerous", chapter: "screening" },
  { id: "consent", icon: "ph:hand-palm-duotone", hue: "group-cannabinoid", chapter: "principles", section: "ethics" },
  { id: "yourself", icon: "ph:battery-charging-duotone", hue: "group-opioid", chapter: "welfare" },
  { id: "safety", icon: "ph:warning-octagon-duotone", hue: "group-stimulant", chapter: "principles", section: "practical" },
];

export type Chapter = ChapterMeta &
  ChapterCopy & {
    hue: string;
    /** Minutes to read, at 200 words a minute. */
    minutes: number;
    words: number;
    /** False while a translation of this chapter is missing: it shows in English. */
    translated: boolean;
  };

function countWords(node: unknown, key = ""): number {
  if (typeof node === "string") return STRUCTURAL_KEYS.has(key) ? 0 : node.trim().split(/\s+/).length;
  if (Array.isArray(node)) return node.reduce((sum: number, item) => sum + countWords(item, key), 0);
  if (node && typeof node === "object") return Object.entries(node).reduce((sum, [name, value]) => sum + countWords(value, name), 0);
  return 0;
}

const chapterCache = new Map<Locale, Chapter[]>();

/** Every chapter of the guide in a language, in the manual's order. */
export function getMapsChapters(locale: Locale): Chapter[] {
  let list = chapterCache.get(locale);
  if (!list) {
    list = chapters.map((meta) => {
      const english = chapterFile("en", meta.id);
      if (!english) throw new Error(`guides/maps: chapters/en/${meta.id}.json is missing`);
      const translation = locale === "en" ? english : chapterFile(locale, meta.id);
      const copy = locale === "en" || !translation ? english : (overlay(english, translation) as ChapterCopy);
      const words = countWords(copy);
      return { ...meta, ...copy, hue: partHue.get(meta.part)!, words, minutes: Math.max(1, Math.round(words / 200)), translated: Boolean(translation) };
    });
    chapterCache.set(locale, list);
  }
  return list;
}

export const chapterLabel = (copy: MapsCopy, chapter: ChapterMeta): string =>
  chapter.number
    ? fill(copy.chapter.number, { n: chapter.number })
    : chapter.appendix
      ? fill(copy.chapter.appendix, { letter: chapter.appendix })
      : copy.chapters.parts[chapter.part].title;

/** Anchor of a chapter, or of one of its sections: `#screening`, `#screening--signs`. */
export const chapterAnchor = (chapter: string, section?: string): string => (section ? `${chapter}--${section}` : chapter);

/* ---------- Things gathered from the chapters ---------- */

export type GuideChecklist = { chapter: Chapter; section: Section; id: string; key: string; title: string; items: string[] };

export function getMapsChecklists(locale: Locale): GuideChecklist[] {
  return getMapsChapters(locale).flatMap((chapter) =>
    chapter.sections.flatMap((section) =>
      section.blocks.flatMap((block) =>
        block.type === "checklist" ? [{ chapter, section, id: block.id, key: `${chapter.id}/${block.id}`, title: block.title, items: block.items }] : [],
      ),
    ),
  );
}

export type GuideCase = CaseStudy & { chapter: Chapter; section: Section; slug: string; index: number };

export function getMapsCases(locale: Locale): GuideCase[] {
  let index = 0;
  return getMapsChapters(locale).flatMap((chapter) =>
    chapter.sections.flatMap((section) =>
      section.blocks.flatMap((block) =>
        block.type === "cases" ? block.items.map((item) => ({ ...item, chapter, section, index: ++index, slug: `case-${index}` })) : [],
      ),
    ),
  );
}

export type StreetName = { name: string; substance: string; note?: string; language: string; slug: string | null };

/** Appendix A: street names in six languages, as printed in 2017. */
export function getStreetNames(): { languages: string[]; names: StreetName[] } {
  const data = streetNameData as { languages: Array<{ id: string; entries: Array<{ name: string; substance: string; note?: string }> }>; substances: Record<string, string | null> };
  return {
    languages: data.languages.map((language) => language.id),
    names: data.languages.flatMap((language) =>
      language.entries.map((entry) => ({ ...entry, language: language.id, slug: data.substances[entry.substance] ?? null })),
    ),
  };
}

export type MapsTotals = { chapters: number; minutes: number; checklists: number; cases: number; words: number };

export function getMapsTotals(locale: Locale): MapsTotals {
  const list = getMapsChapters(locale);
  return {
    chapters: list.length,
    minutes: list.reduce((sum, chapter) => sum + chapter.minutes, 0),
    words: list.reduce((sum, chapter) => sum + chapter.words, 0),
    checklists: getMapsChecklists(locale).length,
    cases: getMapsCases(locale).length,
  };
}

/** Everyone credited as an author of a chapter, once, in order of appearance. */
export function getMapsAuthors(): string[] {
  return [...new Set(getMapsChapters("en").flatMap((chapter) => chapter.authors))];
}

/* ---------- Text ---------- */

export const fill = (template: string, values: Record<string, string | number>): string =>
  template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));

const escapeHtml = (text: string): string =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

type LinkParts = { href: string; attrs: string; className: string };

/**
 * Resolves a link target of the copy: `chapter:<id>[#section]`,
 * `substance:<slug>` (a card of the site), `tool:<slug>` or a URL. Unknown
 * targets fail the build.
 */
function resolveLink(locale: Locale, target: string): LinkParts {
  if (/^https?:\/\//.test(target)) {
    return { href: target, attrs: ' target="_blank" rel="noreferrer noopener"', className: "mg-link mg-link--out" };
  }
  const [kind, rest = ""] = target.split(":");
  const [name = "", section] = rest.split("#");
  if (kind === "chapter" && chapters.some((chapter) => chapter.id === name)) {
    return {
      href: `#${chapterAnchor(name, section)}`,
      attrs: ` data-mg-open="${chapterAnchor(name, section)}"`,
      className: "mg-link mg-link--chapter",
    };
  }
  if (kind === "substance") {
    const column = getColumnBySlug(locale, name);
    if (column) {
      const href = localePath(locale, `/${name}`);
      return { href, attrs: ` data-substance="${href}"`, className: `mg-link mg-link--substance group-${column.group}` };
    }
  }
  if (kind === "tool" && toolBySlug.has(name)) {
    return { href: localePath(locale, `/tools/${name}`), attrs: "", className: "mg-link mg-link--tool" };
  }
  throw new Error(`guides/maps: unknown link target "${target}"`);
}

/** Copy with `**bold**` and `[label](target)` as HTML. */
export function richHtml(locale: Locale, text: string): string {
  const render = (input: string): string => {
    let html = "";
    let last = 0;
    for (const match of input.matchAll(/\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g)) {
      html += escapeHtml(input.slice(last, match.index));
      if (match[1] !== undefined) {
        html += `<strong>${render(match[1])}</strong>`;
      } else {
        const link = resolveLink(locale, match[3]!);
        html += `<a href="${escapeHtml(link.href)}" class="${link.className}"${link.attrs}>${escapeHtml(match[2]!)}</a>`;
      }
      last = match.index + match[0].length;
    }
    return html + escapeHtml(input.slice(last));
  };
  return render(text);
}

/** Copy without its markup, for labels and search. */
export const plainText = (text: string): string => text.replace(/\*\*(.+?)\*\*/g, "$1").replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, "$1");

/** A site card for a slug of the copy, or nothing when the site has none. */
export function substanceCard(locale: Locale, slug: string | null | undefined): { href: string; label: string; group: string } | undefined {
  const column = slug ? getColumnBySlug(locale, slug) : undefined;
  return column ? { href: localePath(locale, `/${column.slug}`), label: column.label, group: column.group } : undefined;
}

/* ---------- The Guides section ---------- */

export type GuideEntry = {
  id: "maps" | "chemsex";
  path: string;
  icon: string;
  hue: string;
  fan: Array<{ hue: string; icon: string }>;
};

/** Guides and interactive presentations listed on /extras, /guides and /vision. */
export const listedGuides: GuideEntry[] = [
  {
    id: "maps",
    path: MAPS_PATH,
    icon: "ph:lifebuoy-duotone",
    hue: "group-psychedelic",
    fan: essentials.slice(0, 5).map(({ hue, icon }) => ({ hue, icon })),
  },
  {
    id: "chemsex",
    path: CHEMSEX_PATH,
    icon: "ph:presentation-chart-duotone",
    hue: "group-cannabinoid",
    fan: [
      { hue: "group-cannabinoid", icon: "ph:heart-duotone" },
      { hue: "group-stimulant", icon: "ph:lightning-duotone" },
      { hue: "group-depressant", icon: "ph:drop-duotone" },
      { hue: "group-dissociative", icon: "ph:spiral-duotone" },
      { hue: "group-psychedelic", icon: "ph:lifebuoy-duotone" },
    ],
  },
];
