/**
 * Landing page (/): switches the featured Front + Back card between the 4
 * common substances using cached `/card/<slug>/` HTML fragments.
 */
import { getPageI18n } from "../i18n/client";
import { CARD_REQUEST_HEADERS } from "./card-request";
import { initSubstanceCards } from "./substance-card";
import { initSmilesDrawer } from "./smiles-drawer";
import { initLocalInfo } from "./local-info";

const cardCache = new Map<string, string>();
let requestToken = 0;

function showBackSide(container: HTMLElement): void {
  const backRadio = container.querySelector<HTMLInputElement>('.psy-deck__radio[value="back"]');
  if (backRadio) backRadio.checked = true;
}

function makeIdsUnique(container: HTMLElement, suffix: string): void {
  const idMap = new Map<string, string>();
  container.querySelectorAll<HTMLElement>("[id]").forEach((el) => {
    const oldId = el.id;
    const nextId = `${oldId}-${suffix}`;
    idMap.set(oldId, nextId);
    el.id = nextId;
  });
  container.querySelectorAll<HTMLElement>("[for], [name], [popovertarget], [aria-controls], [aria-labelledby], [aria-describedby]").forEach((el) => {
    for (const attr of ["for", "popovertarget", "aria-controls", "aria-labelledby", "aria-describedby"]) {
      const val = el.getAttribute(attr);
      if (!val) continue;
      const mapped = val
        .split(/\s+/)
        .map((id) => idMap.get(id) ?? id)
        .join(" ");
      if (mapped !== val) el.setAttribute(attr, mapped);
    }
    if (el instanceof HTMLInputElement && el.type === "radio" && el.name) {
      el.name = `${el.name}-${suffix}`;
    }
  });
}

async function fetchCardFragment(slug: string): Promise<string | null> {
  const cached = cardCache.get(slug);
  if (cached) return cached;
  const locale = getPageI18n()?.locale ?? "en";
  const prefix = locale === "en" ? "" : `/${locale}`;
  const response = await fetch(`${prefix}/card/${encodeURIComponent(slug)}/`, {
    headers: CARD_REQUEST_HEADERS,
  });
  if (!response.ok) return null;
  const html = await response.text();
  const doc = new DOMParser().parseFromString(html, "text/html");
  const frag = doc.querySelector<HTMLElement>("[data-card-fragment]") ?? doc.querySelector<HTMLElement>(".psy-deck");
  if (!frag) return null;
  const markup = frag.innerHTML && frag.hasAttribute("data-card-fragment") ? frag.innerHTML : frag.outerHTML;
  cardCache.set(slug, markup);
  return markup;
}

export function initHomePage(): void {
  const cardsWrap = document.querySelector<HTMLElement>("[data-home-cards]");
  const frontSlot = document.querySelector<HTMLElement>("[data-home-card-front]");
  const backSlot = document.querySelector<HTMLElement>("[data-home-card-back]");
  const openLink = document.querySelector<HTMLAnchorElement>("[data-home-card-link]");
  const tabs = document.querySelector<HTMLElement>("[data-home-card-tabs]");
  if (!cardsWrap || !frontSlot || !backSlot || !tabs) return;

  // Deduplicate IDs on the SSR back card so front/back radios & popovers stay independent.
  makeIdsUnique(backSlot, "hmb-ssr");
  showBackSide(backSlot);

  const locale = getPageI18n()?.locale ?? "en";
  const base = locale === "en" ? "/" : `/${locale}/`;

  const switchTo = async (slug: string) => {
    const token = ++requestToken;
    cardsWrap.setAttribute("aria-busy", "true");
    try {
      const markup = await fetchCardFragment(slug);
      if (token !== requestToken || !markup) return;

      const frontTemp = document.createElement("div");
      frontTemp.innerHTML = markup;
      makeIdsUnique(frontTemp, `hmf-${slug}`);

      const backTemp = document.createElement("div");
      backTemp.innerHTML = markup;
      makeIdsUnique(backTemp, `hmb-${slug}`);

      frontSlot.replaceChildren(...frontTemp.childNodes);
      backSlot.replaceChildren(...backTemp.childNodes);
      showBackSide(backSlot);

      if (openLink) {
        openLink.href = `${base}${slug}`;
        const label = tabs.querySelector<HTMLElement>(`[data-slug="${CSS.escape(slug)}"]`)?.dataset.label ?? slug;
        const template = openLink.dataset.template ?? "{label}";
        const textNode = openLink.querySelector("[data-home-card-link-label]");
        if (textNode) textNode.textContent = template.replace("{label}", label);
      }

      initLocalInfo();
      initSubstanceCards();
      initSmilesDrawer();
    } catch (error) {
      console.warn("[home] could not load preview card:", slug, error);
    } finally {
      if (token === requestToken) cardsWrap.setAttribute("aria-busy", "false");
    }
  };

  tabs.addEventListener("valuechange", (event) => {
    if (!(event instanceof CustomEvent)) return;
    const slug = String((event.detail as { value?: string | null })?.value ?? "");
    if (!slug) return;
    void switchTo(slug);
  });
}
