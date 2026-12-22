/**
 * Client-side controller for the interactive MEQ-30 page:
 * - List mode, Card-by-card mode (with keyboard 0–5 & arrow keys), and Results mode
 * - Instant localStorage autosave + cross-tab sync
 * - Live 4-axis Mystical Profile Diamond Radar SVG + subscale bars
 * - JSON and CSV export download
 */
import type { Locale } from "../i18n/locales";
import {
  MEQ30_STORAGE_KEY,
  MEQ_ITEMS,
  MEQ_SUBSCALES,
  fillTemplate,
  type MeqRating,
  type MeqSubscaleId,
} from "../data/questionnaires";
import {
  buildMeq30CsvExport,
  buildMeq30JsonExport,
  clearMeq30Storage,
  createEmptyMeq30State,
  exportFilenameSlug,
  isMeqRating,
  loadMeq30FromStorage,
  saveMeq30ToStorage,
  scoreMeq30,
  type Meq30State,
} from "../lib/questionnaires";
import { meqSubscaleArtKey, renderQuestionnaireArt } from "../lib/questionnaire-illustrations";
import { triggerFileDownload } from "./questionnaire-download";
import { showToast } from "./toast";

type ViewMode = "list" | "card" | "results";

type MeqClientPayload = {
  locale: Locale;
  strings: {
    autosaveIdle: string;
    autosavedAt: string;
    storageBlocked: string;
    progressLabel: string;
    unansweredFilter: string;
    showAllItems: string;
    copiedToast: string;
    resetConfirm: string;
    resetDone: string;
    itemLabel: string;
    seeResults: string;
    nextItem: string;
    meanOutOf5: string;
    percentOfMax: string;
    incompleteNote: string;
    completeYes: string;
    completeNo: string;
    completePending: string;
    thresholdMet: string;
    thresholdBelow: string;
  };
  items: Record<string, { prompt: string; subscale: MeqSubscaleId; subscaleName: string; subscaleShort: string; hue: string }>;
};

function formatTime(iso: string | null, locale: Locale): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
}

function formatDecimal(value: number, locale: Locale, digits = 2): string {
  return value.toLocaleString(locale, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function initMeq30Page(): void {
  const root = document.querySelector<HTMLElement>("[data-meq30-page]");
  const payloadEl = document.getElementById("psy-meq30-i18n");
  if (!root || !payloadEl?.textContent) return;

  const payload = JSON.parse(payloadEl.textContent) as MeqClientPayload;
  const { locale, strings } = payload;

  let state: Meq30State = loadMeq30FromStorage();
  let mode: ViewMode = window.location.hash === "#card" ? "card" : window.location.hash === "#results" ? "results" : "list";
  let cardIndex = 0;
  let unansweredOnly = false;
  let storageOk = true;

  // Jump cardIndex to first unanswered item if resuming
  const firstOpen = MEQ_ITEMS.findIndex((item) => state.answers[String(item.number)] === undefined);
  if (firstOpen >= 0) cardIndex = firstOpen;

  const autosaveEl = root.querySelector<HTMLElement>("[data-qn-autosave]");
  const autosaveTextEl = root.querySelector<HTMLElement>("[data-qn-autosave-text]");
  const progressFillEl = root.querySelector<HTMLElement>("[data-qn-progress-fill]");
  const progressTextEl = root.querySelector<HTMLElement>("[data-qn-progress-text]");
  const filterBtn = root.querySelector<HTMLButtonElement>("[data-meq-filter-unanswered]");

  const listPanel = root.querySelector<HTMLElement>('[data-qn-panel="list"]');
  const cardPanel = root.querySelector<HTMLElement>('[data-qn-panel="card"]');
  const resultsPanel = root.querySelector<HTMLElement>('[data-qn-panel="results"]');

  // Card-by-card elements
  const focusCard = root.querySelector<HTMLElement>("[data-meq-focus-card]");
  const focusArt = root.querySelector<HTMLElement>("[data-meq-focus-art]");
  const focusItemNum = root.querySelector<HTMLElement>("[data-meq-focus-num]");
  const focusSubscale = root.querySelector<HTMLElement>("[data-meq-focus-subscale]");
  const focusPrompt = root.querySelector<HTMLElement>("[data-meq-focus-prompt]");
  const focusButtons = [...root.querySelectorAll<HTMLButtonElement>("[data-meq-focus-rate]")];
  const prevBtn = root.querySelector<HTMLButtonElement>("[data-meq-prev]");
  const nextBtn = root.querySelector<HTMLButtonElement>("[data-meq-next]");
  const nextBtnLabel = root.querySelector<HTMLElement>("[data-meq-next-label]");
  const dotButtons = [...root.querySelectorAll<HTMLButtonElement>("[data-meq-dot]")];

  // Results elements
  const incompleteBanner = root.querySelector<HTMLElement>("[data-meq-incomplete]");
  const totalMeanEl = root.querySelector<HTMLElement>("[data-meq-total-mean]");
  const totalPctEl = root.querySelector<HTMLElement>("[data-meq-total-pct]");
  const completeBanner = root.querySelector<HTMLElement>("[data-meq-complete-banner]");
  const completeBannerText = root.querySelector<HTMLElement>("[data-meq-complete-text]");
  const radarPoly = root.querySelector<SVGPolygonElement>("[data-meq-radar-poly]");
  const radarDots = new Map<MeqSubscaleId, SVGCircleElement>();
  for (const sub of MEQ_SUBSCALES) {
    const circle = root.querySelector<SVGCircleElement>(`[data-meq-radar-dot="${sub.id}"]`);
    if (circle) radarDots.set(sub.id, circle);
  }

  // Session meta inputs
  const metaInputs = [...root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("[data-qn-meta]")];

  function syncMetaInputsFromState(): void {
    for (const input of metaInputs) {
      const field = input.dataset.qnMeta as keyof Meq30State["meta"];
      if (field && field in state.meta) {
        input.value = state.meta[field];
      }
    }
  }

  function persist(): void {
    const res = saveMeq30ToStorage(state);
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
    // Results panel is visible in "results" mode AND below the list in "list" mode once at least 1 item is answered!
    const scores = scoreMeq30(state);
    if (resultsPanel) {
      resultsPanel.hidden = mode === "card" || (mode === "list" && scores.answeredCount === 0);
    }
    if (updateHash) {
      const nextHash = mode === "list" ? "" : `#${mode}`;
      if (window.location.hash !== nextHash) {
        history.replaceState(null, "", `${window.location.pathname}${window.location.search}${nextHash}`);
      }
    }
  }

  function renderFocusCard(): void {
    const item = MEQ_ITEMS[cardIndex];
    if (!item || !focusCard) return;
    const key = String(item.number);
    const info = payload.items[key];
    if (!info) return;

    focusCard.className = `qn-focus-card ${info.hue}`;
    if (focusArt) {
      focusArt.innerHTML = renderQuestionnaireArt(meqSubscaleArtKey(info.subscale));
    }
    if (focusItemNum) {
      focusItemNum.textContent = fillTemplate(strings.itemLabel, { n: `${item.number} / 30` });
    }
    if (focusSubscale) {
      focusSubscale.textContent = info.subscaleName;
    }
    if (focusPrompt) {
      focusPrompt.textContent = info.prompt;
    }

    const currentRating = state.answers[key];
    for (const btn of focusButtons) {
      const val = Number(btn.dataset.meqFocusRate);
      btn.setAttribute("aria-pressed", String(currentRating === val));
    }

    if (prevBtn) prevBtn.disabled = cardIndex === 0;
    if (nextBtnLabel) {
      nextBtnLabel.textContent = cardIndex === MEQ_ITEMS.length - 1 ? strings.seeResults : strings.nextItem;
    }

    for (const dot of dotButtons) {
      const idx = Number(dot.dataset.meqDot);
      const num = idx + 1;
      dot.dataset.done = String(state.answers[String(num)] !== undefined);
      if (idx === cardIndex) dot.setAttribute("aria-current", "true");
      else dot.removeAttribute("aria-current");
    }
  }

  function renderList(): void {
    const scores = scoreMeq30(state);
    const unansweredCount = 30 - scores.answeredCount;

    if (filterBtn) {
      if (scores.answeredCount === 0 || unansweredCount === 0) {
        unansweredOnly = false;
        filterBtn.hidden = true;
      } else {
        filterBtn.hidden = false;
        filterBtn.textContent = unansweredOnly
          ? strings.showAllItems
          : fillTemplate(strings.unansweredFilter, { count: unansweredCount });
      }
    }

    for (const itemEl of root!.querySelectorAll<HTMLElement>("[data-meq-item]")) {
      const key = itemEl.dataset.meqItem!;
      const rating = state.answers[key];
      const answered = rating !== undefined;
      itemEl.dataset.answered = String(answered);
      itemEl.hidden = unansweredOnly && answered;

      for (const btn of itemEl.querySelectorAll<HTMLButtonElement>("[data-meq-rate]")) {
        const val = Number(btn.dataset.meqRate);
        btn.setAttribute("aria-pressed", String(rating === val));
      }
    }
  }

  function renderResults(): void {
    const scores = scoreMeq30(state);

    if (progressFillEl) {
      progressFillEl.style.setProperty("--p", (scores.answeredCount / 30).toFixed(4));
    }
    if (progressTextEl) {
      progressTextEl.textContent = fillTemplate(strings.progressLabel, {
        answered: scores.answeredCount,
        total: 30,
      });
    }

    if (incompleteBanner) {
      incompleteBanner.hidden = scores.complete;
      incompleteBanner.textContent = fillTemplate(strings.incompleteNote, {
        answered: scores.answeredCount,
      });
    }

    if (totalMeanEl) {
      totalMeanEl.textContent = fillTemplate(strings.meanOutOf5, {
        mean: formatDecimal(scores.totalMean, locale, 2),
      });
    }
    if (totalPctEl) {
      totalPctEl.textContent = fillTemplate(strings.percentOfMax, {
        pct: formatDecimal(scores.percentOfMax, locale, 1),
        sum: scores.totalSum,
        max: scores.maxPossibleSum,
      });
    }

    if (completeBanner && completeBannerText) {
      if (!scores.complete) {
        delete completeBanner.dataset.met;
        completeBannerText.textContent = strings.completePending;
      } else if (scores.completeMysticalExperience) {
        completeBanner.dataset.met = "true";
        completeBannerText.textContent = strings.completeYes;
      } else {
        completeBanner.dataset.met = "false";
        completeBannerText.textContent = strings.completeNo;
      }
    }

    // 4-axis Diamond Radar geometry (center 130, 130; max radius 90)
    const cx = 130;
    const cy = 130;
    const maxR = 90;
    const vectors: Record<MeqSubscaleId, [number, number]> = {
      mystical: [0, -1],
      positiveMood: [1, 0],
      transcendence: [0, 1],
      ineffability: [-1, 0],
    };
    const order: MeqSubscaleId[] = ["mystical", "positiveMood", "transcendence", "ineffability"];
    const points: string[] = [];

    for (const subId of order) {
      const sub = scores.subscales[subId];
      const ratio = Math.max(0, Math.min(1, sub.percentOfMax / 100));
      const [vx, vy] = vectors[subId];
      const x = cx + vx * maxR * ratio;
      const y = cy + vy * maxR * ratio;
      points.push(`${x.toFixed(1)},${y.toFixed(1)}`);

      const dot = radarDots.get(subId);
      if (dot) {
        dot.setAttribute("cx", x.toFixed(1));
        dot.setAttribute("cy", y.toFixed(1));
      }

      const row = root!.querySelector<HTMLElement>(`[data-meq-subscale-row="${subId}"]`);
      if (row) {
        const meanNode = row.querySelector<HTMLElement>("[data-sub-mean]");
        const pctNode = row.querySelector<HTMLElement>("[data-sub-pct]");
        const badgeNode = row.querySelector<HTMLElement>("[data-sub-badge]");
        const barFill = row.querySelector<HTMLElement>("[data-sub-bar]");
        if (meanNode) {
          meanNode.textContent = `${formatDecimal(sub.mean, locale, 2)} / 5`;
        }
        if (pctNode) {
          pctNode.textContent = `${formatDecimal(sub.percentOfMax, locale, 0)}% (${sub.sum}/${sub.maxPossible})`;
        }
        if (badgeNode) {
          badgeNode.textContent = sub.meetsCompleteThreshold ? strings.thresholdMet : strings.thresholdBelow;
          badgeNode.classList.toggle("tl-chip--solid", sub.meetsCompleteThreshold);
        }
        if (barFill) {
          barFill.style.setProperty("--pct", String(sub.percentOfMax));
        }
      }
    }

    if (radarPoly) {
      radarPoly.setAttribute("points", points.join(" "));
    }

    if (resultsPanel) {
      resultsPanel.hidden = mode === "card" || (mode === "list" && scores.answeredCount === 0);
    }
  }

  function renderAll(): void {
    renderAutosave();
    renderList();
    renderFocusCard();
    renderResults();
  }

  function rateItem(itemNumber: number, rating: MeqRating, advanceInCardMode = false): void {
    state.answers[String(itemNumber)] = rating;
    persist();
    renderAll();

    if (advanceInCardMode && mode === "card") {
      window.setTimeout(() => {
        if (cardIndex < MEQ_ITEMS.length - 1) {
          cardIndex += 1;
          renderFocusCard();
        } else {
          setMode("results");
        }
      }, 160);
    }
  }

  // Event listeners
  root.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;

    const modeBtn = target.closest<HTMLButtonElement>("[data-qn-mode]");
    if (modeBtn) {
      const m = modeBtn.dataset.qnMode as ViewMode;
      setMode(m);
      return;
    }

    const listRateBtn = target.closest<HTMLButtonElement>("[data-meq-rate]");
    if (listRateBtn) {
      const itemEl = listRateBtn.closest<HTMLElement>("[data-meq-item]");
      const num = Number(itemEl?.dataset.meqItem);
      const val = Number(listRateBtn.dataset.meqRate);
      if (num >= 1 && num <= 30 && isMeqRating(val)) {
        rateItem(num, val, false);
      }
      return;
    }

    const focusRateBtn = target.closest<HTMLButtonElement>("[data-meq-focus-rate]");
    if (focusRateBtn) {
      const val = Number(focusRateBtn.dataset.meqFocusRate);
      const item = MEQ_ITEMS[cardIndex];
      if (item && isMeqRating(val)) {
        rateItem(item.number, val, true);
      }
      return;
    }

    const dotBtn = target.closest<HTMLButtonElement>("[data-meq-dot]");
    if (dotBtn) {
      const idx = Number(dotBtn.dataset.meqDot);
      if (idx >= 0 && idx < MEQ_ITEMS.length) {
        cardIndex = idx;
        renderFocusCard();
      }
      return;
    }

    if (target.closest("[data-meq-prev]")) {
      if (cardIndex > 0) {
        cardIndex -= 1;
        renderFocusCard();
      }
      return;
    }

    if (target.closest("[data-meq-next]")) {
      if (cardIndex < MEQ_ITEMS.length - 1) {
        cardIndex += 1;
        renderFocusCard();
      } else {
        setMode("results");
      }
      return;
    }

    if (target.closest("[data-meq-filter-unanswered]")) {
      unansweredOnly = !unansweredOnly;
      renderList();
      return;
    }

    if (target.closest("[data-meq-export-json]")) {
      const json = JSON.stringify(buildMeq30JsonExport(state, locale), null, 2);
      const slug = exportFilenameSlug("meq-30", state.meta.assessmentDate || state.meta.intakeDates);
      triggerFileDownload(`${slug}.json`, json, "application/json;charset=utf-8");
      showToast(fillTemplate(strings.copiedToast, { format: "JSON" }), { variant: "success" });
      return;
    }

    if (target.closest("[data-meq-export-csv]")) {
      const csv = buildMeq30CsvExport(state, locale);
      const slug = exportFilenameSlug("meq-30", state.meta.assessmentDate || state.meta.intakeDates);
      triggerFileDownload(`${slug}.csv`, csv, "text/csv;charset=utf-8");
      showToast(fillTemplate(strings.copiedToast, { format: "CSV" }), { variant: "success" });
      return;
    }

    if (target.closest("[data-meq-reset]")) {
      if (!window.confirm(strings.resetConfirm)) return;
      clearMeq30Storage();
      state = createEmptyMeq30State();
      cardIndex = 0;
      unansweredOnly = false;
      syncMetaInputsFromState();
      renderAll();
      showToast(strings.resetDone, { variant: "info" });
    }
  });

  for (const input of metaInputs) {
    input.addEventListener("input", () => {
      const field = input.dataset.qnMeta as keyof Meq30State["meta"];
      if (field && field in state.meta) {
        state.meta[field] = input.value;
        persist();
      }
    });
  }

  // Keyboard shortcuts in Card-by-card mode (0–5 to rate, Left/Right arrows to navigate)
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
    if (/^[0-5]$/.test(event.key)) {
      const val = Number(event.key);
      const item = MEQ_ITEMS[cardIndex];
      if (item && isMeqRating(val)) {
        event.preventDefault();
        rateItem(item.number, val, true);
      }
    } else if (event.key === "ArrowLeft" && cardIndex > 0) {
      event.preventDefault();
      cardIndex -= 1;
      renderFocusCard();
    } else if (event.key === "ArrowRight" && cardIndex < MEQ_ITEMS.length - 1) {
      event.preventDefault();
      cardIndex += 1;
      renderFocusCard();
    }
  });

  window.addEventListener("storage", (event) => {
    if (event.key === MEQ30_STORAGE_KEY) {
      state = loadMeq30FromStorage();
      syncMetaInputsFromState();
      renderAll();
    }
  });

  window.addEventListener("hashchange", () => {
    const next: ViewMode =
      window.location.hash === "#card" ? "card" : window.location.hash === "#results" ? "results" : "list";
    if (next !== mode) setMode(next, false);
  });

  syncMetaInputsFromState();
  setMode(mode, false);
  renderAll();
}
