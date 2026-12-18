/**
 * The combo chart's substance headers are decks of cards. Opening one is a
 * single movement: the card is pulled up out of its deck, with more and more
 * of it showing above the edge it was tucked behind, and grows into the card
 * of the modal. Closing plays the same movement back.
 *
 * Two elements draw it:
 * - the layer, which covers the viewport and is cut along the deck's edges
 *   (the next card, the table), so the card comes out from behind them;
 * - the card inside it, which has the proportions of the modal's card. It only
 *   ever moves and scales uniformly, so nothing is stretched on the way.
 *
 * The pull starts on the click, while the content loads. The morph takes over
 * from wherever the pull is by then: both are functions of time that add up,
 * so there is no seam between them.
 */

const PULL_MS = 360;
/** The pull gets this head start before the card begins to grow. */
const HEAD_START_MS = 150;
const MORPH_MS = 500;
const CLOSE_MS = 520;
const A6_RATIO = 148 / 105;
/** Share of the card that stays tucked in its deck when it is fully pulled. */
const TUCKED = 0.26;
const VIEWPORT_GUTTER = 8;
const FAR = 10000;

/** Where the card is: `pull` out of the deck, `morph` into the modal (0–1). */
type Pose = { pull: number; morph: number };
type Box = { left: number; top: number; width: number; height: number };

type Deck = {
  origin: HTMLElement;
  rect: Box;
  /** Corner radius of the deck's cards. */
  radius: number;
  /** Top colored accent band height on the deck card, in px. */
  band: number;
  /** Rows are covered from below, columns from the right. */
  isRow: boolean;
  /** The last card of a deck has nothing on top of it. */
  isLast: boolean;
  /** How far up the card can be pulled, in px. */
  travel: number;
  /** The next card covers this one right of `nextLeft` and below `nextTop`. */
  nextLeft: number;
  nextTop: number;
  /** Nothing of the deck shows below this line. */
  edge: number;
  /** Set when the card is partly scrolled under the pinned headers. */
  startLeft: number;
  startTop: number;
};

type CardPull = {
  deck: Deck;
  layer: HTMLElement;
  card: HTMLElement;
  band: HTMLElement;
  label: HTMLElement;
  shade: HTMLElement;
  lift: Animation | null;
  cancel: () => void;
};

let active: CardPull | null = null;
/** Where an interrupted movement stopped, so the next one starts there. */
let interrupted: { origin: HTMLElement; pose: Pose } | null = null;

const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const mix = (from: number, to: number, amount: number) => from + (to - from) * amount;
/** Smoothed 0–1 progress of `value` between two bounds. */
function between(value: number, from: number, to: number): number {
  const x = clamp((value - from) / (to - from));
  return x * x * (3 - 2 * x);
}

/** `cubic-bezier()` as a function, to combine movements that overlap. */
function bezier(x1: number, y1: number, x2: number, y2: number): (x: number) => number {
  const at = (a: number, b: number, t: number) =>
    3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let low = 0;
    let high = 1;
    for (let step = 0; step < 24; step += 1) {
      const middle = (low + high) / 2;
      if (at(x1, x2, middle) < x) low = middle;
      else high = middle;
    }
    return at(y1, y2, (low + high) / 2);
  };
}

const PULL_CURVE = [0.3, 0.1, 0.2, 1] as const;
const pullEase = bezier(...PULL_CURVE);
const morphEase = bezier(0.45, 0, 0.12, 1);
const shrinkEase = bezier(0.5, 0, 0.2, 1);
const dropEase = bezier(0.4, 0, 0.3, 1);

export function isPullable(origin: Element | null): origin is HTMLElement {
  return origin instanceof HTMLElement && origin.hasAttribute("data-card-pull");
}

function setOut(origin: HTMLElement, out: boolean): void {
  origin.classList.toggle("is-card-motion-origin", out);
}

function announceReturn(origin: HTMLElement): void {
  setOut(origin, false);
  origin.dispatchEvent(new CustomEvent("card-motion:returned", { bubbles: true }));
}

/** Puts a card back without any movement (reduced motion, card not in view). */
export function returnCard(origin: Element | null): void {
  if (isPullable(origin)) announceReturn(origin);
}

function measureDeck(origin: HTMLElement): Deck | null {
  const header = origin.closest<HTMLElement>("th");
  const wrap = origin.closest<HTMLElement>(".table-wrap");
  if (!header || !wrap) return null;
  const rect = origin.getBoundingClientRect();
  const cell = header.getBoundingClientRect();
  if (
    !rect.width || !rect.height || cell.bottom <= 0 || cell.top >= window.innerHeight ||
    cell.right <= 0 || cell.left >= window.innerWidth
  ) return null;

  const isRow = header.matches(".row-head");
  let sibling = (isRow ? header.parentElement : header)?.nextElementSibling;
  while (sibling && !sibling.getClientRects().length) sibling = sibling.nextElementSibling;
  const next = sibling?.querySelector(".stack-card")?.getBoundingClientRect();

  let nextLeft = next?.left ?? FAR;
  let nextTop = next?.top ?? FAR;
  let edge = cell.bottom;
  let startLeft = -FAR;
  let startTop = -FAR;
  if (isRow) {
    // Covered over its full width by the next row's card.
    if (next) edge = nextTop;
    nextLeft = FAR;
    nextTop = FAR;
    const head = wrap.querySelector(".table-head-stick")?.getBoundingClientRect();
    if (head && rect.top < head.bottom) startTop = head.bottom;
  } else {
    const strip = header.closest("[data-head-scroll]")?.getBoundingClientRect();
    if (strip && rect.left < strip.left) startLeft = strip.left;
  }
  const nav = document.querySelector(".category-nav")?.getBoundingClientRect();
  if (nav && nav.top > cell.top) edge = Math.min(edge, nav.top);

  const showing = Math.max(0, Math.min(edge, cell.bottom) - rect.top);
  const height = rect.width * A6_RATIO;
  const travel = Math.max(
    showing * 0.5,
    Math.min(height * (1 - TUCKED) - showing, rect.top - VIEWPORT_GUTTER)
  );
  const radius = Number.parseFloat(getComputedStyle(origin).borderTopLeftRadius) || 0;
  const heightPx = cell.height || 52;
  const band = clamp(heightPx * 0.085, 3.5, 4.5);
  return { origin, rect, radius, band, isRow, isLast: !next, travel, nextLeft, nextTop, edge, startLeft, startTop };
}

const LABEL_PROPS = [
  "color", "display", "align-items", "justify-content", "gap", "padding", "font-family",
  "font-size", "font-weight", "letter-spacing", "line-height", "text-align", "text-shadow",
  "white-space", "max-width", "box-sizing",
] as const;

/** A copy of the header's text, styled like it wherever it is put. */
function copyLabel(origin: HTMLElement): HTMLElement {
  const copyStyles = (source: Element, target: HTMLElement) => {
    const computed = getComputedStyle(source);
    for (const prop of LABEL_PROPS) target.style.setProperty(prop, computed.getPropertyValue(prop));
  };
  const label = document.createElement("div");
  label.className = "card-pull__label";
  copyStyles(origin, label);
  for (const child of origin.children) {
    const copy = document.createElement("span");
    copy.textContent = child.textContent;
    copyStyles(child, copy);
    label.appendChild(copy);
  }
  return label;
}

function layerClip(deck: Deck, box: Box, { pull, morph }: Pose): string {
  // The card comes forward as it starts to grow: the edges it was behind
  // move out of its way, just ahead of it.
  const free = between(morph, 0, 0.4);
  const margin = mix(0, 160, free);
  const right = mix(Math.min(deck.nextLeft, box.left + box.width), box.left + box.width, free) + margin;
  const bottom = mix(deck.edge, Math.max(deck.edge, box.top + box.height), free) + margin;
  const nextLeft = deck.nextLeft === FAR ? FAR : right;
  const nextTop = Math.min(deck.nextTop, bottom);
  const left = deck.startLeft === -FAR ? -FAR : mix(deck.startLeft, Math.min(deck.startLeft, box.left), free) - margin;
  const top = deck.startTop === -FAR
    ? -FAR
    : mix(deck.startTop, deck.rect.top - deck.travel - VIEWPORT_GUTTER, pull) - mix(0, 2000, free);
  // The next card has rounded corners, with a bit of this one showing there.
  const { radius, rect } = deck;
  const arc = [0, 0.25, 0.5, 0.75, 1].map((step) => [
    radius * (1 - Math.sin((step * Math.PI) / 2)),
    radius * (1 - Math.cos((step * Math.PI) / 2)),
  ]);
  // Without a next card, its own rounded corners show.
  const curve = deck.isLast ? -1 : 1;
  const points = deck.isRow
    ? [
        [left, top], [FAR, top], [FAR, bottom + radius * curve],
        ...arc.map(([x, y]) => [rect.left + rect.width - y!, bottom + x! * curve]),
        ...arc.map(([x, y]) => [rect.left + x!, bottom + y! * curve]),
        [left, bottom + radius * curve],
      ]
    : [
        [left, top], [FAR, top], [FAR, nextTop],
        ...arc.map(([x, y]) => [nextLeft + x!, nextTop + y!]),
        [nextLeft, bottom], [left, bottom],
      ];
  return `polygon(${points.map(([x, y]) => `${x!.toFixed(2)}px ${y!.toFixed(2)}px`).join(", ")})`;
}

/** Lays the card out at `width`; its label and top band keep the deck's size at `scale`. */
function layOut({ deck, card, band, label }: CardPull, width: number, height: number, scale: number): void {
  card.style.width = `${width}px`;
  card.style.height = `${height}px`;
  band.style.transform = `scaleY(${(deck.band / scale).toFixed(4)})`;
  label.style.transform = `scale(${1 / scale})`;
}

function surfaceKeyframe({ isRow }: Deck, pose: Pose, scale: number, radius: number): Keyframe {
  // From the deck's hairline border and overlap shadow to the modal card's deep shadow.
  // Lengths are divided by the scale so borders stay crisp at 1px on screen.
  const height = Math.max(pose.pull * 0.6, between(pose.morph, 0, 0.5));
  const light = document.documentElement.dataset.colorScheme === "light";
  const px = (value: number) => `${(value / scale).toFixed(2)}px`;
  const edge = "color-mix(in oklab, var(--color-fg) 15%, transparent)";
  const highlight = light ? "rgb(255 255 255 / 0.45)" : "rgb(255 255 255 / 0.14)";
  const dropAlpha = light ? 0.22 : 0.58;
  return {
    borderRadius: `${radius.toFixed(2)}px`,
    boxShadow: `inset 0 0 0 ${px(1)} ${edge}, inset ${px(isRow ? 0 : 1)} ${px(1)} 0 ${highlight}, ${px(mix(isRow ? 0 : -2, 0, height))} ${px(mix(isRow ? -2 : 0, 18, height))} ${px(mix(6, 40, height))} ${px(mix(-1, -8, height))} rgb(0 0 0 / ${dropAlpha})`,
  };
}

function createPull(deck: Deck): CardPull {
  const { origin, rect } = deck;
  const computed = getComputedStyle(origin);
  const layer = document.createElement("div");
  layer.className = "card-pull";
  layer.setAttribute("aria-hidden", "true");
  const card = document.createElement("div");
  card.className = "card-pull__card";
  card.style.setProperty("--hue", computed.getPropertyValue("--hue").trim() || computed.backgroundColor);
  card.style.filter = computed.filter;
  const band = document.createElement("div");
  band.className = "card-pull__band";
  const label = copyLabel(origin);
  label.style.width = `${rect.width}px`;
  label.style.height = `${rect.height}px`;
  card.append(label, band);

  // The edge casts a soft shadow on the card behind it, as in the table.
  const shade = document.createElement("div");
  shade.className = "card-pull__shade";
  Object.assign(shade.style, {
    left: `${rect.left}px`,
    width: `${rect.width}px`,
    top: `${deck.edge - 8}px`,
  });
  shade.hidden = deck.isRow;
  layer.append(card, shade);
  layer.style.clipPath = layerClip(deck, rect, { pull: 0, morph: 0 });

  const pull: CardPull = { deck, layer, card, band, label, shade, lift: null, cancel: () => {} };
  layOut(pull, rect.width, rect.width * A6_RATIO, 1);
  return pull;
}

const at = (x: number, y: number, scale = 1) =>
  `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${scale.toFixed(5)})`;

/** Starts pulling a card out of its deck, ahead of the modal. */
export function beginCardPull(origin: Element | null): CardPull | null {
  active?.cancel();
  interrupted = null;
  if (!isPullable(origin) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return null;
  const deck = measureDeck(origin);
  if (!deck) return null;

  const pull = createPull(deck);
  const { rect, radius, travel } = deck;
  document.body.appendChild(pull.layer);
  setOut(origin, true);
  const timing: KeyframeAnimationOptions = {
    duration: PULL_MS,
    easing: `cubic-bezier(${PULL_CURVE.join(", ")})`,
    fill: "both",
  };
  // Transform only, so it keeps running while the modal's content is built.
  pull.lift = pull.card.animate(
    [{ transform: at(rect.left, rect.top) }, { transform: at(rect.left, rect.top - travel) }],
    timing
  );
  pull.card.animate(
    [0, 1].map((amount) => surfaceKeyframe(deck, { pull: amount, morph: 0 }, 1, radius)),
    timing
  );
  if (deck.startTop !== -FAR) {
    pull.layer.animate(
      [0, 1].map((amount) => ({ clipPath: layerClip(deck, rect, { pull: amount, morph: 0 }) })),
      timing
    );
  }
  if (window.matchMedia("(pointer: coarse)").matches) navigator.vibrate?.(6);

  // Nothing came of it: the card slides back.
  pull.cancel = () => {
    if (active !== pull) return;
    active = null;
    const { lift } = pull;
    if (!lift) return;
    lift.onfinish = () => {
      pull.layer.remove();
      announceReturn(origin);
    };
    lift.reverse();
  };
  active = pull;
  return pull;
}

// A card that opened as a page must not be found floating on the way back.
if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => {
    if (!active) return;
    active.layer.remove();
    setOut(active.deck.origin, false);
    active = null;
  });
}

type ModalParts = {
  root: HTMLElement;
  panel: HTMLElement;
  backdrop: HTMLElement;
  /** The front of the modal's card, which the pulled card turns into. */
  surface: HTMLElement;
};

/**
 * Turns the pulled card into the modal's (or back). Returns a function that
 * stops the movement where it is, or null when the deck is not in view.
 */
export function animateCardPull(
  { root, panel, backdrop, surface }: ModalParts,
  opening: boolean,
  origin: HTMLElement,
  onComplete: () => void
): (() => void) | null {
  let pull = active?.deck.origin === origin ? active : null;
  if (!pull) {
    const deck = measureDeck(origin);
    if (!deck) return null;
    pull = createPull(deck);
  }
  active = null;

  const from: Pose =
    interrupted?.origin === origin ? interrupted.pose
    : opening ? { pull: 0, morph: 0 }
    : { pull: 1, morph: 1 };
  interrupted = null;

  const { deck, layer, card, band, label, shade, lift } = pull;
  const { rect } = deck;
  const animations: Animation[] = [];
  // Parts of the modal that are not the card itself come in once it has landed.
  const extras = [...panel.querySelectorAll<HTMLElement>(
    ".modal-close, .psy-deck__tabs, .psy-face--back, .psy-card__slice, .psy-card__edge"
  )];
  let frame = 0;
  let total = 0;
  let poseAt: (time: number) => Pose = () => from;
  let settled = false;

  const cleanUp = () => {
    cancelAnimationFrame(frame);
    animations.forEach((animation) => animation.cancel());
    layer.remove();
    for (const property of ["transform", "transform-origin", "opacity"]) {
      panel.style.removeProperty(property);
    }
    backdrop.style.removeProperty("opacity");
  };

  const finish = () => {
    if (settled) return;
    settled = true;
    // The modal is hidden before the styles go, or it would flash.
    if (opening) {
      cleanUp();
      onComplete();
    } else {
      setOut(origin, false);
      onComplete();
      cleanUp();
      announceReturn(origin);
    }
  };

  const play = () => {
    if (opening) {
      const pulled = lift ? Number(lift.currentTime ?? 0) : 0;
      const wait = Math.max(0, HEAD_START_MS - pulled);
      total = wait + MORPH_MS;
      poseAt = (time) => ({
        pull: pullEase((pulled + time) / PULL_MS),
        morph: morphEase((time - wait) / MORPH_MS),
      });
    } else {
      total = CLOSE_MS;
      poseAt = (time) => ({
        pull: from.pull * (1 - dropEase((time / CLOSE_MS - 0.5) / 0.5)),
        morph: from.morph * (1 - shrinkEase(time / CLOSE_MS / 0.68)),
      });
    }

    const panelBox = panel.getBoundingClientRect();
    const target = surface.getBoundingClientRect();
    const scale = rect.width / target.width;
    const deckRadius = deck.radius / scale;
    const surfaceStyle = getComputedStyle(surface);
    const targetRadius = Number.parseFloat(surfaceStyle.borderTopLeftRadius) || 0;
    const targetBand = (Number.parseFloat(surfaceStyle.fontSize) || 14) * 0.32;
    layOut(pull, target.width, target.height, scale);
    panel.style.transformOrigin = `${target.left - panelBox.left}px ${target.top - panelBox.top}px`;

    const samples = Math.ceil(total / 12);
    const poses = Array.from({ length: samples + 1 }, (_, index) => {
      const pose = poseAt((index / samples) * total);
      const size = mix(scale, 1, pose.morph);
      const box: Box = {
        left: mix(rect.left, target.left, pose.morph),
        top: mix(rect.top - deck.travel * pose.pull, target.top, pose.morph),
        width: target.width * size,
        height: target.height * size,
      };
      return { pose, size, box };
    });
    const run = (element: Element, frames: Keyframe[]) => {
      const animation = element.animate(frames, { duration: total, fill: "both" });
      animations.push(animation);
      return animation;
    };
    const fade = (element: Element, opacity: (morph: number) => number) =>
      run(element, poses.map(({ pose }) => ({ opacity: opacity(pose.morph) })));

    // Transforms and opacities get animations of their own, which the
    // browser can run off the main thread.
    const main = run(card, poses.map(({ box, size }) => ({ transform: at(box.left, box.top, size) })));
    run(panel, poses.map(({ box, size }) => ({
      transform: at(box.left - target.left, box.top - target.top, size),
    })));
    run(card, poses.map(({ pose, size }) =>
      surfaceKeyframe(deck, pose, size, mix(deckRadius, targetRadius, pose.morph))
    ));
    run(band, poses.map(({ pose, size }) => ({
      transform: `scaleY(${(mix(deck.band, targetBand, pose.morph) / size).toFixed(4)})`,
    })));
    run(layer, poses.map(({ pose, box }) => ({ clipPath: layerClip(deck, box, pose) })));
    fade(panel, (morph) => between(morph, 0.12, 0.55));
    fade(label, (morph) => 1 - between(morph, 0.04, 0.35));
    fade(shade, (morph) => 1 - between(morph, 0, 0.12));
    // Covered by the modal's card by then: only its shadow is left to fade.
    fade(card, (morph) => 1 - between(morph, 0.8, 1));
    fade(backdrop, (morph) => between(morph, 0, 0.9));
    extras.forEach((element) => fade(element, (morph) => between(morph, 0.72, 1)));

    lift?.cancel();
    // Under the modal's card, over its backdrop.
    if (layer.parentElement !== root) root.appendChild(layer);
    setOut(origin, true);
    main.onfinish = finish;
  };

  if (opening) {
    panel.style.opacity = "0";
    backdrop.style.opacity = "0";
    // Building the content can take a few frames. The card is still on its
    // way out of the deck meanwhile; the morph joins in when it can be smooth.
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(play);
    });
  } else {
    play();
  }

  return () => {
    if (settled) return;
    settled = true;
    const time = Number(animations[0]?.currentTime ?? 0);
    const pose = animations.length
      ? poseAt(time)
      : { pull: pullEase(Number(lift?.currentTime ?? 0) / PULL_MS), morph: from.morph };
    interrupted = { origin, pose };
    cleanUp();
  };
}
