/**
 * Emergency view: the local number in place of 112, the poison centre, the
 * country's note on calling for help, and what the logbook holds for the
 * last 24 hours. Everything else on the page is static HTML.
 */
import { listIntakes, lockState, mayHaveRecords, onLogChange } from "../../lib/private-store";
import { getCountry } from "../local-info";
import { amountText, clockTime, countryName, h, localInfo, routeLabel, substanceMap, telHref } from "./shared";

const DAY = 86_400_000;

let initialised = false;
let root: HTMLElement;

const MAX_LINES = 4;

const find = <T extends HTMLElement>(name: string) => root.querySelector<T>(`[data-sos-${name}]`);

async function renderCountry(): Promise<void> {
  const code = getCountry().code;
  const info = await localInfo(code);
  if (!info || !code) return;

  const call = find<HTMLAnchorElement>("call");
  const label = find("call-label");
  if (call && label) {
    call.href = telHref(info.emergency.number);
    label.textContent = (call.dataset.label ?? "{number}").replace("{number}", info.emergency.number);
  }
  const country = find("country");
  if (country) country.textContent = (country.dataset.template ?? "").replace("{country}", countryName(code));

  const poison = find<HTMLAnchorElement>("poison");
  const poisonLabel = find("poison-label");
  if (poison && poisonLabel) {
    poison.hidden = !info.emergency.poison;
    if (info.emergency.poison) {
      poison.href = telHref(info.emergency.poison.phone);
      poisonLabel.textContent = `${info.emergency.poison.name} · ${info.emergency.poison.phone}`;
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
          {},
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
  const section = find("log");
  const list = find("log-list");
  if (!section || !list) return;
  if (!mayHaveRecords()) {
    section.hidden = true;
    return;
  }
  section.hidden = false;
  const locked = (await lockState()) === "locked";
  find("log-locked")?.toggleAttribute("hidden", !locked);
  if (locked) {
    list.replaceChildren();
    find("log-empty")?.setAttribute("hidden", "");
    return;
  }
  const now = Date.now();
  const [intakes, substances] = await Promise.all([listIntakes(), substanceMap()]);
  const recent = intakes.filter((intake) => intake.at <= now && now - intake.at <= DAY);
  find("log-empty")?.toggleAttribute("hidden", recent.length > 0);
  list.replaceChildren(
    ...recent.map((intake) =>
      h(
        "li",
        {},
        h("time", { datetime: new Date(intake.at).toISOString(), text: clockTime(intake.at) }),
        h("strong", { text: substances.get(intake.substance)?.label ?? intake.substance }),
        h("span", { text: [amountText(intake), routeLabel(intake.route)].filter(Boolean).join(" · ") }),
      ),
    ),
  );
}

export function initSos(): void {
  if (initialised) return;
  const element = document.querySelector<HTMLElement>("[data-sos]");
  if (!element) return;
  initialised = true;
  root = element;
  void renderCountry();
  void renderLog();
  document.addEventListener("psy:country-change", () => void renderCountry());
  onLogChange(() => void renderLog());
}
