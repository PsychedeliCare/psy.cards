const TOOLTIP_GAP = 10;
const VIEWPORT_GUTTER = 8;
const ARROW_INSET = 14;

let tooltipSequence = 0;

function getLegendTrigger(target: EventTarget | null): HTMLButtonElement | null {
  if (!(target instanceof Element)) return null;
  const trigger = target.closest<HTMLButtonElement>("[data-legend-tooltip]");
  return trigger instanceof HTMLButtonElement ? trigger : null;
}

function initRail(rail: HTMLElement): void {
  if (rail.dataset.legendInit === "true") return;
  rail.dataset.legendInit = "true";

  // Remove native title fallbacks once JS takes over so browsers don't show duplicate tooltips.
  for (const trigger of rail.querySelectorAll<HTMLButtonElement>("[data-legend-tooltip]")) {
    trigger.removeAttribute("title");
  }

  let activeTrigger: HTMLButtonElement | null = null;
  let pinnedTrigger: HTMLButtonElement | null = null;
  let tooltip: HTMLSpanElement | null = null;
  let titleEl: HTMLSpanElement | null = null;
  let noteEl: HTMLSpanElement | null = null;
  let hideTimer = 0;
  let positionFrame = 0;

  const cancelHide = () => {
    window.clearTimeout(hideTimer);
    hideTimer = 0;
  };

  const ensureTooltip = () => {
    if (tooltip && titleEl && noteEl) return;

    tooltipSequence += 1;
    tooltip = document.createElement("span");
    tooltip.id = `legend-tooltip-${tooltipSequence}`;
    tooltip.className = "combo-tooltip combo-tooltip--legend";
    tooltip.setAttribute("role", "tooltip");
    tooltip.dataset.open = "false";
    tooltip.dataset.positioned = "false";

    titleEl = document.createElement("span");
    titleEl.className = "combo-tooltip__title";

    noteEl = document.createElement("span");
    noteEl.className = "combo-tooltip__note";

    tooltip.append(titleEl, noteEl);
    document.body.append(tooltip);
  };

  const positionTooltip = () => {
    positionFrame = 0;
    if (!tooltip || !activeTrigger) return;

    const triggerRect = activeTrigger.getBoundingClientRect();
    const tooltipRect = tooltip.getBoundingClientRect();
    const left = Math.max(
      VIEWPORT_GUTTER + tooltipRect.width,
      triggerRect.left - TOOLTIP_GAP
    );
    const triggerCenterY = triggerRect.top + triggerRect.height / 2;
    const maxTop = Math.max(
      VIEWPORT_GUTTER,
      window.innerHeight - VIEWPORT_GUTTER - tooltipRect.height
    );
    const top = Math.max(
      VIEWPORT_GUTTER,
      Math.min(maxTop, triggerCenterY - tooltipRect.height / 2)
    );
    const minArrow = Math.min(ARROW_INSET, tooltipRect.height / 2);
    const maxArrow = Math.max(minArrow, tooltipRect.height - ARROW_INSET);
    const arrowY = Math.max(minArrow, Math.min(maxArrow, triggerCenterY - top));

    tooltip.dataset.placement = "left";
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;
    tooltip.style.setProperty("--tooltip-arrow-y", `${arrowY}px`);
    tooltip.dataset.positioned = "true";
  };

  const schedulePosition = () => {
    window.cancelAnimationFrame(positionFrame);
    positionFrame = window.requestAnimationFrame(positionTooltip);
  };

  const resetActiveTrigger = (trigger: HTMLButtonElement | null) => {
    if (!trigger) return;
    trigger.setAttribute("aria-expanded", "false");
    trigger.removeAttribute("aria-describedby");
  };

  const hide = () => {
    cancelHide();
    window.cancelAnimationFrame(positionFrame);
    positionFrame = 0;
    resetActiveTrigger(activeTrigger);
    activeTrigger = null;
    pinnedTrigger = null;
    if (!tooltip) return;
    tooltip.dataset.open = "false";
    tooltip.dataset.positioned = "false";
  };

  const scheduleHide = () => {
    cancelHide();
    hideTimer = window.setTimeout(hide, 90);
  };

  const show = (trigger: HTMLButtonElement) => {
    cancelHide();
    ensureTooltip();
    if (!tooltip || !titleEl || !noteEl) return;

    if (activeTrigger && activeTrigger !== trigger) {
      resetActiveTrigger(activeTrigger);
    }

    activeTrigger = trigger;
    titleEl.textContent = trigger.dataset.legendTitle ?? "";
    noteEl.textContent = trigger.dataset.legendDescription ?? "";
    noteEl.hidden = !noteEl.textContent;

    const isUnreviewed = trigger.dataset.legendUnreviewed === "true";
    tooltip.className = isUnreviewed
      ? "combo-tooltip combo-tooltip--legend"
      : `combo-tooltip combo-tooltip--legend status-${trigger.dataset.legendStatus ?? "unknown"}`;
    tooltip.dataset.unreviewed = isUnreviewed ? "true" : "false";

    trigger.setAttribute("aria-expanded", "true");
    trigger.setAttribute("aria-describedby", tooltip.id);

    tooltip.dataset.open = "true";
    tooltip.dataset.positioned = "false";
    schedulePosition();
  };

  rail.addEventListener("click", (event) => {
    const trigger = getLegendTrigger(event.target);
    if (!trigger) return;

    if (pinnedTrigger === trigger) {
      hide();
      return;
    }

    pinnedTrigger = trigger;
    show(trigger);
  });

  rail.addEventListener("pointerover", (event) => {
    if (event.pointerType === "touch" || pinnedTrigger) return;
    const trigger = getLegendTrigger(event.target);
    if (!trigger || trigger === getLegendTrigger(event.relatedTarget)) return;
    show(trigger);
  });

  rail.addEventListener("pointerout", (event) => {
    if (pinnedTrigger) return;
    const trigger = getLegendTrigger(event.target);
    if (!trigger || trigger !== activeTrigger) return;
    if (event.relatedTarget instanceof Node && trigger.contains(event.relatedTarget)) return;
    scheduleHide();
  });

  rail.addEventListener("focusin", (event) => {
    const trigger = getLegendTrigger(event.target);
    if (!trigger) return;
    if (pinnedTrigger && pinnedTrigger !== trigger) {
      pinnedTrigger = null;
    }
    show(trigger);
  });

  rail.addEventListener("focusout", (event) => {
    if (pinnedTrigger) return;
    const trigger = getLegendTrigger(event.target);
    if (!trigger || trigger !== activeTrigger) return;
    if (event.relatedTarget instanceof Node && trigger.contains(event.relatedTarget)) return;
    scheduleHide();
  });

  document.addEventListener("pointerdown", (event) => {
    if (!activeTrigger) return;
    const target = event.target;
    if (target instanceof Node && (rail.contains(target) || tooltip?.contains(target))) return;
    hide();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && activeTrigger) {
      const triggerToFocus = pinnedTrigger ?? activeTrigger;
      hide();
      if (document.activeElement === triggerToFocus) {
        triggerToFocus.focus();
      }
    }
  });

  document.addEventListener("scroll", hide, { passive: true, capture: true });
  window.addEventListener("resize", hide, { passive: true });
}

export function initLegendTooltips(root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>("[data-legend-rail]").forEach(initRail);
}
