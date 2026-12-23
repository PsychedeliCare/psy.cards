/**
 * Shared PWA constants used by the Vite plugin and client UI.
 * Keep manifest fields in sync with astro.config.mjs workbox settings.
 */

export const PWA_THEME_COLOR = "#0b0b0c";
export const PWA_BACKGROUND_COLOR = "#0b0b0c";
export const PWA_START_URL = "/";

export const PWA_GLOB_PATTERNS = [
  "**/*.{html,js,css,woff2,svg,png,jpg,webp,avif,json}",
];

/**
 * Redundant font formats — woff2 is enough for offline use. The 3D logo
 * (/logo, and the /about hero that reuses it) bundles three.js into the
 * `scene` chunk; it is decoration, so offline installs skip it. /about is an
 * unlisted landing page: installs never download it or its own assets.
 */
export const PWA_GLOB_IGNORES = [
  "**/*.{ttf,woff,eot}",
  "**/node_modules/**",
  "logo/**",
  "assets/logo-animated.*",
  "_astro/logo.astro_*.js",
  "_astro/scene.*.js",
  "vision/**",
  "_astro/VisionPage.astro_*.js",
  "_astro/vision.*.css",
  // The chemsex guide is an unlisted presentation: online only, like /about.
  // The listed guides (/guides, /guides/maps) are part of the offline copy.
  "guides/chemsex/**",
  "*/guides/chemsex/**",
  "assets/guides/**",
  // Unlisted look at our Instagram posts; its videos need a connection anyway.
  "preview/**",
  "_astro/ChemsexGuidePage.*",
  // Per-country legal/organisation packs are content-hashed and cached on
  // demand as each visitor uses their country, rather than pre-downloading all
  // 50 countries. Print layouts are for printing, online.
  "data/local/**",
  "print/**",
  "*/print/**",
  "print-cards/**",
  "*/print-cards/**",
  // Shown for addresses that don't exist, which only the server knows.
  "404.html",
  "*/404/**",
  // The way out for a client in trouble, so never answered from a cache.
  "cache/**",
  // Internal admin dashboard & unlisted ecosystem comparison: online-only, never precached for visitors.
  "admin/**",
  "_astro/publish.*",
  "compare/**",
  "_astro/compare.*",
  // Native iOS/Android OTA data packs, store marketing exports, brand kit & privacy legal page: never precached into visitor browser storage.
  "datapack/**",
  "assets/store/**",
  "assets/brand/**",
  "downloads/**",
  "legal/**",
  "privacy/**",
];

/** Allow large font assets and hero images in the precache manifest. */
export const PWA_MAX_CACHE_BYTES = 5 * 1024 * 1024;

type PrecacheEntry = { url: string; revision: string | null; size: number };

/**
 * The URL a built page is served at without a redirect. Astro writes
 * `mdma/index.html`; Cloudflare answers `/mdma/index.html` and `/mdma` with a
 * 307 to `/mdma/`. Precaching a redirecting URL costs a redirect per page at
 * install (and Safari rejects redirected responses for navigations), so each
 * page is precached once, as `mdma/`. The service worker (src/sw.ts) maps
 * the other spellings onto it.
 */
export function canonicalPageUrl(url: string): string {
  if (url === "index.html") return "./";
  if (url.endsWith("/index.html")) return url.slice(0, -"index.html".length);
  return url.replace(/\.html$/, "");
}

/** Workbox manifest transform applying `canonicalPageUrl` to every page. */
export function canonicalPageEntries(entries: PrecacheEntry[]) {
  return {
    manifest: entries.map((entry) => (entry.url.endsWith(".html") ? { ...entry, url: canonicalPageUrl(entry.url) } : entry)),
    warnings: [] as string[],
  };
}
