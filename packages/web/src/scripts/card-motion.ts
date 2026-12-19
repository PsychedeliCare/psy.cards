import { isSpreadDeck } from "./card-pager";
import { animateCardPull, isPullable, returnCard } from "./card-pull";

type Rect = Pick<DOMRect, "left" | "top" | "width" | "height">;

const EASE_OPEN = "cubic-bezier(0.22, 1, 0.36, 1)";
const EASE_CLOSE = "cubic-bezier(0.65, 0, 0.35, 1)";
const EASE_FADE = "cubic-bezier(0.33, 1, 0.68, 1)";

export type SpreadShift = {
  front: HTMLElement;
  back: HTMLElement;
  shiftX: number;
};

/** Returns the horizontal offset that centers the front face in spread view. */
export function measureSpreadShift(panel: HTMLElement): SpreadShift | null {
  const deck = panel.querySelector<HTMLElement>("[data-psy-deck]");
  if (!deck || !isSpreadDeck(deck)) return null;
  const front = deck.querySelector<HTMLElement>(".psy-face--front");
  const back = deck.querySelector<HTMLElement>(".psy-face--back");
  if (!front || !back) return null;
  const shiftX = (back.getBoundingClientRect().left - front.getBoundingClientRect().left) / 2;
  if (!(shiftX > 10)) return null;
  return { front, back, shiftX };
}

/** Slides the front left from center while unfolding the back from behind it. */
export function animateSpreadReveal(
  front: HTMLElement,
  back: HTMLElement,
  shiftX: number,
  duration = 480,
  delay = 0,
): { animations: Animation[]; cleanup: () => void } {
  front.style.zIndex = "2";
  back.style.zIndex = "1";
  const frontAnim = front.animate(
    [
      { transform: `translate3d(${shiftX.toFixed(2)}px, 0, 0)` },
      { transform: "translate3d(0, 0, 0)" },
    ],
    { duration, delay, easing: EASE_OPEN, fill: "both" },
  );
  const backAnim = back.animate(
    [
      {
        offset: 0,
        transform: `perspective(1400px) translate3d(${(-shiftX).toFixed(2)}px, 8px, 0) scale(0.955) rotateY(-14deg)`,
        opacity: 0,
      },
      {
        offset: 0.42,
        transform: `perspective(1400px) translate3d(${(-shiftX * 0.48).toFixed(2)}px, 3px, 0) scale(0.985) rotateY(-5deg)`,
        opacity: 0.94,
      },
      {
        offset: 1,
        transform: "perspective(1400px) translate3d(0, 0, 0) scale(1) rotateY(0deg)",
        opacity: 1,
      },
    ],
    { duration, delay: delay + 25, easing: EASE_OPEN, fill: "both" },
  );
  const cleanup = () => {
    front.style.removeProperty("z-index");
    back.style.removeProperty("z-index");
  };
  return { animations: [frontAnim, backAnim], cleanup };
}

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function isVisibleRect(rect: DOMRect | null | undefined): rect is DOMRect {
  return Boolean(
    rect &&
      rect.width > 0 &&
      rect.height > 0 &&
      rect.bottom > 0 &&
      rect.top < window.innerHeight &&
      rect.right > 0 &&
      rect.left < window.innerWidth,
  );
}

function currentOpacity(element: HTMLElement, fallback: number): number {
  const value = Number.parseFloat(getComputedStyle(element).opacity);
  return Number.isFinite(value) ? value : fallback;
}

function applyRect(element: HTMLElement, rect: Rect, radius: string): void {
  Object.assign(element.style, {
    left: `${rect.left}px`,
    top: `${rect.top}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
    borderRadius: radius,
  });
}

function invertTransform(from: Rect, to: Rect): string {
  return `translate3d(${from.left - to.left}px, ${from.top - to.top}px, 0) scale(${from.width / to.width}, ${from.height / to.height})`;
}

function setOriginHidden(origin: Element | null, hidden: boolean): void {
  if (!(origin instanceof HTMLElement)) return;
  origin.classList.toggle("is-card-motion-origin", hidden);
}

function cancelAnimations(animations: Animation[]): void {
  for (const animation of animations) {
    try {
      animation.commitStyles();
    } catch {
      // commitStyles throws if the animation never started
    }
    animation.cancel();
  }
}

export function clearCardMotionStyles(root: HTMLElement): void {
  const panel = root.querySelector<HTMLElement>("[data-modal-panel]");
  const backdrop = root.querySelector<HTMLElement>(".modal-backdrop");
  panel?.style.removeProperty("opacity");
  panel?.style.removeProperty("transform");
  backdrop?.style.removeProperty("opacity");
}

/** Morph the card surface while its contents keep their final, readable layout. */
export function animateCardModal(
  root: HTMLElement,
  opening: boolean,
  origin: Element | null,
  onComplete: () => void,
): () => void {
  const panel = root.querySelector<HTMLElement>("[data-modal-panel]")!;
  const backdrop = root.querySelector<HTMLElement>(".modal-backdrop")!;
  if (prefersReducedMotion()) {
    clearCardMotionStyles(root);
    setOriginHidden(origin, false);
    onComplete();
    if (!opening) returnCard(origin);
    return () => {};
  }

  // A frameless substance card morphs to and from its front, not the
  // transparent panel around it.
  const surface = panel.querySelector<HTMLElement>(".psy-face--front") ?? panel;

  // Header cards of the combo table are pulled out of (and back into) a deck.
  if (isPullable(origin)) {
    const stop = animateCardPull({ root, panel, backdrop, surface }, opening, origin, onComplete);
    if (stop) return stop;
  }

  // First paint must already be at the animation's starting opacity. Otherwise
  // the open modal flashes at full strength, then the fade plays on top.
  const panelFrom = opening ? 0 : currentOpacity(panel, 1);
  const backdropFrom = opening ? 0 : currentOpacity(backdrop, 1);
  panel.style.opacity = String(panelFrom);
  backdrop.style.opacity = String(backdropFrom);

  const panelRect = surface.getBoundingClientRect();
  const sourceRect = origin instanceof Element && origin.isConnected
    ? origin.getBoundingClientRect()
    : null;
  const animations: Animation[] = [];
  let spreadCleanup: (() => void) | undefined;
  let cancelled = false;
  let finished = false;
  let ghost: HTMLElement | undefined;

  const finish = () => {
    if (cancelled || finished) return;
    finished = true;
    cancelAnimations(animations);
    spreadCleanup?.();
    ghost?.remove();
    setOriginHidden(origin, false);
    if (opening) clearCardMotionStyles(root);
    onComplete();
    if (!opening) clearCardMotionStyles(root);
  };

  const fade = (
    element: HTMLElement,
    from: number,
    to: number,
    duration: number,
    delay = 0,
    onFinish?: () => void,
  ) => {
    const animation = element.animate(
      [{ opacity: from }, { opacity: to }],
      { duration, delay, easing: EASE_FADE, fill: "forwards" },
    );
    if (onFinish) animation.onfinish = onFinish;
    animations.push(animation);
  };

  const spread = opening ? measureSpreadShift(panel) : null;

  if (!isVisibleRect(sourceRect)) {
    const duration = 220;
    const yFrom = opening ? 8 : 0;
    const yTo = opening ? 0 : 8;
    animations.push(
      panel.animate(
        [
          { opacity: panelFrom, transform: `translateY(${yFrom}px)` },
          { opacity: opening ? 1 : 0, transform: `translateY(${yTo}px)` },
        ],
        { duration, easing: EASE_FADE, fill: "forwards" },
      ),
    );
    if (spread) {
      fade(backdrop, backdropFrom, 1, duration, 0);
      const reveal = animateSpreadReveal(spread.front, spread.back, spread.shiftX, 480, 90);
      spreadCleanup = reveal.cleanup;
      animations.push(...reveal.animations);
      reveal.animations[1]!.onfinish = finish;
    } else {
      fade(backdrop, backdropFrom, opening ? 1 : 0, duration, 0, finish);
    }
  } else {
    const radius = getComputedStyle(surface).borderRadius;
    const originSurface = origin?.querySelector(".list-card-shell") ?? origin;
    const sourceRadius = originSurface ? getComputedStyle(originSurface).borderRadius || radius : radius;
    const fromRect = opening ? sourceRect : panelRect;
    const toRect = opening
      ? (spread ? { ...panelRect, left: panelRect.left + spread.shiftX } : panelRect)
      : sourceRect;
    const fromRadius = opening ? sourceRadius : radius;
    const toRadius = opening ? radius : sourceRadius;
    ghost = document.createElement("div");
    ghost.className = "modal-morph";
    ghost.setAttribute("aria-hidden", "true");
    applyRect(ghost, toRect, toRadius);
    ghost.style.transformOrigin = "0 0";
    ghost.style.transform = invertTransform(fromRect, toRect);
    root.appendChild(ghost);
    setOriginHidden(origin, true);
    const duration = opening ? 420 : 300;
    animations.push(
      ghost.animate(
        [
          { transform: invertTransform(fromRect, toRect), borderRadius: fromRadius },
          { transform: "translate3d(0,0,0) scale(1, 1)", borderRadius: toRadius },
        ],
        { duration, easing: opening ? EASE_OPEN : EASE_CLOSE, fill: "forwards" },
      ),
    );
    fade(panel, panelFrom, opening ? 1 : 0, opening ? 240 : 120, opening ? 160 : 0);
    if (spread) {
      fade(backdrop, backdropFrom, 1, duration, 0);
      const reveal = animateSpreadReveal(spread.front, spread.back, spread.shiftX, 480, 360);
      spreadCleanup = reveal.cleanup;
      animations.push(...reveal.animations);
      reveal.animations[1]!.onfinish = finish;
    } else {
      fade(backdrop, backdropFrom, opening ? 1 : 0, duration, 0, finish);
    }
  }

  return () => {
    cancelled = true;
    cancelAnimations(animations);
    spreadCleanup?.();
    ghost?.remove();
    setOriginHidden(origin, false);
  };
}
