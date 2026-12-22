import Fuse from "fuse.js";
import { openModalFromHref } from "./combo-modal.ts";
import { openToolModalFromHref } from "./tool-modal.ts";
import { lockPageScroll, unlockPageScroll } from "./scroll-lock.ts";
import { getPageI18n, getUiString } from "../i18n/client";
import type { GroupName } from "../data/config";
import type { CardGroupOrKind, CardKind } from "../../../../packages/shared/lib/extension-types";
import { loadSearchPack, prefetchSearchPack } from "../lib/data-client";
import type { SearchPackItem } from "../lib/data-pack-types";

type PageColumn = {
  key: string;
  label: string;
  slug: string;
  group: GroupName;
};

function getPageColumns(): PageColumn[] {
  return getPageI18n()?.columns ?? [];
}

function getComboRoute(): string {
  return getPageI18n()?.comboRoute ?? "/combos";
}

function getSubstanceBase(): string {
  const base = getPageI18n()?.substanceBase ?? "/";
  return base.endsWith("/") ? base : `${base}/`;
}

function getColumnMap(): Map<string, PageColumn> {
  return new Map(getPageColumns().map((column) => [column.key, column]));
}

type SearchItem = {
  id: string;
  kind: "substance" | "combo" | "tool";
  title: string;
  subtitle: string;
  href: string;
  typeLabel: string;
  aliases: string[];
  keywords: string[];
  statusKey?: string;
  group?: CardGroupOrKind;
  cardKind?: CardKind;
  hue?: string;
  pairKeys?: [string, string];
  featured?: boolean;
  unreviewed?: boolean;
};

type SearchResult = {
  item: SearchItem;
  matchedTerm?: string;
};

const COMMON_DEFAULT_KEYS = [
  "amphetamines",
  "cocaine",
  "caffeine",
  "mdma",
  "lsd",
  "mushrooms",
  "ketamine",
  "alcohol",
  "ghb/gbl",
  "benzodiazepines",
  "cannabis",
] as const;

function getDefaultResults(): SearchItem[] {
  const columnsByKey = getColumnMap();
  const base = getSubstanceBase();
  const subtitle = getUiString("search.substanceCard", "Substance card");
  const typeLabel = getUiString("search.substance", "Substance");

  return COMMON_DEFAULT_KEYS.flatMap((key) => {
    const column = columnsByKey.get(key);
    if (!column) return [];
    return [
      {
        id: `substance:${column.key}`,
        kind: "substance" as const,
        title: column.label,
        subtitle,
        href: `${base}${column.slug}`,
        typeLabel,
        aliases: [],
        keywords: [],
        group: column.group,
      },
    ];
  });
}

function getResultClass(item: SearchItem): string {
  const classes = ["search-palette__result"];

  if (item.kind === "substance" && item.group) {
    classes.push(`group-${item.group}`, "search-palette__result--substance");
  } else if (item.kind === "combo") {
    classes.push("search-palette__result--combo");
  } else if (item.kind === "tool") {
    classes.push("search-palette__result--tool");
  }

  return classes.join(" ");
}

function getPairGroups(pairKeys: [string, string]): [GroupName, GroupName] {
  const columnA = getColumnMap().get(pairKeys[0]!);
  const columnB = getColumnMap().get(pairKeys[1]!);
  return [
    columnA?.group ?? "psychedelic",
    columnB?.group ?? "psychedelic",
  ];
}

function createResultBorders(item: SearchItem): HTMLElement | null {
  if (item.kind === "substance" && item.group) {
    const wrap = document.createElement("span");
    wrap.className = "search-palette__result-borders";
    wrap.setAttribute("aria-hidden", "true");

    const stripe = document.createElement("span");
    stripe.className = `search-palette__result-border group-${item.group}`;
    wrap.appendChild(stripe);
    return wrap;
  }

  if (item.kind === "combo" && item.pairKeys) {
    const wrap = document.createElement("span");
    wrap.className = "search-palette__result-borders search-palette__result-borders--combo";
    wrap.setAttribute("aria-hidden", "true");

    for (const group of getPairGroups(item.pairKeys)) {
      const stripe = document.createElement("span");
      stripe.className = `search-palette__result-border group-${group}`;
      wrap.appendChild(stripe);
    }
    return wrap;
  }

  if (item.kind === "tool" && item.hue) {
    const wrap = document.createElement("span");
    wrap.className = "search-palette__result-borders";
    wrap.setAttribute("aria-hidden", "true");

    const stripe = document.createElement("span");
    stripe.className = `search-palette__result-border ${item.hue}`;
    wrap.appendChild(stripe);
    return wrap;
  }

  return null;
}

function findMatchedTerm(item: SearchItem, query: string): string | undefined {
  const trimmed = query.trim();
  if (!trimmed) return undefined;

  const normalizedQuery = normalize(trimmed);
  const displayTitle = item.id.startsWith("combo-name:")
    ? item.aliases[0] ?? item.title
    : item.title;
  const normalizedDisplay = normalize(displayTitle);

  if (item.id.startsWith("combo-name:")) {
    const slang = item.title;
    if (normalize(slang) !== normalizedDisplay) return slang;
  }

  const candidates = uniqueStrings([
    ...item.aliases,
    ...item.keywords.filter((keyword) => normalize(keyword) !== normalizedDisplay),
  ]);

  let best: { term: string; score: number } | undefined;

  for (const term of candidates) {
    const normalizedTerm = normalize(term);
    if (!normalizedTerm || normalizedTerm === normalizedDisplay) continue;

    let score = 0;
    if (normalizedTerm === normalizedQuery) score = 100;
    else if (normalizedTerm.startsWith(normalizedQuery)) score = 80 - normalizedTerm.length * 0.01;
    else if (normalizedQuery.startsWith(normalizedTerm)) score = 60;
    else if (normalizedTerm.includes(normalizedQuery)) score = 40;
    else if (matchesInOrder(normalizedQuery, normalizedTerm)) score = 20;

    if (score <= 0) continue;
    if (!best || score > best.score || (score === best.score && term.length < best.term.length)) {
      best = { term, score };
    }
  }

  return best?.term;
}

function matchesInOrder(needle: string, haystack: string): boolean {
  if (!needle) return true;

  let index = 0;
  for (const char of needle) {
    index = haystack.indexOf(char, index);
    if (index === -1) return false;
    index += 1;
  }

  return true;
}

function toSearchResult(item: SearchItem, query: string): SearchResult {
  const matchedTerm = findMatchedTerm(item, query);
  const displayTitle = item.id.startsWith("combo-name:")
    ? item.aliases[0] ?? item.title
    : item.title;

  if (matchedTerm && normalize(matchedTerm) === normalize(displayTitle)) {
    return { item, matchedTerm: undefined };
  }
  // A tool's description is already its second line.
  if (item.kind === "tool") return { item, matchedTerm: undefined };

  return { item, matchedTerm };
}

function getDisplayTitle(result: SearchResult): string {
  if (result.item.id.startsWith("combo-name:")) {
    return result.item.aliases[0] ?? result.item.title;
  }
  return result.item.title;
}

let fuse: Fuse<SearchItem> | null = null;
let searchItems: SearchItem[] | null = null;
let searchLoadPromise: Promise<void> | null = null;
let searchLoadFailed = false;
let initialized = false;

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function uniqueStrings(values: unknown[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];

  for (const value of values) {
    if (!isNonEmptyString(value)) continue;
    const trimmed = value.trim();
    const key = trimmed.toLocaleLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }

  return out;
}

function normalize(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9+/ -]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function hydrateSearchItem(item: SearchPackItem): SearchItem {
  let href = item.href ?? "/";
  if (item.kind === "substance") {
    href = `${getSubstanceBase()}${item.slug ?? ""}`;
  } else if (item.kind === "combo") {
    href = `${getComboRoute()}?combo=${encodeURIComponent(item.comboSlug ?? "")}`;
  }

  return {
    id: item.id,
    kind: item.kind,
    title: item.title,
    subtitle: item.subtitle,
    href,
    typeLabel: item.typeLabel,
    aliases: item.aliases,
    keywords: item.keywords,
    statusKey: item.statusKey,
    group: item.group,
    cardKind: item.cardKind,
    hue: item.hue,
    pairKeys: item.pairKeys,
    featured: item.featured,
    unreviewed: item.unreviewed,
  };
}

function ensureSearchLoaded(onReady?: () => void): Promise<void> {
  if (fuse) return Promise.resolve();
  if (!searchLoadPromise) {
    searchLoadFailed = false;
    searchLoadPromise = loadSearchPack().then((pack) => {
      if (!pack) {
        searchLoadFailed = true;
        searchLoadPromise = null;
        return;
      }
      searchItems = pack.items.map(hydrateSearchItem);
      fuse = new Fuse(searchItems, {
        includeScore: true,
        ignoreLocation: true,
        threshold: 0.34,
        keys: [
          { name: "title", weight: 0.48 },
          { name: "aliases", weight: 0.34 },
          { name: "keywords", weight: 0.2 },
          { name: "subtitle", weight: 0.08 },
          { name: "typeLabel", weight: 0.05 },
        ],
      });
    });
  }
  return onReady ? searchLoadPromise.then(onReady) : searchLoadPromise;
}

function dedupeByHref(items: SearchItem[]): SearchItem[] {
  const seen = new Set<string>();
  const out: SearchItem[] = [];

  for (const item of items) {
    if (seen.has(item.href)) continue;
    seen.add(item.href);
    out.push(item);
  }

  return out;
}

function search(query: string): SearchResult[] | null {
  const trimmed = query.trim();
  if (!trimmed) {
    return getDefaultResults().map((item) => ({ item }));
  }

  if (!fuse) return null;

  const normalizedQuery = normalize(trimmed);
  return dedupeByHref(
    fuse
      .search(trimmed, { limit: 24 })
      .map((result) => result.item)
      .sort((a, b) => {
        const aExact =
          normalize(a.title) === normalizedQuery ||
          a.aliases.some((alias) => normalize(alias) === normalizedQuery);
        const bExact =
          normalize(b.title) === normalizedQuery ||
          b.aliases.some((alias) => normalize(alias) === normalizedQuery);
        if (aExact !== bExact) return aExact ? -1 : 1;
        return 0;
      })
  )
    .slice(0, 12)
    .map((item) => toSearchResult(item, trimmed));
}

function createSvgIcon(pathD: string): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");

  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", pathD);
  svg.appendChild(path);

  return svg;
}

const SEARCH_ICON_PATH =
  "M10.75 4a6.75 6.75 0 1 0 4.16 12.06l3.52 3.51 1.41-1.41-3.51-3.52A6.75 6.75 0 0 0 10.75 4Zm0 2a4.75 4.75 0 1 1 0 9.5 4.75 4.75 0 0 1 0-9.5Z";

const CLOSE_ICON_PATH =
  "M18.3 5.71 12 12.01l-6.3-6.3-1.41 1.41L10.59 13.4l-6.3 6.3 1.41 1.41 6.3-6.3 6.3 6.3 1.41-1.41-6.3-6.3 6.3-6.3z";

function createPaletteElements() {
  const overlay = document.createElement("div");
  overlay.className = "search-palette";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", getUiString("comboTable.searchAriaLabel", "Search substances and combinations"));
  overlay.dataset.open = "false";

  const backdrop = document.createElement("button");
  backdrop.className = "search-palette__backdrop";
  backdrop.type = "button";
  backdrop.setAttribute("aria-label", "Close search");

  const panel = document.createElement("div");
  panel.className = "search-palette__panel";

  const form = document.createElement("form");
  form.className = "search-palette__form";

  const icon = document.createElement("span");
  icon.className = "search-palette__search-icon";
  icon.appendChild(createSvgIcon(SEARCH_ICON_PATH));

  const input = document.createElement("input");
  input.className = "search-palette__input";
  input.type = "search";
  input.autocomplete = "off";
  input.spellcheck = false;
  input.placeholder = getUiString("search.placeholder", "Search substances and combinations…");
  input.setAttribute("aria-label", getUiString("comboTable.searchAriaLabel", "Search substances and combinations"));
  input.setAttribute("aria-controls", "search-palette-results");
  input.setAttribute("aria-autocomplete", "list");

  const closeButton = document.createElement("button");
  closeButton.className = "search-palette__close";
  closeButton.type = "button";
  closeButton.setAttribute("aria-label", getUiString("search.close", "Close"));
  closeButton.appendChild(createSvgIcon(CLOSE_ICON_PATH));

  form.append(icon, input, closeButton);

  const results = document.createElement("div");
  results.id = "search-palette-results";
  results.className = "search-palette__results";
  results.setAttribute("role", "listbox");

  const footer = document.createElement("div");
  footer.className = "search-palette__footer";
  footer.innerHTML =
    '<span>↑↓ navigate</span><span>Enter open</span><span>Esc close</span>';

  panel.append(form, results, footer);
  overlay.append(backdrop, panel);
  document.body.appendChild(overlay);

  return { overlay, backdrop, panel, form, input, closeButton, results };
}

function isCoarsePointerDevice(): boolean {
  return window.matchMedia("(pointer: coarse)").matches;
}

function setModKeyHint(): void {
  const isMac = /Mac|iPhone|iPad|iPod/.test(navigator.platform);
  document.documentElement.dataset.modKey = isMac ? "cmd" : "ctrl";

  const shortcut = isMac ? "⌘F" : "Ctrl+F";
  const baseTitle = getUiString("search.placeholder", "Search substances, combos and tools");
  const title = isCoarsePointerDevice() ? baseTitle : `${baseTitle} (${shortcut})`;

  document.querySelectorAll("[data-search-trigger]").forEach((trigger) => {
    if (trigger instanceof HTMLButtonElement) {
      trigger.title = title;
    }
  });
}

export function initSearchPalette(): void {
  if (initialized) return;
  initialized = true;

  setModKeyHint();

  let palette: ReturnType<typeof createPaletteElements> | null = null;
  let activeIndex = 0;
  let currentResults: SearchResult[] = [];
  let previousFocus: Element | null = null;

  const ensurePalette = () => {
    palette ??= createPaletteElements();
    return palette;
  };

  const setActive = (index: number) => {
    const { input, results } = ensurePalette();
    if (currentResults.length === 0) {
      activeIndex = 0;
      input.removeAttribute("aria-activedescendant");
      return;
    }

    activeIndex = (index + currentResults.length) % currentResults.length;
    const links = Array.from(
      results.querySelectorAll<HTMLAnchorElement>("[data-search-result]")
    );
    links.forEach((link, linkIndex) => {
      const active = linkIndex === activeIndex;
      link.classList.toggle("is-active", active);
      link.setAttribute("aria-selected", active ? "true" : "false");
      if (active) {
        link.scrollIntoView({ block: "nearest" });
      }
    });
    input.setAttribute(
      "aria-activedescendant",
      `search-palette-result-${activeIndex}`
    );
  };

  const renderResults = () => {
    const { input, results } = ensurePalette();
    const found = search(input.value);
    if (found === null) {
      currentResults = [];
      activeIndex = 0;
      results.replaceChildren();
      const status = document.createElement("p");
      status.className = "search-palette__empty";
      status.textContent = searchLoadFailed
        ? getUiString("dial.error", "Could not load search index.")
        : getUiString("dial.loading", "Loading…");
      results.appendChild(status);
      input.removeAttribute("aria-activedescendant");
      void ensureSearchLoaded(() => {
        if (palette?.overlay.dataset.open === "true") renderResults();
      });
      return;
    }

    currentResults = found;
    activeIndex = 0;
    results.replaceChildren();

    if (currentResults.length === 0) {
      const empty = document.createElement("p");
      empty.className = "search-palette__empty";
      empty.textContent = getUiString("search.empty", "No results found.");
      results.appendChild(empty);
      input.removeAttribute("aria-activedescendant");
      return;
    }

    currentResults.forEach((result, index) => {
      const { item, matchedTerm } = result;
      const link = document.createElement("a");
      link.id = `search-palette-result-${index}`;
      link.className = getResultClass(item);
      link.href = item.href;
      link.dataset.searchResult = String(index);

      if (item.unreviewed) {
        link.dataset.unreviewed = "true";
      }
      if (item.kind === "substance") {
        link.dataset.substance = item.href;
      } else {
        try {
          const combo = new URL(item.href, window.location.origin).searchParams.get("combo");
          if (combo) link.dataset.combo = combo;
        } catch {
          // ignore malformed href
        }
      }
      link.setAttribute("role", "option");
      link.setAttribute("aria-selected", index === activeIndex ? "true" : "false");

      const borders = createResultBorders(item);
      if (borders) link.appendChild(borders);

      const titleRow = document.createElement("span");
      titleRow.className = "search-palette__result-title";

      const name = document.createElement("span");
      name.className = "search-palette__result-name";
      name.textContent = getDisplayTitle(result);
      titleRow.appendChild(name);

      if (item.kind === "tool") {
        const typeBadge = document.createElement("span");
        typeBadge.className = "search-palette__result-type";
        typeBadge.textContent = item.typeLabel;
        titleRow.appendChild(typeBadge);
      } else if (item.kind === "substance" && item.cardKind && item.cardKind !== "substance") {
        const specialBadge = document.createElement("span");
        specialBadge.className = "search-palette__result-type search-palette__result-type--special";
        specialBadge.textContent = item.typeLabel;
        titleRow.appendChild(specialBadge);
      }

      if (item.unreviewed) {
        const badge = document.createElement("span");
        badge.className = "search-review-badge";
        badge.textContent = getUiString("review.badgeShort", "Not peer-reviewed");
        titleRow.appendChild(badge);
      }

      if (matchedTerm) {
        const match = document.createElement("span");
        match.className = "search-palette__result-match";
        match.textContent = matchedTerm;
        titleRow.appendChild(match);
      }

      const subtitle = document.createElement("span");
      subtitle.className = "search-palette__result-subtitle";
      subtitle.textContent = item.subtitle;

      link.append(titleRow, subtitle);
      link.addEventListener("pointermove", () => setActive(index));
      results.appendChild(link);
    });

    setActive(0);
  };

  const close = (options: { restoreFocus?: boolean; unlockScroll?: boolean } = {}) => {
    const { overlay } = ensurePalette();
    overlay.dataset.open = "false";
    document.documentElement.removeAttribute("data-search-palette-open");
    if (options.unlockScroll !== false) {
      unlockPageScroll();
    }
    if (
      options.restoreFocus !== false &&
      previousFocus instanceof HTMLElement
    ) {
      previousFocus.focus({ preventScroll: true });
    }
  };

  const focusSearchInput = () => {
    const { input } = ensurePalette();
    input.focus({ preventScroll: true });
    if (input.value.length > 0) {
      input.select();
    }
  };

  const open = (initialQuery = "") => {
    const { overlay, input } = ensurePalette();
    previousFocus = document.activeElement;
    lockPageScroll();
    overlay.dataset.open = "true";
    document.documentElement.setAttribute("data-search-palette-open", "");
    input.value = initialQuery;
    void ensureSearchLoaded(() => {
      if (overlay.dataset.open === "true") renderResults();
    });
    renderResults();
    // Focus synchronously so mobile browsers keep the user-gesture activation chain.
    focusSearchInput();
    window.requestAnimationFrame(() => {
      if (document.activeElement !== input) {
        focusSearchInput();
      }
    });
  };

  const navigateToActive = async () => {
    const result = currentResults[activeIndex];
    if (!result) return;
    close({ restoreFocus: false, unlockScroll: false });
    if (result.item.kind === "tool" && openToolModalFromHref(result.item.href)) {
      unlockPageScroll();
      return;
    }
    const opened = await openModalFromHref(result.item.href);
    if (!opened) {
      unlockPageScroll();
      window.location.assign(result.item.href);
    }
  };

  const selectedText = () => {
    const selection = window.getSelection()?.toString().trim() ?? "";
    return selection.length > 0 && selection.length < 80 && !selection.includes("\n")
      ? selection
      : "";
  };

  const bindTriggers = () => {
    document.querySelectorAll("[data-search-trigger]").forEach((trigger) => {
      if (!(trigger instanceof HTMLButtonElement)) return;
      if (trigger.dataset.searchTriggerBound === "true") return;

      trigger.dataset.searchTriggerBound = "true";

      const openFromTrigger = (event: Event) => {
        event.preventDefault();
        event.stopPropagation();
        open();
      };

      trigger.addEventListener("pointerenter", () => prefetchSearchPack(), { passive: true });
      trigger.addEventListener("focus", () => prefetchSearchPack(), { passive: true });
      trigger.addEventListener("pointerdown", (event) => {
        if (event.button !== 0) return;
        openFromTrigger(event);
      });
      trigger.addEventListener("click", openFromTrigger);
      trigger.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        openFromTrigger(event);
      });
    });
  };

  document.addEventListener("click", (event) => {
    const trigger =
      event.target instanceof Element
        ? event.target.closest("[data-search-trigger]")
        : null;
    if (!(trigger instanceof HTMLButtonElement)) return;

    event.preventDefault();
    open();
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bindTriggers, { once: true });
  } else {
    bindTriggers();
  }
  document.addEventListener("astro:page-load", bindTriggers);
  setModKeyHint();

  document.addEventListener("keydown", (event) => {
    const { overlay, input } = ensurePalette();
    const isFindShortcut =
      event.key.toLocaleLowerCase() === "f" && (event.metaKey || event.ctrlKey);

    if (isFindShortcut) {
      event.preventDefault();
      open(overlay.dataset.open === "true" ? input.value : selectedText());
      return;
    }

    if (overlay.dataset.open !== "true") return;

    if (event.key === "Escape") {
      event.preventDefault();
      close();
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive(activeIndex + 1);
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive(activeIndex - 1);
      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();
      navigateToActive();
    }
  });

  const { backdrop, form, input, closeButton, results } = ensurePalette();
  backdrop.addEventListener("click", close);
  closeButton.addEventListener("click", close);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    navigateToActive();
  });
  input.addEventListener("input", renderResults);
  input.addEventListener("focus", renderResults);
  results.addEventListener("click", (event) => {
    const anchor = event.target instanceof Element
      ? event.target.closest<HTMLAnchorElement>("[data-search-result]")
      : null;
    if (!anchor) return;
    event.preventDefault();
    const index = Number(anchor.dataset.searchResult ?? 0);
    activeIndex = Number.isFinite(index) ? index : 0;
    navigateToActive();
  });
}
