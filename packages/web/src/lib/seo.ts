/** Addresses and structured data for search engines, used by components/Layout.astro. */
import { defaultLocale, localePath, locales, type Locale } from "../i18n/locales";

export const SITE_ORIGIN = "https://psy.cards";

export const ogLocales: Record<Locale, string> = {
  en: "en_GB",
  fr: "fr_FR",
  de: "de_DE",
  it: "it_IT",
  es: "es_ES",
  pt: "pt_PT",
  pl: "pl_PL",
  ga: "ga_IE",
};

/**
 * The one address of a page, on the main domain and with the trailing slash
 * Cloudflare serves it at: `/lsd` redirects, and bm.psy.cards and
 * www.psy.cards serve copies. `path` has no language prefix.
 */
export function canonicalUrl(locale: Locale, path: string): string {
  return SITE_ORIGIN + localePath(locale, path.replace(/\/*$/, "/"));
}

export function alternateUrls(path: string): Array<{ hreflang: string; href: string }> {
  return [
    ...locales.map((locale) => ({ hreflang: locale as string, href: canonicalUrl(locale, path) })),
    { hreflang: "x-default", href: canonicalUrl(defaultLocale, path) },
  ];
}

const ORGANISATION_ID = `${SITE_ORIGIN}/#organization`;
const WEBSITE_ID = `${SITE_ORIGIN}/#website`;

export function siteStructuredData(locale: Locale, description: string): object[] {
  return [
    {
      "@type": "WebSite",
      "@id": WEBSITE_ID,
      name: "psy.cards",
      alternateName: "PSY.CARDS",
      url: `${SITE_ORIGIN}/`,
      description,
      inLanguage: locale,
      publisher: { "@id": ORGANISATION_ID },
    },
    {
      "@type": "Organization",
      "@id": ORGANISATION_ID,
      name: "psy.cards",
      url: `${SITE_ORIGIN}/`,
      logo: `${SITE_ORIGIN}/appicon.png`,
    },
  ];
}

export function breadcrumbStructuredData(items: Array<{ name: string; url: string }>): object {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map(({ name, url }, index) => ({ "@type": "ListItem", position: index + 1, name, item: url })),
  };
}

export function pageStructuredData(page: { locale: Locale; url: string; name: string; description: string }): object {
  return {
    "@type": "WebPage",
    "@id": page.url,
    url: page.url,
    name: page.name,
    description: page.description,
    inLanguage: page.locale,
    isPartOf: { "@id": WEBSITE_ID },
  };
}
