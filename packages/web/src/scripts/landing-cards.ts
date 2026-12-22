/**
 * Substances page (/substances):
 * - Default mode ("stacks" / Categories): 8 scroll-snapping category columns
 *   (7 Drug Wheel + 1 Medication), each with title, description and a swipeable
 *   stack of scaled-down real substance cards. Tapping a card opens the full
 *   two-sided modal (showing both sides when space allows).
 * - Detail mode ("detail" / List): classic List + Detail view, shown when the
 *   user clicks the List pill or visits ?view=list or ?s=<slug>.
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
const SWIPE_THRESHOLD_PX = 36;
const STACK_CARD_REF_WIDTH = 400;
const STACKS_IMAGE_TIMEOUT_MS = 280;
const STACKS_MOLECULES_TIMEOUT_MS = 1800;
const STACKS_SETTLE_MS = 880;
const STACKS_SETTLE_REDUCED_MS = 180;

let layout: AutoLayout | null = null;
let pageRoot: HTMLElement | null = null;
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
let pagedSlug = "";
let stacksUpdater: (() => void) | null = null;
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

function ensureLayout(): void {
  if (layout || !listRoot || pageRoot?.dataset.browseMode !== "detail") return;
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
}

function setTabState(tabId: string): void {
  document.querySelectorAll<HTMLElement>("[data-landing-nav] [data-tab]").forEach((tab) => {
    const active = tab.dataset.tab === tabId;
    tab.classList.toggle("is-active", active);
    tab.setAttribute("aria-selected", active ? "true" : "false");
    tab.setAttribute("aria-pressed", active ? "true" : "false");
  });
}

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

  if (!shouldAnimate || !layout || reducedMotion || pageRoot?.dataset.browseMode !== "detail") {
    run();
    if (scroll && pageRoot?.dataset.browseMode === "detail") scrollFirstItemIntoView();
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
  if (pageRoot) delete pageRoot.dataset.hideUnreviewed;

  if (persist) {
    writeShowUnreviewedPreference(visible);
  }

  document
    .querySelectorAll<HTMLInputElement>("[data-landing-unreviewed-toggle]")
    .forEach((toggle) => {
      toggle.checked = visible;
    });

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
  stacksUpdater?.();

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

function isSubstancesPath(): boolean {
  const path = window.location.pathname;
  return /\/substances\/?$/.test(path);
}

function setBrowseSwitchActive(active: "categories" | "list" | "wheel"): void {
  document.querySelectorAll<HTMLAnchorElement>("[data-browse-switch] a[data-browse-view]").forEach((link) => {
    const isActive = link.dataset.browseView === active;
    link.classList.toggle("is-active", isActive);
    if (isActive) {
      link.setAttribute("aria-current", "page");
    } else {
      link.removeAttribute("aria-current");
    }
  });
}

function routeFor(slug: string): string {
  const url = new URL(window.location.href);
  url.searchParams.delete("view");
  url.searchParams.set("s", slug);
  url.hash = "";
  return `${url.pathname}${url.search}`;
}

function stacksRoute(): string {
  const url = new URL(window.location.href);
  url.searchParams.delete("s");
  url.searchParams.delete("view");
  url.hash = "";
  return `${url.pathname}${url.search}`;
}

function listRoute(): string {
  const url = new URL(window.location.href);
  url.searchParams.delete("s");
  url.searchParams.set("view", "list");
  url.hash = "";
  return `${url.pathname}${url.search}`;
}

function pushSelection(slug: string): void {
  const next = routeFor(slug);
  const current = `${window.location.pathname}${window.location.search}`;
  if (current === next) return;
  history.pushState({ psyList: slug }, "", next);
}

function enterDetailMode(slug: string, push: boolean): void {
  if (!pageRoot) return;
  pageRoot.dataset.browseMode = "detail";
  setBrowseSwitchActive("list");
  ensureLayout();
  scheduleCardUpdate(slug, push, true);
  requestAnimationFrame(() => {
    const card = getCards().find((item) => item.dataset.slug === slug);
    card?.scrollIntoView({ block: "nearest" });
  });
}

function enterListMode(push: boolean): void {
  if (!pageRoot) return;
  pageRoot.dataset.browseMode = "detail";
  setBrowseSwitchActive("list");
  ensureLayout();
  if (push) {
    const next = selectedSlug ? routeFor(selectedSlug) : listRoute();
    const current = `${window.location.pathname}${window.location.search}`;
    if (current !== next) history.pushState({ psyList: selectedSlug || true }, "", next);
  }
}

function enterStacksMode(push: boolean): void {
  if (!pageRoot) return;
  pageRoot.dataset.browseMode = "stacks";
  setBrowseSwitchActive("categories");
  stacksUpdater?.();
  if (push) {
    const next = stacksRoute();
    const current = `${window.location.pathname}${window.location.search}`;
    if (current !== next) history.pushState({ psyStacks: true }, "", next);
  }
  window.scrollTo({ top: 0, behavior: "auto" });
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

function visibleSlugs(): string[] {
  return getCards()
    .filter((card) => cardMatchesFilter(card, activeGroup))
    .map((card) => card.dataset.slug ?? "")
    .filter(Boolean);
}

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

function viewFromLocation(): string | null {
  return new URL(window.location.href).searchParams.get("view");
}

function handlePopState(): void {
  if (!isSubstancesPath()) return;
  const slug = slugFromLocation();
  if (slug && getCards().some((card) => card.dataset.slug === slug)) {
    enterDetailMode(slug, false);
  } else if (viewFromLocation() === "list") {
    enterListMode(false);
  } else {
    enterStacksMode(false);
  }
}

/* ---------- 8-category swipeable A6 card stacks ---------- */

function preloadHologramMask(slug: string): Promise<void> {
  if (!slug || typeof Image === "undefined") return Promise.resolve();
  const isHdr =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("screen and (dynamic-range: high)").matches;
  const src = isHdr ? `/assets/hdr/holograms/${slug}.avif` : `/assets/holograms/${slug}.png`;
  return new Promise((resolve) => {
    const img = new Image();
    const done = () => resolve();
    img.onload = done;
    img.onerror = done;
    img.src = src;
    if (img.complete) {
      resolve();
      return;
    }
    if (typeof img.decode === "function") {
      img.decode().then(done, done);
    }
  });
}

/**
 * Waits for SmilesDrawer (`smiles-drawer.ts`) to finish synchronous SVG draws
 * on pending `.molecule-figure` elements so its main-thread batch never
 * swallows the staggered CSS entrance transition frames.
 */
function waitForMoleculesReady(timeoutMs: number): Promise<void> {
  const hasPending = () =>
    Boolean(
      document.querySelector(
        '.molecule-figure[data-smiles]:not([data-smiles=""]):not([data-molecule-rendered])'
      )
    );

  if (!hasPending() || typeof MutationObserver === "undefined") {
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    let finished = false;
    let timer = 0;
    const done = () => {
      if (finished) return;
      finished = true;
      window.clearTimeout(timer);
      observer.disconnect();
      resolve();
    };
    const observer = new MutationObserver(() => {
      if (!hasPending()) done();
    });
    observer.observe(document.body, {
      subtree: true,
      attributes: true,
      attributeFilter: ["data-molecule-rendered"],
    });
    timer = window.setTimeout(done, timeoutMs);
    if (!hasPending()) done();
  });
}

function initCategoryStacks(): () => void {
  const stacksRoot = document.querySelector<HTMLElement>("[data-cat-stacks]");
  const cols = [...document.querySelectorAll<HTMLElement>("[data-cat-col]")];
  if (cols.length === 0) return () => {};

  const decks: HTMLElement[] = [];
  const updateDeckScale = (deck: HTMLElement) => {
    const w = deck.clientWidth;
    if (w > 0) {
      deck.style.setProperty("--cat-scale", (w / STACK_CARD_REF_WIDTH).toFixed(4));
    }
  };
  const resizeObserver =
    typeof ResizeObserver === "function"
      ? new ResizeObserver((entries) => {
          for (const entry of entries) {
            if (entry.target instanceof HTMLElement) {
              updateDeckScale(entry.target);
            }
          }
        })
      : null;

  let revealStarted = false;
  let settleTimer = 0;

  const settleImmediately = () => {
    if (!stacksRoot || stacksRoot.dataset.stacksState === "settled") return;
    window.clearTimeout(settleTimer);
    stacksRoot.dataset.stacksState = "settled";
  };

  const revealWhenReady = () => {
    if (revealStarted || !stacksRoot) return;
    if (stacksRoot.dataset.stacksState !== "loading") return;
    if (pageRoot?.dataset.browseMode === "detail") return;
    revealStarted = true;

    const topSlugs = cols
      .filter((col) => !col.hidden)
      .map((col) => col.querySelector<HTMLElement>('[data-stack-card][data-depth="0"]')?.dataset.slug ?? "")
      .filter(Boolean);

    const hologramsReady = Promise.race([
      Promise.allSettled(topSlugs.map(preloadHologramMask)),
      new Promise<void>((resolve) => {
        window.setTimeout(resolve, STACKS_IMAGE_TIMEOUT_MS);
      }),
    ]);
    const moleculesReady = waitForMoleculesReady(STACKS_MOLECULES_TIMEOUT_MS);

    void Promise.all([hologramsReady, moleculesReady]).then(() => {
      // Yield a macrotask + double rAF so trailing SmilesDrawer microtasks
      // finish and a clean pre-transition frame is committed while idle.
      window.setTimeout(() => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            decks.forEach(updateDeckScale);
            if (!stacksRoot || stacksRoot.dataset.stacksState !== "loading") return;
            stacksRoot.dataset.stacksState = "ready";
            window.clearTimeout(settleTimer);
            settleTimer = window.setTimeout(
              settleImmediately,
              reducedMotion ? STACKS_SETTLE_REDUCED_MS : STACKS_SETTLE_MS
            );
          });
        });
      }, 0);
    });
  };

  const updaters: Array<() => void> = [];

  for (const col of cols) {
    const deck = col.querySelector<HTMLElement>("[data-cat-deck]");
    const allCards = [...col.querySelectorAll<HTMLElement>("[data-stack-card]")];
    const controls = col.querySelector<HTMLElement>("[data-cat-controls]");
    const indexEl = col.querySelector<HTMLElement>("[data-cat-index]");
    const countEl = col.querySelector<HTMLElement>("[data-cat-count]");
    const prevBtn = col.querySelector<HTMLButtonElement>("[data-cat-prev]");
    const nextBtn = col.querySelector<HTMLButtonElement>("[data-cat-next]");
    if (!deck || allCards.length === 0) continue;

    decks.push(deck);
    updateDeckScale(deck);
    resizeObserver?.observe(deck);

    let activeIndex = 0;
    let dragged = false;
    let dragCard: HTMLElement | null = null;
    let pointerId: number | null = null;
    let startX = 0;
    let startY = 0;
    let lockedHorizontal = false;
    let dx = 0;

    const getVisible = () =>
      allCards.filter((card) => showUnreviewed || card.dataset.unreviewed !== "true");

    const renderStack = () => {
      const visible = getVisible();
      allCards.forEach((card) => {
        const hide = !showUnreviewed && card.dataset.unreviewed === "true";
        card.classList.toggle("is-filtered-out", hide);
        if (hide) card.dataset.depth = "hidden";
      });

      col.hidden = visible.length === 0;
      if (countEl) countEl.textContent = String(visible.length);
      if (controls) controls.hidden = visible.length <= 1;
      if (visible.length === 0) return;

      activeIndex = ((activeIndex % visible.length) + visible.length) % visible.length;
      if (indexEl) indexEl.textContent = `${activeIndex + 1} / ${visible.length}`;

      visible.forEach((card, i) => {
        const rel = (i - activeIndex + visible.length) % visible.length;
        card.dataset.depth = rel === 0 ? "0" : rel === 1 ? "1" : rel === 2 ? "2" : "hidden";
        card.style.transform = "";
        card.style.opacity = "";
      });
    };

    const step = (delta: 1 | -1) => {
      const visible = getVisible();
      if (visible.length <= 1) return;
      if (stacksRoot?.dataset.stacksState === "ready") settleImmediately();
      activeIndex = (activeIndex + delta + visible.length) % visible.length;
      renderStack();
    };

    prevBtn?.addEventListener("click", () => step(-1));
    nextBtn?.addEventListener("click", () => step(1));

    // Horizontal swipe on top card (vertical scroll stays free via touch-action: pan-y).
    deck.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 && event.pointerType === "mouse") return;
      const visible = getVisible();
      if (visible.length <= 1) return;
      const top = visible[activeIndex];
      if (!top || !top.contains(event.target as Node)) return;
      if (stacksRoot?.dataset.stacksState === "ready") settleImmediately();
      pointerId = event.pointerId;
      dragCard = top;
      startX = event.clientX;
      startY = event.clientY;
      dx = 0;
      dragged = false;
      lockedHorizontal = false;
    });

    deck.addEventListener("pointermove", (event) => {
      if (pointerId !== event.pointerId || !dragCard) return;
      const moveX = event.clientX - startX;
      const moveY = event.clientY - startY;
      if (!lockedHorizontal) {
        if (Math.abs(moveX) < 10 && Math.abs(moveY) < 10) return;
        if (Math.abs(moveY) > Math.abs(moveX)) {
          pointerId = null;
          dragCard = null;
          return;
        }
        lockedHorizontal = true;
        dragged = true;
        dragCard.classList.add("is-dragging");
        try {
          dragCard.setPointerCapture(event.pointerId);
        } catch {
          // Ignore capture errors on synthetic pointers.
        }
      }
      dx = moveX;
      const rotate = dx * 0.045;
      dragCard.style.transform = `translate3d(${dx.toFixed(1)}px, ${Math.min(18, Math.abs(dx) * 0.08).toFixed(1)}px, 0) rotate(${rotate.toFixed(2)}deg)`;
    });

    const endDrag = (event: PointerEvent) => {
      if (pointerId !== event.pointerId || !dragCard) return;
      const card = dragCard;
      const deltaX = dx;
      card.classList.remove("is-dragging");
      pointerId = null;
      dragCard = null;
      dx = 0;

      if (!lockedHorizontal) return;
      if (Math.abs(deltaX) >= SWIPE_THRESHOLD_PX) {
        step(deltaX < 0 ? 1 : -1);
      } else {
        card.style.transform = "";
      }
    };

    deck.addEventListener("pointerup", endDrag);
    deck.addEventListener("pointercancel", endDrag);

    // Prevent a swipe release from opening the card modal; normal taps bubble to combo-modal.ts.
    deck.addEventListener(
      "click",
      (event) => {
        if (dragged) {
          dragged = false;
          event.preventDefault();
          event.stopImmediatePropagation();
        }
      },
      true
    );

    renderStack();
    updaters.push(() => {
      updateDeckScale(deck);
      renderStack();
    });
  }

  return () => {
    updaters.forEach((fn) => fn());
    decks.forEach(updateDeckScale);
    revealWhenReady();
  };
}

export function initBrowseSwitch(): void {
  const isBrowsePage = Boolean(document.querySelector("[data-browse-page]"));
  document.querySelectorAll<HTMLElement>("[data-browse-switch]").forEach((nav) => {
    nav.addEventListener(
      "click",
      (event) => {
        if (event.defaultPrevented || event.button !== 0) return;
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const target = event.target;
        if (!(target instanceof Element)) return;
        const link = target.closest<HTMLAnchorElement>("a[data-browse-view]");
        if (!link) return;
        const view = link.dataset.browseView;

        if (isBrowsePage) {
          if (view === "categories") {
            event.preventDefault();
            enterStacksMode(true);
            return;
          }
          if (view === "list") {
            event.preventDefault();
            enterListMode(true);
            return;
          }
        }

        // Preserve ?s=<slug> when switching between List and Wheel, never on Categories.
        if (view === "categories") return;
        const slug = slugFromLocation();
        if (!slug) return;
        const url = new URL(link.getAttribute("href") ?? link.href, window.location.origin);
        url.searchParams.set("s", slug);
        link.href = `${url.pathname}${url.search}`;
      },
      true
    );
  });
}

export function initLandingCards(): void {
  if (initialised) return;
  pageRoot = document.querySelector<HTMLElement>("[data-browse-page]");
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
  document.querySelector("[data-landing-tabs]")?.addEventListener("valuechange", (event) => {
    if (!(event instanceof CustomEvent)) return;
    const next = String((event.detail as { value?: string | null })?.value ?? "");
    if (next && next !== activeGroup) applyFilter(next);
  });
  listRoot.addEventListener("click", handleListClick);
  retryButton?.addEventListener("click", () => {
    if (requestedSlug) void updateCard(requestedSlug, false);
  });
  document
    .querySelector("[data-browse-back-stacks]")
    ?.addEventListener("click", () => enterStacksMode(true));

  if (detailRoot) {
    const initial = detailRoot.dataset.initialSlug ?? "";
    if (initial) {
      cardCache.set(initial, detailRoot.innerHTML);
      renderedSlug = initial;
      requestedSlug = initial;
    }
    const requested = slugFromLocation();
    if (requested && getCards().some((card) => card.dataset.slug === requested)) {
      if (pageRoot) pageRoot.dataset.browseMode = "detail";
      setBrowseSwitchActive("list");
      setSelection(requested);
      if (requested !== renderedSlug) {
        requestedSlug = requested;
        void updateCard(requested, false);
      }
      ensureLayout();
    } else if (viewFromLocation() === "list") {
      if (pageRoot) pageRoot.dataset.browseMode = "detail";
      setBrowseSwitchActive("list");
      ensureLayout();
    } else if (pageRoot) {
      pageRoot.dataset.browseMode = "stacks";
      setBrowseSwitchActive("categories");
    }
    window.addEventListener("popstate", handlePopState);
    hostCardPager(detailRoot, { order: visibleSlugs });
    document.addEventListener(CARD_PAGE_EVENT, handleCardPage);
  }

  document
    .querySelectorAll<HTMLInputElement>("[data-landing-unreviewed-toggle]")
    .forEach((toggle) => {
      toggle.addEventListener("change", () => {
        applyShowUnreviewed(toggle.checked, { animate: true, persist: true });
      });
    });

  showUnreviewed = readShowUnreviewedPreference();
  stacksUpdater = initCategoryStacks();

  applyShowUnreviewed(showUnreviewed, {
    animate: false,
    persist: false,
  });
}
