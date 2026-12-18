/**
 * Puts the expanded "Effects over time" on the clock: daylight behind the
 * curve, time marks under it and clock times for each phase, all following the
 * time of intake.
 *
 * Daylight comes from the city the device's time zone is named after, so it
 * needs no location permission. The time of intake is kept in memory only,
 * unless the visitor logs it: then it is in their logbook (in this browser),
 * and the timeline starts from it the next time it opens.
 */
import { clockTicks, skyGradient, sunEvents, type SunAltitude } from "../lib/daylight";
import { getTimezoneLocation } from "../lib/timezone-location";
import { listIntakes, mayHaveRecords, onLogChange } from "../lib/private-store";
import type { Intake } from "../lib/tools/log-model";
import { logIntakeChecked } from "./intake-guard";

const CARD = "[data-timeline]";
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const HALF_DAY_MINUTES = 720;

/** Minutes between now and intake, by substance; unset means "now". */
const intakes = new Map<string, number>();
/** The logbook entry behind the time shown, by substance. */
const logged = new Map<string, { at: number; intake: Intake }>();
/** A time changed this soon after logging is a correction, not a second intake. */
const CORRECTION_MS = 12 * 60 * 60_000;
let initialised = false;
let altitudePromise: Promise<SunAltitude> | undefined;

const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

function loadAltitude(): Promise<SunAltitude> {
  altitudePromise ??= Promise.all([import("suncalc"), getTimezoneLocation(timeZone())])
    .then(([module, { latitude, longitude }]): SunAltitude => {
      const { getPosition } = module.default;
      return (time) => (getPosition(new Date(time), latitude, longitude).altitude * 180) / Math.PI;
    })
    .catch((error) => {
      altitudePromise = undefined;
      throw error;
    });
  return altitudePromise;
}

/** The visitor's own regional format when it matches the page's language. */
function clockLocale(card: HTMLElement): string {
  const page = card.dataset.locale ?? "en";
  return navigator.languages.find((language) => language.split("-")[0] === page) ?? (page === "en" ? "en-GB" : page);
}

const query = <T extends HTMLElement>(card: HTMLElement, name: string) => card.querySelector<T>(`[data-timeline-${name}]`);
const pad = (value: number) => String(value).padStart(2, "0");
const dayKey = (time: number) => new Date(time).toDateString();

function intakeTime(card: HTMLElement): number {
  const taken = intakes.get(card.dataset.timeline ?? "") ?? Date.now();
  return Math.floor(taken / MINUTE) * MINUTE;
}

function relativeText(minutes: number, locale: string): string {
  const format = new Intl.RelativeTimeFormat(locale, { numeric: "always", style: "short" });
  const size = Math.abs(minutes);
  return size < 60 ? format.format(minutes, "minute") : format.format(Math.round((minutes / 60) * 2) / 2, "hour");
}

function renderClock(card: HTMLElement, start: number): void {
  const locale = clockLocale(card);
  const clock = new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" });
  const weekday = new Intl.DateTimeFormat(locale, { weekday: "short" });
  // Name the day as soon as it isn't the day of intake.
  const at = (hours: number, previous = start) => {
    const time = start + hours * HOUR;
    const text = clock.format(time);
    return dayKey(time) === dayKey(previous) ? text : `${weekday.format(time)} ${text}`;
  };
  card.querySelectorAll<HTMLElement>("[data-timeline-clock]").forEach((element) => {
    const from = Number(element.dataset.from);
    const to = Number(element.dataset.to);
    const fromText = at(from);
    const toText = at(to, element.dataset.timelineClock!.includes("{from}") ? start + from * HOUR : start);
    element.textContent =
      fromText === toText
        ? element.dataset.timelineClock!.replace("{from}–{to}", toText).replace("{to}", toText)
        : element.dataset.timelineClock!.replace("{from}", fromText).replace("{to}", toText);
  });

  const axis = query(card, "axis");
  if (!axis) return;
  const end = start + Number(card.dataset.span) * HOUR;
  const room = Math.max(3, Math.floor(axis.clientWidth / (parseFloat(getComputedStyle(axis).fontSize) * 5)));
  const offset = -new Date(start).getTimezoneOffset() * MINUTE;
  axis.replaceChildren(
    ...clockTicks(start, end, offset, Math.min(room, 12)).map((rawTime) => {
      // Re-align across a DST transition so ticks stay on local wall-clock hours.
      const shift = (new Date(start).getTimezoneOffset() - new Date(rawTime).getTimezoneOffset()) * MINUTE;
      const time = rawTime - shift;
      const tick = document.createElement("span");
      tick.style.setProperty("--x", `${((time - start) / (end - start)) * 100}%`);
      const midnight = new Date(time).getHours() === 0 && new Date(time).getMinutes() === 0;
      tick.textContent = midnight ? weekday.format(time) : clock.format(time);
      tick.toggleAttribute("data-midnight", midnight);
      return tick;
    }),
  );
  // A label cut off at either end could be misread as another time.
  const ticks = [...axis.children] as HTMLElement[];
  const cutOff = ticks.filter(({ offsetLeft, offsetWidth }) => {
    const half = offsetWidth / 2;
    return offsetLeft < half || offsetLeft + half > axis.clientWidth;
  });
  cutOff.forEach((tick) => tick.remove());
}

function renderSky(card: HTMLElement, start: number, altitude: SunAltitude): void {
  const end = start + Number(card.dataset.span) * HOUR;
  const sky = query(card, "sky");
  if (sky) sky.style.background = skyGradient(start, end, altitude);

  const clock = new Intl.DateTimeFormat(clockLocale(card), { hour: "numeric", minute: "2-digit" });
  query(card, "sun")?.replaceChildren(
    ...sunEvents(start, end, altitude).flatMap(({ type, time }) => {
      const template = card.querySelector<HTMLTemplateElement>(`[data-timeline-${type}]`);
      const mark = template?.content.firstElementChild?.cloneNode(true);
      if (!(mark instanceof HTMLElement)) return [];
      const share = (time - start) / (end - start);
      mark.style.setProperty("--x", `${share * 100}%`);
      // Keeps the time inside the chart near its edges.
      mark.style.setProperty("--shift", `${-share * 100}%`);
      mark.querySelector("time")!.textContent = clock.format(time);
      return [mark];
    }),
  );
}

function renderNow(card: HTMLElement, start: number): void {
  const marker = query(card, "now");
  if (!marker) return;
  const share = (Date.now() - start) / (Number(card.dataset.span) * HOUR);
  // Right at the start it would only repeat "taken now".
  marker.hidden = share < 0.03 || share > 1;
  marker.style.setProperty("--x", `${share * 100}%`);
  marker.style.setProperty("--shift", `${-share * 100}%`);
}

function render(card: HTMLElement): void {
  const start = intakeTime(card);
  const minutes = Math.round((start - Math.floor(Date.now() / MINUTE) * MINUTE) / MINUTE);
  const date = new Date(start);

  query(card, "controls")?.removeAttribute("hidden");
  const time = query<HTMLInputElement>(card, "time");
  const value = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  if (time && document.activeElement !== time && time.value !== value) time.value = value;
  const shift = query<HTMLInputElement>(card, "shift");
  const relative = minutes === 0 ? (card.dataset.nowLabel ?? "") : relativeText(minutes, clockLocale(card));
  if (shift) {
    if (document.activeElement !== shift) shift.value = String(minutes);
    shift.setAttribute("aria-valuetext", `${value}, ${relative}`);
  }
  const output = query(card, "relative");
  if (output) output.textContent = relative;
  const reset = query<HTMLButtonElement>(card, "reset");
  if (reset) reset.disabled = minutes === 0;
  const isLogged = logged.get(card.dataset.timeline ?? "")?.at === start;
  const log = query<HTMLButtonElement>(card, "log");
  if (log) {
    log.disabled = isLogged;
    query(card, "log-idle")?.toggleAttribute("hidden", isLogged);
    query(card, "log-done")?.toggleAttribute("hidden", !isLogged);
    query(card, "log-link")?.toggleAttribute("hidden", !isLogged);
  }

  renderClock(card, start);
  renderNow(card, start);
  void loadAltitude().then(
    (altitude) => {
      if (intakeTime(card) !== start) return;
      renderSky(card, start, altitude);
      const note = query(card, "daylight");
      const zone = timeZone();
      const place = zone.split("/").at(-1)!.replaceAll("_", " ");
      if (note) note.textContent = ` ${(card.dataset.daylightLabel ?? "").replace("{place}", place)} `;
    },
    () => {
      // Offline before the first visit: the clock still works, the sky stays plain.
    },
  );
}

function setIntake(card: HTMLElement, time: number | null): void {
  const key = card.dataset.timeline ?? "";
  if (time === null) intakes.delete(key);
  else intakes.set(key, time);
  render(card);
}

/** Starts the timeline from a logged intake of this substance that is still running. */
async function adoptLogged(card: HTMLElement, force = false): Promise<void> {
  const key = card.dataset.timeline ?? "";
  if (!mayHaveRecords()) {
    logged.delete(key);
    if (force) render(card);
    return;
  }
  const now = Date.now();
  const span = Number(card.dataset.span) * HOUR;
  const latest = (await listIntakes()).find(
    (intake) => intake.substance === key && intake.at <= now && now - intake.at < span,
  );
  if (!latest) {
    logged.delete(key);
    if (force) render(card);
    return;
  }
  logged.set(key, { at: Math.floor(latest.at / MINUTE) * MINUTE, intake: latest });
  if (!intakes.has(key) || force) setIntake(card, latest.at);
}

async function logIntake(card: HTMLElement): Promise<void> {
  const key = card.dataset.timeline ?? "";
  const at = intakeTime(card);
  const known = logged.get(key);
  const button = query<HTMLButtonElement>(card, "log");
  if (button) button.disabled = true;
  try {
    const base = known && Math.abs(known.at - at) < CORRECTION_MS ? known.intake : undefined;
    const saved = await logIntakeChecked({
      ...(base ? { ...base } : {}),
      substance: key,
      at,
    });
    if (!saved) return;
    logged.set(key, { at, intake: saved });
    setIntake(card, at);
  } finally {
    if (button) button.disabled = logged.get(key)?.at === intakeTime(card);
  }
}

const cardOf = (target: EventTarget | null) => (target instanceof Element ? target.closest<HTMLElement>(CARD) : null);
const openCards = () => document.querySelectorAll<HTMLElement>(`${CARD}:popover-open`);

export function initEffectTimelines(): void {
  if (initialised) return;
  initialised = true;

  // `toggle` does not bubble: listen in the capture phase.
  document.addEventListener(
    "toggle",
    (event) => {
      const card = event.target;
      if (card instanceof HTMLElement && card.matches(CARD) && (event as ToggleEvent).newState === "open") {
        render(card);
        void adoptLogged(card);
      }
    },
    true,
  );
  // Opened by the URL before this script was ready.
  openCards().forEach((card) => {
    render(card);
    void adoptLogged(card);
  });
  // Deleted, edited, or wiped in the logbook: keep logged state in sync.
  onLogChange(() => {
    logged.clear();
    const cards = [...openCards()];
    if (cards.length) cards.forEach((card) => void adoptLogged(card, true));
  });

  document.addEventListener("input", (event) => {
    const card = cardOf(event.target);
    if (!card || !(event.target instanceof HTMLInputElement)) return;
    if (event.target.matches("[data-timeline-shift]")) {
      const minutes = Math.max(-HALF_DAY_MINUTES, Math.min(HALF_DAY_MINUTES, Number(event.target.value)));
      setIntake(card, minutes === 0 ? null : Date.now() + minutes * MINUTE);
    } else if (event.target.matches("[data-timeline-time]")) {
      const [hours, minutes] = event.target.value.split(":").map(Number);
      if (hours === undefined || minutes === undefined || Number.isNaN(hours + minutes)) return;
      // A bare clock time means the closest one: last night or later today.
      const date = new Date();
      date.setHours(hours, minutes, 0, 0);
      const now = Date.now();
      if (date.getTime() - now > DAY / 2) date.setDate(date.getDate() - 1);
      else if (now - date.getTime() > DAY / 2) date.setDate(date.getDate() + 1);
      setIntake(card, date.getTime());
    }
  });

  document.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    const card = cardOf(event.target);
    if (!card) return;
    if (event.target.closest("[data-timeline-reset]")) setIntake(card, null);
    else if (event.target.closest("[data-timeline-log]")) void logIntake(card);
  });

  let resizeFrame = 0;
  window.addEventListener("resize", () => {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => openCards().forEach(render));
  });
  let tickTimer: number | undefined;
  const scheduleTick = () => {
    window.clearInterval(tickTimer);
    if (document.visibilityState === "visible") {
      tickTimer = window.setInterval(() => openCards().forEach(render), MINUTE);
    }
  };
  document.addEventListener("visibilitychange", () => {
    scheduleTick();
    if (document.visibilityState === "visible") openCards().forEach(render);
  });
  scheduleTick();
}
