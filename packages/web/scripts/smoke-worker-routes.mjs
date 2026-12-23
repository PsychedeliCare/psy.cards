import worker from "../src/worker.js";

const checks = [
	{
		url: "http://bm.psy.cards/",
		status: 308,
		location: "https://bm.psy.cards/",
	},
	{
		url: "https://bm.psy.cards/",
		status: 200,
		assetPath: "/burning-mountain/",
	},
	{
		url: "https://bm.psy.cards/fr/",
		status: 200,
		assetPath: "/fr/burning-mountain/",
	},
	{
		url: "https://bm.psy.cards/fr/lsd",
		status: 200,
		assetPath: "/fr/burning-mountain/",
	},
	{
		url: "https://bm.psy.cards/ketamine",
		status: 200,
		assetPath: "/burning-mountain/",
	},
	{
		url: "https://bm.psy.cards/fr/card/lsd",
		status: 200,
		assetPath: "/fr/card/lsd/",
	},
	{
		url: "https://bm.psy.cards/card/lsd",
		status: 200,
		assetPath: "/card/lsd/",
	},
	{
		url: "https://bm.psy.cards/data/en/combos.abc12345.json",
		status: 200,
		assetPath: "/data/en/combos.abc12345.json",
	},
	{
		url: "https://psy.cards/data/en/gone.abc12345.json",
		status: 404,
		cacheControl: "no-store",
	},
	{
		url: "https://bm.psy.cards/assets/burningmountain-logo.png",
		status: 200,
		assetPath: "/assets/burningmountain-logo.png",
	},
	{
		url: "https://bm.psy.cards/sw.js",
		status: 200,
		assetPath: "/sw.js",
	},
	{
		url: "https://bm.psy.cards/manifest.webmanifest",
		status: 200,
		assetPath: "/manifest.webmanifest",
	},
	{
		url: "https://bm.psy.cards/workbox-2fbc6a65.js",
		status: 200,
		assetPath: "/workbox-2fbc6a65.js",
	},
	{
		url: "https://bm.psy.cards/appicon.png",
		status: 200,
		assetPath: "/appicon.png",
	},
	{
		url: "https://bm.psy.cards/fontshare/css/satoshi.css",
		status: 200,
		assetPath: "/fontshare/css/satoshi.css",
	},
	{
		url: "https://bm.psy.cards/fr/burning-mountain/lsd?x=1",
		status: 308,
		location: "https://bm.psy.cards/fr/lsd?x=1",
	},
	{
		url: "https://burning-mountain.psy.cards/fr/burning-mountain/",
		status: 308,
		location: "https://bm.psy.cards/fr/",
	},
	{
		url: "https://psy.cards/burning-mountain/",
		status: 200,
		assetPath: "/burning-mountain/",
	},
	{
		url: "https://psy.cards/burning-mountain/ketamine/",
		status: 200,
		assetPath: "/burning-mountain/",
	},
	{
		url: "https://psy.cards/",
		status: 200,
		assetPath: "/",
	},
	{
		url: "https://www.psy.cards/index.html",
		status: 200,
		assetPath: "/index.html",
	},
	{
		url: "https://psy.cards/wheel",
		status: 200,
		assetPath: "/wheel",
	},
	{
		url: "https://psy.cards/card/lsd/",
		status: 200,
		assetPath: "/card/lsd/",
	},
	// Tools are the same pages on every host, never a substance or its detail.
	{
		url: "https://psy.cards/tools/sos",
		status: 200,
		assetPath: "/tools/sos",
	},
	{
		url: "https://psy.cards/fr/tools/logbook/",
		status: 200,
		assetPath: "/fr/tools/logbook/",
	},
	{
		// The event host writes paths without a trailing slash and asks the
		// asset server for the directory form.
		url: "https://bm.psy.cards/tools",
		status: 200,
		assetPath: "/tools/",
	},
	{
		url: "https://bm.psy.cards/fr/tools/sos",
		status: 200,
		assetPath: "/fr/tools/sos/",
	},
	{
		url: "https://bm.psy.cards/version.json",
		status: 200,
		assetPath: "/version.json",
	},
	// The way out for clients stuck on an old version, on every host.
	{
		url: "https://psy.cards/cache/reset?to=/mdma",
		status: 200,
		bodyIncludes: ["unregister()", "caches.delete"],
	},
	{
		url: "https://bm.psy.cards/cache/reset",
		status: 200,
		bodyIncludes: ["unregister()", "caches.delete"],
	},
	{
		url: "https://psy.cards/cache/",
		status: 200,
		assetPath: "/cache/",
	},
	// A script from an earlier build: recovery for a page that runs it, a 404
	// for anything that would store it.
	{
		url: "https://psy.cards/_astro/gone.abc123.js",
		headers: { "Sec-Fetch-Dest": "script" },
		status: 200,
		bodyIncludes: ["/cache/reset?to="],
	},
	{
		url: "https://psy.cards/_astro/gone.abc123.js",
		headers: { "Sec-Fetch-Dest": "empty", "X-Psy-Script": "1" },
		status: 200,
		bodyIncludes: ["/cache/reset?to="],
	},
	{
		url: "https://psy.cards/_astro/gone.abc123.js",
		headers: { "Sec-Fetch-Dest": "empty" },
		status: 404,
		cacheControl: "no-store",
	},
	{
		url: "https://psy.cards/_astro/current.abc123.js",
		headers: { "Sec-Fetch-Dest": "script" },
		status: 200,
		assetPath: "/_astro/current.abc123.js",
	},
	// A card that doesn't exist. Current pages mark their requests and get the
	// 404; old service workers' combos page doesn't, and gets the "updating"
	// card instead of a 404 it would loop on.
	{
		url: "https://psy.cards/card/about/",
		headers: { "X-Psy-Card": "1" },
		status: 404,
	},
	{
		url: "https://psy.cards/card/about/",
		status: 200,
		bodyIncludes: ["data-card-fragment", "PSY.CARDS is updating", "psy:version", 'href="/cache/"'],
	},
	{
		url: "https://psy.cards/fr/card/about/",
		status: 200,
		bodyIncludes: ["data-card-fragment", "PSY.CARDS se met à jour"],
	},
	// Nested client-routed card URLs serve the top-level substance HTML for SSR & OG.
	{
		url: "https://psy.cards/lsd/effects",
		status: 200,
		assetPath: "/lsd/",
	},
	{
		url: "https://psy.cards/lsd/timeline",
		status: 200,
		assetPath: "/lsd/",
	},
	{
		url: "https://psy.cards/lsd/effects/acuity-enhancement",
		status: 200,
		assetPath: "/lsd/",
	},
	{
		url: "https://psy.cards/fr/lsd/effects/acuity-enhancement",
		status: 200,
		assetPath: "/fr/lsd/",
	},
	{
		url: "https://psy.cards/de/mdma/ld50",
		status: 200,
		assetPath: "/de/mdma/",
	},
	{
		url: "https://psy.cards/it/ghb-gbl/body",
		status: 200,
		assetPath: "/it/ghb-gbl/",
	},
	{
		url: "https://bm.psy.cards/lsd/effects/acuity-enhancement",
		status: 200,
		assetPath: "/burning-mountain/",
	},
	{
		url: "https://bm.psy.cards/fr/lsd/effects/acuity-enhancement",
		status: 200,
		assetPath: "/fr/burning-mountain/",
	},
	{
		url: "https://psy.cards/about",
		status: 308,
		location: "https://psy.cards/vision/",
	},
	{
		url: "https://psy.cards/vision/",
		status: 200,
		assetPath: "/vision/",
	},
	{
		url: "https://psy.cards/compare/",
		status: 200,
		assetPath: "/compare/",
	},
	{
		url: "https://psy.cards/extras/",
		status: 200,
		assetPath: "/extras/",
	},
	{
		url: "https://psy.cards/substances/",
		status: 200,
		assetPath: "/substances/",
	},
	{
		url: "https://psy.cards/fr/extras/",
		status: 200,
		assetPath: "/fr/extras/",
	},
	{
		url: "https://psy.cards/questionnaires/meq-30",
		status: 200,
		assetPath: "/questionnaires/meq-30",
	},
	{
		url: "https://psy.cards/fr/questionnaires/spsi/",
		status: 200,
		assetPath: "/fr/questionnaires/spsi/",
	},
	{
		url: "https://bm.psy.cards/questionnaires/meq-30",
		status: 200,
		assetPath: "/questionnaires/meq-30/",
	},
	{
		url: "https://psy.cards/fr/substances/",
		status: 200,
		assetPath: "/fr/substances/",
	},
	{
		url: "https://psy.cards/guides/chemsex",
		status: 200,
		assetPath: "/guides/chemsex",
	},
	{
		url: "https://psy.cards/lsd/unknown-section",
		status: 200,
		assetPath: "/lsd/unknown-section",
	},
	// Unknown addresses get the 404 page in their language, with a 404 status;
	// anything but a visitor opening a page gets the plain 404.
	{ url: "https://psy.cards/missing", headers: { accept: "text/html" }, status: 404, cacheControl: "no-store", bodyIncludes: ["asset:/404"] },
	{ url: "https://psy.cards/fr/missing", headers: { accept: "text/html" }, status: 404, cacheControl: "no-store", bodyIncludes: ["asset:/fr/404/"] },
	{ url: "https://psy.cards/missing/effects", headers: { accept: "text/html" }, status: 404, bodyIncludes: ["asset:/404"] },
	{ url: "https://bm.psy.cards/de/missing/page", headers: { accept: "text/html" }, status: 404, bodyIncludes: ["asset:/de/404/"] },
	{ url: "https://psy.cards/missing.png", headers: { accept: "image/avif,image/webp,*/*" }, status: 404, bodyIncludes: ["not found"] },
	{ url: "https://psy.cards/lsd/prepare", status: 200, assetPath: "/lsd/" },
	{ url: "https://bm.psy.cards/sitemap-fr.xml", status: 200, assetPath: "/sitemap-fr.xml" },
	// The Instagram preview: posts open on their profile's page, videos come
	// from the bucket in the ranges Safari asks for.
	{ url: "https://psy.cards/preview/instagram", status: 200, assetPath: "/preview/instagram/" },
	{ url: "https://psy.cards/preview/instagram/de.psy.cards", status: 200, assetPath: "/preview/instagram/de.psy.cards/" },
	{ url: "https://psy.cards/preview/instagram/fr.psy.cards/p/chemsex?slide=3", status: 200, assetPath: "/preview/instagram/fr.psy.cards/" },
	{ url: "https://psy.cards/preview/instagram/es.psy.cards", status: 200, assetPath: "/preview/instagram/es.psy.cards/" },
	{ url: "https://psy.cards/preview/instagram/nl.psy.cards", status: 200, assetPath: "/preview/instagram/nl.psy.cards" },
	{ url: "https://psy.cards/preview/instagram/posts.json", status: 200, cacheControl: "no-cache", bodyIncludes: ['"guide":"chemsex"'] },
	{ url: "https://psy.cards/preview/instagram/media/chemsex/de/01.mp4?v=1", status: 200, cacheControl: "public, max-age=31536000, immutable", bodyIncludes: ["0123456789"] },
	{ url: "https://psy.cards/preview/instagram/media/chemsex/de/01.mp4?v=1", headers: { range: "bytes=2-5" }, status: 206, bodyIncludes: ["2345"] },
	{ url: "https://psy.cards/preview/instagram/media/chemsex/de/02.mp4", status: 404 },
	{ url: "https://psy.cards/preview/instagram/media/chemsex/de/post.json", status: 404 },
	// Native OTA DataPack endpoints, Privacy Policy, and internal Store Publication Studio.
	{ url: "https://psy.cards/datapack/manifest.json", status: 200, assetPath: "/datapack/manifest.json" },
	{ url: "https://psy.cards/datapack/files/local.abc12345.json", status: 200, assetPath: "/datapack/files/local.abc12345.json" },
	{ url: "https://psy.cards/datapack/files/gone.abc12345.json", status: 404, cacheControl: "no-store" },
	{ url: "https://psy.cards/privacy/", status: 200, assetPath: "/privacy/" },
	{ url: "https://psy.cards/admin/publish/", status: 200, assetPath: "/admin/publish/" },
	// Brand kit & logo downloads page, plus /press and /media redirects.
	{ url: "https://psy.cards/press", status: 308, location: "https://psy.cards/downloads/" },
	{ url: "https://psy.cards/press/", status: 308, location: "https://psy.cards/downloads/" },
	{ url: "https://psy.cards/media", status: 308, location: "https://psy.cards/downloads/" },
	{ url: "https://psy.cards/media/", status: 308, location: "https://psy.cards/downloads/" },
	{ url: "https://psy.cards/press?utm=ig", status: 308, location: "https://psy.cards/downloads/?utm=ig" },
	{ url: "https://psy.cards/downloads/", status: 200, assetPath: "/downloads/" },
	// Legal hub, subpages, and convenience redirects.
	{ url: "https://psy.cards/legal/", status: 200, assetPath: "/legal/" },
	{ url: "https://psy.cards/legal/disclaimer/", status: 200, assetPath: "/legal/disclaimer/" },
	{ url: "https://psy.cards/legal/privacy/", status: 200, assetPath: "/legal/privacy/" },
	{ url: "https://psy.cards/legal/terms/", status: 200, assetPath: "/legal/terms/" },
	{ url: "https://psy.cards/legal/meta/", status: 200, assetPath: "/legal/meta/" },
	{ url: "https://psy.cards/disclaimer", status: 308, location: "https://psy.cards/legal/disclaimer/" },
	{ url: "https://psy.cards/terms", status: 308, location: "https://psy.cards/legal/terms/" },
];

const bucket = new Map([
	["chemsex/de/post.json", JSON.stringify({ guide: "chemsex", lang: "de", postedAt: "2026-12-17T12:00:00Z", slides: [] })],
	["chemsex/de/01.mp4", "0123456789"],
]);
const CAROUSELS = {
	async list() {
		return { objects: [...bucket.keys()].map((key) => ({ key })), truncated: false };
	},
	async get(key, { range } = {}) {
		const text = bucket.get(key);
		if (!text) return null;
		const [, from, to] = range?.get("range")?.match(/(\d+)-(\d+)/) ?? [];
		const offset = Number(from ?? 0);
		const length = from ? to - from + 1 : text.length;
		return {
			size: text.length, range: { offset, length }, httpEtag: '"1"',
			body: text.slice(offset, offset + length), json: () => JSON.parse(text), writeHttpMetadata() {},
		};
	},
};

const assetPaths = [];
const env = {
	CAROUSELS,
	ASSETS: {
		fetch(request) {
			const url = new URL(request.url);
			assetPaths.push(url.pathname);
			if (url.pathname.includes("/card/about") || url.pathname.includes("/gone.") || url.pathname.includes("/missing")) return new Response("not found", { status: 404, headers: { "cache-control": "public, max-age=31536000, immutable" } });
			return new Response(`asset:${url.pathname}`);
		},
	},
};

for (const check of checks) {
	const response = await worker.fetch(new Request(check.url, { headers: check.headers }), env);
	if (response.status !== check.status) {
		throw new Error(`${check.url}: expected ${check.status}, got ${response.status}`);
	}

	const cacheControl = response.headers.get("cache-control");
	if (check.cacheControl && cacheControl !== check.cacheControl) {
		throw new Error(`${check.url}: expected cache-control ${check.cacheControl}, got ${cacheControl}`);
	}

	const location = response.headers.get("location");
	if (check.location && location !== check.location) {
		throw new Error(`${check.url}: expected location ${check.location}, got ${location}`);
	}

	if (check.bodyIncludes) {
		const body = await response.text();
		for (const text of check.bodyIncludes) {
			if (!body.includes(text)) throw new Error(`${check.url}: expected the body to include ${text}`);
		}
	}

	if (check.assetPath) {
		const body = await response.text();
		if (body !== `asset:${check.assetPath}`) {
			throw new Error(`${check.url}: expected asset ${check.assetPath}, got ${body}`);
		}
	}
}

console.log(`worker route smoke passed (${assetPaths.join(", ")})`);
