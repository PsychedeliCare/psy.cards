/**
 * Calm companion: a breathing pacer, the 5-4-3-2-1 steps one at a time, and
 * when the logbook holds a running intake, the hour its effects usually ease.
 * No sound, no flashing; with reduced motion the pacer is a text countdown.
 */
import { isInMainEffects } from "../../lib/tools/dose-phase";
import { listIntakes, lockState, mayHaveRecords, onLogChange } from "../../lib/private-store";
import { clockTime, easesAt, h, initTabs, reducedMotion, substanceMap } from "./shared";

let initialised = false;
let root: HTMLElement;

const find = <T extends HTMLElement>(name: string) => root.querySelector<T>(`[data-calm-${name}]`);

/* ---------- Breathing pacer ---------- */

type Phase = "in" | "out";

let running = false;
let phase: Phase = "in";
let phaseEnds = 0;
let ticker: number | undefined;
let wakeLock: { release(): Promise<void> } | undefined;

async function keepAwake(on: boolean): Promise<void> {
  try {
    if (on) {
      const api = (navigator as Navigator & { wakeLock?: { request(type: "screen"): Promise<{ release(): Promise<void> }> } })
        .wakeLock;
      wakeLock = await api?.request("screen");
    } else {
      await wakeLock?.release();
      wakeLock = undefined;
    }
  } catch {
    wakeLock = undefined;
  }
  find("awake")?.toggleAttribute("hidden", !wakeLock);
}

function startPhase(next: Phase): void {
  const pacer = find("pacer");
  const orb = find("orb");
  const cue = find("cue");
  if (!pacer || !orb || !cue) return;
  phase = next;
  const seconds = Number(next === "in" ? pacer.dataset.inhale : pacer.dataset.exhale) || 4;
  phaseEnds = performance.now() + seconds * 1000;
  cue.textContent = (next === "in" ? cue.dataset.in : cue.dataset.out) ?? "";
  if (!reducedMotion()) {
    orb.style.transitionDuration = `${seconds}s`;
    orb.dataset.phase = next;
  }
  tick();
}

function tick(): void {
  if (!running) return;
  const left = phaseEnds - performance.now();
  if (left <= 0) {
    startPhase(phase === "in" ? "out" : "in");
    return;
  }
  const count = find("count");
  if (count) count.textContent = String(Math.ceil(left / 1000));
}

function setRunning(on: boolean): void {
  running = on;
  const toggle = find("toggle");
  const cue = find("cue");
  const orb = find("orb");
  const count = find("count");
  if (toggle) {
    toggle.textContent = (on ? toggle.dataset.stop : toggle.dataset.start) ?? "";
    toggle.setAttribute("aria-pressed", String(on));
  }
  window.clearInterval(ticker);
  void keepAwake(on);
  if (on) {
    startPhase("in");
    ticker = window.setInterval(tick, 200);
  } else {
    if (cue) cue.textContent = cue.dataset.idle ?? "";
    if (count) count.textContent = "";
    if (orb) {
      orb.style.transitionDuration = "0.6s";
      delete orb.dataset.phase;
    }
  }
}

/* ---------- 5-4-3-2-1 ---------- */

function initGrounding(): void {
  const list = find("ground-list");
  const next = find<HTMLButtonElement>("ground-next");
  const done = find("ground-done");
  if (!list || !next || !done) return;
  const steps = [...list.children] as HTMLElement[];
  let index = -1;
  const render = () => {
    steps.forEach((step, position) => {
      step.hidden = index >= 0 && position !== index;
      step.classList.toggle("is-current", position === index);
    });
    done.hidden = index < steps.length;
    if (index >= steps.length) steps.forEach((step) => (step.hidden = true));
    next.textContent =
      (index < 0 ? next.dataset.begin : index >= steps.length ? next.dataset.restart : next.dataset.next) ?? "";
  };
  next.hidden = false;
  next.addEventListener("click", () => {
    index = index >= steps.length ? 0 : index + 1;
    render();
  });
  render();
}

/* ---------- From the logbook ---------- */

async function renderEases(): Promise<void> {
  const section = find("eases");
  const list = find("eases-list");
  if (!section || !list) return;
  if (!mayHaveRecords() || (await lockState()) === "locked") {
    section.hidden = true;
    return;
  }
  const now = Date.now();
  const [intakes, substances] = await Promise.all([listIntakes(), substanceMap()]);
  const lines = intakes.flatMap((intake) => {
    const substance = substances.get(intake.substance);
    if (!substance?.timing || !isInMainEffects(intake.at, substance.timing, now)) return [];
    const eases = easesAt(intake.at, substance.timing);
    const template = (eases > now ? list.dataset.line : list.dataset.past) ?? "";
    return [
      h("li", {
        text: template
          .replace("{name}", substance.label)
          .replace("{taken}", clockTime(intake.at))
          .replace("{time}", clockTime(eases)),
      }),
    ];
  });
  section.hidden = lines.length === 0;
  list.replaceChildren(...lines);
}

export function initCalm(): void {
  if (initialised) return;
  const element = document.querySelector<HTMLElement>("[data-calm]");
  if (!element) return;
  initialised = true;
  root = element;
  initTabs(root);
  initGrounding();
  find("toggle")?.addEventListener("click", () => setRunning(!running));
  document.addEventListener("visibilitychange", () => {
    // The browser drops the wake lock when the page is hidden.
    if (document.visibilityState === "visible" && running) void keepAwake(true);
  });
  void renderEases();
  onLogChange(() => void renderEases());
  window.setInterval(() => void renderEases(), 60_000);
}
