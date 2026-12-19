/**
 * Integration prompts: deals one question at a time from the chosen deck, in
 * a shuffled order that goes through the whole deck before repeating. A note
 * written under a prompt is saved to the logbook with the prompt it answers.
 */
import { LockedError, saveNote } from "../../lib/private-store";
import { showToast } from "../toast";
import { initTabs, reducedMotion, tt, ui } from "./shared";

type Deck = { name: string; prompts: string[]; order: number[]; position: number; panel: HTMLElement };

const SWIPE_PX = 48;

const mounted = new WeakMap<HTMLElement, () => void>();
let root: HTMLElement;
const decks = new Map<string, Deck>();
let current: Deck | undefined;
let draftTarget: { promptId: string; text: string } | undefined;

function shuffle(count: number): number[] {
  const order = Array.from({ length: count }, (_, index) => index);
  for (let index = order.length - 1; index > 0; index -= 1) {
    const other = Math.floor(Math.random() * (index + 1));
    [order[index], order[other]] = [order[other]!, order[index]!];
  }
  return order;
}

function activePrompt(): { promptId: string; text: string } | undefined {
  if (!current) return undefined;
  const index = current.order[current.position]!;
  return {
    promptId: `prompts.${current.name}.${index}`,
    text: current.prompts[index] ?? "",
  };
}

function syncDraftPreview(): void {
  const box = root.querySelector<HTMLElement>("[data-prompt-answering]");
  const label = root.querySelector<HTMLElement>("[data-prompt-answering-text]");
  const rebind = root.querySelector<HTMLButtonElement>("[data-prompt-rebind]");
  if (!box || !label) return;
  if (!draftTarget) {
    box.hidden = true;
    return;
  }
  const active = activePrompt();
  const diverged = active !== undefined && active.promptId !== draftTarget.promptId;
  box.hidden = false;
  label.textContent = tt("prompts.answering", { prompt: draftTarget.text });
  if (rebind) rebind.hidden = !diverged;
}

function render(deck: Deck, direction: 1 | -1 | 0): void {
  const card = deck.panel.querySelector<HTMLElement>("[data-prompt-card]");
  const text = deck.panel.querySelector<HTMLElement>("[data-prompt-text]");
  const count = deck.panel.querySelector<HTMLElement>("[data-prompt-count]");
  const prev = deck.panel.querySelector<HTMLButtonElement>("[data-prompt-prev]");
  if (!card || !text) return;
  const index = deck.order[deck.position]!;
  text.textContent = deck.prompts[index] ?? "";
  if (count) count.textContent = tt("prompts.counter", { index: deck.position + 1, count: deck.prompts.length });
  if (prev) prev.disabled = deck.position === 0;
  syncDraftPreview();
  if (direction !== 0 && !reducedMotion()) {
    card.getAnimations().forEach((anim) => anim.cancel());
    card.animate(
      [
        { transform: `translateX(${direction * 28}px) rotate(${direction * 2.5}deg)`, opacity: 0 },
        { transform: "none", opacity: 1 },
      ],
      { duration: 260, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
  }
}

function haptic(): void {
  if (!matchMedia("(pointer: coarse)").matches) return;
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  navigator.vibrate?.(6);
}

function bounceEdge(card: HTMLElement): void {
  if (reducedMotion()) return;
  card.getAnimations().forEach((anim) => anim.cancel());
  card.animate(
    [
      { transform: card.style.transform || "translateX(0)" },
      { transform: "translateX(0)" },
    ],
    { duration: 220, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
  );
  card.style.transform = "";
  card.style.opacity = "";
}

function step(deck: Deck, direction: 1 | -1): void {
  const next = deck.position + direction;
  let reshuffled = false;
  if (next >= deck.order.length) {
    // Through the whole deck: reshuffle, without repeating the last card first.
    const last = deck.order[deck.position];
    do deck.order = shuffle(deck.prompts.length);
    while (deck.order.length > 1 && deck.order[0] === last);
    deck.position = 0;
    reshuffled = true;
  } else if (next >= 0) {
    deck.position = next;
  } else {
    return;
  }
  render(deck, direction);
  haptic();
  if (reshuffled) showToast(tt("prompts.reshuffled"));
}

function bindSwipe(deck: Deck): void {
  const card = deck.panel.querySelector<HTMLElement>("[data-prompt-card]");
  if (!card) return;
  let pointerId: number | undefined;
  let startX = 0;
  let startY = 0;
  let horizontal: boolean | undefined;

  const resetDrag = (animateBack: boolean) => {
    pointerId = undefined;
    horizontal = undefined;
    delete card.dataset.dragging;
    if (animateBack && card.style.transform) {
      bounceEdge(card);
    } else {
      card.style.transform = "";
      card.style.opacity = "";
    }
  };

  card.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    pointerId = event.pointerId;
    startX = event.clientX;
    startY = event.clientY;
    horizontal = undefined;
    try {
      card.setPointerCapture(event.pointerId);
    } catch {
      // Ignore if capture is unsupported.
    }
  });
  card.addEventListener("pointermove", (event) => {
    if (pointerId !== event.pointerId) return;
    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    if (horizontal === undefined) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      horizontal = Math.abs(dx) > Math.abs(dy) * 1.4;
      if (!horizontal) {
        resetDrag(false);
        return;
      }
      card.dataset.dragging = "";
    }
    if (reducedMotion()) return;
    const atStart = dx > 0 && deck.position === 0;
    const offset = atStart ? dx * 0.25 : dx;
    card.style.transform = `translate3d(${offset.toFixed(1)}px, 0, 0) rotate(${(offset * 0.035).toFixed(2)}deg)`;
    card.style.opacity = atStart ? "1" : String(Math.max(0.45, 1 - Math.abs(offset) / 260));
  });
  card.addEventListener("pointerup", (event) => {
    if (pointerId !== event.pointerId) return;
    const dx = event.clientX - startX;
    const wasHorizontal = horizontal;
    const committed = wasHorizontal && Math.abs(dx) >= SWIPE_PX && !(dx > 0 && deck.position === 0);
    if (committed) {
      resetDrag(false);
      step(deck, dx < 0 ? 1 : -1);
    } else {
      resetDrag(Boolean(wasHorizontal));
    }
  });
  card.addEventListener("pointercancel", () => resetDrag(true));
  card.addEventListener("keydown", (event) => {
    if (event.key === "ArrowRight" || event.key === " " || event.key === "Enter") {
      event.preventDefault();
      step(deck, 1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      step(deck, -1);
    }
  });
}

function select(name: string): void {
  current = decks.get(name) ?? current;
  syncDraftPreview();
}

async function save(form: HTMLFormElement): Promise<void> {
  const field = form.elements.namedItem("text") as HTMLTextAreaElement;
  const text = field.value.trim();
  const target = draftTarget ?? activePrompt();
  if (!text || !target) return;
  const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]');
  if (submit) submit.disabled = true;
  try {
    await saveNote({ text, at: Date.now(), promptId: target.promptId });
    field.value = "";
    draftTarget = undefined;
    syncDraftPreview();
    form.querySelector<HTMLElement>("[data-prompt-open]")?.removeAttribute("hidden");
    showToast(tt("prompts.saved"), { variant: "success" });
  } catch (error) {
    // The only expected failure: the logbook is locked with a passphrase.
    if (error instanceof LockedError) {
      showToast(ui("clock.locked"), { variant: "warning" });
      form.querySelector<HTMLElement>("[data-prompt-open]")?.removeAttribute("hidden");
    } else {
      showToast(tt("prompts.saveError"), { variant: "warning" });
    }
  } finally {
    if (submit) submit.disabled = !field.value.trim();
  }
}

export function initPrompts(container: ParentNode = document): () => void {
  const element = container.querySelector<HTMLElement>("[data-prompts]");
  if (!element) return () => {};
  const existing = mounted.get(element);
  if (existing) return existing;

  const ac = new AbortController();
  const { signal } = ac;
  root = element;
  decks.clear();

  root.querySelectorAll<HTMLElement>("[data-panel]").forEach((panel) => {
    const name = panel.dataset.panel ?? "";
    const list = panel.querySelector<HTMLElement>("[data-prompt-list]");
    const prompts = [...(list?.children ?? [])].map((item) => item.textContent?.trim() ?? "");
    if (!prompts.length) return;
    const deck: Deck = { name, prompts, order: shuffle(prompts.length), position: 0, panel };
    decks.set(name, deck);
    // With scripts on, the full list makes way for one card at a time.
    list?.setAttribute("hidden", "");
    panel.querySelector<HTMLElement>("[data-prompt-stage]")?.removeAttribute("hidden");
    panel.querySelector("[data-prompt-prev]")?.addEventListener("click", () => step(deck, -1), { signal });
    panel.querySelector("[data-prompt-next]")?.addEventListener("click", () => step(deck, 1), { signal });
    bindSwipe(deck);
    render(deck, 0);
  });

  initTabs(
    root,
    (name, isInitial) => {
      select(name);
      if (!isInitial && !root.closest("[data-tool-modal-dialog]")) {
        history.replaceState(null, "", `#${name}`);
      }
    },
    signal,
  );
  const selectTab = (name: string) => {
    const tabsEl = root as HTMLElement & { api?: { select?: (v: string) => boolean } };
    if (tabsEl.api?.select) tabsEl.api.select(name);
    else root.querySelector<HTMLElement>(`[data-tab="${name}"]`)?.click();
  };
  const applyHash = () => {
    const wanted = location.hash.slice(1);
    const initial = decks.has(wanted) ? wanted : "dayAfter";
    selectTab(initial);
    select(initial);
  };
  applyHash();
  window.addEventListener("hashchange", applyHash, { signal });

  const form = root.querySelector<HTMLFormElement>("[data-prompt-note]");
  if (form) {
    form.hidden = false;
    const field = form.elements.namedItem("text") as HTMLTextAreaElement;
    const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]');
    form.addEventListener("input", () => {
      const hasText = Boolean(field.value.trim());
      if (submit) submit.disabled = !hasText;
      if (hasText && !draftTarget) draftTarget = activePrompt();
      else if (!hasText) draftTarget = undefined;
      syncDraftPreview();
    }, { signal });
    form.querySelector("[data-prompt-rebind]")?.addEventListener("click", () => {
      draftTarget = activePrompt();
      syncDraftPreview();
    }, { signal });
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      void save(form);
    }, { signal });
  }

  const cleanup = () => {
    ac.abort();
    mounted.delete(element);
  };
  mounted.set(element, cleanup);
  return cleanup;
}
