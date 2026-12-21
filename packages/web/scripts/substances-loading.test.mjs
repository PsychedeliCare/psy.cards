import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";

const webRoot = new URL("../", import.meta.url);

// Allow Node --experimental-strip-types to resolve Vite-style extensionless .ts imports.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      (specifier.startsWith("./") || specifier.startsWith("../")) &&
      !/\.[a-z0-9]+$/i.test(specifier) &&
      context.parentURL
    ) {
      const candidate = new URL(`${specifier}.ts`, context.parentURL);
      if (candidate.protocol === "file:" && existsSync(fileURLToPath(candidate))) {
        return nextResolve(candidate.href, context);
      }
    }
    return nextResolve(specifier, context);
  },
});

test("SubstancesPage.astro and landing.css wire zero-CLS A6 deck slots, bento skeletons, and staggered reveal states", () => {
  const page = readFileSync(new URL("src/views/SubstancesPage.astro", webRoot), "utf8");
  const css = readFileSync(new URL("src/styles/landing.css", webRoot), "utf8");

  // Preserve sortCategoryStack ordering import & usage.
  assert.ok(page.includes('import { sortCategoryStack } from "../lib/category-stack-order";'));
  assert.ok(page.includes("sortCategoryStack("));

  // Synchronous pre-paint inline script gates [data-cat-stacks] before cards paint
  // and handles ?view=list / ?s= without a mode-switch jump.
  assert.ok(page.includes("<script is:inline>"), "expected synchronous pre-paint inline script");
  assert.ok(
    page.includes('stacks.dataset.stacksState = "loading"'),
    "inline script must set data-stacks-state='loading' before first paint"
  );
  assert.ok(
    page.includes('params.get("view") === "list" || params.has("s")'),
    "inline script must switch to detail mode pre-paint for ?view=list and ?s="
  );

  // Per-column stagger index and A6 bento skeleton structure.
  assert.ok(page.includes("style={`--stack-i: ${deckIdx}`}"), "each column must carry --stack-i");
  assert.ok(
    page.includes('class="cat-stack__skeleton" data-cat-skeleton aria-hidden="true"'),
    "each deck must render an aria-hidden skeleton loader"
  );
  assert.ok(page.includes('class="cat-skel__holo"'), "skeleton top-right hologram slot must be unframed");

  // Zero-CLS CSS invariants.
  assert.ok(
    css.includes("aspect-ratio: var(--psy-card-aspect, 105 / 148);"),
    ".cat-stack__deck must reserve A6 aspect-ratio with an explicit 105 / 148 fallback"
  );
  assert.ok(
    /\.cat-stack__controls\[hidden\]\s*\{[^}]*visibility:\s*hidden/s.test(css),
    "hidden stack controls must preserve their vertical row footprint to prevent row CLS"
  );
  assert.ok(
    css.includes('[data-cat-stacks][data-stacks-state="loading"] .cat-stack__skeleton'),
    "CSS must show skeleton during loading state"
  );
  assert.ok(
    css.includes('[data-cat-stacks][data-stacks-state="ready"] .cat-card'),
    "CSS must stagger scale/fade reveal when data-stacks-state='ready'"
  );
  assert.ok(
    css.includes('[data-cat-stacks][data-stacks-state="settled"] .cat-stack__skeleton'),
    "CSS must remove skeleton animation overhead once settled"
  );
  assert.ok(
    /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*\.cat-skel__card::after/s.test(css),
    "reduced motion must disable shimmer sweep and scale motion"
  );
});

test("initLandingCards measures --cat-scale, applies unreviewed filter, transitions loading -> ready -> settled, and defers reveal in list mode", async (t) => {
  const dom = new JSDOM(
    `<!doctype html><html><body>
      <main class="landing browse-page" data-browse-mode="stacks" data-browse-page>
        <div class="stacks-view" data-stacks-view>
          <nav data-browse-switch>
            <a href="/substances" data-browse-view="categories" class="is-active">Categories</a>
            <a href="/substances?view=list" data-browse-view="list">List</a>
          </nav>
          <input type="checkbox" data-landing-unreviewed-toggle checked />
          <section class="cat-stacks" data-cat-stacks data-stacks-state="loading">
            <div class="cat-stacks__grid">
              <section class="cat-col group-psychedelic" data-cat-col="psychedelic" style="--stack-i: 0">
                <span data-cat-count>2</span>
                <div class="cat-stack" data-cat-stack="psychedelic">
                  <div class="cat-stack__deck" data-cat-deck>
                    <div class="cat-stack__skeleton" data-cat-skeleton aria-hidden="true"></div>
                    <article class="cat-card" data-stack-card data-slug="amanita" data-group="psychedelic" data-unreviewed="true" data-depth="0">
                      <a class="cat-card__hit" href="/amanita"></a>
                    </article>
                    <article class="cat-card" data-stack-card data-slug="lsd" data-group="psychedelic" data-depth="1">
                      <div class="molecule-figure" data-smiles="CCN(CC)C"></div>
                      <a class="cat-card__hit" href="/lsd"></a>
                    </article>
                  </div>
                  <div class="cat-stack__controls" data-cat-controls>
                    <button type="button" data-cat-prev></button>
                    <span data-cat-index>1 / 2</span>
                    <button type="button" data-cat-next></button>
                  </div>
                </div>
              </section>
            </div>
          </section>
        </div>
        <div class="browse-layout">
          <ul class="substance-list" data-substance-list>
            <li data-list-card data-slug="amanita" data-group="psychedelic" data-unreviewed="true"></li>
            <li data-list-card data-slug="lsd" data-group="psychedelic"></li>
          </ul>
          <div class="browse-card" data-list-detail data-initial-slug="lsd"></div>
        </div>
      </main>
    </body></html>`,
    { url: "http://localhost:4321/substances", pretendToBeVisual: true }
  );

  const frames = [];
  const timers = [];
  dom.window.localStorage.setItem("psy-show-unreviewed", "false");
  dom.window.matchMedia = () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  });
  dom.window.scrollTo = () => {};
  dom.window.setTimeout = (fn, ms) => {
    const entry = { fn, ms, cleared: false };
    timers.push(entry);
    return timers.length;
  };
  dom.window.clearTimeout = (id) => {
    if (timers[id - 1]) timers[id - 1].cleared = true;
  };

  class MockImage {
    complete = true;
    set src(_v) {}
    decode() {
      return Promise.resolve();
    }
  }

  const globals = {
    window: dom.window,
    document: dom.window.document,
    history: dom.window.history,
    Element: dom.window.Element,
    HTMLElement: dom.window.HTMLElement,
    HTMLInputElement: dom.window.HTMLInputElement,
    HTMLButtonElement: dom.window.HTMLButtonElement,
    HTMLAnchorElement: dom.window.HTMLAnchorElement,
    Node: dom.window.Node,
    CustomEvent: dom.window.CustomEvent,
    DOMParser: dom.window.DOMParser,
    Image: MockImage,
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    MutationObserver: dom.window.MutationObserver,
    getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
    requestAnimationFrame: (cb) => {
      frames.push(cb);
      return frames.length;
    },
    cancelAnimationFrame: () => {},
  };

  const previous = new Map(
    Object.keys(globals).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)])
  );
  for (const [key, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
  t.after(() => {
    dom.window.close();
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });

  const deck = document.querySelector("[data-cat-deck]");
  Object.defineProperty(deck, "clientWidth", { value: 320, configurable: true });

  const { initLandingCards } = await import("../src/scripts/landing-cards.ts");
  initLandingCards();

  const stacks = document.querySelector("[data-cat-stacks]");
  const amanita = document.querySelector('[data-stack-card][data-slug="amanita"]');
  const lsd = document.querySelector('[data-stack-card][data-slug="lsd"]');

  // Synchronously scaled and filtered BEFORE reveal flips to ready!
  assert.equal(deck.style.getPropertyValue("--cat-scale"), "0.8000");
  assert.equal(amanita.classList.contains("is-filtered-out"), true);
  assert.equal(lsd.dataset.depth, "0", "reviewed card promoted to depth 0 before reveal");
  assert.equal(stacks.dataset.stacksState, "loading");

  // Stays in "loading" while SmilesDrawer has not yet marked .molecule-figure rendered!
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(
    stacks.dataset.stacksState,
    "loading",
    "must wait for pending .molecule-figure render so main-thread SMILES batch never swallows reveal"
  );

  // Simulate SmilesDrawer finishing its SVG batch.
  const mol = document.querySelector(".molecule-figure");
  mol.dataset.moleculeRendered = "true";
  await new Promise((resolve) => setImmediate(resolve));

  // Flush the post-render macrotask yield (setTimeout 0) + double rAF -> transitions to "ready".
  const yieldTimer = timers.find((entry) => !entry.cleared && entry.ms === 0);
  assert.ok(yieldTimer, "expected post-molecule macrotask yield timer");
  yieldTimer.fn();
  assert.equal(stacks.dataset.stacksState, "loading", "waits for double rAF before starting CSS transition");
  while (frames.length) {
    const batch = frames.splice(0, frames.length);
    batch.forEach((cb) => cb(16));
  }
  assert.equal(stacks.dataset.stacksState, "ready");

  // After entrance settle timer fires -> transitions to "settled" (stopping idle skeleton shimmer).
  const settleTimer = timers.find((entry) => !entry.cleared && entry.ms >= 800);
  assert.ok(settleTimer, "expected entrance settle timer");
  settleTimer.fn();
  assert.equal(stacks.dataset.stacksState, "settled");
});
