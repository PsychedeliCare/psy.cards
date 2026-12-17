import {
  clearProfile,
  fromDisplayWeight,
  getProfile,
  MAX_WEIGHT_KG,
  MIN_WEIGHT_KG,
  onProfileChange,
  setProfile,
  toDisplayWeight,
  type BodyProfile,
  type Sex,
} from "./body-profile";
import { getUiString } from "../i18n/client";

const DEFAULT_KG = 70;
const CARD = "[data-body-card]";
const TRIGGER = "[data-body-trigger]";

let initialised = false;

function renderCard(card: HTMLElement, profile: BodyProfile): void {
  const selected = profile.sex;
  const sexButtons = [...card.querySelectorAll<HTMLButtonElement>("[data-body-sex]")];
  sexButtons.forEach((button, index) => {
    const on = button.dataset.bodySex === selected;
    button.setAttribute("aria-checked", String(on));
    button.tabIndex = on || (!selected && index === 0) ? 0 : -1;
  });

  const input = card.querySelector<HTMLInputElement>("[data-body-weight]");
  if (input) {
    if (document.activeElement !== input) {
      input.value = profile.weightKg ? String(toDisplayWeight(profile.weightKg, profile.unit)) : "";
    }
    input.min = String(toDisplayWeight(MIN_WEIGHT_KG, profile.unit));
    input.max = String(toDisplayWeight(MAX_WEIGHT_KG, profile.unit));
  }

  const unitButton = card.querySelector<HTMLButtonElement>("[data-body-unit]");
  if (unitButton) {
    unitButton.textContent = profile.unit;
    unitButton.setAttribute("aria-label", `${getUiString("body.weight", "Weight")}: ${profile.unit}`);
  }
  const unitLabel = card.querySelector<HTMLElement>("[data-body-unit-label]");
  if (unitLabel) unitLabel.textContent = profile.unit;

  const remember = card.querySelector<HTMLButtonElement>("[data-body-remember]");
  if (remember) remember.setAttribute("aria-checked", String(profile.remember));

  const clearBtn = card.querySelector<HTMLButtonElement>("[data-body-clear]");
  const hasAny = Boolean(profile.sex || profile.weightKg);
  if (clearBtn) clearBtn.hidden = !hasAny;

  card.toggleAttribute("data-complete", Boolean(profile.sex && profile.weightKg));
}

function renderTriggers(profile: BodyProfile, root: ParentNode = document): void {
  const configured = Boolean(profile.sex || profile.weightKg);
  const sexMark = profile.sex === "male" ? "♂" : profile.sex === "female" ? "♀" : "";
  const weightText = profile.weightKg ? `${toDisplayWeight(profile.weightKg, profile.unit)} ${profile.unit}` : "";
  const summary = [sexMark, weightText].filter(Boolean).join(" ");
  const titleBase = getUiString("body.title", "Your body");
  const tooltip = summary ? `${titleBase}: ${summary}` : getUiString("body.show", "Personalise doses");

  root.querySelectorAll<HTMLButtonElement>(TRIGGER).forEach((button) => {
    button.toggleAttribute("data-configured", configured);
    button.title = tooltip;
    button.setAttribute("aria-label", tooltip);
  });
}

function renderAll(profile = getProfile(), root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>(CARD).forEach((card) => renderCard(card, profile));
  renderTriggers(profile, root);
}

function commitInput(input: HTMLInputElement): void {
  const profile = getProfile();
  const raw = input.value.trim();
  if (!raw) {
    if (profile.weightKg) setProfile({ weightKg: undefined });
    return;
  }
  const kg = fromDisplayWeight(Number(raw), profile.unit);
  if (Number.isFinite(kg) && kg >= MIN_WEIGHT_KG && kg <= MAX_WEIGHT_KG) {
    setProfile({ weightKg: Math.round(kg * 10) / 10 });
  } else {
    renderAll(profile);
  }
}

function stepWeight(delta: number): void {
  const profile = getProfile();
  const display = profile.weightKg
    ? toDisplayWeight(profile.weightKg, profile.unit)
    : toDisplayWeight(DEFAULT_KG, profile.unit) - delta;
  const kg = fromDisplayWeight(display + delta, profile.unit);
  setProfile({ weightKg: Math.min(MAX_WEIGHT_KG, Math.max(MIN_WEIGHT_KG, Math.round(kg * 10) / 10)) });
}

export function initBodyDock(): void {
  if (initialised) return;
  initialised = true;

  // Press-and-hold repeat for weight steppers.
  let repeatTimer: number | undefined;
  const stopRepeat = () => {
    if (repeatTimer !== undefined) {
      window.clearTimeout(repeatTimer);
      repeatTimer = undefined;
    }
  };

  document.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    const target = event.target instanceof Element ? event.target : null;
    const stepBtn = target?.closest<HTMLButtonElement>(`${CARD} [data-body-step]`);
    if (!stepBtn) return;
    const delta = Number(stepBtn.dataset.bodyStep);
    if (!Number.isFinite(delta)) return;
    stopRepeat();
    const repeat = (delay: number) => {
      repeatTimer = window.setTimeout(() => {
        stepWeight(delta);
        repeat(Math.max(40, delay * 0.8));
      }, delay);
    };
    repeat(420);
  });

  document.addEventListener("pointerup", stopRepeat);
  document.addEventListener("pointercancel", stopRepeat);

  document.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;

    const sexBtn = target.closest<HTMLButtonElement>(`${CARD} [data-body-sex]`);
    if (sexBtn) {
      const sex = sexBtn.dataset.bodySex as Sex;
      setProfile({ sex: getProfile().sex === sex ? undefined : sex });
      return;
    }

    const stepBtn = target.closest<HTMLButtonElement>(`${CARD} [data-body-step]`);
    if (stepBtn) {
      const delta = Number(stepBtn.dataset.bodyStep);
      if (Number.isFinite(delta)) stepWeight(delta);
      return;
    }

    if (target.closest(`${CARD} [data-body-unit]`)) {
      const profile = getProfile();
      setProfile({ unit: profile.unit === "kg" ? "lb" : "kg" });
      return;
    }

    if (target.closest(`${CARD} [data-body-remember]`)) {
      setProfile({ remember: !getProfile().remember });
      return;
    }

    if (target.closest(`${CARD} [data-body-clear]`)) {
      clearProfile();
    }
  });

  document.addEventListener("keydown", (event) => {
    const target = event.target instanceof HTMLElement ? event.target : null;
    if (!target) return;

    if (target.matches(`${CARD} [data-body-sex]`)) {
      if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
      const card = target.closest<HTMLElement>(CARD);
      if (!card) return;
      const buttons = [...card.querySelectorAll<HTMLButtonElement>("[data-body-sex]")];
      const index = buttons.indexOf(target as HTMLButtonElement);
      if (index === -1 || buttons.length < 2) return;
      event.preventDefault();
      const next = buttons[(index + 1) % buttons.length]!;
      setProfile({ sex: next.dataset.bodySex as Sex });
      next.focus();
      return;
    }

    if (target.matches(`${CARD} [data-body-weight]`) && event.key === "Enter") {
      commitInput(target as HTMLInputElement);
      target.blur();
    }
  });

  document.addEventListener("change", (event) => {
    const target = event.target;
    if (target instanceof HTMLInputElement && target.matches(`${CARD} [data-body-weight]`)) {
      commitInput(target);
    }
  });

  onProfileChange((profile) => renderAll(profile));
  renderAll();

  new MutationObserver((changes) => {
    let added = false;
    for (const change of changes) {
      for (const node of change.addedNodes) {
        if (!(node instanceof HTMLElement)) continue;
        if (node.matches(`${CARD}, ${TRIGGER}`) || node.querySelector(`${CARD}, ${TRIGGER}`)) {
          added = true;
          break;
        }
      }
      if (added) break;
    }
    if (added) renderAll();
  }).observe(document.body, { childList: true, subtree: true });
}
