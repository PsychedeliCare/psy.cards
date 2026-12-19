/**
 * Client-side controller for <UiSelect> (built on @ui-sdk/web).
 * Syncs a hidden <input> so FormData and imperative scripts share one contract.
 */
import "./ui-sdk.ts";
import { onUiValueChange, syncHiddenInput, type UiControlElement } from "./ui-sdk.ts";

export type UiSelectOptionData = {
  value: string;
  label: string;
  disabled?: boolean;
};

const initialised = new WeakSet<HTMLElement>();

function findItem(root: HTMLElement, value: string): HTMLElement | null {
  if (!value) return null;
  return root.querySelector<HTMLElement>(`ui-select-item[value="${CSS.escape(value)}"]`);
}

export function getUiSelectValue(root: Element | null): string {
  if (!(root instanceof HTMLElement)) return "";
  const hidden = root.querySelector<HTMLInputElement>("[data-psy-sel-hidden]");
  return hidden?.value ?? root.dataset.value ?? (root as UiControlElement).value ?? "";
}

export function getUiSelectItem(root: Element | null, value?: string): HTMLElement | null {
  if (!(root instanceof HTMLElement)) return null;
  return findItem(root, value ?? getUiSelectValue(root));
}

export function setUiSelectValue(root: Element | null, value: string, emit = false): void {
  if (!(root instanceof HTMLElement)) return;
  const sel = root as UiControlElement;
  const hidden = root.querySelector<HTMLInputElement>("[data-psy-sel-hidden]");
  const item = findItem(root, value);
  if (sel.api?.setValue) {
    sel.api.setValue(value || null, { reason: "programmatic" });
  } else {
    sel.value = value || null;
  }
  root.dataset.value = value;
  const valNode = root.querySelector("ui-select-value");
  if (valNode && item) {
    valNode.textContent = item.getAttribute("label") ?? item.textContent?.trim() ?? value;
  }
  syncHiddenInput(hidden, value, emit);
}

export function setUiSelectOptions(
  root: Element | null,
  options: UiSelectOptionData[],
  selectedValue?: string,
): void {
  if (!(root instanceof HTMLElement)) return;
  const content = root.querySelector("ui-select-content");
  if (!content) return;
  const checkSvg =
    '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3.5 8.5 3 3 6-7"></path></svg>';
  const frag = document.createDocumentFragment();
  for (const opt of options) {
    const item = document.createElement("ui-select-item");
    item.setAttribute("value", opt.value);
    item.setAttribute("label", opt.label);
    if (opt.disabled) item.setAttribute("disabled", "");
    item.append(document.createTextNode(opt.label));
    const ind = document.createElement("ui-select-item-indicator");
    ind.innerHTML = checkSvg;
    item.append(ind);
    frag.append(item);
  }
  content.replaceChildren(frag);
  if (selectedValue !== undefined) {
    setUiSelectValue(root, selectedValue, false);
  }
}

export function initUiSelect(root: HTMLElement): void {
  if (initialised.has(root)) return;
  initialised.add(root);

  const hidden = root.querySelector<HTMLInputElement>("[data-psy-sel-hidden]");
  onUiValueChange(root, (detail) => {
    const next = detail.value ?? "";
    root.dataset.value = next;
    syncHiddenInput(hidden, next, true);
    root.dispatchEvent(new CustomEvent("psy:select-change", { detail: { value: next }, bubbles: true }));
  });
}

export function initUiSelects(container: ParentNode = document): void {
  container.querySelectorAll<HTMLElement>("[data-psy-select]").forEach(initUiSelect);
}
