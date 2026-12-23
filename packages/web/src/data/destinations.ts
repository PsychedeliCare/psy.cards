/**
 * Every page the 404 page may suggest, with the names people know it by.
 * Internal and unlisted pages (admin, compare, the chemsex guide…) are left
 * out: a wrong address must not reveal them.
 */
import { locales, localePath, type Locale } from "../i18n/locales";
import { getUiMessages } from "../i18n/load-locale";
import { t } from "../i18n/ui";
import { toolT } from "../i18n/tools";
import { getWebCopy } from "../i18n/web";
import { getEmergencyUi } from "../lib/emergency-cards";
import type { Destination } from "../lib/suggest-routes";
import { getCardEntries, getCardEntryByKey, getCardGroupOrKindLabel } from "./config";
import { getAliases, getDisplayName, getSearchAliases } from "./drugs";
import { getMapsCopy, MAPS_PATH } from "./guides/maps";
import { getQuestionnairesCopy, questionnaires } from "./questionnaires";
import { getSubstanceStructure } from "./substances";
import { toolPath, tools } from "./tools";

export type DestinationCard = Destination & {
  title: string;
  /** Category, or what kind of page it is. */
  kind: string;
  /** Other names of a substance, or what a tool does. */
  detail?: string;
  hue: string;
  icon?: string;
  /** Mask image of the molecule, instead of an icon. */
  molecule?: string;
};

const ui = (locale: Locale, key: string) => t(locale, getUiMessages(locale), key);
const everyLanguage = (label: (locale: Locale) => string) => [...new Set(locales.map(label))];

type PageEntry = {
  path: string;
  icon: string;
  hue: string;
  label: (locale: Locale) => string;
  aliases: string[];
  englishOnly?: boolean;
};

const pages: PageEntry[] = [
  { path: "/substances", icon: "ph:cards-fill", hue: "group-psychedelic", label: (l) => ui(l, "landing.navList"), aliases: ["drugs", "drug", "cards", "list", "categories", "drogues", "drogen", "droghe", "drogas"] },
  { path: "/combos", icon: "ph:grid-four-fill", hue: "group-dissociative", label: (l) => ui(l, "landing.navCombos"), aliases: ["combinations", "interactions", "mixing", "chart", "matrix"] },
  { path: "/wheel", icon: "ph:chart-donut-fill", hue: "group-empathogen", label: (l) => getWebCopy(l).notFound.pages.wheel, aliases: ["drug wheel", "dial"] },
  { path: "/extras", icon: "ph:squares-four-fill", hue: "group-depressant", label: (l) => ui(l, "landing.navExtras"), aliases: ["tools", "guides", "questionnaires", "apps", "calculators"] },
  { path: "/print-cards", icon: "ph:printer-fill", hue: "group-opioid", label: (l) => ui(l, "print.pageTitle"), aliases: ["print", "pdf"] },
  { path: "/print/emergency", icon: "ph:first-aid-kit-fill", hue: "status-dangerous", label: (l) => getEmergencyUi(l).deckTitle!, aliases: ["emergency cards", "first aid"] },
  { path: "/burning-mountain", icon: "ph:mountains-fill", hue: "group-stimulant", label: (l) => ui(l, "burningMountain.pageTitle"), aliases: ["alps", "festival", "burning mountain"] },
  { path: "/vision", icon: "ph:eye-fill", hue: "group-cannabinoid", label: (l) => ui(l, "landing.navVision"), aliases: ["about", "about us", "mission", "team", "project"], englishOnly: true },
  { path: "/sources", icon: "ph:books-fill", hue: "group-dissociative", label: (l) => getWebCopy(l).notFound.pages.sources, aliases: ["source", "references", "methods", "data"], englishOnly: true },
  { path: "/downloads", icon: "ph:download-simple-fill", hue: "group-empathogen", label: (l) => getWebCopy(l).notFound.pages.downloads, aliases: ["press", "press kit", "media", "brand", "logos"], englishOnly: true },
  { path: "/legal", icon: "ph:scales-fill", hue: "group-depressant", label: (l) => getWebCopy(l).notFound.pages.legal, aliases: ["imprint", "impressum", "disclaimer", "contact"], englishOnly: true },
  { path: "/legal/privacy", icon: "ph:lock-key-fill", hue: "group-depressant", label: (l) => getWebCopy(l).notFound.pages.privacy, aliases: ["privacy policy", "data protection", "support"], englishOnly: true },
  { path: "/legal/terms", icon: "ph:file-text-fill", hue: "group-depressant", label: (l) => getWebCopy(l).notFound.pages.terms, aliases: ["terms of use", "tos", "conditions"], englishOnly: true },
];

/** Shown when nothing resembles the address: a way to every card, and help first. */
export const FALLBACK_IDS = ["/substances", "/combos", "/tools/sos"];

export function getDestinations(locale: Locale): DestinationCard[] {
  const copy = getWebCopy(locale);
  const slugOf = (path: string) => path.split("/").at(-1)!;

  const cards = getCardEntries(locale).map((entry): DestinationCard => ({
    id: entry.slug,
    path: `/${entry.slug}`,
    href: localePath(locale, `/${entry.slug}`),
    names: [entry.slug, ...everyLanguage((l) => getCardEntryByKey(l, entry.key)?.label ?? entry.label)],
    aliases: [...new Set([...getSearchAliases(entry.key), ...everyLanguage((l) => getDisplayName(entry.key, l))])],
    card: true,
    pairSlug: entry.excludeFromMatrix ? undefined : entry.slug,
    title: entry.label,
    kind: getCardGroupOrKindLabel(locale, entry) ?? ui(locale, "search.substance"),
    detail: getAliases(entry.key, locale).filter((alias) => alias.toLowerCase() !== entry.label.toLowerCase()).slice(0, 4).join(" · "),
    hue: `group-${entry.group}`,
    ...(getSubstanceStructure(entry.key) ? { molecule: `/assets/molecules/${entry.slug}.png` } : { icon: "ph:pill-fill" }),
  }));

  const toolCards = tools.map((tool): DestinationCard => ({
    id: toolPath(tool.slug),
    path: toolPath(tool.slug),
    href: localePath(locale, toolPath(tool.slug)),
    names: [tool.slug, ...everyLanguage((l) => toolT(l).text(`hub.names.${tool.id}`))],
    aliases: tool.id === "sos" ? ["emergency", "overdose", "help", "urgence", "notfall"] : [],
    title: toolT(locale).text(`hub.names.${tool.id}`),
    kind: ui(locale, "search.tool"),
    detail: toolT(locale).text(`hub.taglines.${tool.id}`),
    hue: tool.hue,
    icon: `ph:${tool.icon}`,
  }));

  const questionnaireCards = questionnaires.map((questionnaire): DestinationCard => {
    const text = getQuestionnairesCopy(locale)[questionnaire.id];
    const path = `/questionnaires/${questionnaire.slug}`;
    return {
      id: path,
      path,
      href: localePath(locale, path),
      names: [questionnaire.slug, text.title],
      title: text.title,
      kind: ui(locale, "search.questionnaire"),
      hue: "group-psychedelic",
      icon: "ph:clipboard-text-fill",
    };
  });

  const pageCards = pages.map((page): DestinationCard => ({
    id: page.path,
    path: page.path,
    href: page.englishOnly ? page.path : localePath(locale, page.path),
    names: [slugOf(page.path), ...everyLanguage(page.label)],
    aliases: page.aliases,
    title: page.label(locale),
    kind: copy.notFound.page,
    hue: page.hue,
    icon: page.icon,
  }));

  const manual = getMapsCopy(locale).meta.title.split(/ [·—|] /)[0]!;
  return [
    ...cards,
    ...toolCards,
    ...questionnaireCards,
    ...pageCards,
    {
      id: MAPS_PATH,
      path: MAPS_PATH,
      href: localePath(locale, MAPS_PATH),
      names: [slugOf(MAPS_PATH), manual],
      aliases: ["guide", "psychedelic support"],
      title: manual,
      kind: copy.notFound.page,
      hue: "group-psychedelic",
      icon: "ph:lifebuoy-fill",
    },
  ];
}
