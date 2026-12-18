/**
 * Booklet paging for the two-sided substance cards.
 *
 * The cards read like the pages of a booklet, in the order of the substance
 * list: front of the first, back of the first, front of the second, and so on.
 * Travelling forward from a front turns the card over; from a back it brings
 * the next substance. Travelling back retraces the same pages, so the previous
 * substance arrives showing its back.
 *
 * Pure decisions only; `scripts/card-pager.ts` holds the gestures and the DOM.
 */

export type CardSide = "front" | "back";

/** -1 travels forward (a swipe to the left, the right arrow key); 1 travels back. */
export type PageDirection = -1 | 1;

export type PageStep =
  /** The same card turns to its other side. */
  | { kind: "flip"; side: CardSide }
  /** Another substance arrives, showing `side`. */
  | { kind: "page"; slug: string; index: number; side: CardSide }
  /** Nowhere to go: the first or last page, or a card outside the order. */
  | { kind: "none" };

export type BookletState = {
  /** Substance slugs in reading order. */
  slugs: readonly string[];
  /** The substance on the card. */
  slug: string;
  /** The side that shows. Ignored in a spread. */
  side: CardSide;
  /** Both sides show at once, so every step changes the substance. */
  spread?: boolean;
  /** The order closes into a ring, as on the wheel. */
  wrap?: boolean;
};

/** Travel under this many pixels springs back instead of turning the page. */
export const SWIPE_COMMIT_PX = 48;

const NONE: PageStep = { kind: "none" };

function neighbour(state: BookletState, direction: PageDirection, side: CardSide): PageStep {
  const count = state.slugs.length;
  const index = state.slugs.indexOf(state.slug);
  if (index < 0 || count < 2) return NONE;
  let next = index - direction;
  if (state.wrap) next = (next + count) % count;
  const slug = state.slugs[next];
  if (slug === undefined) return NONE;
  return { kind: "page", slug, index: next, side };
}

/** What one step in `direction` does to the card that `state` describes. */
export function bookletStep(state: BookletState, direction: PageDirection): PageStep {
  if (state.spread) return neighbour(state, direction, "front");
  if (direction === -1) {
    return state.side === "front" ? { kind: "flip", side: "back" } : neighbour(state, direction, "front");
  }
  return state.side === "back" ? { kind: "flip", side: "front" } : neighbour(state, direction, "back");
}

/**
 * The substance one step further in each direction, whichever side shows:
 * the cards worth fetching before the reader gets there.
 */
export function bookletNeighbours(state: Omit<BookletState, "side" | "spread">): { previous?: string; next?: string } {
  const previous = neighbour({ ...state, side: "front" }, 1, "back");
  const next = neighbour({ ...state, side: "back" }, -1, "front");
  return {
    previous: previous.kind === "page" ? previous.slug : undefined,
    next: next.kind === "page" ? next.slug : undefined,
  };
}

/**
 * How far the card travels for a finger that moved `dx`: with the finger when
 * a page waits there, held back when there is none, and not at all when the
 * step only turns the card over (the flip has its own motion).
 */
export function dragOffset(dx: number, step: PageStep, width: number): number {
  if (step.kind === "flip" || !Number.isFinite(dx)) return 0;
  if (step.kind === "page") return dx;
  // Rubber band: ever harder to pull, never past a sixth of the card.
  const limit = Math.max(0, width) / 6;
  if (limit === 0) return 0;
  return Math.sign(dx) * limit * (1 - 1 / (Math.abs(dx) / limit + 1));
}

/** Whether letting go after `dx` turns the page (true) or springs back. */
export function swipeCommits(dx: number): boolean {
  return Math.abs(dx) >= SWIPE_COMMIT_PX;
}

export function swipeDirection(dx: number): PageDirection {
  return dx < 0 ? -1 : 1;
}
