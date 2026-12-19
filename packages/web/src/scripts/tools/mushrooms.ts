/**
 * Dried ↔ fresh mushroom converter, psilocybin equivalent and strain potency
 * comparison. Safe to mount and unmount repeatedly inside the card modal.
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
import { getUiSelectValue, initUiSelects, setUiSelectValue } from "../ui-select";
import { formatNumber, substanceMap, tt } from "./shared";

type StrainEntry = StrainPotency & {
  id: string;
  highVariance?: boolean;
};

type Constants = {
  dryFraction: DryFractionRange;
  strains: StrainEntry[];
};

const mounted = new WeakMap<HTMLElement, () => void>();

export function initMushrooms(container: ParentNode = document): () => void {
  const root = container.querySelector<HTMLElement>("[data-mushrooms]");
  if (!root) return () => {};
  const existing = mounted.get(root);
  if (existing) return existing;

  const ac = new AbortController();
  const { signal } = ac;
  const constants = JSON.parse(root.dataset.constants ?? "{}") as Constants;
  let substances = new Map<string, ToolSubstance>();
  let activeSource: "dried" | "fresh" = "dried";
  let latestMushrooms: { amount: number } | undefined;

  initUiSelects(root);

  const find = <T extends HTMLElement>(name: string) => root.querySelector<T>(`[data-mush-${name}]`);
  const numValue = (input: HTMLInputElement | null): number => Number((input?.value ?? "").replace(",", "."));
  const roundClean = (value: number) => Math.round(value * 100) / 100;

  const formatAmount = (value: number): string => {
    if (value >= 100) return formatNumber(value, 0);
    if (value >= 10) return formatNumber(value, 1);
    return formatNumber(value, 2);
  };

  const bandLabel = (band: MushroomDoseBand): string => tt(`mushrooms.doseBands.${band}`);

  const syncStrainButtons = (id: string) => {
    root.querySelectorAll<HTMLButtonElement>("[data-mush-strain-pick]").forEach((button) => {
      const active = button.dataset.mushStrainPick === id;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
  };

  const syncPresetButtons = (dried: number | undefined) => {
    root.querySelectorAll<HTMLButtonElement>("[data-mush-preset]").forEach((button) => {
      const target = Number(button.dataset.mushPreset);
      button.classList.toggle("is-active", dried !== undefined && Math.abs(dried - target) < 0.005);
    });
  };

  const update = () => {
    const driedInput = find<HTMLInputElement>("dried");
    const freshInput = find<HTMLInputElement>("fresh");
    const strainSelect = find<HTMLElement>("strain");
    const invalid = find("invalid");
    const result = find("result");
    const psilocybinNode = find("psilocybin");
    const equivWrap = find("equiv-wrap");
    const equivNode = find("equiv");
    const bandNode = find("band");
    const waterNode = find("water-range");
    const varianceNode = find("variance");
    if (!driedInput || !freshInput || !strainSelect || !result) return;

    const currentStrain = getUiSelectValue(strainSelect);
    const strain = constants.strains.find((item) => item.id === currentStrain) ?? constants.strains[0]!;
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
  };

  const refreshLogPrefill = async () => {
    const button = find("log");
    if (!button) return;
    if ((await lockState()) === "locked") {
      latestMushrooms = undefined;
      button.hidden = true;
      return;
    }
    const { intakes } = await readAllRecords();
    if (signal.aborted) return;
    const hit = intakes
      .filter((intake) => intake.substance === "mushrooms" && intake.amount && intake.amount > 0)
      .sort((a, b) => b.at - a.at)[0];
    latestMushrooms = hit?.amount ? { amount: hit.amount } : undefined;
    button.hidden = !latestMushrooms;
  };

  const readHash = () => {
    const hash = location.hash.slice(1);
    if (!hash) return;
    const params = new URLSearchParams(hash);
    const strainId = params.get("strain");
    const select = find<HTMLElement>("strain");
    if (strainId && select && constants.strains.some((item) => item.id === strainId)) {
      setUiSelectValue(select, strainId, false);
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
  };

  const driedInput = find<HTMLInputElement>("dried");
  const freshInput = find<HTMLInputElement>("fresh");
  const strainSelect = find<HTMLElement>("strain");

  driedInput?.addEventListener("input", () => {
    activeSource = "dried";
    update();
  }, { signal });
  freshInput?.addEventListener("input", () => {
    activeSource = "fresh";
    update();
  }, { signal });
  strainSelect?.addEventListener("psy:select-change", update, { signal });

  root.querySelectorAll<HTMLButtonElement>("[data-mush-preset]").forEach((button) => {
    button.addEventListener("click", () => {
      if (!driedInput) return;
      activeSource = "dried";
      driedInput.value = button.dataset.mushPreset ?? "2";
      update();
    }, { signal });
  });

  root.querySelectorAll<HTMLButtonElement>("[data-mush-strain-pick]").forEach((button) => {
    button.addEventListener("click", () => {
      if (!strainSelect || !button.dataset.mushStrainPick) return;
      setUiSelectValue(strainSelect, button.dataset.mushStrainPick, false);
      update();
    }, { signal });
  });

  find("log")?.addEventListener("click", () => {
    if (!latestMushrooms || !driedInput) return;
    activeSource = "dried";
    driedInput.value = String(roundClean(latestMushrooms.amount));
    update();
  }, { signal });

  readHash();
  window.addEventListener("hashchange", () => {
    readHash();
    update();
  }, { signal });
  update();

  void substanceMap().then((map) => {
    if (signal.aborted) return;
    substances = map;
    update();
  });
  void refreshLogPrefill();
  const stopLog = onLogChange(() => void refreshLogPrefill());

  const cleanup = () => {
    ac.abort();
    stopLog?.();
    mounted.delete(root);
  };
  mounted.set(root, cleanup);
  return cleanup;
}
