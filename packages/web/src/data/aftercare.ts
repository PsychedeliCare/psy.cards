/**
 * Peer-reviewed aftercare and recovery guidance shown inside the expanded
 * "Test & prepare" view (shared/data/aftercare.json + i18n/content/<locale>/aftercare.json).
 */
import aftercareData from "../../../../packages/shared/data/aftercare.json";
import type { Locale } from "../i18n/locales";

type RawAftercareSource = {
  author: string;
  title: string;
  publication?: string;
  url: string;
  label?: string;
};

type RawAftercareItemMeta = {
  icon?: string;
  noteKind?: "caution" | "evidence";
  sourceIds: string[];
};

type LocalizedAftercareCopy = {
  title?: string;
  text?: string;
  note?: string;
};

export type AftercareNoteKind = "caution" | "evidence";

export type AftercareCitation = {
  id: string;
  label: string;
  author: string;
  title: string;
  publication?: string;
  url: string;
};

export type AftercareItem = {
  id: string;
  icon?: string;
  title: string;
  text: string;
  note?: string;
  noteKind: AftercareNoteKind;
  sources: AftercareCitation[];
};

const textModules = import.meta.glob<Record<string, LocalizedAftercareCopy>>(
  "../../../../packages/shared/i18n/content/*/aftercare.json",
  { eager: true, import: "default" }
);

const sources = aftercareData.sources as Record<string, RawAftercareSource>;
const items = aftercareData.items as Record<string, RawAftercareItemMeta>;
const substances = aftercareData.substances as Record<string, string[]>;

/** Short readable label such as "Jang et al., 2015" or "EFSA, 2018". */
export function shortAftercareCitation(src: RawAftercareSource): string {
  if (src.label) return src.label;
  const authors = src.author.split(", ");
  const surname = (name: string) => name.replace(/\s+[A-Z]+$/, "");
  const year = src.publication?.match(/(\d{4})$/)?.[1];
  const names =
    authors.length === 1 && !src.author.endsWith("et al.")
      ? surname(authors[0]!)
      : authors.length === 2 && !src.author.endsWith("et al.")
        ? authors.map(surname).join(" & ")
        : `${surname(authors[0]!)} et al.`;
  return year ? `${names}, ${year}` : names;
}

function textsFor(locale: Locale): Record<string, LocalizedAftercareCopy> {
  const suffix = `/i18n/content/${locale}/aftercare.json`;
  return Object.entries(textModules).find(([path]) => path.endsWith(suffix))?.[1] ?? {};
}

export function getAftercareSourceRegistry(): Record<string, RawAftercareSource> {
  return sources;
}

export function getAftercare(key: string, locale: Locale): AftercareItem[] {
  const itemIds = substances[key];
  if (!itemIds?.length) return [];
  const localTexts = textsFor(locale);
  const enTexts = textsFor("en");

  return itemIds.map((itemId) => {
    const meta = items[itemId];
    if (!meta) throw new Error(`Unknown aftercare item "${itemId}" for "${key}"`);
    const localCopy = localTexts[itemId] ?? {};
    const enCopy = enTexts[itemId] ?? {};
    const title = localCopy.title || enCopy.title;
    const text = localCopy.text || enCopy.text;
    if (!title || !text) throw new Error(`Missing English aftercare copy for "${itemId}"`);
    const note = localCopy.note || enCopy.note || undefined;

    const resolvedSources: AftercareCitation[] = meta.sourceIds.map((sourceId) => {
      const src = sources[sourceId];
      if (!src) throw new Error(`Unknown aftercare source "${sourceId}" in "${itemId}"`);
      return {
        id: sourceId,
        label: shortAftercareCitation(src),
        author: src.author,
        title: src.title,
        publication: src.publication,
        url: src.url,
      };
    });

    return {
      id: itemId,
      icon: meta.icon,
      title,
      text,
      note,
      noteKind: meta.noteKind ?? "evidence",
      sources: resolvedSources,
    };
  });
}
