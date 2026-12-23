/**
 * Structure of the /guides/chemsex presentation ("Chemsex" by Uli Mühlan,
 * UPK Basel, 22 slides). Copy lives in
 * packages/shared/i18n/guides/chemsex/<locale>.json (not under i18n/content,
 * whose files the public /sources page lists: the guide is unlisted); this holds
 * what doesn't change with the language: slide order, colours, references,
 * measured values and the links between cards.
 */
import de from "../../../../../packages/shared/i18n/guides/chemsex/de.json";
import en from "../../../../../packages/shared/i18n/guides/chemsex/en.json";
import fr from "../../../../../packages/shared/i18n/guides/chemsex/fr.json";
import it from "../../../../../packages/shared/i18n/guides/chemsex/it.json";
import es from "../../../../../packages/shared/i18n/guides/chemsex/es.json";
import pt from "../../../../../packages/shared/i18n/guides/chemsex/pt.json";
import pl from "../../../../../packages/shared/i18n/guides/chemsex/pl.json";
import ga from "../../../../../packages/shared/i18n/guides/chemsex/ga.json";
import { localePath, type Locale } from "../../i18n/locales";
import { listComboSlugs } from "../combo-card-data";
import { getInteraction } from "../combos";
import { getColumnBySlug, type GroupName } from "../config";
import type { StatusKey } from "../definitions";

export type GuideCopy = typeof de;

const copyByLocale: Record<Locale, GuideCopy> = { de, en, fr, it, es, pt, pl, ga };

export function getGuideCopy(locale: Locale): GuideCopy {
  return copyByLocale[locale];
}

export const GUIDE_PATH = "/guides/chemsex";

/** Category hues of the app, plus extras for drugs and slides the app has no category for. */
export type Hue = GroupName | "vascular" | "neutral" | "alert";

export type SlideId = keyof GuideCopy["slides"];

export type Slide = { id: SlideId; hue: Hue; icon: string; refs: number[] };

export const slides: Slide[] = [
  { id: "cover", hue: "cannabinoid", icon: "ph:heart-duotone", refs: [] },
  { id: "what", hue: "cannabinoid", icon: "ph:chats-circle-duotone", refs: [1, 2, 7] },
  { id: "why", hue: "empathogen", icon: "ph:hand-heart-duotone", refs: [1, 2, 6] },
  { id: "survey", hue: "dissociative", icon: "ph:chart-scatter-duotone", refs: [17] },
  { id: "classes", hue: "cannabinoid", icon: "ph:squares-four-duotone", refs: [1, 2] },
  { id: "meth", hue: "stimulant", icon: "ph:lightning-duotone", refs: [1] },
  { id: "cathinones", hue: "stimulant", icon: "ph:flask-duotone", refs: [1] },
  { id: "pyrovalerones", hue: "stimulant", icon: "ph:fire-duotone", refs: [13, 14] },
  { id: "alcohol", hue: "depressant", icon: "ph:wine-duotone", refs: [15, 16] },
  { id: "ghb", hue: "depressant", icon: "ph:drop-duotone", refs: [1, 4] },
  { id: "cocaineMdma", hue: "empathogen", icon: "ph:brain-duotone", refs: [1] },
  { id: "ketamine", hue: "dissociative", icon: "ph:spiral-duotone", refs: [1] },
  { id: "poppers", hue: "vascular", icon: "ph:wind-duotone", refs: [1, 3, 6] },
  { id: "pde5", hue: "vascular", icon: "ph:pill-duotone", refs: [1, 3, 8] },
  { id: "opioids", hue: "opioid", icon: "ph:pill-duotone", refs: [10, 11, 2] },
  { id: "stimPde5", hue: "stimulant", icon: "ph:heartbeat-duotone", refs: [1, 2, 3] },
  { id: "poppersPde5", hue: "alert", icon: "ph:trend-down-duotone", refs: [3, 8, 9] },
  { id: "interactions", hue: "depressant", icon: "ph:warning-duotone", refs: [1, 3, 4, 5] },
  { id: "harmReduction", hue: "psychedelic", icon: "ph:lifebuoy-duotone", refs: [2, 4, 5] },
  { id: "emergency", hue: "alert", icon: "ph:siren-duotone", refs: [12, 2] },
  { id: "practice", hue: "psychedelic", icon: "ph:compass-duotone", refs: [1, 2, 3, 7] },
  { id: "sources", hue: "neutral", icon: "ph:books-duotone", refs: [] },
];

export const slideNumber = (id: SlideId): number => slides.findIndex((slide) => slide.id === id) + 1;

/* ---------- Measured values ---------- */

/** Lawn et al. 2019, supplementary table S3: −10 … +10. */
export const surveyRows = [
  { id: "alcohol", intimacy: -0.8, desire: 4.5 },
  { id: "cannabis", intimacy: 4.0, desire: 3.7 },
  { id: "cocaine", intimacy: 0.9, desire: 6.0 },
  { id: "ghb-gbl", intimacy: 4.9, desire: 8.1 },
  { id: "ketamine", intimacy: 2.4, desire: 1.7 },
  { id: "mdma", intimacy: 5.8, desire: 5.8 },
  { id: "4-mmc", intimacy: 3.0, desire: 6.3 },
  { id: "methamphetamine", intimacy: 2.4, desire: 7.4 },
  { id: "poppers", intimacy: 2.7, desire: 5.6 },
  { id: "sildenafil", intimacy: 2.5, desire: 5.2 },
] as const;

/** Oliver et al. 2009, table 1: mean maximum fall in mmHg. */
export const gtnStudy = {
  systolic: { placebo: 16.6, sildenafil: 28.7 },
  diastolic: { placebo: 11.2, sildenafil: 22.7 },
} as const;

/** Elimination half-life in hours, as on the slide. */
export const halfLives = { sildenafil: 4, tadalafil: 17.5 } as const;

/* ---------- Cards that only exist in this guide ---------- */

export type GuideSubstanceId = keyof GuideCopy["substances"];

type Timing = { route?: "Oral" | "Insufflated" | "Smoked" | "Intravenous"; value: string };

export type GuideSubstance = {
  hue: Hue;
  molecule: string;
  /** Slide whose effects and risks the card repeats. */
  slide: "meth" | "cathinones" | "pyrovalerones" | "ghb" | "poppers" | "pde5";
  /** TripSit, drugs.json: onset in minutes or hours, duration in hours. */
  onset?: { unit: "minutes" | "hours"; times: Timing[] };
  duration?: { unit: "hours"; times: Timing[] };
  halfLife?: number;
  related: string[];
};

export const guideSubstances: Record<GuideSubstanceId, GuideSubstance> = {
  methamphetamine: {
    hue: "stimulant", molecule: "methamphetamine", slide: "meth",
    onset: { unit: "minutes", times: [{ route: "Oral", value: "20–70" }, { route: "Insufflated", value: "5–10" }, { route: "Smoked", value: "0–2" }, { route: "Intravenous", value: "0–2" }] },
    duration: { unit: "hours", times: [{ route: "Oral", value: "10–12" }, { route: "Insufflated", value: "8–10" }, { route: "Smoked", value: "3–8" }, { route: "Intravenous", value: "4–8" }] },
    related: ["amphetamines", "combo-stimulants-pde5"],
  },
  "2-mmc": {
    hue: "stimulant", molecule: "2-mmc", slide: "cathinones",
    onset: { unit: "minutes", times: [{ route: "Oral", value: "15–45" }, { route: "Insufflated", value: "2–15" }] },
    duration: { unit: "hours", times: [{ route: "Oral", value: "3–5" }, { route: "Insufflated", value: "2–4" }] },
    related: ["3-mmc", "4-mmc"],
  },
  "3-mmc": {
    hue: "stimulant", molecule: "3-mmc", slide: "cathinones",
    onset: { unit: "hours", times: [{ value: "1" }] },
    duration: { unit: "hours", times: [{ value: "4–7" }] },
    related: ["2-mmc", "4-mmc"],
  },
  "4-mmc": {
    hue: "stimulant", molecule: "4-mmc", slide: "cathinones",
    onset: { unit: "minutes", times: [{ value: "15–45" }] },
    duration: { unit: "hours", times: [{ value: "2–3" }] },
    related: ["2-mmc", "3-mmc"],
  },
  mdpv: {
    hue: "stimulant", molecule: "mdpv", slide: "pyrovalerones",
    onset: { unit: "minutes", times: [{ route: "Oral", value: "15–30" }, { route: "Insufflated", value: "5–20" }] },
    duration: { unit: "hours", times: [{ route: "Oral", value: "2–7" }, { route: "Insufflated", value: "2–4" }] },
    related: ["a-pvp", "a-php", "mdphp"],
  },
  "a-pvp": {
    hue: "stimulant", molecule: "a-pvp", slide: "pyrovalerones",
    onset: { unit: "minutes", times: [{ value: "5–15" }] },
    duration: { unit: "hours", times: [{ value: "2–5" }] },
    related: ["a-php", "mdphp", "mdpv"],
  },
  "a-php": {
    hue: "stimulant", molecule: "a-php", slide: "pyrovalerones",
    onset: { unit: "minutes", times: [{ value: "1–10" }] },
    duration: { unit: "hours", times: [{ value: "2–8" }] },
    related: ["a-pvp", "mdphp", "mdpv"],
  },
  mdphp: {
    hue: "stimulant", molecule: "mdphp", slide: "pyrovalerones",
    onset: { unit: "minutes", times: [{ route: "Oral", value: "30–60" }, { route: "Insufflated", value: "5–15" }] },
    duration: { unit: "hours", times: [{ route: "Oral", value: "3–6" }, { route: "Insufflated", value: "2–4" }] },
    related: ["a-pvp", "a-php", "mdpv"],
  },
  gbl: {
    hue: "depressant", molecule: "gbl", slide: "ghb",
    onset: { unit: "minutes", times: [{ value: "10–30" }] },
    duration: { unit: "hours", times: [{ value: "1–2" }] },
    related: ["ghb-gbl", "bdo", "ghb-gbl~alcohol"],
  },
  bdo: {
    hue: "depressant", molecule: "bdo", slide: "ghb",
    onset: { unit: "minutes", times: [{ value: "10–45" }] },
    duration: { unit: "hours", times: [{ value: "3–5" }] },
    related: ["ghb-gbl", "gbl", "ghb-gbl~alcohol"],
  },
  poppers: { hue: "vascular", molecule: "poppers", slide: "poppers", related: ["combo-poppers-pde5", "sildenafil", "tadalafil"] },
  // TripSit lists 4–6 hours for tadalafil, which would read as "gone by then"
  // and contradict the half-life in the talk. These two show the half-life.
  sildenafil: { hue: "vascular", molecule: "sildenafil", slide: "pde5", halfLife: 4, related: ["combo-poppers-pde5", "combo-stimulants-pde5", "combo-ritonavir-pde5"] },
  tadalafil: { hue: "vascular", molecule: "tadalafil", slide: "pde5", halfLife: 17.5, related: ["combo-poppers-pde5", "combo-stimulants-pde5", "combo-ritonavir-pde5"] },
};

export type GuideComboId = keyof GuideCopy["combos"];

/** Pairs outside the TripSit chart, rated as in the talk. */
export const guideCombos: Record<GuideComboId, { status: StatusKey; hues: [Hue, Hue]; molecules: [string, string] | null; related: string[]; refs: number[] }> = {
  "combo-poppers-pde5": { status: "dangerous", hues: ["vascular", "vascular"], molecules: ["poppers", "sildenafil"], related: ["poppers", "sildenafil", "tadalafil"], refs: [3, 8, 9] },
  "combo-stimulants-pde5": { status: "caution", hues: ["stimulant", "vascular"], molecules: ["methamphetamine", "sildenafil"], related: ["methamphetamine", "cocaine", "sildenafil", "tadalafil"], refs: [1, 2, 3] },
  "combo-ritonavir-pde5": { status: "caution", hues: ["neutral", "vascular"], molecules: null, related: ["sildenafil", "tadalafil"], refs: [3, 5] },
};

export type PaperId = keyof GuideCopy["papers"];
export type PersonId = "muehlan" | "schifano" | "busardo" | "jones" | "pepper" | "sniadach" | "kloner" | "oliver" | "marusich" | "van-amsterdam" | "lawn";

export type Paper = {
  id: PaperId;
  kind: keyof GuideCopy["card"]["paperKinds"];
  title: string;
  /** Short form for chips. */
  short: string;
  authors?: string;
  publisher: string;
  year?: number;
  doi?: string;
  url?: string;
  people?: PersonId[];
};

export const papers: Paper[] = [
  { id: "1", kind: "review", short: "Schifano et al.", year: 2025, title: "Drugs Used in “Chemsex”/Sexualized Drug Behaviour—Overview of the Related Clinical Psychopharmacological Issues", authors: "Schifano F, Bonaccorso S, Arillotta D, Guirguis A, Corkery J, Floresta G, Papanti Pelletier GD, Scherbaum N, Schifano N", publisher: "Brain Sciences 15(5):424", doi: "10.3390/brainsci15050424", people: ["schifano"] },
  { id: "2", kind: "guideline", short: "NYSDOH AIDS Institute", title: "Chemsex: Questions and Answers", publisher: "NYSDOH AIDS Institute", url: "https://www.hivguidelines.org/guideline/chemsex/" },
  { id: "3", kind: "label", short: "FDA: Viagra", year: 2017, title: "Viagra (sildenafil) Prescribing Information", publisher: "U.S. Food and Drug Administration", url: "https://www.accessdata.fda.gov/drugsatfda_docs/label/2017/020895s048lbl.pdf" },
  { id: "4", kind: "review", short: "Busardò & Jones", year: 2015, title: "GHB Pharmacology and Toxicology: Acute Intoxication, Concentrations in Blood and Urine in Forensic Cases and Treatment of the Withdrawal Syndrome", authors: "Busardò FP, Jones AW", publisher: "Current Neuropharmacology 13(1):47–70", doi: "10.2174/1570159X13666141210215423", people: ["busardo", "jones"] },
  { id: "5", kind: "database", short: "HIV Drug Interactions", title: "HIV Drug Interactions", publisher: "University of Liverpool", url: "https://www.hiv-druginteractions.org/" },
  { id: "6", kind: "study", short: "Pepper et al.", year: 2024, title: "Use of poppers (nitrite inhalants) among young men who have sex with men with HIV: A clinic-based qualitative study", authors: "Pepper N, Zúñiga ML, Corliss HL", publisher: "BMC Public Health 24:1741", doi: "10.1186/s12889-024-19284-1", people: ["pepper"] },
  { id: "7", kind: "review", short: "Śniadach et al.", year: 2025, title: "Chemsex as a Diagnostic Challenge: Toward Recognition in ICD-12 and Integrated Treatment Approaches—A Narrative Review", authors: "Śniadach J, Orlof W, Sołowiej-Chmiel J, Kicman A, Szymkowiak S, Waszkiewicz N", publisher: "Journal of Clinical Medicine 14(17):6275", doi: "10.3390/jcm14176275", people: ["sniadach"] },
  { id: "8", kind: "study", short: "Kloner et al.", year: 2003, title: "Time course of the interaction between tadalafil and nitrates", authors: "Kloner RA, Hutter AM, Emmick JT, Mitchell MI, Denne J, Jackson G", publisher: "Journal of the American College of Cardiology 42(10):1855–1860", doi: "10.1016/j.jacc.2003.09.023", people: ["kloner"] },
  { id: "9", kind: "study", short: "Oliver et al.", year: 2009, title: "Time-dependent interactions of the hypotensive effects of sildenafil citrate and sublingual glyceryl trinitrate", authors: "Oliver JJ, Kerr DM, Webb DJ", publisher: "British Journal of Clinical Pharmacology 67(4):403–412", doi: "10.1111/j.1365-2125.2009.03375.x", people: ["oliver"] },
  { id: "10", kind: "guideline", short: "EAU Guidelines", year: 2026, title: "Sexual and Reproductive Health: Disorders of Ejaculation", publisher: "European Association of Urology", url: "https://uroweb.org/guidelines/sexual-and-reproductive-health/chapter/disorders-of-ejaculation" },
  { id: "11", kind: "label", short: "DailyMed: Tramadol", title: "Tramadol hydrochloride prescribing information", publisher: "DailyMed, U.S. National Library of Medicine", url: "https://dailymed.nlm.nih.gov/dailymed/" },
  { id: "12", kind: "guideline", short: "SRC: BLS-AED", year: 2025, title: "BLS-AED-SRC algorithm", publisher: "Swiss Resuscitation Council", url: "https://www.resuscitation.ch/" },
  { id: "13", kind: "report", short: "ACMD", year: 2025, title: "Synthetic cathinones: an updated harms assessment", publisher: "Advisory Council on the Misuse of Drugs, UK", url: "https://www.gov.uk/government/publications/synthetic-cathinones-an-updated-harms-assessment" },
  { id: "14", kind: "study", short: "Marusich et al.", year: 2014, title: "Pharmacology of novel synthetic stimulants structurally related to the “bath salts” constituent 3,4-methylenedioxypyrovalerone (MDPV)", authors: "Marusich JA, Antonazzo KR, Wiley JL, Blough BE, Partilla JS, Baumann MH", publisher: "Neuropharmacology 87:206–213", doi: "10.1016/j.neuropharm.2014.02.016", people: ["marusich"] },
  { id: "15", kind: "guideline", short: "NIAAA", title: "Alcohol-Medication Interactions: Potentially Dangerous Mixes", publisher: "National Institute on Alcohol Abuse and Alcoholism", url: "https://www.niaaa.nih.gov/health-professionals-communities/core-resource-on-alcohol/alcohol-medication-interactions-potentially-dangerous-mixes" },
  { id: "16", kind: "review", short: "van Amsterdam et al.", year: 2024, title: "Cardiovascular Risks of Simultaneous Use of Alcohol and Cocaine—A Systematic Review", authors: "van Amsterdam J, Gresnigt FMJ, van den Brink W", publisher: "Journal of Clinical Medicine 13(5):1475", doi: "10.3390/jcm13051475", people: ["van-amsterdam"] },
  { id: "17", kind: "study", short: "Lawn et al.", year: 2019, title: "Substance-Linked Sex in Heterosexual, Homosexual, and Bisexual Men and Women: An Online, Cross-Sectional “Global Drug Survey” Report", authors: "Lawn W, Aldridge A, Xia R, Winstock AR", publisher: "The Journal of Sexual Medicine 16(5):721–732", doi: "10.1016/j.jsxm.2019.02.018", people: ["lawn"] },
];

export const paperById = new Map(papers.map((paper) => [paper.id, paper]));

export const furtherReading = [
  { name: "EUDA", url: "https://www.euda.europa.eu/" },
  { name: "Deutsche Aidshilfe", url: "https://www.aidshilfe.de/" },
];

export type Person = { id: PersonId; name: string; initials: string; hue: Hue; affiliation: string; orcid?: string; speaker?: boolean };

/** Affiliations as printed on the cited paper. */
export const people: Person[] = [
  { id: "muehlan", name: "Uli Mühlan", initials: "UM", hue: "cannabinoid", affiliation: "Universitäre Psychiatrische Kliniken Basel (UPK)", speaker: true },
  { id: "schifano", name: "Fabrizio Schifano", initials: "FS", hue: "stimulant", affiliation: "University of Hertfordshire", orcid: "0000-0002-4178-5401" },
  { id: "busardo", name: "Francesco Paolo Busardò", initials: "FB", hue: "depressant", affiliation: "Sapienza University of Rome", orcid: "0000-0002-3082-4532" },
  { id: "jones", name: "Alan Wayne Jones", initials: "AJ", hue: "depressant", affiliation: "Linköping University", orcid: "0000-0002-9558-0081" },
  { id: "pepper", name: "Nicole Pepper", initials: "NP", hue: "vascular", affiliation: "University of California San Diego", orcid: "0000-0001-6935-9909" },
  { id: "sniadach", name: "Justyna Śniadach", initials: "JŚ", hue: "cannabinoid", affiliation: "Medical University of Białystok", orcid: "0000-0001-5668-9044" },
  { id: "kloner", name: "Robert A. Kloner", initials: "RK", hue: "vascular", affiliation: "University of Southern California, Good Samaritan Hospital", orcid: "0000-0002-6258-0544" },
  { id: "oliver", name: "James J. Oliver", initials: "JO", hue: "vascular", affiliation: "Queen's Medical Research Institute, Edinburgh" },
  { id: "marusich", name: "Julie A. Marusich", initials: "JM", hue: "stimulant", affiliation: "RTI International", orcid: "0000-0002-0203-4867" },
  { id: "van-amsterdam", name: "Jan van Amsterdam", initials: "JA", hue: "depressant", affiliation: "Amsterdam UMC", orcid: "0000-0002-8847-4387" },
  { id: "lawn", name: "Will Lawn", initials: "WL", hue: "dissociative", affiliation: "University College London", orcid: "0000-0002-0143-2724" },
];

export const personById = new Map(people.map((person) => [person.id, person]));

/** Logos on the cover. Only organisations whose site could be confirmed link out. */
export const partnerLogos = [
  { src: "unibas", name: "Universität Basel", width: 480, height: 153, url: "https://www.unibas.ch/" },
  { src: "upk", name: "Universitäre Psychiatrische Kliniken Basel", width: 480, height: 149, url: "https://www.upk.ch/" },
  { src: "subsdance", name: "SubsDance Basel", width: 235, height: 200 },
  { src: "pzn", name: "Psychiatrisches Zentrum Nordbaden", width: 348, height: 200, url: "https://www.pzn-wiesloch.de/" },
  { src: "take", name: "take", width: 295, height: 200 },
  { src: "harmless", name: "HarmLess", width: 294, height: 200 },
  { src: "everave", name: "eve&rave", width: 212, height: 200, url: "https://www.eve-rave.ch/" },
] as const;

/* ---------- Links ---------- */

export type GuideLink = {
  href: string;
  attrs: Record<string, string>;
  kind: "substance" | "combo" | "paper" | "person";
  hue?: Hue;
  status?: StatusKey;
  /** Default label. */
  label: string;
};

/**
 * Resolves a link target from the copy: an app substance (`ketamine`), a pair
 * (`cocaine~alcohol`), or a card of this guide (`sildenafil`, `paper-4`,
 * `person-jones`, `combo-poppers-pde5`). Unknown targets fail the build.
 */
export function resolveGuideLink(locale: Locale, target: string): GuideLink {
  const copy = getGuideCopy(locale);
  const root = localePath(locale, GUIDE_PATH);
  const inline = (kind: GuideLink["kind"], label: string, rest: Partial<GuideLink> = {}): GuideLink => ({
    href: `${root}?card=${target}`,
    attrs: { "data-inline-card": target },
    kind,
    label,
    ...rest,
  });

  if (target.startsWith("paper-")) {
    const paper = paperById.get(target.slice(6) as PaperId);
    if (paper) return inline("paper", paper.year ? `${paper.short} ${paper.year}` : paper.short);
  }
  if (target.startsWith("person-")) {
    const person = personById.get(target.slice(7) as PersonId);
    if (person) return inline("person", person.name, { hue: person.hue });
  }
  if (target in guideCombos) {
    const id = target as GuideComboId;
    return inline("combo", `${copy.combos[id].a} + ${copy.combos[id].b}`, { status: guideCombos[id].status });
  }
  if (target in guideSubstances) {
    const id = target as GuideSubstanceId;
    return inline("substance", copy.substances[id].name, { hue: guideSubstances[id].hue });
  }
  if (target.includes("~")) {
    const [a, b] = target.split("~").map((slug) => getColumnBySlug(locale, slug));
    // The app stores each pair once, in its own order.
    const slug = comboSlugs(locale).get(target);
    if (a && b && slug) {
      return {
        href: `${root}?combo=${slug}`,
        attrs: { "data-combo": slug },
        kind: "combo",
        status: getInteraction(a.key, b.key, locale).definition.statusKey,
        label: `${a.label} + ${b.label}`,
      };
    }
  }
  const column = getColumnBySlug(locale, target);
  if (column) {
    const href = localePath(locale, `/${target}`);
    return { href, attrs: { "data-substance": href }, kind: "substance", hue: column.group, label: column.label };
  }
  throw new Error(`guides/chemsex: unknown link target "${target}"`);
}

const comboSlugCache = new Map<Locale, Map<string, string>>();

/** Both spellings of every pair (`a~b`, `b~a`) → the spelling its data file has. */
function comboSlugs(locale: Locale): Map<string, string> {
  let slugs = comboSlugCache.get(locale);
  if (!slugs) {
    slugs = new Map(listComboSlugs(locale).flatMap((slug) => [[slug, slug], [slug.split("~").reverse().join("~"), slug]]));
    comboSlugCache.set(locale, slugs);
  }
  return slugs;
}

/** Splits `text [label](target) text` into plain and linked parts. */
export function parseGuideText(text: string): Array<{ text: string; target?: string }> {
  const parts: Array<{ text: string; target?: string }> = [];
  let last = 0;
  for (const match of text.matchAll(/\[([^\]]+)\]\(([^)]+)\)/g)) {
    if (match.index > last) parts.push({ text: text.slice(last, match.index) });
    parts.push({ text: match[1]!, target: match[2]! });
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

/** Copy without link markup, for cards and labels. */
export const plainGuideText = (text: string): string => parseGuideText(text).map((part) => part.text).join("");

export const fill = (template: string, values: Record<string, string | number>): string =>
  template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));
