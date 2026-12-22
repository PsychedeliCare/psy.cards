import type { CardGroupOrKind } from "../../../../packages/shared/lib/extension-types";
import { getCardEntryByKey, getCardGroupOrKindLabel } from "../data/config";
import { getAliases, getDisplayName, getDrugByKey } from "../data/drugs";
import { getCardData, type CardData } from "../data/harm-reduction";
import { getSubstanceStructure } from "../data/substances";
import type { Locale } from "../i18n/locales";
import { localePath } from "../i18n/locales";

export type PrintCardData = {
  substanceKey: string;
  displayName: string;
  group: CardGroupOrKind | "unknown";
  groupLabel?: string;
  aliases: string[];
  card: CardData;
  cardUrl: string;
  shortUrl: string;
  hasStructure: boolean;
};

/** Drops a name already contained in a longer one ("Maria Pastora", "ska María Pastora"). */
function distinctNames(names: string[]): string[] {
  const plain = names.map(
    (name) => ` ${name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()} `
  );
  return names.filter(
    (_, index) => !plain.some((other, j) => j !== index && other.length > plain[index].length && other.includes(plain[index]))
  );
}

export function getPrintCardData(
  substanceKey: string,
  locale: Locale,
  siteOrigin = "https://psy.cards"
): PrintCardData {
  const entry = getCardEntryByKey(locale, substanceKey);
  const drug = getDrugByKey(substanceKey, locale);
  const displayName = (
    drug?.pretty_name ?? getDisplayName(substanceKey, locale)
  ).replace(/^N2O$/, "N₂O");
  const groupLabel = getCardGroupOrKindLabel(locale, entry);
  const slug = entry?.slug ?? substanceKey;
  const cardUrl = new URL(localePath(locale, `/${slug}`), siteOrigin).href;
  const shortUrl = cardUrl.replace(/^https?:\/\//, "").replace(/\/$/, "");
  const aliases = distinctNames(getAliases(substanceKey, locale)).slice(0, 8);

  return {
    substanceKey,
    displayName,
    group: entry?.group ?? "unknown",
    groupLabel,
    aliases,
    card: getCardData(substanceKey, locale),
    cardUrl,
    shortUrl,
    hasStructure: Boolean(getSubstanceStructure(substanceKey)),
  };
}
