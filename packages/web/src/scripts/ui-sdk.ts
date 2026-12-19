/**
 * Registers the @ui-sdk/web custom elements used across psy.cards and exports
 * small typed helpers for working with them alongside native form inputs.
 */
import "@ui-sdk/web/combobox";
import "@ui-sdk/web/select";
import "@ui-sdk/web/dialog";
import "@ui-sdk/web/tabs";
import "@ui-sdk/web/popover";
import "@ui-sdk/web/menu";

export type UiValueChangeDetail<T = string | null> = {
  value: T;
  reason?: string;
  event?: Event;
  source?: string;
};

export type UiOpenChangeDetail = {
  value: boolean;
  reason?: string;
  event?: Event;
  source?: string;
};

export type UiControlElement = HTMLElement & {
  value: string | null;
  open?: boolean;
  api?: {
    setValue?: (value: string | null, details?: { reason?: string }) => boolean;
    open?: (details?: { reason?: string }) => void;
    close?: (details?: { reason?: string }) => void;
    focus?: () => void;
  };
};

export function onUiValueChange(
  element: Element,
  handler: (detail: UiValueChangeDetail<string | null>, event: CustomEvent<UiValueChangeDetail<string | null>>) => void,
  signal?: AbortSignal,
): void {
  element.addEventListener(
    "valuechange",
    (event) => {
      if (!(event instanceof CustomEvent)) return;
      handler(event.detail as UiValueChangeDetail<string | null>, event as CustomEvent<UiValueChangeDetail<string | null>>);
    },
    { signal },
  );
}

export function onUiOpenChange(
  element: Element,
  handler: (detail: UiOpenChangeDetail, event: CustomEvent<UiOpenChangeDetail>) => void,
  signal?: AbortSignal,
): void {
  element.addEventListener(
    "openchange",
    (event) => {
      if (!(event instanceof CustomEvent)) return;
      handler(event.detail as UiOpenChangeDetail, event as CustomEvent<UiOpenChangeDetail>);
    },
    { signal },
  );
}

/**
 * Sets a hidden input's value and dispatches bubbling input/change events so
 * existing form listeners and `FormData` stay in sync with ui-sdk controls.
 */
export function syncHiddenInput(input: HTMLInputElement | null, value: string, emit = true): void {
  if (!input) return;
  const changed = input.value !== value;
  input.value = value;
  if (emit && changed) {
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }
}
