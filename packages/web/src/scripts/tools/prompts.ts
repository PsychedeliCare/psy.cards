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

let initialised = false;
let root: HTMLElement;
const decks = new Map<string, Deck>();
let current: Deck | undefined;

function shuffle(count: number): number[] {
  const order = Array.from({ length: count }, (_, index) => index);
  for (let index = order.length - 1; index > 0; index -= 1) {
    const other = Math.floor(Math.random() * (index + 1));
    [order[index], order[other]] = [order[other]!, order[index]!];
  }
  return order;
}

function render(deck: Deck, direction: 1 | -1 | 0): void {
  const card = deck.panel.querySelector<HTMLElement>("[data-prompt-card]");
  const text = deck.panel.querySelector<HTMLElement>("[data-prompt-text]");
  const count = deck.panel.querySelector<HTMLElement>("[data-prompt-count]");
  if (!card || !text) return;
  const index = deck.order[deck.position]!;
  text.textContent = deck.prompts[index] ?? "";
  if (count) count.textContent = tt("prompts.counter", { index: deck.position + 1, count: deck.prompts.length });
  if (direction !== 0 && !reducedMotion()) {
    card.animate(
      [
        { transform: `translateX(${direction * 26}px) rotate(${direction * 2.5}deg)`, opacity: 0 },
        { transform: "none", opacity: 1 },
      ],
      { duration: 260, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
  }
}

function step(deck: Deck, direction: 1 | -1): void {
  const next = deck.position + direction;
  if (next >= deck.order.length) {
    // Through the whole deck: reshuffle, without repeating the last card first.
    const last = deck.order[deck.position];
    do deck.order = shuffle(deck.prompts.length);
    while (deck.order.length > 1 && deck.order[0] === last);
    deck.position = 0;
  } else if (next >= 0) {
    deck.position = next;
  } else {
    return;
  }
  render(deck, direction);
  if (matchMedia("(pointer: coarse)").matches) navigator.vibrate?.(6);
}

function bindSwipe(deck: Deck): void {
  const card = deck.panel.querySelector<HTMLElement>("[data-prompt-card]");
  if (!card) return;
  let startX: number | undefined;
  let startY = 0;
  card.addEventListener("pointerdown", (event) => {
    startX = event.clientX;
    startY = event.clientY;
  });
  card.addEventListener("pointerup", (event) => {
    if (startX === undefined) return;
    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    startX = undefined;
    if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    step(deck, dx < 0 ? 1 : -1);
  });
  card.addEventListener("pointercancel", () => (startX = undefined));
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
}

async function save(form: HTMLFormElement): Promise<void> {
  const field = form.elements.namedItem("text") as HTMLTextAreaElement;
  const text = field.value.trim();
  if (!text || !current) return;
  const index = current.order[current.position]!;
  try {
    await saveNote({ text, at: Date.now(), promptId: `prompts.${current.name}.${index}` });
    field.value = "";
    form.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled = true;
    form.querySelector<HTMLElement>("[data-prompt-open]")?.removeAttribute("hidden");
    showToast(tt("prompts.saved"));
  } catch (error) {
    // The only expected failure: the logbook is locked with a passphrase.
    if (error instanceof LockedError) {
      showToast(ui("clock.locked"), { variant: "warning" });
      form.querySelector<HTMLElement>("[data-prompt-open]")?.removeAttribute("hidden");
    } else {
      throw error;
    }
  }
}

export function initPrompts(): void {
  if (initialised) return;
  const element = document.querySelector<HTMLElement>("[data-prompts]");
  if (!element) return;
  initialised = true;
  root = element;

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
    panel.querySelector("[data-prompt-next]")?.addEventListener("click", () => step(deck, 1));
    bindSwipe(deck);
    render(deck, 0);
  });

  initTabs(root, (name) => select(name));
  // The dose clock links here with the deck in the address: /tools/prompts#dayAfter.
  const wanted = location.hash.slice(1);
  const initial = decks.has(wanted) ? wanted : "dayAfter";
  root.querySelector<HTMLElement>(`[data-tab="${initial}"]`)?.click();
  select(initial);

  const form = root.querySelector<HTMLFormElement>("[data-prompt-note]");
  if (form) {
    form.hidden = false;
    const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]');
    form.addEventListener("input", () => {
      if (submit) submit.disabled = !(form.elements.namedItem("text") as HTMLTextAreaElement).value.trim();
    });
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      void save(form);
    });
  }
}
