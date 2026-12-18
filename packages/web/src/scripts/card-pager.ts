/**
 * Paging between substance cards, the way a booklet reads (lib/card-paging.ts).
 *
 * A swipe on a card (substance-card.ts tracks the finger) or an arrow key in
 * the two-sided layout becomes a `psy:card-page` event on the deck, with
 * `{ slug, direction, side }`. Whatever shows the card, its "host", swaps it
 * with what it already has and claims the event with `preventDefault()`:
 * the card modal (combo-modal.ts), the list's detail pane (landing-cards.ts)
 * and the wheel (substance-dial.ts). Unclaimed, the card springs back.
 *
 * This module only moves the card: it follows the finger, sends the old card
 * off, slides the new one in on the side it was asked for, fetches the cards
 * a reader is heading to, and hints at them on touch screens. Under reduced
 * motion the swap is instant.
 */

import { getPageI18n } from "../i18n/client";
import {
  bookletNeighbours,
  bookletStep,
  dragOffset,
  swipeDirection,
  type CardSide,
  type PageDirection,
  type PageStep,
} from "../lib/card-paging";
import { CARD_REQUEST_HEADERS } from "./card-request";

export const CARD_PAGE_EVENT = "psy:card-page";

export type CardPageDetail = {
  /** The substance to show. */
  slug: string;
  /** -1 when the reader travels forward, 1 when they travel back. */
  direction: PageDirection;
  /** The side the new card arrives on; this module sets it once the card is there. */
  side: CardSide;
};

type HostOptions = {
  /** The order closes into a ring (the wheel). */
  wrap?: boolean;
  /** Slugs in the order this host shows them; the page's substance list by default. */
  order?: () => string[];
};

type Arrival = CardPageDetail & {
  from: HTMLElement;
  observer: MutationObserver;
  timer: number;
  /** Holds the old card out of sight until the new one lands. */
  leaving?: Animation;
};

type Drag = {
  card: HTMLElement;
  width: number;
  steps: Partial<Record<PageDirection, PageStep>>;
};

const DECK = "[data-psy-deck]";
const HOST = "[data-card-pager]";
const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";
const SETTLE_MS = 320;
const ARRIVE_MS = 300;
/** A card that has not come by then is not coming: the old one returns. */
const ARRIVAL_TIMEOUT_MS = 6000;
const PREFETCH_LIMIT = 6;

const hosts = new WeakMap<HTMLElement, HostOptions>();
const arrivals = new WeakMap<HTMLElement, Arrival>();
const drags = new WeakMap<HTMLElement, Drag>();
const settling = new WeakMap<HTMLElement, number>();
const fragments = new Map<string, Promise<string | null>>();
let groups: Map<string, string> | undefined;
let initialised = false;

/* ---------- The deck and its host ---------- */

function substanceGroups(): Map<string, string> {
  groups ??= new Map((getPageI18n()?.columns ?? []).map((column) => [column.slug, column.group]));
  return groups;
}

function reducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function hostOf(deck: HTMLElement): HTMLElement | null {
  return deck.closest<HTMLElement>(HOST);
}

function slugOf(deck: HTMLElement): string {
  return deck.closest<HTMLElement>("[data-substance-slug]")?.dataset.substanceSlug ?? "";
}

function sideOf(deck: HTMLElement): CardSide {
  return deck.querySelector<HTMLInputElement>('.psy-deck__radio[value="back"]')?.checked ? "back" : "front";
}

function cardOf(deck: HTMLElement): HTMLElement | null {
  return deck.querySelector<HTMLElement>(":scope > .psy-card");
}

function orderOf(host: HTMLElement): { slugs: string[]; wrap: boolean } {
  const options = hosts.get(host);
  return { slugs: options?.order?.() ?? [...substanceGroups().keys()], wrap: Boolean(options?.wrap) };
}

/** Both sides show at once: the side tabs are gone. */
export function isSpreadDeck(deck: HTMLElement): boolean {
  const tabs = deck.querySelector<HTMLElement>(".psy-deck__tabs");
  return !tabs || getComputedStyle(tabs).display === "none";
}

/** The card can be paged: something on this page swaps it. */
export function canPageCard(deck: HTMLElement): boolean {
  return Boolean(hostOf(deck));
}

/** One short tick on phones, as when a card is pulled out of the table. */
export function hapticTick(): void {
  if (!window.matchMedia("(pointer: coarse)").matches) return;
  // Browsers refuse (and log) a vibration before the first tap on the page.
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  navigator.vibrate?.(6);
}

/**
 * Declares `root` as a place whose card this module may page: the host then
 * answers `psy:card-page` events from the decks inside it.
 */
export function hostCardPager(root: HTMLElement | null, options: HostOptions = {}): void {
  if (!root) return;
  hosts.set(root, options);
  root.dataset.cardPager = options.wrap ? "wrap" : "";
  syncCardPagerDecks(root);
}

/** What one step in `direction` does to this card, counting a card still on its way. */
export function cardPageStep(deck: HTMLElement, direction: PageDirection, spread = isSpreadDeck(deck)): PageStep {
  const host = hostOf(deck);
  if (!host) return { kind: "none" };
  const arrival = arrivals.get(host);
  return bookletStep(
    {
      ...orderOf(host),
      slug: arrival?.slug ?? slugOf(deck),
      side: arrival?.side ?? sideOf(deck),
      spread,
    },
    direction
  );
}

/* ---------- Cards fetched ahead ---------- */

function cardUrl(slug: string): string {
  const locale = getPageI18n()?.locale ?? "en";
  return `${locale === "en" ? "" : `/${locale}`}/card/${slug}`;
}

function savesData(): boolean {
  return Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData);
}

function prefetchCard(slug: string): void {
  if (fragments.has(slug)) return;
  const html = fetch(cardUrl(slug), { headers: CARD_REQUEST_HEADERS })
    .then(async (res) => {
      if (!res.ok) return null;
      const doc = new DOMParser().parseFromString(await res.text(), "text/html");
      return doc.querySelector("[data-card-fragment]")?.innerHTML || null;
    })
    .catch(() => null);
  fragments.set(slug, html);
  // A failure is forgotten, so the host's own request gets its turn.
  void html.then((value) => {
    if (value === null && fragments.get(slug) === html) fragments.delete(slug);
  });
  for (const key of fragments.keys()) {
    if (fragments.size <= PREFETCH_LIMIT) break;
    fragments.delete(key);
  }
}

/**
 * The markup of a card fetched ahead (the inside of its `[data-card-fragment]`),
 * or `undefined` when nobody asked for it. Hosts try this before their own request.
 */
export function prefetchedCard(slug: string): Promise<string | null> | undefined {
  return fragments.get(slug);
}

/**
 * Fetches the substances next to this card: both, or only the one the reader
 * is travelling towards. Called once a swipe has shown where it is going.
 */
export function warmCardNeighbours(deck: HTMLElement, direction?: PageDirection): void {
  const host = hostOf(deck);
  if (!host || savesData()) return;
  const slug = arrivals.get(host)?.slug ?? slugOf(deck);
  const { previous, next } = bookletNeighbours({ ...orderOf(host), slug });
  if (direction !== 1 && next) prefetchCard(next);
  if (direction !== -1 && previous) prefetchCard(previous);
}

/* ---------- A hint of the cards on either side (touch screens) ---------- */

function markPeek(card: HTMLElement, key: "peekPrev" | "peekNext", property: string, slug: string | undefined): void {
  const group = slug ? substanceGroups().get(slug) : undefined;
  if (!group) {
    delete card.dataset[key];
    card.style.removeProperty(property);
    return;
  }
  card.dataset[key] = group;
  card.style.setProperty(property, `var(--color-${group})`);
}

function markDeck(deck: HTMLElement): void {
  const card = cardOf(deck);
  if (!card) return;
  const host = hostOf(deck);
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const { previous, next } =
    host && coarse ? bookletNeighbours({ ...orderOf(host), slug: slugOf(deck) }) : { previous: undefined, next: undefined };
  markPeek(card, "peekPrev", "--peek-prev", previous);
  markPeek(card, "peekNext", "--peek-next", next);
}

/** Refreshes the neighbour hints of every deck in `root`, after cards were added. */
export function syncCardPagerDecks(root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>(DECK).forEach(markDeck);
}

/* ---------- Following the finger ---------- */

type PageHold = "drag" | "turn" | "arrive";

const pageHolds = new Set<PageHold>();
let pageTimer = 0;

/**
 * A moving card may pass the edge of the page. While one does (under a
 * finger, on its way out, on its way in), the page does not grow a sideways
 * scroll for it: `html[data-card-paging]` in substance-card.css.
 */
function holdPage(why: PageHold): void {
  window.clearTimeout(pageTimer);
  pageHolds.add(why);
  document.documentElement.dataset.cardPaging = "";
}

function freePage(why: PageHold, after = 0): void {
  pageHolds.delete(why);
  if (pageHolds.size > 0) return;
  window.clearTimeout(pageTimer);
  pageTimer = window.setTimeout(() => {
    if (pageHolds.size === 0) delete document.documentElement.dataset.cardPaging;
  }, after);
}

function clearPaging(card: HTMLElement): void {
  window.clearTimeout(settling.get(card));
  settling.delete(card);
  delete card.dataset.paging;
  card.style.removeProperty("--page-x");
  card.style.removeProperty("--page-turn");
}

/** Moves the card with a horizontal drag of `dx` pixels. */
export function dragCard(deck: HTMLElement, dx: number, spread: boolean): void {
  if (reducedMotion()) return;
  let drag = drags.get(deck);
  if (!drag) {
    const card = cardOf(deck);
    if (!card) return;
    drag = { card, width: card.getBoundingClientRect().width, steps: {} };
    drags.set(deck, drag);
  }
  const direction = swipeDirection(dx);
  const step = (drag.steps[direction] ??= cardPageStep(deck, direction, spread));
  const offset = dragOffset(dx, step, drag.width);
  window.clearTimeout(settling.get(drag.card));
  holdPage("drag");
  drag.card.dataset.paging = "drag";
  // Registered, non-inherited properties (substance-card.css): the card moves
  // without restyling everything inside it.
  drag.card.style.setProperty("--page-x", `${offset.toFixed(1)}px`);
  drag.card.style.setProperty("--page-turn", `${(offset * 0.012).toFixed(2)}deg`);
}

/** Lets go of a dragged card: it springs back to rest. */
export function releaseCard(deck: HTMLElement): void {
  const drag = drags.get(deck);
  if (!drag) return;
  drags.delete(deck);
  freePage("drag", SETTLE_MS + 60);
  const { card } = drag;
  if (card.dataset.paging === undefined) return;
  card.dataset.paging = "settle";
  card.style.setProperty("--page-x", "0px");
  card.style.setProperty("--page-turn", "0deg");
  window.clearTimeout(settling.get(card));
  settling.set(card, window.setTimeout(() => clearPaging(card), SETTLE_MS + 40));
}

/* ---------- Turning the page ---------- */

function forget(host: HTMLElement): Arrival | undefined {
  const arrival = arrivals.get(host);
  if (!arrival) return undefined;
  window.clearTimeout(arrival.timer);
  arrival.observer.disconnect();
  arrivals.delete(host);
  return arrival;
}

/** The new card never came (the host shows why): the old one is back in place. */
function giveUp(host: HTMLElement): void {
  forget(host)?.leaving?.cancel();
  freePage("turn", 60);
}

function showSide(deck: HTMLElement, side: CardSide): void {
  const radio = deck.querySelector<HTMLInputElement>(`.psy-deck__radio[value="${side}"]`);
  if (!radio || radio.checked) return;
  // The card arrives already turned: no flip to watch.
  deck.dataset.pageArriving = "";
  deck.style.removeProperty("--flip-angle");
  radio.checked = true;
  requestAnimationFrame(() => requestAnimationFrame(() => delete deck.dataset.pageArriving));
}

/** How far a card slides as it leaves or arrives: less when both sides show. */
function travel(deck: HTMLElement, card: HTMLElement): number {
  return Math.min(card.getBoundingClientRect().width * 0.3, isSpreadDeck(deck) ? 56 : 150);
}

function arrive(deck: HTMLElement, arrival: Arrival): void {
  if (arrival.side === "back" && !isSpreadDeck(deck)) showSide(deck, "back");
  markDeck(deck);
  const card = cardOf(deck);
  if (card && !reducedMotion()) {
    // Forward, the next card comes in from the right; back, from the left.
    holdPage("arrive");
    const slide = card.animate(
      [
        { transform: `translate3d(${-arrival.direction * travel(deck, card)}px, 0, 0)`, opacity: 0 },
        { transform: "translate3d(0, 0, 0)", opacity: 1 },
      ],
      { duration: ARRIVE_MS, easing: EASE_OUT }
    );
    const landed = (): void => freePage("arrive", 40);
    slide.finished.then(landed, landed);
    // A card taken away mid-slide never says it has finished.
    window.setTimeout(landed, ARRIVE_MS * 3);
  }
  freePage("turn", 40);
  // The reader is travelling this way: have the card after this one ready.
  warmCardNeighbours(deck, arrival.direction);
}

function land(host: HTMLElement): void {
  const arrival = arrivals.get(host);
  if (!arrival) return;
  const deck = host.querySelector<HTMLElement>(`[data-substance-slug="${CSS.escape(arrival.slug)}"] ${DECK}`);
  if (!deck || deck === arrival.from) return;
  forget(host);
  arrive(deck, arrival);
}

function leave(host: HTMLElement, deck: HTMLElement, direction: PageDirection): void {
  const arrival = arrivals.get(host);
  const card = cardOf(deck);
  drags.delete(deck);
  // A host with the card at hand has swapped it already.
  if (!arrival || arrival.leaving || !card?.isConnected || reducedMotion()) {
    if (card) clearPaging(card);
    freePage("drag", 60);
    return;
  }
  const from = new DOMMatrixReadOnly(getComputedStyle(card).transform).m41;
  const turn = card.style.getPropertyValue("--page-turn") || "0deg";
  // Held until the new card has arrived, or is given up on.
  holdPage("turn");
  freePage("drag");
  arrival.leaving = card.animate(
    [
      { transform: `translate3d(${from}px, 0, 0) rotate(${turn})`, opacity: 1 },
      { transform: `translate3d(${from + direction * travel(deck, card)}px, 0, 0) rotate(${turn})`, opacity: 0 },
    ],
    { duration: 170, easing: "ease-in", fill: "forwards" }
  );
  clearPaging(card);
}

/**
 * Asks the host for the card one step in `direction`. Returns false, and lets
 * the card spring back, when there is no such card or nobody swaps it.
 */
export function turnCardPage(deck: HTMLElement, direction: PageDirection, spread = isSpreadDeck(deck)): boolean {
  const host = hostOf(deck);
  const step = cardPageStep(deck, direction, spread);
  if (!host || step.kind !== "page") {
    releaseCard(deck);
    return false;
  }
  const detail: CardPageDetail = { slug: step.slug, direction, side: step.side };
  // Expect the card before asking: a host that has it at hand swaps at once.
  const previous = forget(host);
  const observer = new MutationObserver(() => land(host));
  observer.observe(host, { childList: true, subtree: true });
  arrivals.set(host, {
    ...detail,
    from: deck,
    observer,
    timer: window.setTimeout(() => giveUp(host), ARRIVAL_TIMEOUT_MS),
    leaving: previous?.leaving,
  });
  const claimed = !deck.dispatchEvent(
    new CustomEvent<CardPageDetail>(CARD_PAGE_EVENT, { bubbles: true, cancelable: true, detail })
  );
  if (!claimed) {
    giveUp(host);
    releaseCard(deck);
    return false;
  }
  hapticTick();
  leave(host, deck, direction);
  return true;
}

/* ---------- Arrow keys, when both sides show ---------- */

const KEYS_ELSEWHERE = [
  "input",
  "textarea",
  "select",
  "[contenteditable]",
  "[role='slider']",
  "[role='listbox']",
  "[role='tablist']",
  "[role='radiogroup']",
  "[role='menu']",
  "[role='combobox']",
  "[role='spinbutton']",
  "[role='application']",
  "dialog[open]",
].join(", ");

function onScreen(deck: HTMLElement): boolean {
  const rect = deck.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < window.innerHeight;
}

/** The card the keys are about: the one in the open modal, else the one on screen. */
function activeDeck(): HTMLElement | null {
  const modal = document.querySelector<HTMLElement>('[data-modal-root][data-open="true"]');
  if (modal) return modal.querySelector<HTMLElement>(`${HOST} ${DECK}`);
  for (const deck of document.querySelectorAll<HTMLElement>(`${HOST} ${DECK}`)) {
    if (onScreen(deck)) return deck;
  }
  return null;
}

function handleKeydown(event: KeyboardEvent): void {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const target = event.target instanceof Element ? event.target : null;
  if (target?.closest(KEYS_ELSEWHERE)) return;
  // A detail card, the country picker or any other popover owns the keys.
  if (document.querySelector("[popover]:popover-open")) return;
  const deck = activeDeck();
  if (!deck || deck.dataset.stackDepth || !isSpreadDeck(deck)) return;
  if (turnCardPage(deck, event.key === "ArrowRight" ? -1 : 1, true)) event.preventDefault();
}

export function initCardPager(): void {
  if (initialised) return;
  initialised = true;
  document.addEventListener("keydown", handleKeydown);
}
