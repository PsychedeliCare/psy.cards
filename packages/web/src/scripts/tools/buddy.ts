/**
 * Buddy card page. With `#b=…` in the address it shows a friend's card;
 * without, it makes one from the logbook's last 24 hours.
 */
import {
  BUDDY_MAX_ENTRIES,
  BUDDY_MAX_PAYLOAD,
  BUDDY_TTL_MS,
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
  reducedMotion,
  routeLabel,
  spanText,
  substanceMap,
  tt,
  ui,
} from "./shared";

const DAY = 86_400_000;

const mounted = new WeakMap<HTMLElement, () => void>();
let root: HTMLElement;
let substances = new Map<string, ToolSubstance>();
let recent: Intake[] = [];
let shown: BuddyCard | undefined;
let copyTimer: number | undefined;
let tickTimer: number | undefined;

const find = <T extends HTMLElement>(name: string) => root.querySelector<T>(`[data-buddy-${name}]`);
const show = (name: string, visible: boolean) => find(name)?.toggleAttribute("hidden", !visible);

/* ---------- A friend's card ---------- */

function renderCard(card: BuddyCard): void {
  const now = Date.now();
  if (now - card.made > BUDDY_TTL_MS) {
    shown = undefined;
    show("view", false);
    showProblem("buddy.expired");
    return;
  }
  const from = find("from");
  if (from) from.textContent = card.name ? tt("buddy.sharedBy", { name: card.name }) : tt("buddy.sharedAnon");
  const made = find("made");
  if (made) {
    const expires = dateTime(card.made + BUDDY_TTL_MS);
    made.textContent = `${tt("buddy.madeAt", { time: dateTime(card.made) })} · ${tt("buddy.expiresAt", { time: expires })}`;
  }
  const message = find("message");
  if (message) {
    message.hidden = !card.message;
    message.textContent = card.message ?? "";
  }
  const entriesList = find("entries");
  if (!entriesList) return;
  const active = document.activeElement;
  if (active && entriesList.contains(active)) return;
  entriesList.replaceChildren(
    ...card.entries.map((entry) => {
      const substance = substances.get(entry.substance);
      const timing = substance?.timing;
      const phase = phaseOf(entry.at, timing, now);
      const eases = timing ? easesAt(entry.at, timing) : undefined;
      const ago = entry.at > now ? tt("buddy.justNow") : ui("clock.ago", { span: spanText(entry.at, now) });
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
          text: [amountText(entry), routeLabel(entry.route), tt("buddy.takenAt", { time: clockTime(entry.at) }), ago]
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
    problem.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "nearest" });
  }
  show("own", Boolean(location.hash));
}

/* ---------- Making a card ---------- */

function renderPicker(locked = false): void {
  const list = find("pick");
  if (!list) return;
  show("locked", locked);
  show("empty", !locked && recent.length === 0);
  list.replaceChildren(
    ...(locked ? [] : recent).map((intake, index) =>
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
  const count = find("count");
  if (count) {
    count.hidden = recent.length === 0;
    count.textContent = tt("buddy.selectedCount", { count: picked, max: BUDDY_MAX_ENTRIES });
  }
  // Past the limit, the rest can't be ticked.
  root.querySelectorAll<HTMLInputElement>('input[name="intake"]:not(:checked)').forEach((input) => {
    input.disabled = picked >= BUDDY_MAX_ENTRIES;
  });
}

function markStale(): void {
  const result = find("result");
  if (result && !result.hidden) {
    result.dataset.stale = "true";
    show("stale", true);
  }
}

async function makeCard(form: HTMLFormElement): Promise<void> {
  const data = new FormData(form);
  const payload = encodeBuddy({
    made: Date.now(),
    name: String(data.get("name") ?? ""),
    message: String(data.get("message") ?? ""),
    entries: chosen().map(({ substance, at, amount, unit, route }) => ({ substance, at, amount, unit, route })),
  });
  const problem = find("problem");
  if (payload.length > BUDDY_MAX_PAYLOAD) {
    if (problem) {
      problem.textContent = tt("buddy.tooLong");
      problem.hidden = false;
      problem.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "nearest" });
    }
    return;
  }
  if (problem) problem.hidden = true;
  const url = `${location.origin}${localeHref("/tools/buddy")}#b=${payload}`;
  const link = find<HTMLInputElement>("link");
  if (link) link.value = url;
  const qr = find("qr");
  if (qr) {
    try {
      const { default: QRCode } = await import("qrcode");
      // The library's own SVG: paths only, no text from the visitor.
      qr.innerHTML = await QRCode.toString(url, {
        type: "svg",
        margin: 2,
        errorCorrectionLevel: "M",
        color: { dark: "#0b0b0c", light: "#ffffff" },
      });
      qr.hidden = false;
    } catch {
      qr.innerHTML = "";
      qr.hidden = true;
    }
  }
  const result = find("result");
  if (result) delete result.dataset.stale;
  show("stale", false);
  show("share", typeof navigator.share === "function");
  show("result", true);
  find("result")?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "nearest" });
}

async function loadRecent(): Promise<void> {
  const locked = (await lockState()) === "locked";
  if (locked) {
    recent = [];
  } else {
    const now = Date.now();
    recent = (await listIntakes()).filter((intake) => intake.at <= now && now - intake.at <= DAY);
  }
  renderPicker(locked);
}

function selectLink(input: HTMLInputElement): void {
  input.focus();
  input.select();
  try {
    input.setSelectionRange(0, input.value.length);
  } catch {
    // Some browsers disallow setSelectionRange on certain inputs.
  }
}

function copyText(button: HTMLElement): void {
  const label = button.querySelector("span");
  const link = find<HTMLInputElement>("link");
  const statusEl = find("copy-status");
  const url = link?.value ?? "";
  if (!url) return;

  const done = () => {
    window.clearTimeout(copyTimer);
    if (label) label.textContent = button.dataset.done ?? "";
    if (statusEl) statusEl.textContent = button.dataset.done ?? "";
    copyTimer = window.setTimeout(() => {
      if (label) label.textContent = button.dataset.copy ?? "";
      if (statusEl) statusEl.textContent = "";
    }, 1600);
  };

  if (navigator.clipboard?.writeText) {
    void navigator.clipboard.writeText(url).then(done, () => {
      if (link) {
        selectLink(link);
        if (document.execCommand("copy")) done();
      }
    });
  } else if (link) {
    selectLink(link);
    if (document.execCommand("copy")) done();
  }
}

function bind(): void {
  const form = find<HTMLFormElement>("form");
  form?.addEventListener("submit", (event) => {
    event.preventDefault();
    void makeCard(event.target as HTMLFormElement);
  });
  form?.addEventListener("input", markStale);
  find("pick")?.addEventListener("change", () => {
    updateMake();
    markStale();
  });
  const link = find<HTMLInputElement>("link");
  link?.addEventListener("focus", () => selectLink(link));
  link?.addEventListener("click", () => selectLink(link));
  find("copy")?.addEventListener("click", (event) => copyText(event.currentTarget as HTMLElement));
  find("share")?.addEventListener("click", () => {
    const url = find<HTMLInputElement>("link")?.value ?? "";
    void navigator.share?.({ url }).catch(() => undefined);
  });
}

function schedule(): void {
  window.clearInterval(tickTimer);
  if (shown && document.visibilityState === "visible") {
    tickTimer = window.setInterval(() => {
      if (shown) renderCard(shown);
    }, 30_000);
  }
}

function route(): void {
  show("problem", false);
  show("own", false);
  const hash = location.hash;
  if (!hash.startsWith("#b=")) {
    shown = undefined;
    schedule();
    show("view", false);
    show("form", true);
    void loadRecent();
    return;
  }
  show("form", false);
  show("result", false);
  const payload = buddyPayload(hash);
  const result = payload ? decodeBuddy(payload) : { status: "invalid" as const };
  if (result.status !== "ok") {
    shown = undefined;
    schedule();
    show("view", false);
    showProblem(result.status === "expired" ? "buddy.expired" : "buddy.invalid");
    return;
  }
  shown = result.card;
  renderCard(shown);
  show("view", true);
  show("own", true);
  schedule();
}

export function initBuddy(container: ParentNode = document): () => void {
  const element = container.querySelector<HTMLElement>("[data-buddy]");
  if (!element) return () => {};
  const existing = mounted.get(element);
  if (existing) return existing;

  const ac = new AbortController();
  const { signal } = ac;
  root = element;
  bind();
  void substanceMap().then((map) => {
    if (signal.aborted) return;
    substances = map;
    route();
  });
  window.addEventListener("hashchange", route, { signal });
  document.addEventListener(
    "visibilitychange",
    () => {
      schedule();
      if (shown && document.visibilityState === "visible") renderCard(shown);
    },
    { signal },
  );
  const stopLog = onLogChange(() => {
    if (!shown) void loadRecent();
  });

  const cleanup = () => {
    ac.abort();
    stopLog?.();
    window.clearInterval(tickTimer);
    window.clearTimeout(copyTimer);
    mounted.delete(element);
  };
  mounted.set(element, cleanup);
  return cleanup;
}
