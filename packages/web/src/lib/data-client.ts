/**
 * Unified browser data client for the content-hashed JSON packs emitted under
 * `/data/`. Holds ZERO server JSON imports — URLs come from `#psy-i18n`.
 */
import type { ComboCardData } from "../data/combo-card-data";
import type { LocalInfo } from "../data/local-info";
import type { ToolsData } from "../data/tools-data";
import { getPageI18n } from "../i18n/client";
import {
  resolveComboCardByKeys,
  resolveComboCardFromPack,
  type CombosPack,
  type SearchPack,
} from "./data-pack-types";

export type SubjectiveEffectEntry = {
  id: string;
  pwKey: string;
  name: string;
  description: string;
  category: string;
  url: string;
  dosewikiUrl?: string;
  substances: Array<{
    key: string;
    slug: string;
    label: string;
    group: string;
  }>;
};

export type SubjectiveEffectsCatalog = Record<string, SubjectiveEffectEntry>;

const jsonCache = new Map<string, Promise<unknown | null>>();
let loadedCombos: CombosPack | null = null;

function fetchJsonCached<T>(url: string, onSuccess?: (value: T) => void): Promise<T | null> {
  const existing = jsonCache.get(url);
  if (existing) return existing as Promise<T | null>;

  const pending = fetch(url, { headers: { Accept: "application/json" } })
    .then(async (response) => {
      if (!response.ok) return null;
      const data = (await response.json()) as T;
      onSuccess?.(data);
      return data;
    })
    .catch(() => null);

  jsonCache.set(url, pending);
  void pending.then((value) => {
    if (value === null && jsonCache.get(url) === pending) {
      jsonCache.delete(url);
    }
  });
  return pending;
}

export function loadCombosPack(): Promise<CombosPack | null> {
  const url = getPageI18n()?.data?.combos;
  if (!url) return Promise.resolve(null);
  return fetchJsonCached<CombosPack>(url, (pack) => {
    loadedCombos = pack;
  });
}

export function getLoadedCombosPack(): CombosPack | null {
  return loadedCombos;
}

export function prefetchCombosPack(): void {
  void loadCombosPack();
}

export async function loadComboCard(slug: string): Promise<ComboCardData | null> {
  const pack = loadedCombos ?? (await loadCombosPack());
  return pack ? resolveComboCardFromPack(pack, slug) : null;
}

export async function loadComboCardByKeys(
  keyA: string,
  keyB: string
): Promise<ComboCardData | null> {
  const pack = loadedCombos ?? (await loadCombosPack());
  return pack ? resolveComboCardByKeys(pack, keyA, keyB) : null;
}

export function loadSearchPack(): Promise<SearchPack | null> {
  const url = getPageI18n()?.data?.search;
  if (!url) return Promise.resolve(null);
  return fetchJsonCached<SearchPack>(url);
}

export function prefetchSearchPack(): void {
  void loadSearchPack();
}

export function loadEffectsCatalog(): Promise<SubjectiveEffectsCatalog | null> {
  const url = getPageI18n()?.data?.effects;
  if (!url) return Promise.resolve(null);
  return fetchJsonCached<SubjectiveEffectsCatalog>(url);
}

export function loadToolsData(): Promise<ToolsData | null> {
  const url = getPageI18n()?.data?.tools;
  if (!url) return Promise.resolve(null);
  return fetchJsonCached<ToolsData>(url);
}

export function localInfoUrl(code: string | undefined): string | null {
  if (!code) return null;
  const cc = code.toLowerCase();
  const hash = getPageI18n()?.localHashes?.[cc];
  if (!hash) return null;
  return `/data/local/${cc}.${hash}.json`;
}

export function loadLocalInfo(code: string | undefined): Promise<LocalInfo | null> {
  const url = localInfoUrl(code);
  if (!url) return Promise.resolve(null);
  return fetchJsonCached<LocalInfo>(url);
}
