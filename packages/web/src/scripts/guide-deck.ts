/**
 * Drives a guide presentation (views/ChemsexGuidePage.astro).
 *
 * Wide screens: one slide at a time on a fixed stage, moved with keys, wheel,
 * swipes, the progress bar or the overview. Small screens: the slides stack
 * and come alive as they scroll into view. The open slide is the URL's
 * `#fragment`, so a reload, a shared link or a language change keeps it.
 */
import { closeComboModal } from "./combo-modal";

const STAGE_QUERY = "(min-width: 900px) and (min-height: 480px)";
const WHEEL_PAUSE_MS = 750;
const SWIPE_PX = 60;

const isCardOpen = () => document.querySelector('[data-modal-root][data-open="true"]') !== null;

export function initGuideDeck(): void {
  const deck = document.querySelector<HTMLElement>("[data-guide-deck]");
  if (!deck) return;
  const root = document.documentElement;
  const slides = Array.from(deck.querySelectorAll<HTMLElement>("[data-guide-slide]"));
  const ids = slides.map((slide) => slide.dataset.guideSlide!);
  const progress = Array.from(document.querySelectorAll<HTMLAnchorElement>(".gd-progress a"));
  const overview = document.querySelector<HTMLDialogElement>("[data-guide-dialog]");
  const status = document.querySelector<HTMLElement>("[data-guide-status]");
  const count = document.querySelector<HTMLElement>("[data-guide-count]");
  const hint = document.querySelector<HTMLElement>("[data-guide-hint]");
  const languages = document.querySelectorAll<HTMLAnchorElement>("[data-guide-lang]");
  const stageQuery = window.matchMedia(STAGE_QUERY);
  let current = -1;
  let staged = false;
  let leavingCard = false;

  const indexFromHash = () => ids.indexOf(decodeURIComponent(window.location.hash.slice(1)).replace(/^slide-/, ""));

  function show(index: number, announce = true): void {
    const next = Math.max(0, Math.min(slides.length - 1, index));
    if (next === current) return;
    current = next;
    const slide = slides[next]!;
    const hash = next === 0 ? "" : `#${ids[next]}`;

    if (staged) {
      slides.forEach((element, i) => {
        element.dataset.position = i < next ? "before" : i > next ? "after" : "active";
        element.classList.toggle("is-active", i === next);
        element.inert = i !== next;
      });
    }
    progress.forEach((link, i) => {
      link.toggleAttribute("data-done", i <= next);
      if (i === next) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    });
    overview?.querySelectorAll("[data-guide-goto]").forEach((link, i) => link.toggleAttribute("data-current", i === next));
    root.style.setProperty("--gd-hue", `var(--gd-${slide.dataset.hue})`);
    if (count) count.textContent = String(next + 1);
    languages.forEach((link) => (link.hash = hash));
    document.querySelectorAll<HTMLButtonElement>("[data-guide-prev]").forEach((button) => (button.disabled = next === 0));
    document.querySelectorAll<HTMLButtonElement>(".gd-bar [data-guide-next]").forEach((button) => (button.disabled = next === slides.length - 1));
    // While a card is open, the address bar belongs to the card.
    if ((leavingCard || !isCardOpen()) && window.location.hash !== hash) {
      history.replaceState(history.state, "", window.location.pathname + window.location.search + hash);
    }
    if (announce && staged && status) {
      const title = slide.querySelector("h1, h2")?.textContent?.trim() ?? "";
      status.textContent = `${(deck!.dataset.slideLabel ?? "{n}/{total}").replace("{n}", String(next + 1)).replace("{total}", String(slides.length))}: ${title}`;
    }
  }

  function go(index: number): void {
    if (hint) hint.hidden = true;
    const next = Math.max(0, Math.min(slides.length - 1, index));
    if (staged) show(next);
    else slides[next]!.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  }

  /* ---------- Stage or column ---------- */

  const revealer = new IntersectionObserver(
    (entries) => {
      if (staged) return;
      for (const entry of entries) if (entry.isIntersecting) entry.target.classList.add("is-active");
    },
    { rootMargin: "0px 0px -18% 0px" }
  );
  const tracker = new IntersectionObserver(
    (entries) => {
      if (staged || isCardOpen()) return;
      for (const entry of entries) if (entry.isIntersecting) show(slides.indexOf(entry.target as HTMLElement), false);
    },
    { rootMargin: "-45% 0px -54% 0px" }
  );
  for (const slide of slides) {
    revealer.observe(slide);
    tracker.observe(slide);
  }

  function applyMode(): void {
    staged = stageQuery.matches;
    root.classList.toggle("gd-stage", staged);
    const index = current < 0 ? Math.max(0, indexFromHash()) : current;
    current = -1;
    if (staged) {
      show(index, false);
    } else {
      for (const slide of slides) {
        slide.inert = false;
        // On load, the cover may already be coming alive (inline script).
        if (root.classList.contains("gd-ready")) slide.classList.remove("is-active");
        delete slide.dataset.position;
        revealer.unobserve(slide);
        revealer.observe(slide);
      }
      show(index, false);
      if (index > 0) requestAnimationFrame(() => slides[index]!.scrollIntoView({ block: "start" }));
    }
  }
  applyMode();
  stageQuery.addEventListener("change", applyMode);
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add("gd-ready")));

  if (staged && current === 0 && hint && !isCardOpen()) {
    window.setTimeout(() => { if (current === 0) hint.hidden = false; }, 2600);
    window.setTimeout(() => (hint.hidden = true), 11000);
  }

  window.addEventListener("hashchange", () => {
    const index = indexFromHash();
    if (index >= 0 && index !== current) go(index);
  });

  /* ---------- Clicks ---------- */

  document.addEventListener("click", async (event) => {
    const target = event.target as Element | null;
    if (!target || event.metaKey || event.ctrlKey || event.shiftKey) return;
    const link = target.closest<HTMLAnchorElement>("[data-guide-goto]");
    if (link) {
      event.preventDefault();
      overview?.close();
      if (isCardOpen()) {
        await closeComboModal();
        leavingCard = true; // It still plays its closing animation.
      }
      go(ids.indexOf(link.dataset.guideGoto!));
      leavingCard = false;
      return;
    }
    if (target.closest("[data-guide-next]")) go(current + 1);
    else if (target.closest("[data-guide-prev]")) go(current - 1);
    else if (target.closest("[data-guide-overview]")) overview?.showModal();
    else if (target.closest("[data-guide-dialog-close]") || target === overview) overview?.close();
    else if (target.closest("[data-guide-fullscreen]")) toggleFullscreen();
  });

  function toggleFullscreen(): void {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void root.requestFullscreen?.().catch(() => {});
  }
  if (!document.fullscreenEnabled) document.querySelector("[data-guide-fullscreen]")?.remove();

  /* ---------- Keys, wheel, swipes ---------- */

  document.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || isCardOpen() || overview?.open) return;
    const target = event.target as HTMLElement;
    if (target.matches("input, textarea, select")) return;
    if (event.key.toLowerCase() === "o") { event.preventDefault(); overview?.showModal(); return; }
    if (!staged) return;
    if (event.key.toLowerCase() === "f") { event.preventDefault(); toggleFullscreen(); return; }
    // Space activates the focused control instead of turning the page.
    if (event.key === " " && target.closest("a, button")) return;
    const step: Record<string, number> = {
      ArrowRight: current + 1, ArrowDown: current + 1, PageDown: current + 1, " ": event.shiftKey ? current - 1 : current + 1,
      ArrowLeft: current - 1, ArrowUp: current - 1, PageUp: current - 1, Home: 0, End: slides.length - 1,
    };
    const index = step[event.key];
    if (index === undefined) return;
    event.preventDefault();
    go(index);
  });

  let wheelReady = 0;
  deck.addEventListener("wheel", (event) => {
    if (!staged || event.ctrlKey) return;
    event.preventDefault();
    const delta = Math.abs(event.deltaY) > Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
    if (Math.abs(delta) < 12 || event.timeStamp < wheelReady) return;
    wheelReady = event.timeStamp + WHEEL_PAUSE_MS;
    go(current + Math.sign(delta));
  }, { passive: false });

  let touch: { x: number; y: number } | null = null;
  deck.addEventListener("touchstart", (event) => {
    const point = event.touches[0];
    touch = event.touches.length === 1 && point ? { x: point.clientX, y: point.clientY } : null;
  }, { passive: true });
  deck.addEventListener("touchend", (event) => {
    const point = event.changedTouches[0];
    if (!staged || !touch || !point) return;
    const dx = point.clientX - touch.x;
    if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(point.clientY - touch.y) * 1.5) go(current - Math.sign(dx));
    touch = null;
  }, { passive: true });

  /* ---------- Interactive slides ---------- */

  const press = (buttons: NodeListOf<HTMLButtonElement>, active: HTMLButtonElement) =>
    buttons.forEach((button) => button.setAttribute("aria-pressed", String(button === active)));

  const survey = deck.querySelector<HTMLElement>("[data-guide-survey]");
  const sorters = survey?.querySelectorAll<HTMLButtonElement>("[data-sort]");
  sorters?.forEach((button) => button.addEventListener("click", () => {
    press(sorters, button);
    const list = survey!.querySelector("ol")!;
    const rows = Array.from(list.children) as HTMLElement[];
    const key = button.dataset.sort as "row" | "intimacy" | "desire";
    rows.forEach((row) => row.style.setProperty("--row", row.dataset[key]!));
    // Reading order follows once the rows have moved.
    window.setTimeout(() => list.append(...rows.sort((a, b) => Number(a.dataset[key]) - Number(b.dataset[key]))), 700);
  }));

  const hop = deck.querySelector<HTMLElement>("[data-guide-hop]");
  const hoppers = hop?.querySelectorAll<HTMLButtonElement>("[data-hop]");
  hoppers?.forEach((button) => button.addEventListener("click", () => {
    press(hoppers, button);
    hop!.dataset.active = button.dataset.hop!;
  }));
}
