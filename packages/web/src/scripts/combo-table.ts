import { initComboTooltips } from "./combo-tooltips";
import { createComboPicker, type PickerSubstance } from "./combo-picker";
import { prefetchCombosPack } from "../lib/data-client";

type CellIndex = Map<string, Set<HTMLElement>>;

const UNREVIEWED_STORAGE_KEY = "psy-show-unreviewed";
const SUBSTANCES_STORAGE_KEY = "psy-combo-substances";
const MEDICATION_KEYS = new Set(["maois", "ssris"]);
/** Up to this many substances, cells get a larger minimum width. */
const ROOMY_MAX = 12;
const LEAVE_MS = 150;

function readShowUnreviewedPreference(): boolean {
  try {
    return window.localStorage.getItem(UNREVIEWED_STORAGE_KEY) !== "false";
  } catch {
    return true;
  }
}

function writeShowUnreviewedPreference(visible: boolean): void {
  try {
    window.localStorage.setItem(UNREVIEWED_STORAGE_KEY, visible ? "true" : "false");
  } catch {
    // Ignore storage errors (private mode / blocked storage).
  }
}

function readSubstances(wrap: HTMLElement): PickerSubstance[] {
  const data = wrap.querySelector<HTMLScriptElement>("[data-combo-substances]");
  try {
    return JSON.parse(data?.textContent ?? "[]") as PickerSubstance[];
  } catch {
    return [];
  }
}

/** The visitor's own selection: "all", a list of keys, or null for the default. */
function readStoredSubstances(): "all" | string[] | null {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(SUBSTANCES_STORAGE_KEY) ?? "null");
    if (value === "all") return value;
    return Array.isArray(value) ? value.filter((key) => typeof key === "string") : null;
  } catch {
    return null;
  }
}

function writeStoredSubstances(value: "all" | string[] | null): void {
  try {
    if (value === null) window.localStorage.removeItem(SUBSTANCES_STORAGE_KEY);
    else window.localStorage.setItem(SUBSTANCES_STORAGE_KEY, JSON.stringify(value));
  } catch {
    // Ignore storage errors (private mode / blocked storage).
  }
}

function elements<T extends Element>(root: ParentNode, selector: string): T[] {
  return Array.from(root.querySelectorAll<T>(selector));
}

function addToIndex(index: CellIndex, key: string | undefined, cell: HTMLElement): void {
  if (!key) return;
  const matches = index.get(key) ?? new Set<HTMLElement>();
  matches.add(cell);
  index.set(key, matches);
}

/** The table header pins under the sticky site header, whatever its height. */
function trackSiteHeaderHeight(): void {
  const header = document.querySelector<HTMLElement>(".site-header");
  if (!header) return;
  const root = document.documentElement;
  const update = () => root.style.setProperty("--site-header-h", `${header.offsetHeight}px`);
  update();
  new ResizeObserver(update).observe(header);
}

/**
 * Substance headers are decks of cards: the picked one is pulled out and turns
 * into the modal (see card-pull.ts). It settles when it is back in its deck.
 */
function initCardPulls(wrap: HTMLElement): void {
  wrap.addEventListener("card-motion:returned", (event) => {
    const deck = event.target instanceof Element ? event.target.closest(".stack") : null;
    if (!deck) return;
    deck.classList.add("is-settling");
    deck.addEventListener("animationend", () => deck.classList.remove("is-settling"), { once: true });
  });
}

function initComboTable(wrap: HTMLElement): void {
  if (wrap.dataset.tableInit === "true") return;

  const bodyScroll = wrap.querySelector<HTMLElement>("[data-body-scroll]");
  const headScroll = wrap.querySelector<HTMLElement>("[data-head-scroll]");
  const stickyHead = wrap.querySelector<HTMLElement>(".table-head-stick");
  const corner = wrap.querySelector<HTMLElement>(".corner");
  if (!bodyScroll || !headScroll || !stickyHead) return;

  wrap.dataset.tableInit = "true";
  prefetchCombosPack();
  initComboTooltips(wrap);
  initCardPulls(wrap);

  const stage = wrap.closest<HTMLElement>(".table-stage");
  const syncHeaderHeight = () => {
    stage?.style.setProperty("--table-header-h", `${stickyHead.offsetHeight}px`);
  };
  syncHeaderHeight();

  const categoryNav =
    wrap.closest(".combo-table-block")?.querySelector<HTMLElement>(".category-nav") ??
    wrap.nextElementSibling;
  const categoryControls =
    categoryNav instanceof HTMLElement
      ? elements<HTMLElement>(categoryNav, "[data-category]")
      : [];
  const categoryToggles =
    categoryNav instanceof HTMLElement
      ? elements<HTMLButtonElement>(categoryNav, "[data-category-toggle]")
      : [];
  const viewButtons =
    categoryNav instanceof HTMLElement
      ? elements<HTMLButtonElement>(categoryNav, "[data-view]")
      : [];
  const medicationToggle =
    categoryNav instanceof HTMLElement
      ? categoryNav.querySelector<HTMLInputElement>("[data-medication-toggle]")
      : null;
  const unreviewedToggle =
    categoryNav instanceof HTMLElement
      ? categoryNav.querySelector<HTMLInputElement>("[data-unreviewed-toggle]")
      : null;
  const highlightToggle =
    categoryNav instanceof HTMLElement
      ? categoryNav.querySelector<HTMLInputElement>("[data-highlight-toggle]")
      : null;

  const hoverCells = elements<HTMLElement>(wrap, "[data-hover-cell]");
  const cellsByRow: CellIndex = new Map();
  const cellsByColumn: CellIndex = new Map();
  const cellsByGroup: CellIndex = new Map();

  hoverCells.forEach((cell) => {
    addToIndex(cellsByRow, cell.dataset.rowKey, cell);
    addToIndex(cellsByColumn, cell.dataset.colKey, cell);
    addToIndex(cellsByGroup, cell.dataset.rowGroup, cell);
    addToIndex(cellsByGroup, cell.dataset.colGroup, cell);
  });

  const substances = readSubstances(wrap);
  const rowsByKey = new Map(
    elements<HTMLElement>(wrap, "[data-row-substance]").map((row) => [row.dataset.rowSubstance, row])
  );
  const headers = elements<HTMLElement>(wrap, ".stack");
  const allKeys = substances.map(({ key }) => key);
  const commonKeys = substances.filter(({ common }) => common).map(({ key }) => key);
  /** The substances picked for the chart; the settings below can still filter them. */
  let picked = new Set<string>();

  let highlightedCells = new Set<HTMLElement>();
  let highlightKey = "";
  let scrollFrame = 0;
  let scrollSource: HTMLElement = bodyScroll;

  const syncScroll = (source: HTMLElement = bodyScroll) => {
    const maxScroll = Math.max(
      0,
      Math.min(
        bodyScroll.scrollWidth - bodyScroll.clientWidth,
        headScroll.scrollWidth - headScroll.clientWidth
      )
    );
    const nextLeft = Math.min(maxScroll, Math.max(0, source.scrollLeft));

    if (Math.abs(bodyScroll.scrollLeft - nextLeft) > 0.5) {
      bodyScroll.scrollLeft = nextLeft;
    }
    if (Math.abs(headScroll.scrollLeft - nextLeft) > 0.5) {
      headScroll.scrollLeft = nextLeft;
    }
    wrap.dataset.scrolledX = nextLeft > 2 ? "true" : "false";
    wrap.dataset.atEnd = nextLeft > maxScroll - 4 ? "true" : "false";
  };

  const scheduleScrollSync = (source: HTMLElement) => {
    scrollSource = source;
    if (scrollFrame) return;
    scrollFrame = requestAnimationFrame(() => {
      scrollFrame = 0;
      syncScroll(scrollSource);
    });
  };

  const clearHover = () => {
    if (!highlightKey && highlightedCells.size === 0) return;
    highlightedCells.forEach((cell) => cell.classList.remove("is-highlight"));
    highlightedCells = new Set();
    highlightKey = "";
    wrap.dataset.hovering = "false";
  };

  const showHighlight = (key: string, cells: Iterable<HTMLElement>) => {
    if (wrap.dataset.hoverEnabled === "false" || key === highlightKey) return;
    clearHover();
    highlightedCells = new Set(cells);
    highlightedCells.forEach((cell) => cell.classList.add("is-highlight"));
    highlightKey = key;
    wrap.dataset.hovering = highlightedCells.size > 0 ? "true" : "false";
  };

  const setCellHover = (target: EventTarget | null) => {
    if (!(target instanceof Element)) return;
    const active = target.closest<HTMLElement>("[data-hover-cell]");
    if (!active || !wrap.contains(active)) {
      // The 2px gaps between cells belong to the table: keep the current
      // highlight there, or it flashes off and on as the pointer crosses them.
      if (target.closest(".combos-table")) return;
      clearHover();
      return;
    }

    const row = active.dataset.rowKey;
    const col = active.dataset.colKey;
    const matches = new Set<HTMLElement>();
    if (row) cellsByRow.get(row)?.forEach((cell) => matches.add(cell));
    if (col) cellsByColumn.get(col)?.forEach((cell) => matches.add(cell));
    showHighlight(`cell:${row ?? ""}:${col ?? ""}`, matches);
  };

  const setCategoryHover = (category: string | undefined) => {
    if (!category) return;
    showHighlight(`group:${category}`, cellsByGroup.get(category) ?? []);
  };

  const isCategoryHidden = (group: string) =>
    categoryToggles.some(
      (button) =>
        button.dataset.categoryToggle === group && button.getAttribute("aria-pressed") === "false"
    );

  /** Whether the settings (medication, unreviewed, categories) let a substance show. */
  const passesFilters = ({ key, group, unreviewed }: PickerSubstance) =>
    !(medicationToggle && !medicationToggle.checked && MEDICATION_KEYS.has(key)) &&
    !(unreviewedToggle && !unreviewedToggle.checked && unreviewed) &&
    !isCategoryHidden(group);

  const visibleKeys = () =>
    new Set(
      substances
        .filter((substance) => picked.has(substance.key) && passesFilters(substance))
        .map(({ key }) => key)
    );

  /** Shows exactly the picked substances that pass the settings. */
  const renderSubstances = () => {
    const visible = visibleKeys();
    for (const key of allKeys) {
      const hidden = !visible.has(key);
      rowsByKey.get(key)?.classList.toggle("is-row-hidden", hidden);
      cellsByColumn.get(key)?.forEach((cell) => cell.classList.toggle("is-col-hidden", hidden));
    }
    const last = allKeys.findLast((key) => visible.has(key));
    headers.forEach((header) => {
      const key = header.dataset.rowKey ?? header.dataset.colKey;
      header.classList.toggle("is-last", key === last);
    });
    wrap.style.setProperty("--col-count", String(visible.size));
    wrap.dataset.roomy = String(visible.size <= ROOMY_MAX);

    const isAll = picked.size === allKeys.length;
    const isCommon =
      picked.size === commonKeys.length && commonKeys.every((key) => picked.has(key));
    wrap.dataset.substanceSet = isAll ? "full" : isCommon ? "common" : "custom";
    viewButtons.forEach((button) => {
      const active = button.dataset.view === wrap.dataset.substanceSet;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", active ? "true" : "false");
    });

    clearHover();
    requestAnimationFrame(() => syncScroll(bodyScroll));
  };

  const setPicked = (keys: Iterable<string>, persist = true) => {
    picked = new Set(keys);
    renderSubstances();
    if (!persist) return;
    const set = wrap.dataset.substanceSet;
    writeStoredSubstances(set === "full" ? "all" : set === "common" ? null : [...picked]);
  };

  const setView = (view: string | undefined) => {
    setPicked(view === "full" ? allKeys : commonKeys);
    bodyScroll.scrollLeft = 0;
    headScroll.scrollLeft = 0;
  };

  /**
   * Adds substances on request, so any setting that would keep them out gives
   * way. What that setting was hiding besides them stays hidden.
   */
  const reveal = (keys: Iterable<string>) => {
    const wantedKeys = new Set(keys);
    const wanted = substances.filter(({ key }) => wantedKeys.has(key));
    const blocked = wanted.filter((substance) => !passesFilters(substance));
    if (!blocked.length) {
      setPicked([...picked, ...wantedKeys]);
      return;
    }
    const before = visibleKeys();
    if (medicationToggle && blocked.some(({ key }) => MEDICATION_KEYS.has(key))) {
      medicationToggle.checked = true;
    }
    if (unreviewedToggle && blocked.some(({ unreviewed }) => unreviewed)) {
      unreviewedToggle.checked = true;
      writeShowUnreviewedPreference(true);
    }
    const blockedGroups = new Set<string>(blocked.map(({ group }) => group));
    categoryToggles.forEach((button) => {
      if (blockedGroups.has(button.dataset.categoryToggle ?? "")) {
        button.setAttribute("aria-pressed", "true");
      }
    });
    setPicked(
      substances
        .filter(
          (substance) =>
            wantedKeys.has(substance.key) ||
            before.has(substance.key) ||
            (picked.has(substance.key) && !passesFilters(substance))
        )
        .map(({ key }) => key)
    );
  };

  const hideSubstance = (key: string, done?: () => void) => {
    const leaving = [...(cellsByRow.get(key) ?? []), ...(cellsByColumn.get(key) ?? [])];
    const finish = () => {
      leaving.forEach((cell) => cell.classList.remove("is-leaving"));
      setPicked([...picked].filter((other) => other !== key));
      done?.();
    };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      finish();
      return;
    }
    leaving.forEach((cell) => cell.classList.add("is-leaving"));
    window.setTimeout(finish, LEAVE_MS);
  };

  const setHighlightEnabled = (enabled: boolean) => {
    wrap.dataset.hoverEnabled = enabled ? "true" : "false";
    if (!enabled) clearHover();
  };

  bodyScroll.addEventListener("scroll", () => scheduleScrollSync(bodyScroll), {
    passive: true,
  });
  headScroll.addEventListener("scroll", () => scheduleScrollSync(headScroll), {
    passive: true,
  });

  stickyHead.addEventListener(
    "wheel",
    (event) => {
      const horizontal = event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY);
      if (!horizontal) return;

      const delta =
        event.shiftKey && Math.abs(event.deltaX) <= Math.abs(event.deltaY)
          ? event.deltaY
          : event.deltaX;
      if (!delta) return;

      const previous = headScroll.scrollLeft;
      headScroll.scrollLeft += delta;
      if (Math.abs(headScroll.scrollLeft - previous) > 0.5) {
        event.preventDefault();
        scheduleScrollSync(headScroll);
      }
    },
    { passive: false }
  );

  if (corner) {
    let startX = 0;
    let startY = 0;
    let startScrollLeft = 0;
    let touchAxis: "x" | "y" | null = null;

    corner.addEventListener(
      "touchstart",
      (event) => {
        if (event.touches.length !== 1) return;
        startX = event.touches[0].clientX;
        startY = event.touches[0].clientY;
        startScrollLeft = headScroll.scrollLeft;
        touchAxis = null;
      },
      { passive: true }
    );

    corner.addEventListener(
      "touchmove",
      (event) => {
        if (event.touches.length !== 1) return;
        const deltaX = event.touches[0].clientX - startX;
        const deltaY = event.touches[0].clientY - startY;
        if (!touchAxis && Math.max(Math.abs(deltaX), Math.abs(deltaY)) > 5) {
          touchAxis = Math.abs(deltaX) > Math.abs(deltaY) ? "x" : "y";
        }
        if (touchAxis !== "x") return;
        event.preventDefault();
        headScroll.scrollLeft = startScrollLeft - deltaX;
        scheduleScrollSync(headScroll);
      },
      { passive: false }
    );
  }

  wrap.addEventListener("pointerover", (event) => setCellHover(event.target));
  wrap.addEventListener("pointerleave", clearHover);
  wrap.addEventListener("focusin", (event) => setCellHover(event.target));
  wrap.addEventListener("focusout", (event) => {
    if (event.relatedTarget instanceof Node && wrap.contains(event.relatedTarget)) return;
    clearHover();
  });

  viewButtons.forEach((button) => {
    button.addEventListener("click", () => setView(button.dataset.view));
  });

  medicationToggle?.addEventListener("change", renderSubstances);

  if (unreviewedToggle) {
    unreviewedToggle.checked = readShowUnreviewedPreference();
    unreviewedToggle.addEventListener("change", () => {
      writeShowUnreviewedPreference(unreviewedToggle.checked);
      renderSubstances();
    });
  }

  let openPicker: ((trigger: HTMLElement) => void) | undefined;
  wrap.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;

    const addButton = event.target.closest<HTMLElement>("[data-add-substances]");
    if (addButton) {
      openPicker ??= createComboPicker({
        substances,
        isVisible: (key) => visibleKeys().has(key),
        toggle: (key, visible) =>
          visible ? reveal([key]) : setPicked([...picked].filter((other) => other !== key)),
        toggleAll: (all) => (all ? reveal(allKeys) : setPicked(commonKeys)),
      });
      openPicker(addButton);
      return;
    }

    const hideButton = event.target.closest<HTMLElement>("[data-hide-substance]");
    const key = hideButton?.dataset.hideSubstance;
    if (!hideButton || !key) return;
    // Keyboard: carry on from the next header of the same deck.
    const header = hideButton.closest(".stack");
    const deck = elements<HTMLElement>(wrap, header?.matches(".col-head") ? ".col-head" : ".row-head");
    const next = deck
      .slice(deck.indexOf(header as HTMLElement) + 1)
      .find((other) => other.getClientRects().length);
    const byKeyboard = event.detail === 0;
    hideSubstance(key, () => {
      if (!byKeyboard) return;
      const target = next?.querySelector(".stack-hide") ?? wrap.querySelector(".add-button");
      if (target instanceof HTMLElement) target.focus();
    });
  });

  if (highlightToggle) {
    if (window.matchMedia("(pointer: coarse)").matches) {
      highlightToggle.checked = false;
    }
    highlightToggle.addEventListener("change", () => {
      setHighlightEnabled(highlightToggle.checked);
    });
    setHighlightEnabled(highlightToggle.checked);
  }

  categoryToggles.forEach((button) => {
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      const pressed = button.getAttribute("aria-pressed") === "true";
      button.setAttribute("aria-pressed", pressed ? "false" : "true");
      renderSubstances();
    });
  });

  if (!window.matchMedia("(pointer: coarse)").matches) {
    categoryControls.forEach((control) => {
      const categoryIsVisible = () => {
        const toggle = control.querySelector<HTMLButtonElement>("[data-category-toggle]");
        return !toggle || toggle.getAttribute("aria-pressed") !== "false";
      };

      control.addEventListener("pointerenter", () => {
        if (categoryIsVisible()) setCategoryHover(control.dataset.category);
      });
      control.addEventListener("pointerleave", clearHover);
      control.addEventListener("focusin", () => {
        if (categoryIsVisible()) setCategoryHover(control.dataset.category);
      });
      control.addEventListener("focusout", clearHover);
    });
  }

  const resizeObserver = new ResizeObserver(() => {
    syncHeaderHeight();
    scheduleScrollSync(bodyScroll);
  });
  resizeObserver.observe(wrap);
  window.addEventListener("resize", () => scheduleScrollSync(bodyScroll), { passive: true });

  const stored = readStoredSubstances();
  const initialKeys =
    stored === "all" ? allKeys
    : stored ? allKeys.filter((key) => stored.includes(key))
    : wrap.dataset.substanceSet === "common" ? commonKeys
    : allKeys;
  setPicked(initialKeys, false);
  syncScroll(bodyScroll);
}

export function initComboTables(): void {
  trackSiteHeaderHeight();
  elements<HTMLElement>(document, ".table-wrap").forEach(initComboTable);
}
