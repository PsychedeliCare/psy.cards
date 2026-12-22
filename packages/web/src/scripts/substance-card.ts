/**
 * Behaviour for two-sided substance cards, wherever they are rendered
 * (server-rendered pages, list/wheel fragments and the modal):
 *
 * - personalises dose tiles and scales from the body profile;
 * - flips with a direction that follows the gesture (swipe or side tabs);
 * - reads like a booklet wherever something swaps the card: a swipe past the
 *   back brings the next substance (card-pager.ts);
 * - shows the body dock only while a card is on screen.
 *
 * The flip itself is CSS-only (radio inputs), so cards work without JS.
 */

import { getPageI18n, getUiString } from "../i18n/client";
import { loadEffectsCatalog, type SubjectiveEffectsCatalog } from "../lib/data-client";
import { buildCardRoute, parseCardRoute, type DetailSlug } from "../lib/card-routes";
import { swipeCommits, swipeDirection } from "../lib/card-paging";
import { getEffectIllustrationKey, renderEffectIllustrationSvg } from "../lib/effect-illustrations";
import {
  bacPerUnit,
  caffeineSingleDoseMg,
  lighterThanPct,
  perKgToMg,
  unitsToLimit,
  upperLimitMg,
} from "../lib/personal-dose";
import { getProfile, onProfileChange, type BodyProfile } from "./body-profile";
import { feelDecks, initCardFeel } from "./card-feel";
import {
  canPageCard,
  cardPageStep,
  dragCard,
  hapticTick,
  initCardPager,
  releaseCard,
  syncCardPagerDecks,
  turnCardPage,
  warmCardNeighbours,
} from "./card-pager";
import { initEffectTimelines } from "./effect-timeline";

const DECK = "[data-psy-deck]";
let initialised = false;

function format(value: number, digits = 0): string {
  const locale = getPageI18n()?.locale ?? "en";
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

function fill(template: string, vars: Record<string, string>): string {
  return Object.entries(vars).reduce((text, [key, value]) => text.replaceAll(`{${key}}`, value), template);
}

/* ---------- Personalisation ---------- */

type Result = { value: string; label: string; formula: string } | null;

function personalResult(tile: HTMLElement, profile: BodyProfile): Result {
  const { sex, weightKg: weight } = profile;
  const data = tile.dataset;
  if (!weight) return null;
  const kg = `${format(weight)} kg`;

  switch (data.personal) {
    case "mgPerKg": {
      const male = Number(data.male);
      const female = Number(data.female);
      const label = getUiString("card.yourMax", "Your upper limit");
      if (sex) {
        const factor = sex === "male" ? male : female;
        return { value: `${upperLimitMg(weight, factor)} mg`, label, formula: `${format(factor, 1)} mg/kg × ${kg}` };
      }
      return {
        value: `${upperLimitMg(weight, female)}–${upperLimitMg(weight, male)} mg`,
        label,
        formula: `${format(female, 1)}–${format(male, 1)} mg/kg × ${kg}`,
      };
    }
    case "perKgChart": {
      const min = Number(data.minKg);
      const max = Number(data.maxKg);
      if (!Number.isFinite(min) || !Number.isFinite(max)) return null;
      return {
        value: `${perKgToMg(min, weight)}–${perKgToMg(max, weight)} mg`,
        label: getUiString("card.yourRange", "Common for you"),
        formula: `${format(min, 1)}–${format(max, 1)} mg/kg × ${kg}`,
      };
    }
    case "bac": {
      if (!sex) return null;
      const r = Number(sex === "male" ? data.male : data.female);
      const perUnit = bacPerUnit(Number(data.grams), weight, r);
      const limit = Number(data.limit);
      return {
        value: `+${format(perUnit, 2)} ‰`,
        label: getUiString("card.perUnit", "per unit"),
        formula: fill(getUiString("card.unitsToLimit", "{count} units ≈ {limit} ‰"), {
          count: format(unitsToLimit(limit, perUnit), 1).replace(/[.,]0$/, ""),
          limit: format(limit, 1),
        }),
      };
    }
    case "caffeine": {
      const single = caffeineSingleDoseMg(weight, Number(data.perKg), Number(data.max));
      return {
        value: `≤ ${single} mg`,
        label: getUiString("card.singleDose", "Single dose"),
        formula: fill(getUiString("card.perDay", "{amount} per day"), { amount: `≤ ${data.daily} mg` }),
      };
    }
    default:
      return null;
  }
}

function applyToDeck(deck: HTMLElement, profile: BodyProfile): void {
  const tile = deck.querySelector<HTMLElement>("[data-personal]");
  if (tile) {
    const result = personalResult(tile, profile);
    const box = tile.querySelector<HTMLElement>("[data-personal-result]");
    const empty = tile.querySelector<HTMLElement>("[data-personal-empty]");
    if (box) {
      box.hidden = !result;
      if (empty) empty.hidden = Boolean(result);
      if (result) {
        const value = box.querySelector<HTMLElement>("[data-personal-value]")!;
        value.textContent = result.value;
        value.closest(".psy-personal__value")?.toggleAttribute("data-long", result.value.length > 9);
        box.querySelector("[data-personal-label]")!.textContent = result.label;
        box.querySelector("[data-personal-formula]")!.textContent = result.formula;
      }
    }
    const ref = tile.querySelector<HTMLElement>("[data-personal-ref]");
    if (ref) {
      const reference = Number(tile.dataset.refWeight);
      const pct = profile.weightKg ? lighterThanPct(reference, profile.weightKg) : 0;
      ref.textContent = !profile.weightKg
        ? ""
        : pct >= 5
          ? fill(getUiString("card.lighter", "You're {pct}% lighter: start at the low end."), { pct: String(pct) })
          : getUiString("card.notLighter", "Start low anyway: sensitivity varies.");
    }
  }

  // Per-kg scales (DXM) switch to mg for the visitor's weight.
  const weight = profile.weightKg;
  deck.querySelectorAll<HTMLElement>("[data-dose-scale][data-per-kg]").forEach((scale) => {
    scale.querySelectorAll<HTMLElement>(".psy-dose__tick").forEach((tick) => {
      const base = Number(tick.dataset.base);
      const suffix = tick.dataset.suffix ?? "";
      tick.textContent = weight ? `${perKgToMg(base, weight)}${suffix}` : `${format(base, base % 1 ? 1 : 0)}${suffix}`;
    });
    const unit = scale.closest(".psy-tile, .psy-popover__route")?.querySelector("[data-dose-unit], .psy-route__unit");
    if (unit) unit.textContent = weight ? `mg · ${format(weight)} kg` : (scale.dataset.unit ?? "mg/kg");
  });

  // Upper-limit marker on mg scales (MDMA).
  deck.querySelectorAll<HTMLElement>("[data-dose-scale][data-marker-male]").forEach((scale) => {
    const marker = scale.querySelector<HTMLElement>("[data-dose-marker]");
    if (!marker) return;
    const factor = Number(profile.sex === "female" ? scale.dataset.markerFemale : scale.dataset.markerMale);
    if (!weight || !profile.sex) {
      marker.hidden = true;
      return;
    }
    const pct = (upperLimitMg(weight, factor) / Number(scale.dataset.scaleMax)) * 100;
    marker.style.setProperty("--x", `${Math.min(100, pct)}%`);
    marker.hidden = false;
  });
}

function applyAll(profile = getProfile()): void {
  document.querySelectorAll<HTMLElement>(DECK).forEach((deck) => applyToDeck(deck, profile));
}

/* ---------- Flip direction, swipe & booklet paging ---------- */

const angles = new WeakMap<HTMLElement, number>();
const pendingDirection = new WeakMap<HTMLElement, number>();

function isSpread(deck: HTMLElement): boolean {
  const tabs = deck.querySelector<HTMLElement>(".psy-deck__tabs");
  return !tabs || getComputedStyle(tabs).display === "none";
}

function setSide(deck: HTMLElement, side: "front" | "back", direction?: number): void {
  const radio = deck.querySelector<HTMLInputElement>(`.psy-deck__radio[value="${side}"]`);
  if (!radio || radio.checked) return;
  if (direction) pendingDirection.set(deck, direction);
  radio.checked = true;
  radio.dispatchEvent(new Event("change", { bubbles: true }));
}

function handleSideChange(event: Event): void {
  const radio = event.target;
  if (!(radio instanceof HTMLInputElement) || !radio.matches(".psy-deck__radio")) return;
  const deck = radio.closest<HTMLElement>(DECK);
  if (!deck) return;
  // Tabs turn the card like a page: left to see the back, right to return.
  const direction = pendingDirection.get(deck) ?? (radio.value === "back" ? -1 : 1);
  pendingDirection.delete(deck);
  const angle = (angles.get(deck) ?? (radio.value === "back" ? 0 : -180)) + direction * 180;
  angles.set(deck, angle);
  deck.style.setProperty("--flip-angle", `${angle}deg`);
  // The tabs and the turn button tick on phones; a swipe ticks where it lands.
  if (event.isTrusted) hapticTick();
}

type Swipe = {
  deck: HTMLElement;
  x: number;
  y: number;
  id: number;
  /** Both sides show: there is nothing to flip, only substances to page. */
  spread: boolean;
  /** Something on this page swaps the card, so swipes read like a booklet. */
  paged: boolean;
  horizontal?: boolean;
};

let swipe: Swipe | null = null;

function handlePointerDown(event: PointerEvent): void {
  if (event.pointerType === "mouse" || !event.isPrimary) return;
  const target = event.target instanceof Element ? event.target : null;
  const deck = target?.closest<HTMLElement>(DECK);
  if (!deck || deck.dataset.stackDepth !== undefined || !target?.closest(".psy-card") || target.closest("[popover]")) return;
  const spread = isSpread(deck);
  const paged = canPageCard(deck);
  if (spread && !paged) return;
  swipe = { deck, x: event.clientX, y: event.clientY, id: event.pointerId, spread, paged };
}

function handlePointerMove(event: PointerEvent): void {
  if (!swipe || event.pointerId !== swipe.id) return;
  const dx = event.clientX - swipe.x;
  if (swipe.horizontal === undefined) {
    const dy = Math.abs(event.clientY - swipe.y);
    if (Math.abs(dx) < 10 && dy < 10) return;
    swipe.horizontal = Math.abs(dx) > dy * 1.4;
    if (!swipe.horizontal) {
      swipe = null;
      return;
    }
    // The swipe shows where the reader is heading: fetch that card now.
    if (swipe.paged) warmCardNeighbours(swipe.deck, swipeDirection(dx));
  }
  if (swipe.paged) dragCard(swipe.deck, dx, swipe.spread);
}

function handlePointerUp(event: PointerEvent): void {
  if (!swipe || event.pointerId !== swipe.id) return;
  const { deck, x, horizontal, spread, paged } = swipe;
  swipe = null;
  const dx = event.clientX - x;
  const committed = Boolean(horizontal) && swipeCommits(dx);
  const direction = swipeDirection(dx);
  if (!paged) {
    // A card on a page of its own only has its two sides: either way turns it.
    if (!committed) return;
    const back = deck.querySelector<HTMLInputElement>('.psy-deck__radio[value="back"]');
    hapticTick();
    setSide(deck, back?.checked ? "front" : "back", direction);
    return;
  }
  // Booklet: forward from the front turns the card, from the back brings the
  // next substance; the way back retraces the same pages.
  const step = committed ? cardPageStep(deck, direction, spread) : undefined;
  if (step?.kind === "page") {
    turnCardPage(deck, direction, spread);
    return;
  }
  releaseCard(deck);
  if (step?.kind === "flip") {
    hapticTick();
    setSide(deck, step.side, direction);
  }
}

function handlePointerCancel(): void {
  if (swipe?.paged) releaseCard(swipe.deck);
  swipe = null;
}

/* ---------- Long press on the brand mark: one full turn ---------- */

const SPIN_HOLD_MS = 480;
const SPIN_MS = 1150;
const BRAND_MARK = ".psy-face .psy-foot__sources";

let hold: { timer: number; x: number; y: number; id: number } | null = null;
/** The mark whose long press spun the card: the click that ends it opens nothing. */
let heldMark: HTMLElement | null = null;

/** Turns the card once through 360° so its edge shows, then rests where it was. */
function spinCard(deck: HTMLElement): boolean {
  if (deck.dataset.spinning !== undefined || deck.dataset.stackDepth || isSpread(deck)) return false;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  const back = deck.querySelector<HTMLInputElement>('.psy-deck__radio[value="back"]');
  const angle = (angles.get(deck) ?? (back?.checked ? 180 : 0)) + 360;
  angles.set(deck, angle);
  // Both sides stay visible for the turn (substance-card.css).
  deck.dataset.spinning = "";
  deck.style.setProperty("--flip-angle", `${angle}deg`);
  hapticTick();
  window.setTimeout(() => delete deck.dataset.spinning, SPIN_MS + 60);
  return true;
}

function cancelHold(): void {
  if (hold) window.clearTimeout(hold.timer);
  hold = null;
}

function handleHoldStart(event: PointerEvent): void {
  heldMark = null;
  cancelHold();
  if (!event.isPrimary || event.button !== 0) return;
  const target = event.target instanceof Element ? event.target : null;
  const mark = target?.closest<HTMLElement>(BRAND_MARK);
  const deck = mark?.closest<HTMLElement>(DECK);
  if (!mark || !deck) return;
  hold = {
    id: event.pointerId,
    x: event.clientX,
    y: event.clientY,
    timer: window.setTimeout(() => {
      hold = null;
      if (mark.isConnected && spinCard(deck)) heldMark = mark;
    }, SPIN_HOLD_MS),
  };
}

function handleHoldMove(event: PointerEvent): void {
  if (!hold || event.pointerId !== hold.id) return;
  if (Math.hypot(event.clientX - hold.x, event.clientY - hold.y) > 8) cancelHold();
}

/** A short tap still opens the sources; only the click that ends a spin is dropped. */
function handleHeldClick(event: MouseEvent): void {
  const mark = heldMark;
  heldMark = null;
  if (!mark || !(event.target instanceof Element) || event.target.closest(BRAND_MARK) !== mark) return;
  event.preventDefault();
  event.stopImmediatePropagation();
}

function handleHeldContextMenu(event: MouseEvent): void {
  if ((hold || heldMark) && event.target instanceof Element && event.target.closest(BRAND_MARK)) event.preventDefault();
}

/* ---------- Body dock visibility ---------- */

const visibleDecks = new Set<Element>();
let deckObserver: IntersectionObserver | undefined;

let hideTimer: number | undefined;

function syncDockVisibility(): void {
  for (const deck of visibleDecks) if (!deck.isConnected) visibleDecks.delete(deck);
  // An open card modal keeps the dock while its details are scrolled into view.
  const visible = visibleDecks.size > 0 || Boolean(document.querySelector('[data-modal-root][data-open="true"] [data-psy-deck]'));
  window.clearTimeout(hideTimer);
  const publish = (next: boolean) => {
    if (document.documentElement.hasAttribute("data-card-visible") === next) return;
    document.documentElement.toggleAttribute("data-card-visible", next);
    document.dispatchEvent(new CustomEvent("psy:card-visibility", { detail: next }));
  };
  // Swapping cards briefly leaves none on screen; don't blink the dock.
  if (visible) publish(true);
  else hideTimer = window.setTimeout(() => publish(false), 300);
}

function observeDecks(root: ParentNode): void {
  root.querySelectorAll<HTMLElement>(DECK).forEach((deck) => deckObserver?.observe(deck));
  syncCardPagerDecks(root);
  feelDecks(root);
}

/* ---------- Subjective effects catalog (lazy-fetched per locale) ---------- */

function getEffectsCatalog(): Promise<SubjectiveEffectsCatalog | null> {
  return loadEffectsCatalog();
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function buildEffectCardElement(params: {
  effectId: string;
  name: string;
  category: string;
  url: string;
  substanceKey: string;
  substanceName: string;
  parentTitle: string;
}): HTMLDivElement {
  const { effectId, name, category, url, substanceKey, parentTitle } = params;
  const categoryLabel = getUiString(`effects.categories.${category}`, category);
  const experienceLabel = getUiString("effects.subjectiveExperience", "Subjective experience");
  const backLabel = fill(getUiString("effects.backTo", "Back to {title}"), { title: parentTitle });
  const closeLabel = getUiString("layout.close", "Close");
  const loadingLabel = getUiString("effects.loading", "Loading description…");
  const readOnPw = getUiString("effects.readOnPw", "Read on PsychonautWiki");
  const brand = getUiString("card.brand", "psy.cards");
  const svgMarkup = renderEffectIllustrationSvg(effectId, category);
  // The illustration's idle motion is keyed on this in substance-card.css.
  const fxKey = getEffectIllustrationKey(effectId, category);

  const popover = document.createElement("div");
  popover.className = "psy-popover psy-popover--effect";
  popover.setAttribute("popover", "manual");
  popover.dataset.effectPopover = effectId;
  popover.dataset.effectCategory = category;
  popover.dataset.fromSubstance = substanceKey;

  popover.innerHTML = `
    <header class="psy-popover__head psy-popover__head--stacked">
      <button type="button" class="psy-popover__back" data-stack-back aria-label="${escapeHtml(backLabel)}" title="${escapeHtml(backLabel)}">
        <svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M228 128a12 12 0 0 1-12 12H69l51.52 51.51a12 12 0 0 1-17 17l-72-72a12 12 0 0 1 0-17l72-72a12 12 0 0 1 17 17L69 116h147a12 12 0 0 1 12 12Z"/></svg>
      </button>
      <div class="psy-popover__titles">
        <p class="psy-popover__kicker">${escapeHtml(categoryLabel)} · ${escapeHtml(experienceLabel)}</p>
        <h3>${escapeHtml(name)}</h3>
      </div>
      <button type="button" class="psy-popover__close" data-stack-close-all aria-label="${escapeHtml(closeLabel)}">
        <svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M208.49 191.51a12 12 0 0 1-17 17L128 145l-63.51 63.49a12 12 0 0 1-17-17L111 128 47.51 64.49a12 12 0 0 1 17-17L128 111l63.51-63.52a12 12 0 0 1 17 17L145 128Z"/></svg>
      </button>
    </header>
    <div class="psy-popover__sheet">
    <div class="psy-popover__body">
      <figure class="psy-fx-art" data-fx="${escapeHtml(fxKey)}" aria-hidden="true">
        ${svgMarkup}
      </figure>
      <section class="psy-popover__tile psy-fx-desc" data-fx-desc>
        <p class="psy-fx-desc__loading">${escapeHtml(loadingLabel)}</p>
      </section>
      <section class="psy-popover__tile psy-fx-substances" data-fx-substances hidden></section>
      <div class="psy-extra-row" data-fx-extra hidden></div>
    </div>
    <footer class="psy-popover__foot">
      <span class="psy-foot__brand">
        <img src="/favicon.png" alt="" width="14" height="14" />
        ${escapeHtml(brand)}
      </span>
      <a class="psy-fx-source" href="${escapeHtml(url)}" target="_blank" rel="noreferrer noopener" data-fx-source>
        <span>${escapeHtml(readOnPw)}</span>
        <svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M204 64v104a12 12 0 0 1-24 0V93L72.49 200.49a12 12 0 0 1-17-17L163 76H88a12 12 0 0 1 0-24h104a12 12 0 0 1 12 12Z"/></svg>
      </a>
    </footer>
    </div>
  `;

  return popover;
}

function hydrateEffectCard(
  popover: HTMLElement,
  entry: SubjectiveEffectEntry | null,
  currentSubstanceKey: string,
): void {
  if (!popover.isConnected) return;
  const descBox = popover.querySelector<HTMLElement>("[data-fx-desc]");
  const substancesBox = popover.querySelector<HTMLElement>("[data-fx-substances]");
  const extraBox = popover.querySelector<HTMLElement>("[data-fx-extra]");
  const titleEl = popover.querySelector<HTMLElement>(".psy-popover__head h3");
  const sourceLink = popover.querySelector<HTMLAnchorElement>("[data-fx-source]");

  if (!entry) {
    if (descBox) {
      const errorLabel = getUiString("effects.error", "Could not load this description.");
      descBox.innerHTML = `<p class="psy-popover__note">${escapeHtml(errorLabel)}</p>`;
    }
    return;
  }

  if (titleEl && entry.name) titleEl.textContent = entry.name;
  if (sourceLink && entry.url) sourceLink.href = entry.url;

  if (descBox) {
    const paragraphs = entry.description
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
    if (paragraphs.length > 0) {
      descBox.innerHTML = paragraphs
        .map((p, index) => `<p class="${index === 0 ? "psy-popover__lead" : ""}">${escapeHtml(p)}</p>`)
        .join("");
    } else {
      const errorLabel = getUiString("effects.error", "Could not load this description.");
      descBox.innerHTML = `<p class="psy-popover__note">${escapeHtml(errorLabel)}</p>`;
    }
  }

  if (substancesBox && entry.substances.length > 0) {
    const pageI18n = getPageI18n();
    const base = pageI18n?.substanceBase ?? "/";
    const heading = getUiString("effects.reportedWith", "Also reported with");
    const items = entry.substances
      .map((sub) => {
        const isCurrent = sub.key === currentSubstanceKey;
        const href = `${base}${encodeURIComponent(sub.slug)}`;
        if (isCurrent) {
          return `<li><span class="psy-fx-sub-chip is-current group-${escapeHtml(sub.group)}"><i aria-hidden="true"></i>${escapeHtml(sub.label)}</span></li>`;
        }
        return `<li><a class="psy-fx-sub-chip group-${escapeHtml(sub.group)}" href="${escapeHtml(href)}" data-substance="${escapeHtml(sub.key)}"><i aria-hidden="true"></i>${escapeHtml(sub.label)}</a></li>`;
      })
      .join("");
    substancesBox.innerHTML = `
      <h4 class="psy-popover__subhead">${escapeHtml(heading)}</h4>
      <ul class="psy-fx-substances__list">${items}</ul>
    `;
    substancesBox.hidden = false;
  }

  if (extraBox && entry.dosewikiUrl) {
    const pageLocale = getPageI18n()?.locale ?? "en";
    const readOnDw = getUiString("effects.readOnDosewiki", "Read on dose.wiki");
    const hreflangAttr = pageLocale === "en" ? "" : ' hreflang="en"';
    extraBox.innerHTML = `
      <a class="psy-extra-btn" href="${escapeHtml(entry.dosewikiUrl)}" target="_blank" rel="noreferrer noopener"${hreflangAttr}>
        <svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M224 104a12 12 0 0 1-24 0V69l-59.51 59.51a12 12 0 0 1-17-17L183 52h-35a12 12 0 0 1 0-24h64a12 12 0 0 1 12 12Zm-44 28a12 12 0 0 0-12 12v56H56V88h56a12 12 0 0 0 0-24H48a16 16 0 0 0-16 16v128a16 16 0 0 0 16 16h128a16 16 0 0 0 16-16v-64a12 12 0 0 0-12-12Z"/></svg>
        <span>${escapeHtml(readOnDw)}</span>
      </a>
    `;
    extraBox.hidden = false;
  }
}

/* ---------- Detail card stack & FLIP layout animations ---------- */

const popoverStack: HTMLElement[] = [];
const popoverOrigins = new WeakMap<HTMLElement, HTMLElement>();
const popoverAnimations = new WeakMap<HTMLElement, Animation[]>();
const closingPopovers = new WeakSet<HTMLElement>();
const POPOVER_OPEN_EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
const POPOVER_CLOSE_EASE = "cubic-bezier(0.4, 0, 0.2, 1)";
let syncingFromHistory = false;

function getDeckSubstancePath(deck: HTMLElement | null | undefined): string | null {
  if (!deck) return null;
  const card = deck.closest<HTMLElement>("[data-substance-slug]");
  const slug = card?.dataset.substanceSlug;
  if (!slug) return null;
  const parsed = parseCardRoute(window.location.pathname);
  if (!parsed || parsed.substanceSlug !== slug) return null;
  return parsed.substancePath;
}

function currentStackTarget(deck: HTMLElement | null): { detailSlug?: DetailSlug; effectId?: string } {
  const visible = activeStack().filter((el) => !closingPopovers.has(el));
  if (visible.length === 0) return {};
  const first = visible[0]!;
  if (deck && first.closest<HTMLElement>(DECK) !== deck) return {};
  const detailSlug = first.dataset.popoverSlug as DetailSlug | undefined;
  const top = visible.at(-1)!;
  const effectId = top !== first ? top.dataset.effectPopover : undefined;
  return { detailSlug, effectId };
}

function pushStackHistory(deck: HTMLElement | null, detailSlug?: DetailSlug, effectId?: string): void {
  if (syncingFromHistory) return;
  const substancePath = getDeckSubstancePath(deck);
  if (!substancePath) return;
  const nextPathname = buildCardRoute(substancePath, detailSlug, effectId);
  if (window.location.pathname === nextPathname) return;
  const nextUrl = `${nextPathname}${window.location.search}${window.location.hash}`;
  const prevDepth = Number(history.state?.psyStackDepth) || 0;
  history.pushState({ ...history.state, psyStackDepth: prevDepth + 1 }, "", nextUrl);
}

function popStackHistory(deck: HTMLElement | null, levelsPopped: number): void {
  if (syncingFromHistory || levelsPopped <= 0) return;
  const substancePath = getDeckSubstancePath(deck);
  if (!substancePath) return;
  const { detailSlug, effectId } = currentStackTarget(deck);
  const targetPathname = buildCardRoute(substancePath, detailSlug, effectId);
  if (window.location.pathname === targetPathname) return;
  const targetUrl = `${targetPathname}${window.location.search}${window.location.hash}`;
  const pushed = Number(history.state?.psyStackDepth) || 0;
  if (pushed >= levelsPopped) {
    history.go(-levelsPopped);
  } else {
    history.replaceState({ ...history.state, psyStackDepth: 0 }, "", targetUrl);
  }
}

/** Silently closes all open detail/experience popovers without mutating browser history. */
export function dismissCardStack(): void {
  const prev = syncingFromHistory;
  syncingFromHistory = true;
  closeAllPopovers(true);
  syncingFromHistory = prev;
}

function cancelPopoverMotion(popover: HTMLElement): void {
  for (const anim of popoverAnimations.get(popover) ?? []) anim.cancel();
  popoverAnimations.delete(popover);
}

function activeStack(): HTMLElement[] {
  for (let i = popoverStack.length - 1; i >= 0; i--) {
    const el = popoverStack[i]!;
    if (!el.isConnected || !el.matches(":popover-open")) {
      popoverStack.splice(i, 1);
    }
  }
  return popoverStack;
}

function syncStackState(): void {
  const stack = activeStack();
  const visible = stack.filter((el) => !closingPopovers.has(el));
  const size = visible.length;

  visible.forEach((popover, index) => {
    const offset = size - 1 - index;
    popover.dataset.stackOffset = String(offset);
    popover.dataset.stackSize = String(size);
    popover.toggleAttribute("data-stack-base", index === 0);
    popover.toggleAttribute("data-stack-layer", index > 0);
    const body = popover.querySelector<HTMLElement>(".psy-popover__body");
    if (body) body.inert = offset > 0;
  });

  // Sync the underlying substance deck's depth so the substance card visibly recedes.
  const activeDeck = visible[0]?.closest<HTMLElement>(DECK) ?? null;
  document.querySelectorAll<HTMLElement>(DECK).forEach((deck) => {
    if (deck === activeDeck && size > 0) {
      deck.dataset.stackDepth = String(size);
    } else {
      delete deck.dataset.stackDepth;
    }
  });
}

function popoverFlipTransform(popover: HTMLElement, origin: HTMLElement | undefined): {
  transform: string;
  radius: string;
} {
  const toRect = popover.getBoundingClientRect();
  const toRadius = getComputedStyle(popover).borderRadius || "20px";
  if (!origin?.isConnected || toRect.width <= 0 || toRect.height <= 0) {
    return { transform: "translate3d(0, 26px, 0) scale(0.93)", radius: toRadius };
  }
  const fromRect = origin.getBoundingClientRect();
  if (fromRect.width <= 0 || fromRect.height <= 0) {
    return { transform: "translate3d(0, 26px, 0) scale(0.93)", radius: toRadius };
  }
  const dx = fromRect.left + fromRect.width / 2 - (toRect.left + toRect.width / 2);
  const dy = fromRect.top + fromRect.height / 2 - (toRect.top + toRect.height / 2);
  const sx = Math.max(0.28, Math.min(1.12, fromRect.width / toRect.width));
  const sy = Math.max(0.16, Math.min(1.12, fromRect.height / toRect.height));
  const fromRadius = getComputedStyle(origin).borderRadius || "12px";
  return {
    transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`,
    radius: fromRadius,
  };
}

function animatePopoverOpen(popover: HTMLElement): void {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  cancelPopoverMotion(popover);
  const origin = popoverOrigins.get(popover);
  const endTransform = getComputedStyle(popover).transform;
  const resolvedEnd = endTransform && endTransform !== "none" ? endTransform : "none";
  const { transform, radius } = popoverFlipTransform(popover, origin);
  const startTransform = resolvedEnd === "none" ? transform : `${transform} ${resolvedEnd}`;
  const toRadius = getComputedStyle(popover).borderRadius || "20px";
  const anims: Animation[] = [
    popover.animate(
      [
        { transform: startTransform, opacity: 0.72, borderRadius: radius },
        { transform: resolvedEnd, opacity: 1, borderRadius: toRadius },
      ],
      { duration: 320, easing: POPOVER_OPEN_EASE },
    ),
  ];
  const body = popover.querySelector<HTMLElement>(".psy-popover__body");
  if (body) {
    anims.push(
      body.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 190,
        delay: 75,
        easing: "ease-out",
        fill: "backwards",
      }),
    );
  }
  popoverAnimations.set(popover, anims);
}

function cleanupClosedPopover(popover: HTMLElement): void {
  cancelPopoverMotion(popover);
  delete popover.dataset.closing;
  delete popover.dataset.stackOffset;
  delete popover.dataset.stackSize;
  popover.removeAttribute("data-stack-base");
  popover.removeAttribute("data-stack-layer");
  const body = popover.querySelector<HTMLElement>(".psy-popover__body");
  if (body) body.inert = false;
  closingPopovers.delete(popover);
  const idx = popoverStack.indexOf(popover);
  if (idx !== -1) popoverStack.splice(idx, 1);
  if (popover.matches(":popover-open")) popover.hidePopover();
  if (popover.hasAttribute("data-effect-popover")) popover.remove();
  syncStackState();
}

function closePopoverAnimated(popover: HTMLElement): void {
  if (!popover.matches(":popover-open") || closingPopovers.has(popover)) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    cleanupClosedPopover(popover);
    return;
  }
  closingPopovers.add(popover);
  cancelPopoverMotion(popover);
  popover.dataset.closing = "";
  // Immediately promote the card behind so it glides forward in parallel!
  syncStackState();

  const origin = popoverOrigins.get(popover);
  const startTransform = getComputedStyle(popover).transform;
  const resolvedStart = startTransform && startTransform !== "none" ? startTransform : "none";
  const isStackedLayer = popover.hasAttribute("data-effect-popover");
  const { transform, radius } = isStackedLayer
    ? { transform: "translate3d(0, 38px, 0) scale(0.94)", radius: getComputedStyle(popover).borderRadius || "20px" }
    : popoverFlipTransform(popover, origin);
  const fromRadius = getComputedStyle(popover).borderRadius || "20px";
  const body = popover.querySelector<HTMLElement>(".psy-popover__body");
  const anims: Animation[] = [];
  if (body) {
    anims.push(
      body.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 110,
        easing: "ease-in",
        fill: "forwards",
      }),
    );
  }
  const cardAnim = popover.animate(
    [
      { transform: resolvedStart, opacity: 1, borderRadius: fromRadius },
      { transform, opacity: 0, borderRadius: radius },
    ],
    { duration: 220, easing: POPOVER_CLOSE_EASE, fill: "forwards" },
  );
  anims.push(cardAnim);
  popoverAnimations.set(popover, anims);
  void cardAnim.finished.catch(() => {}).finally(() => {
    cleanupClosedPopover(popover);
  });
}

function popTopPopover(): boolean {
  const stack = activeStack().filter((el) => !closingPopovers.has(el));
  const top = stack.at(-1);
  if (!top) return false;
  const deck = top.closest<HTMLElement>(DECK);
  closePopoverAnimated(top);
  popStackHistory(deck, 1);
  return true;
}

function popStackTo(targetIndex: number): void {
  const stack = activeStack().filter((el) => !closingPopovers.has(el));
  const levelsPopped = Math.max(0, stack.length - 1 - targetIndex);
  if (levelsPopped === 0) return;
  const deck = stack[0]?.closest<HTMLElement>(DECK) ?? null;
  for (let i = stack.length - 1; i > targetIndex; i--) {
    closePopoverAnimated(stack[i]!);
  }
  popStackHistory(deck, levelsPopped);
}

function closeAllPopovers(immediate = false): void {
  const stack = [...activeStack()];
  const visibleCount = stack.filter((el) => !closingPopovers.has(el)).length;
  const deck = stack[0]?.closest<HTMLElement>(DECK) ?? null;
  for (let i = stack.length - 1; i >= 0; i--) {
    const popover = stack[i]!;
    if (immediate) cleanupClosedPopover(popover);
    else closePopoverAnimated(popover);
  }
  if (!immediate && visibleCount > 0) {
    popStackHistory(deck, visibleCount);
  }
}

function openEffectCard(
  trigger: HTMLAnchorElement,
  options: { fromHistory?: boolean; animate?: boolean } = {},
): void {
  const deck = trigger.closest<HTMLElement>(DECK);
  const effectId = trigger.dataset.effectCard;
  if (!deck || !effectId) return;

  const parentPopover = trigger.closest<HTMLElement>(".psy-popover");
  const parentTitle =
    parentPopover?.querySelector<HTMLElement>(".psy-popover__head h3")?.textContent?.trim() ??
    getUiString("substanceCard.effects", "Effects");

  const effectName = trigger.dataset.effectName || trigger.textContent?.trim() || effectId;
  const category = trigger.dataset.effectCategory || "cognitive";
  const substanceKey = trigger.dataset.substanceKey || "";
  const substanceName = trigger.dataset.substanceName || "";
  const url = trigger.getAttribute("href") || "https://psychonautwiki.org";

  const popover = buildEffectCardElement({
    effectId,
    name: effectName,
    category,
    url,
    substanceKey,
    substanceName,
    parentTitle,
  });

  deck.append(popover);
  if (options.animate !== false) {
    popoverOrigins.set(popover, trigger);
  }
  const prevSync = syncingFromHistory;
  if (options.fromHistory) syncingFromHistory = true;
  popover.showPopover();
  syncingFromHistory = prevSync;

  void getEffectsCatalog().then((catalog) => {
    hydrateEffectCard(popover, catalog?.[effectId] ?? null, substanceKey);
  });
}

function openEffectCardById(deck: HTMLElement, effectId: string): void {
  const effectsPopover = deck.querySelector<HTMLElement>('.psy-popover[data-popover-slug="effects"]');
  const trigger = effectsPopover?.querySelector<HTMLAnchorElement>(`a[data-effect-card="${CSS.escape(effectId)}"]`);
  if (trigger) {
    openEffectCard(trigger, { fromHistory: true, animate: false });
    return;
  }

  // Fallback for an effect slug entered directly in the URL.
  const article = deck.closest<HTMLElement>("[data-substance-key]");
  const substanceKey = article?.dataset.substanceKey ?? "";
  const substanceName = article?.querySelector<HTMLElement>(".psy-head__title")?.textContent?.trim() ?? "";
  const parentTitle =
    effectsPopover?.querySelector<HTMLElement>(".psy-popover__head h3")?.textContent?.trim() ??
    getUiString("substanceCard.effects", "Effects");

  void getEffectsCatalog().then((catalog) => {
    const entry = catalog?.[effectId];
    if (!entry || !deck.isConnected) return;
    // Ensure URL still asks for this exact effect.
    const parsed = parseCardRoute(window.location.pathname);
    if (parsed?.detailSlug !== "effects" || parsed.effectId !== effectId) return;
    const popover = buildEffectCardElement({
      effectId,
      name: entry.name,
      category: entry.category,
      url: entry.url,
      substanceKey,
      substanceName,
      parentTitle,
    });
    deck.append(popover);
    const prevSync = syncingFromHistory;
    syncingFromHistory = true;
    popover.showPopover();
    syncingFromHistory = prevSync;
    hydrateEffectCard(popover, entry, substanceKey);
  });
}

function findDeckForSubstanceSlug(slug: string): HTMLElement | null {
  const modalDeck = document.querySelector<HTMLElement>(
    `[data-modal-root][data-open="true"] [data-substance-slug="${CSS.escape(slug)}"] ${DECK}`,
  );
  if (modalDeck) return modalDeck;
  return document.querySelector<HTMLElement>(`[data-substance-slug="${CSS.escape(slug)}"] ${DECK}`);
}

function syncStackFromLocation(): void {
  const parsed = parseCardRoute(window.location.pathname);
  const prevSync = syncingFromHistory;
  syncingFromHistory = true;

  try {
    if (!parsed || !parsed.detailSlug) {
      const visible = activeStack().filter((el) => !closingPopovers.has(el));
      if (visible.length > 0) closeAllPopovers();
      return;
    }

    const deck = findDeckForSubstanceSlug(parsed.substanceSlug);
    if (!deck) return;

    const targetDetail = deck.querySelector<HTMLElement>(
      `.psy-popover[data-popover-slug="${CSS.escape(parsed.detailSlug)}"]`,
    );
    if (!targetDetail) {
      closeAllPopovers();
      return;
    }

    const visible = activeStack().filter((el) => !closingPopovers.has(el));

    // Step 1: ensure the desired Level-1 detail card is at index 0.
    if (visible[0] !== targetDetail) {
      closeAllPopovers(true);
      targetDetail.showPopover();
    }

    // Step 2: sync optional Level-2 subjective experience card.
    const afterDetail = activeStack().filter((el) => !closingPopovers.has(el));
    const currentEffectPopover = afterDetail[1];
    const desiredEffectId = parsed.detailSlug === "effects" ? parsed.effectId : undefined;

    if (!desiredEffectId) {
      for (let i = afterDetail.length - 1; i >= 1; i--) {
        closePopoverAnimated(afterDetail[i]!);
      }
      return;
    }

    if (currentEffectPopover?.dataset.effectPopover === desiredEffectId) {
      return;
    }

    for (let i = afterDetail.length - 1; i >= 1; i--) {
      cleanupClosedPopover(afterDetail[i]!);
    }
    openEffectCardById(deck, desiredEffectId);
  } finally {
    syncingFromHistory = prevSync;
  }
}

function pointInRect(x: number, y: number, rect: DOMRect): boolean {
  return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
}

function initPopoverTransitions(): void {
  // Capture triggers before the browser opens a popover, intercept close/back
  // controls, and open Subjective Experience cards on top of the stack.
  document.addEventListener(
    "click",
    (event) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;

      // Back button inside a stacked card: pop just this top card.
      const backBtn = target.closest<HTMLElement>("[data-stack-back]");
      if (backBtn) {
        const popover = backBtn.closest<HTMLElement>(".psy-popover");
        if (popover) {
          event.preventDefault();
          const deck = popover.closest<HTMLElement>(DECK);
          closePopoverAnimated(popover);
          popStackHistory(deck, 1);
          return;
        }
      }

      // Close-all button inside a stacked card: return straight to the substance card.
      const closeAllBtn = target.closest<HTMLElement>("[data-stack-close-all]");
      if (closeAllBtn) {
        event.preventDefault();
        closeAllPopovers();
        return;
      }

      // Subjective experience pill inside the Effects card: push a new card onto the stack.
      const effectLink = target.closest<HTMLAnchorElement>("a[data-effect-card]");
      if (effectLink && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
        event.preventDefault();
        openEffectCard(effectLink);
        return;
      }

      const trigger = target.closest<HTMLElement>("[popovertarget]");
      if (!trigger) return;
      const id = trigger.getAttribute("popovertarget");
      const popover = id ? document.getElementById(id) : null;
      if (!popover || !popover.matches(".psy-popover")) return;
      const action = trigger.getAttribute("popovertargetaction");
      if (action === "hide" || (action !== "show" && popover.matches(":popover-open"))) {
        event.preventDefault();
        const visible = activeStack().filter((el) => !closingPopovers.has(el));
        const idx = visible.indexOf(popover);
        if (idx >= 0) {
          const deck = popover.closest<HTMLElement>(DECK);
          const levels = visible.length - idx;
          // Close this card and anything stacked on top of it.
          for (let i = visible.length - 1; i >= idx; i--) {
            closePopoverAnimated(visible[i]!);
          }
          popStackHistory(deck, levels);
        } else {
          closePopoverAnimated(popover);
        }
        return;
      }
      const origin = trigger.matches(".psy-dose__ld50, .psy-dose__body")
        ? trigger
        : (trigger.closest<HTMLElement>(".psy-tile, .psy-head, .psy-foot") ?? trigger);
      popoverOrigins.set(popover, origin);
      // Opening a fresh Level-1 detail card replaces any existing stack cleanly.
      const prevSync = syncingFromHistory;
      syncingFromHistory = true;
      closeAllPopovers(true);
      syncingFromHistory = prevSync;
    },
    true,
  );

  // Clicking a peeking card behind pops straight back to it; clicking outside
  // all stacked cards pops the top card cleanly and absorbs the click.
  let suppressNextClick = false;
  document.addEventListener(
    "pointerdown",
    (event) => {
      if (event.button !== 0) return;
      const stack = activeStack().filter((el) => !closingPopovers.has(el));
      if (stack.length === 0) return;

      // Allow interacting with modal dialogs (e.g. Cart / Intake guard) or the country picker.
      if (document.querySelector("dialog[open]")) return;
      const countryPicker = document.querySelector<HTMLElement>("[data-country-picker]:popover-open");
      if (countryPicker && pointInRect(event.clientX, event.clientY, countryPicker.getBoundingClientRect())) {
        return;
      }

      const top = stack.at(-1)!;
      if (pointInRect(event.clientX, event.clientY, top.getBoundingClientRect())) {
        return;
      }

      // Did the user tap a peeking card behind the active card?
      for (let i = stack.length - 2; i >= 0; i--) {
        if (pointInRect(event.clientX, event.clientY, stack[i]!.getBoundingClientRect())) {
          event.preventDefault();
          event.stopImmediatePropagation();
          suppressNextClick = true;
          popStackTo(i);
          return;
        }
      }

      // Outside all open cards: pop the top card one level back.
      event.preventDefault();
      event.stopImmediatePropagation();
      suppressNextClick = true;
      popTopPopover();
    },
    true,
  );
  document.addEventListener(
    "click",
    (event) => {
      if (!suppressNextClick) return;
      suppressNextClick = false;
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    true,
  );

  // Escape key pops the top card in the stack one level at a time.
  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Escape") return;
      if (document.querySelector("dialog[open], [data-country-picker]:popover-open")) return;
      if (!popTopPopover()) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    true,
  );

  // `toggle` does not bubble: capture phase catches every popover open/close.
  document.addEventListener(
    "toggle",
    (event) => {
      const popover = event.target;
      if (!(popover instanceof HTMLElement) || !popover.matches(".psy-popover")) return;
      if ((event as ToggleEvent).newState === "open") {
        if (!popoverStack.includes(popover)) popoverStack.push(popover);
        syncStackState();
        animatePopoverOpen(popover);
        const deck = popover.closest<HTMLElement>(DECK);
        const target = currentStackTarget(deck);
        if (target.detailSlug) {
          pushStackHistory(deck, target.detailSlug, target.effectId);
        }
        // Eagerly prefetch subjective effect descriptions as soon as Effects opens.
        if (popover.hasAttribute("data-pop-effects")) {
          void getEffectsCatalog();
        }
      } else {
        cleanupClosedPopover(popover);
      }
    },
    true,
  );
}

export function initSubstanceCards(): void {
  if (initialised) return;
  initialised = true;

  // Before the popover triggers: the click that ends a long press opens nothing.
  document.addEventListener("click", handleHeldClick, true);
  initPopoverTransitions();
  initEffectTimelines();
  initCardPager();
  initCardFeel();

  deckObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) visibleDecks.add(entry.target);
      else visibleDecks.delete(entry.target);
    }
    syncDockVisibility();
  });

  applyAll();
  observeDecks(document);
  onProfileChange(applyAll);
  syncStackFromLocation();
  window.addEventListener("popstate", syncStackFromLocation);

  new MutationObserver((changes) => {
    let added = false;
    for (const change of changes) {
      for (const node of change.addedNodes) {
        if (!(node instanceof HTMLElement)) continue;
        if (node.matches(DECK) || node.querySelector(DECK)) added = true;
      }
    }
    if (added) {
      applyAll();
      observeDecks(document);
      syncStackFromLocation();
    }
    syncDockVisibility();
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-open"] });

  document.addEventListener("change", handleSideChange);
  document.addEventListener("pointerdown", handlePointerDown, { passive: true });
  document.addEventListener("pointermove", handlePointerMove, { passive: true });
  document.addEventListener("pointerup", handlePointerUp);
  document.addEventListener("pointercancel", handlePointerCancel);

  document.addEventListener("pointerdown", handleHoldStart, { passive: true });
  document.addEventListener("pointermove", handleHoldMove, { passive: true });
  document.addEventListener("pointerup", cancelHold);
  document.addEventListener("pointercancel", cancelHold);
  document.addEventListener("contextmenu", handleHeldContextMenu);
}
