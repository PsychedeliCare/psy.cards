/**
 * Client-side modal controller for the combos table.
 *
 * - Intercepts clicks on `[data-substance]` / `[data-combo]` anchors inside
 *   the table (and the card itself, for cross-links between cards).
 * - Substance cards are fetched from `/card/<slug>` pre-rendered fragments.
 * - Combo cards are loaded from the content-hashed combos pack under `/data/`
 *   and rendered client-side so the build does not emit a page per combo.
 * - Supports direct static visits to `/combos?combo=a~b` and SSR visits to
 *   `/:substance`.
 * - Handles Escape, backdrop click, and popstate.
 */

import { animateCardModal, clearCardMotionStyles } from "./card-motion";
import { beginCardPull } from "./card-pull";
import { initStatusTooltips } from "./status-tooltip.ts";
import { lockPageScroll, unlockPageScroll } from "./scroll-lock.ts";
import { dismissCardStack } from "./substance-card.ts";
import { parseCardRoute } from "../lib/card-routes";
import { getPageI18n, getUiString } from "../i18n/client";
import type { ComboCardData as BundledComboCardData } from "../data/combo-card-data";
import { loadComboCard } from "../lib/data-client";
import {
  isUnreviewed,
  type ReviewMeta,
} from "../../../../packages/shared/lib/extension-types";
import type { IconName } from "../data/definitions";
import { statusIcons } from "../data/status-icons";
import { CARD_REQUEST_HEADERS } from "./card-request";
import { CARD_PAGE_EVENT, hostCardPager, prefetchedCard, type CardPageDetail } from "./card-pager";

const DEFAULT_ROOT_ROUTE = "/combos";
const BURNING_MOUNTAIN_HOSTS = new Set(["bm.psy.cards", "burning-mountain.psy.cards"]);
const BURNING_MOUNTAIN_SEGMENT = "burning-mountain";
const LOCALIZED_LOCALES = ["fr", "de", "it", "es", "pt", "pl", "ga"] as const;
let rootRoute = DEFAULT_ROOT_ROUTE;
let cardRoutePrefix = "/card";
let substancePathPrefix = "/";
let returnFocus: HTMLElement | null = null;
let modalOrigin: Element | null = null;
let cancelMotion: (() => void) | undefined;
let navigationToken = 0;
let closing = false;
let backgroundElements: HTMLElement[] = [];
let surfaceUrl = "";
let surfaceTitle = "";
let keepHash = false;

function configureLocaleRoutes(): void {
  const pageI18n = getPageI18n();
  const localePrefix =
    pageI18n && pageI18n.locale !== "en" ? `/${pageI18n.locale}` : "";
  cardRoutePrefix = `${localePrefix}/card`;
  substancePathPrefix = localePrefix ? `${localePrefix}/` : "/";
}

function ensureRoutesConfigured(options: ComboModalOptions = {}): void {
  configureLocaleRoutes();
  if (options.keepHash !== undefined) keepHash = options.keepHash;
  if (!initialised || options.rootRoute) {
    rootRoute = normalizeRootRoute(
      options.rootRoute ?? getPageI18n()?.comboRoute ?? DEFAULT_ROOT_ROUTE
    );
  }
  if (isBurningMountainHost()) {
    rootRoute = normalizeRootRoute(stripBurningMountainSegment(rootRoute));
  }
}

type ComboModalOptions = {
  rootRoute?: string;
  /** Keep the page's `#fragment` (the open slide of a guide) in card URLs. */
  keepHash?: boolean;
};

type ModalTarget =
  | {
      kind: "substance";
      slug: string;
      url: string;
    }
  | {
      kind: "combo";
      slug: string;
      url: string;
    }
  | {
      /** A card that ships with the page, in `<template data-inline-card-template>`. */
      kind: "inline";
      slug: string;
      url: string;
    };

type ComboCardData = BundledComboCardData;

function isSafeSlug(slug: string): boolean {
  return /^[a-z0-9-]+(?:~[a-z0-9-]+)?$/.test(slug);
}

function normalizeRootRoute(route: string | undefined): string {
  if (!route) return DEFAULT_ROOT_ROUTE;
  const withLeadingSlash = route.startsWith("/") ? route : `/${route}`;
  return withLeadingSlash.length > 1 ? withLeadingSlash.replace(/\/+$/, "") : "/";
}

function normalizePathname(pathname: string): string {
  return pathname.length > 1 ? pathname.replace(/\/+$/, "") : "/";
}

function isBurningMountainHost(): boolean {
  return typeof window !== "undefined" && BURNING_MOUNTAIN_HOSTS.has(window.location.hostname);
}

function stripBurningMountainSegment(pathname: string): string {
  const segments = pathname.split("/").filter(Boolean);
  if (segments[0] === BURNING_MOUNTAIN_SEGMENT) {
    segments.shift();
  } else if (LOCALIZED_LOCALES.includes(segments[0] as (typeof LOCALIZED_LOCALES)[number]) && segments[1] === BURNING_MOUNTAIN_SEGMENT) {
    segments.splice(1, 1);
  }

  if (segments.length === 0) return "/";
  if (segments.length === 1 && LOCALIZED_LOCALES.includes(segments[0] as (typeof LOCALIZED_LOCALES)[number])) {
    return `/${segments[0]}/`;
  }
  return `/${segments.join("/")}`;
}

function toPublicPathname(pathname: string): string {
  const normalized = normalizePathname(pathname);
  return isBurningMountainHost()
    ? normalizePathname(stripBurningMountainSegment(normalized))
    : normalized;
}

/**
 * Falls back to a full page load for a card the modal could not show, unless
 * that page is the one already open: this document may be a stand-in for the
 * URL (an old service worker's offline shell), and loading it again would
 * serve the same stand-in, fail the same way and reload forever.
 */
function loadPageInstead(url: string): void {
  const target = new URL(url, window.location.origin);
  const here = new URL(window.location.href);
  if (normalizePathname(target.pathname) === normalizePathname(here.pathname) && target.search === here.search) return;
  window.location.assign(target.href);
}

function currentHash(): string {
  return keepHash ? window.location.hash : "";
}

function comboUrl(slug: string): string {
  return `${rootRoute}?combo=${encodeURIComponent(slug)}${currentHash()}`;
}

function getInlineTemplate(slug: string): HTMLTemplateElement | null {
  return document.querySelector<HTMLTemplateElement>(
    `template[data-inline-card-template="${CSS.escape(slug)}"]`
  );
}

function getInlineTargetFromSlug(slug: string): ModalTarget | null {
  if (!isSafeSlug(slug) || !getInlineTemplate(slug)) return null;
  return {
    kind: "inline",
    slug,
    url: `${rootRoute}?card=${encodeURIComponent(slug)}${currentHash()}`,
  };
}

function getSubstanceSlugFromPath(pathname: string): string | null {
  const path = toPublicPathname(normalizePathname(pathname));
  if (path === "/" || path === rootRoute) return null;

  const parsed = parseCardRoute(path);
  return parsed ? parsed.substanceSlug : null;
}

function getSubstanceTargetFromSlug(slug: string, path: string): ModalTarget {
  return {
    kind: "substance",
    slug,
    url: path,
  };
}

function getSubstanceTargetFromHref(href: string): ModalTarget | null {
  try {
    const url = new URL(href, window.location.origin);
    if (url.origin !== window.location.origin) return null;
    const path = toPublicPathname(url.pathname);
    if (path === "/" || path === rootRoute) return null;
    const slug = getSubstanceSlugFromPath(path);
    if (!slug) return null;
    return getSubstanceTargetFromSlug(slug, path);
  } catch {
    return null;
  }
}

function getComboTargetFromSlug(slug: string): ModalTarget | null {
  if (!slug.includes("~") || !isSafeSlug(slug)) return null;
  return {
    kind: "combo",
    slug,
    url: comboUrl(slug),
  };
}

function getInitialModalTarget(): ModalTarget | null {
  const url = new URL(window.location.href);
  const path = normalizePathname(url.pathname);
  const combo = url.searchParams.get("combo");
  if (path === rootRoute && combo) {
    return getComboTargetFromSlug(combo);
  }
  const card = url.searchParams.get("card");
  if (path === rootRoute && card) return getInlineTargetFromSlug(card);

  const slug = getSubstanceSlugFromPath(path);
  if (!slug) return null;
  if (slug.includes("~")) return getComboTargetFromSlug(slug);

  return getSubstanceTargetFromSlug(slug, path);
}

function getComboTargetFromHref(href: string): ModalTarget | null {
  try {
    const url = new URL(href, window.location.origin);
    if (url.origin !== window.location.origin) return null;
    const path = toPublicPathname(url.pathname);
    if (path !== rootRoute) return null;
    const combo = url.searchParams.get("combo");
    if (!combo) return null;
    return getComboTargetFromSlug(combo);
  } catch {
    return null;
  }
}

function getModalTargetFromHref(href: string): ModalTarget | null {
  return getComboTargetFromHref(href) ?? getSubstanceTargetFromHref(href);
}

function getModalTargetFromAnchor(anchor: HTMLAnchorElement): ModalTarget | null {
  const inlineSlug = anchor.dataset.inlineCard;
  if (inlineSlug) return getInlineTargetFromSlug(inlineSlug);

  const comboSlug = anchor.dataset.combo;
  if (comboSlug) return getComboTargetFromSlug(comboSlug);

  const href = anchor.getAttribute("href");
  if (!href) return null;
  return getModalTargetFromHref(href);
}

async function fetchSubstanceCardFragment(slug: string): Promise<Node | null> {
  // Paging fetches the next card ahead of the swipe (card-pager.ts).
  const ahead = await prefetchedCard(slug);
  if (ahead) {
    const template = document.createElement("template");
    template.innerHTML = ahead;
    return template.content;
  }
  try {
    const res = await fetch(`${cardRoutePrefix}/${slug}`, {
      headers: CARD_REQUEST_HEADERS,
    });
    if (!res.ok) return null;
    const html = await res.text();
    const doc = new DOMParser().parseFromString(html, "text/html");
    const fragment = doc.querySelector("[data-card-fragment]");
    if (!fragment) return null;
    const wrapper = document.createDocumentFragment();
    for (const child of Array.from(fragment.childNodes)) {
      wrapper.appendChild(child);
    }
    return wrapper;
  } catch {
    return null;
  }
}

async function fetchComboData(slug: string): Promise<ComboCardData | null> {
  return loadComboCard(slug);
}

function createSvgIcon(name: IconName, size = "1.05em"): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 256 256");
  svg.setAttribute("width", size);
  svg.setAttribute("height", size);
  svg.setAttribute("fill", "currentColor");
  svg.setAttribute("aria-hidden", "true");

  const icon = statusIcons[name] ?? statusIcons.question;
  const secondary = document.createElementNS("http://www.w3.org/2000/svg", "path");
  secondary.setAttribute("d", icon.secondary);
  secondary.setAttribute("opacity", "0.28");
  const primary = document.createElementNS("http://www.w3.org/2000/svg", "path");
  primary.setAttribute("d", icon.primary);
  svg.append(secondary, primary);

  return svg;
}

function appendText(parent: HTMLElement, text: string): void {
  parent.appendChild(document.createTextNode(text));
}

function createElement<K extends keyof HTMLElementTagNameMap>(
  tagName: K,
  className?: string
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tagName);
  if (className) el.className = className;
  return el;
}

function createMoleculeFigure(
  substances: [ComboCardData["substances"][0], ComboCardData["substances"][1]]
): HTMLElement {
  const figure = createElement("div", "molecule-figure combo-card__molecules");
  figure.setAttribute("aria-hidden", "true");
  figure.dataset.moleculeLayout = "combo";
  figure.dataset.substanceKeys = substances.map((s) => s.key).join("|");
  figure.dataset.smiles = substances.map((s) => s.smiles ?? "").join("|");

  for (const substance of substances) {
    const slot = createElement(
      "div",
      `molecule-slot group-${substance.group ?? "unknown"}`
    );
    slot.dataset.moleculeSlot = "";
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.classList.add("molecule-svg", "gd-mol");
    svg.setAttribute("focusable", "false");
    slot.appendChild(svg);
    figure.appendChild(slot);
  }

  return figure;
}

function createSmilesCitation(): HTMLElement {
  const citation = createElement("p", "smiles-citation");
  appendText(citation, `${getUiString("smilesCitation.prefix", "Structure rendered with ")} `);
  const link = createElement("a");
  link.href = "https://pubs.acs.org/doi/10.1021/acs.jcim.7b00425";
  link.target = "_blank";
  link.rel = "noreferrer noopener";
  link.textContent = getUiString("smilesCitation.tool", "SmilesDrawer");
  citation.appendChild(link);
  return citation;
}

function createUnreviewedBanner(review: ReviewMeta): HTMLElement {
  const aside = createElement("aside", "unreviewed-banner unreviewed-banner--combo");
  aside.setAttribute("role", "note");
  aside.dataset.unreviewedBanner = "";
  aside.dataset.verificationStatus = review.verificationStatus;

  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.setAttribute("viewBox", "0 0 256 256");
  icon.setAttribute("fill", "currentColor");
  icon.setAttribute("aria-hidden", "true");
  icon.setAttribute("class", "unreviewed-banner__icon");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute(
    "d",
    "M221.69 199.77L160 96.92V40h8a8 8 0 0 0 0-16H88a8 8 0 0 0 0 16h8v56.92L34.31 199.77A16 16 0 0 0 48 224h160a16 16 0 0 0 13.72-24.23ZM110.86 103.25A7.93 7.93 0 0 0 112 99.14V40h32v59.14a7.93 7.93 0 0 0 1.14 4.11L183.36 167c-12 2.37-29.07 1.37-51.75-10.11c-15.91-8.05-31.05-12.32-45.22-12.81Z"
  );
  icon.appendChild(path);

  const content = createElement("div", "unreviewed-banner__content");
  const head = createElement("div", "unreviewed-banner__head");
  const title = createElement("strong", "unreviewed-banner__title");
  title.textContent = getUiString("review.bannerTitle", "Not yet peer-reviewed");
  head.appendChild(title);

  const metaParts: string[] = [];
  if (review.verificationStatus === "in-review") {
    metaParts.push(getUiString("review.statusInReview", "In review"));
  }
  if (review.lastUpdated) {
    metaParts.push(review.lastUpdated);
  }
  if (metaParts.length > 0) {
    const meta = createElement("span", "unreviewed-banner__meta");
    meta.textContent = metaParts.join(" · ");
    head.appendChild(meta);
  }

  const body = createElement("p", "unreviewed-banner__body");
  body.textContent = getUiString(
    "review.comboBannerBody",
    "This interaction extends TripSit and has not yet been peer-reviewed. Research carefully before combining."
  );

  content.append(head, body);
  aside.append(icon, content);
  return aside;
}

function createCardContribute(origin: "tripsit" | "extension" = "tripsit"): HTMLElement {
  const isExtension = origin === "extension";
  const section = createElement("section", "card-contribute");

  const contributeLink = createElement("a", "card-contribute-link");
  contributeLink.href = isExtension
    ? "https://github.com/psychedelicare/psy.cards"
    : "https://github.com/TripSit/drugs/issues";
  contributeLink.target = "_blank";
  contributeLink.rel = "noreferrer noopener";
  contributeLink.setAttribute(
    "aria-label",
    `${getUiString("footer.contributeOn", "Contribute on")} GitHub`
  );

  const contributeLabel = createElement("span");
  contributeLabel.textContent = getUiString("footer.contributeOn", "Contribute on");
  contributeLink.appendChild(contributeLabel);

  const githubLogo = document.createElement("img");
  githubLogo.src = "/assets/github-logo.png";
  githubLogo.alt = "GitHub";
  githubLogo.width = 70;
  githubLogo.height = 16;
  githubLogo.loading = "lazy";
  contributeLink.appendChild(githubLogo);

  const notes = createElement("div", "card-contribute-notes");

  const communityNote = createElement("p", "card-contribute-note");
  communityNote.textContent = isExtension
    ? getUiString(
        "review.extensionContributeNote",
        "This entry is a psy.cards extension beyond TripSit, awaiting peer review."
      )
    : getUiString(
        "cardContribute.communityNote",
        "Substance and interaction data is contributed and maintained by the TripSit community."
      );

  const chartNote = createElement("p", "card-contribute-note");
  appendText(
    chartNote,
    getUiString(
      "cardContribute.chartIssuePrefix",
      "Issues with the combo chart itself can be reported on "
    )
  );
  const chartLink = createElement("a");
  chartLink.href = "https://github.com/psychedelicare/psy.cards";
  chartLink.target = "_blank";
  chartLink.rel = "noreferrer noopener";
  chartLink.textContent = getUiString("cardContribute.chartIssueLink", "psy.cards on GitHub");
  chartNote.appendChild(chartLink);
  appendText(chartNote, ".");

  notes.appendChild(communityNote);
  notes.appendChild(chartNote);

  section.appendChild(contributeLink);
  section.appendChild(notes);
  return section;
}

function renderComboCard(data: ComboCardData): HTMLElement {
  const [a, b] = data.substances;
  const unreviewed = isUnreviewed(data.review);
  const badgeShort = getUiString("review.badgeShort", "Not peer-reviewed");
  const hasStructure = Boolean(a.smiles || b.smiles);
  const article = createElement(
    "article",
    `combo-card status-${data.definition.statusKey}`
  );
  article.dataset.cardType = "combo";
  article.dataset.comboKeys = `${a.key}|${b.key}`;
  if (unreviewed) {
    article.dataset.unreviewed = "true";
  }

  const header = createElement("header", "combo-card__head");
  const pair = createElement("h2", "combo-card__pair");

  for (const [index, substance] of [a, b].entries()) {
    if (index > 0) {
      const plus = createElement("i");
      plus.setAttribute("aria-hidden", "true");
      plus.textContent = "+";
      pair.appendChild(plus);
    }

    const link = createElement("a", "combo-card__substance");
    link.href = `${substancePathPrefix}${substance.slug}`;
    link.dataset.substance = `${substancePathPrefix}${substance.slug}`;
    if (isUnreviewed(substance.review)) {
      link.dataset.unreviewed = "true";
      link.title = `${substance.label} — ${badgeShort}`;
    }
    link.textContent = substance.label;
    pair.appendChild(link);
  }

  const statusTip = createElement("span", "status-tip combo-card__status-wrap");
  const tooltipId = `status-tooltip-${data.slug}`;

  const statusChip = createElement("button", "combo-card__status status-chip");
  statusChip.type = "button";
  statusChip.title = data.definition.definition;
  statusChip.setAttribute("aria-describedby", tooltipId);
  statusChip.appendChild(createSvgIcon(data.definition.icon, "1.05em"));
  const statusLabel = createElement("span");
  statusLabel.textContent = data.definition.label;
  statusChip.appendChild(statusLabel);

  const statusTooltip = createElement("span", "status-tooltip");
  statusTooltip.id = tooltipId;
  statusTooltip.setAttribute("role", "tooltip");
  statusTooltip.textContent = data.definition.definition;

  statusTip.append(statusChip, statusTooltip);
  header.append(pair, statusTip);
  article.appendChild(header);

  const sheet = createElement("div", "combo-card__sheet");
  if (hasStructure) {
    sheet.appendChild(createMoleculeFigure([a, b]));
  }

  if (unreviewed && data.review) {
    sheet.appendChild(createUnreviewedBanner(data.review));
  }

  const definition = createElement("p", "definition combo-card__lead");
  definition.textContent = data.definition.definition;
  sheet.appendChild(definition);

  if (data.note) {
    const note = createElement("section", "note");
    const noteHeading = createElement("h3");
    noteHeading.textContent = getUiString("comboCard.noteOnPair", "Note on this pair");
    const text = createElement("p");
    text.textContent = data.note;
    note.append(noteHeading, text);
    sheet.appendChild(note);
  }

  if (data.sources?.length) {
    const sources = createElement("section", "sources");
    const sourcesHeading = createElement("h3");
    sourcesHeading.textContent = getUiString("comboCard.sources", "Sources");
    const list = createElement("ul");

    for (const source of data.sources) {
      const item = createElement("li");
      const link = createElement("a");
      link.href = source.url;
      link.target = "_blank";
      link.rel = "noreferrer noopener";
      link.textContent = source.title;
      item.appendChild(link);

      if (source.author) {
        const author = createElement("span", "author");
        appendText(author, ` — ${source.author}`);
        item.appendChild(author);
      }

      list.appendChild(item);
    }

    sources.append(sourcesHeading, list);
    sheet.appendChild(sources);
  }

  const actions = createElement("section", "actions");
  for (const substance of [a, b]) {
    const link = createElement(
      "a",
      `action-link group-${substance.group ?? "unknown"}`
    );
    link.href = `${substancePathPrefix}${substance.slug}`;
    link.dataset.substance = `${substancePathPrefix}${substance.slug}`;
    if (isUnreviewed(substance.review)) {
      link.dataset.unreviewed = "true";
    }
    link.textContent = getUiString("comboCard.about", "About {label}").replace(
      "{label}",
      substance.label
    );
    actions.appendChild(link);
  }
  sheet.appendChild(actions);

  if (hasStructure) {
    sheet.appendChild(createSmilesCitation());
  }
  sheet.appendChild(createCardContribute(data.review?.origin));
  article.appendChild(sheet);

  return article;
}

async function fetchModalContent(target: ModalTarget): Promise<Node | null> {
  if (target.kind === "substance") {
    return fetchSubstanceCardFragment(target.slug);
  }
  if (target.kind === "inline") {
    const template = getInlineTemplate(target.slug);
    return template ? document.importNode(template.content, true) : null;
  }

  const data = await fetchComboData(target.slug);
  return data ? renderComboCard(data) : null;
}

function ensureModal(): HTMLElement | null {
  let slot = document.querySelector<HTMLElement>("[data-modal-slot]");
  if (!slot) return null;
  let root = slot.querySelector<HTMLElement>("[data-modal-root]");
  if (!root) {
    slot.innerHTML = `
      <div class="modal-root" data-modal-root data-open="false" aria-hidden="true">
        <button type="button" class="modal-backdrop" data-modal-close aria-label="Close" tabindex="-1"></button>
        <div class="modal-panel" role="dialog" aria-modal="true" data-modal-panel tabindex="-1">
          <button type="button" class="modal-close" data-modal-close aria-label="Close">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M18.3 5.71 12 12.01l-6.3-6.3-1.41 1.41L10.59 13.4l-6.3 6.3 1.41 1.41 6.3-6.3 6.3 6.3 1.41-1.41-6.3-6.3 6.3-6.3z"/></svg>
          </button>
          <div class="modal-content" data-modal-content></div>
        </div>
      </div>`;
    root = slot.querySelector<HTMLElement>("[data-modal-root]");
  }
  root?.querySelectorAll("[data-modal-close]").forEach((button) => {
    button.setAttribute("aria-label", getUiString("layout.close", "Close"));
  });
  return root;
}

function setBackgroundInert(inert: boolean): void {
  if (inert) {
    backgroundElements = Array.from(document.body.children).filter(
      (element): element is HTMLElement => element instanceof HTMLElement &&
        !element.matches("script, [data-modal-slot], .search-root, .search-palette, [data-body-dock], [data-body-show], [data-country-picker]") &&
        !element.contains(document.querySelector("[data-modal-root]")) && !element.inert
    );
    for (const element of backgroundElements) element.inert = true;
  } else {
    for (const element of backgroundElements) element.inert = false;
    backgroundElements = [];
  }
}

function openModal(root: HTMLElement, animate = true) {
  cancelMotion?.();
  closing = false;
  const panel = root.querySelector<HTMLElement>("[data-modal-panel]");
  const backdrop = root.querySelector<HTMLElement>(".modal-backdrop");
  const shouldAnimate = animate && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (shouldAnimate) {
    if (panel) panel.style.opacity = "0";
    if (backdrop) backdrop.style.opacity = "0";
  } else {
    clearCardMotionStyles(root);
  }
  root.setAttribute("data-open", "true");
  root.setAttribute("aria-hidden", "false");
  lockPageScroll();
  if (!backgroundElements.length) setBackgroundInert(true);
  panel?.focus({ preventScroll: true });
  if (shouldAnimate) cancelMotion = animateCardModal(root, true, modalOrigin, () => {});
}

function closeModal(root: HTMLElement) {
  ++navigationToken;
  if (closing || root.dataset.open !== "true") return;
  closing = true;
  dismissCardStack();
  root.querySelectorAll<HTMLElement>("[popover]:popover-open").forEach((popover) => {
    popover.hidePopover();
  });
  if (surfaceTitle) document.title = surfaceTitle;
  cancelMotion?.();
  cancelMotion = animateCardModal(root, false, modalOrigin, () => {
    root.setAttribute("data-open", "false");
    root.setAttribute("aria-hidden", "true");
    unlockPageScroll();
    setBackgroundInert(false);
    returnFocus?.focus({ preventScroll: true });
    returnFocus = null;
    modalOrigin = null;
    closing = false;
  });
}

async function navigateToModal(target: ModalTarget, push: boolean, origin?: HTMLElement): Promise<void> {
  const root = ensureModal();
  if (!root) {
    loadPageInstead(target.url);
    return;
  }
  const content = root.querySelector<HTMLElement>("[data-modal-content]");
  if (!content) return;
  const token = ++navigationToken;
  const wasOpen = root.getAttribute("data-open") === "true";
  let pull: ReturnType<typeof beginCardPull> = null;
  if (!wasOpen) {
    if (push) {
      surfaceUrl = window.location.pathname + window.location.search + currentHash();
      surfaceTitle = document.title;
    } else if (!surfaceUrl) {
      surfaceUrl = rootRoute + currentHash();
      surfaceTitle = getUiString("meta.combosTitle", "psy.cards");
    }
    returnFocus = origin ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    modalOrigin = origin?.closest("[data-list-card], [data-stack-card]") ?? origin ?? returnFocus;
    // Header cards start moving at once; the modal joins in when it has loaded.
    if (origin) pull = beginCardPull(modalOrigin);
  }
  const fragment = await fetchModalContent(target);
  if (token !== navigationToken) {
    pull?.cancel();
    return;
  }
  if (!fragment) {
    pull?.cancel();
    loadPageInstead(target.url);
    return;
  }
  cancelMotion?.();
  cancelMotion = undefined;
  // Cross-links replace the current card so closing always returns to its source.
  if (push && !wasOpen) {
    history.pushState({ psyModal: target.url, psyModalPushed: true, psyStackDepth: 0 }, "", target.url);
  } else if (push) {
    history.replaceState({ ...history.state, psyModal: target.url, psyStackDepth: 0 }, "", target.url);
  }
  content.replaceChildren(fragment);
  // A fragment can also be present in the wheel underneath this modal. Scope
  // its IDs so labels and chart controls always target this copy of the card.
  const ids = new Map<string, string>();
  content.querySelectorAll<HTMLElement>("[id]").forEach((element) => {
    const id = `modal-${token}-${element.id}`;
    ids.set(element.id, id);
    element.id = id;
  });
  content.querySelectorAll("[for], [aria-controls], [aria-labelledby], [aria-describedby], [popovertarget], [href^='#'], [xlink\\:href]").forEach((element) => {
    for (const attribute of ["for", "aria-controls", "aria-labelledby", "aria-describedby", "popovertarget"]) {
      const value = element.getAttribute(attribute);
      if (value) element.setAttribute(attribute, value.split(/\s+/).map((id) => ids.get(id) ?? id).join(" "));
    }
    for (const attribute of ["href", "xlink:href"]) {
      const value = element.getAttribute(attribute);
      if (value?.startsWith("#") && ids.has(value.slice(1))) {
        element.setAttribute(attribute, `#${ids.get(value.slice(1))}`);
      }
    }
  });
  // Radio groups (card sides) are scoped by name, not id.
  content.querySelectorAll<HTMLInputElement>("input[type='radio'][name]").forEach((input) => {
    input.name = `modal-${token}-${input.name}`;
  });
  const panel = root.querySelector<HTMLElement>("[data-modal-panel]");
  if (panel) {
    panel.scrollTop = 0;
    const heading = content.querySelector<HTMLElement>("h2");
    // The wheel has a second copy of the card in the page beneath the modal.
    if (heading) {
      heading.id = "modal-card-heading";
      panel.setAttribute("aria-labelledby", heading.id);
      panel.removeAttribute("aria-label");
      const label = heading.textContent?.trim();
      if (label && target.kind === "substance") {
        document.title = `${label} — psy.cards`;
      }
    } else {
      panel.removeAttribute("aria-labelledby");
      panel.setAttribute("aria-label", content.querySelector(".combo-card__pair, .pair")?.textContent?.trim() ?? "psy.cards");
    }
  }
  openModal(root, !wasOpen);
}

export async function openModalFromHref(href: string, push = true): Promise<boolean> {
  ensureRoutesConfigured();
  const target = getModalTargetFromHref(href);
  if (!target) return false;
  await navigateToModal(target, push);
  return true;
}

function isStandaloneCardPage(): boolean {
  return Boolean(document.querySelector("[data-modal-slot][data-standalone-card]"));
}

function handleClose(): void {
  const root = document.querySelector<HTMLElement>("[data-modal-root]");
  if (!root) return;
  const isOpen = root.getAttribute("data-open") === "true";
  if (!isOpen || closing) return;

  if (isStandaloneCardPage()) {
    window.location.assign(rootRoute);
    return;
  }

  closeModal(root);

  // If the URL currently represents a card, restore the table URL.
  const currentUrl = new URL(window.location.href);
  const currentPath = normalizePathname(currentUrl.pathname);
  const hasModalUrl =
    (currentPath === rootRoute &&
      (currentUrl.searchParams.has("combo") || currentUrl.searchParams.has("card"))) ||
    (currentPath !== rootRoute && currentPath !== "/");
  if (hasModalUrl) {
    if (history.state && history.state.psyModalPushed) {
      const stackDepth = Number(history.state.psyStackDepth) || 0;
      history.go(-(stackDepth + 1));
    } else {
      history.replaceState(null, "", surfaceUrl || rootRoute);
    }
  }
}

/** Closes the open card; resolves once the page's own URL is back. */
export function closeComboModal(): Promise<void> {
  const willGoBack = Boolean(history.state?.psyModalPushed);
  return new Promise((resolve) => {
    if (willGoBack) window.addEventListener("popstate", () => resolve(), { once: true });
    handleClose();
    if (!willGoBack) resolve();
  });
}

function handleDelegatedClick(event: MouseEvent): void {
  if (event.defaultPrevented) return;
  if (event.button !== 0) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

  const eventTarget = event.target as Element | null;
  if (!eventTarget) return;
  const anchor = eventTarget.closest<HTMLAnchorElement>(
    "a[data-substance], a[data-combo], a[data-inline-card]"
  );
  if (!anchor) return;

  const href = anchor.getAttribute("href");
  if (!href) return;
  const target = getModalTargetFromAnchor(anchor);
  if (!target) return;

  event.preventDefault();
  dismissCardStack();
  void navigateToModal(target, true, anchor);
}

/** A swipe or an arrow key on the open card asks for the substance next to it. */
function handleCardPage(event: Event): void {
  const root = document.querySelector<HTMLElement>('[data-modal-root][data-open="true"]');
  const deck = event.target;
  if (!root || closing || !(deck instanceof Node) || !root.contains(deck)) return;
  const slug = (event as CustomEvent<CardPageDetail>).detail?.slug;
  if (!slug || slug.includes("~") || !isSafeSlug(slug)) return;
  event.preventDefault();
  dismissCardStack();
  // Like a cross-link, the new card replaces this one: closing returns to the page.
  void navigateToModal(getSubstanceTargetFromSlug(slug, `${substancePathPrefix}${slug}`), true);
}

function handlePopState(): void {
  const root = ensureModal();
  if (!root) return;
  const target = getInitialModalTarget();
  if (!target) {
    if (isStandaloneCardPage()) {
      window.location.assign(rootRoute);
      return;
    }
    closeModal(root);
    return;
  }
  // Navigating within the same substance's nested detail/experience stack
  // (e.g. /lsd/effects/acuity-enhancement -> /lsd/effects -> /lsd) keeps the
  // existing substance card mounted; substance-card.ts syncs the stack.
  if (
    target.kind === "substance" &&
    root.getAttribute("data-open") === "true" &&
    root.querySelector<HTMLElement>("[data-substance-slug]")?.dataset.substanceSlug === target.slug
  ) {
    return;
  }
  void navigateToModal(target, false);
}

function handleKeydown(event: KeyboardEvent): void {
  if (event.defaultPrevented || document.querySelector('.search-palette[data-open="true"]')) return;
  const root = document.querySelector<HTMLElement>("[data-modal-root]");
  if (!root || root.getAttribute("data-open") !== "true") return;
  if (event.key === "Escape") {
    // An open popover (routes, comparison, country picker) closes first.
    if (root.querySelector(":popover-open") || document.querySelector("[data-country-picker]:popover-open")) return;
    event.preventDefault();
    handleClose();
  } else if (event.key === "Tab") {
    const picker = document.querySelector<HTMLElement>("[data-country-picker]:popover-open");
    const panel = root.querySelector<HTMLElement>("[data-modal-panel]")!;
    const selector = 'a[href], button, input, select, textarea, summary, [tabindex="0"]';
    // When the country picker is open, cycle focus inside it; otherwise keep focus in the modal (+ optional dock).
    const scopes = picker
      ? [picker]
      : [
          panel,
          ...Array.from(
            document.querySelectorAll<HTMLElement>("[data-body-dock]:not([hidden]), [data-body-show]:not([hidden])")
          ),
        ];
    const focusable = scopes
      .flatMap((scope) => Array.from(scope.matches(selector) ? [scope] : scope.querySelectorAll<HTMLElement>(selector)))
      .filter((element) => !element.hasAttribute("disabled") && element.tabIndex >= 0 && element.getClientRects().length && getComputedStyle(element).visibility !== "hidden");
    const first = focusable[0];
    const last = focusable.at(-1);
    const activeRoot = picker ?? panel;
    if (event.shiftKey && (document.activeElement === first || document.activeElement === activeRoot)) {
      event.preventDefault(); last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault(); first?.focus();
    }
  }
}

function handleCloseClick(event: MouseEvent): void {
  const target = event.target as Element | null;
  if (!target) return;
  if (target.closest("[data-country-picker]") || document.querySelector("[data-country-picker]:popover-open")) return;
  if (target.closest("[data-modal-close]")) {
    event.preventDefault();
    handleClose();
    return;
  }
  // Substance cards float on the backdrop, so empty space around them is
  // backdrop too, even though it belongs to the (transparent) panel.
  const panel = target.closest("[data-modal-panel]");
  if (
    panel?.querySelector(".psy-deck") &&
    target.matches("[data-modal-panel], [data-modal-content], .substance-card, .psy-deck")
  ) {
    event.preventDefault();
    handleClose();
  }
}

let initialised = false;

export function initComboModal(options: ComboModalOptions = {}): void {
  ensureRoutesConfigured(options);
  if (initialised) return;
  initialised = true;

  history.scrollRestoration = "manual";

  const root = ensureModal();
  if (root && root.getAttribute("data-open") === "true") {
    const heading = root.querySelector<HTMLElement>("[data-modal-content] h2[id]");
    if (heading) root.querySelector("[data-modal-panel]")?.setAttribute("aria-labelledby", heading.id);
    openModal(root, false);
  }

  const initialTarget = getInitialModalTarget();
  if (initialTarget && root?.getAttribute("data-open") !== "true") {
    void navigateToModal(initialTarget, false);
  }

  initStatusTooltips();
  hostCardPager(root?.querySelector<HTMLElement>("[data-modal-content]") ?? null);

  document.addEventListener(CARD_PAGE_EVENT, handleCardPage);
  document.addEventListener("click", handleDelegatedClick);
  document.addEventListener("click", handleCloseClick);
  document.addEventListener("keydown", handleKeydown);
  window.addEventListener("popstate", handlePopState);
}
