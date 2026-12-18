/**
 * Powder & scales page. The arithmetic is lib/tools/powder.ts; the screen
 * calibration is kept in this browser so it is done once per device.
 */
import { checkScale, concentration, discDiameterMm, doseBounds, volumeFor } from "../../lib/tools/powder";
import { formatNumber, h, initTabs, shortDate, tt } from "./shared";

const CALIBRATION_KEY = "psy.cards:px-per-mm";
const EXAMPLE_DOSES_MG = [20, 100];

let initialised = false;
let root: HTMLElement;
let pxPerMm: number | undefined;

const find = <T extends HTMLElement>(name: string) => root.querySelector<T>(`[data-pw-${name}]`);
const value = (name: string) => Number((find<HTMLInputElement>(name)?.value ?? "").replace(",", "."));

/* ---------- Scale check ---------- */

function updateScale(): void {
  const coin = find<HTMLSelectElement>("coin");
  const result = find("scale-result");
  if (!coin || !result) return;
  const mass = Number(coin.value);
  const raw = find<HTMLInputElement>("reading")?.value.trim() ?? "";
  const check = raw === "" ? undefined : checkScale(mass, value("reading"));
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
  find("doses")?.replaceChildren(
    ...EXAMPLE_DOSES_MG.map((dose) => {
      const bounds = doseBounds(dose, offset);
      return h("li", {
        text: tt("powder.smallDoseLine", {
          dose,
          low: formatNumber(bounds.low, 0),
          high: formatNumber(bounds.high, 0),
        }),
      });
    }),
  );
  const limit = find("limit");
  if (limit) limit.textContent = tt("powder.scaleLimit", { mass: formatNumber(mass, 2), dose: EXAMPLE_DOSES_MG[0]! });
}

/* ---------- Dose by volume ---------- */

function updateVolume(): void {
  const result = find("volume-result");
  if (!result) return;
  const mgPerMl = concentration(value("total"), value("liquid"));
  result.hidden = mgPerMl === undefined;
  if (mgPerMl === undefined) return;
  const strength = formatNumber(mgPerMl, mgPerMl < 10 ? 2 : 1);
  const concentrationLabel = find("concentration");
  if (concentrationLabel) concentrationLabel.textContent = tt("powder.concentration", { value: strength });
  const ml = volumeFor(value("dose"), mgPerMl);
  const measure = find("measure");
  if (measure) measure.textContent = ml === undefined ? "" : tt("powder.measure", { ml: formatNumber(ml, ml < 10 ? 2 : 1) });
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

function storedCalibration(): number | undefined {
  try {
    const stored = Number(localStorage.getItem(CALIBRATION_KEY));
    return stored > 1 && stored < 30 ? stored : undefined;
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

  const mg = value("amount");
  const out = find("amount-out");
  if (out) out.textContent = String(mg);
  const height = Number(root.dataset.discHeight);
  root.querySelectorAll<HTMLElement>("[data-pw-disc]").forEach((disc) => {
    const diameter = discDiameterMm(mg, Number(disc.dataset.density), height) * scale;
    disc.style.width = `${diameter.toFixed(1)}px`;
    disc.style.height = `${diameter.toFixed(1)}px`;
  });
  const each = find("each");
  if (each) each.textContent = (each.dataset.template ?? "").replace("{mg}", String(mg));
  find("calibrated")?.toggleAttribute("hidden", pxPerMm === undefined);
}

function calibrate(): void {
  const slider = find<HTMLInputElement>("calibrate");
  if (!slider) return;
  pxPerMm = Number(slider.value) / Number(root.dataset.cardHeight);
  try {
    localStorage.setItem(CALIBRATION_KEY, pxPerMm.toFixed(3));
  } catch {
    // Blocked storage: the calibration lasts for this page.
  }
  updateSize();
}

export function initPowder(): void {
  if (initialised) return;
  const element = document.querySelector<HTMLElement>("[data-powder]");
  if (!element) return;
  initialised = true;
  root = element;
  initTabs(root);

  // Start on the coins of the visitor's currency when the time zone says Switzerland.
  const coin = find<HTMLSelectElement>("coin");
  if (coin) {
    let swiss = false;
    try {
      swiss = Intl.DateTimeFormat().resolvedOptions().timeZone === "Europe/Zurich";
    } catch {
      swiss = false;
    }
    const first = coin.querySelector<HTMLOptionElement>(`option[data-currency="${swiss ? "CHF" : "EUR"}"]`);
    if (first) coin.value = first.value;
  }
  coin?.addEventListener("change", updateScale);
  find("reading")?.addEventListener("input", updateScale);
  for (const name of ["total", "liquid", "dose", "name"]) find(name)?.addEventListener("input", updateVolume);

  pxPerMm = storedCalibration();
  const slider = find<HTMLInputElement>("calibrate");
  if (slider && pxPerMm) slider.value = String(Math.round(pxPerMm * Number(root.dataset.cardHeight)));
  slider?.addEventListener("input", calibrate);
  find("amount")?.addEventListener("input", updateSize);
  updateSize();
}
