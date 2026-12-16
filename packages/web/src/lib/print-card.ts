import { getColumnByKey, getGroupLabels, type GroupName } from "../data/config";
import { getDisplayName, getDrugByKey } from "../data/drugs";
import { getCardData, type CardData } from "../data/harm-reduction";
import { getSubstanceStructure } from "../data/substances";
import type { Locale } from "../i18n/locales";
import { localePath } from "../i18n/locales";

export type PrintCardData = {
  substanceKey: string;
  displayName: string;
  group: GroupName | "unknown";
  groupLabel?: string;
  aliases: string[];
  card: CardData;
  cardUrl: string;
  shortUrl: string;
  hasStructure: boolean;
};

export function getPrintCardData(
  substanceKey: string,
  locale: Locale,
  siteOrigin = "https://psy.cards"
): PrintCardData {
  const column = getColumnByKey(locale, substanceKey);
  const drug = getDrugByKey(substanceKey, locale);
  const displayName = (
    drug?.pretty_name ?? getDisplayName(substanceKey, locale)
  ).replace(/^N2O$/, "N₂O");
  const groupLabel = column ? getGroupLabels(locale)[column.group] : undefined;
  const slug = column?.slug ?? substanceKey;
  const cardUrl = new URL(localePath(locale, `/${slug}`), siteOrigin).href;
  const shortUrl = cardUrl.replace(/^https?:\/\//, "").replace(/\/$/, "");
  const props = drug?.properties ?? {};
  const aliases = Array.from(
    new Set(
      [...(drug?.aliases ?? []), ...(props.aliases ?? [])]
        .filter(
          (alias): alias is string =>
            typeof alias === "string" && alias.trim().length > 0
        )
        .map((alias) => alias.trim().replace(/_/g, " ").toLocaleLowerCase())
        .filter(
          (alias) =>
            alias !== displayName.toLocaleLowerCase() &&
            alias !== substanceKey.toLocaleLowerCase()
        )
    )
  ).slice(0, 3);

  return {
    substanceKey,
    displayName,
    group: column?.group ?? "unknown",
    groupLabel,
    aliases,
    card: getCardData(substanceKey, locale),
    cardUrl,
    shortUrl,
    hasStructure: Boolean(getSubstanceStructure(substanceKey)),
  };
}
