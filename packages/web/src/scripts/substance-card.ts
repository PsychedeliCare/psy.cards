/**
 * Behaviour for two-sided substance cards, wherever they are rendered
 * (server-rendered pages, list/wheel fragments and the modal):
 *
 * - personalises dose tiles and scales from the body profile;
 * - flips with a direction that follows the gesture (swipe or side tabs);
 * - shows the body dock only while a card is on screen.
 *
 * The flip itself is CSS-only (radio inputs), so cards work without JS.
 */

import { getPageI18n, getUiString } from "../i18n/client";
import {
  bacPerUnit,
  caffeineSingleDoseMg,
  lighterThanPct,
  perKgToMg,
  unitsToLimit,
  upperLimitMg,
} from "../lib/personal-dose";
import { getProfile, onProfileChange, type BodyProfile } from "./body-profile";

const DECK = "[data-psy-deck]";
const SWIPE_MIN_PX = 48;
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

/* ---------- Flip direction & swipe ---------- */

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
}

let swipe: { deck: HTMLElement; x: number; y: number; id: number; horizontal?: boolean } | null = null;

function handlePointerDown(event: PointerEvent): void {
  if (event.pointerType === "mouse" || !event.isPrimary) return;
  const target = event.target instanceof Element ? event.target : null;
  const deck = target?.closest<HTMLElement>(DECK);
  if (!deck || !target?.closest(".psy-card") || target.closest("[popover]") || isSpread(deck)) return;
  swipe = { deck, x: event.clientX, y: event.clientY, id: event.pointerId };
}

function handlePointerMove(event: PointerEvent): void {
  if (!swipe || event.pointerId !== swipe.id || swipe.horizontal !== undefined) return;
  const dx = Math.abs(event.clientX - swipe.x);
  const dy = Math.abs(event.clientY - swipe.y);
  if (dx < 10 && dy < 10) return;
  swipe.horizontal = dx > dy * 1.4;
  if (!swipe.horizontal) swipe = null;
}

function handlePointerUp(event: PointerEvent): void {
  if (!swipe || event.pointerId !== swipe.id) return;
  const { deck, x, horizontal } = swipe;
  swipe = null;
  const dx = event.clientX - x;
  if (!horizontal || Math.abs(dx) < SWIPE_MIN_PX) return;
  const back = deck.querySelector<HTMLInputElement>('.psy-deck__radio[value="back"]');
  setSide(deck, back?.checked ? "front" : "back", dx < 0 ? -1 : 1);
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
}

/* ---------- Detail card modal FLIP layout animations ---------- */

const popoverOrigins = new WeakMap<HTMLElement, HTMLElement>();
const popoverAnimations = new WeakMap<HTMLElement, Animation[]>();
const closingPopovers = new WeakSet<HTMLElement>();
const POPOVER_OPEN_EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
const POPOVER_CLOSE_EASE = "cubic-bezier(0.4, 0, 0.2, 1)";

function cancelPopoverMotion(popover: HTMLElement): void {
  for (const anim of popoverAnimations.get(popover) ?? []) anim.cancel();
  popoverAnimations.delete(popover);
}

function popoverFlipTransform(popover: HTMLElement, origin: HTMLElement | undefined): {
  transform: string;
  radius: string;
} {
  const toRect = popover.getBoundingClientRect();
  const toRadius = getComputedStyle(popover).borderRadius || "20px";
  if (!origin?.isConnected || toRect.width <= 0 || toRect.height <= 0) {
    return { transform: "translate3d(0, 18px, 0) scale(0.92)", radius: toRadius };
  }
  const fromRect = origin.getBoundingClientRect();
  if (fromRect.width <= 0 || fromRect.height <= 0) {
    return { transform: "translate3d(0, 18px, 0) scale(0.92)", radius: toRadius };
  }
  const dx = fromRect.left + fromRect.width / 2 - (toRect.left + toRect.width / 2);
  const dy = fromRect.top + fromRect.height / 2 - (toRect.top + toRect.height / 2);
  const sx = Math.max(0.32, Math.min(1.15, fromRect.width / toRect.width));
  const sy = Math.max(0.22, Math.min(1.15, fromRect.height / toRect.height));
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
  const { transform, radius } = popoverFlipTransform(popover, origin);
  const toRadius = getComputedStyle(popover).borderRadius || "20px";
  const anims: Animation[] = [
    popover.animate(
      [
        { transform, opacity: 0.72, borderRadius: radius },
        { transform: "none", opacity: 1, borderRadius: toRadius },
      ],
      { duration: 310, easing: POPOVER_OPEN_EASE },
    ),
  ];
  const body = popover.querySelector<HTMLElement>(".psy-popover__body");
  if (body) {
    anims.push(
      body.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 180,
        delay: 75,
        easing: "ease-out",
        fill: "backwards",
      }),
    );
  }
  popoverAnimations.set(popover, anims);
}

function closePopoverAnimated(popover: HTMLElement): void {
  if (!popover.matches(":popover-open") || closingPopovers.has(popover)) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    popover.hidePopover();
    return;
  }
  closingPopovers.add(popover);
  cancelPopoverMotion(popover);
  popover.dataset.closing = "";
  const origin = popoverOrigins.get(popover);
  const { transform, radius } = popoverFlipTransform(popover, origin);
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
      { transform: "none", opacity: 1, borderRadius: fromRadius },
      { transform, opacity: 0, borderRadius: radius },
    ],
    { duration: 220, easing: POPOVER_CLOSE_EASE, fill: "forwards" },
  );
  anims.push(cardAnim);
  popoverAnimations.set(popover, anims);
  void cardAnim.finished.catch(() => {}).finally(() => {
    cancelPopoverMotion(popover);
    delete popover.dataset.closing;
    closingPopovers.delete(popover);
    if (popover.matches(":popover-open")) popover.hidePopover();
  });
}

function initPopoverTransitions(): void {
  // Capture trigger tile before the browser opens the popover, and intercept
  // explicit close buttons so closing runs the reverse FLIP transition.
  document.addEventListener(
    "click",
    (event) => {
      const target = event.target instanceof Element ? event.target : null;
      const trigger = target?.closest<HTMLElement>("[popovertarget]");
      if (!trigger) return;
      const id = trigger.getAttribute("popovertarget");
      const popover = id ? document.getElementById(id) : null;
      if (!popover || !popover.matches(".psy-popover")) return;
      const action = trigger.getAttribute("popovertargetaction");
      if (action === "hide" || (action !== "show" && popover.matches(":popover-open"))) {
        event.preventDefault();
        closePopoverAnimated(popover);
        return;
      }
      const origin =
        trigger.closest<HTMLElement>(".psy-tile, .psy-head, .psy-foot") ?? trigger;
      popoverOrigins.set(popover, origin);
      // Close any other open detail card before opening this one.
      document.querySelectorAll<HTMLElement>(".psy-popover:popover-open").forEach((other) => {
        if (other !== popover) other.hidePopover();
      });
    },
    true,
  );

  // Dismiss clicks outside an open `.psy-popover`: animate back into the
  // source tile and absorb the click so nothing underneath triggers.
  let suppressNextClick = false;
  document.addEventListener(
    "pointerdown",
    (event) => {
      if (event.button !== 0) return;
      const open = document.querySelector<HTMLElement>(".psy-popover:popover-open");
      if (!open) return;
      const target = event.target instanceof Node ? event.target : null;
      const rect = open.getBoundingClientRect();
      const insideRect =
        event.clientX >= rect.left &&
        event.clientX <= rect.right &&
        event.clientY >= rect.top &&
        event.clientY <= rect.bottom;
      if (target && open.contains(target) && (target !== open || insideRect)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      suppressNextClick = true;
      closePopoverAnimated(open);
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

  // Escape key closes the open `.psy-popover` with its reverse layout transition.
  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Escape") return;
      const open = document.querySelector<HTMLElement>(".psy-popover:popover-open");
      if (!open) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      closePopoverAnimated(open);
    },
    true,
  );

  // `toggle` does not bubble: capture phase catches every popover open.
  document.addEventListener(
    "toggle",
    (event) => {
      const popover = event.target;
      if (!(popover instanceof HTMLElement) || !popover.matches(".psy-popover")) return;
      if ((event as ToggleEvent).newState === "open") {
        animatePopoverOpen(popover);
      } else {
        cancelPopoverMotion(popover);
        delete popover.dataset.closing;
      }
    },
    true,
  );
}

export function initSubstanceCards(): void {
  if (initialised) return;
  initialised = true;

  initPopoverTransitions();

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
    }
    syncDockVisibility();
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-open"] });

  document.addEventListener("change", handleSideChange);
  document.addEventListener("pointerdown", handlePointerDown, { passive: true });
  document.addEventListener("pointermove", handlePointerMove, { passive: true });
  document.addEventListener("pointerup", handlePointerUp);
  document.addEventListener("pointercancel", () => { swipe = null; });
}
