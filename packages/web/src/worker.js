import { instagramPreview } from "./instagram-preview.js";

const BURNING_MOUNTAIN_HOST = "burning-mountain.psy.cards";
const BURNING_MOUNTAIN_SHORT_HOST = "bm.psy.cards";
const BURNING_MOUNTAIN_ROUTE = "/burning-mountain";
const BURNING_MOUNTAIN_HOSTS = new Set([
	BURNING_MOUNTAIN_HOST,
	BURNING_MOUNTAIN_SHORT_HOST,
]);
const LOCALES = new Set(["fr", "de", "it", "es", "pt", "pl", "ga"]);
const PASSTHROUGH_SEGMENTS = new Set([
	"_astro",
	"assets",
	"card",
	"combo-data",
	"data",
	"datapack",
	"extras",
	"fontshare",
	"favicon.png",
	"logo.svg",
	"logo-animated.svg",
	"questionnaires",
	"robots.txt",
	"sitemap.xml",
	"tools",
]);
const RESERVED_TOP_SEGMENTS = new Set([
	"about",
	"admin",
	"burning-mountain",
	"cache",
	"combos",
	"compare",
	"disclaimer",
	"downloads",
	"extras",
	"guides",
	"improvements",
	"legal",
	"logo",
	"media",
	"press",
	"preview",
	"print",
	"print-cards",
	"privacy",
	"questionnaires",
	"sources",
	"substances",
	"terms",
	"tools",
	"vision",
	"wheel",
]);
const DETAIL_SEGMENTS = new Set([
	"about",
	"body",
	"doses",
	"ld50",
	"spacing",
	"timeline",
	"effects",
	"prepare",
	"combinations",
	"dependence",
	"help",
	"emergency",
	"legal",
]);

/** Root-level files that must not be prefixed with /burning-mountain on bm.psy.cards. */
function isRootPassthroughAsset(pathname) {
	const segments = pathname.split("/").filter(Boolean);
	if (segments.length !== 1) return false;
	const name = segments[0];
	return (
		name === "sw.js" ||
		name === "manifest.webmanifest" ||
		name === "version.json" ||
		name === "registerSW.js" ||
		name === "favicon.png" ||
		name === "appicon.png" ||
		/^sitemap-[a-z]{2}\.xml$/.test(name) ||
		name === "logo.svg" ||
		name === "logo-animated.svg" ||
		(name.startsWith("workbox-") && name.endsWith(".js"))
	);
}

function withPath(request, pathname) {
	const url = new URL(request.url);
	url.pathname = pathname;
	return new Request(url, request);
}

function redirectTo(url, status = 308) {
	return Response.redirect(url, status);
}

function canonicalBmPathname(pathname) {
	let canonical = pathname;
	const indexMatch = canonical.match(/^\/(?:(fr|de|it|es|pt|pl|ga)\/)?index\.html$/);
	if (indexMatch) {
		canonical = indexMatch[1] ? `/${indexMatch[1]}/` : "/";
	}

	const segments = canonical.split("/").filter(Boolean);
	if (segments[0] === "burning-mountain") {
		segments.shift();
	} else if (LOCALES.has(segments[0]) && segments[1] === "burning-mountain") {
		segments.splice(1, 1);
	}

	if (segments.length === 0) return "/";
	if (segments.length === 1 && LOCALES.has(segments[0])) return `/${segments[0]}/`;
	return `/${segments.join("/")}`;
}

// Astro builds pages as `<route>/index.html` (directory format). The Cloudflare
// asset server redirects a slash-less directory request to its trailing-slash
// form, which would leak the internal `/burning-mountain/` prefix back to the
// client and cause a redirect loop. Request the trailing-slash form directly so
// the asset server returns `index.html` (200) instead of a redirect. Files with
// an extension (e.g. `lsd.png`) are left untouched.
function isSubstanceSlugSegment(segment) {
	return (
		Boolean(segment) &&
		!LOCALES.has(segment) &&
		!PASSTHROUGH_SEGMENTS.has(segment) &&
		!segment.includes(".")
	);
}

function isNestedDetailTail(rest) {
	if (rest.length === 1) return DETAIL_SEGMENTS.has(rest[0]);
	if (rest.length === 2) {
		return rest[0] === "effects" && Boolean(rest[1]) && !rest[1].includes(".");
	}
	return false;
}

/**
 * Maps nested client-routed substance card URLs (e.g. /lsd/effects,
 * /lsd/effects/acuity-enhancement, /fr/lsd/ld50) back to the top-level
 * substance HTML so SSR and OpenGraph stay on the substance card.
 */
function nestedSubstanceAssetPath(pathname) {
	const segments = pathname.split("/").filter(Boolean);
	if (segments.length < 2 || segments.length > 4) return null;

	const hasLocale = LOCALES.has(segments[0]);
	const substance = hasLocale ? segments[1] : segments[0];
	const rest = segments.slice(hasLocale ? 2 : 1);

	if (
		!substance ||
		!isSubstanceSlugSegment(substance) ||
		RESERVED_TOP_SEGMENTS.has(substance) ||
		!isNestedDetailTail(rest)
	) {
		return null;
	}

	return hasLocale ? `/${segments[0]}/${substance}/` : `/${substance}/`;
}

function burningMountainIndexAssetPath(canonicalPath) {
	const segments = canonicalPath.split("/").filter(Boolean);
	if (segments.length === 0) return ensureDirectorySlash(BURNING_MOUNTAIN_ROUTE);
	if (segments.length === 1 && LOCALES.has(segments[0])) {
		return ensureDirectorySlash(`/${segments[0]}${BURNING_MOUNTAIN_ROUTE}`);
	}
	if (
		isSubstanceSlugSegment(segments[0]) &&
		(segments.length === 1 || isNestedDetailTail(segments.slice(1)))
	) {
		return ensureDirectorySlash(BURNING_MOUNTAIN_ROUTE);
	}
	if (
		LOCALES.has(segments[0]) &&
		isSubstanceSlugSegment(segments[1]) &&
		(segments.length === 2 || isNestedDetailTail(segments.slice(2)))
	) {
		return ensureDirectorySlash(`/${segments[0]}${BURNING_MOUNTAIN_ROUTE}`);
	}
	return null;
}

function mainSiteBurningMountainIndexPath(pathname) {
	const segments = pathname.split("/").filter(Boolean);
	if (
		segments[0] === "burning-mountain" &&
		segments.length >= 2 &&
		isSubstanceSlugSegment(segments[1])
	) {
		return ensureDirectorySlash(BURNING_MOUNTAIN_ROUTE);
	}
	if (
		LOCALES.has(segments[0]) &&
		segments[1] === "burning-mountain" &&
		segments.length >= 3 &&
		isSubstanceSlugSegment(segments[2])
	) {
		return ensureDirectorySlash(`/${segments[0]}/burning-mountain`);
	}
	return null;
}

function ensureDirectorySlash(path) {
	const lastSegment = path.split("/").pop();
	if (!lastSegment || lastSegment.includes(".")) return path;
	return path.endsWith("/") ? path : `${path}/`;
}

function burningMountainAssetPath(pathname) {
	const indexPath = burningMountainIndexAssetPath(pathname);
	if (indexPath) return indexPath;

	const segments = pathname.split("/").filter(Boolean);
	if (segments.length === 0) return `${BURNING_MOUNTAIN_ROUTE}/`;
	if (isRootPassthroughAsset(pathname)) return pathname;
	if (PASSTHROUGH_SEGMENTS.has(segments[0])) return ensureDirectorySlash(pathname);

	const [first, second, ...rest] = segments;
	if (LOCALES.has(first)) {
		if (!second) return `/${first}${BURNING_MOUNTAIN_ROUTE}/`;
		if (PASSTHROUGH_SEGMENTS.has(second)) return ensureDirectorySlash(pathname);
		return ensureDirectorySlash(
			`/${first}${BURNING_MOUNTAIN_ROUTE}/${[second, ...rest].join("/")}`
		);
	}

	return ensureDirectorySlash(`${BURNING_MOUNTAIN_ROUTE}/${segments.join("/")}`);
}

/**
 * Service workers installed before October 2026 answered any page they did
 * not know with the combos page, whose script then loads `/card/<path>` and,
 * when that 404s, reloads the page: forever (/about did this). That old code
 * keeps running on visitors' devices until the new worker (src/sw.ts) takes
 * over. Current pages send X-Psy-Card with their card requests; a missing
 * card requested without it gets this "updating" card instead of a 404, which
 * the old page shows rather than reloading, and which reloads it into the
 * real page as soon as the new worker controls it. /cache is the manual way
 * out.
 */
const CARD_PATH = /^\/(?:(fr|de|it|es|pt|pl|ga)\/)?card\/[^/]+\/?$/;
const UPDATE_COPY = {
	en: ["PSY.CARDS is updating", "This page opens by itself in a moment.", "Still here after a minute? Reset PSY.CARDS on this device"],
	fr: ["PSY.CARDS se met à jour", "Cette page s'ouvre d'elle-même dans un instant.", "Toujours là après une minute ? Réinitialisez PSY.CARDS sur cet appareil"],
	de: ["PSY.CARDS wird aktualisiert", "Diese Seite öffnet sich gleich von selbst.", "Nach einer Minute noch hier? PSY.CARDS auf diesem Gerät zurücksetzen"],
	it: ["PSY.CARDS si sta aggiornando", "Questa pagina si apre da sola tra un momento.", "Ancora qui dopo un minuto? Reimposta PSY.CARDS su questo dispositivo"],
};
// Runs in the old page (fragments' <script>s don't): reload once a worker
// that answers "psy:version" (src/sw.ts) is active, or when it takes over.
const UPDATE_SCRIPT = `(function(){var s=navigator.serviceWorker;if(!s)return;var k='psy-update-reloads',n=+(sessionStorage.getItem(k)||0);function go(){if(n>2)return;sessionStorage.setItem(k,n+1);location.reload()}s.addEventListener('controllerchange',go);s.getRegistration().then(function(r){if(!r)return;r.update();var w=r.active;if(!w)return;var c=new MessageChannel();c.port1.onmessage=function(e){if(e.data>=2)go()};w.postMessage({type:'psy:version'},[c.port2])})})()`;

function updateCard(locale) {
	const [title, text, reset] = UPDATE_COPY[locale] ?? UPDATE_COPY.en;
	const html = `<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>${title}</title></head><body><div data-card-fragment><div style="display:grid;justify-items:center;gap:12px;max-width:340px;margin:0 auto;padding:40px 24px;border-radius:24px;background:#151518;color:#f3f3f5;font:16px/1.5 system-ui,sans-serif;text-align:center"><img src="/favicon.png" alt="" width="56" height="56" onload="${UPDATE_SCRIPT.replace(/"/g, "&quot;")}"><h2 style="margin:0;font-size:22px">${title}</h2><p style="margin:0;color:#b9b9c0">${text}</p><a href="/cache/" style="color:#f3f3f5;font-size:14px">${reset}</a></div></div></body></html>`;
	return new Response(html, {
		headers: {
			"content-type": "text/html; charset=utf-8",
			"cache-control": "no-store",
			"x-robots-tag": "noindex",
		},
	});
}

async function cardOrUpdate(request, env, locale) {
	const response = await env.ASSETS.fetch(request);
	// Current pages mark their requests (src/scripts/card-request.ts) and
	// handle a 404 themselves.
	if (response.status !== 404 || request.headers.has("x-psy-card")) return response;
	return updateCard(locale);
}

/**
 * Two ways back to the current version for a browser that is stuck on an old
 * one. A redirect from here can't help it: its service worker answers for the
 * page, so the request never arrives. What does arrive is
 *
 * - `/cache/reset`, which no service worker since August 2026 intercepts. It
 *   removes the service worker and every cache, keeps the visitor's settings,
 *   and opens the page in `?to=` (default: the home page). The link can be
 *   given to anyone who reports a problem;
 * - requests for scripts of an earlier build. An outdated page asking for one
 *   gets a script that sends it to `/cache/reset` instead of a 404.
 */
const RESET_PATH = /^\/cache\/reset\/?$/;
const RESET_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>PSY.CARDS</title></head><body style="margin:0;display:grid;place-items:center;min-height:100vh;background:#0b0b0c;color:#f3f3f5;font:16px/1.5 system-ui,sans-serif"><p>Updating PSY.CARDS…</p><script>
(async function () {
  var target = new URL("/", location.origin);
  try {
    var to = new URL(new URLSearchParams(location.search).get("to") || "/", location.origin);
    if (to.origin === location.origin && !/^\\/cache\\/reset/.test(to.pathname)) target = to;
  } catch (e) {}
  var work = (async function () {
    if ("serviceWorker" in navigator) {
      var registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map(function (r) { return r.unregister(); }));
    }
    if ("caches" in window) {
      var names = await caches.keys();
      await Promise.all(names.map(function (n) { return caches.delete(n); }));
    }
  })().catch(function () {});
  await Promise.race([work, new Promise(function (r) { setTimeout(r, 8000); })]);
  location.replace(target.href);
})();
</script></body></html>`;

const HASHED_ASSET_PATH = /^\/(?:_astro|data|datapack\/files)\//;
// At most once every ten minutes per tab, so it can never become a loop.
const MISSING_SCRIPT = `var k = "psy-recovered-at", last = 0;
try { last = Number(sessionStorage.getItem(k)) || 0; } catch (e) {}
if (Date.now() - last < 600000) throw new Error("This script is no longer available");
sessionStorage.setItem(k, String(Date.now()));
location.replace("/cache/reset?to=" + encodeURIComponent(location.pathname + location.search + location.hash));
`;

function noStore(body, contentType) {
	return new Response(body, {
		headers: {
			"content-type": `${contentType}; charset=utf-8`,
			"cache-control": "no-store",
			"x-robots-tag": "noindex",
		},
	});
}

async function hashedAsset(request, env, pathname) {
	const response = await env.ASSETS.fetch(request);
	if (response.status !== 404) return response;
	// Only for a page running the script. A service worker storing files must
	// see the 404, or it would keep the recovery script under that name. The
	// browser says which it is, or src/sw.ts when it passes a page's request on.
	const runsIt = request.headers.get("sec-fetch-dest") === "script" || request.headers.has("x-psy-script");
	if (pathname.startsWith("/_astro/") && runsIt && pathname.endsWith(".js")) {
		return noStore(MISSING_SCRIPT, "text/javascript");
	}
	// public/_headers lets browsers keep everything under /_astro/ and /data/
	// for a year, this 404 included; the file may only be a few seconds away
	// in a deploy.
	return new Response(null, { status: 404, headers: { "cache-control": "no-store" } });
}

/**
 * A page, or the 404 page in the language of the address when there is none.
 * Only for someone opening an address: scripts, images and card requests keep
 * the plain 404.
 */
async function pageOrNotFound(request, env, assetRequest = request) {
	const response = await env.ASSETS.fetch(assetRequest);
	const opensPage = request.method === "GET" || request.method === "HEAD";
	if (response.status !== 404 || !opensPage || !request.headers.get("accept")?.includes("text/html")) return response;

	const url = new URL(request.url);
	const [first] = url.pathname.split("/").filter(Boolean);
	// Astro writes 404.html for English and <locale>/404/index.html for the others.
	const page = await env.ASSETS.fetch(new Request(new URL(LOCALES.has(first) ? `/${first}/404/` : "/404", url)));
	if (page.status !== 200) return response;
	return new Response(request.method === "HEAD" ? null : page.body, {
		status: 404,
		headers: {
			"content-type": "text/html; charset=utf-8",
			// The page may exist after the next deploy.
			"cache-control": "no-store",
			"x-robots-tag": "noindex",
		},
	});
}

export default {
	fetch(request, env) {
		const url = new URL(request.url);

		if (RESET_PATH.test(url.pathname)) return noStore(RESET_PAGE, "text/html");
		if (HASHED_ASSET_PATH.test(url.pathname)) return hashedAsset(request, env, url.pathname);
		if (/^\/about\/?$/.test(url.pathname)) {
			url.pathname = "/vision/";
			return redirectTo(url, 308);
		}
		if (/^\/(?:press|media)\/?$/.test(url.pathname)) {
			url.pathname = "/downloads/";
			return redirectTo(url, 308);
		}
		if (/^\/disclaimer\/?$/.test(url.pathname)) {
			url.pathname = "/legal/disclaimer/";
			return redirectTo(url, 308);
		}
		if (/^\/terms\/?$/.test(url.pathname)) {
			url.pathname = "/legal/terms/";
			return redirectTo(url, 308);
		}

		if (BURNING_MOUNTAIN_HOSTS.has(url.hostname)) {
			url.protocol = "https:";
			url.hostname = BURNING_MOUNTAIN_SHORT_HOST;
			const canonicalPath = canonicalBmPathname(url.pathname);
			if (
				request.url !== url.href ||
				url.pathname !== canonicalPath
			) {
				url.pathname = canonicalPath;
				return redirectTo(url);
			}

			return pageOrNotFound(
				request,
				env,
				withPath(request, burningMountainAssetPath(canonicalPath))
			);
		}

		const preview = instagramPreview(request, env);
		if (preview) return preview;

		const mainSiteBmIndex = mainSiteBurningMountainIndexPath(url.pathname);
		if (mainSiteBmIndex) {
			return env.ASSETS.fetch(withPath(request, mainSiteBmIndex));
		}

		const card = url.pathname.match(CARD_PATH);
		if (card) return cardOrUpdate(request, env, card[1] ?? "en");

		const nestedSubstance = nestedSubstanceAssetPath(url.pathname);
		if (nestedSubstance) {
			return pageOrNotFound(request, env, withPath(request, nestedSubstance));
		}

		return pageOrNotFound(request, env);
	},
};
