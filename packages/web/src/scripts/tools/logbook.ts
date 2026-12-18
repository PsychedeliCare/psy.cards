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
  listIntakes,
  listNotes,
  lock,
  lockState,
  onLogChange,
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
  ui,
} from "./shared";

const OTHER = "__other";
const UNITS = ["mg", "µg", "g", "ml"];
const MIN_PASSPHRASE = 8;
const MAX_LAST = 8;

let initialised = false;
let root: HTMLElement;
let substances = new Map<string, ToolSubstance>();
let intakes: Intake[] = [];
let editing: Intake | undefined;

const find = <T extends HTMLElement>(name: string) => root.querySelector<T>(`[data-log-${name}]`);
const show = (name: string, visible: boolean) => find(name)?.toggleAttribute("hidden", !visible);

function status(message: string): void {
  const node = find("status");
  if (node) node.textContent = message;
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
      : null,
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
              unit: ui(`card.units.${substance.spacing.unit}`),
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
        note.promptId ? h("p", { class: "tl-notes__prompt", text: tt(note.promptId) || "" }) : null,
        h("p", { class: "tl-notes__text", text: note.text }),
      );
    }),
  );
}

async function refresh(): Promise<void> {
  const state = await lockState();
  const locked = state === "locked";
  show("locked", locked);
  show("open", !locked);
  show("backup", !locked);
  show("lock-section", !locked);
  show("lock-form", state === "open");
  show("lock-lead", state === "open");
  show("lock-set", state === "unlocked");
  show("unsaved", !(await isPersistent()));

  const persist = find("persist");
  if (persist) {
    const granted = (await isPersistent()) && (await navigator.storage?.persisted?.().catch(() => false));
    persist.textContent = (granted ? persist.dataset.on : persist.dataset.off) ?? "";
  }
  if (locked) return;

  const [nextIntakes, notes] = await Promise.all([listIntakes(), listNotes()]);
  intakes = nextIntakes;
  // Heals the hint after localStorage alone was cleared.
  if (intakes.length + notes.length > 0) setRecordsHint(true);
  const now = Date.now();
  renderEntries(now);
  renderLast(now);
  renderNotes(notes);
}

/* ---------- Intake form ---------- */

function fillSubstances(): void {
  const select = find<HTMLSelectElement>("substance");
  if (!select) return;
  const groups = new Map<string, ToolSubstance[]>();
  for (const substance of substances.values()) {
    const list = groups.get(substance.group) ?? [];
    list.push(substance);
    groups.set(substance.group, list);
  }
  select.replaceChildren(
    h("option", { value: "", text: "—" }),
    ...[...groups].map(([group, list]) =>
      h(
        "optgroup",
        { label: ui(`groups.${group}`, undefined, group) },
        ...list.map((substance) => h("option", { value: substance.key, text: substance.label })),
      ),
    ),
    h("option", { value: OTHER, text: tt("shell.other") }),
  );
}

function fillUnits(substanceKey: string, current?: string): void {
  const select = find<HTMLSelectElement>("unit");
  if (!select) return;
  const own = substances.get(substanceKey)?.unit;
  const units = [...new Set([current, own, ...UNITS].filter((unit): unit is string => Boolean(unit)))];
  select.replaceChildren(...units.map((unit) => h("option", { value: unit, text: unit })));
  select.value = current ?? own ?? UNITS[0]!;
}

function openForm(intake?: Intake, preset?: string): void {
  const dialog = find<HTMLDialogElement>("dialog");
  const form = find<HTMLFormElement>("form");
  if (!dialog || !form) return;
  editing = intake;
  form.reset();
  const title = find("dialog-title");
  if (title) title.textContent = (intake ? title.dataset.edit : title.dataset.add) ?? "";
  show("delete", Boolean(intake));

  const fields = form.elements as unknown as Record<string, HTMLInputElement | HTMLSelectElement>;
  const key = intake?.substance ?? preset ?? "";
  const known = substances.has(key);
  fields.substance!.value = key ? (known ? key : OTHER) : "";
  fields.other!.value = key && !known ? key : "";
  show("other", Boolean(key) && !known);
  fillUnits(key, intake?.unit);
  fields.amount!.value = intake?.amount !== undefined ? String(intake.amount) : "";
  fields.route!.value = intake?.route ?? "";
  fields.at!.value = toLocalInput(intake?.at ?? Date.now());
  (fields.at as HTMLInputElement).max = toLocalInput(Date.now() + 86_400_000);
  fields.note!.value = intake?.note ?? "";
  dialog.showModal();
}

async function submitForm(form: HTMLFormElement): Promise<void> {
  const data = new FormData(form);
  const choice = String(data.get("substance") ?? "");
  const substance = choice === OTHER ? slugify(String(data.get("other") ?? "")) : choice;
  const at = fromLocalInput(String(data.get("at") ?? ""));
  if (!substance || at === undefined) return;
  const amount = Number(String(data.get("amount") ?? "").replace(",", "."));
  const saved = await logIntakeChecked({
    ...(editing ? { id: editing.id } : {}),
    substance,
    at,
    ...(Number.isFinite(amount) && amount > 0 ? { amount, unit: String(data.get("unit") ?? "") } : {}),
    route: String(data.get("route") ?? "") || undefined,
    note: String(data.get("note") ?? "") || undefined,
  });
  if (saved) find<HTMLDialogElement>("dialog")?.close();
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
    status(tt("logbook.imported", { count: count + notes }));
  } catch {
    status(tt("logbook.importFailed"));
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
  await setPassphrase(passphrase);
  form.reset();
}

function bind(): void {
  find("add")?.addEventListener("click", () => openForm());
  find("cancel")?.addEventListener("click", () => find<HTMLDialogElement>("dialog")?.close());
  find("substance")?.addEventListener("change", (event) => {
    const value = (event.target as HTMLSelectElement).value;
    show("other", value === OTHER);
    fillUnits(value);
  });
  find<HTMLFormElement>("form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    void submitForm(event.target as HTMLFormElement);
  });
  find("delete")?.addEventListener("click", () => {
    if (!editing || !window.confirm(tt("logbook.deleteConfirm"))) return;
    void deleteIntake(editing.id).then(() => find<HTMLDialogElement>("dialog")?.close());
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
    if (text) void saveNote({ text, at: Date.now() }).then(() => form.reset());
  });
  find("notes")?.addEventListener("click", (event) => {
    const id = (event.target as Element).closest<HTMLElement>("[data-log-note-delete]")?.dataset.logNoteDelete;
    if (id && window.confirm(tt("logbook.deleteConfirm"))) void deleteNote(id);
  });

  find("export")?.addEventListener("click", () => void exportFile());
  find<HTMLInputElement>("import")?.addEventListener("change", (event) => void importFile(event.target as HTMLInputElement));

  find<HTMLFormElement>("unlock")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    void unlock(String(new FormData(form).get("passphrase") ?? "")).then((ok) => {
      show("unlock-error", !ok);
      if (ok) form.reset();
    });
  });
  find<HTMLFormElement>("lock-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    void submitPassphrase(event.target as HTMLFormElement);
  });
  find("lock-now")?.addEventListener("click", () => lock());
  find("lock-remove")?.addEventListener("click", () => void removePassphrase());
  find("wipe")?.addEventListener("click", () => {
    if (!window.confirm(tt("logbook.wipeConfirm"))) return;
    void wipeLogbook().then(() => status(tt("logbook.wiped")));
  });
}

export function initLogbook(): void {
  if (initialised) return;
  const element = document.querySelector<HTMLElement>("[data-logbook]");
  if (!element) return;
  initialised = true;
  root = element;
  bind();
  onLogChange(() => void refresh());
  void requestPersistence();
  void substanceMap().then((map) => {
    substances = map;
    fillSubstances();
    void refresh().then(() => {
      // "Log an intake" links from the cards and the buddy card: /tools/logbook#add or #add=<key>.
      const match = location.hash.match(/^#add(?:=([a-z0-9/-]+))?$/);
      if (match && !find("open")?.hasAttribute("hidden")) {
        history.replaceState(null, "", location.pathname + location.search);
        openForm(undefined, match[1]);
      }
    });
  });
  window.setInterval(() => void refresh(), 60_000);
}

