/**
 * The small things that make a substance card feel like an object:
 *
 * - with a mouse, the card leans a few degrees under the pointer, a soft light
 *   runs along its edge and the iridescent holographic foil stamp diffracts
 *   along its engraved linework, then the card comes back to rest for reading;
 * - preview cards in category stacks (and touch taps/drags) catch the same
 *   holographic foil sheen passively without adding 3D tilt;
 * - the line drawing of a Subjective Experience card has depth: its layers
 *   shift a little with the pointer;
 * - the effect chips on the front settle in once, when their tile is seen;
 * - on 19 April (Bicycle Day) a small bicycle rides the LSD card's effect
 *   curve, once.
 *
 * All of it is decoration: nothing here is needed to read or use a card, and
 * none of it runs under reduced motion. Rotation and sheen are exponentially
 * damped in rAF against untransformed layout boxes so CSS never retargets 3D
 * quaternion transitions mid-flight or flickers compositor layers.
 */

/** Both sides show at once: the side tabs are hidden by the spread container query. */
function isSpreadDeck(deck: HTMLElement): boolean {
  const tabs = deck.querySelector<HTMLElement>(".psy-deck__tabs");
  return !tabs || getComputedStyle(tabs).display === "none";
}

const DECK = "[data-psy-deck]";
const CARD_HOST = "[data-psy-deck], [data-psy-preview]";
const FLIP_MS = 620;
/** Degrees at the card's edge. Kept small: the card is there to be read. */
const TILT_SINGLE = 2.4;
const TILT_SPREAD = 1.5;
/** A still pointer means reading: the card eases back flat. */
const TILT_REST_MS = 1400;
const TOUCH_SETTLE_MS = 280;
/** Exponential smoothing time constants (ms) for active tracking vs settling. */
const TAU_ACTIVE_MS = 52;
const TAU_SETTLE_MS = 135;

const fineQuery = "(hover: hover) and (pointer: fine)";
const reducedQuery = "(prefers-reduced-motion: reduce)";

const TILT_PROPS = [
  "--tilt-ax",
  "--tilt-ay",
  "--tilt-a",
  "--sheen",
  "--sheen-x",
  "--sheen-y",
  "--holo-x",
  "--holo-y",
  "--holo-dx",
  "--holo-dy",
  "--holo-angle",
] as const;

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

/* ---------- Pointer tilt, holographic foil diffraction & edge light ---------- */

type BoxSnapshot = {
  docLeft: number;
  docTop: number;
  width: number;
  height: number;
};

type Tilt = {
  deck: HTMLElement;
  /** The untransformed box the pointer is measured against in single-card mode. */
  card: HTMLElement;
  spread: boolean;
  /** Preview cards (e.g. /substances stacks) receive foil sheen without 3D tilt. */
  preview: boolean;
  /** Touch or coarse pointers drive foil sheen passively without 3D tilt. */
  sheenOnly: boolean;
  /** What leans: the whole card, or one side of a spread (null when preview/sheenOnly). */
  target: HTMLElement | null;
  /** The side the light and hologram beam run along. */
  lit: HTMLElement | null;
  /** Cached untransformed bounding box of `lit` (avoids 3D-rotation coord feedback). */
  litBox: BoxSnapshot | null;
  active: boolean;
  resting: boolean;
  goalRx: number;
  goalRy: number;
  goalSheen: number;
  goalPx: number;
  goalPy: number;
  curRx: number;
  curRy: number;
  curSheen: number;
  curPx: number;
  curPy: number;
  lastAx: number;
  lastAy: number;
  hasPoint: boolean;
};

type ResolvedCard = {
  deck: HTMLElement;
  card: HTMLElement;
  face: HTMLElement | null;
  preview: boolean;
};

const flipTimers = new WeakMap<HTMLElement, number>();
let fine: MediaQueryList | undefined;
let reduced: MediaQueryList | undefined;
let tilt: Tilt | null = null;
let frame = 0;
let lastFrameTime = 0;
let restTimer = 0;
let touchSettleTimer = 0;

function scrollXOffset(): number {
  return typeof window.scrollX === "number" ? window.scrollX : 0;
}

function scrollYOffset(): number {
  return typeof window.scrollY === "number" ? window.scrollY : 0;
}

function snapshotBox(element: HTMLElement): BoxSnapshot | null {
  const rect = element.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  return {
    docLeft: rect.left + scrollXOffset(),
    docTop: rect.top + scrollYOffset(),
    width: rect.width,
    height: rect.height,
  };
}

function tiltable(deck: HTMLElement): boolean {
  if (
    deck.dataset.stackDepth !== undefined ||
    deck.dataset.flipping !== undefined ||
    deck.dataset.spinning !== undefined ||
    // /about & /vision tilt their own cards.
    deck.closest(".hc")
  ) {
    return false;
  }
  const stackCard = deck.closest<HTMLElement>("[data-stack-card]");
  if (stackCard && (stackCard.dataset.depth !== "0" || stackCard.classList.contains("is-dragging"))) {
    return false;
  }
  return true;
}

function resolveCardTarget(target: Element | null): ResolvedCard | null {
  const directCard = target?.closest<HTMLElement>(".psy-card") ?? null;
  if (directCard) {
    const deck = directCard.parentElement?.matches(CARD_HOST) ? directCard.parentElement : null;
    if (!deck) return null;
    const preview =
      directCard.classList.contains("psy-card--preview") || deck.dataset.psyPreview === "true";
    const face =
      target?.closest<HTMLElement>(".psy-face") ??
      (preview ? directCard.querySelector<HTMLElement>(".psy-face--front") : null);
    return { deck, card: directCard, face, preview };
  }

  // Category stacks (/substances) render an inert scaled `.psy-card--preview`
  // beneath a full-card `.cat-card__hit` overlay link.
  const stackCard = target?.closest<HTMLElement>("[data-stack-card]") ?? null;
  if (!stackCard || stackCard.dataset.depth !== "0" || stackCard.classList.contains("is-dragging")) {
    return null;
  }
  const previewCard = stackCard.querySelector<HTMLElement>(".psy-card--preview");
  const deck = previewCard?.parentElement?.matches(CARD_HOST) ? previewCard.parentElement : null;
  if (!previewCard || !deck) return null;
  const face = previewCard.querySelector<HTMLElement>(".psy-face--front");
  return { deck, card: previewCard, face, preview: true };
}

function clearElementProps(item: HTMLElement | null): void {
  if (!item) return;
  delete item.dataset.tilt;
  for (const name of TILT_PROPS) {
    item.style.removeProperty(name);
  }
}

function dropTiltImmediately(): void {
  window.clearTimeout(restTimer);
  window.clearTimeout(touchSettleTimer);
  if (!tilt) return;
  clearElementProps(tilt.target);
  if (tilt.lit !== tilt.target) clearElementProps(tilt.lit);
  tilt = null;
}

function endTilt(): void {
  window.clearTimeout(restTimer);
  window.clearTimeout(touchSettleTimer);
  if (!tilt) return;
  tilt.active = false;
  tilt.resting = true;
  tilt.goalRx = 0;
  tilt.goalRy = 0;
  tilt.goalSheen = 0;
  scheduleApply();
}

function rest(): void {
  if (!tilt) return;
  // Flat for reading; the light stays where the pointer is.
  tilt.resting = true;
  tilt.goalRx = 0;
  tilt.goalRy = 0;
  if (tilt.target) tilt.target.dataset.tilt = "rest";
  scheduleApply();
}

function writeFaceSheen(face: HTMLElement, box: BoxSnapshot): void {
  if (!tilt) return;
  const localWidth = face.offsetWidth || box.width;
  const localHeight = face.offsetHeight || box.height;
  const sheet = face.querySelector<HTMLElement>(":scope > .psy-face__sheet");
  const px = tilt.curPx;
  const py = tilt.curPy;
  const holoX = px * localWidth - (sheet?.offsetLeft ?? 0);
  const holoY = py * localHeight - (sheet?.offsetTop ?? 0);
  const holoAngle = (px - 0.5) * 72 - (py - 0.5) * 54;
  face.dataset.tilt = tilt.active ? "on" : "rest";
  setProperty(face, "--sheen-x", `${(px * 100).toFixed(1)}%`);
  setProperty(face, "--sheen-y", `${(py * 100).toFixed(1)}%`);
  setProperty(face, "--holo-x", `${holoX.toFixed(1)}px`);
  setProperty(face, "--holo-y", `${holoY.toFixed(1)}px`);
  setProperty(face, "--holo-dx", (px - 0.5).toFixed(3));
  setProperty(face, "--holo-dy", (py - 0.5).toFixed(3));
  setProperty(face, "--holo-angle", `${holoAngle.toFixed(1)}deg`);
  setProperty(face, "--sheen", tilt.curSheen > 0.996 ? "1" : tilt.curSheen.toFixed(3));
}

function stepTilt(dt: number): boolean {
  if (!tilt) return false;
  if (!tilt.card.isConnected || !tiltable(tilt.deck)) {
    dropTiltImmediately();
    return false;
  }

  const tauTilt = tilt.active && !tilt.resting ? TAU_ACTIVE_MS : TAU_SETTLE_MS;
  const kTilt = 1 - Math.exp(-dt / tauTilt);
  const kSheen = 1 - Math.exp(-dt / (tilt.active ? 38 : TAU_SETTLE_MS));
  const kPos = 1 - Math.exp(-dt / 28);

  tilt.curRx += (tilt.goalRx - tilt.curRx) * kTilt;
  tilt.curRy += (tilt.goalRy - tilt.curRy) * kTilt;
  tilt.curSheen += (tilt.goalSheen - tilt.curSheen) * kSheen;
  tilt.curPx += (tilt.goalPx - tilt.curPx) * kPos;
  tilt.curPy += (tilt.goalPy - tilt.curPy) * kPos;

  if (Math.abs(tilt.goalRx - tilt.curRx) < 0.004) tilt.curRx = tilt.goalRx;
  if (Math.abs(tilt.goalRy - tilt.curRy) < 0.004) tilt.curRy = tilt.goalRy;
  if (Math.abs(tilt.goalSheen - tilt.curSheen) < 0.004) tilt.curSheen = tilt.goalSheen;
  if (Math.abs(tilt.goalPx - tilt.curPx) < 0.0005) tilt.curPx = tilt.goalPx;
  if (Math.abs(tilt.goalPy - tilt.curPy) < 0.0005) tilt.curPy = tilt.goalPy;

  if (tilt.target) {
    const angle = Math.hypot(tilt.curRx, tilt.curRy);
    tilt.target.dataset.tilt = tilt.resting || !tilt.active ? "rest" : "on";
    if (angle >= 0.005) {
      tilt.lastAx = tilt.curRx / angle;
      tilt.lastAy = tilt.curRy / angle;
      setProperty(tilt.target, "--tilt-ax", tilt.lastAx.toFixed(4));
      setProperty(tilt.target, "--tilt-ay", tilt.lastAy.toFixed(4));
      setProperty(tilt.target, "--tilt-a", `${angle.toFixed(3)}deg`);
    } else {
      setProperty(tilt.target, "--tilt-ax", tilt.lastAx.toFixed(4));
      setProperty(tilt.target, "--tilt-ay", tilt.lastAy.toFixed(4));
      setProperty(tilt.target, "--tilt-a", "0deg");
    }
  }

  if (tilt.lit && tilt.litBox) {
    writeFaceSheen(tilt.lit, tilt.litBox);
  }

  const settled =
    tilt.curRx === tilt.goalRx &&
    tilt.curRy === tilt.goalRy &&
    tilt.curSheen === tilt.goalSheen &&
    tilt.curPx === tilt.goalPx &&
    tilt.curPy === tilt.goalPy;

  if (settled && !tilt.active) {
    dropTiltImmediately();
    return false;
  }
  return !settled;
}

function trackTilt(event: PointerEvent, target: Element | null, sheenOnly: boolean): void {
  const resolved = resolveCardTarget(target);
  if (!resolved || !tiltable(resolved.deck)) {
    endTilt();
    return;
  }
  const { deck, card, face, preview } = resolved;
  const spread = !preview && isSpreadDeck(deck);
  const nextTarget =
    preview || sheenOnly
      ? null
      : spread
        ? face
        : card.querySelector<HTMLElement>(":scope > .psy-card__inner");

  if (
    !tilt ||
    tilt.deck !== deck ||
    tilt.sheenOnly !== sheenOnly ||
    tilt.preview !== preview ||
    tilt.target !== nextTarget ||
    tilt.lit !== face
  ) {
    dropTiltImmediately();
    // Measure `face` (or `card` in single mode) while still flat at 0deg so 3D
    // rotation never feeds back into pointer coordinates.
    const measureEl = spread || preview ? face : card;
    const litBox = measureEl ? snapshotBox(measureEl) : null;
    tilt = {
      deck,
      card,
      spread,
      preview,
      sheenOnly,
      target: nextTarget,
      lit: face,
      litBox,
      active: true,
      resting: false,
      goalRx: 0,
      goalRy: 0,
      goalSheen: 1,
      goalPx: 0.5,
      goalPy: 0.5,
      curRx: 0,
      curRy: 0,
      curSheen: 0,
      curPx: 0.5,
      curPy: 0.5,
      lastAx: 0,
      lastAy: 1,
      hasPoint: false,
    };
  } else {
    tilt.active = true;
    tilt.resting = false;
    tilt.goalSheen = 1;
  }

  const box = tilt.litBox ?? (face ? snapshotBox(face) : snapshotBox(card));
  if (!box) return;
  tilt.litBox = box;

  const left = box.docLeft - scrollXOffset();
  const top = box.docTop - scrollYOffset();
  const px = clamp((event.clientX - left) / box.width);
  const py = clamp((event.clientY - top) / box.height);

  tilt.goalPx = px;
  tilt.goalPy = py;
  if (!tilt.hasPoint) {
    tilt.curPx = px;
    tilt.curPy = py;
    tilt.hasPoint = true;
  }

  if (!preview && !sheenOnly) {
    const max = spread ? TILT_SPREAD : TILT_SINGLE;
    tilt.goalRx = (0.5 - py) * 2 * max;
    tilt.goalRy = (px - 0.5) * 2 * max * 1.2;
    window.clearTimeout(restTimer);
    restTimer = window.setTimeout(rest, TILT_REST_MS);
  } else {
    tilt.goalRx = 0;
    tilt.goalRy = 0;
  }
}

/* ---------- Depth in the effect illustrations ---------- */

let fxArt: HTMLElement | null = null;
let fxX = 0;
let fxY = 0;
let fxDirty = false;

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
  if (rect.width <= 0 || rect.height <= 0) return;
  fxX = clamp(((event.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
  fxY = clamp(((event.clientY - rect.top) / rect.height) * 2 - 1, -1, 1);
  fxDirty = true;
}

function applyFx(): void {
  if (!fxDirty) return;
  fxDirty = false;
  if (!fxArt?.isConnected) return;
  setProperty(fxArt, "--fx-px", fxX.toFixed(3));
  setProperty(fxArt, "--fx-py", fxY.toFixed(3));
}

function scheduleApply(): void {
  if (frame) return;
  frame = requestAnimationFrame(function tick(now) {
    frame = 0;
    const dt = lastFrameTime > 0 && now > lastFrameTime ? Math.min(64, now - lastFrameTime) : 16.67;
    lastFrameTime = now;
    const keepGoing = stepTilt(dt);
    applyFx();
    if (keepGoing) {
      scheduleApply();
    } else {
      lastFrameTime = 0;
    }
  });
}

function handlePointerMove(event: PointerEvent): void {
  if (reducedMotion()) return;
  const target = event.target instanceof Element ? event.target : null;
  if (event.pointerType === "mouse") {
    const sheenOnly = !(fine?.matches ?? true);
    trackTilt(event, target, sheenOnly);
    trackFx(event, target);
    scheduleApply();
    return;
  }
  if (event.pointerType === "touch" || event.pointerType === "pen") {
    window.clearTimeout(touchSettleTimer);
    trackTilt(event, target, true);
    scheduleApply();
  }
}

function handleTouchStart(event: PointerEvent): void {
  if (reducedMotion() || (event.pointerType !== "touch" && event.pointerType !== "pen")) return;
  window.clearTimeout(touchSettleTimer);
  const target = event.target instanceof Element ? event.target : null;
  trackTilt(event, target, true);
  scheduleApply();
}

function handleTouchEnd(event: PointerEvent): void {
  if (event.pointerType !== "touch" && event.pointerType !== "pen") return;
  window.clearTimeout(touchSettleTimer);
  touchSettleTimer = window.setTimeout(endTilt, TOUCH_SETTLE_MS);
}

/** The card is turning: it stays level until the turn is over. */
function handleSideChange(event: Event): void {
  const radio = event.target;
  if (!(radio instanceof HTMLInputElement) || !radio.matches(".psy-deck__radio")) return;
  const deck = radio.closest<HTMLElement>(DECK);
  if (!deck) return;
  if (tilt?.deck === deck) dropTiltImmediately();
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

/** Marks any failed HDR illustration `<img>` so CSS falls back cleanly to `.psy-holo-box`. */
function guardHoloHdrImages(root: ParentNode = document): void {
  for (const img of root.querySelectorAll<HTMLImageElement>(".psy-holo-hdr")) {
    if (img.dataset.hdrGuarded === "true") continue;
    img.dataset.hdrGuarded = "true";
    const fail = () => {
      if (img.currentSrc && img.currentSrc.endsWith(".avif")) {
        img.dataset.hdrFailed = "true";
      }
    };
    img.addEventListener("error", fail, { once: true });
    if (img.complete && img.naturalWidth === 0 && img.currentSrc.endsWith(".avif")) {
      img.dataset.hdrFailed = "true";
    }
  }
}

/** Looks after the cards in `root`; called whenever cards are added to the page. */
export function feelDecks(root: ParentNode = document): void {
  guardHoloHdrImages(root);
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
  fine = window.matchMedia(fineQuery);
  reduced = window.matchMedia(reducedQuery);
  guardHoloHdrImages(document);
  seenObserver = new IntersectionObserver(handleSeen, { threshold: 0.6 });
  document.addEventListener("change", handleSideChange);
  document.addEventListener("pointerdown", handleTouchStart, { passive: true });
  document.addEventListener("pointermove", handlePointerMove, { passive: true });
  document.addEventListener("pointerup", handleTouchEnd, { passive: true });
  document.addEventListener("pointercancel", handleTouchEnd, { passive: true });
  document.documentElement.addEventListener("pointerleave", endTilt);
  // The layout may have changed between one card and two sides.
  window.addEventListener("resize", dropTiltImmediately);
}
