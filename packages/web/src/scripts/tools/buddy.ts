/**
 * Buddy card page. With `#b=…` in the address it shows a friend's card;
 * without, it makes one from the logbook's last 24 hours.
 */
import {
  BUDDY_MAX_ENTRIES,
  BUDDY_MAX_PAYLOAD,
  buddyPayload,
  decodeBuddy,
  encodeBuddy,
  type BuddyCard,
} from "../../lib/tools/buddy";
import { listIntakes, lockState, onLogChange } from "../../lib/private-store";
import type { Intake } from "../../lib/tools/log-model";
import type { ToolSubstance } from "../../data/tools-data";
import {
  amountText,
  clockTime,
  dateTime,
  easesAt,
  h,
  localeHref,
  phaseLabel,
  phaseOf,
  spanText,
  substanceMap,
  tt,
  ui,
} from "./shared";

const DAY = 86_400_000;

let initialised = false;
let root: HTMLElement;
let substances = new Map<string, ToolSubstance>();
let recent: Intake[] = [];
let shown: BuddyCard | undefined;

const find = <T extends HTMLElement>(name: string) => root.querySelector<T>(`[data-buddy-${name}]`);
const show = (name: string, visible: boolean) => find(name)?.toggleAttribute("hidden", !visible);

/* ---------- A friend's card ---------- */

function renderCard(card: BuddyCard): void {
  const now = Date.now();
  const from = find("from");
  if (from) from.textContent = card.name ? tt("buddy.sharedBy", { name: card.name }) : tt("buddy.sharedAnon");
  const made = find("made");
  if (made) made.textContent = tt("buddy.madeAt", { time: dateTime(card.made) });
  const message = find("message");
  if (message) {
    message.hidden = !card.message;
    message.textContent = card.message ?? "";
  }
  find("entries")?.replaceChildren(
    ...card.entries.map((entry) => {
      const substance = substances.get(entry.substance);
      const timing = substance?.timing;
      const phase = phaseOf(entry.at, timing, now);
      const eases = timing ? easesAt(entry.at, timing) : undefined;
      return h(
        "li",
        { class: substance ? `group-${substance.group}` : "" },
        h(
          "div",
          { class: "tl-buddy-list__head" },
          h("strong", { text: substance?.label ?? entry.substance }),
          phase ? h("span", { class: "tl-chip tl-chip--solid", text: phaseLabel(phase) }) : null,
        ),
        h("p", {
          class: "tl-note",
          text: [amountText(entry), tt("buddy.takenAt", { time: clockTime(entry.at) }), ui("clock.ago", { span: spanText(entry.at, now) })]
            .filter(Boolean)
            .join(" · "),
        }),
        eases !== undefined
          ? h("p", { text: eases > now ? ui("clock.eases", { time: clockTime(eases) }) : ui("clock.eased") })
          : h("p", { class: "tl-note", text: ui("clock.noTiming") }),
        substance
          ? h("a", { class: "tl-btn tl-btn--quiet", href: localeHref(`/${substance.slug}/emergency`), text: tt("buddy.safety") })
          : null,
      );
    }),
  );
}

function showProblem(key: string): void {
  const problem = find("problem");
  if (problem) {
    problem.textContent = tt(key);
    problem.hidden = false;
  }
  show("own", true);
}

/* ---------- Making a card ---------- */

function renderPicker(): void {
  const list = find("pick");
  if (!list) return;
  show("empty", recent.length === 0);
  list.replaceChildren(
    ...recent.map((intake, index) =>
      h(
        "li",
        {},
        h(
          "label",
          {},
          h("input", { type: "checkbox", name: "intake", value: intake.id, checked: index < BUDDY_MAX_ENTRIES }),
          h("strong", { text: substances.get(intake.substance)?.label ?? intake.substance }),
          h("span", { text: [amountText(intake), clockTime(intake.at)].filter(Boolean).join(" · ") }),
        ),
      ),
    ),
  );
  updateMake();
}

function chosen(): Intake[] {
  const ids = new Set(
    [...root.querySelectorAll<HTMLInputElement>('input[name="intake"]:checked')].map((input) => input.value),
  );
  return recent.filter((intake) => ids.has(intake.id)).slice(0, BUDDY_MAX_ENTRIES);
}

function updateMake(): void {
  const picked = root.querySelectorAll('input[name="intake"]:checked').length;
  const make = find<HTMLButtonElement>("make");
  if (make) make.disabled = picked === 0;
  // Past the limit, the rest can't be ticked.
  root.querySelectorAll<HTMLInputElement>('input[name="intake"]:not(:checked)').forEach((input) => {
    input.disabled = picked >= BUDDY_MAX_ENTRIES;
  });
}

async function makeCard(form: HTMLFormElement): Promise<void> {
  const data = new FormData(form);
  const payload = encodeBuddy({
    made: Date.now(),
    name: String(data.get("name") ?? ""),
    message: String(data.get("message") ?? ""),
    entries: chosen().map(({ substance, at, amount, unit }) => ({ substance, at, amount, unit })),
  });
  const problem = find("problem");
  if (payload.length > BUDDY_MAX_PAYLOAD) {
    if (problem) {
      problem.textContent = tt("buddy.tooLong");
      problem.hidden = false;
    }
    return;
  }
  if (problem) problem.hidden = true;
  const url = `${location.origin}${localeHref("/tools/buddy")}#b=${payload}`;
  const link = find<HTMLInputElement>("link");
  if (link) link.value = url;
  const qr = find("qr");
  if (qr) {
    const { default: QRCode } = await import("qrcode");
    // The library's own SVG: paths only, no text from the visitor.
    qr.innerHTML = await QRCode.toString(url, {
      type: "svg",
      margin: 2,
      errorCorrectionLevel: "M",
      color: { dark: "#0b0b0c", light: "#ffffff" },
    });
  }
  show("share", typeof navigator.share === "function");
  show("result", true);
  find("result")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

async function loadRecent(): Promise<void> {
  if ((await lockState()) === "locked") {
    recent = [];
  } else {
    const now = Date.now();
    recent = (await listIntakes()).filter((intake) => intake.at <= now && now - intake.at <= DAY);
  }
  renderPicker();
}

function bind(): void {
  find<HTMLFormElement>("form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    void makeCard(event.target as HTMLFormElement);
  });
  find("pick")?.addEventListener("change", updateMake);
  find("link")?.addEventListener("focus", (event) => (event.target as HTMLInputElement).select());
  find("copy")?.addEventListener("click", (event) => {
    const button = event.currentTarget as HTMLElement;
    const label = button.querySelector("span");
    const url = find<HTMLInputElement>("link")?.value ?? "";
    void navigator.clipboard?.writeText(url).then(() => {
      if (!label) return;
      const before = label.textContent;
      label.textContent = button.dataset.done ?? "";
      window.setTimeout(() => (label.textContent = before), 1600);
    });
  });
  find("share")?.addEventListener("click", () => {
    const url = find<HTMLInputElement>("link")?.value ?? "";
    void navigator.share?.({ url }).catch(() => undefined);
  });
}

function route(): void {
  const payload = buddyPayload(location.hash);
  if (!payload) {
    shown = undefined;
    show("view", false);
    show("form", true);
    void loadRecent();
    return;
  }
  show("form", false);
  show("result", false);
  const result = decodeBuddy(payload);
  if (result.status !== "ok") {
    show("view", false);
    showProblem(result.status === "expired" ? "buddy.expired" : "buddy.invalid");
    return;
  }
  shown = result.card;
  renderCard(shown);
  show("view", true);
  show("own", true);
}

export function initBuddy(): void {
  if (initialised) return;
  const element = document.querySelector<HTMLElement>("[data-buddy]");
  if (!element) return;
  initialised = true;
  root = element;
  bind();
  void substanceMap().then((map) => {
    substances = map;
    route();
  });
  window.addEventListener("hashchange", route);
  onLogChange(() => {
    if (!shown) void loadRecent();
  });
  // The phase and "x ago" move on while the friend keeps the page open.
  window.setInterval(() => {
    if (shown) renderCard(shown);
  }, 30_000);
}
