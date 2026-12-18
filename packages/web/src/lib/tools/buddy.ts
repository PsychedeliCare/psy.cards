/**
 * Buddy card: what someone took and when, packed into a URL fragment
 * (`/tools/buddy#b=…`). A fragment is never sent to a server, so the card
 * exists only in the link and on the two phones.
 *
 * The payload is text chosen by a stranger: decoding checks every field and
 * the page only ever writes it as text.
 */

export type BuddyEntry = {
  /** Substance key, e.g. "mdma". */
  substance: string;
  /** Time of intake, ms since epoch. */
  at: number;
  amount?: number;
  unit?: string;
  route?: string;
};

export type BuddyCard = {
  /** When the card was made, ms since epoch. */
  made: number;
  name?: string;
  message?: string;
  entries: BuddyEntry[];
};

export type BuddyResult =
  | { status: "ok"; card: BuddyCard }
  | { status: "expired" }
  | { status: "invalid" };

export const BUDDY_MAX_ENTRIES = 6;
export const BUDDY_MAX_NAME = 24;
export const BUDDY_MAX_MESSAGE = 120;
export const BUDDY_TTL_MS = 24 * 3_600_000;
/** Longer links make QR codes too dense to scan off a phone screen. */
export const BUDDY_MAX_PAYLOAD = 700;

const MINUTE = 60_000;
const KEY = /^[a-z0-9/-]{1,40}$/;

const ROUTE_TO_CODE: Record<string, string> = {
  oral: "o",
  insufflated: "n",
  smoked: "s",
  sublingual: "l",
  rectal: "r",
  injected: "i",
};
const CODE_TO_ROUTE = Object.fromEntries(Object.entries(ROUTE_TO_CODE).map(([route, code]) => [code, route]));

type Packed = {
  v: 1;
  t: number;
  n?: string;
  m?: string;
  e: Array<[string, number] | [string, number, number, string] | [string, number, number | null, string | null, string]>;
};

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): string {
  const padded = value.replaceAll("-", "+").replaceAll("_", "/");
  const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
  return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(binary, (char) => char.charCodeAt(0)));
}

const clean = (value: unknown, max: number): string | undefined => {
  if (typeof value !== "string") return undefined;
  // Control characters have no place in a name or a short message.
  const text = value.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);
  return text || undefined;
};

/** The fragment payload for a card; minutes keep it short. */
export function encodeBuddy(card: BuddyCard): string {
  const packed: Packed = {
    v: 1,
    t: Math.round(card.made / MINUTE),
    ...(clean(card.name, BUDDY_MAX_NAME) ? { n: clean(card.name, BUDDY_MAX_NAME) } : {}),
    ...(clean(card.message, BUDDY_MAX_MESSAGE) ? { m: clean(card.message, BUDDY_MAX_MESSAGE) } : {}),
    e: card.entries.slice(0, BUDDY_MAX_ENTRIES).map((entry) => {
      const r = entry.route ? ROUTE_TO_CODE[entry.route] : undefined;
      const hasDose = entry.amount !== undefined && Boolean(entry.unit);
      if (r) {
        return hasDose
          ? [entry.substance, Math.round(entry.at / MINUTE), entry.amount!, entry.unit!, r]
          : [entry.substance, Math.round(entry.at / MINUTE), null, null, r];
      }
      return hasDose
        ? [entry.substance, Math.round(entry.at / MINUTE), entry.amount!, entry.unit!]
        : [entry.substance, Math.round(entry.at / MINUTE)];
    }),
  };
  return toBase64Url(JSON.stringify(packed));
}

export function decodeBuddy(payload: string, now = Date.now()): BuddyResult {
  if (!payload || payload.length > BUDDY_MAX_PAYLOAD * 2) return { status: "invalid" };
  let packed: Partial<Packed>;
  try {
    packed = JSON.parse(fromBase64Url(payload)) as Partial<Packed>;
  } catch {
    return { status: "invalid" };
  }
  if (!packed || packed.v !== 1 || typeof packed.t !== "number" || !Array.isArray(packed.e)) return { status: "invalid" };
  const made = packed.t * MINUTE;
  // A card from the future is as wrong as an unreadable one.
  if (!Number.isFinite(made) || made > now + 10 * MINUTE) return { status: "invalid" };
  if (now - made > BUDDY_TTL_MS) return { status: "expired" };

  const entries: BuddyEntry[] = [];
  for (const item of packed.e.slice(0, BUDDY_MAX_ENTRIES)) {
    if (!Array.isArray(item)) continue;
    const [substance, minutes, amount, unit, routeCode] = item as unknown[];
    if (typeof substance !== "string" || !KEY.test(substance)) continue;
    if (typeof minutes !== "number" || !Number.isFinite(minutes)) continue;
    const at = minutes * MINUTE;
    if (at > made + 10 * MINUTE || made - at > 7 * BUDDY_TTL_MS) continue;
    const dose =
      typeof amount === "number" && Number.isFinite(amount) && amount > 0 && amount < 1e6 && clean(unit, 12)
        ? { amount, unit: clean(unit, 12)! }
        : {};
    const route = typeof routeCode === "string" ? CODE_TO_ROUTE[routeCode] : undefined;
    entries.push({ substance, at, ...dose, ...(route ? { route } : {}) });
  }
  if (entries.length === 0) return { status: "invalid" };
  return {
    status: "ok",
    card: {
      made,
      ...(clean(packed.n, BUDDY_MAX_NAME) ? { name: clean(packed.n, BUDDY_MAX_NAME) } : {}),
      ...(clean(packed.m, BUDDY_MAX_MESSAGE) ? { message: clean(packed.m, BUDDY_MAX_MESSAGE) } : {}),
      entries,
    },
  };
}

/** Reads `#b=<payload>` from a location hash. */
export function buddyPayload(hash: string): string | undefined {
  return hash.match(/^#b=([A-Za-z0-9_-]+)$/)?.[1];
}
