/**
 * Saving an intake to the logbook, with one question first when another
 * substance is still active: the pair's status from the combination chart
 * (`/combo-data/<a~b>.json`). Used by the timeline's "Log this intake" and by
 * the logbook, so the check can never be skipped by using the other door.
 *
 * Nothing new is claimed here: the status, text and note are the chart's.
 */
import { getPageI18n } from "../i18n/client";
import { keyToSlug } from "../data/slug";
import { overlaps } from "../lib/tools/dose-phase";
import type { Intake } from "../lib/tools/log-model";
import { isPersistent, listIntakes, lockState, saveIntake } from "../lib/private-store";
import type { ComboCardData } from "../data/combo-card-data";
import type { ToolSubstance } from "../data/tools-data";
import { h, localeHref, spanText, substanceMap, ui } from "./tools/shared";
import { showToast } from "./toast";

export type NewIntake = Partial<Intake> & Pick<Intake, "substance" | "at">;

/** Back-filled entries older than this aren't checked against the clock. */
const CHECK_WINDOW_MS = 12 * 3_600_000;

async function comboFor(a: string, b: string): Promise<ComboCardData | null> {
  const order = (getPageI18n()?.columns ?? []).map((column) => column.key);
  const [first, second] = order.indexOf(a) <= order.indexOf(b) ? [a, b] : [b, a];
  const url = (x: string, y: string) => localeHref(`/combo-data/${keyToSlug(x)}~${keyToSlug(y)}.json`);
  for (const [x, y] of [[first, second], [second, first]] as const) {
    try {
      const response = await fetch(url(x, y));
      if (response.ok) return (await response.json()) as ComboCardData;
    } catch {
      // Offline without this pair in the offline copy.
    }
  }
  return null;
}

type Finding = { other: Intake; label: string; combo: ComboCardData | null };

function confirmCombination(newLabel: string, findings: Finding[]): Promise<boolean> {
  return new Promise((resolve) => {
    const dialog = h("dialog", { class: "psy-sheet", "aria-labelledby": "psy-intake-guard-title" });
    const comboRoute = getPageI18n()?.comboRoute ?? localeHref("/combos");
    const body = h("div", { class: "psy-sheet__body" });
    findings.forEach((finding, index) => {
      const definition = finding.combo?.definition;
      body.append(
        h(
          "section",
          { class: `psy-sheet__finding status-${definition?.statusKey ?? "unknown"}` },
          h(index === 0 ? "h2" : "h3", {
            id: index === 0 ? "psy-intake-guard-title" : undefined,
            text: ui("clock.comboTitle", { name: finding.label }),
          }),
          h("p", {
            class: "psy-sheet__mute",
            text: ui("clock.comboBody", { span: spanText(finding.other.at), other: newLabel }),
          }),
          definition
            ? h("p", { class: "psy-sheet__status" }, h("span", { text: definition.label }))
            : null,
          h("p", { text: definition ? (finding.combo?.note ?? definition.definition) : ui("clock.comboUnknown") }),
          finding.combo
            ? h("a", {
                href: `${comboRoute}?combo=${encodeURIComponent(finding.combo.slug)}`,
                text: ui("clock.comboOpen"),
              })
            : null,
        ),
      );
    });
    const cancel = h("button", { type: "button", class: "psy-sheet__btn", text: ui("clock.comboCancel") });
    const save = h("button", { type: "button", class: "psy-sheet__btn psy-sheet__btn--quiet", text: ui("clock.comboSave") });
    dialog.append(body, h("div", { class: "psy-sheet__actions" }, save, cancel));

    let answer = false;
    save.addEventListener("click", () => {
      answer = true;
      dialog.close();
    });
    cancel.addEventListener("click", () => dialog.close());
    dialog.addEventListener("close", () => {
      dialog.remove();
      resolve(answer);
    });
    document.body.append(dialog);
    dialog.showModal();
    cancel.focus();
  });
}

function activeOthers(intakes: Intake[], substances: Map<string, ToolSubstance>, input: NewIntake): Intake[] {
  const latest = new Map<string, Intake>();
  for (const intake of intakes) {
    if (intake.id === input.id || intake.substance === input.substance) continue;
    if (!overlaps(input.at, substances.get(input.substance)?.timing, intake.at, substances.get(intake.substance)?.timing)) continue;
    const known = latest.get(intake.substance);
    if (!known || known.at < intake.at) latest.set(intake.substance, intake);
  }
  return [...latest.values()].sort((a, b) => b.at - a.at).slice(0, 4);
}

/**
 * Saves the intake and returns it, or `null` when the logbook is locked or the
 * visitor decided not to log after reading the combination's status.
 */
export async function logIntakeChecked(input: NewIntake): Promise<Intake | null> {
  if ((await lockState()) === "locked") {
    showToast(ui("clock.locked"), { variant: "warning" });
    return null;
  }

  if (Math.abs(Date.now() - input.at) <= CHECK_WINDOW_MS) {
    const [intakes, substances] = await Promise.all([listIntakes(), substanceMap()]);
    const others = activeOthers(intakes, substances, input);
    if (others.length > 0) {
      const findings = await Promise.all(
        others.map(async (other) => ({
          other,
          label: substances.get(other.substance)?.label ?? other.substance,
          combo: await comboFor(input.substance, other.substance),
        })),
      );
      const newLabel = substances.get(input.substance)?.label ?? input.substance;
      if (!(await confirmCombination(newLabel, findings))) return null;
    }
  }

  const saved = await saveIntake(input);
  showToast(ui((await isPersistent()) ? "clock.saved" : "clock.notSaved"), {
    variant: (await isPersistent()) ? "success" : "warning",
  });
  return saved;
}
