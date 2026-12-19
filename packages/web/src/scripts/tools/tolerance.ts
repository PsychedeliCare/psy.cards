/**
 * Tolerance tool: reads the form, runs lib/tools/tolerance.ts and writes the
 * result. Prefilled with LSD 100 µg · 3 days ago → 100 µg so the chart renders
 * immediately. Safe to mount and unmount repeatedly inside the card modal.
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
import { initSubstanceComboboxes, setSubstanceComboboxValue } from "../substance-combobox";
import { formatNumber, substanceMap, tt } from "./shared";

const SVG = "http://www.w3.org/2000/svg";
const CHART = { left: 8, right: 312, top: 18, bottom: 100 };
const DEFAULTS: Record<ToleranceKind, string> = { lsd: "100", mushrooms: "2", psilocybin: "20" };

const mounted = new WeakMap<HTMLElement, () => void>();

export function initTolerance(container: ParentNode = document): () => void {
  const root = container.querySelector<HTMLElement>("[data-tolerance]");
  if (!root) return () => {};
  const existing = mounted.get(root);
  if (existing) return existing;

  const ac = new AbortController();
  const { signal } = ac;
  const constants = JSON.parse(root.dataset.constants ?? "{}") as ToleranceConstants;
  let substances = new Map<string, ToolSubstance>();
  let prevLastKind: ToleranceKind = "lsd";
  let prevNextKind: ToleranceKind = "lsd";

  initSubstanceComboboxes(root);

  const find = <T extends Element>(name: string) => root.querySelector<T>(`[data-tol-${name}]`);
  const form = find<HTMLFormElement>("form");
  const lastCb = root.querySelector<HTMLElement>("[data-tol-last-kind]");
  const nextCb = root.querySelector<HTMLElement>("[data-tol-next-kind]");

  const amount = (kind: ToleranceKind, value: number) =>
    `${formatNumber(roundAmount(kind, value), 1)} ${TOLERANCE_UNITS[kind]}`;

  const rawAmount = (kind: ToleranceKind, value: number) =>
    `${formatNumber(value, kind === "mushrooms" ? 2 : 1)} ${TOLERANCE_UNITS[kind]}`;

  const rangeText = (kind: ToleranceKind, range: Range) => {
    const low = roundAmount(kind, range.low);
    const high = roundAmount(kind, range.high);
    return low === high
      ? amount(kind, range.low)
      : `${formatNumber(low, 1)}–${formatNumber(high, 1)} ${TOLERANCE_UNITS[kind]}`;
  };

  const daysText = (days: number) => {
    const whole = Math.max(1, Math.round(days));
    return whole === 1 ? tt("shell.day") : tt("shell.days", { count: whole });
  };

  const strongFrom = (kind: ToleranceKind): number | undefined => {
    const lsd = substances.get("lsd")?.levels?.strong?.[0];
    if (kind === "lsd") return lsd;
    if (kind === "mushrooms") return substances.get("mushrooms")?.levels?.strong?.[0];
    return lsd !== undefined ? lsd / constants.lsdUgPerPsilocybinMg : undefined;
  };

  const drawChart = (days: number) => {
    const curve = toleranceCurve(constants);
    const end = baselineDays(constants);
    const top = curve[0]![1];
    const x = (day: number) =>
      CHART.left +
      ((Math.min(end, Math.max(constants.minDays, day)) - constants.minDays) / (end - constants.minDays)) *
        (CHART.right - CHART.left);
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
  };

  const getField = (name: string) =>
    form?.elements.namedItem(name) as HTMLInputElement | null;

  const update = () => {
    if (!form) return;
    const data = new FormData(form);
    const num = (name: string) => Number(String(data.get(name) ?? "").replace(",", "."));
    const lastKindRaw = String(data.get("lastKind") || prevLastKind) as ToleranceKind;
    const nextKindRaw = String(data.get("nextKind") || prevNextKind) as ToleranceKind;
    const lastKind: ToleranceKind = lastKindRaw in TOLERANCE_UNITS ? lastKindRaw : "lsd";
    const nextKind: ToleranceKind = nextKindRaw in TOLERANCE_UNITS ? nextKindRaw : "lsd";

    const lastInput = getField("lastAmount");
    const nextInput = getField("nextAmount");

    if (lastKind !== prevLastKind && lastInput) {
      if (!lastInput.value.trim() || lastInput.value.trim() === DEFAULTS[prevLastKind]) {
        lastInput.value = DEFAULTS[lastKind];
      }
      prevLastKind = lastKind;
    }
    if (nextKind !== prevNextKind && nextInput) {
      if (!nextInput.value.trim() || nextInput.value.trim() === DEFAULTS[prevNextKind]) {
        nextInput.value = DEFAULTS[nextKind];
      }
      prevNextKind = nextKind;
    }

    const lastUnit = root.querySelector('[data-tol-unit="last"]');
    const nextUnit = root.querySelector('[data-tol-unit="next"]');
    if (lastUnit) lastUnit.textContent = TOLERANCE_UNITS[lastKind];
    if (nextUnit) nextUnit.textContent = TOLERANCE_UNITS[nextKind];
    if (lastInput) lastInput.placeholder = DEFAULTS[lastKind];
    if (nextInput) nextInput.placeholder = DEFAULTS[nextKind];

    const daysRaw = String(data.get("days") ?? "").trim();
    const days = num("days");
    root.querySelectorAll<HTMLButtonElement>("[data-tol-day-preset]").forEach((button) => {
      button.classList.toggle("is-active", daysRaw !== "" && Number(button.dataset.tolDayPreset) === days);
    });

    const planned = { kind: nextKind, amount: Number((nextInput?.value ?? "").replace(",", ".")) };
    const lastAmt = Number((lastInput?.value ?? "").replace(",", "."));
    const estimate =
      daysRaw === "" ? undefined : estimateTolerance({ last: { kind: lastKind, amount: lastAmt }, planned, days }, constants);

    const invalidEl = find<HTMLElement>("invalid");
    const resultEl = find<HTMLElement>("result");
    if (invalidEl) invalidEl.hidden = estimate !== undefined;
    if (resultEl) resultEl.hidden = estimate === undefined;
    if (!estimate) return;

    const remaining = Math.round(estimate.daysToBaseline);
    const atBaseline = remaining <= 0;
    const baselineEl = find("baseline");
    if (baselineEl) {
      baselineEl.textContent = atBaseline
        ? tt("tolerance.baselineNow")
        : tt("tolerance.baselineIn", { days: daysText(remaining) });
    }

    const plannedText = rawAmount(planned.kind, planned.amount);
    const nothing = roundAmount(planned.kind, estimate.feelsLike.high) <= 0;
    const feelsEl = find("feels");
    if (feelsEl) {
      feelsEl.textContent = nothing
        ? tt("tolerance.feelsNothing", { planned: plannedText })
        : tt("tolerance.feelsLike", { planned: plannedText, feels: rangeText(planned.kind, estimate.feelsLike) });
    }

    const strong = strongFrom(planned.kind);
    const tooMuch = !atBaseline && strong !== undefined && planned.amount < strong && estimate.needed.high >= strong;
    const needed = find<HTMLElement>("needed");
    if (needed) {
      needed.classList.toggle("tl-warn", tooMuch);
      needed.textContent = tooMuch
        ? tt("tolerance.waitInstead", { days: daysText(remaining) })
        : tt("tolerance.needed", { needed: rangeText(planned.kind, estimate.needed), planned: plannedText });
    }

    const sameDayEl = find<HTMLElement>("same-day");
    if (sameDayEl) sameDayEl.hidden = days >= constants.minDays;
    const involvesLsdConversion =
      (lastKind === "lsd" && nextKind !== "lsd") || (nextKind === "lsd" && lastKind !== "lsd");
    const cross = find<HTMLElement>("cross");
    if (cross) {
      cross.hidden = !involvesLsdConversion;
      cross.textContent = tt("tolerance.crossNote", { lsd: 100, psilocybin: formatNumber(100 / constants.lsdUgPerPsilocybinMg) });
    }
    const mushroomNote = find<HTMLElement>("mushroom");
    if (mushroomNote) mushroomNote.hidden = !(estimate.converted && (lastKind === "mushrooms" || nextKind === "mushrooms"));

    drawChart(days);
  };

  const normalizeUnit = (unit: string | undefined): string => {
    const lower = (unit ?? "").trim().toLowerCase();
    return lower === "ug" || lower === "mcg" ? "µg" : lower;
  };

  const fromLogbook = async (apply: boolean): Promise<boolean> => {
    if (!mayHaveRecords() || (await lockState()) === "locked") return false;
    const latest = (await listIntakes()).find(
      (intake) => (intake.substance === "lsd" || intake.substance === "mushrooms") && intake.at <= Date.now(),
    );
    if (!latest) return false;
    if (!apply) return true;
    if (!form || signal.aborted) return false;
    const kind: ToleranceKind = latest.substance === "lsd" ? "lsd" : "mushrooms";
    prevLastKind = kind;
    setSubstanceComboboxValue(lastCb, kind, false);
    const lastInput = getField("lastAmount");
    const nextInput = getField("nextAmount");
    const daysInput = getField("days");
    if (lastInput) {
      lastInput.value =
        latest.amount !== undefined && (!latest.unit || normalizeUnit(latest.unit) === TOLERANCE_UNITS[kind])
          ? String(latest.amount)
          : DEFAULTS[kind];
    }
    if (daysInput) daysInput.value = String(daysBetween(latest.at, Date.now()));
    if (nextInput && !nextInput.value.trim() && lastInput?.value) {
      prevNextKind = kind;
      setSubstanceComboboxValue(nextCb, kind, false);
      nextInput.value = lastInput.value;
    }
    update();
    return true;
  };

  form?.addEventListener("input", update, { signal });
  form?.addEventListener("submit", (event) => event.preventDefault(), { signal });
  root.querySelectorAll<HTMLButtonElement>("[data-tol-day-preset]").forEach((button) => {
    button.addEventListener(
      "click",
      () => {
        const daysInput = getField("days");
        if (daysInput) {
          daysInput.value = button.dataset.tolDayPreset ?? "";
          update();
        }
      },
      { signal },
    );
  });
  find("same")?.addEventListener(
    "click",
    () => {
      if (!form) return;
      const lastVal = (getField("lastKind")?.value || prevLastKind) as ToleranceKind;
      prevNextKind = lastVal;
      setSubstanceComboboxValue(nextCb, lastVal, false);
      const lastInput = getField("lastAmount");
      const nextInput = getField("nextAmount");
      if (lastInput && nextInput) nextInput.value = lastInput.value;
      update();
    },
    { signal },
  );
  const logButton = find<HTMLButtonElement>("log");
  logButton?.addEventListener("click", () => void fromLogbook(true), { signal });

  // Apply #lsd / #mushrooms preset immediately so the chart draws on the first frame.
  const preset = location.hash.slice(1);
  if (form && (preset === "lsd" || preset === "mushrooms")) {
    prevLastKind = preset;
    prevNextKind = preset;
    setSubstanceComboboxValue(lastCb, preset, false);
    setSubstanceComboboxValue(nextCb, preset, false);
    const lastInput = getField("lastAmount");
    const nextInput = getField("nextAmount");
    if (lastInput) lastInput.value = DEFAULTS[preset];
    if (nextInput) nextInput.value = DEFAULTS[preset];
  } else {
    const initialLast = (getField("lastKind")?.value || "lsd") as ToleranceKind;
    const initialNext = (getField("nextKind")?.value || "lsd") as ToleranceKind;
    prevLastKind = initialLast in TOLERANCE_UNITS ? initialLast : "lsd";
    prevNextKind = initialNext in TOLERANCE_UNITS ? initialNext : "lsd";
  }
  update();

  void substanceMap().then((map) => {
    if (signal.aborted) return;
    substances = map;
    update();
  });
  void fromLogbook(false).then((available) => {
    if (!signal.aborted && logButton) logButton.hidden = !available;
  });

  const cleanup = () => {
    ac.abort();
    mounted.delete(root);
  };
  mounted.set(root, cleanup);
  return cleanup;
}
