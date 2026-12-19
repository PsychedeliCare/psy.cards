/**
 * The small things that make a substance card feel like an object:
 *
 * - with a mouse, the card leans a few degrees under the pointer and a soft
 *   light runs along its edge, then it comes back to rest for reading;
 * - the line drawing of a Subjective Experience card has depth: its layers
 *   shift a little with the pointer;
 * - the effect chips on the front settle in once, when their tile is seen;
 * - on 19 April (Bicycle Day) a small bicycle rides the LSD card's effect
 *   curve, once.
 *
 * All of it is decoration: nothing here is needed to read or use a card, and
 * none of it runs under reduced motion. Like the pointer tilt of /about
 * (about-page.ts), it writes custom properties only, on the few elements that
 * draw them; substance-card.css does the rest.
 */

import { isSpreadDeck } from "./card-pager";

const DECK = "[data-psy-deck]";
const FLIP_MS = 620;
/** Degrees at the card's edge. Kept small: the card is there to be read. */
const TILT_SINGLE = 2.4;
const TILT_SPREAD = 1.5;
/** A still pointer means reading: the card eases back flat. */
const TILT_REST_MS = 1400;
const TILT_CLEAR_MS = 700;

const fineQuery = "(hover: hover) and (pointer: fine)";
const reducedQuery = "(prefers-reduced-motion: reduce)";

let initialised = false;

function clamp(value: number, min = 0, max = 1): number {
  return Math.min(max, Math.max(min, value));
}

function reducedMotion(): boolean {
  return reduced?.matches ?? window.matchMedia(reducedQuery).matches;
}

/** Sets a custom property, touching the element only when the value changed. */
function setProperty(element: HTMLElement, name: string, value: string): void {
  if (element.style.getPropertyValue(name) !== value) element.style.setProperty(name, value);
}

/* ---------- Pointer tilt & edge light ---------- */

type Tilt = {
  deck: HTMLElement;
  /** The untransformed box the pointer is measured against. */
  card: HTMLElement;
  spread: boolean;
  /** What leans: the whole card, or one side of a spread. */
  target: HTMLElement | null;
  /** The side the light runs along. */
  lit: HTMLElement | null;
};

const flipTimers = new WeakMap<HTMLElement, number>();
let reduced: MediaQueryList | undefined;
let tilt: Tilt | null = null;
let pointerX = 0;
let pointerY = 0;
let pointerFace: HTMLElement | null = null;
let frame = 0;
let restTimer = 0;
const clearTimers = new WeakMap<HTMLElement, number>();

function tiltable(deck: HTMLElement): boolean {
  return (
    deck.dataset.stackDepth === undefined &&
    deck.dataset.flipping === undefined &&
    deck.dataset.spinning === undefined &&
    // /about tilts its own cards.
    !deck.closest(".hc")
  );
}

function level(element: HTMLElement | null, lit: HTMLElement | null): void {
  for (const item of [element, lit]) {
    if (!item) continue;
    if (item.dataset.tilt !== undefined) item.dataset.tilt = "rest";
    setProperty(item, "--tilt-a", "0deg");
    setProperty(item, "--sheen", "0");
    window.clearTimeout(clearTimers.get(item));
    clearTimers.set(
      item,
      window.setTimeout(() => {
        delete item.dataset.tilt;
        for (const name of ["--tilt-ax", "--tilt-ay", "--tilt-a", "--sheen", "--sheen-x", "--sheen-y", "--holo-x", "--holo-y"]) {
          item.style.removeProperty(name);
        }
      }, TILT_CLEAR_MS)
    );
  }
}

function endTilt(): void {
  window.clearTimeout(restTimer);
  if (!tilt) return;
  level(tilt.target, tilt.lit);
  tilt = null;
}

function wake(element: HTMLElement): void {
  window.clearTimeout(clearTimers.get(element));
  element.dataset.tilt = "on";
}

function applyTilt(): void {
  if (!tilt) return;
  if (!tilt.card.isConnected || !tiltable(tilt.deck)) {
    endTilt();
    return;
  }
  const face = pointerFace;
  const target = tilt.spread ? face : tilt.card.querySelector<HTMLElement>(":scope > .psy-card__inner");
  if (target !== tilt.target || face !== tilt.lit) {
    level(tilt.target === target ? null : tilt.target, tilt.lit === face ? null : tilt.lit);
    tilt.target = target;
    tilt.lit = face;
  }
  if (target) {
    const rect = (tilt.spread ? target : tilt.card).getBoundingClientRect();
    const px = clamp((pointerX - rect.left) / rect.width);
    const py = clamp((pointerY - rect.top) / rect.height);
    const max = tilt.spread ? TILT_SPREAD : TILT_SINGLE;
    // As on /about: the card gives way under the pointer.
    const rx = (0.5 - py) * 2 * max;
    const ry = (px - 0.5) * 2 * max * 1.2;
    const angle = Math.hypot(rx, ry);
    wake(target);
    // One rotation about an axis in the card's plane (the `rotate` property),
    // so the flip's own `transform` and its transition stay untouched.
    if (angle < 0.01) {
      setProperty(target, "--tilt-ax", "0");
      setProperty(target, "--tilt-ay", "1");
      setProperty(target, "--tilt-a", "0deg");
    } else {
      setProperty(target, "--tilt-ax", rx.toFixed(3));
      setProperty(target, "--tilt-ay", ry.toFixed(3));
      setProperty(target, "--tilt-a", `${angle.toFixed(2)}deg`);
    }
  }
  if (face) {
    const rect = face.getBoundingClientRect();
    // A showing side reads the right way round, turned over or not: its own
    // left is the left on screen.
    const px = clamp((pointerX - rect.left) / rect.width);
    const py = clamp((pointerY - rect.top) / rect.height);
    wake(face);
    setProperty(face, "--sheen-x", `${(px * 100).toFixed(1)}%`);
    setProperty(face, "--sheen-y", `${(py * 100).toFixed(1)}%`);
    setProperty(face, "--holo-x", `${(px * rect.width).toFixed(1)}px`);
    setProperty(face, "--holo-y", `${(py * rect.height).toFixed(1)}px`);
    setProperty(face, "--sheen", "1");
  }
}

function rest(): void {
  if (!tilt?.target) return;
  // Flat for reading; the light stays where the pointer is.
  tilt.target.dataset.tilt = "rest";
  setProperty(tilt.target, "--tilt-a", "0deg");
}

function trackTilt(event: PointerEvent, target: Element | null): void {
  const card = target?.closest<HTMLElement>(".psy-card") ?? null;
  const deck = card?.parentElement?.matches(DECK) ? card.parentElement : null;
  if (!card || !deck || !tiltable(deck)) {
    endTilt();
    return;
  }
  if (tilt?.deck !== deck) {
    endTilt();
    tilt = { deck, card, spread: isSpreadDeck(deck), target: null, lit: null };
  }
  pointerX = event.clientX;
  pointerY = event.clientY;
  pointerFace = target?.closest<HTMLElement>(".psy-face") ?? null;
  window.clearTimeout(restTimer);
  restTimer = window.setTimeout(rest, TILT_REST_MS);
}

/* ---------- Depth in the effect illustrations ---------- */

let fxArt: HTMLElement | null = null;
let fxX = 0;
let fxY = 0;

function trackFx(event: PointerEvent, target: Element | null): void {
  const popover = target?.closest<HTMLElement>(".psy-popover--effect");
  const art = popover?.querySelector<HTMLElement>(".psy-fx-art") ?? null;
  if (fxArt && fxArt !== art) {
    fxArt.style.removeProperty("--fx-px");
    fxArt.style.removeProperty("--fx-py");
  }
  fxArt = art;
  if (!popover || !art) return;
  const rect = popover.getBoundingClientRect();
  fxX = clamp(((event.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
  fxY = clamp(((event.clientY - rect.top) / rect.height) * 2 - 1, -1, 1);
}

function applyFx(): void {
  if (!fxArt?.isConnected) return;
  setProperty(fxArt, "--fx-px", fxX.toFixed(3));
  setProperty(fxArt, "--fx-py", fxY.toFixed(3));
}

function handlePointerMove(event: PointerEvent): void {
  if (event.pointerType !== "mouse" || reduced?.matches) return;
  const target = event.target instanceof Element ? event.target : null;
  trackTilt(event, target);
  trackFx(event, target);
  frame ||= requestAnimationFrame(() => {
    frame = 0;
    applyTilt();
    applyFx();
  });
}

/** The card is turning: it stays level until the turn is over. */
function handleSideChange(event: Event): void {
  const radio = event.target;
  if (!(radio instanceof HTMLInputElement) || !radio.matches(".psy-deck__radio")) return;
  const deck = radio.closest<HTMLElement>(DECK);
  if (!deck) return;
  if (tilt?.deck === deck) endTilt();
  deck.dataset.flipping = "";
  window.clearTimeout(flipTimers.get(deck));
  flipTimers.set(
    deck,
    window.setTimeout(() => {
      delete deck.dataset.flipping;
      if (radio.value === "front") rideIfSeen(deck);
    }, FLIP_MS + 60)
  );
}

/* ---------- Effect chips settle in; Bicycle Day ---------- */

const watched = new WeakSet<Element>();
let seenObserver: IntersectionObserver | undefined;
let bikeRidden = false;

const BIKE = `<svg viewBox="0 0 24 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" focusable="false"><circle cx="5" cy="11" r="3.9"/><circle cx="19" cy="11" r="3.9"/><path d="M5 11 9 4.5h7L19 11M9 4.5l2.6 6.5H5m6.6 0L16 4.5M7.6 3.6h3M15.4 2.8h2.4"/></svg>`;

/** 19 April, the day of Albert Hofmann's ride home in 1943. */
function isBicycleDay(date = new Date()): boolean {
  return date.getMonth() === 3 && date.getDate() === 19;
}

function isShowing(element: HTMLElement): boolean {
  const face = element.closest<HTMLElement>(".psy-face");
  if (face && getComputedStyle(face).visibility === "hidden") return false;
  const rect = element.getBoundingClientRect();
  return rect.width > 0 && rect.bottom > 0 && rect.top < window.innerHeight;
}

/** The bicycle rides the tops of the bars: up the come-up, over the peak, down again. */
function rideBicycle(bars: HTMLElement): void {
  if (bikeRidden || reducedMotion() || !isShowing(bars)) return;
  const box = bars.getBoundingClientRect();
  const tops = Array.from(bars.querySelectorAll<HTMLElement>(".psy-curve__bar"), (bar) => {
    const rect = bar.getBoundingClientRect();
    return { x: rect.left + rect.width / 2 - box.left, y: rect.top - box.top };
  });
  if (tops.length < 2 || box.width === 0) return;
  bikeRidden = true;

  const bike = document.createElement("span");
  bike.className = "psy-curve__bike";
  bike.setAttribute("aria-hidden", "true");
  bike.innerHTML = BIKE;
  bars.append(bike);
  const size = bike.getBoundingClientRect();
  // Wheels on the curve, but never above the chart: the tile's title is there.
  const road = tops.map((point) => ({ x: point.x, y: Math.max(point.y, size.height) }));
  const start = road[0]!.x;
  const length = road.at(-1)!.x - start;
  if (length <= 0) {
    bike.remove();
    return;
  }
  const keyframes: Keyframe[] = road.map((point, index) => {
    const before = road[Math.max(0, index - 1)]!;
    const after = road[Math.min(road.length - 1, index + 1)]!;
    const slope = clamp((Math.atan2(after.y - before.y, after.x - before.x) * 180) / Math.PI, -32, 32);
    return {
      offset: clamp((point.x - start) / length),
      transform: `translate3d(${point.x.toFixed(1)}px, ${point.y.toFixed(1)}px, 0) translate(-50%, -100%) rotate(${slope.toFixed(1)}deg)`,
    };
  });
  // It appears on the first bar and is gone by the last.
  keyframes[0]!.opacity = 0;
  keyframes[1]!.opacity = 1;
  keyframes.at(-2)!.opacity = 1;
  keyframes.at(-1)!.opacity = 0;
  const ride = bike.animate(keyframes, { duration: 5600, easing: "linear", fill: "both" });
  const done = () => bike.remove();
  ride.finished.then(done, done);
}

function rideIfSeen(deck: HTMLElement): void {
  const bars = deck.querySelector<HTMLElement>(".psy-face--front .psy-curve__bars[data-bike]");
  if (bars) rideBicycle(bars);
}

function handleSeen(entries: IntersectionObserverEntry[]): void {
  for (const entry of entries) {
    if (!entry.isIntersecting || !(entry.target instanceof HTMLElement)) continue;
    if (entry.target.matches(".psy-curve__bars")) {
      rideBicycle(entry.target);
      if (bikeRidden) seenObserver?.unobserve(entry.target);
      continue;
    }
    seenObserver?.unobserve(entry.target);
    entry.target.dataset.settle = "";
  }
}

/** Looks after the cards in `root`; called whenever cards are added to the page. */
export function feelDecks(root: ParentNode = document): void {
  if (!seenObserver || reducedMotion()) return;
  const bicycleDay = !bikeRidden && isBicycleDay();
  for (const deck of root.querySelectorAll<HTMLElement>(DECK)) {
    const chips = deck.querySelector<HTMLElement>(".psy-face--front .psy-tile--effects");
    if (chips && !watched.has(chips)) {
      watched.add(chips);
      seenObserver.observe(chips);
    }
    if (!bicycleDay || deck.closest<HTMLElement>("[data-substance-key]")?.dataset.substanceKey !== "lsd") continue;
    const bars = deck.querySelector<HTMLElement>(".psy-face--front .psy-curve__bars");
    if (bars && !watched.has(bars)) {
      watched.add(bars);
      bars.dataset.bike = "";
      seenObserver.observe(bars);
    }
  }
}

export function initCardFeel(): void {
  if (initialised) return;
  initialised = true;
  reduced = window.matchMedia(reducedQuery);
  seenObserver = new IntersectionObserver(handleSeen, { threshold: 0.6 });
  document.addEventListener("change", handleSideChange);
  if (window.matchMedia(fineQuery).matches) {
    document.addEventListener("pointermove", handlePointerMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", endTilt);
    // The layout may have changed between one card and two sides.
    window.addEventListener("resize", endTilt);
  }
}
