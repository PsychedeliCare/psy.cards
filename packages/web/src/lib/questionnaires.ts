/**
 * Pure psychometric scoring, state sanitization, localStorage persistence
 * helpers, and JSON / CSV export builders for MEQ-30 and SPSI.
 */
import type { Locale } from "../i18n/locales.ts";
import {
  MEQ30_STORAGE_KEY,
  MEQ_ITEMS,
  MEQ_SCALE_VALUES,
  MEQ_SUBSCALES,
  SPSI_CAUSALITY_VALUES,
  SPSI_CUSTOM_ITEM_NUMBERS,
  SPSI_IMPACT_VALUES,
  SPSI_ITEMS,
  SPSI_SEVERITY_VALUES,
  SPSI_STORAGE_KEY,
  SPSI_TOLERABILITY_VALUES,
  getQuestionnairesCopy,
  type MeqRating,
  type MeqSubscaleId,
  type SpsiCausality,
  type SpsiImpact,
  type SpsiSeverity,
  type SpsiTolerability,
} from "../data/questionnaires.ts";

/* ---------- Common Session Metadata ---------- */

export type QuestionnaireSessionMeta = {
  subjectId: string;
  substance: string;
  intakeDates: string;
  assessmentDate: string;
  timeframe: string;
  notes: string;
};

export function emptySessionMeta(): QuestionnaireSessionMeta {
  return {
    subjectId: "",
    substance: "",
    intakeDates: "",
    assessmentDate: "",
    timeframe: "",
    notes: "",
  };
}

function cleanText(value: unknown, maxLen = 2000): string {
  if (typeof value !== "string") return "";
  return value.slice(0, maxLen);
}

export function sanitizeSessionMeta(raw: unknown): QuestionnaireSessionMeta {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    subjectId: cleanText(obj.subjectId, 160),
    substance: cleanText(obj.substance, 240),
    intakeDates: cleanText(obj.intakeDates, 160),
    assessmentDate: cleanText(obj.assessmentDate, 60),
    timeframe: cleanText(obj.timeframe, 200),
    notes: cleanText(obj.notes, 4000),
  };
}

/* ---------- MEQ-30 State & Scoring ---------- */

export type Meq30State = {
  version: 1;
  updatedAt: string | null;
  meta: QuestionnaireSessionMeta;
  /** Item number ("1".."30") -> rating 0..5 */
  answers: Record<string, MeqRating>;
};

export function createEmptyMeq30State(): Meq30State {
  return {
    version: 1,
    updatedAt: null,
    meta: emptySessionMeta(),
    answers: {},
  };
}

export function isMeqRating(value: unknown): value is MeqRating {
  return typeof value === "number" && (MEQ_SCALE_VALUES as readonly number[]).includes(value);
}

export function sanitizeMeq30State(raw: unknown): Meq30State {
  const base = createEmptyMeq30State();
  if (!raw || typeof raw !== "object") return base;
  const obj = raw as Record<string, unknown>;
  base.updatedAt = typeof obj.updatedAt === "string" ? obj.updatedAt : null;
  base.meta = sanitizeSessionMeta(obj.meta);

  const rawAnswers = obj.answers && typeof obj.answers === "object" ? (obj.answers as Record<string, unknown>) : {};
  for (const item of MEQ_ITEMS) {
    const key = String(item.number);
    const val = rawAnswers[key];
    const num = typeof val === "string" && val.trim() !== "" ? Number(val) : val;
    if (isMeqRating(num)) {
      base.answers[key] = num;
    }
  }
  return base;
}

export type MeqSubscaleScore = {
  id: MeqSubscaleId;
  answeredCount: number;
  totalItems: number;
  sum: number;
  maxPossible: number;
  /** Mean across answered items (0..5), or 0 when none answered. */
  mean: number;
  /** Percentage of maximum possible score across all items in the subscale (sum / (totalItems * 5) * 100), plus answered-relative percentage. */
  percentOfMax: number;
  answeredPercent: number;
  complete: boolean;
  /** >= 60% of max possible (mean >= 3.0 across all items in the subscale). */
  meetsCompleteThreshold: boolean;
};

export type Meq30Scores = {
  answeredCount: number;
  totalItems: 30;
  complete: boolean;
  totalSum: number;
  maxPossibleSum: 150;
  /** Mean of answered items (equals official mean of all 30 items once complete). */
  totalMean: number;
  /** Official percentage of maximum possible 150 points (or answered max while in progress). */
  percentOfMax: number;
  answeredPercent: number;
  /** True iff all 30 items are answered AND every one of the 4 subscales is >= 60% of its max possible score (mean >= 3.0). */
  completeMysticalExperience: boolean;
  subscales: Record<MeqSubscaleId, MeqSubscaleScore>;
};

const round2 = (n: number): number => Math.round(n * 100) / 100;
const round1 = (n: number): number => Math.round(n * 10) / 10;

export function scoreMeq30(state: Meq30State): Meq30Scores {
  const subscales = {} as Record<MeqSubscaleId, MeqSubscaleScore>;
  let totalAnswered = 0;
  let totalSum = 0;

  for (const sub of MEQ_SUBSCALES) {
    let subAnswered = 0;
    let subSum = 0;
    for (const num of sub.items) {
      const rating = state.answers[String(num)];
      if (rating !== undefined) {
        subAnswered += 1;
        subSum += rating;
      }
    }
    totalAnswered += subAnswered;
    totalSum += subSum;

    const maxPossible = sub.items.length * 5;
    const complete = subAnswered === sub.items.length;
    const mean = subAnswered > 0 ? round2(subSum / subAnswered) : 0;
    const percentOfMax = round1((subSum / maxPossible) * 100);
    const answeredPercent = subAnswered > 0 ? round1((subSum / (subAnswered * 5)) * 100) : 0;
    // Exact 60% check without floating-point drift: subSum * 5 >= maxPossible * 3 (i.e. subSum >= 3 * itemCount)
    const meetsCompleteThreshold = complete && subSum >= sub.items.length * 3;

    subscales[sub.id] = {
      id: sub.id,
      answeredCount: subAnswered,
      totalItems: sub.items.length,
      sum: subSum,
      maxPossible,
      mean,
      percentOfMax,
      answeredPercent,
      complete,
      meetsCompleteThreshold,
    };
  }

  const complete = totalAnswered === 30;
  const totalMean = totalAnswered > 0 ? round2(totalSum / totalAnswered) : 0;
  const percentOfMax = round1((totalSum / 150) * 100);
  const answeredPercent = totalAnswered > 0 ? round1((totalSum / (totalAnswered * 5)) * 100) : 0;
  const completeMysticalExperience =
    complete && MEQ_SUBSCALES.every((sub) => subscales[sub.id].meetsCompleteThreshold);

  return {
    answeredCount: totalAnswered,
    totalItems: 30,
    complete,
    totalSum,
    maxPossibleSum: 150,
    totalMean,
    percentOfMax,
    answeredPercent,
    completeMysticalExperience,
    subscales,
  };
}

/* ---------- SPSI State & Scoring ---------- */

export type SpsiItemResponse = {
  /** null = unanswered, false = No, true = Yes */
  present: boolean | null;
  severity: SpsiSeverity | null;
  impact: SpsiImpact | null;
  causality: SpsiCausality | null;
  during: boolean;
  after: boolean;
  duration: string;
  ongoing: boolean;
  /** Used only for custom items 33–35 */
  label?: string;
};

export type SpsiState = {
  version: 1;
  updatedAt: string | null;
  meta: QuestionnaireSessionMeta;
  /** Item number ("1".."35") -> response */
  items: Record<string, SpsiItemResponse>;
  tolerability: SpsiTolerability | null;
  additionalDetails: string;
};

export function emptySpsiItemResponse(isCustom = false): SpsiItemResponse {
  return {
    present: null,
    severity: null,
    impact: null,
    causality: null,
    during: false,
    after: false,
    duration: "",
    ongoing: false,
    ...(isCustom ? { label: "" } : {}),
  };
}

export function createEmptySpsiState(): SpsiState {
  return {
    version: 1,
    updatedAt: null,
    meta: emptySessionMeta(),
    items: {},
    tolerability: null,
    additionalDetails: "",
  };
}

const ONGOING_WORDS_RE =
  /^\s*(ongoing|unresolved|still present|en cours|non r[ée]solu|anhaltend|ungel[öo]st|fortbestehend|in corso|non risolto)\s*$/i;

export function isItemUnresolved(resp: SpsiItemResponse | undefined): boolean {
  if (!resp || resp.present !== true) return false;
  return resp.ongoing || ONGOING_WORDS_RE.test(resp.duration);
}

function isSpsiSeverity(v: unknown): v is SpsiSeverity {
  return typeof v === "number" && (SPSI_SEVERITY_VALUES as readonly number[]).includes(v);
}

function isSpsiImpact(v: unknown): v is SpsiImpact {
  return typeof v === "number" && (SPSI_IMPACT_VALUES as readonly number[]).includes(v);
}

function isSpsiCausality(v: unknown): v is SpsiCausality {
  return typeof v === "number" && (SPSI_CAUSALITY_VALUES as readonly number[]).includes(v);
}

function isSpsiTolerability(v: unknown): v is SpsiTolerability {
  return typeof v === "string" && (SPSI_TOLERABILITY_VALUES as readonly string[]).includes(v);
}

export function sanitizeSpsiState(raw: unknown): SpsiState {
  const base = createEmptySpsiState();
  if (!raw || typeof raw !== "object") return base;
  const obj = raw as Record<string, unknown>;
  base.updatedAt = typeof obj.updatedAt === "string" ? obj.updatedAt : null;
  base.meta = sanitizeSessionMeta(obj.meta);
  base.tolerability = isSpsiTolerability(obj.tolerability) ? obj.tolerability : null;
  base.additionalDetails = cleanText(obj.additionalDetails, 6000);

  const rawItems = obj.items && typeof obj.items === "object" ? (obj.items as Record<string, unknown>) : {};
  const allNumbers = [
    ...SPSI_ITEMS.map((i) => i.number),
    ...SPSI_CUSTOM_ITEM_NUMBERS,
  ];

  for (const num of allNumbers) {
    const key = String(num);
    const entry = rawItems[key];
    if (!entry || typeof entry !== "object") continue;
    const rec = entry as Record<string, unknown>;
    const isCustom = num >= 33;
    const allowDuring = num !== 29;

    const present = typeof rec.present === "boolean" ? rec.present : null;
    const sevNum = typeof rec.severity === "string" ? Number(rec.severity) : rec.severity;
    const impNum = typeof rec.impact === "string" ? Number(rec.impact) : rec.impact;
    const causNum = typeof rec.causality === "string" ? Number(rec.causality) : rec.causality;

    const duration = cleanText(rec.duration, 200);
    const ongoing = Boolean(rec.ongoing) || ONGOING_WORDS_RE.test(duration);
    const label = isCustom ? cleanText(rec.label, 240) : undefined;

    if (present === null && !label) continue;

    base.items[key] = {
      present,
      severity: isSpsiSeverity(sevNum) ? sevNum : null,
      impact: isSpsiImpact(impNum) ? impNum : null,
      causality: isSpsiCausality(causNum) ? causNum : null,
      during: allowDuring ? Boolean(rec.during) : false,
      after: Boolean(rec.after),
      duration,
      ongoing,
      ...(isCustom ? { label: label ?? "" } : {}),
    };
  }

  return base;
}

export type SpsiScoreFilter = "all" | "possible" | "probable" | "unresolved";

export type SpsiFilteredSummary = {
  filter: SpsiScoreFilter;
  endorsedCount: number;
  totalSeverity: number;
  totalImpact: number;
  /** Official SPSI overall burden score: Total Severity - Total Impact (Calder & Hasler, 2024, Form p. 5). */
  overallBurdenScore: number;
  duringCount: number;
  afterCount: number;
  unresolvedCount: number;
  adverseCount: number;
  neutralCount: number;
  beneficialCount: number;
  mildCount: number;
  moderateCount: number;
  severeCount: number;
  incompleteFollowupCount: number;
};

export type SpsiScores = {
  /** Answered out of the 32 core items */
  answeredCoreCount: number;
  totalCoreItems: 32;
  completeCore: boolean;
  noCount: number;
  yesCount: number;
  unansweredCoreCount: number;
  tolerability: SpsiTolerability | null;
  byFilter: Record<SpsiScoreFilter, SpsiFilteredSummary>;
};

function matchesSpsiFilter(resp: SpsiItemResponse, filter: SpsiScoreFilter): boolean {
  if (resp.present !== true) return false;
  switch (filter) {
    case "all":
      return true;
    case "possible":
      return resp.causality !== null && resp.causality >= 2;
    case "probable":
      return resp.causality !== null && resp.causality >= 3;
    case "unresolved":
      return isItemUnresolved(resp);
  }
}

export function scoreSpsi(state: SpsiState): SpsiScores {
  let answeredCoreCount = 0;
  let noCount = 0;
  let yesCount = 0;

  for (const item of SPSI_ITEMS) {
    const resp = state.items[String(item.number)];
    if (resp?.present === true) {
      answeredCoreCount += 1;
      yesCount += 1;
    } else if (resp?.present === false) {
      answeredCoreCount += 1;
      noCount += 1;
    }
  }

  for (const customNum of SPSI_CUSTOM_ITEM_NUMBERS) {
    const resp = state.items[String(customNum)];
    if (resp?.present === true && (resp.label?.trim() ?? "") !== "") {
      yesCount += 1;
    } else if (resp?.present === false && (resp.label?.trim() ?? "") !== "") {
      noCount += 1;
    }
  }

  const allEvaluatedResponses: Array<{ num: number; resp: SpsiItemResponse }> = [];
  for (const item of SPSI_ITEMS) {
    const resp = state.items[String(item.number)];
    if (resp?.present === true) allEvaluatedResponses.push({ num: item.number, resp });
  }
  for (const customNum of SPSI_CUSTOM_ITEM_NUMBERS) {
    const resp = state.items[String(customNum)];
    if (resp?.present === true) {
      allEvaluatedResponses.push({ num: customNum, resp });
    }
  }

  const filters: SpsiScoreFilter[] = ["all", "possible", "probable", "unresolved"];
  const byFilter = {} as Record<SpsiScoreFilter, SpsiFilteredSummary>;

  for (const filter of filters) {
    let endorsedCount = 0;
    let totalSeverity = 0;
    let totalImpact = 0;
    let duringCount = 0;
    let afterCount = 0;
    let unresolvedCount = 0;
    let adverseCount = 0;
    let neutralCount = 0;
    let beneficialCount = 0;
    let mildCount = 0;
    let moderateCount = 0;
    let severeCount = 0;
    let incompleteFollowupCount = 0;

    for (const { num, resp } of allEvaluatedResponses) {
      if (!matchesSpsiFilter(resp, filter)) continue;
      endorsedCount += 1;
      if (resp.severity !== null) {
        totalSeverity += resp.severity;
        if (resp.severity === 1) mildCount += 1;
        else if (resp.severity === 2) moderateCount += 1;
        else if (resp.severity === 3) severeCount += 1;
      }
      if (resp.impact !== null) {
        totalImpact += resp.impact;
        if (resp.impact < 0) adverseCount += 1;
        else if (resp.impact === 0) neutralCount += 1;
        else beneficialCount += 1;
      }
      if (resp.severity === null || resp.impact === null) {
        incompleteFollowupCount += 1;
      }
      if (num !== 29 && resp.during) duringCount += 1;
      if (resp.after) afterCount += 1;
      if (isItemUnresolved(resp)) unresolvedCount += 1;
    }

    byFilter[filter] = {
      filter,
      endorsedCount,
      totalSeverity,
      totalImpact,
      overallBurdenScore: totalSeverity - totalImpact,
      duringCount,
      afterCount,
      unresolvedCount,
      adverseCount,
      neutralCount,
      beneficialCount,
      mildCount,
      moderateCount,
      severeCount,
      incompleteFollowupCount,
    };
  }

  return {
    answeredCoreCount,
    totalCoreItems: 32,
    completeCore: answeredCoreCount === 32,
    noCount,
    yesCount,
    unansweredCoreCount: 32 - answeredCoreCount,
    tolerability: state.tolerability,
    byFilter,
  };
}

/* ---------- Browser localStorage Helpers ---------- */

export function loadMeq30FromStorage(storage?: Pick<Storage, "getItem">): Meq30State {
  try {
    const store = storage ?? (typeof localStorage !== "undefined" ? localStorage : undefined);
    const raw = store?.getItem(MEQ30_STORAGE_KEY);
    if (!raw) return createEmptyMeq30State();
    return sanitizeMeq30State(JSON.parse(raw));
  } catch {
    return createEmptyMeq30State();
  }
}

export function saveMeq30ToStorage(
  state: Meq30State,
  storage?: Pick<Storage, "setItem">,
): { ok: boolean; updatedAt: string } {
  const updatedAt = new Date().toISOString();
  state.updatedAt = updatedAt;
  try {
    const store = storage ?? (typeof localStorage !== "undefined" ? localStorage : undefined);
    if (!store) return { ok: false, updatedAt };
    store.setItem(MEQ30_STORAGE_KEY, JSON.stringify(state));
    return { ok: true, updatedAt };
  } catch {
    return { ok: false, updatedAt };
  }
}

export function clearMeq30Storage(storage?: Pick<Storage, "removeItem">): void {
  try {
    const store = storage ?? (typeof localStorage !== "undefined" ? localStorage : undefined);
    store?.removeItem(MEQ30_STORAGE_KEY);
  } catch {
    // Ignore blocked storage
  }
}

export function loadSpsiFromStorage(storage?: Pick<Storage, "getItem">): SpsiState {
  try {
    const store = storage ?? (typeof localStorage !== "undefined" ? localStorage : undefined);
    const raw = store?.getItem(SPSI_STORAGE_KEY);
    if (!raw) return createEmptySpsiState();
    return sanitizeSpsiState(JSON.parse(raw));
  } catch {
    return createEmptySpsiState();
  }
}

export function saveSpsiToStorage(
  state: SpsiState,
  storage?: Pick<Storage, "setItem">,
): { ok: boolean; updatedAt: string } {
  const updatedAt = new Date().toISOString();
  state.updatedAt = updatedAt;
  try {
    const store = storage ?? (typeof localStorage !== "undefined" ? localStorage : undefined);
    if (!store) return { ok: false, updatedAt };
    store.setItem(SPSI_STORAGE_KEY, JSON.stringify(state));
    return { ok: true, updatedAt };
  } catch {
    return { ok: false, updatedAt };
  }
}

export function clearSpsiStorage(storage?: Pick<Storage, "removeItem">): void {
  try {
    const store = storage ?? (typeof localStorage !== "undefined" ? localStorage : undefined);
    store?.removeItem(SPSI_STORAGE_KEY);
  } catch {
    // Ignore blocked storage
  }
}

/* ---------- CSV Escaping & Export Builders ---------- */

/**
 * RFC 4180 CSV cell formatter with spreadsheet formula-injection protection
 * on string cells while preserving negative numeric cells like -1 and -2.
 */
export function csvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  let text = value;
  if (/^[=+\-@|\t\r]/.test(text) && !/^-[0-9]+(?:\.[0-9]+)?$/.test(text)) {
    text = `'${text}`;
  }
  if (/[",\r\n]/.test(text)) {
    return `"${text.replaceAll('"', '""')}"`;
  }
  return text;
}

export function toCsvDocument(rows: Array<Array<string | number | boolean | null | undefined>>): string {
  const lines = rows.map((row) => row.map(csvCell).join(","));
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

export function buildMeq30JsonExport(state: Meq30State, locale: Locale, exportedAt = new Date().toISOString()) {
  const enCopy = getQuestionnairesCopy("en");
  const localCopy = getQuestionnairesCopy(locale);
  const scores = scoreMeq30(state);

  const items = MEQ_ITEMS.map((item) => {
    const key = String(item.number) as keyof typeof enCopy.meq30.items;
    const rating = state.answers[String(item.number)] ?? null;
    const ratingKey = rating !== null ? (String(rating) as keyof typeof localCopy.meq30.scale) : null;
    return {
      number: item.number,
      subscale: item.subscale,
      subscaleLabel: localCopy.meq30.subscales[item.subscale].name,
      promptEn: enCopy.meq30.items[key],
      promptLocalized: localCopy.meq30.items[key],
      rating,
      ratingLabel: ratingKey !== null ? localCopy.meq30.scale[ratingKey].label : null,
    };
  });

  return {
    schema: "psy.cards/questionnaire/v1",
    questionnaire: {
      id: "meq-30",
      version: "MEQ30 (Barrett, Johnson & Griffiths, 2015)",
      title: localCopy.meq30.title,
    },
    locale,
    exportedAt,
    updatedAt: state.updatedAt,
    meta: state.meta,
    scores: {
      answeredCount: scores.answeredCount,
      totalItems: scores.totalItems,
      complete: scores.complete,
      totalSum: scores.totalSum,
      maxPossibleSum: scores.maxPossibleSum,
      totalMean: scores.totalMean,
      percentOfMax: scores.percentOfMax,
      completeMysticalExperience: scores.completeMysticalExperience,
      subscales: scores.subscales,
    },
    items,
  };
}

export function buildMeq30CsvExport(state: Meq30State, locale: Locale, exportedAt = new Date().toISOString()): string {
  const payload = buildMeq30JsonExport(state, locale, exportedAt);
  const rows: Array<Array<string | number | boolean | null>> = [
    [
      "record_type",
      "questionnaire",
      "locale",
      "exported_at",
      "subject_id",
      "substance",
      "intake_dates",
      "assessment_date",
      "item_or_metric",
      "subscale",
      "prompt_en",
      "prompt_localized",
      "rating_0_to_5",
      "rating_label",
      "mean_0_to_5",
      "percent_of_max",
      "raw_sum",
      "max_possible",
      "meets_60pct_threshold",
      "notes",
    ],
  ];

  for (const item of payload.items) {
    rows.push([
      "item",
      "MEQ-30",
      locale,
      exportedAt,
      state.meta.subjectId,
      state.meta.substance,
      state.meta.intakeDates,
      state.meta.assessmentDate,
      item.number,
      item.subscale,
      item.promptEn,
      item.promptLocalized,
      item.rating,
      item.ratingLabel,
      null,
      item.rating !== null ? round1((item.rating / 5) * 100) : null,
      item.rating,
      5,
      null,
      null,
    ]);
  }

  for (const sub of MEQ_SUBSCALES) {
    const s = payload.scores.subscales[sub.id];
    rows.push([
      "subscale_summary",
      "MEQ-30",
      locale,
      exportedAt,
      state.meta.subjectId,
      state.meta.substance,
      state.meta.intakeDates,
      state.meta.assessmentDate,
      `subscale:${sub.id}`,
      sub.id,
      null,
      null,
      null,
      `${s.answeredCount}/${s.totalItems} answered`,
      s.mean,
      s.percentOfMax,
      s.sum,
      s.maxPossible,
      s.meetsCompleteThreshold,
      null,
    ]);
  }

  rows.push([
    "total_summary",
    "MEQ-30",
    locale,
    exportedAt,
    state.meta.subjectId,
    state.meta.substance,
    state.meta.intakeDates,
    state.meta.assessmentDate,
    "total",
    "all",
    null,
    null,
    null,
    `${payload.scores.answeredCount}/${payload.scores.totalItems} answered`,
    payload.scores.totalMean,
    payload.scores.percentOfMax,
    payload.scores.totalSum,
    payload.scores.maxPossibleSum,
    payload.scores.completeMysticalExperience,
    state.meta.notes,
  ]);

  return toCsvDocument(rows);
}

export function buildSpsiJsonExport(state: SpsiState, locale: Locale, exportedAt = new Date().toISOString()) {
  const enCopy = getQuestionnairesCopy("en");
  const localCopy = getQuestionnairesCopy(locale);
  const scores = scoreSpsi(state);

  const coreItems = SPSI_ITEMS.map((item) => {
    const key = String(item.number) as keyof typeof enCopy.spsi.items;
    const resp = state.items[String(item.number)] ?? emptySpsiItemResponse();
    return {
      number: item.number,
      custom: false,
      domain: item.domain,
      promptEn: enCopy.spsi.items[key],
      promptLocalized: localCopy.spsi.items[key],
      experienced: resp.present,
      severity: resp.present ? resp.severity : null,
      impact: resp.present ? resp.impact : null,
      causality: resp.present ? resp.causality : null,
      timingDuring: item.allowDuring ? (resp.present ? resp.during : false) : null,
      timingAfter: resp.present ? resp.after : false,
      duration: resp.present ? resp.duration : "",
      unresolved: resp.present ? isItemUnresolved(resp) : false,
    };
  });

  const customItems = SPSI_CUSTOM_ITEM_NUMBERS.flatMap((num) => {
    const resp = state.items[String(num)];
    if (!resp || ((resp.label ?? "").trim() === "" && resp.present === null)) return [];
    return [
      {
        number: num,
        custom: true,
        domain: "custom" as const,
        promptEn: resp.label ?? "",
        promptLocalized: resp.label ?? "",
        experienced: resp.present,
        severity: resp.present ? resp.severity : null,
        impact: resp.present ? resp.impact : null,
        causality: resp.present ? resp.causality : null,
        timingDuring: resp.present ? resp.during : false,
        timingAfter: resp.present ? resp.after : false,
        duration: resp.present ? resp.duration : "",
        unresolved: resp.present ? isItemUnresolved(resp) : false,
      },
    ];
  });

  return {
    schema: "psy.cards/questionnaire/v1",
    questionnaire: {
      id: "spsi",
      version: "SPSI Version 1.0 (Calder & Hasler, 2024)",
      title: localCopy.spsi.title,
    },
    locale,
    exportedAt,
    updatedAt: state.updatedAt,
    meta: state.meta,
    tolerability: state.tolerability,
    additionalDetails: state.additionalDetails,
    scores: {
      answeredCoreCount: scores.answeredCoreCount,
      totalCoreItems: scores.totalCoreItems,
      completeCore: scores.completeCore,
      yesCount: scores.yesCount,
      noCount: scores.noCount,
      allEndorsed: scores.byFilter.all,
      causalityPossiblePlus: scores.byFilter.possible,
      causalityProbablePlus: scores.byFilter.probable,
      unresolvedOnly: scores.byFilter.unresolved,
    },
    items: [...coreItems, ...customItems],
  };
}

export function buildSpsiCsvExport(state: SpsiState, locale: Locale, exportedAt = new Date().toISOString()): string {
  const payload = buildSpsiJsonExport(state, locale, exportedAt);
  const rows: Array<Array<string | number | boolean | null>> = [
    [
      "record_type",
      "questionnaire",
      "locale",
      "exported_at",
      "subject_id",
      "substance",
      "intake_dates",
      "assessment_date",
      "timeframe",
      "item_or_filter",
      "domain",
      "symptom_en",
      "symptom_localized",
      "experienced",
      "severity_1_to_3",
      "impact_neg2_to_pos2",
      "overall_burden_severity_minus_impact",
      "causality_0_to_4",
      "timing_during",
      "timing_after",
      "duration",
      "unresolved",
      "tolerability",
      "additional_details",
    ],
  ];

  for (const item of payload.items) {
    const itemBurden =
      item.experienced === true && item.severity !== null && item.impact !== null
        ? item.severity - item.impact
        : null;
    rows.push([
      item.custom ? "custom_item" : "item",
      "SPSI-1.0",
      locale,
      exportedAt,
      state.meta.subjectId,
      state.meta.substance,
      state.meta.intakeDates,
      state.meta.assessmentDate,
      state.meta.timeframe,
      item.number,
      item.domain,
      item.promptEn,
      item.promptLocalized,
      item.experienced === null ? "" : item.experienced ? "yes" : "no",
      item.severity,
      item.impact,
      itemBurden,
      item.causality,
      item.timingDuring === null ? "N/A" : item.timingDuring,
      item.timingAfter,
      item.duration,
      item.unresolved,
      null,
      null,
    ]);
  }

  const summaries: Array<[string, SpsiFilteredSummary]> = [
    ["summary:all_endorsed", payload.scores.allEndorsed],
    ["summary:causality_possible_plus", payload.scores.causalityPossiblePlus],
    ["summary:causality_probable_plus", payload.scores.causalityProbablePlus],
    ["summary:unresolved_only", payload.scores.unresolvedOnly],
  ];

  for (const [label, sum] of summaries) {
    rows.push([
      "summary",
      "SPSI-1.0",
      locale,
      exportedAt,
      state.meta.subjectId,
      state.meta.substance,
      state.meta.intakeDates,
      state.meta.assessmentDate,
      state.meta.timeframe,
      label,
      sum.filter,
      null,
      null,
      sum.endorsedCount,
      sum.totalSeverity,
      sum.totalImpact,
      sum.overallBurdenScore,
      null,
      sum.duringCount,
      sum.afterCount,
      null,
      sum.unresolvedCount,
      state.tolerability,
      label === "summary:all_endorsed" ? state.additionalDetails : null,
    ]);
  }

  return toCsvDocument(rows);
}

export function exportFilenameSlug(prefix: "meq-30" | "spsi", dateStr?: string): string {
  const cleanDate =
    dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim())
      ? dateStr.trim()
      : new Date().toISOString().slice(0, 10);
  return `psy-cards-${prefix}-${cleanDate}`;
}
