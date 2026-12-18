/**
 * What the tool pages and the dose clock share in the browser: strings,
 * the per-substance data of `/data/tools/<locale>.json`, country data and a
 * few formatters.
 */
import { fillTemplate, getPageI18n, getToolList, getToolString, getUiString } from "../../i18n/client";
import type { ToolSubstance, ToolsData } from "../../data/tools-data";
import type { LocalInfo } from "../../data/local-info";
import { elapsedParts, hoursSince, phaseAt, type ClockPhase, type ToolTiming } from "../../lib/tools/dose-phase";
import type { Intake } from "../../lib/tools/log-model";

type Vars = Record<string, string | number>;

export function pageLocale(): string {
  return getPageI18n()?.locale ?? document.documentElement.lang ?? "en";
}

/** A site path in the page's language, e.g. "/tools/sos" -> "/fr/tools/sos". */
export function localeHref(path: string): string {
  const locale = pageLocale();
  return locale === "en" ? path : `/${locale}${path === "/" ? "" : path}`;
}

/** A string of the Tools section; the key itself never reaches the page. */
export function tt(key: string, vars?: Vars): string {
  const text = getToolString(key, "");
  return vars ? fillTemplate(text, vars) : text;
}

export function ttList(key: string): string[] {
  return getToolList(key);
}

/** An interface string (present on every page). */
export function ui(key: string, vars?: Vars, fallback = ""): string {
  const text = getUiString(key, fallback);
  return vars ? fillTemplate(text, vars) : text;
}

let dataRequest: Promise<ToolsData | null> | undefined;

export function toolsData(): Promise<ToolsData | null> {
  dataRequest ??= fetch(`/data/tools/${pageLocale()}.json`)
    .then((response) => (response.ok ? (response.json() as Promise<ToolsData>) : null))
    .catch(() => null);
  return dataRequest;
}

export async function substanceMap(): Promise<Map<string, ToolSubstance>> {
  const data = await toolsData();
  return new Map((data?.substances ?? []).map((substance) => [substance.key, substance]));
}

const localRequests = new Map<string, Promise<LocalInfo | null>>();

export function localInfo(code: string | undefined): Promise<LocalInfo | null> {
  if (!code) return Promise.resolve(null);
  let request = localRequests.get(code);
  if (!request) {
    request = fetch(`/data/local/${code.toLowerCase()}.json`)
      .then((response) => (response.ok ? (response.json() as Promise<LocalInfo>) : null))
      .catch(() => null);
    localRequests.set(code, request);
  }
  return request;
}

export function countryName(code: string): string {
  try {
    return new Intl.DisplayNames([pageLocale()], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}

export function telHref(number: string): string {
  return `tel:${number.replace(/[^\d+]/g, "")}`;
}

/** The visitor's own regional format when it matches the page's language (as the timeline does). */
export function formatLocale(): string {
  const page = pageLocale();
  return navigator.languages?.find((language) => language.split("-")[0] === page) ?? (page === "en" ? "en-GB" : page);
}

/** "14:05" in the visitor's own clock format. */
export function clockTime(time: number): string {
  return new Intl.DateTimeFormat(formatLocale(), { hour: "numeric", minute: "2-digit" }).format(time);
}

export function shortDate(time: number): string {
  return new Intl.DateTimeFormat(formatLocale(), { day: "numeric", month: "long" }).format(time);
}

export function dateTime(time: number): string {
  return new Intl.DateTimeFormat(formatLocale(), {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(time);
}

export function dayTitle(time: number, now = Date.now()): string {
  const start = (value: number) => new Date(value).setHours(0, 0, 0, 0);
  const days = Math.round((start(now) - start(time)) / 86_400_000);
  if (days === 0) return tt("shell.today") || ui("timeline.now");
  if (days === 1 && tt("shell.yesterday")) return tt("shell.yesterday");
  return new Intl.DateTimeFormat(formatLocale(), { weekday: "long", day: "numeric", month: "long" }).format(time);
}

/** "2 h 10 min", "45 min" or "3 h". */
export function spanText(from: number, to = Date.now()): string {
  const { hours, minutes } = elapsedParts(from, to);
  if (hours === 0) return ui("clock.minutes", { minutes }, "{minutes} min");
  if (minutes === 0) return ui("clock.hours", { hours }, "{hours} h");
  return ui("clock.hoursMinutes", { hours, minutes }, "{hours} h {minutes} min");
}

export function phaseOf(at: number, timing: ToolTiming | undefined, now = Date.now()): ClockPhase | undefined {
  return timing ? phaseAt(hoursSince(at, now), timing) : undefined;
}

export function phaseLabel(phase: ClockPhase): string {
  return ui(`clock.phases.${phase}`, undefined, phase);
}

/** When the main effects usually ease: the card's average end. */
export function easesAt(at: number, timing: ToolTiming): number {
  return at + timing.end * 3_600_000;
}

export function substanceName(substances: Map<string, ToolSubstance>, key: string): string {
  return substances.get(key)?.label ?? key;
}

export function amountText(intake: Pick<Intake, "amount" | "unit">): string {
  if (intake.amount === undefined) return "";
  const amount = new Intl.NumberFormat(formatLocale(), { maximumFractionDigits: 3 }).format(intake.amount);
  return intake.unit ? `${amount} ${intake.unit}` : amount;
}

export function routeLabel(route: string | undefined): string {
  return route ? tt(`shell.routes.${route}`) || route : "";
}

export function formatNumber(value: number, digits = 1): string {
  return new Intl.NumberFormat(formatLocale(), { maximumFractionDigits: digits }).format(value);
}

type Child = Node | string | null | undefined | false;

/** Builds an element; text is always set as text, never as markup. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, string | boolean | number | undefined> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (value === undefined || value === false) continue;
    if (name === "class") node.className = String(value);
    else if (name === "text") node.textContent = String(value);
    else node.setAttribute(name, value === true ? "" : String(value));
  }
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child);
  }
  return node;
}

/** `<input type="datetime-local">` value for a time, in local time. */
export function toLocalInput(time: number): string {
  const date = new Date(time);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function fromLocalInput(value: string): number | undefined {
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time : undefined;
}

export function reducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Roving selection for a `.tl-seg` tab row; panels are `[data-panel=<value>]`. */
export function initTabs(root: ParentNode, onChange?: (value: string) => void): void {
  root.querySelectorAll<HTMLElement>("[data-tabs]").forEach((tabs) => {
    const buttons = [...tabs.querySelectorAll<HTMLButtonElement>("button[data-tab]")];
    const scope = tabs.closest("[data-tabs-scope]") ?? document;
    const select = (value: string, focus = false) => {
      for (const button of buttons) {
        const active = button.dataset.tab === value;
        button.setAttribute("aria-selected", String(active));
        button.tabIndex = active ? 0 : -1;
        if (active && focus) button.focus();
      }
      scope.querySelectorAll<HTMLElement>("[data-panel]").forEach((panel) => {
        panel.hidden = panel.dataset.panel !== value;
      });
      onChange?.(value);
    };
    tabs.addEventListener("click", (event) => {
      const button = (event.target as Element).closest<HTMLButtonElement>("button[data-tab]");
      if (button?.dataset.tab) select(button.dataset.tab);
    });
    tabs.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      const index = buttons.findIndex((button) => button.getAttribute("aria-selected") === "true");
      const next = buttons[(index + (event.key === "ArrowRight" ? 1 : buttons.length - 1)) % buttons.length];
      if (next?.dataset.tab) {
        event.preventDefault();
        select(next.dataset.tab, true);
      }
    });
    const initial = buttons.find((button) => button.getAttribute("aria-selected") === "true") ?? buttons[0];
    if (initial?.dataset.tab) select(initial.dataset.tab);
  });
}
