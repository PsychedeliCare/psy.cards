import type { Locale } from "./locales";
import type { UiMessages } from "./ui";
import type { GroupName } from "../data/config";
import type { LocaleDataUrls } from "../lib/data-pack-types";

export type PageI18n = {
  locale: Locale;
  ui: UiMessages;
  columns: Array<{
    key: string;
    label: string;
    slug: string;
    group: GroupName;
  }>;
  comboRoute: string;
  substanceBase: string;
  data: LocaleDataUrls;
  localHashes: Record<string, string>;
};

let cachedPageI18n: PageI18n | null | undefined;

export function getPageI18n(): PageI18n | null {
  if (cachedPageI18n !== undefined) return cachedPageI18n;
  if (typeof document === "undefined") return null;
  const el = document.getElementById("psy-i18n");
  if (!el?.textContent) {
    cachedPageI18n = null;
    return null;
  }
  try {
    cachedPageI18n = JSON.parse(el.textContent) as PageI18n;
  } catch {
    cachedPageI18n = null;
  }
  return cachedPageI18n;
}

function lookup(messages: unknown, key: string): unknown {
  return key.split(".").reduce<unknown>((current, segment) => {
    if (current && typeof current === "object" && segment in current) {
      return (current as Record<string, unknown>)[segment];
    }
    return undefined;
  }, messages);
}

export function getUiString(key: string, fallback: string): string {
  const pageI18n = getPageI18n();
  if (!pageI18n) return fallback;
  const value = lookup(pageI18n.ui, key);
  return typeof value === "string" ? value : fallback;
}

let toolsMessages: UiMessages | null | undefined;

/** Strings of the Tools section; only tool pages carry them (i18n/tools.ts). */
export function getToolsI18n(): UiMessages | null {
  if (toolsMessages !== undefined) return toolsMessages;
  toolsMessages = null;
  if (typeof document === "undefined") return null;
  const el = document.getElementById("psy-tools-i18n");
  if (!el?.textContent) return null;
  try {
    toolsMessages = JSON.parse(el.textContent) as UiMessages;
  } catch {
    toolsMessages = null;
  }
  return toolsMessages;
}

/** Merges fetched `#psy-tools-i18n` namespaces so tool card modals have full strings on every page. */
export function mergeToolsI18n(messages: UiMessages): void {
  const existing = getToolsI18n();
  toolsMessages = existing ? { ...existing, ...messages } : { ...messages };
}

export function getToolString(key: string, fallback: string): string {
  const value = lookup(getToolsI18n(), key);
  return typeof value === "string" ? value : fallback;
}

/** A list of strings from the tools messages, e.g. the steps of a tool. */
export function getToolList(key: string): string[] {
  const value = lookup(getToolsI18n(), key);
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

/** Fills named `{placeholders}`, as every platform of the project does. */
export function fillTemplate(template: string, vars: Record<string, string | number>): string {
  return Object.entries(vars).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), template);
}
