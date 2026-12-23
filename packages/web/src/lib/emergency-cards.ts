/**
 * Printed emergency cards: the first aid every substance card used to repeat,
 * written once on five two-sided A6 cards. Substance cards refer to them by
 * number (data/print-emergency.json).
 */
import config from "../../../../packages/shared/data/print-emergency.json";
import de from "../../../../packages/shared/i18n/emergency-cards/de.json";
import en from "../../../../packages/shared/i18n/emergency-cards/en.json";
import fr from "../../../../packages/shared/i18n/emergency-cards/fr.json";
import it from "../../../../packages/shared/i18n/emergency-cards/it.json";
import es from "../../../../packages/shared/i18n/emergency-cards/es.json";
import pt from "../../../../packages/shared/i18n/emergency-cards/pt.json";
import pl from "../../../../packages/shared/i18n/emergency-cards/pl.json";
import ga from "../../../../packages/shared/i18n/emergency-cards/ga.json";
import type { Locale } from "../i18n/locales";
import { getUiMessages } from "../i18n/load-locale";
import { t } from "../i18n/ui";

export type EmergencyFace = {
  title: string;
  signs?: string;
  /** Pairs: bold lead, then the detail. */
  steps?: string[][];
  dont?: string[];
  note?: string;
  text?: string[];
  small?: string[];
};

type EmergencyMessages = { ui: Record<string, string>; faces: Record<string, EmergencyFace> };
type SubstanceEntry = { cards: string[]; actions: number[]; skipRisks: number[] };

const byLocale: Record<Locale, EmergencyMessages> = { en, de, fr, it, es, pt, pl, ga };
const substances = config.substances as Record<string, SubstanceEntry>;

export const emergencyOrder: string[] = config.order;

export const emergencyIcons: Record<string, string> = {
  unconscious: "ph:bed-fill",
  recovery: "ph:person-simple-bold",
  cpr: "ph:heartbeat-fill",
  opioid: "ph:first-aid-kit-fill",
  heat: "ph:thermometer-hot-fill",
  seizure: "ph:lightning-fill",
  chest: "ph:heart-break-fill",
  panic: "ph:wind-bold",
  call: "ph:phone-call-fill",
  about: "ph:cards-fill",
};

/** Replaces {number} and card references such as {recovery}. */
function fill(text: string, number: string): string {
  return text.replace(/\{(\w+)\}/g, (match, key: string) => {
    if (key === "number") return number;
    const index = emergencyOrder.indexOf(key);
    if (index < 0) throw new Error(`Unknown emergency card reference ${match}`);
    return String(index + 1);
  });
}

function fillAll<T>(value: T, number: string): T {
  if (typeof value === "string") return fill(value, number) as T;
  if (Array.isArray(value)) return value.map((item) => fillAll(item, number)) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, fillAll(item, number)])
    ) as T;
  }
  return value;
}

export function getEmergencyUi(locale: Locale): Record<string, string> {
  return byLocale[locale].ui;
}

export function getEmergencyFace(id: string, locale: Locale): EmergencyFace {
  const number = t(locale, getUiMessages(locale), "card.emergencyNumber");
  return fillAll(byLocale[locale].faces[id], number);
}

export function getSubstanceEmergency(substanceKey: string, locale: Locale) {
  const entry = substances[substanceKey];
  return {
    actions: entry?.actions,
    skipRisks: entry?.skipRisks ?? [],
    cards: (entry?.cards ?? []).map((id) => ({
      number: emergencyOrder.indexOf(id) + 1,
      title: getEmergencyFace(id, locale).title,
    })),
  };
}
