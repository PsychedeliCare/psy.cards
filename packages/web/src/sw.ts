/// <reference lib="webworker" />
/**
 * The psy.cards service worker (bundled by @vite-pwa/astro, `injectManifest`).
 *
 * Two rules keep visitors from getting stuck on an old version:
 *
 * 1. Online, pages, cards and data always come from the network. The offline
 *    copy only answers when the network fails or takes too long, so a page is
 *    never older than the last deploy just because it is cached.
 * 2. Installing downloads nothing. A new worker takes over at once, however
 *    slow the connection or full the device; the offline copy is filled
 *    afterwards, file by file, and picks up where it left off. (Workers until
 *    December 2026 had to store the whole site, 124 MB, before they could
 *    replace their predecessor. One failed file kept the old version.)
 *
 * `/sw.js` is the one file browsers always request from the network, whatever
 * an old worker does, so this is also the way to reach every client: see
 * OFFLINE_EPOCH.
 */
declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: Array<{ url: string; revision: string | null }> };

/** Filled in by scripts/stamp-build.mjs; same value as /version.json. */
const BUILD = "__PSY_BUILD__";

/**
 * Increase to make every client start over: on its next visit the new worker
 * reloads all open psy.cards tabs and replaces the offline copy.
 */
const OFFLINE_EPOCH = 1;

const OFFLINE_PREFIX = "psy-offline-";
/** The site itself: exactly the files in the build manifest. */
const OFFLINE_CACHE = `${OFFLINE_PREFIX}${OFFLINE_EPOCH}`;
/** On-demand content outside the manifest (per-country data packs), kept by content hash. */
const CONTENT_CACHE = "psy-cards-content-v4";
/** Filled by earlier workers, discarded on activation. */
const DISCARDED_CACHES = ["psy-cards-content", "psy-cards-content-v2", "psy-cards-content-v3"];

const REVISION_HEADER = "x-psy-revision";
const NETWORK_TIMEOUT_MS = 3000;
const FILL_CONCURRENCY = 6;

const CONTENT_PATH = /^\/(?:(?:fr|de|it|es|pt|pl|ga)\/)?card\//;
const NESTED_DETAIL_PATH = /^(\/(?:fr|de|it|es|pt|pl|ga))?\/([a-z0-9-]+)\/(?:about|body|doses|ld50|spacing|effects|combinations|dependence|help|emergency|legal)(?:\/[a-z0-9-]+)?\/$/;
const HASHED_PATH = /^\/(?:_astro|data)\//;
const LOCAL_PACK_PREFIX = /^(\/data\/local\/[a-z]{2}\.)/;
/** Always left to the browser, so they work whatever state this worker is in. */
const UNTOUCHED_PATH = /^\/(?:sw\.js|version\.json|cache(?:\/.*)?)$/;

/** Path -> revision of every file in this build. */
const MANIFEST = new Map(
  self.__WB_MANIFEST.map(({ url, revision }) => {
    const { pathname } = new URL(url, `${self.location.origin}/`);
    // Pages name the build they belong to, so they change with every build.
    return [pathname, isPagePath(pathname) && !CONTENT_PATH.test(pathname) ? BUILD : String(revision)] as const;
  })
);

/** A path to a page rather than a file: no extension in its last segment. */
function isPagePath(pathname: string): boolean {
  const last = pathname.split("/").pop() ?? "";
  return !last.includes(".") || last === "index.html";
}

/** `/mdma` and `/mdma/index.html` are the page Cloudflare serves at `/mdma/`. */
function canonicalPath(pathname: string): string {
  return isPagePath(pathname) ? pathname.replace(/index\.html$/, "").replace(/\/?$/, "/") : pathname;
}

function localeOf(pathname: string): string | null {
  return pathname.match(/^\/(fr|de|it|es|pt|pl|ga)\//)?.[1] ?? pathname.match(/^\/data\/(en|fr|de|it|es|pt|pl|ga)\//)?.[1] ?? null;
}

/** Offline copies made by earlier workers, replaced once ours is complete. */
function isSuperseded(cacheName: string): boolean {
  return cacheName.startsWith("workbox-precache") || (cacheName.startsWith(OFFLINE_PREFIX) && cacheName !== OFFLINE_CACHE);
}

/** A storable copy. Browsers refuse a redirected response for a navigation. */
function storable(response: Response, revision?: string): Response {
  const headers = new Headers(response.headers);
  if (revision) headers.set(REVISION_HEADER, revision);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

async function findStored(path: string): Promise<Response | undefined> {
  const own = (await (await caches.open(OFFLINE_CACHE)).match(path)) ?? (await (await caches.open(CONTENT_CACHE)).match(path, { ignoreVary: true }));
  if (own) return own;
  // Nested card routes (e.g. /lsd/effects/acuity-enhancement) resolve to the
  // top-level substance page so deep links work offline too.
  const nested = path.match(NESTED_DETAIL_PATH);
  if (nested) {
    const parentPath = `${nested[1] ?? ""}/${nested[2]}/`;
    const parent = await (await caches.open(OFFLINE_CACHE)).match(parentPath);
    if (parent) return parent;
  }
  // Until our copy is complete, an earlier worker's still works offline.
  // Its keys carry a revision in the query and may spell out index.html.
  const spellings = path.endsWith("/") ? [path, `${path}index.html`] : [path];
  for (const name of (await caches.keys()).filter(isSuperseded)) {
    const cache = await caches.open(name);
    for (const spelling of spellings) {
      const found = await cache.match(spelling, { ignoreSearch: true, ignoreVary: true });
      if (found) return found.redirected ? storable(found) : found;
    }
  }
  return undefined;
}

self.addEventListener("install", () => {
  void self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const replacesOldVersion = (await caches.keys()).some(isSuperseded);
      await Promise.all(DISCARDED_CACHES.map((name) => caches.delete(name)));
      await self.clients.claim();
      if (!replacesOldVersion) return;
      // Open tabs run an old worker's pages, whose scripts can't be relied on
      // to notice this one. Not awaited: the reload waits for activation.
      for (const client of await self.clients.matchAll({ type: "window" })) {
        client.navigate(client.url).catch(() => {});
      }
    })()
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || UNTOUCHED_PATH.test(url.pathname)) return;

  const path = canonicalPath(url.pathname);
  if (CONTENT_PATH.test(path) || isPagePath(path)) {
    event.respondWith(networkFirst(event, path));
  } else if (HASHED_PATH.test(path) || MANIFEST.has(path)) {
    event.respondWith(currentFile(event, path));
  }
});

/** Pages, cards and data: fresh whenever there is a working connection. */
async function networkFirst(event: FetchEvent, path: string): Promise<Response> {
  const network = fetch(event.request).then((response) => {
    if (response.status === 200 && CONTENT_PATH.test(path) && !MANIFEST.has(path)) {
      const copy = storable(response.clone());
      event.waitUntil(caches.open(CONTENT_CACHE).then((cache) => cache.put(path, copy)).catch(() => {}));
    }
    return response;
  });
  const timeout = new Promise<undefined>((resolve) => setTimeout(resolve, NETWORK_TIMEOUT_MS));
  const fresh = await Promise.race([network.catch(() => undefined), timeout]);
  if (fresh && fresh.status < 500) return fresh;
  return (await findStored(path)) ?? network;
}

async function storeDataPack(path: string, response: Response): Promise<void> {
  const cache = await caches.open(CONTENT_CACHE);
  const localPrefix = path.match(LOCAL_PACK_PREFIX)?.[1];
  if (localPrefix) {
    const keys = await cache.keys();
    await Promise.all(
      keys
        .filter((key) => {
          const keyPath = new URL(key.url).pathname;
          return keyPath.startsWith(localPrefix) && keyPath !== path;
        })
        .map((key) => cache.delete(key))
    );
  }
  await cache.put(path, response);
}

/** Scripts, styles, fonts, images and content-hashed data packs. */
async function currentFile(event: FetchEvent, path: string): Promise<Response> {
  const { request } = event;
  if (HASHED_PATH.test(path)) {
    const stored = await findStored(path);
    if (stored) return stored;
    const response = await fetch(request);
    if (response.status === 200 && path.startsWith("/data/") && !MANIFEST.has(path)) {
      const copy = storable(response.clone());
      event.waitUntil(storeDataPack(path, copy).catch(() => {}));
    }
    if (response.status !== 404 || request.destination !== "script" || !path.startsWith("/_astro/")) return response;
    // A page from an earlier build. The server has a script for it that leads
    // to the current one, but can't see from here that a script was wanted.
    return fetch(request.url, { headers: { "X-Psy-Script": "1" } });
  }
  const stored = await (await caches.open(OFFLINE_CACHE)).match(path);
  if (stored?.headers.get(REVISION_HEADER) === MANIFEST.get(path)) return stored;
  try {
    return await fetch(request);
  } catch (error) {
    const fallback = stored ?? (await findStored(path));
    if (fallback) return fallback;
    throw error;
  }
}

/**
 * Brings the offline copy up to this build, for the given language and those
 * already stored. Pages come last and old files go only at the end, so at any
 * point every stored page has the scripts and styles it refers to.
 */
async function fillOffline(locale: string): Promise<boolean> {
  const cache = await caches.open(OFFLINE_CACHE);
  const storedPaths = (await cache.keys()).map((request) => new URL(request.url).pathname);
  const locales = new Set<string | null>([null, locale, ...storedPaths.map(localeOf)]);
  const wanted = [...MANIFEST].filter(([path]) => locales.has(localeOf(path)));
  const files = wanted.filter(([path]) => !isPagePath(path));
  const pages = wanted.filter(([path]) => isPagePath(path));

  for (const batch of [files, pages]) {
    let complete = true;
    const store = async (): Promise<void> => {
      for (let entry = batch.shift(); entry; entry = batch.shift()) {
        const [path, revision] = entry;
        try {
          const stored = await cache.match(path);
          if (stored?.headers.get(REVISION_HEADER) === revision) continue;
          const response = await fetch(path, { cache: "no-cache", headers: { "X-Psy-Card": "1" } });
          if (!response.ok) throw new Error(`${path}: ${response.status}`);
          await putMakingRoom(cache, path, storable(response, revision));
        } catch {
          complete = false;
        }
      }
    };
    await Promise.all(Array.from({ length: FILL_CONCURRENCY }, store));
    if (!complete) return false;
  }

  await Promise.all(storedPaths.filter((path) => !MANIFEST.has(path)).map((path) => cache.delete(path)));
  await deleteSuperseded();
  return true;
}

async function putMakingRoom(cache: Cache, path: string, response: Response): Promise<void> {
  const retry = response.clone();
  try {
    await cache.put(path, response);
  } catch (error) {
    // Most likely out of space; an earlier worker's copy is by far the largest.
    if (!(await deleteSuperseded())) throw error;
    await cache.put(path, retry);
  }
}

async function deleteSuperseded(): Promise<boolean> {
  const deleted = await Promise.all((await caches.keys()).filter(isSuperseded).map((name) => caches.delete(name)));
  return deleted.includes(true);
}

let filling: { locale: string; done: Promise<boolean> } | null = null;

self.addEventListener("message", (event) => {
  const port = event.ports[0];
  // Asked by the "updating" card (src/worker.js) shown on pages from before
  // October 2026; any number from 2 up tells it to reload.
  if (event.data?.type === "psy:version") port?.postMessage(4);

  // Sent by every page once it has loaded, and by "Download for offline use".
  if (event.data?.type === "psy:offline") {
    const locale = String(event.data.locale ?? "en");
    if (filling?.locale !== locale) {
      const current = { locale, done: fillOffline(locale).catch(() => false) };
      filling = current;
      void current.done.then(() => {
        if (filling === current) filling = null;
      });
    }
    event.waitUntil(filling!.done.then((complete) => port?.postMessage({ complete })));
  }
});
