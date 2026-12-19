import type { PageI18n } from "../i18n/client";
import { localePath } from "../i18n/locales";

/**
 * Paths (not full URLs) that should be cached for offline use in the active
 * locale. Uses `#psy-i18n` exclusively so this module pulls ZERO server data
 * into client bundles.
 */
export function getOfflineCachePathsFromPage(
  pageI18n: PageI18n,
  countryCode?: string
): string[] {
  const { locale, columns, data, localHashes } = pageI18n;
  const localePrefix = locale === "en" ? "" : `/${locale}`;
  const paths: string[] = [
    localePath(locale, "/"),
    localePath(locale, "/combos"),
    localePath(locale, "/wheel"),
    localePath(locale, "/burning-mountain"),
    data.combos,
    data.search,
    data.effects,
    data.tools,
  ];

  const cc = countryCode?.toLowerCase();
  if (cc && localHashes[cc]) {
    paths.push(`/data/local/${cc}.${localHashes[cc]}.json`);
  }

  for (const column of columns) {
    paths.push(`${localePrefix}/card/${column.slug}`);
  }

  return paths;
}
