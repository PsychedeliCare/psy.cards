export const defaultLocale = "en" as const;

export const locales = ["en", "fr", "de", "it", "es", "pt", "pl", "ga"] as const;

export type Locale = (typeof locales)[number];

export const localeLabels: Record<Locale, string> = {
  en: "English",
  fr: "Français",
  de: "Deutsch",
  it: "Italiano",
  es: "Español",
  pt: "Português",
  pl: "Polski",
  ga: "Gaeilge",
};

/**
 * AI translations that no native speaker has checked yet. The language menu
 * lists them apart from the others; take a language out once it is reviewed.
 * The apps keep their own copy (DataPackStore.swift, DataPack.kt).
 */
export const unreviewedLocales: readonly Locale[] = ["es", "pt", "pl", "ga"];

export function isLocale(value: string): value is Locale {
  return (locales as readonly string[]).includes(value);
}

export function localePath(locale: Locale, path: string): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  if (locale === defaultLocale) return normalized;
  return `/${locale}${normalized === "/" ? "/" : normalized}`;
}
