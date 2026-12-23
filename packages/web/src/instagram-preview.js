/**
 * Server side of /preview/instagram, the look at our carousels before they
 * are posted (src/pages/preview/instagram). The videos come from the private
 * R2 bucket that packages/social uploads to; nobody else can read it.
 */
const BASE = "/preview/instagram";
const MEDIA = `${BASE}/media/`;
/** The feed, a profile, or a post, which its profile's page opens. */
const PAGE = /^(?:\/((?:en|fr|de|it|es|pt|pl|ga)\.psy\.cards)(?:\/p\/[a-z0-9-]+)?)?\/?$/i;

/** The answer to a request under /preview/instagram, or null for any other. */
export function instagramPreview(request, env) {
	const url = new URL(request.url);
	if (url.pathname !== BASE && !url.pathname.startsWith(`${BASE}/`)) return null;
	if (url.pathname === `${BASE}/posts.json`) return posts(env);
	if (url.pathname.startsWith(MEDIA)) return media(request, env, url);

	const page = url.pathname.slice(BASE.length).match(PAGE);
	if (!page) return null;
	url.pathname = page[1] ? `${BASE}/${page[1].toLowerCase()}/` : `${BASE}/`;
	return env.ASSETS.fetch(new Request(url, request));
}

/** Every carousel is a folder <guide>/<language>/ with a post.json. */
async function posts(env) {
	const found = [];
	let cursor;
	do {
		const page = await env.CAROUSELS.list({ cursor });
		found.push(...page.objects.filter(({ key }) => key.endsWith("/post.json")));
		cursor = page.truncated ? page.cursor : undefined;
	} while (cursor);
	const all = await Promise.all(found.map(async ({ key }) => (await env.CAROUSELS.get(key))?.json()));
	return Response.json(all.filter(Boolean).sort((a, b) => b.postedAt.localeCompare(a.postedAt)), {
		headers: { "cache-control": "no-cache", "x-robots-tag": "noindex, nofollow" },
	});
}

async function media(request, env, url) {
	const key = url.pathname.slice(MEDIA.length);
	const headers = new Headers({ "accept-ranges": "bytes", "x-robots-tag": "noindex, nofollow", "x-content-type-options": "nosniff" });
	if (request.method !== "GET" && request.method !== "HEAD") return new Response(null, { status: 405, headers: { allow: "GET, HEAD" } });
	if (!/\.(?:mp4|jpg)$/.test(key)) return new Response("Not found", { status: 404, headers });

	// Safari only plays videos that arrive in ranges.
	const ranged = request.headers.has("range");
	let object;
	try {
		object = await env.CAROUSELS.get(key, { range: request.headers, onlyIf: request.headers });
	} catch (error) {
		if (ranged) return new Response(null, { status: 416, headers });
		throw error;
	}
	if (!object) return new Response("Not found", { status: 404, headers });
	object.writeHttpMetadata(headers);
	headers.set("etag", object.httpEtag);
	// The address carries a hash of the file, so a new upload gets a new address.
	headers.set("cache-control", url.searchParams.has("v") ? "public, max-age=31536000, immutable" : "no-cache");
	if (!("body" in object)) return new Response(null, { status: 304, headers });

	const part = ranged ? object.range : undefined;
	const offset = part?.offset ?? 0;
	const length = part?.length ?? object.size - offset;
	headers.set("content-length", String(length));
	if (part) headers.set("content-range", `bytes ${offset}-${offset + length - 1}/${object.size}`);
	return new Response(request.method === "HEAD" ? null : object.body, { status: part ? 206 : 200, headers });
}
