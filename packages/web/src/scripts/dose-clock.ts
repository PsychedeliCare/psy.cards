/**
 * Dose clock: a small pill, on every page, for intakes logged in the logbook
 * that are still active. It shows the time since intake and the phase, both
 * read off the card's own timing (lib/tools/dose-phase.ts); it never gives a
 * redose time or any number the card doesn't.
 *
 * Nothing shows without a logbook, and nothing shows while it is locked.
 */
import { getPageI18n } from "../i18n/client";
import { isActive, isInMainEffects, progress, type ClockPhase } from "../lib/tools/dose-phase";
import type { Intake } from "../lib/tools/log-model";
import { listIntakes, lockState, mayHaveRecords, onLogChange } from "../lib/private-store";
import type { ToolSubstance } from "../data/tools-data";
import { clockTime, easesAt, h, localeHref, phaseLabel, phaseOf, reducedMotion, spanText, substanceMap, ui } from "./tools/shared";

const TICK_MS = 30_000;
const WATER_KEY = "psy.cards:water";
const PROMPT_KEY = "psy.cards:prompted";
const MAX_PROMPTED = 20;
const HOUR = 3_600_000;
/** The day after: once the effects are over, for two days. */
const PROMPT_FROM_H = 12;
const PROMPT_UNTIL_H = 60;
const PROMPT_GROUPS = new Set(["psychedelic", "empathogen", "dissociative"]);

type Active = { intake: Intake; substance?: ToolSubstance; phase?: ClockPhase };

let initialised = false;
let root: HTMLElement | null = null;
let timer: number | undefined;
let updateGeneration = 0;

function stored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function store(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Blocked storage: the nudge may show again, which is harmless.
  }
}

function promptedIds(): Set<string> {
  const raw = stored(PROMPT_KEY);
  if (!raw) return new Set();
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return new Set(parsed.filter((item): item is string => typeof item === "string"));
  } catch {
    return new Set([raw]);
  }
  return new Set();
}

function markPrompted(id: string): void {
  const ids = [...promptedIds()].filter((item) => item !== id);
  ids.push(id);
  store(PROMPT_KEY, JSON.stringify(ids.slice(-MAX_PROMPTED)));
}

function displayLabel(key: string, substances: Map<string, ToolSubstance>): string {
  return (
    substances.get(key)?.label ??
    getPageI18n()?.columns?.find((column) => column.key === key)?.label ??
    key
  );
}

function link(href: string, label: string, className = "dc-link"): HTMLAnchorElement {
  return h("a", { class: className, href, text: label });
}

function row(active: Active, substances: Map<string, ToolSubstance>, now: number): HTMLElement {
  const { intake, substance, phase } = active;
  const timing = substance?.timing;
  const name = displayLabel(intake.substance, substances);
  const item = h("li", { class: `dc-item ${substance ? `group-${substance.group}` : ""}` });
  item.append(
    h(
      "div",
      { class: "dc-item__head" },
      h("strong", { text: name }),
      phase ? h("span", { class: `dc-phase is-${phase}`, text: phaseLabel(phase) }) : null,
    ),
    h("p", {
      class: "dc-item__meta",
      text: `${spanText(intake.at, now)} · ${ui("clock.takenAt", { time: clockTime(intake.at) })}`,
    }),
  );
  if (timing) {
    const bar = h("div", { class: "dc-bar", role: "presentation" }, h("span"));
    bar.style.setProperty("--p", String(progress(intake.at, timing, now)));
    bar.style.setProperty("--onset", String(Math.min(1, timing.onset / timing.endMax)));
    bar.style.setProperty("--peak", String(Math.min(1, timing.peakEnd / timing.endMax)));
    item.append(bar);
    item.append(
      h("p", {
        class: "dc-item__note",
        text: isInMainEffects(intake.at, timing, now)
          ? easesAt(intake.at, timing) > now
            ? ui("clock.eases", { time: clockTime(easesAt(intake.at, timing)) })
            : ui("clock.eased")
          : ui("clock.eased"),
      }),
    );
  } else {
    item.append(h("p", { class: "dc-item__note", text: ui("clock.noTiming") }));
  }
  if (substance) item.append(link(localeHref(`/${substance.slug}`), ui("clock.card")));
  return item;
}

function syncRootVisibility(): void {
  if (!root) return;
  const pill = root.querySelector<HTMLButtonElement>("[data-dose-clock-pill]");
  const nudgeSlot = root.querySelector<HTMLElement>("[data-dose-clock-nudges]");
  if (!pill || !nudgeSlot) return;
  root.hidden = pill.hidden && nudgeSlot.childElementCount === 0;
}

function nudge(text: string, action: HTMLElement | null, onDismiss: () => void): HTMLElement {
  const dismiss = h("button", { type: "button", class: "dc-nudge__close", "aria-label": ui("clock.dismiss"), text: "×" });
  const box = h("div", { class: "dc-nudge", role: "status" }, h("span", { text }), action, dismiss);
  dismiss.addEventListener("click", () => {
    onDismiss();
    const finish = () => {
      box.remove();
      syncRootVisibility();
    };
    if (reducedMotion()) {
      finish();
      return;
    }
    const anim = box.animate(
      [
        { opacity: 1, transform: "translateY(0)" },
        { opacity: 0, transform: "translateY(6px)" },
      ],
      { duration: 140, easing: "ease-out" },
    );
    anim.finished.then(finish, finish);
  });
  return box;
}

function waterNudge(active: Active[], now: number): HTMLElement | null {
  const hour = new Date(now).getHours();
  if (hour < 1 || hour >= 6) return null;
  if (!active.some(({ intake, substance }) => isInMainEffects(intake.at, substance?.timing, now))) return null;
  const night = new Date(now).toDateString();
  if (stored(WATER_KEY) === night) return null;
  return nudge(ui("clock.water"), null, () => store(WATER_KEY, night));
}

function promptNudge(
  intakes: Intake[],
  active: Active[],
  substances: Map<string, ToolSubstance>,
  now: number,
): HTMLElement | null {
  if (active.length > 0) return null;
  const seen = promptedIds();
  const candidate = intakes.find((intake) => {
    if (seen.has(intake.id)) return false;
    const substance = substances.get(intake.substance);
    const hours = (now - intake.at) / HOUR;
    return (
      substance !== undefined &&
      PROMPT_GROUPS.has(substance.group) &&
      hours >= Math.max(PROMPT_FROM_H, substance.timing?.endMax ?? 0) &&
      hours <= PROMPT_UNTIL_H
    );
  });
  if (!candidate) return null;
  if (location.pathname.includes("/tools/prompts")) return null;
  const name = displayLabel(candidate.substance, substances);
  const open = link(`${localeHref("/tools/prompts")}#dayAfter`, ui("clock.promptOpen"), "dc-nudge__action");
  open.addEventListener("click", () => markPrompted(candidate.id));
  return nudge(ui("clock.prompt", { name }), open, () => markPrompted(candidate.id));
}

function render(
  active: Active[],
  substances: Map<string, ToolSubstance>,
  nudges: HTMLElement[],
  now: number,
  clearNudges = false,
): void {
  if (!root) return;
  const pill = root.querySelector<HTMLButtonElement>("[data-dose-clock-pill]");
  const list = root.querySelector<HTMLElement>("[data-dose-clock-list]");
  const summary = root.querySelector<HTMLElement>("[data-dose-clock-summary]");
  const nudgeSlot = root.querySelector<HTMLElement>("[data-dose-clock-nudges]");
  const popover = root.querySelector<HTMLElement & { open?: boolean }>("[data-dose-clock-popover]");
  if (!pill || !list || !summary || !nudgeSlot) return;

  if (clearNudges) {
    nudgeSlot.replaceChildren();
  } else if (nudgeSlot.childElementCount === 0) {
    // A nudge the visitor is reading stays; new ones only fill an empty slot.
    nudgeSlot.replaceChildren(...nudges);
  }

  const first = active[0];
  pill.hidden = !first;
  syncRootVisibility();
  document.documentElement.toggleAttribute("data-dose-clock", Boolean(first));
  if (!first) {
    if (popover?.open) popover.open = false;
    return;
  }

  const name = displayLabel(first.intake.substance, substances);
  pill.className = `dc-pill ${first.substance ? `group-${first.substance.group}` : ""} ${first.phase ? `is-${first.phase}` : ""}`;
  pill.style.setProperty("--p", String(first.substance?.timing ? progress(first.intake.at, first.substance.timing, now) : 0));
  summary.replaceChildren(
    ...[
      h("strong", { text: name }),
      h("span", { text: spanText(first.intake.at, now) }),
      first.phase ? h("span", { class: "dc-pill__phase", text: phaseLabel(first.phase) }) : null,
      active.length > 1 ? h("span", { class: "dc-pill__more", text: ui("clock.more", { count: active.length - 1 }) }) : null,
    ].filter((node): node is HTMLElement => node !== null),
  );
  // Avoid dropping keyboard focus if the user is navigating links inside the panel.
  const focusedInside = Boolean(document.activeElement && list.contains(document.activeElement));
  if (!focusedInside) {
    list.replaceChildren(...active.map((entry) => row(entry, substances, now)));
  }
}

async function update(): Promise<void> {
  if (!root) return;
  const gen = ++updateGeneration;
  if (!mayHaveRecords() || (await lockState()) === "locked") {
    if (gen !== updateGeneration) return;
    render([], new Map(), [], Date.now(), true);
    return;
  }
  const intakes = await listIntakes();
  if (gen !== updateGeneration) return;
  const now = Date.now();
  const recent = intakes.filter((intake) => now - intake.at < 72 * HOUR && intake.at <= now);
  if (recent.length === 0) {
    render([], new Map(), [], now, true);
    return;
  }
  const substances = await substanceMap();
  if (gen !== updateGeneration) return;
  const active: Active[] = recent
    .filter((intake) => isActive(intake.at, substances.get(intake.substance)?.timing, now))
    .map((intake) => {
      const substance = substances.get(intake.substance);
      return { intake, substance, phase: phaseOf(intake.at, substance?.timing, now) };
    });
  const nudges = [waterNudge(active, now), promptNudge(recent, active, substances, now)].filter(
    (node): node is HTMLElement => node !== null,
  );
  render(active, substances, nudges.slice(0, 1), now);
}

function schedule(): void {
  window.clearInterval(timer);
  if (document.visibilityState === "visible" && mayHaveRecords()) {
    timer = window.setInterval(() => void update(), TICK_MS);
  }
}

export function initDoseClock(): void {
  if (initialised) return;
  initialised = true;
  root = document.querySelector<HTMLElement>("[data-dose-clock]");
  if (!root) return;
  onLogChange(() => {
    schedule();
    void update();
  });
  document.addEventListener("visibilitychange", () => {
    schedule();
    if (document.visibilityState === "visible") void update();
  });
  schedule();
  void update();
}
