/**
 * Client-side controller for the interactive Swiss Psychedelic Side Effects
 * Inventory (SPSI Version 1.0, Calder & Hasler, 2024):
 * - All questions mode, Card-by-card mode, and Results & export mode
 * - Conditional 6-axis follow-up ratings for endorsed ("Yes") side effects
 *   (including Item 29 "During: N/A" and Item 20 support banner)
 * - Custom items 33–35, Tolerability, and Additional Details
 * - Instant localStorage autosave + JSON and CSV export download
 */
import type { Locale } from "../i18n/locales";
import {
  SPSI_CUSTOM_ITEM_NUMBERS,
  SPSI_ITEMS,
  SPSI_STORAGE_KEY,
  fillTemplate,
  type SpsiCausality,
  type SpsiDomainId,
  type SpsiImpact,
  type SpsiSeverity,
  type SpsiTolerability,
} from "../data/questionnaires";
import {
  buildSpsiCsvExport,
  buildSpsiJsonExport,
  clearSpsiStorage,
  createEmptySpsiState,
  emptySpsiItemResponse,
  exportFilenameSlug,
  isItemUnresolved,
  loadSpsiFromStorage,
  saveSpsiToStorage,
  scoreSpsi,
  type SpsiItemResponse,
  type SpsiScoreFilter,
  type SpsiState,
} from "../lib/questionnaires";
import { renderQuestionnaireArt, spsiDomainArtKey } from "../lib/questionnaire-illustrations";
import { triggerFileDownload } from "./questionnaire-download";
import { showToast } from "./toast";

type ViewMode = "list" | "card" | "results";

type SpsiClientPayload = {
  locale: Locale;
  strings: {
    autosaveIdle: string;
    autosavedAt: string;
    storageBlocked: string;
    progressLabel: string;
    markRemainingNo: string;
    copiedToast: string;
    resetConfirm: string;
    resetDone: string;
    itemLabel: string;
    seeResults: string;
    nextItem: string;
    overallFormula: string;
    timingBreakdown: string;
    notSelected: string;
    adverseCount: string;
    neutralCount: string;
    beneficialCount: string;
    noEndorsedYet: string;
    incompleteFollowups: string;
    timingDuring: string;
    timingDuringNa: string;
  };
  tolerabilityLabels: Record<SpsiTolerability, string>;
  items: Record<
    string,
    {
      prompt: string;
      domain: SpsiDomainId;
      domainTitle: string;
      hue: string;
      allowDuring: boolean;
      sensitiveSupport: boolean;
    }
  >;
};

function formatTime(iso: string | null, locale: Locale): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
}

function formatSigned(n: number): string {
  return n > 0 ? `+${n}` : String(n);
}

export function initSpsiPage(): void {
  const root = document.querySelector<HTMLElement>("[data-spsi-page]");
  const payloadEl = document.getElementById("psy-spsi-i18n");
  if (!root || !payloadEl?.textContent) return;

  const payload = JSON.parse(payloadEl.textContent) as SpsiClientPayload;
  const { locale, strings } = payload;

  let state: SpsiState = loadSpsiFromStorage();
  let mode: ViewMode =
    window.location.hash === "#card" ? "card" : window.location.hash === "#results" ? "results" : "list";
  let cardIndex = 0;
  let activeFilter: SpsiScoreFilter = "all";
  let storageOk = true;

  const firstOpen = SPSI_ITEMS.findIndex((item) => {
    const p = state.items[String(item.number)]?.present;
    return p === null || p === undefined;
  });
  if (firstOpen >= 0) cardIndex = firstOpen;

  const autosaveEl = root.querySelector<HTMLElement>("[data-qn-autosave]");
  const autosaveTextEl = root.querySelector<HTMLElement>("[data-qn-autosave-text]");
  const progressFillEl = root.querySelector<HTMLElement>("[data-qn-progress-fill]");
  const progressTextEl = root.querySelector<HTMLElement>("[data-qn-progress-text]");
  const markRemainingBtn = root.querySelector<HTMLButtonElement>("[data-spsi-mark-remaining-no]");

  const listPanel = root.querySelector<HTMLElement>('[data-qn-panel="list"]');
  const cardPanel = root.querySelector<HTMLElement>('[data-qn-panel="card"]');
  const resultsPanel = root.querySelector<HTMLElement>('[data-qn-panel="results"]');

  // Card-by-card elements
  const focusCard = root.querySelector<HTMLElement>("[data-spsi-focus-card]");
  const focusArt = root.querySelector<HTMLElement>("[data-spsi-focus-art]");
  const focusNum = root.querySelector<HTMLElement>("[data-spsi-focus-num]");
  const focusDomain = root.querySelector<HTMLElement>("[data-spsi-focus-domain]");
  const focusPrompt = root.querySelector<HTMLElement>("[data-spsi-focus-prompt]");
  const focusFollowup = root.querySelector<HTMLElement>("[data-spsi-focus-followup]");
  const focusSupport = root.querySelector<HTMLElement>("[data-spsi-focus-support]");
  const focusDuringBtn = focusFollowup?.querySelector<HTMLButtonElement>('[data-spsi-timing="during"]');
  const focusDurationInput = focusFollowup?.querySelector<HTMLInputElement>("[data-spsi-duration]");
  const prevBtn = root.querySelector<HTMLButtonElement>("[data-spsi-prev]");
  const nextBtnLabel = root.querySelector<HTMLElement>("[data-spsi-next-label]");
  const dotButtons = [...root.querySelectorAll<HTMLButtonElement>("[data-spsi-dot]")];

  const metaInputs = [...root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("[data-qn-meta]")];
  const detailsTextarea = root.querySelector<HTMLTextAreaElement>("[data-spsi-additional-details]");

  function ensureItem(num: number): SpsiItemResponse {
    const key = String(num);
    if (!state.items[key]) {
      state.items[key] = emptySpsiItemResponse(num >= 33);
    }
    return state.items[key]!;
  }

  function persist(): void {
    const res = saveSpsiToStorage(state);
    storageOk = res.ok;
    renderAutosave();
  }

  function renderAutosave(): void {
    if (!autosaveEl || !autosaveTextEl) return;
    if (!storageOk) {
      autosaveEl.dataset.blocked = "true";
      delete autosaveEl.dataset.saved;
      autosaveTextEl.textContent = strings.storageBlocked;
      return;
    }
    delete autosaveEl.dataset.blocked;
    if (state.updatedAt) {
      autosaveEl.dataset.saved = "true";
      autosaveTextEl.textContent = fillTemplate(strings.autosavedAt, {
        time: formatTime(state.updatedAt, locale),
      });
    } else {
      delete autosaveEl.dataset.saved;
      autosaveTextEl.textContent = strings.autosaveIdle;
    }
  }

  function setMode(nextMode: ViewMode, updateHash = true): void {
    mode = nextMode;
    for (const btn of root!.querySelectorAll<HTMLButtonElement>("[data-qn-mode]")) {
      btn.setAttribute("aria-selected", String(btn.dataset.qnMode === mode));
    }
    if (listPanel) listPanel.hidden = mode !== "list";
    if (cardPanel) cardPanel.hidden = mode !== "card";
    const scores = scoreSpsi(state);
    if (resultsPanel) {
      resultsPanel.hidden = mode === "card" || (mode === "list" && scores.answeredCoreCount === 0 && scores.yesCount === 0);
    }
    if (updateHash) {
      const nextHash = mode === "list" ? "" : `#${mode}`;
      if (window.location.hash !== nextHash) {
        history.replaceState(null, "", `${window.location.pathname}${window.location.search}${nextHash}`);
      }
    }
  }

  function syncFollowupControls(
    container: HTMLElement,
    resp: SpsiItemResponse | undefined,
    allowDuring: boolean,
    skipActiveInput = true,
  ): void {
    for (const btn of container.querySelectorAll<HTMLButtonElement>("[data-spsi-severity]")) {
      const val = Number(btn.dataset.spsiSeverity);
      btn.setAttribute("aria-pressed", String(resp?.severity === val));
    }
    for (const btn of container.querySelectorAll<HTMLButtonElement>("[data-spsi-impact]")) {
      const val = Number(btn.dataset.spsiImpact);
      btn.setAttribute("aria-pressed", String(resp?.impact === val));
    }
    for (const btn of container.querySelectorAll<HTMLButtonElement>("[data-spsi-causality]")) {
      const val = Number(btn.dataset.spsiCausality);
      btn.setAttribute("aria-pressed", String(resp?.causality === val));
    }
    const duringBtn = container.querySelector<HTMLButtonElement>('[data-spsi-timing="during"]');
    if (duringBtn) {
      duringBtn.disabled = !allowDuring;
      duringBtn.textContent = allowDuring ? strings.timingDuring : strings.timingDuringNa;
      duringBtn.setAttribute("aria-pressed", String(allowDuring && Boolean(resp?.during)));
    }
    const afterBtn = container.querySelector<HTMLButtonElement>('[data-spsi-timing="after"]');
    if (afterBtn) {
      afterBtn.setAttribute("aria-pressed", String(Boolean(resp?.after)));
    }
    const ongoingBtn = container.querySelector<HTMLButtonElement>("[data-spsi-ongoing]");
    if (ongoingBtn) {
      ongoingBtn.setAttribute("aria-pressed", String(isItemUnresolved(resp)));
    }
    const durInput = container.querySelector<HTMLInputElement>("[data-spsi-duration]");
    if (durInput && (!skipActiveInput || document.activeElement !== durInput)) {
      durInput.value = resp?.duration ?? "";
    }
  }

  function renderList(skipActiveInput = true): void {
    const scores = scoreSpsi(state);
    if (markRemainingBtn) {
      if (scores.unansweredCoreCount > 0) {
        markRemainingBtn.hidden = false;
        markRemainingBtn.textContent = fillTemplate(strings.markRemainingNo, {
          count: scores.unansweredCoreCount,
        });
      } else {
        markRemainingBtn.hidden = true;
      }
    }

    for (const itemEl of root!.querySelectorAll<HTMLElement>("[data-spsi-item]")) {
      const num = Number(itemEl.dataset.spsiItem);
      const key = String(num);
      const resp = state.items[key];
      const present = resp?.present ?? null;
      const allowDuring = num !== 29;

      itemEl.dataset.answered = String(present !== null);
      itemEl.dataset.endorsed = String(present === true);

      const noBtn = itemEl.querySelector<HTMLButtonElement>('[data-spsi-choice="no"]');
      const yesBtn = itemEl.querySelector<HTMLButtonElement>('[data-spsi-choice="yes"]');
      noBtn?.setAttribute("aria-pressed", String(present === false));
      yesBtn?.setAttribute("aria-pressed", String(present === true));

      const customLabelInput = itemEl.querySelector<HTMLInputElement>("[data-spsi-custom-label]");
      if (customLabelInput && (!skipActiveInput || document.activeElement !== customLabelInput)) {
        customLabelInput.value = resp?.label ?? "";
      }

      const followup = itemEl.querySelector<HTMLElement>("[data-spsi-followup]");
      if (followup) {
        followup.hidden = present !== true;
        if (present === true) {
          syncFollowupControls(followup, resp, allowDuring, skipActiveInput);
        }
      }

      const support = itemEl.querySelector<HTMLElement>("[data-spsi-support]");
      if (support) {
        support.hidden = present !== true;
      }
    }

    for (const tolBtn of root!.querySelectorAll<HTMLButtonElement>("[data-spsi-tolerability]")) {
      const val = tolBtn.dataset.spsiTolerability as SpsiTolerability;
      tolBtn.setAttribute("aria-pressed", String(state.tolerability === val));
    }

    if (detailsTextarea && (!skipActiveInput || document.activeElement !== detailsTextarea)) {
      detailsTextarea.value = state.additionalDetails;
    }
  }

  function renderFocusCard(skipActiveInput = true): void {
    const item = SPSI_ITEMS[cardIndex];
    if (!item || !focusCard) return;
    const key = String(item.number);
    const info = payload.items[key];
    if (!info) return;
    const resp = state.items[key];
    const present = resp?.present ?? null;

    focusCard.className = `qn-focus-card ${info.hue}`;
    if (focusArt) {
      focusArt.innerHTML = renderQuestionnaireArt(spsiDomainArtKey(info.domain));
    }
    if (focusNum) {
      focusNum.textContent = fillTemplate(strings.itemLabel, { n: `${item.number} / 32` });
    }
    if (focusDomain) {
      focusDomain.textContent = info.domainTitle;
    }
    if (focusPrompt) {
      focusPrompt.textContent = info.prompt;
    }

    const noBtn = focusCard.querySelector<HTMLButtonElement>('[data-spsi-focus-choice="no"]');
    const yesBtn = focusCard.querySelector<HTMLButtonElement>('[data-spsi-focus-choice="yes"]');
    noBtn?.setAttribute("aria-pressed", String(present === false));
    yesBtn?.setAttribute("aria-pressed", String(present === true));

    if (focusSupport) {
      focusSupport.hidden = !(info.sensitiveSupport && present === true);
    }

    if (focusFollowup) {
      focusFollowup.hidden = present !== true;
      if (present === true) {
        syncFollowupControls(focusFollowup, resp, info.allowDuring, skipActiveInput);
      }
    }
    void focusDuringBtn;
    void focusDurationInput;

    if (prevBtn) prevBtn.disabled = cardIndex === 0;
    if (nextBtnLabel) {
      nextBtnLabel.textContent = cardIndex === SPSI_ITEMS.length - 1 ? strings.seeResults : strings.nextItem;
    }

    for (const dot of dotButtons) {
      const idx = Number(dot.dataset.spsiDot);
      const num = idx + 1;
      const p = state.items[String(num)]?.present;
      dot.dataset.done = String(p === true || p === false);
      if (idx === cardIndex) dot.setAttribute("aria-current", "true");
      else dot.removeAttribute("aria-current");
    }
  }

  function renderResults(): void {
    const scores = scoreSpsi(state);
    const summary = scores.byFilter[activeFilter];

    if (progressFillEl) {
      progressFillEl.style.setProperty("--p", (scores.answeredCoreCount / 32).toFixed(4));
    }
    if (progressTextEl) {
      progressTextEl.textContent = fillTemplate(strings.progressLabel, {
        answered: scores.answeredCoreCount,
        total: 32,
      });
    }

    for (const fBtn of root!.querySelectorAll<HTMLButtonElement>("[data-spsi-filter]")) {
      fBtn.setAttribute("aria-selected", String(fBtn.dataset.spsiFilter === activeFilter));
    }

    const setStat = (sel: string, text: string) => {
      const el = root!.querySelector<HTMLElement>(sel);
      if (el) el.textContent = text;
    };

    setStat("[data-spsi-stat-burden]", String(summary.overallBurdenScore));
    setStat(
      "[data-spsi-stat-formula]",
      fillTemplate(strings.overallFormula, {
        severity: summary.totalSeverity,
        impact: formatSigned(summary.totalImpact),
      }),
    );
    setStat("[data-spsi-stat-endorsed]", String(summary.endorsedCount));
    setStat("[data-spsi-stat-severity]", String(summary.totalSeverity));
    setStat("[data-spsi-stat-impact]", formatSigned(summary.totalImpact));
    setStat("[data-spsi-stat-unresolved]", String(summary.unresolvedCount));
    setStat(
      "[data-spsi-stat-timing]",
      fillTemplate(strings.timingBreakdown, {
        during: summary.duringCount,
        after: summary.afterCount,
      }),
    );
    setStat(
      "[data-spsi-stat-tolerability]",
      scores.tolerability ? payload.tolerabilityLabels[scores.tolerability] : strings.notSelected,
    );

    const incompleteWarn = root!.querySelector<HTMLElement>("[data-spsi-incomplete-followups]");
    if (incompleteWarn) {
      incompleteWarn.hidden = summary.incompleteFollowupCount === 0;
      incompleteWarn.textContent = fillTemplate(strings.incompleteFollowups, {
        count: summary.incompleteFollowupCount,
      });
    }

    // Valence stacked spectrum bar
    const totalRatedImpact = summary.adverseCount + summary.neutralCount + summary.beneficialCount;
    const advSeg = root!.querySelector<HTMLElement>("[data-spsi-seg-adverse]");
    const neuSeg = root!.querySelector<HTMLElement>("[data-spsi-seg-neutral]");
    const benSeg = root!.querySelector<HTMLElement>("[data-spsi-seg-beneficial]");
    if (advSeg && neuSeg && benSeg) {
      advSeg.style.width = totalRatedImpact > 0 ? `${(summary.adverseCount / totalRatedImpact) * 100}%` : "0%";
      neuSeg.style.width = totalRatedImpact > 0 ? `${(summary.neutralCount / totalRatedImpact) * 100}%` : "0%";
      benSeg.style.width = totalRatedImpact > 0 ? `${(summary.beneficialCount / totalRatedImpact) * 100}%` : "0%";
    }
    setStat("[data-spsi-leg-adverse]", fillTemplate(strings.adverseCount, { count: summary.adverseCount }));
    setStat("[data-spsi-leg-neutral]", fillTemplate(strings.neutralCount, { count: summary.neutralCount }));
    setStat("[data-spsi-leg-beneficial]", fillTemplate(strings.beneficialCount, { count: summary.beneficialCount }));

    if (resultsPanel) {
      resultsPanel.hidden =
        mode === "card" || (mode === "list" && scores.answeredCoreCount === 0 && scores.yesCount === 0);
    }
  }

  function syncMetaInputsFromState(): void {
    for (const input of metaInputs) {
      const field = input.dataset.qnMeta as keyof SpsiState["meta"];
      if (field && field in state.meta) {
        input.value = state.meta[field];
      }
    }
  }

  function renderAll(skipActiveInput = true): void {
    renderAutosave();
    renderList(skipActiveInput);
    renderFocusCard(skipActiveInput);
    renderResults();
  }

  function setPresence(num: number, present: boolean, advanceIfNoInCardMode = false): void {
    const resp = ensureItem(num);
    resp.present = present;
    persist();
    renderAll();

    if (advanceIfNoInCardMode && !present && mode === "card") {
      window.setTimeout(() => {
        if (cardIndex < SPSI_ITEMS.length - 1) {
          cardIndex += 1;
          renderFocusCard();
        } else {
          setMode("results");
        }
      }, 150);
    }
  }

  function resolveItemNumberFromElement(el: Element): number | null {
    const listItem = el.closest<HTMLElement>("[data-spsi-item]");
    if (listItem) return Number(listItem.dataset.spsiItem);
    if (el.closest("[data-spsi-focus-card]")) {
      return SPSI_ITEMS[cardIndex]?.number ?? null;
    }
    return null;
  }

  root.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;

    const modeBtn = target.closest<HTMLButtonElement>("[data-qn-mode]");
    if (modeBtn) {
      setMode(modeBtn.dataset.qnMode as ViewMode);
      return;
    }

    const choiceBtn = target.closest<HTMLButtonElement>("[data-spsi-choice]");
    if (choiceBtn) {
      const num = resolveItemNumberFromElement(choiceBtn);
      if (num) setPresence(num, choiceBtn.dataset.spsiChoice === "yes", false);
      return;
    }

    const focusChoiceBtn = target.closest<HTMLButtonElement>("[data-spsi-focus-choice]");
    if (focusChoiceBtn) {
      const item = SPSI_ITEMS[cardIndex];
      if (item) setPresence(item.number, focusChoiceBtn.dataset.spsiFocusChoice === "yes", true);
      return;
    }

    const sevBtn = target.closest<HTMLButtonElement>("[data-spsi-severity]");
    if (sevBtn) {
      const num = resolveItemNumberFromElement(sevBtn);
      const val = Number(sevBtn.dataset.spsiSeverity) as SpsiSeverity;
      if (num && (val === 1 || val === 2 || val === 3)) {
        const resp = ensureItem(num);
        resp.present = true;
        resp.severity = resp.severity === val ? null : val;
        persist();
        renderAll();
      }
      return;
    }

    const impBtn = target.closest<HTMLButtonElement>("[data-spsi-impact]");
    if (impBtn) {
      const num = resolveItemNumberFromElement(impBtn);
      const val = Number(impBtn.dataset.spsiImpact) as SpsiImpact;
      if (num && [-2, -1, 0, 1, 2].includes(val)) {
        const resp = ensureItem(num);
        resp.present = true;
        resp.impact = resp.impact === val ? null : val;
        persist();
        renderAll();
      }
      return;
    }

    const causBtn = target.closest<HTMLButtonElement>("[data-spsi-causality]");
    if (causBtn) {
      const num = resolveItemNumberFromElement(causBtn);
      const val = Number(causBtn.dataset.spsiCausality) as SpsiCausality;
      if (num && [0, 1, 2, 3, 4].includes(val)) {
        const resp = ensureItem(num);
        resp.present = true;
        resp.causality = resp.causality === val ? null : val;
        persist();
        renderAll();
      }
      return;
    }

    const timingBtn = target.closest<HTMLButtonElement>("[data-spsi-timing]");
    if (timingBtn && !timingBtn.disabled) {
      const num = resolveItemNumberFromElement(timingBtn);
      const which = timingBtn.dataset.spsiTiming;
      if (num && (which === "during" || which === "after")) {
        const resp = ensureItem(num);
        resp.present = true;
        if (which === "during" && num !== 29) resp.during = !resp.during;
        if (which === "after") resp.after = !resp.after;
        persist();
        renderAll();
      }
      return;
    }

    const ongoingBtn = target.closest<HTMLButtonElement>("[data-spsi-ongoing]");
    if (ongoingBtn) {
      const num = resolveItemNumberFromElement(ongoingBtn);
      if (num) {
        const resp = ensureItem(num);
        resp.present = true;
        resp.ongoing = !resp.ongoing;
        if (resp.ongoing && !resp.duration.trim()) {
          resp.duration = "ongoing";
        } else if (!resp.ongoing && resp.duration.trim().toLowerCase() === "ongoing") {
          resp.duration = "";
        }
        persist();
        renderAll(false);
      }
      return;
    }

    const tolBtn = target.closest<HTMLButtonElement>("[data-spsi-tolerability]");
    if (tolBtn) {
      const val = tolBtn.dataset.spsiTolerability as SpsiTolerability;
      state.tolerability = state.tolerability === val ? null : val;
      persist();
      renderAll();
      return;
    }

    const filterBtn = target.closest<HTMLButtonElement>("[data-spsi-filter]");
    if (filterBtn) {
      activeFilter = filterBtn.dataset.spsiFilter as SpsiScoreFilter;
      renderResults();
      return;
    }

    if (target.closest("[data-spsi-mark-remaining-no]")) {
      for (const item of SPSI_ITEMS) {
        const resp = ensureItem(item.number);
        if (resp.present === null) resp.present = false;
      }
      persist();
      renderAll();
      return;
    }

    const dotBtn = target.closest<HTMLButtonElement>("[data-spsi-dot]");
    if (dotBtn) {
      const idx = Number(dotBtn.dataset.spsiDot);
      if (idx >= 0 && idx < SPSI_ITEMS.length) {
        cardIndex = idx;
        renderFocusCard(false);
      }
      return;
    }

    if (target.closest("[data-spsi-prev]")) {
      if (cardIndex > 0) {
        cardIndex -= 1;
        renderFocusCard(false);
      }
      return;
    }

    if (target.closest("[data-spsi-next]")) {
      if (cardIndex < SPSI_ITEMS.length - 1) {
        cardIndex += 1;
        renderFocusCard(false);
      } else {
        setMode("results");
      }
      return;
    }

    if (target.closest("[data-spsi-export-json]")) {
      const json = JSON.stringify(buildSpsiJsonExport(state, locale), null, 2);
      const slug = exportFilenameSlug("spsi", state.meta.assessmentDate || state.meta.intakeDates);
      triggerFileDownload(`${slug}.json`, json, "application/json;charset=utf-8");
      showToast(fillTemplate(strings.copiedToast, { format: "JSON" }), { variant: "success" });
      return;
    }

    if (target.closest("[data-spsi-export-csv]")) {
      const csv = buildSpsiCsvExport(state, locale);
      const slug = exportFilenameSlug("spsi", state.meta.assessmentDate || state.meta.intakeDates);
      triggerFileDownload(`${slug}.csv`, csv, "text/csv;charset=utf-8");
      showToast(fillTemplate(strings.copiedToast, { format: "CSV" }), { variant: "success" });
      return;
    }

    if (target.closest("[data-spsi-reset]")) {
      if (!window.confirm(strings.resetConfirm)) return;
      clearSpsiStorage();
      state = createEmptySpsiState();
      cardIndex = 0;
      activeFilter = "all";
      syncMetaInputsFromState();
      renderAll(false);
      showToast(strings.resetDone, { variant: "info" });
    }
  });

  root.addEventListener("input", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return;

    if (target.hasAttribute("data-qn-meta")) {
      const field = target.dataset.qnMeta as keyof SpsiState["meta"];
      if (field && field in state.meta) {
        state.meta[field] = target.value;
        persist();
      }
      return;
    }

    if (target.hasAttribute("data-spsi-duration")) {
      const num = resolveItemNumberFromElement(target);
      if (num) {
        const resp = ensureItem(num);
        resp.duration = target.value;
        if (isItemUnresolved(resp)) resp.ongoing = true;
        persist();
        renderResults();
      }
      return;
    }

    if (target.hasAttribute("data-spsi-custom-label")) {
      const num = resolveItemNumberFromElement(target);
      if (num && (SPSI_CUSTOM_ITEM_NUMBERS as readonly number[]).includes(num)) {
        const resp = ensureItem(num);
        resp.label = target.value;
        if (resp.label.trim() !== "" && resp.present === null) {
          resp.present = true;
        }
        persist();
        renderAll(true);
      }
      return;
    }

    if (target.hasAttribute("data-spsi-additional-details")) {
      state.additionalDetails = target.value;
      persist();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (mode !== "card" || event.metaKey || event.ctrlKey || event.altKey) return;
    const active = document.activeElement;
    if (
      active instanceof HTMLInputElement ||
      active instanceof HTMLTextAreaElement ||
      active instanceof HTMLSelectElement
    ) {
      return;
    }
    const key = event.key.toLowerCase();
    const item = SPSI_ITEMS[cardIndex];
    if (!item) return;

    if (key === "n") {
      event.preventDefault();
      setPresence(item.number, false, true);
    } else if (key === "y" || key === "j" || key === "o" || key === "s") {
      event.preventDefault();
      setPresence(item.number, true, false);
    } else if (event.key === "ArrowLeft" && cardIndex > 0) {
      event.preventDefault();
      cardIndex -= 1;
      renderFocusCard(false);
    } else if (event.key === "ArrowRight" && cardIndex < SPSI_ITEMS.length - 1) {
      event.preventDefault();
      cardIndex += 1;
      renderFocusCard(false);
    }
  });

  window.addEventListener("storage", (event) => {
    if (event.key === SPSI_STORAGE_KEY) {
      state = loadSpsiFromStorage();
      syncMetaInputsFromState();
      renderAll(false);
    }
  });

  window.addEventListener("hashchange", () => {
    const next: ViewMode =
      window.location.hash === "#card" ? "card" : window.location.hash === "#results" ? "results" : "list";
    if (next !== mode) setMode(next, false);
  });

  syncMetaInputsFromState();
  setMode(mode, false);
  renderAll(false);
}
