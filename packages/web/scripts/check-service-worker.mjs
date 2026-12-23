/**
 * Guards the built service worker (dist/sw.js) against the ways it has
 * broken the site before. Runs after every build and fails it on:
 *
 * - an offline file that Cloudflare would redirect or not find: the offline
 *   copy would never be complete. Cloudflare's default "auto-trailing-slash" serves
 *   `mdma/index.html` at `/mdma/` and redirects `/mdma` and
 *   `/mdma/index.html` there;
 * - a page listed twice, or one that must stay online-only (/about, /logo,
 *   /cache) in the offline copy;
 * - a catch-all navigation fallback, which answers new or unknown URLs with
 *   another page (the combos shell sent /about into a reload loop);
 * - a worker that waits for every tab to close before it takes over, or that
 *   has to download the site first (Workbox precaching): clients where that
 *   fails stay on the old version for good;
 * - a build that scripts/stamp-build.mjs didn't stamp, whose pages could not
 *   tell that they are outdated.
 *
 * Usage: node scripts/check-service-worker.mjs [distDir]
 */
import fs from "node:fs";
import path from "node:path";

const dist = path.resolve(process.argv[2] ?? new URL("../dist", import.meta.url).pathname);
const swPath = path.join(dist, "sw.js");
const ONLINE_ONLY = [/^(?:[a-z]{2}\/)?404(?:\/|$)/, /^vision\//, /^logo\//, /^cache\//, /^admin\//, /^compare\//, /^datapack\//, /^assets\/store\//, /^assets\/brand\//, /^downloads\//, /^legal\//, /^privacy\//, /^(?:[a-z]{2}\/)?guides\/chemsex\//, /^assets\/guides\//, /^preview\//];
const errors = [];
/** Problems with the worker itself, listed before the per-URL ones. */
const structural = [];

if (!fs.existsSync(swPath)) {
  console.error(`check-service-worker: ${swPath} is missing`);
  process.exit(1);
}
const sw = fs.readFileSync(swPath, "utf8");

const urls = [...sw.matchAll(/["']?url["']?\s*:\s*["']([^"']+)["']/g)].map((match) => match[1]);
if (urls.length === 0) structural.push("no precache manifest found in sw.js");

const isFile = (relative) => fs.existsSync(path.join(dist, relative)) && fs.statSync(path.join(dist, relative)).isFile();

/** How Cloudflare's auto-trailing-slash asset handling answers `url`. */
function cloudflareResponse(url) {
  const relative = url === "./" ? "" : url.replace(/^\.?\//, "");
  if (relative === "" || relative.endsWith("/")) {
    return isFile(`${relative}index.html`) ? 200 : 404;
  }
  const last = relative.split("/").pop();
  if (last.endsWith(".html")) return isFile(relative) ? 307 : 404;
  if (last.includes(".")) return isFile(relative) ? 200 : 404;
  if (isFile(`${relative}.html`)) return 200;
  return isFile(`${relative}/index.html`) ? 307 : 404;
}

const seen = new Map();
for (const url of urls) {
  const status = cloudflareResponse(url);
  if (status !== 200) errors.push(`offline file ${url} would get ${status === 307 ? "a redirect" : "a 404"} from Cloudflare`);
  const page = url.replace(/^\.?\//, "").replace(/index\.html$/, "").replace(/\/?$/, "");
  if (!/\.[a-z0-9]+$/i.test(page)) {
    if (seen.has(page)) errors.push(`page /${page} is listed twice (${seen.get(page)}, ${url})`);
    seen.set(page, url);
  }
  if (ONLINE_ONLY.some((pattern) => pattern.test(url.replace(/^\.?\//, "")))) errors.push(`online-only page in the offline copy: ${url}`);
}

if (/new [\w.]*NavigationRoute\(|createHandlerBoundToURL\(/.test(sw)) {
  structural.push("sw.js registers a navigation fallback: unknown and new URLs would be answered with another page");
}
if (/precacheAndRoute|PrecacheController/.test(sw)) {
  structural.push("sw.js uses Workbox precaching: an install would depend on downloading the whole site");
}
if (!/skipWaiting\(\)/.test(sw)) structural.push("sw.js does not call skipWaiting(): new deploys would wait for every tab to close");
if (!/clients\.claim\(\)/.test(sw)) structural.push("sw.js does not call clients.claim()");

const versionPath = path.join(dist, "version.json");
const build = fs.existsSync(versionPath) ? JSON.parse(fs.readFileSync(versionPath, "utf8")).build : null;
const home = fs.readFileSync(path.join(dist, "index.html"), "utf8");
if (!build) structural.push("version.json is missing or has no build id");
else if (!sw.includes(build) || !home.includes(`name="psy-build" content="${build}"`)) {
  structural.push(`sw.js or index.html does not carry the build id ${build}`);
}
errors.unshift(...structural);

if (errors.length) {
  console.error(`check-service-worker: ${errors.length} problem(s) in ${swPath}`);
  for (const error of errors.slice(0, 40)) console.error(`  - ${error}`);
  if (errors.length > 40) console.error(`  … and ${errors.length - 40} more`);
  process.exit(1);
}
console.log(`check-service-worker: build ${build}, ${urls.length} offline files, ${seen.size} pages, all served without redirects`);
