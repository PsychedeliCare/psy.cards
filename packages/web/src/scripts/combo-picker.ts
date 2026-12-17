/**
 * Substance picker of the combo chart, opened from the "+" at the end of the
 * header row and column: a search field over a checklist. Ticking adds a
 * substance to the chart, unticking hides it, "All" shows every one.
 * It looks like the search palette and shares its styles (search-palette.css).
 */

import Fuse from "fuse.js";
import { getUiString } from "../i18n/client";
import type { GroupName } from "../data/config";
import { lockPageScroll, unlockPageScroll } from "./scroll-lock.ts";

export type PickerSubstance = {
  key: string;
  label: string;
  group: GroupName;
  common: boolean;
  unreviewed: boolean;
  aliases: string[];
};

type PickerOptions = {
  substances: PickerSubstance[];
  isVisible: (key: string) => boolean;
  toggle: (key: string, visible: boolean) => void;
  /** Show every substance, or go back to the most common ones. */
  toggleAll: (all: boolean) => void;
};

type Row = { key: string | null; element: HTMLElement };

const SEARCH_ICON =
  "M10.75 4a6.75 6.75 0 1 0 4.16 12.06l3.52 3.51 1.41-1.41-3.51-3.52A6.75 6.75 0 0 0 10.75 4Zm0 2a4.75 4.75 0 1 1 0 9.5 4.75 4.75 0 0 1 0-9.5Z";
const CLOSE_ICON =
  "M18.3 5.71 12 12.01l-6.3-6.3-1.41 1.41L10.59 13.4l-6.3 6.3 1.41 1.41 6.3-6.3 6.3 6.3 1.41-1.41-6.3-6.3 6.3-6.3z";
const CHECK_ICON = "M9.55 18.2 3.7 12.35l1.43-1.42 4.42 4.42 9.32-9.32 1.43 1.42z";

function createElement<K extends keyof HTMLElementTagNameMap>(
  tagName: K,
  className: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tagName);
  element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function createIcon(path: string): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const shape = document.createElementNS("http://www.w3.org/2000/svg", "path");
  shape.setAttribute("d", path);
  svg.appendChild(shape);
  return svg;
}

export function createComboPicker(options: PickerOptions): (trigger: HTMLElement) => void {
  const { substances, isVisible, toggle, toggleAll } = options;
  const byKey = new Map(substances.map((substance) => [substance.key, substance]));
  const fuse = new Fuse(substances, {
    ignoreLocation: true,
    threshold: 0.3,
    keys: [
      { name: "label", weight: 0.6 },
      { name: "aliases", weight: 0.4 },
    ],
  });

  const title = getUiString("comboTable.addSubstances", "Add substances");
  const closeLabel = getUiString("search.close", "Close");
  const overlay = createElement("div", "search-palette combo-picker");
  overlay.dataset.open = "false";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", title);

  const backdrop = createElement("button", "search-palette__backdrop");
  backdrop.type = "button";
  backdrop.tabIndex = -1;
  backdrop.setAttribute("aria-label", closeLabel);

  const panel = createElement("div", "search-palette__panel");
  const form = createElement("form", "search-palette__form");
  const icon = createElement("span", "search-palette__search-icon");
  icon.appendChild(createIcon(SEARCH_ICON));
  const input = createElement("input", "search-palette__input");
  input.type = "search";
  input.autocomplete = "off";
  input.spellcheck = false;
  input.placeholder = getUiString("comboTable.pickerPlaceholder", "Search substances…");
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-label", title);
  input.setAttribute("aria-expanded", "true");
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-controls", "combo-picker-list");
  const close = createElement("button", "search-palette__close");
  close.type = "button";
  close.setAttribute("aria-label", closeLabel);
  close.appendChild(createIcon(CLOSE_ICON));
  form.append(icon, input, close);

  const list = createElement("div", "search-palette__results");
  list.id = "combo-picker-list";
  list.setAttribute("role", "listbox");
  list.setAttribute("aria-multiselectable", "true");
  list.setAttribute("aria-label", title);

  const footer = createElement("div", "combo-picker__footer");
  const count = createElement("span", "combo-picker__count");
  count.setAttribute("role", "status");
  const done = createElement(
    "button",
    "combo-picker__done",
    getUiString("comboTable.pickerDone", "Done")
  );
  done.type = "button";
  footer.append(count, done);

  panel.append(form, list, footer);
  overlay.append(backdrop, panel);
  document.body.appendChild(overlay);

  let order: PickerSubstance[] = [];
  let rows: Row[] = [];
  let activeIndex = 0;
  let opener: HTMLElement | null = null;

  const isOpen = () => overlay.dataset.open === "true";

  const syncChecks = () => {
    const shown = substances.filter(({ key }) => isVisible(key)).length;
    for (const { key, element } of rows) {
      const checked = key === null ? shown === substances.length : isVisible(key);
      element.setAttribute("aria-selected", String(checked));
    }
    count.textContent = `${shown} / ${substances.length}`;
  };

  const setActive = (index: number, scroll = true) => {
    if (!rows.length) {
      input.removeAttribute("aria-activedescendant");
      return;
    }
    activeIndex = (index + rows.length) % rows.length;
    rows.forEach(({ element }, rowIndex) =>
      element.classList.toggle("is-active", rowIndex === activeIndex)
    );
    const { element } = rows[activeIndex]!;
    input.setAttribute("aria-activedescendant", element.id);
    if (scroll) element.scrollIntoView({ block: "nearest" });
  };

  const choose = (index: number) => {
    const row = rows[index];
    if (!row) return;
    const visible = row.element.getAttribute("aria-selected") !== "true";
    if (row.key === null) toggleAll(visible);
    else toggle(row.key, visible);
    syncChecks();
  };

  const createRow = (substance: PickerSubstance | null, index: number): Row => {
    const element = createElement("div", "search-palette__result combo-picker__row");
    element.id = `combo-picker-row-${index}`;
    element.setAttribute("role", "option");

    const check = createElement("span", "combo-picker__check");
    check.setAttribute("aria-hidden", "true");
    check.appendChild(createIcon(CHECK_ICON));
    const name = createElement(
      "span",
      "search-palette__result-name",
      substance?.label ?? getUiString("comboTable.pickerAll", "All substances")
    );
    element.append(check, name);

    if (substance) {
      element.classList.add(`group-${substance.group}`);
      const borders = createElement("span", "search-palette__result-borders");
      borders.setAttribute("aria-hidden", "true");
      borders.appendChild(createElement("span", "search-palette__result-border"));
      element.prepend(borders);
      if (substance.unreviewed) {
        element.dataset.unreviewed = "true";
        element.appendChild(
          createElement(
            "span",
            "search-review-badge",
            getUiString("review.badgeShort", "Not peer-reviewed")
          )
        );
      }
    } else {
      element.classList.add("combo-picker__row--all");
    }

    element.addEventListener("pointermove", () => setActive(index, false));
    element.addEventListener("click", () => choose(index));
    return { key: substance?.key ?? null, element };
  };

  const render = () => {
    const query = input.value.trim();
    const matches = query ? fuse.search(query).map((result) => result.item) : order;
    const entries = query ? matches : [null, ...matches];
    rows = entries.map(createRow);
    if (rows.length) {
      list.replaceChildren(...rows.map((row) => row.element));
    } else {
      list.replaceChildren(
        createElement("p", "search-palette__empty", getUiString("search.empty", "No results found."))
      );
    }
    list.scrollTop = 0;
    syncChecks();
    setActive(0);
  };

  const hide = () => {
    if (!isOpen()) return;
    overlay.dataset.open = "false";
    unlockPageScroll();
    opener?.focus({ preventScroll: true });
    opener = null;
  };

  const open = (trigger: HTMLElement) => {
    if (isOpen()) return;
    opener = trigger;
    // What can be added comes first. The order holds while the picker is
    // open, so nothing moves away under the pointer.
    order = [...byKey.values()].sort(
      (a, b) =>
        Number(isVisible(a.key)) - Number(isVisible(b.key)) ||
        a.label.localeCompare(b.label, document.documentElement.lang, { numeric: true })
    );
    lockPageScroll();
    overlay.dataset.open = "true";
    input.value = "";
    render();
    // In the same task as the tap, so phones bring up the keyboard.
    input.focus({ preventScroll: true });
  };

  // Pressing a row must not take the focus (and the phone keyboard) away.
  list.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse") event.preventDefault();
  });
  backdrop.addEventListener("click", hide);
  close.addEventListener("click", hide);
  done.addEventListener("click", hide);
  input.addEventListener("input", render);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    choose(activeIndex);
  });

  // In the capture phase: the search palette and the card modal listen on the
  // document too, and must not react to keys meant for the picker.
  window.addEventListener(
    "keydown",
    (event) => {
      if (!isOpen()) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "f") {
        hide();
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        hide();
      } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        setActive(activeIndex + (event.key === "ArrowDown" ? 1 : -1));
      } else if (event.key === "Tab") {
        const stops = [input, close, done].filter((element) => element.getClientRects().length);
        const at = stops.indexOf(document.activeElement as HTMLInputElement);
        event.preventDefault();
        stops[(at + (event.shiftKey ? -1 : 1) + stops.length) % stops.length]?.focus();
      }
    },
    true
  );

  return open;
}
