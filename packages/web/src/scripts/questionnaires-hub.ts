/**
 * Hydrates live localStorage progress badges and Resume / View results labels
 * on the Questionnaires cards inside /extras.
 */
import { fillTemplate, MEQ30_STORAGE_KEY, SPSI_STORAGE_KEY } from "../data/questionnaires";
import { loadMeq30FromStorage, loadSpsiFromStorage, scoreMeq30, scoreSpsi } from "../lib/questionnaires";

function refreshHubCards(): void {
  const cards = document.querySelectorAll<HTMLElement>("[data-questionnaire-card]");
  if (cards.length === 0) return;

  for (const card of cards) {
    const id = card.dataset.questionnaireCard;
    const badge = card.querySelector<HTMLElement>("[data-qn-saved-badge]");
    const ctaText = card.querySelector<HTMLElement>("[data-qn-cta-label]");
    if (!badge || !ctaText) continue;

    const openLabel = card.dataset.labelOpen ?? "Open";
    const resumeLabel = card.dataset.labelResume ?? "Resume";
    const resultsLabel = card.dataset.labelResults ?? "View results";
    const savedTemplate = card.dataset.templateSaved ?? "{answered}/{total}";
    const completedLabel = card.dataset.labelCompleted ?? "Completed";

    let answered = 0;
    let total = 30;
    let complete = false;
    let touched = false;

    if (id === "meq30") {
      const state = loadMeq30FromStorage();
      const scores = scoreMeq30(state);
      answered = scores.answeredCount;
      total = 30;
      complete = scores.complete;
      touched = answered > 0 || Boolean(state.updatedAt);
    } else if (id === "spsi") {
      const state = loadSpsiFromStorage();
      const scores = scoreSpsi(state);
      answered = scores.answeredCoreCount;
      total = 32;
      complete = scores.completeCore;
      touched = answered > 0 || state.tolerability !== null || Boolean(state.updatedAt);
    }

    if (!touched || answered === 0) {
      badge.hidden = true;
      ctaText.textContent = openLabel;
    } else if (complete) {
      badge.hidden = false;
      badge.textContent = completedLabel;
      ctaText.textContent = resultsLabel;
    } else {
      badge.hidden = false;
      badge.textContent = fillTemplate(savedTemplate, { answered, total });
      ctaText.textContent = resumeLabel;
    }
  }
}

export function initQuestionnairesHub(): void {
  refreshHubCards();
  window.addEventListener("pageshow", () => refreshHubCards());
  window.addEventListener("storage", (event) => {
    if (!event.key || event.key === MEQ30_STORAGE_KEY || event.key === SPSI_STORAGE_KEY) {
      refreshHubCards();
    }
  });
}
