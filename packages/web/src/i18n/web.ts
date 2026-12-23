/**
 * Strings only the website needs: the 404 page and the titles and
 * descriptions search engines show. Kept out of i18n/ui, which is copied into
 * the native apps' data packs.
 */
import type { Locale } from "./locales";
import de from "../../../shared/i18n/web/de.json";
import en from "../../../shared/i18n/web/en.json";
import es from "../../../shared/i18n/web/es.json";
import fr from "../../../shared/i18n/web/fr.json";
import ga from "../../../shared/i18n/web/ga.json";
import it from "../../../shared/i18n/web/it.json";
import pl from "../../../shared/i18n/web/pl.json";
import pt from "../../../shared/i18n/web/pt.json";

export type WebCopy = typeof en;

const copies: Record<Locale, WebCopy> = { en, fr, de, it, es, pt, pl, ga };

export function getWebCopy(locale: Locale): WebCopy {
  return copies[locale];
}

export function fillCopy(template: string, vars: Record<string, string | number>): string {
  return Object.entries(vars).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), template).trim();
}
