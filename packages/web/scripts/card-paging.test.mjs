import test from "node:test";
import assert from "node:assert/strict";
import {
  SWIPE_COMMIT_PX,
  bookletNeighbours,
  bookletStep,
  dragOffset,
  swipeCommits,
  swipeDirection,
} from "../src/lib/card-paging.ts";

const slugs = ["lsd", "mushrooms", "dmt", "mdma"];
const FORWARD = -1;
const BACK = 1;

test("travelling forward turns the card over, then brings the next substance", () => {
  assert.deepEqual(bookletStep({ slugs, slug: "lsd", side: "front" }, FORWARD), { kind: "flip", side: "back" });
  assert.deepEqual(bookletStep({ slugs, slug: "lsd", side: "back" }, FORWARD), {
    kind: "page",
    slug: "mushrooms",
    index: 1,
    side: "front",
  });
});

test("travelling back retraces the pages: the previous substance shows its back", () => {
  assert.deepEqual(bookletStep({ slugs, slug: "mushrooms", side: "back" }, BACK), { kind: "flip", side: "front" });
  assert.deepEqual(bookletStep({ slugs, slug: "mushrooms", side: "front" }, BACK), {
    kind: "page",
    slug: "lsd",
    index: 0,
    side: "back",
  });
});

test("a walk through the booklet visits every page once, and the way back is its mirror", () => {
  const walk = (start, direction) => {
    const pages = [`${start.slug}:${start.side}`];
    let state = { slugs, ...start };
    for (let guard = 0; guard < 100; guard++) {
      const step = bookletStep(state, direction);
      if (step.kind === "none") return pages;
      state = step.kind === "flip" ? { ...state, side: step.side } : { ...state, slug: step.slug, side: step.side };
      pages.push(`${state.slug}:${state.side}`);
    }
    assert.fail("the booklet never ends");
  };
  const forward = walk({ slug: "lsd", side: "front" }, FORWARD);
  assert.deepEqual(forward, [
    "lsd:front",
    "lsd:back",
    "mushrooms:front",
    "mushrooms:back",
    "dmt:front",
    "dmt:back",
    "mdma:front",
    "mdma:back",
  ]);
  assert.deepEqual(walk({ slug: "mdma", side: "back" }, BACK), forward.toReversed());
});

test("the first and last pages have nothing beyond them", () => {
  assert.deepEqual(bookletStep({ slugs, slug: "lsd", side: "front" }, BACK), { kind: "none" });
  assert.deepEqual(bookletStep({ slugs, slug: "mdma", side: "back" }, FORWARD), { kind: "none" });
});

test("a ring wraps around both ends", () => {
  assert.deepEqual(bookletStep({ slugs, slug: "lsd", side: "front", wrap: true }, BACK), {
    kind: "page",
    slug: "mdma",
    index: 3,
    side: "back",
  });
  assert.deepEqual(bookletStep({ slugs, slug: "mdma", side: "back", wrap: true }, FORWARD), {
    kind: "page",
    slug: "lsd",
    index: 0,
    side: "front",
  });
});

test("a spread shows both sides, so every step changes the substance", () => {
  for (const side of ["front", "back"]) {
    assert.deepEqual(bookletStep({ slugs, slug: "mushrooms", side, spread: true }, FORWARD), {
      kind: "page",
      slug: "dmt",
      index: 2,
      side: "front",
    });
    assert.deepEqual(bookletStep({ slugs, slug: "mushrooms", side, spread: true }, BACK), {
      kind: "page",
      slug: "lsd",
      index: 0,
      side: "front",
    });
  }
  assert.deepEqual(bookletStep({ slugs, slug: "lsd", side: "front", spread: true }, BACK), { kind: "none" });
});

test("a card outside the order still turns over, but never pages", () => {
  assert.deepEqual(bookletStep({ slugs, slug: "caffeine", side: "front" }, FORWARD), { kind: "flip", side: "back" });
  assert.deepEqual(bookletStep({ slugs, slug: "caffeine", side: "back" }, FORWARD), { kind: "none" });
  assert.deepEqual(bookletStep({ slugs, slug: "caffeine", side: "front" }, BACK), { kind: "none" });
  assert.deepEqual(bookletStep({ slugs: [], slug: "lsd", side: "back" }, FORWARD), { kind: "none" });
  assert.deepEqual(bookletStep({ slugs: ["lsd"], slug: "lsd", side: "back", wrap: true }, FORWARD), { kind: "none" });
});

test("neighbours are the substances one step either way, whichever side shows", () => {
  assert.deepEqual(bookletNeighbours({ slugs, slug: "mushrooms" }), { previous: "lsd", next: "dmt" });
  assert.deepEqual(bookletNeighbours({ slugs, slug: "lsd" }), { previous: undefined, next: "mushrooms" });
  assert.deepEqual(bookletNeighbours({ slugs, slug: "mdma" }), { previous: "dmt", next: undefined });
  assert.deepEqual(bookletNeighbours({ slugs, slug: "lsd", wrap: true }), { previous: "mdma", next: "mushrooms" });
  assert.deepEqual(bookletNeighbours({ slugs, slug: "caffeine" }), { previous: undefined, next: undefined });
});

test("the card follows the finger onto a page and resists where there is none", () => {
  const page = { kind: "page", slug: "dmt", index: 2, side: "front" };
  assert.equal(dragOffset(-120, page, 360), -120);
  assert.equal(dragOffset(75, page, 360), 75);
  assert.equal(dragOffset(-120, { kind: "flip", side: "back" }, 360), 0);

  const none = { kind: "none" };
  assert.equal(dragOffset(0, none, 360), 0);
  let previous = 0;
  for (let dx = 10; dx <= 2000; dx += 10) {
    const offset = dragOffset(dx, none, 360);
    assert.ok(offset > previous, "keeps giving a little");
    assert.ok(offset < 60, "never past a sixth of the card");
    assert.ok(offset < dx, "always behind the finger");
    assert.equal(dragOffset(-dx, none, 360), -offset);
    previous = offset;
  }
  assert.equal(dragOffset(80, none, 0), 0);
  assert.equal(dragOffset(Number.NaN, page, 360), 0);
});

test("a swipe commits from the threshold on, in the direction it travelled", () => {
  assert.equal(swipeCommits(SWIPE_COMMIT_PX - 1), false);
  assert.equal(swipeCommits(-(SWIPE_COMMIT_PX - 1)), false);
  assert.equal(swipeCommits(SWIPE_COMMIT_PX), true);
  assert.equal(swipeCommits(-SWIPE_COMMIT_PX), true);
  assert.equal(swipeDirection(-1), -1);
  assert.equal(swipeDirection(30), 1);
});
