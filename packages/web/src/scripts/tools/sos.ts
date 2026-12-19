/**
 * Emergency view: the local number in place of 112, the poison centre, the
 * country's note on calling for help, and what the logbook holds for the
 * last 24 hours. Everything else on the page is static HTML.
 */
import { listIntakes, lockState, mayHaveRecords, onLogChange } from "../../lib/private-store";
import { getCountry } from "../local-info";
import {
  amountText,
  clockTime,
  countryName,
  dayTitle,
  h,
  localInfo,
  routeLabel,
  spanText,
  substanceMap,
  telHref,
} from "./shared";

const DAY = 86_400_000;

const mounted = new WeakMap<HTMLElement, () => void>();
let root: HTMLElement;
let countryGeneration = 0;
let logGeneration = 0;
let ticker: number | undefined;

const MAX_LINES = 4;

const find = <T extends HTMLElement>(name: string) => root.querySelector<T>(`[data-sos-${name}]`);

function resetCountry(): void {
  const call = find<HTMLAnchorElement>("call");
  const label = find("call-label");
  if (call && label) {
    call.href = "tel:112";
    label.textContent = (call.dataset.label ?? "{number}").replace("{number}", "112");
  }
  const country = find("country");
  if (country) country.textContent = country.dataset.generic ?? "";
  const poison = find<HTMLAnchorElement>("poison");
  if (poison) {
    poison.hidden = true;
    poison.removeAttribute("href");
  }
  const poisonNote = find("poison-note");
  if (poisonNote) {
    poisonNote.hidden = true;
    poisonNote.textContent = "";
  }
  const police = find("police");
  if (police) police.hidden = true;
  const lines = find("lines");
  if (lines) lines.hidden = true;
}

async function renderCountry(): Promise<void> {
  const gen = ++countryGeneration;
  const code = getCountry().code;
  const info = await localInfo(code);
  if (gen !== countryGeneration) return;
  if (!info || !code) {
    resetCountry();
    return;
  }

  const call = find<HTMLAnchorElement>("call");
  const label = find("call-label");
  if (call && label) {
    call.href = telHref(info.emergency.number);
    label.textContent = (call.dataset.label ?? "{number}").replace("{number}", info.emergency.number);
  }
  const country = find("country");
  if (country) country.textContent = (country.dataset.template ?? "").replace("{country}", countryName(code, info.name));

  const poison = find<HTMLAnchorElement>("poison");
  const poisonLabel = find("poison-label");
  if (poison && poisonLabel) {
    poison.hidden = !info.emergency.poison;
    if (info.emergency.poison) {
      poison.href = telHref(info.emergency.poison.phone);
      poisonLabel.textContent = `${info.emergency.poison.name} · ${info.emergency.poison.phone}`;
    } else {
      poison.removeAttribute("href");
      poisonLabel.textContent = "";
    }
  }
  const poisonNote = find("poison-note");
  if (poisonNote) {
    poisonNote.hidden = !info.emergency.poisonNote;
    poisonNote.textContent = info.emergency.poisonNote ?? "";
  }

  const police = find("police");
  const policeText = find("police-text");
  if (police && policeText) {
    police.hidden = !info.callingForHelp;
    policeText.textContent = info.callingForHelp ?? "";
  }

  // Services that answer the phone, for advice once nobody is in danger.
  const lines = find("lines");
  const linesList = find("lines-list");
  if (lines && linesList) {
    const withPhone = info.organisations
      .filter((org) => org.phone && org.services.includes("helpline") && !org.services.includes("poison-centre"))
      // Lines that answer nationwide before a city's own.
      .sort((a, b) => Number(a.scope === "regional") - Number(b.scope === "regional"))
      .slice(0, MAX_LINES);
    linesList.replaceChildren(
      ...withPhone.map((org) =>
        h(
          "li",
          { class: org.logo ? "has-logo" : undefined },
          org.logo
            ? h("img", {
                src: org.logo.src,
                alt: "",
                width: org.logo.width,
                height: org.logo.height,
                loading: "lazy",
                decoding: "async",
                "data-tone": org.logo.tone,
              })
            : null,
          h("span", { class: "tl-sos-lines__name", text: org.name }),
          h("a", { class: "tl-sos-lines__phone", href: telHref(org.phone ?? ""), text: org.phone ?? "" }),
        ),
      ),
    );
    lines.hidden = withPhone.length === 0;
  }
}

async function renderLog(): Promise<void> {
  const gen = ++logGeneration;
  const section = find("log");
  const list = find("log-list");
  if (!section || !list) return;
  if (!mayHaveRecords()) {
    section.hidden = true;
    return;
  }
  section.hidden = false;
  const locked = (await lockState()) === "locked";
  if (gen !== logGeneration) return;
  find("log-locked")?.toggleAttribute("hidden", !locked);
  if (locked) {
    list.replaceChildren();
    find("log-empty")?.setAttribute("hidden", "");
    return;
  }
  const now = Date.now();
  const [intakes, substances] = await Promise.all([listIntakes(), substanceMap()]);
  if (gen !== logGeneration) return;
  const recent = intakes.filter((intake) => intake.at <= now && now - intake.at <= DAY);
  find("log-empty")?.toggleAttribute("hidden", recent.length > 0);
  const sameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString();
  list.replaceChildren(
    ...recent.map((intake) => {
      const when = sameDay(intake.at, now)
        ? `${clockTime(intake.at)} (${spanText(intake.at, now)})`
        : `${dayTitle(intake.at, now)}, ${clockTime(intake.at)} (${spanText(intake.at, now)})`;
      const details = [amountText(intake), routeLabel(intake.route), intake.note].filter(Boolean).join(" · ");
      return h(
        "li",
        {},
        h("time", { datetime: new Date(intake.at).toISOString(), text: when }),
        h("strong", { text: substances.get(intake.substance)?.label ?? intake.substance }),
        details ? h("span", { text: details }) : null,
      );
    }),
  );
}

function schedule(): void {
  window.clearInterval(ticker);
  if (document.visibilityState === "visible" && mayHaveRecords()) {
    ticker = window.setInterval(() => void renderLog(), 60_000);
  }
}

export function initSos(container: ParentNode = document): () => void {
  const element = container.querySelector<HTMLElement>("[data-sos]");
  if (!element) return () => {};
  const existing = mounted.get(element);
  if (existing) return existing;

  const ac = new AbortController();
  const { signal } = ac;
  root = element;
  void renderCountry();
  void renderLog();
  schedule();
  document.addEventListener("psy:country-change", () => void renderCountry(), { signal });
  document.addEventListener(
    "visibilitychange",
    () => {
      schedule();
      if (document.visibilityState === "visible") void renderLog();
    },
    { signal },
  );
  const stopLog = onLogChange(() => {
    schedule();
    void renderLog();
  });

  const cleanup = () => {
    ac.abort();
    stopLog?.();
    window.clearInterval(ticker);
    mounted.delete(element);
  };
  mounted.set(element, cleanup);
  return cleanup;
}
