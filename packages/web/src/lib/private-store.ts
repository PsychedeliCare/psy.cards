/**
 * The logbook's storage: intakes and notes, kept in this browser only.
 *
 * - IndexedDB database `psy-cards-private`. Nothing here is ever sent anywhere.
 * - Without IndexedDB (blocked storage) records live in memory for the page
 *   only; `isPersistent()` lets the interface say so.
 * - Optional passphrase: records are then stored encrypted (PBKDF2 → AES-GCM).
 *   Pages are full page loads, so the key is kept in `sessionStorage`: the
 *   logbook stays unlocked in this tab until it is closed or locked.
 * - `/cache` "Clear everything" must leave this database alone
 *   (scripts/cache-debug.ts).
 */
import {
  buildExport,
  parseExport,
  sanitizeIntake,
  sanitizeNote,
  type ExportFile,
  type Intake,
  type Note,
} from "./tools/log-model";

export const PRIVATE_DB = "psy-cards-private";
export const LOG_CHANGE_EVENT = "psy:log-change";

const DB_VERSION = 1;
const SESSION_KEY = "psy.cards:log-key";
/** Says only that a logbook was started, so other pages needn't open the database to find out. */
const HINT_KEY = "psy.cards:log";
const PBKDF2_ITERATIONS = 310_000;
const CHECK_TEXT = "psy.cards";

type StoreName = "intakes" | "notes" | "meta";
type Sealed = { id: string; iv: string; data: string };
type LockMeta = { key: "lock"; salt: string; iterations: number; check: { iv: string; data: string } };

export type LockState = "open" | "locked" | "unlocked";

export class LockedError extends Error {
  constructor() {
    super("logbook-locked");
    this.name = "LockedError";
  }
}

/* ---------- Backends ---------- */

type Backend = {
  persistent: boolean;
  all(store: StoreName): Promise<unknown[]>;
  get(store: StoreName, id: string): Promise<unknown>;
  put(store: StoreName, value: unknown): Promise<void>;
  remove(store: StoreName, id: string): Promise<void>;
  clear(store: StoreName): Promise<void>;
  count(store: StoreName): Promise<number>;
  commitAll(records: { intakes: unknown[]; notes: unknown[] }, meta?: { put?: unknown; removeKey?: string }): Promise<void>;
};

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(PRIVATE_DB, DB_VERSION);
    open.onupgradeneeded = () => {
      const db = open.result;
      if (!db.objectStoreNames.contains("intakes")) db.createObjectStore("intakes", { keyPath: "id" });
      if (!db.objectStoreNames.contains("notes")) db.createObjectStore("notes", { keyPath: "id" });
      if (!db.objectStoreNames.contains("meta")) db.createObjectStore("meta", { keyPath: "key" });
    };
    open.onsuccess = () => {
      // Another tab upgrading or deleting the database must not be blocked.
      open.result.onversionchange = () => {
        open.result.close();
        backendPromise = undefined;
      };
      resolve(open.result);
    };
    open.onerror = () => reject(open.error);
    open.onblocked = () => reject(new Error("blocked"));
  });
}

function indexedDbBackend(db: IDBDatabase): Backend {
  const store = (name: StoreName, mode: IDBTransactionMode) => db.transaction(name, mode).objectStore(name);
  return {
    persistent: true,
    all: (name) => request(store(name, "readonly").getAll()),
    get: (name, id) => request(store(name, "readonly").get(id)),
    put: async (name, value) => void (await request(store(name, "readwrite").put(value))),
    remove: async (name, id) => void (await request(store(name, "readwrite").delete(id))),
    clear: async (name) => void (await request(store(name, "readwrite").clear())),
    count: (name) => request(store(name, "readonly").count()),
    commitAll: (records, meta) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(["intakes", "notes", "meta"], "readwrite");
        const intakes = tx.objectStore("intakes");
        const notes = tx.objectStore("notes");
        const metaStore = tx.objectStore("meta");
        for (const item of records.intakes) intakes.put(item);
        for (const item of records.notes) notes.put(item);
        if (meta?.put !== undefined) metaStore.put(meta.put);
        if (meta?.removeKey !== undefined) metaStore.delete(meta.removeKey);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error ?? new Error("aborted"));
      }),
  };
}

function memoryBackend(): Backend {
  const stores: Record<StoreName, Map<string, unknown>> = { intakes: new Map(), notes: new Map(), meta: new Map() };
  const idOf = (name: StoreName, value: unknown) => String((value as Record<string, unknown>)[name === "meta" ? "key" : "id"]);
  return {
    persistent: false,
    all: async (name) => [...stores[name].values()],
    get: async (name, id) => stores[name].get(id),
    put: async (name, value) => void stores[name].set(idOf(name, value), value),
    remove: async (name, id) => void stores[name].delete(id),
    clear: async (name) => stores[name].clear(),
    count: async (name) => stores[name].size,
    commitAll: async (records, meta) => {
      for (const item of records.intakes) stores.intakes.set(idOf("intakes", item), item);
      for (const item of records.notes) stores.notes.set(idOf("notes", item), item);
      if (meta?.put !== undefined) stores.meta.set(idOf("meta", meta.put), meta.put);
      if (meta?.removeKey !== undefined) stores.meta.delete(meta.removeKey);
    },
  };
}

let backendPromise: Promise<Backend> | undefined;

function backend(): Promise<Backend> {
  backendPromise ??= (async () => {
    if (typeof indexedDB === "undefined") return memoryBackend();
    try {
      return indexedDbBackend(await openDatabase());
    } catch {
      return memoryBackend();
    }
  })();
  return backendPromise;
}

/** False when storage is blocked and records only last until the page closes. */
export async function isPersistent(): Promise<boolean> {
  return (await backend()).persistent;
}

/** Asks the browser not to evict this site's data; true when granted. */
export async function requestPersistence(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    return (await navigator.storage.persisted()) || (await navigator.storage.persist());
  } catch {
    return false;
  }
}

/**
 * Whether this browser may hold records. Pages without a logbook skip the
 * dose clock's work entirely; the logbook page itself always looks.
 */
export function mayHaveRecords(): boolean {
  try {
    return localStorage.getItem(HINT_KEY) === "1";
  } catch {
    return false;
  }
}

export function setRecordsHint(present: boolean): void {
  try {
    if (present) localStorage.setItem(HINT_KEY, "1");
    else localStorage.removeItem(HINT_KEY);
  } catch {
    // Blocked storage: the records are in memory only anyway.
  }
}

/* ---------- Encryption ---------- */

const toBase64 = (bytes: Uint8Array): string => {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
};
const fromBase64 = (text: string): Uint8Array<ArrayBuffer> => {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
};

async function deriveKey(passphrase: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    material,
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt", "decrypt"],
  );
}

async function seal(key: CryptoKey, value: unknown): Promise<{ iv: string; data: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify(value)));
  return { iv: toBase64(iv), data: toBase64(new Uint8Array(data)) };
}

async function unseal(key: CryptoKey, sealed: { iv: string; data: string }): Promise<unknown> {
  const data = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromBase64(sealed.iv) }, key, fromBase64(sealed.data));
  return JSON.parse(new TextDecoder().decode(data));
}

const isSealed = (value: unknown): value is Sealed =>
  Boolean(value) && typeof (value as Sealed).iv === "string" && typeof (value as Sealed).data === "string";

let sessionKey: CryptoKey | undefined;

function sessionStore(): Storage | undefined {
  try {
    return window.sessionStorage;
  } catch {
    return undefined;
  }
}

async function rememberKey(key: CryptoKey): Promise<void> {
  sessionKey = key;
  try {
    const raw = new Uint8Array(await crypto.subtle.exportKey("raw", key));
    sessionStore()?.setItem(SESSION_KEY, toBase64(raw));
  } catch {
    // Blocked session storage: unlocked for this page only.
  }
}

async function loadKey(): Promise<CryptoKey | undefined> {
  if (sessionKey) return sessionKey;
  try {
    const raw = sessionStore()?.getItem(SESSION_KEY);
    if (!raw) return undefined;
    sessionKey = await crypto.subtle.importKey("raw", fromBase64(raw), "AES-GCM", true, ["encrypt", "decrypt"]);
    return sessionKey;
  } catch {
    return undefined;
  }
}

function forgetKey(): void {
  sessionKey = undefined;
  try {
    sessionStore()?.removeItem(SESSION_KEY);
  } catch {
    // Nothing stored.
  }
}

async function lockMeta(): Promise<LockMeta | undefined> {
  const meta = (await (await backend()).get("meta", "lock")) as LockMeta | undefined;
  return meta?.salt ? meta : undefined;
}

async function verifiedKey(meta: LockMeta): Promise<CryptoKey | undefined> {
  const key = await loadKey();
  if (!key) return undefined;
  try {
    return (await unseal(key, meta.check)) === CHECK_TEXT ? key : undefined;
  } catch {
    forgetKey();
    return undefined;
  }
}

export async function lockState(): Promise<LockState> {
  const meta = await lockMeta();
  if (!meta) return "open";
  return (await verifiedKey(meta)) ? "unlocked" : "locked";
}

/** The key to read and write with; `null` without a passphrase. Throws when locked. */
async function activeKey(): Promise<CryptoKey | null> {
  const meta = await lockMeta();
  if (!meta) return null;
  const key = await verifiedKey(meta);
  if (!key) throw new LockedError();
  return key;
}

export async function unlock(passphrase: string): Promise<boolean> {
  const meta = await lockMeta();
  if (!meta) return true;
  try {
    const key = await deriveKey(passphrase, fromBase64(meta.salt), meta.iterations);
    if ((await unseal(key, meta.check)) !== CHECK_TEXT) return false;
    await rememberKey(key);
    announce();
    return true;
  } catch {
    return false;
  }
}

export function lock(): void {
  forgetKey();
  announce("lock");
}

/** Sets or changes the passphrase and encrypts everything stored so far. */
export async function setPassphrase(passphrase: string): Promise<void> {
  const db = await backend();
  const records = await readAll();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await deriveKey(passphrase, salt, PBKDF2_ITERATIONS);
  const meta: LockMeta = {
    key: "lock",
    salt: toBase64(salt),
    iterations: PBKDF2_ITERATIONS,
    check: await seal(key, CHECK_TEXT),
  };
  const sealed = await encodeAll(records, key);
  await db.commitAll(sealed, { put: meta });
  await rememberKey(key);
  announce();
}

/** Stores everything unencrypted again. Needs the logbook unlocked. */
export async function removePassphrase(): Promise<void> {
  const db = await backend();
  const records = await readAll();
  await db.commitAll(records, { removeKey: "lock" });
  forgetKey();
  announce();
}

/* ---------- Records ---------- */

async function encode(key: CryptoKey | null, record: { id: string }): Promise<unknown> {
  return key ? { id: record.id, ...(await seal(key, record)) } : record;
}

async function decodeAll<T>(store: StoreName, key: CryptoKey | null, sanitize: (raw: unknown) => T | null): Promise<T[]> {
  const raw = await (await backend()).all(store);
  const records: T[] = [];
  for (const item of raw) {
    try {
      const value = isSealed(item) ? (key ? await unseal(key, item) : null) : item;
      const clean = sanitize(value);
      if (clean) records.push(clean);
    } catch {
      // A record this key cannot read is left where it is.
    }
  }
  return records;
}

async function readAll(): Promise<{ intakes: Intake[]; notes: Note[] }> {
  const key = await activeKey();
  return {
    intakes: await decodeAll("intakes", key, sanitizeIntake),
    notes: await decodeAll("notes", key, sanitizeNote),
  };
}

async function encodeAll(records: { intakes: Intake[]; notes: Note[] }, key: CryptoKey | null): Promise<{ intakes: unknown[]; notes: unknown[] }> {
  return {
    intakes: await Promise.all(records.intakes.map((intake) => encode(key, intake))),
    notes: await Promise.all(records.notes.map((note) => encode(key, note))),
  };
}

async function writeAll(records: { intakes: Intake[]; notes: Note[] }, key: CryptoKey | null): Promise<void> {
  const db = await backend();
  await db.commitAll(await encodeAll(records, key));
}

/** Whether IndexedDB / memory currently holds any intake or note (works while locked). */
export async function hasStoredRecords(): Promise<boolean> {
  try {
    const db = await backend();
    const [intakes, notes] = await Promise.all([db.count("intakes"), db.count("notes")]);
    return intakes + notes > 0;
  } catch {
    return mayHaveRecords();
  }
}

/** Reads both stores in a single decryption pass. Empty while locked. */
export async function readAllRecords(): Promise<{ intakes: Intake[]; notes: Note[] }> {
  try {
    const { intakes, notes } = await readAll();
    return {
      intakes: intakes.sort((a, b) => b.at - a.at),
      notes: notes.sort((a, b) => b.at - a.at),
    };
  } catch (error) {
    if (error instanceof LockedError) return { intakes: [], notes: [] };
    throw error;
  }
}

/** Newest first. Empty while locked: check `lockState()` to tell the two apart. */
export async function listIntakes(): Promise<Intake[]> {
  return (await readAllRecords()).intakes;
}

export async function listNotes(): Promise<Note[]> {
  return (await readAllRecords()).notes;
}

export async function saveIntake(input: Partial<Intake> & Pick<Intake, "substance" | "at">): Promise<Intake> {
  const intake = sanitizeIntake(input);
  if (!intake) throw new Error("invalid-intake");
  const key = await activeKey();
  const db = await backend();
  await db.put("intakes", await encode(key, intake));
  if (db.persistent) void requestPersistence();
  setRecordsHint(true);
  announce();
  return intake;
}

export async function deleteIntake(id: string): Promise<void> {
  await activeKey();
  const db = await backend();
  await db.remove("intakes", id);
  if ((await db.count("intakes")) + (await db.count("notes")) === 0) setRecordsHint(false);
  announce();
}

export async function saveNote(input: Partial<Note> & Pick<Note, "text" | "at">): Promise<Note> {
  const note = sanitizeNote(input);
  if (!note) throw new Error("invalid-note");
  const key = await activeKey();
  const db = await backend();
  await db.put("notes", await encode(key, note));
  if (db.persistent) void requestPersistence();
  setRecordsHint(true);
  announce();
  return note;
}

export async function deleteNote(id: string): Promise<void> {
  await activeKey();
  const db = await backend();
  await db.remove("notes", id);
  if ((await db.count("intakes")) + (await db.count("notes")) === 0) setRecordsHint(false);
  announce();
}

/* ---------- Export, import, wipe ---------- */

export async function exportLogbook(): Promise<ExportFile> {
  const { intakes, notes } = await readAll();
  return buildExport(intakes, notes);
}

/** Adds the records of an export file; a record with a known id is replaced. */
export async function importLogbook(json: string): Promise<{ intakes: number; notes: number }> {
  const records = parseExport(json);
  await writeAll(records, await activeKey());
  if (records.intakes.length + records.notes.length > 0) setRecordsHint(true);
  announce();
  return { intakes: records.intakes.length, notes: records.notes.length };
}

/** Deletes every record and the passphrase. Works while locked. */
export async function wipeLogbook(): Promise<void> {
  const db = await backend();
  await Promise.all([db.clear("intakes"), db.clear("notes"), db.clear("meta")]);
  forgetKey();
  setRecordsHint(false);
  announce();
}

/* ---------- Change notifications ---------- */

let channel: BroadcastChannel | undefined;
/** Tells this page's own messages apart from another tab's. */
const PAGE_ID = Math.random().toString(36).slice(2);

type BroadcastPayload = { from: string; action: "change" | "lock" };

function announce(action: BroadcastPayload["action"] = "change"): void {
  if (typeof document === "undefined") return;
  document.dispatchEvent(new CustomEvent(LOG_CHANGE_EVENT));
  try {
    channel ??= new BroadcastChannel(PRIVATE_DB);
    channel.postMessage({ from: PAGE_ID, action } satisfies BroadcastPayload);
  } catch {
    // No BroadcastChannel: other tabs see the change on their next load.
  }
}

/** Calls back after any change, in this tab or another. Returns the unsubscribe. */
export function onLogChange(callback: () => void): () => void {
  document.addEventListener(LOG_CHANGE_EVENT, callback);
  let listener: BroadcastChannel | undefined;
  try {
    listener = new BroadcastChannel(PRIVATE_DB);
    listener.onmessage = (event) => {
      const payload = event.data as BroadcastPayload | string | undefined;
      if (typeof payload === "string") {
        if (payload !== PAGE_ID) callback();
        return;
      }
      if (!payload || payload.from === PAGE_ID) return;
      if (payload.action === "lock") forgetKey();
      callback();
    };
  } catch {
    listener = undefined;
  }
  return () => {
    document.removeEventListener(LOG_CHANGE_EVENT, callback);
    listener?.close();
  };
}
