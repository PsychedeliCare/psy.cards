/**
 * Dried ↔ fresh mushroom converter, psilocybin equivalent and strain potency
 * comparison. Arithmetic lives in lib/tools/mushrooms.ts; constants are read
 * from the page's data-constants attribute (from tools.json).
 */
import type { ToolSubstance } from "../../data/tools-data";
import { lockState, onLogChange, readAllRecords } from "../../lib/private-store";
import {
  driedToFresh,
  freshToDried,
  mushroomDoseBands,
  psilocybinEquivalent,
  type DryFractionRange,
  type MushroomDoseBand,
  type StrainPotency,
} from "../../lib/tools/mushrooms";
import { formatNumber, substanceMap, tt } from "./shared";

type StrainEntry = StrainPotency & {
  id: string;
  highVariance?: boolean;
};

type Constants = {
  dryFraction: DryFractionRange;
  strains: StrainEntry[];
};

let initialised = false;
let root: HTMLElement;
let constants: Constants;
let substances = new Map<string, ToolSubstance>();
let activeSource: "dried" | "fresh" = "dried";
let latestMushrooms: { amount: number } | undefined;

const find = <T extends HTMLElement>(name: string) => root.querySelector<T>(`[data-mush-${name}]`);
const numValue = (input: HTMLInputElement | null): number => Number((input?.value ?? "").replace(",", "."));
const roundClean = (value: number) => Math.round(value * 100) / 100;

function formatAmount(value: number): string {
  if (value >= 100) return formatNumber(value, 0);
  if (value >= 10) return formatNumber(value, 1);
  return formatNumber(value, 2);
}

function bandLabel(band: MushroomDoseBand): string {
  return tt(`mushrooms.doseBands.${band}`);
}

function syncStrainButtons(id: string): void {
  root.querySelectorAll<HTMLButtonElement>("[data-mush-strain-pick]").forEach((button) => {
    const active = button.dataset.mushStrainPick === id;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  });
}

function syncPresetButtons(dried: number | undefined): void {
  root.querySelectorAll<HTMLButtonElement>("[data-mush-preset]").forEach((button) => {
    const target = Number(button.dataset.mushPreset);
    button.classList.toggle("is-active", dried !== undefined && Math.abs(dried - target) < 0.005);
  });
}

function update(): void {
  const driedInput = find<HTMLInputElement>("dried");
  const freshInput = find<HTMLInputElement>("fresh");
  const strainSelect = find<HTMLSelectElement>("strain");
  const invalid = find("invalid");
  const result = find("result");
  const psilocybinNode = find("psilocybin");
  const equivWrap = find("equiv-wrap");
  const equivNode = find("equiv");
  const bandNode = find("band");
  const waterNode = find("water-range");
  const varianceNode = find("variance");
  if (!driedInput || !freshInput || !strainSelect || !result) return;

  const strain = constants.strains.find((item) => item.id === strainSelect.value) ?? constants.strains[0]!;
  syncStrainButtons(strain.id);

  let driedG: number | undefined;
  let waterMessage = "";

  if (activeSource === "dried") {
    const raw = numValue(driedInput);
    const freshRange = driedToFresh(raw, constants.dryFraction);
    if (freshRange) {
      driedG = raw;
      freshInput.value = String(roundClean(freshRange.typical));
      waterMessage = tt("mushrooms.waterRangeFresh", {
        low: formatAmount(freshRange.low),
        high: formatAmount(freshRange.high),
      });
    } else {
      freshInput.value = "";
    }
  } else {
    const raw = numValue(freshInput);
    const driedRange = freshToDried(raw, constants.dryFraction);
    if (driedRange) {
      driedG = driedRange.typical;
      driedInput.value = String(roundClean(driedRange.typical));
      waterMessage = tt("mushrooms.waterRangeDried", {
        low: formatAmount(driedRange.low),
        high: formatAmount(driedRange.high),
      });
    } else {
      driedInput.value = "";
    }
  }

  syncPresetButtons(driedG);

  const equiv = driedG !== undefined ? psilocybinEquivalent(driedG, strain) : undefined;
  result.hidden = !equiv;
  if (invalid) invalid.hidden = Boolean(equiv);
  if (waterNode) {
    waterNode.hidden = !waterMessage;
    waterNode.textContent = waterMessage;
  }
  if (!equiv) return;

  if (psilocybinNode) {
    psilocybinNode.textContent = tt("mushrooms.psilocybinValue", {
      low: formatAmount(equiv.psilocybinMg.low),
      high: formatAmount(equiv.psilocybinMg.high),
    });
  }

  const isBaseline = strain.multiplier.low === 1 && strain.multiplier.high === 1;
  if (equivWrap && equivNode) {
    equivWrap.hidden = isBaseline;
    if (!isBaseline) {
      equivNode.textContent = tt("mushrooms.cubensisEquivValue", {
        low: formatAmount(equiv.cubensisEquivG.low),
        high: formatAmount(equiv.cubensisEquivG.high),
      });
    }
  }

  if (bandNode) {
    const bands = mushroomDoseBands(equiv.cubensisEquivG.low, equiv.cubensisEquivG.high, substances.get("mushrooms")?.levels);
    bandNode.textContent =
      bands.low === bands.high
        ? bandLabel(bands.low)
        : tt("mushrooms.doseBandRange", { from: bandLabel(bands.low), to: bandLabel(bands.high) });
    bandNode.classList.toggle("tl-chip--warn", bands.high === "strong");
  }

  if (varianceNode) varianceNode.hidden = !strain.highVariance;
}

async function refreshLogPrefill(): Promise<void> {
  const button = find("log");
  if (!button) return;
  if ((await lockState()) === "locked") {
    latestMushrooms = undefined;
    button.hidden = true;
    return;
  }
  const { intakes } = await readAllRecords();
  const hit = intakes
    .filter((intake) => intake.substance === "mushrooms" && intake.amount && intake.amount > 0)
    .sort((a, b) => b.at - a.at)[0];
  latestMushrooms = hit?.amount ? { amount: hit.amount } : undefined;
  button.hidden = !latestMushrooms;
}

function readHash(): void {
  const hash = location.hash.slice(1);
  if (!hash) return;
  const params = new URLSearchParams(hash);
  const strainId = params.get("strain");
  const select = find<HTMLSelectElement>("strain");
  if (strainId && select && constants.strains.some((item) => item.id === strainId)) {
    select.value = strainId;
  }
  const dried = Number(params.get("dried"));
  const fresh = Number(params.get("fresh"));
  const driedInput = find<HTMLInputElement>("dried");
  const freshInput = find<HTMLInputElement>("fresh");
  if (Number.isFinite(dried) && dried > 0 && driedInput) {
    activeSource = "dried";
    driedInput.value = String(dried);
  } else if (Number.isFinite(fresh) && fresh > 0 && freshInput) {
    activeSource = "fresh";
    freshInput.value = String(fresh);
  }
}

export function initMushrooms(): void {
  if (initialised) return;
  const element = document.querySelector<HTMLElement>("[data-mushrooms]");
  if (!element) return;
  initialised = true;
  root = element;
  constants = JSON.parse(root.dataset.constants ?? "{}") as Constants;

  const driedInput = find<HTMLInputElement>("dried");
  const freshInput = find<HTMLInputElement>("fresh");
  const strainSelect = find<HTMLSelectElement>("strain");

  driedInput?.addEventListener("input", () => {
    activeSource = "dried";
    update();
  });
  freshInput?.addEventListener("input", () => {
    activeSource = "fresh";
    update();
  });
  strainSelect?.addEventListener("change", update);

  root.querySelectorAll<HTMLButtonElement>("[data-mush-preset]").forEach((button) => {
    button.addEventListener("click", () => {
      if (!driedInput) return;
      activeSource = "dried";
      driedInput.value = button.dataset.mushPreset ?? "2";
      update();
    });
  });

  root.querySelectorAll<HTMLButtonElement>("[data-mush-strain-pick]").forEach((button) => {
    button.addEventListener("click", () => {
      if (!strainSelect || !button.dataset.mushStrainPick) return;
      strainSelect.value = button.dataset.mushStrainPick;
      update();
    });
  });

  find("log")?.addEventListener("click", () => {
    if (!latestMushrooms || !driedInput) return;
    activeSource = "dried";
    driedInput.value = String(roundClean(latestMushrooms.amount));
    update();
  });

  readHash();
  window.addEventListener("hashchange", () => {
    readHash();
    update();
  });
  update();

  void substanceMap().then((map) => {
    substances = map;
    update();
  });
  void refreshLogPrefill();
  onLogChange(() => void refreshLogPrefill());
}
