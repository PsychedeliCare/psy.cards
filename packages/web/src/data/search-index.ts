/**
 * Build-time search index generator. Replaces bundling raw `drugs.json`,
 * `combos.json`, and `combos-extended.json` into the browser's search palette.
 */
import extendedCombosData from "../../../../packages/shared/data/combos-extended.json";
import { isUnreviewed } from "../../../../packages/shared/lib/extension-types";
import type { Locale } from "../i18n/locales";
import { localePath } from "../i18n/locales";
import { getUiMessages } from "../i18n/load-locale";
import { pageTools } from "../i18n/page-tools";
import { t } from "../i18n/ui";
import type { SearchPack, SearchPackItem } from "../lib/data-pack-types";
import { getInteraction } from "./combos";
import { getCardKindLabel, getColumns, getSpecialCardEntries, sortPair, type Column } from "./config";
import { getMergedDrugsMap, getSearchAliases } from "./drugs";
import { getSubstanceReviewMeta } from "./extensions";
import { getQuestionnairesCopy, questionnaires } from "./questionnaires";
import { pairSlug } from "./slug";

type DrugRecord = {
  aliases?: string[];
  categories?: string[];
  name?: string;
  pretty_name?: string;
  properties?: {
    aliases?: unknown;
    categories?: unknown;
    summary?: unknown;
    [key: string]: unknown;
  };
};

type ExtendedSearchDocument = {
  id: string;
  kind: string;
  label: string;
  normalized?: string;
  entryId?: string;
  tripSitKeys?: string[];
  pairKeys?: string[];
  sourceTermTripSitKeys?: string[];
  combinationKey?: string;
  resolutionStatus?: string;
};

type ExtendedEntry = {
  id: string;
  tripSitKeys?: string[];
  pairKeys?: string[];
  combinationKey?: string;
  slang?: string[];
  intoxicationNames?: string[];
  comment?: string;
  sourceSlots?: Array<{
    plain?: string;
    terms?: Array<{
      source?: string;
      normalized?: string;
      matchedTerm?: string;
      tripSitKeys?: string[];
    }>;
  }>;
};

type ExtendedCombosData = {
  tripSit?: {
    comboKeys?: string[];
    comboKeyLabels?: Record<string, string>;
  };
  entriesById?: Record<string, ExtendedEntry>;
  searchDocuments?: ExtendedSearchDocument[];
};

type PairMeta = {
  pairKey: string;
  slug: string;
  title: string;
  subtitle: string;
  statusKey: string;
  keys: [string, string];
  unreviewed: boolean;
};

const DRUG_KEY_ALIASES: Record<string, string> = {
  dxm: "dextromethorphan",
  "ghb/gbl": "ghb",
};

const FEATURED_COMBO_NAMES = new Set([
  "candy flip",
  "hippie flip",
  "kitty flip",
  "speedball",
  "nexus flip",
  "soul bombing",
]);

const drugs = getMergedDrugsMap() as unknown as Record<string, DrugRecord>;
const extendedCombos = extendedCombosData as ExtendedCombosData;

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter(isNonEmptyString) : [];
}

function uniqueStrings(values: unknown[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];

  for (const value of values) {
    if (!isNonEmptyString(value)) continue;
    const trimmed = value.trim();
    const key = trimmed.toLocaleLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }

  return out;
}

function normalize(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9+/ -]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function getDrugByComboKey(key: string): DrugRecord | undefined {
  return drugs[key] ?? drugs[DRUG_KEY_ALIASES[key] ?? ""];
}

function getPairKeyForExtendedIndex(keyA: string, keyB: string): string {
  const order = extendedCombos.tripSit?.comboKeys ?? [];
  const indexA = order.indexOf(keyA);
  const indexB = order.indexOf(keyB);
  const safeA = indexA === -1 ? Number.MAX_SAFE_INTEGER : indexA;
  const safeB = indexB === -1 ? Number.MAX_SAFE_INTEGER : indexB;

  return safeA <= safeB ? `${keyA}|${keyB}` : `${keyB}|${keyA}`;
}

function addToMapSet(map: Map<string, Set<string>>, key: string, values: unknown[]): void {
  const cleanValues = uniqueStrings(values);
  if (cleanValues.length === 0) return;

  const set = map.get(key) ?? new Set<string>();
  cleanValues.forEach((value) => set.add(value));
  map.set(key, set);
}

function getEntryKeywords(entry: ExtendedEntry): string[] {
  const sourceSlotTerms =
    entry.sourceSlots?.flatMap((slot) => [
      slot.plain,
      ...(slot.terms?.flatMap((term) => [
        term.source,
        term.normalized,
        term.matchedTerm,
      ]) ?? []),
    ]) ?? [];

  return uniqueStrings([
    entry.combinationKey,
    entry.comment,
    ...(entry.slang ?? []),
    ...(entry.intoxicationNames ?? []),
    ...sourceSlotTerms,
  ]);
}

function buildPairMeta(
  locale: Locale,
  columns: Column[],
  columnMap: Map<string, Column>
): Map<string, PairMeta> {
  const pairMeta = new Map<string, PairMeta>();

  for (let i = 0; i < columns.length; i++) {
    for (let j = i + 1; j < columns.length; j++) {
      const columnA = columns[i];
      const columnB = columns[j];
      if (!columnA || !columnB) continue;

      const [routeKeyA, routeKeyB] = sortPair(locale, columnA.key, columnB.key);
      const routeColumnA = columnMap.get(routeKeyA);
      const routeColumnB = columnMap.get(routeKeyB);
      if (!routeColumnA || !routeColumnB) continue;

      const pairKey = getPairKeyForExtendedIndex(columnA.key, columnB.key);
      const interaction = getInteraction(routeKeyA, routeKeyB, locale);
      const title = `${routeColumnA.label} + ${routeColumnB.label}`;
      const slug = pairSlug(routeKeyA, routeKeyB);

      pairMeta.set(pairKey, {
        pairKey,
        slug,
        title,
        subtitle: interaction.definition.label,
        statusKey: interaction.definition.statusKey,
        keys: [routeKeyA, routeKeyB],
        unreviewed: isUnreviewed(interaction.review),
      });
    }
  }

  return pairMeta;
}

export function buildSearchPack(locale: Locale): SearchPack {
  const ui = getUiMessages(locale);
  const columns = getColumns(locale);
  const columnMap = new Map(columns.map((column) => [column.key, column]));
  const pairMeta = buildPairMeta(locale, columns, columnMap);

  const substanceAliases = new Map<string, Set<string>>();
  const comboAliases = new Map<string, Set<string>>();
  const comboKeywords = new Map<string, Set<string>>();
  const aliasItems = new Map<string, SearchPackItem>();

  const comboNameTypeLabel = t(locale, ui, "search.comboName");
  const substanceCardSubtitle = t(locale, ui, "search.substanceCard");
  const substanceTypeLabel = t(locale, ui, "search.substance");
  const comboTypeLabel = t(locale, ui, "search.combo");
  const toolTypeLabel = t(locale, ui, "search.tool");

  for (const entry of Object.values(extendedCombos.entriesById ?? {})) {
    const labels = uniqueStrings([
      ...(entry.slang ?? []),
      ...(entry.intoxicationNames ?? []),
    ]);
    const keywords = getEntryKeywords(entry);

    for (const pairKey of entry.pairKeys ?? []) {
      const meta = pairMeta.get(pairKey);
      if (!meta) continue;

      addToMapSet(comboAliases, pairKey, labels);
      addToMapSet(comboKeywords, pairKey, keywords);

      for (const label of labels) {
        const normalizedLabel = normalize(label);
        const aliasId = `combo-name:${pairKey}:${normalizedLabel}`;
        if (aliasItems.has(aliasId)) continue;

        const featured = FEATURED_COMBO_NAMES.has(normalizedLabel);
        aliasItems.set(aliasId, {
          id: aliasId,
          kind: "combo",
          title: label,
          subtitle: meta.subtitle,
          comboSlug: meta.slug,
          typeLabel: comboNameTypeLabel,
          aliases: [meta.title],
          keywords: uniqueStrings([
            ...keywords,
            ...meta.keys,
            meta.title,
            meta.subtitle,
          ]),
          statusKey: meta.statusKey,
          pairKeys: meta.keys,
          ...(featured ? { featured: true } : {}),
          ...(meta.unreviewed ? { unreviewed: true } : {}),
        });
      }
    }
  }

  for (const doc of extendedCombos.searchDocuments ?? []) {
    const pairKeys = doc.pairKeys ?? [];
    const values = [doc.label, doc.normalized, doc.combinationKey];

    for (const pairKey of pairKeys) {
      if (!pairMeta.has(pairKey)) continue;

      if (doc.kind === "slang" || doc.kind === "intoxication-name") {
        addToMapSet(comboAliases, pairKey, values);
      } else {
        addToMapSet(comboKeywords, pairKey, values);
      }
    }

    const sourceKeys = doc.sourceTermTripSitKeys ?? [];
    if (doc.kind === "source-term" && sourceKeys.length === 1) {
      const key = sourceKeys[0];
      if (key && columnMap.has(key)) {
        addToMapSet(substanceAliases, key, values);
      }
    }
  }

  const items: SearchPackItem[] = columns.map((column) => {
    const drug = getDrugByComboKey(column.key);
    const aliases = uniqueStrings([
      column.key,
      drug?.name,
      drug?.pretty_name,
      ...getSearchAliases(column.key),
      ...Array.from(substanceAliases.get(column.key) ?? []),
    ]).filter((alias) => normalize(alias) !== normalize(column.label));
    const unreviewed = isUnreviewed(column.review ?? getSubstanceReviewMeta(column.key));

    return {
      id: `substance:${column.key}`,
      kind: "substance",
      title: column.label,
      subtitle: substanceCardSubtitle,
      slug: column.slug,
      typeLabel: substanceTypeLabel,
      aliases,
      keywords: uniqueStrings([
        column.key,
        column.label,
        drug?.name,
        drug?.pretty_name,
        drug?.properties?.summary,
        ...(drug?.categories ?? []),
        ...stringArray(drug?.properties?.categories),
        ...aliases,
      ]),
      group: column.group,
      ...(unreviewed ? { unreviewed: true } : {}),
    };
  });

  for (const special of getSpecialCardEntries(locale)) {
    const drug = getDrugByComboKey(special.key);
    const aliases = uniqueStrings([
      special.key,
      drug?.name,
      drug?.pretty_name,
      ...getSearchAliases(special.key),
    ]).filter((alias) => normalize(alias) !== normalize(special.label));
    const unreviewed = isUnreviewed(special.review ?? getSubstanceReviewMeta(special.key));
    const specialTypeLabel =
      getCardKindLabel(locale, special.cardKind) ?? substanceTypeLabel;
    const specialSubtitle = t(
      locale,
      ui,
      special.cardKind === "mixture"
        ? "cardKinds.mixtureSubtitle"
        : "cardKinds.nonPsychoactiveSubtitle"
    );

    items.push({
      id: `substance:${special.key}`,
      kind: "substance",
      cardKind: special.cardKind,
      title: special.label,
      subtitle: specialSubtitle,
      slug: special.slug,
      typeLabel: specialTypeLabel,
      aliases,
      keywords: uniqueStrings([
        special.key,
        special.label,
        specialTypeLabel,
        specialSubtitle,
        drug?.name,
        drug?.pretty_name,
        drug?.properties?.summary,
        ...(drug?.categories ?? []),
        ...stringArray(drug?.properties?.categories),
        ...aliases,
      ]),
      group: special.group,
      ...(unreviewed ? { unreviewed: true } : {}),
    });
  }

  for (const meta of pairMeta.values()) {
    const aliases = Array.from(comboAliases.get(meta.pairKey) ?? []);
    const keywords = Array.from(comboKeywords.get(meta.pairKey) ?? []);

    items.push({
      id: `combo:${meta.pairKey}`,
      kind: "combo",
      title: meta.title,
      subtitle: meta.subtitle,
      comboSlug: meta.slug,
      typeLabel: comboTypeLabel,
      aliases,
      keywords: uniqueStrings([
        ...meta.keys,
        meta.title,
        meta.subtitle,
        ...aliases,
        ...keywords,
      ]),
      statusKey: meta.statusKey,
      pairKeys: meta.keys,
      ...(meta.unreviewed ? { unreviewed: true } : {}),
    });
  }

  items.push(...aliasItems.values());

  for (const tool of pageTools(locale)) {
    items.push({
      id: `tool:${tool.id}`,
      kind: "tool",
      title: tool.title,
      subtitle: tool.subtitle,
      href: tool.href,
      typeLabel: toolTypeLabel,
      aliases: [tool.id],
      keywords: uniqueStrings([tool.id, tool.title, tool.subtitle]),
      hue: tool.hue,
      ...(tool.unreviewed ? { unreviewed: true } : {}),
    });
  }

  const questionnaireTypeLabel = t(locale, ui, "search.questionnaire");
  const qCopy = getQuestionnairesCopy(locale);
  for (const qn of questionnaires) {
    const text = qCopy.hub[qn.id];
    const extraKeywords =
      qn.id === "meq30"
        ? ["MEQ-30", "MEQ30", "Barrett", "Griffiths", "MacLean", "Mystical Experience Questionnaire"]
        : ["SPSI", "Calder", "Hasler", "Swiss Psychedelic Side Effects Inventory", "Fribourg"];
    items.push({
      id: `questionnaire:${qn.id}`,
      kind: "tool",
      title: text.title,
      subtitle: text.tagline,
      href: localePath(locale, qn.path),
      typeLabel: questionnaireTypeLabel,
      aliases: [text.shortTitle, qn.slug],
      keywords: uniqueStrings([qn.id, qn.slug, text.shortTitle, text.title, text.tagline, ...extraKeywords]),
      hue: qn.hue,
    });
  }

  return { items };
}
