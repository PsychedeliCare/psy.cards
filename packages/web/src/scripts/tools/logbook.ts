/**
 * Logbook page: intakes by day, the last time per substance against the
 * card's spacing, notes, export/import, the passphrase and the wipe.
 * Storage is lib/private-store.ts; nothing leaves the browser.
 */
import { isActive } from "../../lib/tools/dose-phase";
import {
  daysBetween,
  groupByDay,
  lastIntakes,
  spacingDays,
  type Intake,
  type Note,
} from "../../lib/tools/log-model";
import {
  deleteIntake,
  deleteNote,
  exportLogbook,
  importLogbook,
  isPersistent,
  lock,
  lockState,
  onLogChange,
  readAllRecords,
  removePassphrase,
  requestPersistence,
  saveNote,
  setPassphrase,
  setRecordsHint,
  unlock,
  wipeLogbook,
} from "../../lib/private-store";
import type { ToolSubstance } from "../../data/tools-data";
import { logIntakeChecked } from "../intake-guard";
import { showToast } from "../toast";
import { initSubstanceComboboxes, setSubstanceComboboxOptions, setSubstanceComboboxValue } from "../substance-combobox";
import { initUiSelects, setUiSelectOptions, setUiSelectValue } from "../ui-select";
import {
  amountText,
  clockTime,
  dateTime,
  dayTitle,
  fromLocalInput,
  h,
  phaseLabel,
  phaseOf,
  routeLabel,
  shortDate,
  substanceMap,
  toLocalInput,
  tt,
} from "./shared";

const OTHER = "__other";
const UNITS = ["mg", "µg", "g", "ml"];
const MIN_PASSPHRASE = 8;
const MAX_LAST = 8;

const mounted = new WeakMap<HTMLElement, () => void>();
let root: HTMLElement;
let logTicker: number | undefined;
let substances = new Map<string, ToolSubstance>();
let intakes: Intake[] = [];
let editing: Intake | undefined;
let pendingAdd: string | undefined;
let changingPassphrase = false;
let refreshGeneration = 0;

const find = <T extends HTMLElement>(name: string) => root.querySelector<T>(`[data-log-${name}]`);
const show = (name: string, visible: boolean) => find(name)?.toggleAttribute("hidden", !visible);

function status(message: string, variant: "info" | "success" | "warning" = "info"): void {
  const node = find("status");
  if (node) node.textContent = message;
  if (message) showToast(message, variant === "info" ? {} : { variant });
}

/** A name someone typed, as a key the store accepts ("2C-B-FLY" -> "2c-b-fly"). */
function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9/]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

const nameOf = (key: string) => substances.get(key)?.label ?? key;

/* ---------- Rendering ---------- */

function entry(intake: Intake, now: number): HTMLElement {
  const substance = substances.get(intake.substance);
  const active = intake.at <= now && isActive(intake.at, substance?.timing, now);
  const phase = active ? phaseOf(intake.at, substance?.timing, now) : undefined;
  const details = [amountText(intake), routeLabel(intake.route)].filter(Boolean).join(" · ");
  const button = h(
    "button",
    { type: "button", class: `tl-entry ${substance ? `group-${substance.group}` : ""}`, "data-log-entry": intake.id },
    h("time", { class: "tl-entry__time", datetime: new Date(intake.at).toISOString(), text: clockTime(intake.at) }),
    h(
      "span",
      { class: "tl-entry__main" },
      h("strong", { text: nameOf(intake.substance) }),
      details ? h("span", { class: "tl-entry__details", text: details }) : null,
      intake.note ? h("span", { class: "tl-entry__note", text: intake.note }) : null,
    ),
    active
      ? h("span", { class: "tl-chip tl-chip--solid", text: phase ? phaseLabel(phase) : tt("logbook.active") })
      : h("span", { class: "tl-entry__edit", "aria-hidden": "true", text: "›" }),
  );
  return h("li", {}, button);
}

function renderEntries(now: number): void {
  const days = find("days");
  if (!days) return;
  show("empty", intakes.length === 0);
  days.replaceChildren(
    ...groupByDay(intakes).map(({ records }) =>
      h(
        "section",
        { class: "tl-day" },
        h("h3", { text: dayTitle(records[0]!.at, now) }),
        h("ul", {}, ...records.map((intake) => entry(intake, now))),
      ),
    ),
  );
}

function renderLast(now: number): void {
  const list = find("last");
  if (!list) return;
  const latest = [...lastIntakes(intakes, now).values()].sort((a, b) => b.at - a.at).slice(0, MAX_LAST);
  show("last-section", latest.length > 0);
  list.replaceChildren(
    ...latest.map((intake) => {
      const substance = substances.get(intake.substance);
      const days = daysBetween(intake.at, now);
      const gap = spacingDays(substance?.spacing?.pattern, substance?.spacing?.unit);
      const when =
        days === 0
          ? tt("logbook.lastToday")
          : tt("logbook.lastLine", { span: days === 1 ? tt("shell.day") : tt("shell.days", { count: days }) });
      const item = h(
        "li",
        { class: substance ? `group-${substance.group}` : "" },
        h("strong", { text: nameOf(intake.substance) }),
        h("span", { class: "tl-last__when", text: when }),
      );
      if (gap !== undefined && substance?.spacing) {
        const cells = substance.spacing.pattern.indexOf("x", substance.spacing.pattern.indexOf("x") + 1) -
          substance.spacing.pattern.indexOf("x");
        const unitKey =
          cells === 1
            ? `logbook.units.${substance.spacing.unit}One`
            : `logbook.units.${substance.spacing.unit}`;
        item.append(
          h("span", {
            class: `tl-chip ${days < gap ? "tl-chip--warn" : ""}`,
            text:
              days < gap
                ? tt("logbook.spacingUntil", { date: shortDate(intake.at + gap * 86_400_000) })
                : tt("logbook.spacingOk"),
          }),
          h("span", {
            class: "tl-note",
            text: tt("logbook.spacingAdvice", {
              count: cells,
              unit: tt(unitKey) || ui(`card.units.${substance.spacing.unit}`),
            }),
          }),
        );
      }
      return item;
    }),
  );
}

function renderNotes(notes: Note[]): void {
  const list = find("notes");
  if (!list) return;
  show("notes-empty", notes.length === 0);
  list.replaceChildren(
    ...notes.map((note) => {
      const promptText = note.promptId ? tt(note.promptId) : "";
      const remove = h("button", {
        type: "button",
        class: "tl-btn tl-btn--quiet",
        "data-log-note-delete": note.id,
        text: tt("shell.delete"),
      });
      return h(
        "li",
        {},
        h(
          "div",
          { class: "tl-notes__head" },
          h("time", { datetime: new Date(note.at).toISOString(), text: dateTime(note.at) }),
          remove,
        ),
        promptText ? h("p", { class: "tl-notes__prompt", text: promptText }) : null,
        h("p", { class: "tl-notes__text", text: note.text }),
      );
    }),
  );
}

type DialogEl = HTMLElement & { open?: boolean };

function setDialogOpen(open: boolean): void {
  const dialog = find<DialogEl>("dialog");
  if (dialog) dialog.open = open;
}

async function refresh(fromTick = false): Promise<void> {
  const gen = ++refreshGeneration;
  const state = await lockState();
  if (gen !== refreshGeneration) return;
  const locked = state === "locked";
  if (locked) {
    changingPassphrase = false;
    setDialogOpen(false);
  }
  show("locked", locked);
  show("open", !locked);
  show("backup", !locked);
  show("lock-section", !locked);
  show("lock-form", state === "open" || (state === "unlocked" && changingPassphrase));
  show("lock-lead", state === "open");
  show("lock-set", state === "unlocked" && !changingPassphrase);
  show("lock-cancel", state === "unlocked" && changingPassphrase);
  const lockSubmit = find("lock-submit");
  const lockSubmitSpan = lockSubmit?.querySelector("span");
  if (lockSubmit && lockSubmitSpan) {
    lockSubmitSpan.textContent = (state === "unlocked" ? lockSubmit.dataset.change : lockSubmit.dataset.set) ?? "";
  }
  const persistent = await isPersistent();
  if (gen !== refreshGeneration) return;
  show("unsaved", !persistent);

  const persist = find("persist");
  if (persist) {
    const granted = persistent && (await navigator.storage?.persisted?.().catch(() => false));
    if (gen !== refreshGeneration) return;
    persist.textContent = (granted ? persist.dataset.on : persist.dataset.off) ?? "";
  }
  if (locked) return;

  const { intakes: nextIntakes, notes } = await readAllRecords();
  if (gen !== refreshGeneration) return;
  intakes = nextIntakes;
  // Heals the hint after localStorage alone was cleared.
  if (intakes.length + notes.length > 0) setRecordsHint(true);
  // Don't rebuild interactive lists under keyboard focus during background ticks.
  const active = document.activeElement;
  if (fromTick && active && (active.closest("[data-log-days]") || active.closest("[data-log-notes]"))) return;
  const now = Date.now();
  renderEntries(now);
  renderLast(now);
  renderNotes(notes);
  if (pendingAdd !== undefined) {
    const preset = pendingAdd;
    pendingAdd = undefined;
    openForm(undefined, preset || undefined);
  }
}

/* ---------- Intake form ---------- */

function fillSubstances(): void {
  const cb = find<HTMLElement>("substance");
  if (!cb) return;
  setSubstanceComboboxOptions(cb, [
    ...[...substances.values()].map((substance) => ({
      value: substance.key,
      label: substance.label,
      group: substance.group,
    })),
    { value: OTHER, label: tt("shell.other") },
  ]);
}

function fillUnits(substanceKey: string, current?: string): void {
  const select = find<HTMLElement>("unit");
  if (!select) return;
  const own = substances.get(substanceKey)?.unit;
  const units = [...new Set([current, own, ...UNITS].filter((unit): unit is string => Boolean(unit)))];
  setUiSelectOptions(
    select,
    units.map((unit) => ({ value: unit, label: unit })),
    current ?? own ?? UNITS[0]!,
  );
}

function openForm(intake?: Intake, preset?: string): void {
  const dialog = find<DialogEl>("dialog");
  const form = find<HTMLFormElement>("form");
  if (!dialog || !form) return;
  editing = intake;
  form.reset();
  const title = find("dialog-title");
  if (title) title.textContent = (intake ? title.dataset.edit : title.dataset.add) ?? "";
  show("delete", Boolean(intake));

  const fields = form.elements as unknown as Record<string, HTMLInputElement>;
  const key = intake?.substance ?? preset ?? "";
  const known = substances.has(key);
  const subVal = key ? (known ? key : OTHER) : "";
  setSubstanceComboboxValue(find("substance"), subVal, false);
  fields.other!.value = key && !known ? key : "";
  const isOther = Boolean(key) && !known;
  show("other", isOther);
  fields.other!.required = isOther;
  show("form-error", false);
  fillUnits(key, intake?.unit);
  fields.amount!.value = intake?.amount !== undefined ? String(intake.amount) : "";
  setUiSelectValue(find("route"), intake?.route ?? "", false);
  fields.at!.value = toLocalInput(intake?.at ?? Date.now());
  fields.at!.min = "2000-01-01T00:00";
  fields.at!.max = toLocalInput(Date.now() + 86_400_000);
  fields.note!.value = intake?.note ?? "";
  setDialogOpen(true);
}

function formError(key?: string): void {
  const error = find("form-error");
  if (!error) return;
  error.hidden = !key;
  error.textContent = key ? tt(key) : "";
}

async function submitForm(form: HTMLFormElement): Promise<void> {
  formError();
  const data = new FormData(form);
  const choice = String(data.get("substance") ?? "");
  const substance = choice === OTHER ? slugify(String(data.get("other") ?? "")) : choice;
  if (!substance) return formError("logbook.invalidOther");
  const at = fromLocalInput(String(data.get("at") ?? ""));
  if (at === undefined || at < Date.UTC(2000, 0, 1) || at > Date.now() + 86_400_000) return formError("logbook.invalidTime");
  const amount = Number(String(data.get("amount") ?? "").replace(",", "."));
  const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]');
  if (submit) submit.disabled = true;
  try {
    const saved = await logIntakeChecked({
      ...(editing ? { id: editing.id } : {}),
      substance,
      at,
      ...(Number.isFinite(amount) && amount > 0 ? { amount, unit: String(data.get("unit") ?? "") } : {}),
      route: String(data.get("route") ?? "") || undefined,
      note: String(data.get("note") ?? "") || undefined,
    });
    if (saved) setDialogOpen(false);
  } catch {
    formError("logbook.invalidTime");
  } finally {
    if (submit) submit.disabled = false;
  }
}

/* ---------- Copy, restore, lock, wipe ---------- */

async function exportFile(): Promise<void> {
  const file = await exportLogbook();
  const blob = new Blob([JSON.stringify(file, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = h("a", { href: url, download: `psy-cards-logbook-${file.exportedAt.slice(0, 10)}.json` });
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function importFile(input: HTMLInputElement): Promise<void> {
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  try {
    const { intakes: count, notes } = await importLogbook(await file.text());
    const total = count + notes;
    status(total === 1 ? tt("logbook.importedOne") : tt("logbook.imported", { count: total }), "success");
  } catch {
    status(tt("logbook.importFailed"), "warning");
  }
}

async function submitPassphrase(form: HTMLFormElement): Promise<void> {
  const data = new FormData(form);
  const passphrase = String(data.get("passphrase") ?? "");
  const error = find("lock-error");
  const fail = (key: string) => {
    if (error) {
      error.textContent = tt(key);
      error.hidden = false;
    }
  };
  if (passphrase.length < MIN_PASSPHRASE) return fail("logbook.passphraseShort");
  if (passphrase !== String(data.get("repeat") ?? "")) return fail("logbook.passphraseMismatch");
  if (error) error.hidden = true;
  const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]');
  if (submit) {
    submit.disabled = true;
    submit.setAttribute("aria-busy", "true");
  }
  try {
    await setPassphrase(passphrase);
    changingPassphrase = false;
    form.reset();
    status(tt("logbook.lockSaved"), "success");
  } finally {
    if (submit) {
      submit.disabled = false;
      submit.removeAttribute("aria-busy");
    }
  }
}

function bind(): void {
  root.querySelectorAll<HTMLButtonElement>("[data-log-eye]").forEach((toggle) => {
    toggle.addEventListener("click", () => {
      const input = toggle.previousElementSibling as HTMLInputElement | null;
      if (!input) return;
      const shown = input.type === "text";
      input.type = shown ? "password" : "text";
      toggle.setAttribute("aria-pressed", String(!shown));
      toggle.setAttribute("aria-label", (shown ? toggle.dataset.show : toggle.dataset.hide) ?? "");
    });
  });

  find("add")?.addEventListener("click", () => openForm());
  find("cancel")?.addEventListener("click", () => setDialogOpen(false));
  find("substance")?.addEventListener("psy:combobox-change", (event) => {
    const value = (event as CustomEvent<{ value: string }>).detail?.value ?? "";
    const isOther = value === OTHER;
    show("other", isOther);
    const otherInput = find<HTMLFormElement>("form")?.elements.namedItem("other");
    if (otherInput instanceof HTMLInputElement) otherInput.required = isOther;
    fillUnits(value);
  });
  find<HTMLFormElement>("form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    void submitForm(event.target as HTMLFormElement);
  });
  find("delete")?.addEventListener("click", () => {
    if (!editing || !window.confirm(tt("logbook.deleteConfirm"))) return;
    void deleteIntake(editing.id).then(() => {
      setDialogOpen(false);
      status(tt("logbook.deleted"), "info");
    });
  });
  find("days")?.addEventListener("click", (event) => {
    const id = (event.target as Element).closest<HTMLElement>("[data-log-entry]")?.dataset.logEntry;
    const intake = intakes.find((item) => item.id === id);
    if (intake) openForm(intake);
  });

  find<HTMLFormElement>("note-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    const text = String(new FormData(form).get("text") ?? "").trim();
    if (!text) return;
    void saveNote({ text, at: Date.now() }).then(() => {
      form.reset();
      status(tt("prompts.saved"), "success");
    });
  });
  find("notes")?.addEventListener("click", (event) => {
    const id = (event.target as Element).closest<HTMLElement>("[data-log-note-delete]")?.dataset.logNoteDelete;
    if (id && window.confirm(tt("logbook.deleteConfirm"))) {
      void deleteNote(id).then(() => status(tt("logbook.deleted"), "info"));
    }
  });

  find("export")?.addEventListener("click", () => void exportFile().then(() => status(tt("logbook.exported"), "success")));
  find<HTMLInputElement>("import")?.addEventListener("change", (event) => void importFile(event.target as HTMLInputElement));

  find<HTMLFormElement>("unlock")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]');
    if (submit) {
      submit.disabled = true;
      submit.setAttribute("aria-busy", "true");
    }
    void unlock(String(new FormData(form).get("passphrase") ?? ""))
      .then((ok) => {
        show("unlock-error", !ok);
        if (ok) form.reset();
      })
      .finally(() => {
        if (submit) {
          submit.disabled = false;
          submit.removeAttribute("aria-busy");
        }
      });
  });
  find<HTMLFormElement>("lock-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    void submitPassphrase(event.target as HTMLFormElement);
  });
  find("lock-change")?.addEventListener("click", () => {
    changingPassphrase = true;
    show("lock-error", false);
    void refresh();
  });
  find("lock-cancel")?.addEventListener("click", () => {
    changingPassphrase = false;
    show("lock-error", false);
    void refresh();
  });
  find("lock-now")?.addEventListener("click", () => lock());
  find("lock-remove")?.addEventListener("click", () => {
    if (!window.confirm(tt("logbook.removePassphraseConfirm"))) return;
    void removePassphrase().then(() => status(tt("logbook.lockRemoved"), "info"));
  });
  find("wipe")?.addEventListener("click", () => {
    if (!window.confirm(tt("logbook.wipeConfirm"))) return;
    void wipeLogbook().then(() => status(tt("logbook.wiped"), "info"));
  });
}

export function initLogbook(container: ParentNode = document): () => void {
  const element = container.querySelector<HTMLElement>("[data-logbook]");
  if (!element) return () => {};
  const existing = mounted.get(element);
  if (existing) return existing;

  root = element;
  initSubstanceComboboxes(root);
  initUiSelects(root);
  const match = location.hash.match(/^#add(?:=([a-z0-9/-]+))?$/);
  if (match) {
    pendingAdd = match[1] ?? "";
    if (!root.closest("[data-tool-modal-dialog]")) {
      history.replaceState(null, "", location.pathname + location.search);
    }
  }
  bind();
  const stopLog = onLogChange(() => void refresh());
  void requestPersistence();
  let aborted = false;
  void substanceMap().then((map) => {
    if (aborted) return;
    substances = map;
    fillSubstances();
    void refresh();
  });
  logTicker = window.setInterval(() => {
    if (document.visibilityState === "visible") void refresh(true);
  }, 60_000);

  const cleanup = () => {
    aborted = true;
    stopLog?.();
    setDialogOpen(false);
    window.clearInterval(logTicker);
    mounted.delete(element);
  };
  mounted.set(element, cleanup);
  return cleanup;
}

