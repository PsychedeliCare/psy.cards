/**
 * Fills the 404 page: shows the address, picks the most likely pages
 * (lib/suggest-routes.ts) and deals out their cards, which the page carries
 * ready-made in a <template>.
 */
import { suggestRoutes, type Destination, type Suggestion } from "../lib/suggest-routes.ts";
import { initSearchPalette } from "./search-palette.ts";
import { isLocale, localePath } from "../i18n/locales.ts";
import { stripLocalePrefix } from "../i18n/paths.ts";

type PageData = { destinations: Destination[]; fallback: string[]; comboRoute: string };

/** The event domains serve the combo chart at most addresses; everything here is on the main one. */
const EVENT_HOSTS = new Set(["bm.psy.cards", "burning-mountain.psy.cards"]);
const origin = EVENT_HOSTS.has(window.location.hostname) ? "https://psy.cards" : "";

function readablePath(): string {
  try {
    return decodeURI(window.location.pathname);
  } catch {
    return window.location.pathname;
  }
}

function setLink(card: HTMLElement, href: string): void {
  const link = card.querySelector("a");
  if (link) link.href = origin + href;
  const address = card.querySelector("[data-nf-address]");
  if (address) address.textContent = `psy.cards${href.split("?")[0]}`;
}

export function initNotFoundPage(): void {
  const root = document.querySelector<HTMLElement>("[data-not-found]");
  const list = root?.querySelector<HTMLElement>("[data-nf-list]");
  const template = root?.querySelector<HTMLTemplateElement>("[data-nf-cards]");
  const json = document.getElementById("nf-data")?.textContent;
  if (!root || !list || !template || !json) return;

  const { destinations, fallback, comboRoute } = JSON.parse(json) as PageData;
  const pathname = window.location.pathname;
  const cards = new Map(
    [...template.content.querySelectorAll<HTMLElement>("[data-nf-id]")].map((card) => [card.dataset.nfId!, card])
  );
  const copyCard = (id: string) => cards.get(id)?.cloneNode(true) as HTMLElement | undefined;

  const comboCard = (suggestion: Suggestion): HTMLElement | undefined => {
    const card = copyCard("combo");
    const [a, b] = (suggestion.pair ?? []).map((id) => cards.get(id));
    if (!card || !a || !b) return undefined;
    const title = (half: HTMLElement) => half.querySelector("[data-nf-title]")?.textContent ?? "";
    card.querySelector("[data-nf-title]")!.textContent = `${title(a)} + ${title(b)}`;
    card.style.setProperty("--nf-hue-a", `var(--color-${a.dataset.nfGroup})`);
    card.style.setProperty("--nf-hue-b", `var(--color-${b.dataset.nfGroup})`);
    card.querySelector("[data-nf-art]")!.replaceChildren(
      ...[a, b].flatMap((half) => [...half.querySelector("[data-nf-art]")!.children].map((art) => art.cloneNode(true)))
    );
    return card;
  };

  const suggestions = suggestRoutes(pathname, destinations, { comboRoute });
  const dealt = suggestions.flatMap((suggestion) => {
    const card = suggestion.id === "combo" ? comboCard(suggestion) : copyCard(suggestion.id);
    if (!card) return [];
    setLink(card, suggestion.href);
    return [card];
  });

  if (dealt.length > 0) {
    list.replaceChildren(...dealt);
    root.dataset.matched = "true";
    const { id, score } = suggestions[0]!;
    const isSubstance = id === "combo" || Boolean(cards.get(id)?.dataset.nfGroup);
    root.querySelector<HTMLElement>("[data-nf-check]")!.hidden = score === 1 || !isSubstance;
  } else if (origin) {
    for (const id of fallback) {
      const card = list.querySelector<HTMLElement>(`[data-nf-id="${id}"]`);
      if (card) setLink(card, card.querySelector("a")!.getAttribute("href")!);
    }
  }

  // "/404" itself is no address anyone was looking for.
  const isErrorPage = /^\/(?:[a-z]{2}\/)?404\/?$/.test(pathname);
  if (!isErrorPage) {
    root.querySelector("[data-nf-path]")!.textContent = readablePath();
    // The same address in the other language, which may well exist there.
    document.querySelectorAll<HTMLAnchorElement>("[data-language-switcher] a[data-locale]").forEach((link) => {
      const locale = link.dataset.locale ?? "";
      if (isLocale(locale)) link.href = localePath(locale, stripLocalePrefix(pathname));
    });
  }
  root.querySelector<HTMLElement>("[data-nf-body]")!.hidden = isErrorPage;
  root.dataset.ready = "true";
  initSearchPalette();
}
