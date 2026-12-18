/**
 * The logbook's records and the pure rules around them. Everything here runs
 * in the browser and in node tests; storage lives in lib/private-store.ts.
 */

export type Intake = {
  id: string;
  /** Substance key, e.g. "mdma" or "ghb/gbl". */
  substance: string;
  /** Time of intake, ms since epoch. */
  at: number;
  amount?: number;
  unit?: string;
  route?: string;
  note?: string;
};

export type Note = {
  id: string;
  at: number;
  text: string;
  /** Integration prompt the note answers. */
  promptId?: string;
  intakeId?: string;
};

export type ExportFile = {
  app: "psy.cards";
  kind: "logbook";
  version: 1;
  exportedAt: string;
  intakes: Intake[];
  notes: Note[];
};

export const MAX_RECORDS = 5000;
export const MAX_NOTE_LENGTH = 4000;
const MAX_SHORT_TEXT = 40;
const DAY = 86_400_000;
/** Refuses dates a typo would produce: before 2000 or more than a day ahead. */
const EARLIEST = Date.UTC(2000, 0, 1);

export function newId(): string {
  const random =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  return random;
}

const text = (value: unknown, max: number): string | undefined => {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim().slice(0, max);
  return trimmed || undefined;
};

const validTime = (value: unknown, now: number): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= EARLIEST && value <= now + DAY;

/** Keeps only known, well-formed fields; `null` when the record is unusable. */
export function sanitizeIntake(raw: unknown, now = Date.now()): Intake | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  const substance = text(record.substance, MAX_SHORT_TEXT);
  if (!substance || !/^[a-z0-9/-]+$/.test(substance) || !validTime(record.at, now)) return null;
  const amount =
    typeof record.amount === "number" && Number.isFinite(record.amount) && record.amount > 0 && record.amount < 1e6
      ? record.amount
      : undefined;
  return {
    id: text(record.id, 64) ?? newId(),
    substance,
    at: Math.round(record.at),
    ...(amount !== undefined ? { amount } : {}),
    ...(amount !== undefined && text(record.unit, 12) ? { unit: text(record.unit, 12) } : {}),
    ...(text(record.route, MAX_SHORT_TEXT) ? { route: text(record.route, MAX_SHORT_TEXT) } : {}),
    ...(text(record.note, MAX_NOTE_LENGTH) ? { note: text(record.note, MAX_NOTE_LENGTH) } : {}),
  };
}

export function sanitizeNote(raw: unknown, now = Date.now()): Note | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  const body = text(record.text, MAX_NOTE_LENGTH);
  if (!body || !validTime(record.at, now)) return null;
  return {
    id: text(record.id, 64) ?? newId(),
    at: Math.round(record.at),
    text: body,
    ...(text(record.promptId, 64) ? { promptId: text(record.promptId, 64) } : {}),
    ...(text(record.intakeId, 64) ? { intakeId: text(record.intakeId, 64) } : {}),
  };
}

export function buildExport(intakes: Intake[], notes: Note[], now = new Date()): ExportFile {
  return {
    app: "psy.cards",
    kind: "logbook",
    version: 1,
    exportedAt: now.toISOString(),
    intakes: [...intakes].sort((a, b) => a.at - b.at),
    notes: [...notes].sort((a, b) => a.at - b.at),
  };
}

/** Reads an export file; throws on anything that is not one. */
export function parseExport(json: string, now = Date.now()): { intakes: Intake[]; notes: Note[] } {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw new Error("not-json");
  }
  const file = data as Partial<ExportFile> | null;
  if (!file || file.app !== "psy.cards" || file.kind !== "logbook" || file.version !== 1) throw new Error("not-logbook");
  const intakes = (Array.isArray(file.intakes) ? file.intakes : [])
    .slice(0, MAX_RECORDS)
    .map((item) => sanitizeIntake(item, now))
    .filter((item): item is Intake => item !== null);
  const notes = (Array.isArray(file.notes) ? file.notes : [])
    .slice(0, MAX_RECORDS)
    .map((item) => sanitizeNote(item, now))
    .filter((item): item is Note => item !== null);
  return { intakes, notes };
}

/** Local calendar day, as `YYYY-MM-DD`. */
export function dayKey(time: number): string {
  const date = new Date(time);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Newest day first, newest record first within a day. */
export function groupByDay<T extends { at: number }>(records: T[]): { day: string; records: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const record of [...records].sort((a, b) => b.at - a.at)) {
    const key = dayKey(record.at);
    const group = groups.get(key);
    if (group) group.push(record);
    else groups.set(key, [record]);
  }
  return [...groups].map(([day, items]) => ({ day, records: items }));
}

/** The latest intake of each substance at or before `now`. */
export function lastIntakes(intakes: Intake[], now = Date.now()): Map<string, Intake> {
  const latest = new Map<string, Intake>();
  for (const intake of intakes) {
    if (intake.at > now) continue;
    const known = latest.get(intake.substance);
    if (!known || intake.at > known.at) latest.set(intake.substance, intake);
  }
  return latest;
}

/** Whole days between two times, by the calendar. */
export function daysBetween(from: number, to: number): number {
  const start = new Date(from);
  const end = new Date(to);
  start.setHours(0, 0, 0, 0);
  end.setHours(0, 0, 0, 0);
  return Math.round((end.getTime() - start.getTime()) / DAY);
}

/**
 * Days the card suggests between uses, from its spacing pattern: "x.x.x.x."
 * by week is every other week (14 days), "x..x..x..x.." by month is every
 * three months (≈ 91 days).
 */
export function spacingDays(pattern: string | undefined, unit: "week" | "month" | undefined): number | undefined {
  if (!pattern || !unit) return undefined;
  const first = pattern.indexOf("x");
  const second = pattern.indexOf("x", first + 1);
  if (first < 0 || second < 0) return undefined;
  const cells = second - first;
  return Math.round(cells * (unit === "week" ? 7 : 365.25 / 12));
}
