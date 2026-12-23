/**
 * Global A6 card-modal host for all mini-apps (/tools/<slug>).
 *
 * Principles enforced:
 * - One A6 card at a time (`--psy-card-w` × `--psy-card-h`, 105 × 148 ratio).
 * - Never nest cards inside another card: secondary content lives on the Back
 *   side (via the Front/Back switcher above the card) or opens as a stacked A6
 *   detail card on top of the base card (e.g. Sources, Grounding, Police info,
 *   Helplines).
 */
import "./ui-sdk.ts";
import { onUiOpenChange } from "./ui-sdk.ts";
import { mergeToolsI18n, getPageI18n, getUiString } from "../i18n/client";
import type { UiMessages } from "../i18n/ui";

const TOOL_PATH_RE = /^\/(?:(fr|de|it|es|pt|pl|ga)\/)?tools\/([a-z]+)\/?$/;

type ToolEntry = {
  html: string;
  messages: UiMessages | null;
};

type Side = "front" | "back";

type DetailRef = {
  id: string;
  title: string;
  el: HTMLElement;
  btn: HTMLButtonElement;
  placeholder: Comment | null;
};

const cache = new Map<string, ToolEntry>();

let initialised = false;
let dialogEl: (HTMLElement & { open?: boolean }) | null = null;
let shellEl: HTMLElement | null = null;
let tabsEl: HTMLElement | null = null;
let frontTabBtn: HTMLButtonElement | null = null;
let backTabBtn: HTMLButtonElement | null = null;
let cardEl: HTMLElement | null = null;
let iconEl: HTMLElement | null = null;
let titleEl: HTMLElement | null = null;
let kickerEl: HTMLElement | null = null;
let sheetEl: HTMLElement | null = null;
let bodyEl: HTMLElement | null = null;
let detailTriggersEl: HTMLElement | null = null;
let detailCardEl: HTMLElement | null = null;
let detailBackBtn: HTMLButtonElement | null = null;
let detailKickerEl: HTMLElement | null = null;
let detailTitleEl: HTMLElement | null = null;
let detailSheetEl: HTMLElement | null = null;
let activeCleanup: (() => void) | null = null;
let activeObserver: MutationObserver | null = null;
let activeBodyAc: AbortController | null = null;
let activeSlug = "";
let activeToolId = "";
let hasBackSide = false;
let activeDetails: DetailRef[] = [];
let openDetail: DetailRef | null = null;
let openToken = 0;
let cssLoaded = false;
let returnUrl: string | null = null;

const CLOSE_SVG =
  '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.3 5.71 12 12.01l-6.3-6.3-1.41 1.41L10.59 13.4l-6.3 6.3 1.41 1.41 6.3-6.3 6.3 6.3 1.41-1.41-6.3-6.3 6.3-6.3z"></path></svg>';
const BACK_SVG =
  '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"></path></svg>';
const CHEVRON_SVG =
  '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M10 6 8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z"></path></svg>';

const CARET_DOWN_SVG =
  '<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M216.49 104.49l-80 80a12 12 0 0 1-17 0l-80-80a12 12 0 0 1 17-17L128 159l71.51-71.52a12 12 0 0 1 17 17Z"></path></svg>';

const BRAND_FOOT =
  `<footer class="tl-modal-foot"><span class="tl-modal-brand"><img src="/favicon.png" alt="" width="14" height="14" />psy.cards</span><button type="button" class="psy-country-btn tl-modal-country" popovertarget="country-picker" data-country-button data-tool-modal-country hidden><span data-country-flag aria-hidden="true">🌍</span><span data-country-name>Country</span>${CARET_DOWN_SVG}</button></footer>`;

function ensureDialog(): void {
  if (dialogEl) return;
  const dialog = document.createElement("ui-dialog") as HTMLElement & { open?: boolean };
  dialog.setAttribute("data-tool-modal-dialog", "");
  dialog.setAttribute("persistent-elements", "[data-country-picker]");
  dialog.innerHTML = `
    <ui-dialog-backdrop class="tl-modal-backdrop" hidden></ui-dialog-backdrop>
    <ui-dialog-viewport class="tl-modal-viewport" hidden>
      <ui-dialog-content class="tl-modal-shell" initial-focus="content" data-active-side="front">
        <div class="tl-modal-tabs" role="tablist" data-tool-modal-tabs hidden>
          <button type="button" role="tab" class="tl-modal-tab" data-tool-side="front" aria-selected="true"></button>
          <button type="button" role="tab" class="tl-modal-tab" data-tool-side="back" aria-selected="false"></button>
        </div>
        <div class="tl-modal-stage" data-tool-modal-stage>
          <div class="tl-modal-card" data-tool-modal-card>
            <header class="tl-modal-head">
              <div class="tl-modal-head__main">
                <span class="tl-modal-head__icon" data-tool-modal-icon aria-hidden="true"></span>
                <div class="tl-modal-head__titles">
                  <p class="tl-modal-head__kicker" data-tool-modal-kicker></p>
                  <ui-dialog-title class="tl-modal-head__title" data-tool-modal-title></ui-dialog-title>
                </div>
              </div>
              <ui-dialog-close>
                <button type="button" class="tl-modal-close" aria-label="Close">${CLOSE_SVG}</button>
              </ui-dialog-close>
            </header>
            <div class="tl-modal-sheet" data-tool-modal-sheet>
              <div class="tl-modal-body" data-tool-modal-body></div>
              <div class="tl-modal-detail-triggers" data-tool-modal-triggers hidden></div>
              ${BRAND_FOOT}
            </div>
          </div>

          <div class="tl-modal-detail" data-tool-modal-detail hidden>
            <header class="tl-modal-head">
              <div class="tl-modal-head__main">
                <button type="button" class="tl-modal-back" data-tool-detail-back aria-label="Back">${BACK_SVG}</button>
                <div class="tl-modal-head__titles">
                  <p class="tl-modal-head__kicker" data-tool-detail-kicker></p>
                  <h2 class="tl-modal-head__title" data-tool-detail-title></h2>
                </div>
              </div>
              <ui-dialog-close>
                <button type="button" class="tl-modal-close" aria-label="Close">${CLOSE_SVG}</button>
              </ui-dialog-close>
            </header>
            <div class="tl-modal-detail-sheet" data-tool-detail-sheet>
              <div class="tl-modal-detail-body" data-tool-detail-body></div>
              ${BRAND_FOOT}
            </div>
          </div>
        </div>
      </ui-dialog-content>
    </ui-dialog-viewport>
  `;
  document.body.append(dialog);

  dialogEl = dialog;
  shellEl = dialog.querySelector<HTMLElement>(".tl-modal-shell");
  tabsEl = dialog.querySelector<HTMLElement>("[data-tool-modal-tabs]");
  frontTabBtn = dialog.querySelector<HTMLButtonElement>('[data-tool-side="front"]');
  backTabBtn = dialog.querySelector<HTMLButtonElement>('[data-tool-side="back"]');
  cardEl = dialog.querySelector<HTMLElement>("[data-tool-modal-card]");
  iconEl = dialog.querySelector<HTMLElement>("[data-tool-modal-icon]");
  titleEl = dialog.querySelector<HTMLElement>("[data-tool-modal-title]");
  kickerEl = dialog.querySelector<HTMLElement>("[data-tool-modal-kicker]");
  sheetEl = dialog.querySelector<HTMLElement>("[data-tool-modal-sheet]");
  bodyEl = dialog.querySelector<HTMLElement>("[data-tool-modal-body]");
  detailTriggersEl = dialog.querySelector<HTMLElement>("[data-tool-modal-triggers]");
  detailCardEl = dialog.querySelector<HTMLElement>("[data-tool-modal-detail]");
  detailBackBtn = dialog.querySelector<HTMLButtonElement>("[data-tool-detail-back]");
  detailKickerEl = dialog.querySelector<HTMLElement>("[data-tool-detail-kicker]");
  detailTitleEl = dialog.querySelector<HTMLElement>("[data-tool-detail-title]");
  detailSheetEl = dialog.querySelector<HTMLElement>("[data-tool-detail-body]");

  const closeLabel = getUiString("layout.close", "Close");
  dialog.querySelectorAll<HTMLButtonElement>(".tl-modal-close").forEach((btn) => {
    btn.setAttribute("aria-label", closeLabel);
  });
  detailBackBtn?.setAttribute("aria-label", getUiString("card.back", "Back"));

  frontTabBtn?.addEventListener("click", () => setSide("front"));
  backTabBtn?.addEventListener("click", () => setSide("back"));
  detailBackBtn?.addEventListener("click", () => closeDetailCard(true));

  // Intercept Escape in capture phase when a stacked detail card is on top.
  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Escape" && openDetail && dialogEl?.open) {
        event.preventDefault();
        event.stopPropagation();
        closeDetailCard(true);
      }
    },
    true,
  );

  onUiOpenChange(dialog, (detail) => {
    if (!detail.value) {
      teardownTool();
      if (isExtrasPage() && returnUrl !== null) {
        const next = returnUrl;
        returnUrl = null;
        if (window.location.href !== next) {
          history.replaceState(null, "", next);
        }
      }
    }
  });
}

function setSide(side: Side): void {
  if (!shellEl) return;
  const target: Side = side === "back" && hasBackSide ? "back" : "front";
  shellEl.dataset.activeSide = target;
  frontTabBtn?.setAttribute("aria-selected", String(target === "front"));
  backTabBtn?.setAttribute("aria-selected", String(target === "back"));
  if (sheetEl) sheetEl.scrollTop = 0;

  // Keep Calm's internal <ui-tabs> panels synchronized with the modal's Front/Back sides.
  if (activeToolId === "calm" && bodyEl) {
    const selfPanel = bodyEl.querySelector<HTMLElement>('[data-panel="self"]');
    const sitterPanel = bodyEl.querySelector<HTMLElement>('[data-panel="sitter"]');
    if (selfPanel) selfPanel.hidden = target !== "front";
    if (sitterPanel) sitterPanel.hidden = target !== "back";
  }
}

function closeDetailCard(restoreFocus = false): void {
  if (!openDetail || !detailCardEl || !shellEl) return;
  const ref = openDetail;
  openDetail = null;

  if (ref.placeholder && ref.placeholder.parentNode) {
    ref.placeholder.parentNode.insertBefore(ref.el, ref.placeholder);
    ref.placeholder.remove();
    ref.placeholder = null;
  }

  detailCardEl.hidden = true;
  delete shellEl.dataset.stackDepth;
  if (cardEl) cardEl.removeAttribute("inert");
  if (detailSheetEl) detailSheetEl.replaceChildren();
  if (restoreFocus) ref.btn.focus();
}

function openDetailCard(ref: DetailRef): void {
  if (!detailCardEl || !detailSheetEl || !detailTitleEl || !detailKickerEl || !shellEl) return;
  if (openDetail === ref) return;
  if (openDetail) closeDetailCard(false);

  const marker = document.createComment(`detail:${ref.id}`);
  ref.el.parentNode?.insertBefore(marker, ref.el);
  ref.placeholder = marker;

  detailKickerEl.textContent = titleEl?.textContent ?? "";
  detailTitleEl.textContent = ref.title;
  detailSheetEl.replaceChildren(ref.el);
  const scroller = detailCardEl.querySelector<HTMLElement>(".tl-modal-detail-sheet");
  if (scroller) scroller.scrollTop = 0;

  openDetail = ref;
  detailCardEl.hidden = false;
  shellEl.dataset.stackDepth = "1";
  cardEl?.setAttribute("inert", "");
  detailBackBtn?.focus();
}

function syncTabsVisibility(): void {
  if (!tabsEl || !bodyEl) return;
  if (!hasBackSide) {
    tabsEl.hidden = true;
    return;
  }
  // Hide Front/Back switcher when viewing a friend's shared Buddy card or when Logbook is locked.
  if (activeToolId === "buddy") {
    const view = bodyEl.querySelector<HTMLElement>("[data-buddy-view]");
    const problem = bodyEl.querySelector<HTMLElement>("[data-buddy-problem]");
    const viewingShared = Boolean((view && !view.hidden) || (problem && !problem.hidden));
    tabsEl.hidden = viewingShared;
    if (viewingShared) setSide("front");
    return;
  }
  if (activeToolId === "logbook") {
    const locked = bodyEl.querySelector<HTMLElement>("[data-log-locked]");
    const isLocked = Boolean(locked && !locked.hidden);
    tabsEl.hidden = isLocked;
    if (isLocked) setSide("front");
    return;
  }
  tabsEl.hidden = false;
}

function syncDetailTriggers(): void {
  if (!detailTriggersEl) return;
  let visibleCount = 0;
  for (const ref of activeDetails) {
    const isOpen = openDetail === ref;
    const isHidden = !isOpen && ref.el.hidden;
    ref.btn.hidden = isHidden;
    if (!isHidden) visibleCount += 1;
  }
  detailTriggersEl.hidden = visibleCount === 0;
}

function wireDetailsAndObservers(): void {
  if (!bodyEl || !detailTriggersEl) return;
  detailTriggersEl.replaceChildren();
  activeDetails = [];

  const nodes = [...bodyEl.querySelectorAll<HTMLElement>("[data-card-detail]")];
  for (const el of nodes) {
    const id = el.dataset.cardDetail ?? "detail";
    const title = el.dataset.detailTitle ?? id;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "tl-modal-detail-btn";
    btn.dataset.openDetail = id;
    btn.innerHTML = `<span></span>${CHEVRON_SVG}`;
    btn.querySelector("span")!.textContent = title;

    const ref: DetailRef = { id, title, el, btn, placeholder: null };
    btn.addEventListener("click", () => openDetailCard(ref));
    detailTriggersEl.append(btn);
    activeDetails.push(ref);
  }

  syncDetailTriggers();
  syncTabsVisibility();

  // Keep dynamic detail buttons (e.g. SOS police/helplines) and Buddy/Logbook states in sync.
  let buddyResultWasHidden = bodyEl.querySelector<HTMLElement>("[data-buddy-result]")?.hidden ?? true;
  const observer = new MutationObserver(() => {
    syncDetailTriggers();
    syncTabsVisibility();
    if (activeToolId === "buddy" && bodyEl) {
      const resultEl = bodyEl.querySelector<HTMLElement>("[data-buddy-result]");
      const nowHidden = resultEl?.hidden ?? true;
      if (buddyResultWasHidden && !nowHidden) {
        setSide("back");
      }
      buddyResultWasHidden = nowHidden;
    }
  });
  for (const ref of activeDetails) {
    observer.observe(ref.el, { attributes: true, attributeFilter: ["hidden"] });
  }
  if (activeToolId === "buddy") {
    for (const sel of ["[data-buddy-view]", "[data-buddy-problem]", "[data-buddy-result]"]) {
      const el = bodyEl.querySelector<HTMLElement>(sel);
      if (el) observer.observe(el, { attributes: true, attributeFilter: ["hidden"] });
    }
  }
  if (activeToolId === "logbook") {
    const locked = bodyEl.querySelector<HTMLElement>("[data-log-locked]");
    if (locked) observer.observe(locked, { attributes: true, attributeFilter: ["hidden"] });
  }
  activeObserver = observer;

  // Smart auto-flip: picking a mushroom strain on Back jumps to Front to show the updated estimate.
  activeBodyAc = new AbortController();
  if (activeToolId === "mushrooms") {
    bodyEl.addEventListener(
      "click",
      (event) => {
        const target = event.target;
        if (target instanceof Element && target.closest("[data-mush-strain-pick]")) {
          setSide("front");
        }
      },
      { signal: activeBodyAc.signal },
    );
  }
}

function isExtrasPage(): boolean {
  return Boolean(document.querySelector("[data-extras-hub]"));
}

function teardownTool(): void {
  ++openToken;
  closeDetailCard(false);
  activeObserver?.disconnect();
  activeObserver = null;
  activeBodyAc?.abort();
  activeBodyAc = null;
  activeCleanup?.();
  activeCleanup = null;
  activeDetails = [];
  activeSlug = "";
  activeToolId = "";
  hasBackSide = false;
  if (shellEl) {
    delete shellEl.dataset.tool;
    delete shellEl.dataset.stackDepth;
    shellEl.dataset.activeSide = "front";
  }
  if (tabsEl) tabsEl.hidden = true;
  if (detailTriggersEl) {
    detailTriggersEl.replaceChildren();
    detailTriggersEl.hidden = true;
  }
  dialogEl?.querySelectorAll<HTMLElement>("[data-tool-modal-country]").forEach((btn) => {
    btn.hidden = true;
  });
  if (bodyEl) bodyEl.replaceChildren();
}

async function ensureToolsCss(): Promise<void> {
  if (cssLoaded) return;
  cssLoaded = true;
  await import("../styles/tools.css");
}

function parseToolHref(href: string): { locale: string; slug: string; hash: string; url: URL } | null {
  try {
    const url = new URL(href, window.location.origin);
    if (url.origin !== window.location.origin) return null;
    const match = url.pathname.match(TOOL_PATH_RE);
    if (!match) return null;
    return {
      locale: match[1] ?? "en",
      slug: match[2]!,
      hash: url.hash,
      url,
    };
  } catch {
    return null;
  }
}

async function fetchTool(locale: string, slug: string): Promise<ToolEntry> {
  const prefix = locale === "en" ? "" : `/${locale}`;
  const path = `${prefix}/tools/${slug}/`;
  const cached = cache.get(path);
  if (cached) return cached;

  const response = await fetch(path, { headers: { "X-Psy-Card": "1" } });
  if (!response.ok) throw new Error(`Failed to load tool ${path}: ${response.status}`);
  const html = await response.text();
  const doc = new DOMParser().parseFromString(html, "text/html");
  const i18nNode = doc.getElementById("psy-tools-i18n");
  let messages: UiMessages | null = null;
  if (i18nNode?.textContent) {
    try {
      messages = JSON.parse(i18nNode.textContent) as UiMessages;
    } catch {
      messages = null;
    }
  }
  const entry = { html, messages };
  cache.set(path, entry);
  return entry;
}

async function mountToolScript(toolId: string, container: HTMLElement): Promise<() => void> {
  switch (toolId) {
    case "sos":
      return (await import("./tools/sos.ts")).initSos(container);
    case "logbook":
      return (await import("./tools/logbook.ts")).initLogbook(container);
    case "calm":
      return (await import("./tools/calm.ts")).initCalm(container);
    case "buddy":
      return (await import("./tools/buddy.ts")).initBuddy(container);
    case "tolerance":
      return (await import("./tools/tolerance.ts")).initTolerance(container);
    case "powder":
      return (await import("./tools/powder.ts")).initPowder(container);
    case "mushrooms":
      return (await import("./tools/mushrooms.ts")).initMushrooms(container);
    case "market":
      return (await import("./tools/market.ts")).initMarket(container);
    case "prompts":
      return (await import("./tools/prompts.ts")).initPrompts(container);
    default:
      return () => {};
  }
}

export async function openToolModal(
  slug: string,
  options: { locale?: string; hash?: string; pushUrl?: boolean } = {},
): Promise<boolean> {
  ensureDialog();
  if (!dialogEl || !shellEl || !bodyEl || !sheetEl || !titleEl || !kickerEl || !iconEl) return false;

  const locale = options.locale ?? getPageI18n()?.locale ?? "en";
  const token = ++openToken;
  closeDetailCard(false);
  activeObserver?.disconnect();
  activeObserver = null;
  activeBodyAc?.abort();
  activeBodyAc = null;
  activeCleanup?.();
  activeCleanup = null;
  activeDetails = [];
  activeSlug = slug;

  kickerEl.textContent = getUiString("landing.navExtras", "Extras");
  titleEl.textContent = slug.charAt(0).toUpperCase() + slug.slice(1);
  iconEl.replaceChildren();
  shellEl.className = "tl-modal-shell";
  shellEl.dataset.activeSide = "front";
  delete shellEl.dataset.stackDepth;
  if (tabsEl) tabsEl.hidden = true;
  if (detailTriggersEl) {
    detailTriggersEl.replaceChildren();
    detailTriggersEl.hidden = true;
  }
  dialogEl.querySelectorAll<HTMLElement>("[data-tool-modal-country]").forEach((btn) => {
    btn.hidden = true;
  });
  bodyEl.innerHTML = `<p class="tl-modal-loading">${getUiString("dial.loading", "Loading…")}</p>`;

  if (options.pushUrl !== false && isExtrasPage()) {
    if (returnUrl === null) returnUrl = window.location.href;
    const nextUrl = new URL(window.location.href);
    nextUrl.searchParams.set("app", slug);
    nextUrl.hash = options.hash ?? "";
    if (nextUrl.href !== window.location.href) {
      history.pushState({ psyToolModal: slug }, "", `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`);
    }
  } else if (options.hash) {
    history.replaceState(history.state, "", `${window.location.pathname}${window.location.search}${options.hash}`);
  }

  dialogEl.open = true;

  try {
    const [entry] = await Promise.all([fetchTool(locale, slug), ensureToolsCss()]);
    if (token !== openToken) return true;

    if (entry.messages) mergeToolsI18n(entry.messages);
    const doc = new DOMParser().parseFromString(entry.html, "text/html");
    const fragment = doc.querySelector<HTMLElement>("[data-tool-card-fragment]");
    if (!fragment) return false;

    const toolId = fragment.dataset.toolId ?? slug;
    const hue = fragment.dataset.toolHue ?? "";
    const title = fragment.dataset.toolTitle ?? slug;
    const frontLabel = fragment.dataset.toolFrontLabel ?? getUiString("home.cardFrontSide", "Front");
    const backLabel = fragment.dataset.toolBackLabel ?? "";

    activeToolId = toolId;
    hasBackSide = Boolean(backLabel);
    shellEl.className = hue ? `tl-modal-shell ${hue}` : "tl-modal-shell";
    shellEl.dataset.tool = toolId;
    titleEl.textContent = title;
    if (frontTabBtn) frontTabBtn.textContent = frontLabel;
    if (backTabBtn) backTabBtn.textContent = backLabel;

    const clone = document.importNode(fragment, true);
    const iconSrc = clone.querySelector<HTMLElement>("[data-tool-card-icon]");
    if (iconSrc) {
      iconEl.replaceChildren(...[...iconSrc.childNodes]);
      iconSrc.remove();
    }
    const lead = clone.querySelector<HTMLElement>("[data-tool-card-lead]");
    if (lead) lead.hidden = false;

    bodyEl.replaceChildren(clone);
    sheetEl.scrollTop = 0;

    const cleanup = await mountToolScript(toolId, clone);
    if (token !== openToken) {
      cleanup();
      return true;
    }
    activeCleanup = cleanup;

    wireDetailsAndObservers();
    const showsCountry = toolId === "sos";
    dialogEl.querySelectorAll<HTMLElement>("[data-tool-modal-country]").forEach((btn) => {
      btn.hidden = !showsCountry;
    });
    const initialSide: Side =
      ((toolId === "calm" && options.hash === "#sitter") ||
        (toolId === "sos" && options.hash === "#recovery")) &&
      hasBackSide
        ? "back"
        : "front";
    setSide(initialSide);
    return true;
  } catch (error) {
    if (token !== openToken) return true;
    console.warn("[tool-modal] failed to open tool:", slug, error);
    dialogEl.open = false;
    return false;
  }
}

export function openToolModalFromHref(href: string): boolean {
  const parsed = parseToolHref(href);
  if (!parsed) return false;
  void openToolModal(parsed.slug, { locale: parsed.locale, hash: parsed.hash });
  return true;
}

export function closeToolModal(): void {
  if (dialogEl?.open) dialogEl.open = false;
}

export function initToolModal(): void {
  if (initialised) return;
  initialised = true;

  document.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    const target = event.target;
    if (!(target instanceof Element)) return;
    const anchor = target.closest<HTMLAnchorElement>("a[href]");
    if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;

    const explicit = anchor.dataset.toolModal;
    const parsed = parseToolHref(anchor.href);
    if (!explicit && !parsed) return;

    event.preventDefault();
    const slug = parsed?.slug ?? explicit!;
    const locale = parsed?.locale ?? getPageI18n()?.locale ?? "en";
    void openToolModal(slug, { locale, hash: parsed?.hash ?? "" });
  });

  window.addEventListener("popstate", () => {
    const params = new URLSearchParams(window.location.search);
    const app = params.get("app");
    if (app && /^[a-z]+$/.test(app)) {
      if (app !== activeSlug) {
        void openToolModal(app, { pushUrl: false, hash: window.location.hash });
      }
    } else if (dialogEl?.open) {
      returnUrl = null;
      dialogEl.open = false;
    }
  });

  const initialApp = new URLSearchParams(window.location.search).get("app");
  if (initialApp && /^[a-z]+$/.test(initialApp) && isExtrasPage()) {
    void openToolModal(initialApp, { pushUrl: false, hash: window.location.hash });
  }
}
