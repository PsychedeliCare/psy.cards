/**
 * Landing page substance list:
 * - staggered entrance
 * - category tab filtering via anime.js createLayout
 * - desktop list+detail pane (same two-column reading as /wheel)
 *
 * On compact viewports, detail still opens via the shared combo modal.
 */

import {
  animate,
  createLayout,
  stagger,
  type AutoLayout,
  type JSAnimation,
} from "animejs";
import { getPageI18n, getUiString } from "../i18n/client";
import { CARD_REQUEST_HEADERS } from "./card-request";
import { CARD_PAGE_EVENT, hostCardPager, prefetchedCard, type CardPageDetail } from "./card-pager";

const DESKTOP_MQ = "(min-width: 821px)";
const CARD_UPDATE_DEBOUNCE_MS = 160;
const UNREVIEWED_STORAGE_KEY = "psy-show-unreviewed";

let layout: AutoLayout | null = null;
let listRoot: HTMLElement | null = null;
let detailRoot: HTMLElement | null = null;
let statusRoot: HTMLElement | null = null;
let statusText: HTMLElement | null = null;
let retryButton: HTMLButtonElement | null = null;
let activeGroup = "all";
let showUnreviewed = true;
let initialised = false;
let reducedMotion = false;
let desktopQuery: MediaQueryList | null = null;
let selectedSlug = "";
let renderedSlug = "";
let requestedSlug = "";
let cardToken = 0;
let cardTimer = 0;
let cardRequest: AbortController | undefined;
let cardAnimation: JSAnimation | undefined;
/** The card a swipe or an arrow key asked for: card-pager.ts brings it in. */
let pagedSlug = "";
const cardCache = new Map<string, string>();

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function readShowUnreviewedPreference(): boolean {
  try {
    return window.localStorage.getItem(UNREVIEWED_STORAGE_KEY) !== "false";
  } catch {
    return true;
  }
}

function writeShowUnreviewedPreference(visible: boolean): void {
  try {
    window.localStorage.setItem(UNREVIEWED_STORAGE_KEY, visible ? "true" : "false");
  } catch {
    // Ignore storage errors (private mode / blocked storage).
  }
}

function isDesktop(): boolean {
  return desktopQuery?.matches ?? window.matchMedia(DESKTOP_MQ).matches;
}

function getCards(): HTMLElement[] {
  if (!listRoot) return [];
  return Array.from(listRoot.querySelectorAll<HTMLElement>("[data-list-card]"));
}

function setTabState(tabId: string): void {
  document.querySelectorAll<HTMLElement>("[data-landing-nav] [data-tab]").forEach((tab) => {
    const active = tab.dataset.tab === tabId;
    tab.classList.toggle("is-active", active);
    tab.setAttribute("aria-selected", active ? "true" : "false");
    tab.setAttribute("aria-pressed", active ? "true" : "false");
  });
}

/** Height of everything pinned above the list, including the fade below the bar. */
function stickyListOffset(): number {
  const chrome = document.querySelector<HTMLElement>(".browse-chrome");
  if (!chrome) {
    return document.querySelector(".site-header")?.getBoundingClientRect().height ?? 0;
  }
  const style = getComputedStyle(chrome);
  const stickyTop = Number.parseFloat(style.top) || 0;
  const scrim = Number.parseFloat(style.getPropertyValue("--browse-scrim")) || 0;
  return stickyTop + chrome.getBoundingClientRect().height + scrim;
}

function layoutDocumentTop(el: HTMLElement): number {
  const parent = el.offsetParent;
  if (parent instanceof HTMLElement) {
    return parent.getBoundingClientRect().top + window.scrollY + el.offsetTop;
  }
  return el.getBoundingClientRect().top + window.scrollY;
}

function scrollFirstItemIntoView(): void {
  const firstVisible = getCards().find(
    (card) => !card.classList.contains("is-filtered-out")
  );
  if (!firstVisible) return;
  const top = Math.max(0, layoutDocumentTop(firstVisible) - stickyListOffset());
  window.scrollTo({ top, behavior: "auto" });
}

function scrollReadingToTop(): void {
  document.querySelector(".browse-reading")?.scrollTo({ top: 0, behavior: "auto" });
}

function cardMatchesFilter(card: HTMLElement, group: string): boolean {
  const isUnreviewedCard = card.dataset.unreviewed === "true";
  if (!showUnreviewed && isUnreviewedCard) return false;
  if (group === "all") return true;
  if (group === "unreviewed") return isUnreviewedCard;
  return card.dataset.group === group;
}

function applyFilter(
  group: string,
  options: { animate?: boolean; scroll?: boolean } = {}
): void {
  const { animate: shouldAnimate = true, scroll = true } = options;
  activeGroup = group;
  setTabState(group);

  const run = () => {
    for (const card of getCards()) {
      const matches = cardMatchesFilter(card, group);
      card.classList.toggle("is-filtered-out", !matches);
    }
  };

  if (!shouldAnimate || !layout || reducedMotion) {
    run();
    if (scroll) scrollFirstItemIntoView();
    return;
  }

  layout.update(run, {
    duration: 420,
    delay: stagger(28, { from: "first" }),
    ease: "out(3)",
    enterFrom: { opacity: 0, scale: 0.96 },
    leaveTo: { opacity: 0, scale: 0.96 },
  });
  if (scroll) requestAnimationFrame(scrollFirstItemIntoView);
}

function applyShowUnreviewed(
  visible: boolean,
  options: { animate?: boolean; persist?: boolean } = {}
): void {
  const { animate: shouldAnimate = true, persist = false } = options;
  showUnreviewed = visible;

  if (persist) {
    writeShowUnreviewedPreference(visible);
  }

  const toggle = document.querySelector<HTMLInputElement>("[data-landing-unreviewed-toggle]");
  if (toggle) {
    toggle.checked = visible;
  }

  const unreviewedTab = document.querySelector<HTMLElement>(
    '[data-landing-nav] [data-tab="unreviewed"]'
  );
  if (unreviewedTab) {
    unreviewedTab.hidden = !visible;
  }

  if (!visible && activeGroup === "unreviewed") {
    activeGroup = "all";
  }

  applyFilter(activeGroup, { animate: shouldAnimate, scroll: false });

  if (!visible && selectedSlug) {
    const selectedCard = getCards().find((card) => card.dataset.slug === selectedSlug);
    if (selectedCard?.dataset.unreviewed === "true") {
      const firstReviewed =
        getCards().find(
          (card) =>
            !card.classList.contains("is-filtered-out") &&
            card.dataset.unreviewed !== "true"
        ) ?? getCards().find((card) => card.dataset.unreviewed !== "true");
      if (firstReviewed?.dataset.slug) {
        scheduleCardUpdate(firstReviewed.dataset.slug, false);
      }
    }
  }
}

function runEntrance(): void {
  const allCards = getCards();
  if (!allCards.length) return;

  for (const card of allCards) {
    card.style.opacity = "1";
    card.style.transform = "";
  }

  const visibleCards = allCards.filter(
    (card) => !card.classList.contains("is-filtered-out")
  );
  if (!visibleCards.length || reducedMotion) return;

  for (const card of visibleCards) {
    card.style.opacity = "0";
  }

  animate(visibleCards, {
    opacity: [0, 1],
    y: [18, 0],
    delay: stagger(40, { from: "first" }),
    duration: 520,
    ease: "out(3)",
  });
}

function handleTabClick(event: MouseEvent): void {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const tab = target.closest<HTMLElement>("[data-tab]");
  if (!tab || !tab.closest("[data-landing-nav]") || !tab.dataset.tab) return;
  event.preventDefault();

  const next = tab.dataset.tab;
  if (next === activeGroup) return;
  applyFilter(next);
}

function setSelection(slug: string): void {
  selectedSlug = slug;
  for (const card of getCards()) {
    const selected = card.dataset.slug === slug;
    card.classList.toggle("is-selected", selected);
    const link = card.querySelector<HTMLElement>("[data-list-card-open]");
    if (selected) {
      link?.setAttribute("aria-current", "true");
    } else {
      link?.removeAttribute("aria-current");
    }
  }
}

function setCardStatus(message?: string, failed = false): void {
  if (statusRoot) statusRoot.hidden = !message;
  if (statusText) statusText.textContent = message ?? "";
  if (retryButton) retryButton.hidden = !failed;
  detailRoot?.setAttribute("aria-busy", message && !failed ? "true" : "false");
}

function routeFor(slug: string): string {
  const url = new URL(window.location.href);
  url.searchParams.set("s", slug);
  url.hash = "";
  return `${url.pathname}${url.search}`;
}

function pushSelection(slug: string): void {
  const next = routeFor(slug);
  const current = `${window.location.pathname}${window.location.search}`;
  if (current === next) return;
  history.pushState({ psyList: slug }, "", next);
}

function scheduleCardUpdate(slug: string, push: boolean, immediate = false): void {
  if (!immediate) pagedSlug = "";
  requestedSlug = slug;
  setSelection(slug);
  ++cardToken;
  cardRequest?.abort();
  window.clearTimeout(cardTimer);
  setCardStatus();
  if (!detailRoot || slug === renderedSlug) {
    if (push) pushSelection(slug);
    return;
  }
  scrollReadingToTop();
  if (immediate) {
    void updateCard(slug, push);
    return;
  }
  cardTimer = window.setTimeout(() => {
    void updateCard(slug, push);
  }, CARD_UPDATE_DEBOUNCE_MS);
}

async function updateCard(slug: string, push: boolean): Promise<void> {
  if (!detailRoot || slug === renderedSlug) {
    if (push) pushSelection(slug);
    return;
  }
  const token = ++cardToken;
  const pageI18n = getPageI18n();
  const locale = pageI18n?.locale ?? "en";
  const localePrefix = locale === "en" ? "" : `/${locale}`;
  setCardStatus(getUiString("dial.loading", "Loading substance card…"));
  let html = cardCache.get(slug);
  if (html === undefined) {
    // Paging fetches the next card ahead of the swipe (card-pager.ts).
    const ahead = await prefetchedCard(slug);
    if (token !== cardToken) return;
    if (ahead) {
      html = ahead;
      cardCache.set(slug, ahead);
    }
  }
  if (html === undefined) {
    cardRequest = new AbortController();
    try {
      const res = await fetch(`${localePrefix}/card/${slug}`, {
        headers: CARD_REQUEST_HEADERS,
        signal: cardRequest.signal,
      });
      if (!res.ok) throw new Error("Card unavailable");
      const doc = new DOMParser().parseFromString(await res.text(), "text/html");
      html = doc.querySelector("[data-card-fragment]")?.innerHTML;
      if (!html) throw new Error("Card unavailable");
      cardCache.set(slug, html);
    } catch {
      if (token === cardToken) {
        setCardStatus(getUiString("dial.error", "The card could not be loaded. Try again."), true);
      }
      return;
    }
  }
  if (token !== cardToken || slug !== requestedSlug || !html) return;
  cardAnimation?.revert();
  detailRoot.innerHTML = html;
  renderedSlug = slug;
  scrollReadingToTop();
  setCardStatus();
  if (push) pushSelection(slug);
  const paged = pagedSlug === slug;
  pagedSlug = "";
  // A paged card slides in from the side it came from instead.
  if (!reducedMotion && !paged) {
    cardAnimation = animate(detailRoot, {
      opacity: [0, 1],
      y: [12, 0],
      duration: 320,
      ease: "outCubic",
      onComplete: (animation) => animation.revert(),
    });
  }
}

function handleListClick(event: MouseEvent): void {
  if (!isDesktop()) return;
  if (event.defaultPrevented || event.button !== 0) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const target = event.target;
  if (!(target instanceof Element)) return;
  const link = target.closest<HTMLAnchorElement>("[data-list-card-open]");
  if (!link || !listRoot?.contains(link)) return;
  const card = link.closest<HTMLElement>("[data-list-card]");
  const slug = card?.dataset.slug;
  if (!slug) return;
  event.preventDefault();
  scheduleCardUpdate(slug, true);
}

/** The list as it shows: paging skips what the filters hide. */
function visibleSlugs(): string[] {
  return getCards()
    .filter((card) => cardMatchesFilter(card, activeGroup))
    .map((card) => card.dataset.slug ?? "")
    .filter(Boolean);
}

/** A swipe or an arrow key on the detail card asks for the substance next to it. */
function handleCardPage(event: Event): void {
  const deck = event.target;
  if (!detailRoot || !(deck instanceof Node) || !detailRoot.contains(deck)) return;
  const slug = (event as CustomEvent<CardPageDetail>).detail?.slug;
  const card = slug ? getCards().find((item) => item.dataset.slug === slug) : undefined;
  if (!slug || !card) return;
  event.preventDefault();
  pagedSlug = slug;
  scheduleCardUpdate(slug, true, true);
  card.scrollIntoView({ block: "nearest" });
}

function slugFromLocation(): string | null {
  return new URL(window.location.href).searchParams.get("s");
}

function handlePopState(): void {
  if (!detailRoot) return;
  const slug = slugFromLocation() ?? detailRoot.dataset.initialSlug ?? "";
  if (!slug) return;
  scheduleCardUpdate(slug, false);
}

export function initBrowseSwitch(): void {
  document.querySelector("[data-browse-switch]")?.addEventListener(
    "click",
    (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const link = target.closest<HTMLAnchorElement>("a[data-browse-view]");
      if (!link) return;
      const slug = slugFromLocation();
      if (!slug) return;
      const url = new URL(link.getAttribute("href") ?? link.href, window.location.origin);
      url.searchParams.set("s", slug);
      link.href = `${url.pathname}${url.search}`;
    },
    true
  );
}

export function initLandingCards(): void {
  if (initialised) return;
  listRoot = document.querySelector<HTMLElement>("[data-substance-list]");
  if (!listRoot) return;
  initialised = true;

  reducedMotion = prefersReducedMotion();
  desktopQuery = window.matchMedia(DESKTOP_MQ);
  detailRoot = document.querySelector<HTMLElement>("[data-list-detail]");
  statusRoot = document.querySelector<HTMLElement>("[data-list-status]");
  statusText = document.querySelector<HTMLElement>("[data-list-status-text]");
  retryButton = document.querySelector<HTMLButtonElement>("[data-list-retry]");

  document.querySelector("[data-landing-nav]")?.addEventListener("click", handleTabClick);
  listRoot.addEventListener("click", handleListClick);
  retryButton?.addEventListener("click", () => {
    if (requestedSlug) void updateCard(requestedSlug, false);
  });

  if (detailRoot) {
    const initial = detailRoot.dataset.initialSlug ?? "";
    if (initial) {
      cardCache.set(initial, detailRoot.innerHTML);
      renderedSlug = initial;
      requestedSlug = initial;
    }
    const requested = slugFromLocation();
    const bootSlug =
      requested && getCards().some((card) => card.dataset.slug === requested)
        ? requested
        : initial;
    if (bootSlug) {
      setSelection(bootSlug);
      if (bootSlug !== renderedSlug) {
        // updateCard drops responses for anything but the requested slug.
        requestedSlug = bootSlug;
        void updateCard(bootSlug, false);
      }
      if (isDesktop() && !new URL(window.location.href).searchParams.has("combo")) {
        history.replaceState({ psyList: bootSlug }, "", routeFor(bootSlug));
      }
    }
    window.addEventListener("popstate", handlePopState);
    hostCardPager(detailRoot, { order: visibleSlugs });
    document.addEventListener(CARD_PAGE_EVENT, handleCardPage);
  }

  const unreviewedToggle = document.querySelector<HTMLInputElement>(
    "[data-landing-unreviewed-toggle]"
  );
  unreviewedToggle?.addEventListener("change", () => {
    applyShowUnreviewed(unreviewedToggle.checked, { animate: true, persist: true });
  });

  try {
    layout = createLayout(listRoot, {
      children: "[data-list-card]",
      duration: 420,
      ease: "out(3)",
      enterFrom: { opacity: 0, scale: 0.96 },
      leaveTo: { opacity: 0, scale: 0.96 },
    });
  } catch {
    layout = null;
  }

  applyShowUnreviewed(readShowUnreviewedPreference(), {
    animate: false,
    persist: false,
  });

  runEntrance();
}
