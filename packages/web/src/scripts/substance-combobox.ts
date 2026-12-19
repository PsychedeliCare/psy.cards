/**
 * Client-side controller for <SubstanceCombobox> (built on @ui-sdk/web).
 * Supports dynamic option updates, programmatic value setting, category color
 * dots, and syncing a hidden <input> so FormData works seamlessly.
 */
import "./ui-sdk.ts";
import { onUiValueChange, syncHiddenInput, type UiControlElement } from "./ui-sdk.ts";

export type ComboboxOptionData = {
  value: string;
  label: string;
  group?: string;
  subtitle?: string;
  keywords?: string[];
};

const initialised = new WeakSet<HTMLElement>();

function updateDot(root: HTMLElement, group?: string): void {
  const dot = root.querySelector<HTMLElement>("[data-psy-cb-dot]");
  if (!dot) return;
  for (const cls of [...dot.classList]) {
    if (cls.startsWith("group-")) dot.classList.remove(cls);
  }
  if (group) {
    dot.classList.add(`group-${group}`);
    dot.hidden = false;
  } else {
    dot.hidden = true;
  }
}

function findItem(root: HTMLElement, value: string): HTMLElement | null {
  if (!value) return null;
  return root.querySelector<HTMLElement>(`ui-combobox-item[value="${CSS.escape(value)}"]`);
}

function applyVisualSelection(root: HTMLElement, value: string): void {
  const item = findItem(root, value);
  const group = item?.dataset.group;
  updateDot(root, group);
  root.dataset.value = value;
  const input = root.querySelector<HTMLInputElement>(".psy-cb__input");
  const label = item?.getAttribute("label") ?? item?.querySelector("ui-combobox-item-text")?.childNodes[0]?.textContent?.trim() ?? "";
  if (input && document.activeElement !== input) {
    input.value = label;
  } else if (input && value && label) {
    input.value = label;
  }
}

export function setSubstanceComboboxValue(root: Element | null, value: string, emit = false): void {
  if (!(root instanceof HTMLElement)) return;
  const cb = root as UiControlElement;
  const hidden = root.querySelector<HTMLInputElement>("[data-psy-cb-hidden]");
  const item = findItem(root, value);
  const label = item?.getAttribute("label") ?? "";
  if (cb.api?.setValue) {
    cb.api.setValue(value || null, { reason: "programmatic" });
  } else {
    cb.value = value || null;
  }
  if (value) root.setAttribute("default-value", value);
  else root.removeAttribute("default-value");
  const input = root.querySelector<HTMLInputElement>(".psy-cb__input");
  if (input) input.value = label;
  updateDot(root, item?.dataset.group);
  root.dataset.value = value;
  syncHiddenInput(hidden, value, emit);
}

export function setSubstanceComboboxOptions(
  root: Element | null,
  options: ComboboxOptionData[],
  selectedValue?: string,
): void {
  if (!(root instanceof HTMLElement)) return;
  const list = root.querySelector("ui-combobox-list");
  if (!list) return;
  const checkSvg =
    '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3.5 8.5 3 3 6-7"></path></svg>';
  const frag = document.createDocumentFragment();
  for (const opt of options) {
    const item = document.createElement("ui-combobox-item");
    item.setAttribute("value", opt.value);
    item.setAttribute("label", opt.label);
    if (opt.keywords?.length) item.setAttribute("keywords", opt.keywords.join(","));
    if (opt.group) {
      item.classList.add(`group-${opt.group}`);
      item.dataset.group = opt.group;
      const iconWrap = document.createElement("ui-combobox-item-icon");
      const dot = document.createElement("span");
      dot.className = `psy-cb__dot group-${opt.group}`;
      dot.style.marginLeft = "0";
      dot.setAttribute("aria-hidden", "true");
      iconWrap.append(dot);
      item.append(iconWrap);
    }
    const textWrap = document.createElement("ui-combobox-item-text");
    textWrap.textContent = opt.label;
    if (opt.subtitle) {
      const sub = document.createElement("span");
      sub.className = "psy-cb__item-sub";
      sub.textContent = opt.subtitle;
      textWrap.append(sub);
    }
    const ind = document.createElement("ui-combobox-item-indicator");
    ind.innerHTML = checkSvg;
    item.append(textWrap, ind);
    frag.append(item);
  }
  list.replaceChildren(frag);
  if (selectedValue !== undefined) {
    setSubstanceComboboxValue(root, selectedValue, false);
  } else {
    const current = root.dataset.value ?? "";
    applyVisualSelection(root, current);
  }
}

export function initSubstanceCombobox(root: HTMLElement): void {
  if (initialised.has(root)) return;
  initialised.add(root);

  const hidden = root.querySelector<HTMLInputElement>("[data-psy-cb-hidden]");
  const input = root.querySelector<HTMLInputElement>(".psy-cb__input");
  const triggerBtn = root.querySelector<HTMLButtonElement>(".psy-cb__trigger");

  const initialVal = hidden?.value ?? root.dataset.value ?? "";
  if (initialVal) {
    applyVisualSelection(root, initialVal);
  }

  onUiValueChange(root, (detail) => {
    const next = detail.value ?? "";
    const allowEmpty = root.dataset.allowEmpty !== "false";
    if (!next && !allowEmpty) {
      // Keep visual state aligned while user clears to search.
      updateDot(root, undefined);
      return;
    }
    const item = findItem(root, next);
    updateDot(root, item?.dataset.group);
    root.dataset.value = next;
    syncHiddenInput(hidden, next, true);
    root.dispatchEvent(new CustomEvent("psy:combobox-change", { detail: { value: next }, bubbles: true }));
  });

  // Select text on click/focus so typing immediately filters without having to delete first.
  input?.addEventListener("focus", () => {
    queueMicrotask(() => input.select());
  });
  input?.addEventListener("click", () => {
    const cb = root as UiControlElement;
    if (!cb.hasAttribute("data-open")) {
      triggerBtn?.click();
    }
  });
}

export function initSubstanceComboboxes(container: ParentNode = document): void {
  container.querySelectorAll<HTMLElement>("[data-psy-combobox]").forEach(initSubstanceCombobox);
}
