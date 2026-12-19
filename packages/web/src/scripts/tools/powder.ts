/**
 * Powder & scales page. The arithmetic is lib/tools/powder.ts; the screen
 * calibration is kept in this browser so it is done once per device.
 */
import { checkScale, concentration, discDiameterMm, doseBounds, volumeFor } from "../../lib/tools/powder";
import { getCountry } from "../local-info";
import { getUiSelectItem, initUiSelects, setUiSelectValue } from "../ui-select";
import { formatNumber, h, initTabs, shortDate, tt } from "./shared";

const CALIBRATION_KEY = "psy.cards:px-per-mm";
const EXAMPLE_DOSES_MG = [20, 100];

const mounted = new WeakMap<HTMLElement, () => void>();
let root: HTMLElement;
let pxPerMm: number | undefined;
let copyTimer: number | undefined;

const find = <T extends HTMLElement>(name: string) => root.querySelector<T>(`[data-pw-${name}]`);
const value = (name: string) => Number((find<HTMLInputElement>(name)?.value ?? "").replace(",", "."));

/* ---------- Scale check ---------- */

function selectedCoinMass(): number {
  const coin = find<HTMLElement>("coin");
  const item = getUiSelectItem(coin);
  return Number(item?.dataset.mass ?? 0);
}

function updateScale(): void {
  const coin = find<HTMLElement>("coin");
  const result = find("scale-result");
  const readingInput = find<HTMLInputElement>("reading");
  if (!coin || !result) return;
  const mass = selectedCoinMass();
  if (readingInput && mass > 0) readingInput.placeholder = formatNumber(mass, 2);

  const raw = readingInput?.value.trim() ?? "";
  const reading = value("reading");
  const check = raw === "" ? undefined : checkScale(mass, reading);
  const unitsHint = find("units-hint");
  if (unitsHint) unitsHint.hidden = !(check && mass > 0 && reading > mass * 100);
  result.hidden = !check;
  if (!check) return;

  const offset = Math.round(check.offsetMg);
  const off = find("off");
  if (off) {
    off.textContent =
      offset === 0
        ? tt("powder.spotOn", { mass: formatNumber(mass, 2) })
        : tt("powder.offBy", {
            mg: formatNumber(Math.abs(offset), 0),
            direction: tt(offset > 0 ? "powder.directionHigh" : "powder.directionLow"),
            mass: formatNumber(mass, 2),
            percent: formatNumber(Math.abs(check.percent), 1),
          });
  }
  const dosesWrap = find("doses-wrap");
  if (dosesWrap) dosesWrap.hidden = offset === 0;
  find("doses")?.replaceChildren(
    ...(offset === 0
      ? []
      : EXAMPLE_DOSES_MG.map((dose) => {
          const bounds = doseBounds(dose, offset);
          return h("li", {
            text: tt("powder.smallDoseLine", {
              dose,
              low: formatNumber(bounds.low, 0),
              high: formatNumber(bounds.high, 0),
            }),
          });
        })),
  );
  const limit = find("limit");
  if (limit) limit.textContent = tt("powder.scaleLimit", { mass: formatNumber(mass, 2), dose: EXAMPLE_DOSES_MG[0]! });
}

/* ---------- Dose by volume ---------- */

function formatPrecision(num: number): string {
  if (num < 0.01) return formatNumber(num, 4);
  if (num < 1) return formatNumber(num, 3);
  if (num < 10) return formatNumber(num, 2);
  return formatNumber(num, 1);
}

function updateVolume(): void {
  const result = find("volume-result");
  if (!result) return;
  const total = value("total");
  const liquid = value("liquid");
  const dose = value("dose");
  const mgPerMl = concentration(total, liquid);
  result.hidden = mgPerMl === undefined;
  if (mgPerMl === undefined) return;
  const strength = formatPrecision(mgPerMl);
  const concentrationLabel = find("concentration");
  if (concentrationLabel) concentrationLabel.textContent = tt("powder.concentration", { value: strength });
  const ml = volumeFor(dose, mgPerMl);
  const measure = find("measure");
  if (measure) {
    measure.hidden = ml === undefined;
    measure.textContent = ml === undefined ? "" : tt("powder.measure", { ml: formatPrecision(ml) });
  }
  const warn = find("volume-warn");
  const threshold = Number(root.dataset.volumetricBelow) || 50;
  if (warn) {
    let message = "";
    if (ml !== undefined && dose > total) message = tt("powder.doseExceedsTotal");
    else if (ml !== undefined && ml < 0.1) message = tt("powder.tinyVolumeHint");
    else if (total < threshold) message = tt("powder.lowTotalHint", { threshold });
    warn.hidden = !message;
    warn.textContent = message;
  }
  const label = find("label");
  if (label) {
    label.textContent = tt("powder.label", {
      name: find<HTMLInputElement>("name")?.value.trim() || "…",
      value: strength,
      date: shortDate(Date.now()),
    });
  }
}

/* ---------- True size ---------- */

function storedCalibration(minPx: number, maxPx: number, shortMm: number): number | undefined {
  try {
    const stored = Number(localStorage.getItem(CALIBRATION_KEY));
    const minScale = minPx / shortMm;
    const maxScale = maxPx / shortMm;
    return Number.isFinite(stored) && stored >= minScale && stored <= maxScale ? stored : undefined;
  } catch {
    return undefined;
  }
}

function updateSize(): void {
  const card = find("card");
  const slider = find<HTMLInputElement>("calibrate");
  if (!card || !slider) return;
  // A phone is narrower than a card is long, so the box stands upright: the
  // slider sets the card's short side.
  const shortMm = Number(root.dataset.cardHeight);
  const longMm = Number(root.dataset.cardWidth);
  const widthPx = Number(slider.value);
  card.style.width = `${widthPx}px`;
  card.style.height = `${(widthPx * longMm) / shortMm}px`;
  const scale = pxPerMm ?? widthPx / shortMm;
  slider.setAttribute("aria-valuetext", `${formatNumber(scale, 1)} px/mm`);

  const amountSlider = find<HTMLInputElement>("amount");
  const mg = value("amount");
  amountSlider?.setAttribute("aria-valuetext", `${mg} mg`);
  const out = find("amount-out");
  if (out) out.textContent = String(mg);
  const height = Number(root.dataset.discHeight);
  root.querySelectorAll<HTMLElement>("[data-pw-disc]").forEach((disc) => {
    const mm = discDiameterMm(mg, Number(disc.dataset.density), height);
    const px = Math.min(320, mm * scale);
    disc.style.width = `${px.toFixed(1)}px`;
    disc.style.height = `${px.toFixed(1)}px`;
    const name = disc.dataset.name ?? "";
    const meta = disc.parentElement?.querySelector<HTMLElement>("[data-pw-disc-meta]");
    const density = meta?.dataset.density ?? "";
    const roundedMm = Math.round(mm);
    if (meta) meta.textContent = `${roundedMm} mm · ${density} g/cm³`;
    disc.setAttribute("aria-label", `${name}: ${roundedMm} mm`);
  });
  const each = find("each");
  if (each) each.textContent = (each.dataset.template ?? "").replace("{mg}", String(mg));
  find("calibrated")?.toggleAttribute("hidden", pxPerMm === undefined);
}

function calibrate(valuePx?: number): void {
  const slider = find<HTMLInputElement>("calibrate");
  if (!slider) return;
  if (valuePx !== undefined) {
    const clamped = Math.min(Number(slider.max), Math.max(Number(slider.min), valuePx));
    slider.value = String(clamped);
  }
  pxPerMm = Number(slider.value) / Number(root.dataset.cardHeight);
  try {
    localStorage.setItem(CALIBRATION_KEY, pxPerMm.toFixed(3));
  } catch {
    // Blocked storage: the calibration lasts for this page.
  }
  updateSize();
}

export function initPowder(container: ParentNode = document): () => void {
  const element = container.querySelector<HTMLElement>("[data-powder]");
  if (!element) return () => {};
  const existing = mounted.get(element);
  if (existing) return existing;

  const ac = new AbortController();
  const { signal } = ac;
  root = element;
  initUiSelects(root);
  initTabs(root, undefined, signal);

  // Start on the coins of the visitor's currency when country or time zone says Switzerland / Liechtenstein.
  const coin = find<HTMLElement>("coin");
  if (coin) {
    const country = getCountry().code;
    let swiss = country === "CH" || country === "LI";
    if (!swiss) {
      try {
        const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        swiss = zone === "Europe/Zurich" || zone === "Europe/Vaduz";
      } catch {
        swiss = false;
      }
    }
    const first = coin.querySelector<HTMLElement>(`ui-select-item[data-currency="${swiss ? "CHF" : "EUR"}"]`);
    const firstVal = first?.getAttribute("value");
    if (firstVal) setUiSelectValue(coin, firstVal, false);
    const reading = find<HTMLInputElement>("reading");
    const mass = selectedCoinMass();
    if (reading && mass > 0) reading.placeholder = formatNumber(mass, 2);
  }
  coin?.addEventListener("psy:select-change", updateScale, { signal });
  find("reading")?.addEventListener("input", updateScale, { signal });
  for (const name of ["total", "liquid", "dose", "name"]) find(name)?.addEventListener("input", updateVolume, { signal });

  find("copy-label")?.addEventListener("click", (event) => {
    const button = event.currentTarget as HTMLElement;
    const labelText = find("label")?.textContent ?? "";
    const span = button.querySelector("span");
    if (!labelText || !navigator.clipboard?.writeText) return;
    void navigator.clipboard.writeText(labelText).then(() => {
      window.clearTimeout(copyTimer);
      if (span) span.textContent = button.dataset.done ?? "";
      copyTimer = window.setTimeout(() => {
        if (span) span.textContent = button.dataset.copy ?? "";
      }, 1500);
    });
  }, { signal });

  const slider = find<HTMLInputElement>("calibrate");
  const shortMm = Number(root.dataset.cardHeight);
  pxPerMm = slider ? storedCalibration(Number(slider.min), Number(slider.max), shortMm) : undefined;
  const calPanel = find("cal-panel");
  const calToggle = find("cal-toggle");
  if (slider && pxPerMm) {
    slider.value = String(Math.round(pxPerMm * shortMm));
    if (calPanel && calToggle) {
      calPanel.hidden = true;
      calToggle.hidden = false;
    }
  }
  calToggle?.addEventListener("click", () => {
    if (!calPanel) return;
    calPanel.hidden = !calPanel.hidden;
  }, { signal });
  slider?.addEventListener("input", () => calibrate(), { signal });
  root.querySelectorAll<HTMLButtonElement>("[data-pw-cal-step]").forEach((button) => {
    button.addEventListener("click", () => {
      if (!slider) return;
      calibrate(Number(slider.value) + Number(button.dataset.pwCalStep));
    }, { signal });
  });
  find("amount")?.addEventListener("input", updateSize, { signal });
  updateSize();

  const cleanup = () => {
    ac.abort();
    window.clearTimeout(copyTimer);
    mounted.delete(element);
  };
  mounted.set(element, cleanup);
  return cleanup;
}
