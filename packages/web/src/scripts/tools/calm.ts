/**
 * Calm companion: a breathing pacer, the 5-4-3-2-1 steps one at a time, and
 * when the logbook holds a running intake, the hour its effects usually ease.
 * No sound, no flashing; with reduced motion the pacer is a text countdown.
 */
import { isInMainEffects } from "../../lib/tools/dose-phase";
import { listIntakes, lockState, mayHaveRecords, onLogChange } from "../../lib/private-store";
import { clockTime, easesAt, h, initTabs, reducedMotion, substanceMap } from "./shared";

const ARC_CIRCUMFERENCE = 2 * Math.PI * 47;

const mounted = new WeakMap<HTMLElement, () => void>();
let root: HTMLElement;

const find = <T extends HTMLElement>(name: string) => root.querySelector<T>(`[data-calm-${name}]`);

/* ---------- Breathing pacer ---------- */

type Phase = "in" | "out";
type Sentinel = { release(): Promise<void>; addEventListener?(type: string, fn: () => void): void };

let running = false;
let phase: Phase = "in";
let phaseStart = 0;
let phaseEnds = 0;
let phaseDurationMs = 4000;
let cycles = 0;
let frame: number | undefined;
let ticker: number | undefined;
let easesTimer: number | undefined;
let easesGeneration = 0;
let wakeLock: Sentinel | undefined;
let requestingWake = false;

async function keepAwake(on: boolean): Promise<void> {
  try {
    if (on) {
      if (wakeLock || requestingWake) return;
      const api = (navigator as Navigator & { wakeLock?: { request(type: "screen"): Promise<Sentinel> } }).wakeLock;
      if (!api) return;
      requestingWake = true;
      const sentinel = await api.request("screen");
      requestingWake = false;
      if (!running) {
        await sentinel.release().catch(() => undefined);
        return;
      }
      wakeLock = sentinel;
      sentinel.addEventListener?.("release", () => {
        if (wakeLock === sentinel) {
          wakeLock = undefined;
          find("awake")?.setAttribute("hidden", "");
        }
      });
    } else {
      const current = wakeLock;
      wakeLock = undefined;
      await current?.release();
    }
  } catch {
    requestingWake = false;
    wakeLock = undefined;
  }
  find("awake")?.toggleAttribute("hidden", !wakeLock);
}

function setArc(fraction: number): void {
  const arc = root.querySelector<SVGCircleElement>("[data-calm-arc]");
  if (!arc) return;
  const clamped = Math.min(1, Math.max(0, fraction));
  arc.style.strokeDasharray = ARC_CIRCUMFERENCE.toFixed(2);
  arc.style.strokeDashoffset = (ARC_CIRCUMFERENCE * (1 - clamped)).toFixed(2);
}

function updateCycles(): void {
  const el = find("cycles");
  if (!el) return;
  el.hidden = !running || cycles === 0;
  if (cycles > 0) el.textContent = (el.dataset.template ?? "{count}").replace("{count}", String(cycles));
}

function startPhase(next: Phase, from = performance.now()): void {
  const pacer = find("pacer");
  const orb = find("orb");
  const cue = find("cue");
  if (!pacer || !orb || !cue) return;
  if (next === "in" && phase === "out" && phaseStart > 0) {
    cycles += 1;
    updateCycles();
  }
  phase = next;
  const seconds = Number(next === "in" ? pacer.dataset.inhale : pacer.dataset.exhale) || 4;
  phaseDurationMs = seconds * 1000;
  phaseStart = from;
  phaseEnds = from + phaseDurationMs;
  cue.textContent = (next === "in" ? cue.dataset.in : cue.dataset.out) ?? "";
  pacer.dataset.phase = next;
  if (!reducedMotion()) {
    orb.style.transitionDuration = `${seconds}s`;
    orb.dataset.phase = next;
  }
}

function tick(): void {
  if (!running) return;
  const now = performance.now();
  let left = phaseEnds - now;
  if (left <= 0) {
    // If tab was backgrounded, jump cleanly without fast-forwarding missed cycles.
    if (-left > phaseDurationMs) startPhase(phase === "in" ? "out" : "in", now);
    else startPhase(phase === "in" ? "out" : "in", phaseEnds);
    left = phaseEnds - now;
  }
  const progress = Math.min(1, Math.max(0, (now - phaseStart) / phaseDurationMs));
  setArc(phase === "in" ? progress : 1 - progress);
  const count = find("count");
  const text = String(Math.max(1, Math.ceil(left / 1000)));
  if (count && count.textContent !== text) count.textContent = text;
  if (!reducedMotion()) {
    frame = requestAnimationFrame(tick);
  }
}

function setRunning(on: boolean): void {
  running = on;
  const pacer = find("pacer");
  const toggle = find("toggle");
  const cue = find("cue");
  const orb = find("orb");
  const count = find("count");
  if (toggle) {
    toggle.textContent = (on ? toggle.dataset.stop : toggle.dataset.start) ?? "";
    toggle.setAttribute("aria-pressed", String(on));
  }
  if (frame) {
    cancelAnimationFrame(frame);
    frame = undefined;
  }
  window.clearInterval(ticker);
  void keepAwake(on);
  if (on) {
    cycles = 0;
    phase = "in";
    phaseStart = 0;
    updateCycles();
    startPhase("in");
    if (reducedMotion()) {
      tick();
      ticker = window.setInterval(tick, 250);
    } else {
      frame = requestAnimationFrame(tick);
    }
  } else {
    if (pacer) delete pacer.dataset.phase;
    if (cue) cue.textContent = cue.dataset.idle ?? "";
    if (count) count.textContent = "";
    setArc(0);
    updateCycles();
    if (orb) {
      orb.style.transitionDuration = "0.6s";
      delete orb.dataset.phase;
    }
  }
}

/* ---------- 5-4-3-2-1 ---------- */

function initGrounding(): void {
  const list = find("ground-list");
  const stage = find("ground-stage");
  const stepLabel = find("ground-step");
  const prev = find<HTMLButtonElement>("ground-prev");
  const next = find<HTMLButtonElement>("ground-next");
  const done = find("ground-done");
  const live = find("ground-live");
  if (!list || !next || !done) return;
  const steps = [...list.children] as HTMLElement[];
  let index = -1;
  const render = (announce = false) => {
    const active = index >= 0 && index < steps.length;
    stage?.classList.toggle("is-active", index >= 0);
    steps.forEach((step, position) => {
      step.hidden = index >= 0 && position !== index;
      step.classList.toggle("is-current", position === index);
    });
    done.hidden = index < steps.length;
    if (index >= steps.length) steps.forEach((step) => (step.hidden = true));
    if (stepLabel) {
      stepLabel.hidden = !active;
      stepLabel.textContent = active ? `${index + 1} / ${steps.length}` : "";
    }
    if (prev) prev.hidden = index <= 0;
    next.textContent =
      (index < 0 ? next.dataset.begin : index >= steps.length ? next.dataset.restart : next.dataset.next) ?? "";
    if (announce && live) {
      live.textContent = active ? (steps[index]?.textContent ?? "") : index >= steps.length ? (done.textContent ?? "") : "";
    }
  };
  next.hidden = false;
  next.addEventListener("click", () => {
    index = index >= steps.length ? 0 : index + 1;
    render(true);
  });
  prev?.addEventListener("click", () => {
    if (index > 0) {
      index -= 1;
      render(true);
    }
  });
  render(false);
}

/* ---------- From the logbook ---------- */

async function renderEases(): Promise<void> {
  const gen = ++easesGeneration;
  const section = find("eases");
  const list = find("eases-list");
  if (!section || !list) return;
  if (!mayHaveRecords() || (await lockState()) === "locked") {
    if (gen !== easesGeneration) return;
    section.hidden = true;
    return;
  }
  const now = Date.now();
  const [intakes, substances] = await Promise.all([listIntakes(), substanceMap()]);
  if (gen !== easesGeneration) return;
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

function scheduleEases(): void {
  window.clearInterval(easesTimer);
  if (document.visibilityState === "visible" && mayHaveRecords()) {
    easesTimer = window.setInterval(() => void renderEases(), 60_000);
  }
}

export function initCalm(container: ParentNode = document): () => void {
  const element = container.querySelector<HTMLElement>("[data-calm]");
  if (!element) return () => {};
  const existing = mounted.get(element);
  if (existing) return existing;

  const ac = new AbortController();
  const { signal } = ac;
  root = element;
  setArc(0);
  initTabs(root, (tab, isInitial) => {
    if (!isInitial && tab !== "self" && running) setRunning(false);
  }, signal);
  const selectTab = (name: string) => {
    const tabsEl = root as HTMLElement & { api?: { select?: (v: string) => boolean } };
    if (tabsEl.api?.select) tabsEl.api.select(name);
    else root.querySelector<HTMLElement>(`[data-tab="${name}"]`)?.click();
  };
  const hashTab = location.hash.slice(1);
  if (hashTab === "sitter" || hashTab === "self") selectTab(hashTab);
  window.addEventListener("hashchange", () => {
    const nextTab = location.hash.slice(1);
    if (nextTab === "sitter" || nextTab === "self") selectTab(nextTab);
  }, { signal });
  initGrounding();
  find("toggle")?.addEventListener("click", () => setRunning(!running), { signal });
  document.addEventListener("visibilitychange", () => {
    scheduleEases();
    if (document.visibilityState === "visible") {
      if (running) void keepAwake(true);
      void renderEases();
    }
  }, { signal });
  void renderEases();
  scheduleEases();
  const stopLog = onLogChange(() => {
    scheduleEases();
    void renderEases();
  });

  const cleanup = () => {
    ac.abort();
    stopLog?.();
    if (running) setRunning(false);
    window.clearInterval(easesTimer);
    window.clearInterval(ticker);
    if (frame) cancelAnimationFrame(frame);
    void keepAwake(false);
    mounted.delete(element);
  };
  mounted.set(element, cleanup);
  return cleanup;
}
