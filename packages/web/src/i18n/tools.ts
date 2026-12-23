/**
 * Strings of the Tools section, kept apart from the interface strings so only
 * tool pages carry them (`#psy-tools-i18n`, read by i18n/client.ts).
 *
 * A string missing from a translation falls back to English, so a tool is
 * never shown with raw keys; scripts/tools-i18n.test.mjs keeps every file
 * complete.
 */
import type { Locale } from "./locales";
import type { UiMessages } from "./ui";

import en from "../../../../packages/shared/i18n/tools/en.json";
import fr from "../../../../packages/shared/i18n/tools/fr.json";
import de from "../../../../packages/shared/i18n/tools/de.json";
import it from "../../../../packages/shared/i18n/tools/it.json";
import es from "../../../../packages/shared/i18n/tools/es.json";
import pt from "../../../../packages/shared/i18n/tools/pt.json";
import pl from "../../../../packages/shared/i18n/tools/pl.json";
import ga from "../../../../packages/shared/i18n/tools/ga.json";

const byLocale: Record<Locale, UiMessages> = { en, fr, de, it, es, pt, pl, ga };

function merge(base: unknown, overlay: unknown): unknown {
  if (Array.isArray(base)) {
    return Array.isArray(overlay) && overlay.length === base.length
      ? base.map((item, index) => merge(item, overlay[index]))
      : base;
  }
  if (base && typeof base === "object") {
    const over = overlay && typeof overlay === "object" && !Array.isArray(overlay) ? (overlay as UiMessages) : {};
    return Object.fromEntries(
      Object.entries(base as UiMessages).map(([key, value]) => [key, merge(value, over[key])]),
    );
  }
  return typeof overlay === typeof base && overlay !== "" ? overlay : base;
}

const cache = new Map<Locale, UiMessages>();

export function getToolsMessages(locale: Locale): UiMessages {
  let messages = cache.get(locale);
  if (!messages) {
    messages = locale === "en" ? en : (merge(en, byLocale[locale]) as UiMessages);
    cache.set(locale, messages);
  }
  return messages;
}

function lookup(messages: UiMessages, key: string): unknown {
  return key.split(".").reduce<unknown>((current, segment) => {
    if (current && typeof current === "object" && segment in current) {
      return (current as Record<string, unknown>)[segment];
    }
    return undefined;
  }, messages);
}

/**
 * Strings for a tool page at build time. A missing key stops the build
 * instead of printing the key on an emergency screen.
 */
export function toolT(locale: Locale) {
  const messages = getToolsMessages(locale);
  const text = (key: string, vars?: Record<string, string | number>): string => {
    const value = lookup(messages, key);
    if (typeof value !== "string") throw new Error(`Missing tools string "${key}"`);
    return vars
      ? Object.entries(vars).reduce((filled, [name, v]) => filled.replaceAll(`{${name}}`, String(v)), value)
      : value;
  };
  const list = (key: string): string[] => {
    const value = lookup(messages, key);
    if (!Array.isArray(value)) throw new Error(`Missing tools list "${key}"`);
    return value.map(String);
  };
  /** The part of the messages a tool's script needs in the browser. */
  const payload = (...namespaces: string[]): string =>
    JSON.stringify(
      Object.fromEntries(["shell", ...namespaces].map((name) => [name, messages[name]])),
    ).replaceAll("<", "\\u003c");
  return { text, list, payload };
}
