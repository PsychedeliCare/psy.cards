/**
 * Tolerance page: reads the form, runs lib/tools/tolerance.ts and writes the
 * result. It leads with when tolerance is gone; a dose "for the usual effect"
 * is only shown while it stays under the card's strong range.
 */
import {
  TOLERANCE_UNITS,
  baselineDays,
  estimateTolerance,
  roundAmount,
  toleranceCurve,
  type Range,
  type ToleranceConstants,
  type ToleranceKind,
} from "../../lib/tools/tolerance";
import { daysBetween } from "../../lib/tools/log-model";
import { listIntakes, lockState, mayHaveRecords } from "../../lib/private-store";
import type { ToolSubstance } from "../../data/tools-data";
import { formatNumber, substanceMap, tt } from "./shared";

const SVG = "http://www.w3.org/2000/svg";
const CHART = { left: 8, right: 312, top: 18, bottom: 100 };
const PLACEHOLDERS: Record<ToleranceKind, string> = { lsd: "100", mushrooms: "2", psilocybin: "20" };

let initialised = false;
let root: HTMLElement;
let constants: ToleranceConstants;
let substances = new Map<string, ToolSubstance>();

const find = <T extends Element>(name: string) => root.querySelector<T>(`[data-tol-${name}]`);

function amount(kind: ToleranceKind, value: number): string {
  return `${formatNumber(roundAmount(kind, value), 1)} ${TOLERANCE_UNITS[kind]}`;
}

function rawAmount(kind: ToleranceKind, value: number): string {
  return `${formatNumber(value, kind === "mushrooms" ? 2 : 1)} ${TOLERANCE_UNITS[kind]}`;
}

function rangeText(kind: ToleranceKind, range: Range): string {
  const low = roundAmount(kind, range.low);
  const high = roundAmount(kind, range.high);
  return low === high
    ? amount(kind, range.low)
    : `${formatNumber(low, 1)}–${formatNumber(high, 1)} ${TOLERANCE_UNITS[kind]}`;
}

function daysText(days: number): string {
  const whole = Math.max(1, Math.round(days));
  return whole === 1 ? tt("shell.day") : tt("shell.days", { count: whole });
}

/** Where the card's strong range starts, in the unit of `kind`. */
function strongFrom(kind: ToleranceKind): number | undefined {
  const lsd = substances.get("lsd")?.levels?.strong?.[0];
  if (kind === "lsd") return lsd;
  if (kind === "mushrooms") return substances.get("mushrooms")?.levels?.strong?.[0];
  return lsd !== undefined ? lsd / constants.lsdUgPerPsilocybinMg : undefined;
}

function drawChart(days: number): void {
  const curve = toleranceCurve(constants);
  const end = baselineDays(constants);
  const top = curve[0]![1];
  const x = (day: number) =>
    CHART.left + ((Math.min(end, Math.max(constants.minDays, day)) - constants.minDays) / (end - constants.minDays)) * (CHART.right - CHART.left);
  const y = (factor: number) => CHART.bottom - (factor / top) * (CHART.bottom - CHART.top);
  const line = curve.map(([day, factor], index) => `${index ? "L" : "M"}${x(day).toFixed(1)} ${y(factor).toFixed(1)}`).join("");
  find<SVGPathElement>("line")?.setAttribute("d", line);
  find<SVGPathElement>("area")?.setAttribute("d", `${line}L${CHART.right} ${CHART.bottom}L${CHART.left} ${CHART.bottom}Z`);

  const now = Math.min(end, Math.max(constants.minDays, days));
  const factor = Math.max(0, constants.a * now ** constants.b - 1);
  const marker = find<SVGGElement>("marker");
  if (marker) marker.style.transform = `translateX(${x(now).toFixed(1)}px)`;
  const dot = find<SVGCircleElement>("dot");
  if (dot) dot.style.transform = `translateY(${y(factor).toFixed(1)}px)`;

  const chart = find<SVGSVGElement>("chart");
  if (chart) {
    const base = chart.dataset.chartLabel ?? "";
    chart.setAttribute("aria-label", `${base} · ${daysText(days)} (+${Math.round(factor * 100)}%)`);
  }

  const axis = find<SVGGElement>("axis");
  if (axis && axis.childElementCount === 0) {
    for (let day = constants.minDays; day <= end; day += day < 2 ? 2 : 3) {
      const label = document.createElementNS(SVG, "text");
      label.setAttribute("x", x(day).toFixed(1));
      label.setAttribute("y", "118");
      label.textContent = String(day);
      axis.append(label);
    }
  }
}

function update(): void {
  const form = find<HTMLFormElement>("form");
  if (!form) return;
  const data = new FormData(form);
  const number = (name: string) => Number(String(data.get(name) ?? "").replace(",", "."));
  const lastKind = String(data.get("lastKind")) as ToleranceKind;
  const nextKind = String(data.get("nextKind")) as ToleranceKind;
  root.querySelector('[data-tol-unit="last"]')!.textContent = TOLERANCE_UNITS[lastKind];
  root.querySelector('[data-tol-unit="next"]')!.textContent = TOLERANCE_UNITS[nextKind];
  const lastInput = form.elements.namedItem("lastAmount");
  const nextInput = form.elements.namedItem("nextAmount");
  if (lastInput instanceof HTMLInputElement) lastInput.placeholder = PLACEHOLDERS[lastKind];
  if (nextInput instanceof HTMLInputElement) nextInput.placeholder = PLACEHOLDERS[nextKind];

  const daysRaw = String(data.get("days") ?? "").trim();
  const days = number("days");
  root.querySelectorAll<HTMLButtonElement>("[data-tol-day-preset]").forEach((button) => {
    button.classList.toggle("is-active", daysRaw !== "" && Number(button.dataset.tolDayPreset) === days);
  });

  const planned = { kind: nextKind, amount: number("nextAmount") };
  const estimate =
    daysRaw === "" ? undefined : estimateTolerance({ last: { kind: lastKind, amount: number("lastAmount") }, planned, days }, constants);

  find<HTMLElement>("invalid")!.hidden = estimate !== undefined;
  find<HTMLElement>("result")!.hidden = estimate === undefined;
  if (!estimate) return;

  const remaining = Math.round(estimate.daysToBaseline);
  const atBaseline = remaining <= 0;
  find("baseline")!.textContent = atBaseline
    ? tt("tolerance.baselineNow")
    : tt("tolerance.baselineIn", { days: daysText(remaining) });

  const plannedText = rawAmount(planned.kind, planned.amount);
  const nothing = roundAmount(planned.kind, estimate.feelsLike.high) <= 0;
  find("feels")!.textContent = nothing
    ? tt("tolerance.feelsNothing", { planned: plannedText })
    : tt("tolerance.feelsLike", { planned: plannedText, feels: rangeText(planned.kind, estimate.feelsLike) });

  const strong = strongFrom(planned.kind);
  const tooMuch = !atBaseline && strong !== undefined && planned.amount < strong && estimate.needed.high >= strong;
  const needed = find<HTMLElement>("needed")!;
  needed.classList.toggle("tl-warn", tooMuch);
  needed.textContent = tooMuch
    ? tt("tolerance.waitInstead", { days: daysText(remaining) })
    : tt("tolerance.needed", { needed: rangeText(planned.kind, estimate.needed), planned: plannedText });

  find<HTMLElement>("same-day")!.hidden = days >= constants.minDays;
  const involvesLsdConversion =
    (lastKind === "lsd" && nextKind !== "lsd") || (nextKind === "lsd" && lastKind !== "lsd");
  const cross = find<HTMLElement>("cross")!;
  cross.hidden = !involvesLsdConversion;
  cross.textContent = tt("tolerance.crossNote", { lsd: 100, psilocybin: formatNumber(100 / constants.lsdUgPerPsilocybinMg) });
  find<HTMLElement>("mushroom")!.hidden = !(estimate.converted && (lastKind === "mushrooms" || nextKind === "mushrooms"));

  drawChart(days);
}

function normalizeUnit(unit: string | undefined): string {
  const lower = (unit ?? "").trim().toLowerCase();
  return lower === "ug" || lower === "mcg" ? "µg" : lower;
}

/** The latest LSD or mushroom entry of the logbook, as form values. */
async function fromLogbook(apply: boolean): Promise<boolean> {
  if (!mayHaveRecords() || (await lockState()) === "locked") return false;
  const latest = (await listIntakes()).find(
    (intake) => (intake.substance === "lsd" || intake.substance === "mushrooms") && intake.at <= Date.now(),
  );
  if (!latest) return false;
  if (!apply) return true;
  const form = find<HTMLFormElement>("form");
  if (!form) return false;
  const fields = form.elements as unknown as Record<string, HTMLInputElement | HTMLSelectElement>;
  const kind: ToleranceKind = latest.substance === "lsd" ? "lsd" : "mushrooms";
  fields.lastKind!.value = kind;
  if (latest.amount !== undefined && (!latest.unit || normalizeUnit(latest.unit) === TOLERANCE_UNITS[kind])) {
    fields.lastAmount!.value = String(latest.amount);
  } else {
    fields.lastAmount!.value = "";
  }
  fields.days!.value = String(daysBetween(latest.at, Date.now()));
  if (!fields.nextAmount!.value.trim() && fields.lastAmount!.value) {
    fields.nextKind!.value = kind;
    fields.nextAmount!.value = fields.lastAmount!.value;
  }
  update();
  return true;
}

export function initTolerance(): void {
  if (initialised) return;
  const element = document.querySelector<HTMLElement>("[data-tolerance]");
  if (!element) return;
  initialised = true;
  root = element;
  constants = JSON.parse(root.dataset.constants ?? "{}") as ToleranceConstants;

  const form = find<HTMLFormElement>("form");
  form?.addEventListener("input", update);
  form?.addEventListener("submit", (event) => event.preventDefault());
  root.querySelectorAll<HTMLButtonElement>("[data-tol-day-preset]").forEach((button) => {
    button.addEventListener("click", () => {
      const daysInput = form?.elements.namedItem("days");
      if (daysInput instanceof HTMLInputElement) {
        daysInput.value = button.dataset.tolDayPreset ?? "";
        update();
      }
    });
  });
  find("same")?.addEventListener("click", () => {
    if (!form) return;
    const fields = form.elements as unknown as Record<string, HTMLInputElement | HTMLSelectElement>;
    fields.nextKind!.value = fields.lastKind!.value;
    fields.nextAmount!.value = fields.lastAmount!.value;
    update();
  });
  const logButton = find<HTMLButtonElement>("log");
  logButton?.addEventListener("click", () => void fromLogbook(true));

  void substanceMap().then((map) => {
    substances = map;
    // Opened from a card: /tools/tolerance#lsd or #mushrooms presets both sides.
    const preset = location.hash.slice(1);
    if (form && (preset === "lsd" || preset === "mushrooms")) {
      (form.elements.namedItem("lastKind") as HTMLSelectElement).value = preset;
      (form.elements.namedItem("nextKind") as HTMLSelectElement).value = preset;
    }
    update();
  });
  void fromLogbook(false).then((available) => {
    if (logButton) logButton.hidden = !available;
  });
}
