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

import { animateSpreadReveal, measureSpreadShift } from "./card-motion";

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
  /** Outer coloured frame thickness on the deck card, in px. */
  frame: number;
  /** Coloured header band height on the deck card, in px. */
  headH: number;
  /** Slug for `/assets/molecules/<slug>.png`. */
  moleculeSlug: string;
  /** True when the deck header is an unreviewed extension substance. */
  unreviewed: boolean;
  /** Rows are covered from below, columns from the right. */
  isRow: boolean;
  /** The last card of a deck has nothing on top of it. */
  isLast: boolean;
  /** How far up the card can be pulled, in px. */
  travel: number;
  /** How far left a column card slides out from behind its neighbour, in px. */
  pullX: number;
  /** The next card covers this one right of `nextLeft` and below `nextTop`. */
  nextLeft: number;
  nextTop: number;
  /** Nothing of the deck shows below this line. */
  edge: number;
  /** Nor right of this one: row cards and the last column run on behind the table. */
  side: number;
  /** Width of the card that is not behind the table. */
  shownWidth: number;
  /** Set when the card is partly scrolled under the pinned headers. */
  startLeft: number;
  startTop: number;
};

type CardPull = {
  deck: Deck;
  layer: HTMLElement;
  card: HTMLElement;
  sheet: HTMLElement;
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
  const side = isRow || !next ? cell.right : FAR;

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
  const computed = getComputedStyle(origin);
  const radius = Number.parseFloat(computed.borderTopLeftRadius) || 0;
  const frame = Number.parseFloat(computed.paddingLeft) || 2.5;
  const headH = origin.querySelector<HTMLElement>(".stack-card__head")?.getBoundingClientRect().height || 24;
  const moleculeSlug = origin.dataset.moleculeSlug ?? "";
  const unreviewed = origin.closest('[data-unreviewed="true"]') !== null;
  const pullX = !isRow && startLeft === -FAR ? Math.min(radius + 6, Math.max(0, rect.left - VIEWPORT_GUTTER)) : 0;
  return {
    origin,
    rect,
    radius,
    frame,
    headH,
    moleculeSlug,
    unreviewed,
    isRow,
    isLast: !next,
    travel,
    pullX,
    nextLeft,
    nextTop,
    edge,
    side,
    shownWidth: Math.min(rect.width, side - rect.left),
    startLeft,
    startTop,
  };
}

const LABEL_PROPS = [
  "color", "display", "align-items", "justify-content", "gap", "padding", "font-family",
  "font-size", "font-weight", "letter-spacing", "line-height", "text-align", "text-shadow",
  "white-space", "max-width", "box-sizing",
] as const;

/** A copy of the header band (glowing molecule + title), styled like the deck card. */
function copyLabel(origin: HTMLElement, deck: Deck): HTMLElement {
  const copyStyles = (source: Element, target: HTMLElement) => {
    const computed = getComputedStyle(source);
    for (const prop of LABEL_PROPS) target.style.setProperty(prop, computed.getPropertyValue(prop));
  };
  const head = origin.querySelector<HTMLElement>(".stack-card__head") ?? origin;
  const label = document.createElement("div");
  label.className = "card-pull__label";
  copyStyles(head, label);
  label.style.width = `${deck.shownWidth}px`;
  label.style.height = `${deck.headH}px`;
  if (deck.moleculeSlug) {
    const sourceMol = origin.querySelector<HTMLElement>(".stack-card__molecule");
    const mol = document.createElement("span");
    mol.className = "card-pull__molecule";
    mol.style.setProperty("--mask", `url(/assets/molecules/${deck.moleculeSlug}.png)`);
    if (sourceMol) {
      const molStyle = getComputedStyle(sourceMol);
      mol.style.right = molStyle.right;
      mol.style.width = molStyle.width;
      mol.style.height = molStyle.height;
    }
    label.appendChild(mol);
  }
  const textSource = head.querySelector<HTMLElement>(".label-text") ?? head;
  const text = document.createElement("span");
  text.className = "card-pull__title";
  text.textContent = textSource.textContent;
  copyStyles(textSource, text);
  label.appendChild(text);
  return label;
}

const CURVE_HEIGHTS = [16, 42, 74, 88, 92, 84, 68, 48, 30, 14] as const;

function createSkeletonSheet(withSkeleton: boolean): HTMLElement {
  const sheet = document.createElement("div");
  sheet.className = "card-pull__sheet";
  if (!withSkeleton) return sheet;
  const bars = CURVE_HEIGHTS.map((h) => `<i style="--h:${h}%"></i>`).join("");
  const dots = Array.from({ length: 8 }, (_, i) => `<i${i % 3 === 0 ? ' class="is-on"' : ""}></i>`).join("");
  const effects = Array.from({ length: 4 }, () => `<span class="card-pull__skel-fx"><b></b><i></i></span>`).join("");
  sheet.innerHTML = `
    <div class="card-pull__skel">
      <div class="card-pull__skel-meta">
        <i class="card-pull__skel-pill"></i>
        <i class="card-pull__skel-line card-pull__skel-line--alias"></i>
      </div>
      <div class="card-pull__skel-grid">
        <div class="card-pull__skel-tile card-pull__skel-tile--dose">
          <i class="card-pull__skel-kicker"></i>
          <i class="card-pull__skel-track"></i>
          <span class="card-pull__skel-ticks"><i></i><i></i><i></i><i></i></span>
        </div>
        <div class="card-pull__skel-tile card-pull__skel-tile--wide">
          <i class="card-pull__skel-kicker"></i>
          <i class="card-pull__skel-big"></i>
          <i class="card-pull__skel-line"></i>
        </div>
        <div class="card-pull__skel-tile card-pull__skel-tile--narrow">
          <i class="card-pull__skel-kicker"></i>
          <i class="card-pull__skel-big card-pull__skel-big--sm"></i>
          <span class="card-pull__skel-dots">${dots}</span>
        </div>
        <div class="card-pull__skel-tile card-pull__skel-tile--wide">
          <i class="card-pull__skel-kicker"></i>
          <span class="card-pull__skel-bars">${bars}</span>
        </div>
        <div class="card-pull__skel-tile card-pull__skel-tile--narrow">
          <i class="card-pull__skel-kicker"></i>
          <span class="card-pull__skel-fx-list">${effects}</span>
        </div>
        <div class="card-pull__skel-tile card-pull__skel-tile--full">
          <i class="card-pull__skel-kicker"></i>
          <i class="card-pull__skel-line"></i>
          <i class="card-pull__skel-line card-pull__skel-line--short"></i>
        </div>
      </div>
      <div class="card-pull__skel-foot">
        <i class="card-pull__skel-line card-pull__skel-line--brand"></i>
        <i class="card-pull__skel-cta"></i>
      </div>
    </div>
  `;
  return sheet;
}

function layerClip(deck: Deck, box: Box, { pull, morph }: Pose): string {
  // The card comes forward as it starts to grow: the edges it was behind
  // move out of its way, just ahead of it.
  const free = between(morph, 0, 0.4);
  const margin = mix(0, 160, free);
  const right = mix(deck.nextLeft, Math.max(deck.nextLeft, box.left + box.width), free) + margin;
  const bottom = mix(deck.edge, Math.max(deck.edge, box.top + box.height), free) + margin;
  const nextLeft = deck.nextLeft === FAR ? FAR : right;
  const nextTop = Math.min(deck.nextTop, bottom);
  const side = deck.side === FAR
    ? FAR
    : mix(deck.side, Math.max(deck.side, box.left + box.width), free) + margin;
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
  const points = deck.isRow
    ? [
        [left, top], [side, top], [side, bottom],
        // The last row is cut off straight by the table's bottom edge.
        ...(deck.isLast
          ? [[left, bottom]]
          : [
              ...arc.map(([x, y]) => [rect.left + x!, bottom + y!]),
              [left, bottom + radius],
            ]),
      ]
    : deck.isLast
    ? [[left, top], [side, top], [side, bottom], [left, bottom]]
    : [
        [left, top], [FAR, top], [FAR, nextTop],
        ...arc.map(([x, y]) => [nextLeft + x!, nextTop + y!]),
        [nextLeft, bottom], [left, bottom],
      ];
  return `polygon(${points.map(([x, y]) => `${x!.toFixed(2)}px ${y!.toFixed(2)}px`).join(", ")})`;
}

/** Lays the card out at `width`; its label, frame, and header keep the deck's size at `scale`. */
function layOut({ deck, card, sheet, label }: CardPull, width: number, height: number, scale: number): void {
  card.style.width = `${width}px`;
  card.style.height = `${height}px`;
  card.style.fontSize = `${(width / 27.5).toFixed(2)}px`;
  const framePx = (deck.frame / scale).toFixed(2);
  const headPx = (deck.headH / scale).toFixed(2);
  const innerR = Math.max(0, (deck.radius - deck.frame) / scale).toFixed(2);
  sheet.style.top = `${headPx}px`;
  sheet.style.left = `${framePx}px`;
  sheet.style.right = `${framePx}px`;
  sheet.style.bottom = `${framePx}px`;
  sheet.style.borderRadius = `${innerR}px`;
  label.style.transform = `scale(${1 / scale})`;
}

function surfaceKeyframe({ isRow }: Deck, pose: Pose, scale: number, radius: number): Keyframe {
  // From the deck's frame rim and overlap shadow to the modal card's deep shadow.
  // Lengths are divided by the scale so borders stay crisp at 1px on screen.
  const height = Math.max(pose.pull * 0.6, between(pose.morph, 0, 0.5));
  const light = document.documentElement.dataset.colorScheme === "light";
  const px = (value: number) => `${(value / scale).toFixed(2)}px`;
  const edge = light
    ? "color-mix(in oklab, var(--frame-hue, #888), black 12%)"
    : "color-mix(in oklab, var(--frame-hue, #888), white 18%)";
  const highlight = light ? "rgb(255 255 255 / 0.35)" : "rgb(255 255 255 / 0.14)";
  const dropAlpha = light ? 0.22 : 0.58;
  return {
    borderRadius: `${radius.toFixed(2)}px`,
    boxShadow: `inset 0 0 0 ${px(1)} ${edge}, inset ${px(isRow ? 0 : 1)} ${px(1)} 0 ${highlight}, ${px(mix(isRow ? 0 : -2, 0, height))} ${px(mix(isRow ? -2 : 0, 18, height))} ${px(mix(6, 40, height))} ${px(mix(-1, -8, height))} rgb(0 0 0 / ${dropAlpha})`,
  };
}

function createPull(deck: Deck, withSkeleton: boolean): CardPull {
  const { origin, rect } = deck;
  const computed = getComputedStyle(origin);
  const layer = document.createElement("div");
  layer.className = "card-pull";
  layer.setAttribute("aria-hidden", "true");
  const card = document.createElement("div");
  card.className = "card-pull__card";
  card.style.setProperty("--hue", computed.getPropertyValue("--hue").trim() || computed.backgroundColor);
  if (deck.unreviewed) card.dataset.unreviewed = "true";
  card.style.filter = computed.filter;
  const sheet = createSkeletonSheet(withSkeleton);
  const label = copyLabel(origin, deck);
  card.append(label, sheet);

  // The edge casts a soft shadow on the card behind it, as in the table.
  const shade = document.createElement("div");
  shade.className = "card-pull__shade";
  Object.assign(shade.style, {
    left: `${rect.left - deck.pullX}px`,
    width: `${deck.shownWidth + deck.pullX}px`,
    top: `${deck.edge - 8}px`,
  });
  shade.hidden = deck.isRow;
  layer.append(card, shade);
  layer.style.clipPath = layerClip(deck, rect, { pull: 0, morph: 0 });

  const pull: CardPull = { deck, layer, card, sheet, label, shade, lift: null, cancel: () => {} };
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

  const pull = createPull(deck, true);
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
    [{ transform: at(rect.left, rect.top) }, { transform: at(rect.left - deck.pullX, rect.top - travel) }],
    timing
  );
  const skel = pull.sheet.querySelector<HTMLElement>(".card-pull__skel");
  skel?.animate([{ opacity: 0 }, { opacity: 1 }], {
    duration: 200,
    easing: "ease-out",
    fill: "both",
  });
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
    pull = createPull(deck, opening);
  }
  active = null;

  const from: Pose =
    interrupted?.origin === origin ? interrupted.pose
    : opening ? { pull: 0, morph: 0 }
    : { pull: 1, morph: 1 };
  interrupted = null;

  const { deck, layer, card, sheet, label, shade, lift } = pull;
  const { rect } = deck;
  const animations: Animation[] = [];
  let spreadCleanup: (() => void) | undefined;
  let frame = 0;
  let total = 0;
  let poseAt: (time: number) => Pose = () => from;
  let settled = false;

  const cleanUp = () => {
    cancelAnimationFrame(frame);
    animations.forEach((animation) => animation.cancel());
    spreadCleanup?.();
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
    const spread = opening ? measureSpreadShift(panel) : null;
    const spreadShift = spread ? spread.shiftX : 0;
    const landLeft = target.left + spreadShift;
    const scale = rect.width / target.width;
    const deckRadius = deck.radius / scale;
    const surfaceStyle = getComputedStyle(surface);
    const fontSize = Number.parseFloat(surfaceStyle.fontSize) || 14;
    const targetRadius = Number.parseFloat(surfaceStyle.borderTopLeftRadius) || 0;
    const targetFrame = Number.parseFloat(surfaceStyle.paddingLeft) || fontSize * 0.18;
    const targetSheet = surface.querySelector<HTMLElement>(".psy-face__sheet");
    const targetHeadH = targetSheet
      ? targetSheet.getBoundingClientRect().top - target.top
      : fontSize * 3.2;
    const targetInnerRadius = targetSheet
      ? Number.parseFloat(getComputedStyle(targetSheet).borderTopLeftRadius) || Math.max(0, targetRadius - targetFrame)
      : Math.max(0, targetRadius - targetFrame);
    layOut(pull, target.width, target.height, scale);
    panel.style.transformOrigin = `${target.left - panelBox.left}px ${target.top - panelBox.top}px`;

    // Parts of the modal that are not the card itself come in once it has landed.
    const extrasSelector = spread
      ? ".psy-deck__tabs, .psy-card__slice, .psy-card__edge"
      : ".modal-close, .psy-deck__tabs, .psy-face--back, .psy-card__slice, .psy-card__edge";
    const extras = [...panel.querySelectorAll<HTMLElement>(extrasSelector)];

    const samples = Math.ceil(total / 12);
    const poses = Array.from({ length: samples + 1 }, (_, index) => {
      const pose = poseAt((index / samples) * total);
      const size = mix(scale, 1, pose.morph);
      const box: Box = {
        left: mix(rect.left - deck.pullX * pose.pull, landLeft, pose.morph),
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
    // browser can run off the main thread. While the front holds its
    // +spreadShift offset from animateSpreadReveal, panel compensates by
    // -spreadShift * size so front matches `card` pixel-for-pixel and lands
    // with panel at translate3d(0, 0, 0) scale(1).
    run(card, poses.map(({ box, size }) => ({ transform: at(box.left, box.top, size) })));
    run(panel, poses.map(({ box, size }) => ({
      transform: at(box.left - target.left - spreadShift * size, box.top - target.top, size),
    })));
    run(card, poses.map(({ pose, size }) =>
      surfaceKeyframe(deck, pose, size, mix(deckRadius, targetRadius, pose.morph))
    ));
    run(sheet, poses.map(({ pose, size }) => {
      const framePx = mix(deck.frame, targetFrame, pose.morph) / size;
      const headPx = mix(deck.headH, targetHeadH, pose.morph) / size;
      const innerR = Math.max(0, mix(deck.radius - deck.frame, targetInnerRadius, pose.morph) / size);
      return {
        top: `${headPx.toFixed(2)}px`,
        left: `${framePx.toFixed(2)}px`,
        right: `${framePx.toFixed(2)}px`,
        bottom: `${framePx.toFixed(2)}px`,
        borderRadius: `${innerR.toFixed(2)}px`,
      };
    }));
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
    if (spread) {
      const reveal = animateSpreadReveal(spread.front, spread.back, spreadShift, 480, total);
      spreadCleanup = reveal.cleanup;
      animations.push(...reveal.animations);
      const closeBtn = panel.querySelector<HTMLElement>(".modal-close");
      if (closeBtn) {
        animations.push(
          closeBtn.animate([{ opacity: 0 }, { opacity: 1 }], {
            duration: 240,
            delay: total + 140,
            easing: "cubic-bezier(0.33, 1, 0.68, 1)",
            fill: "both",
          }),
        );
      }
      reveal.animations[1]!.onfinish = finish;
    } else {
      animations[0]!.onfinish = finish;
    }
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
