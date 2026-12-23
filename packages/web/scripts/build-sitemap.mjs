/**
 * Writes /sitemap.xml, an index of one sitemap per language, from the pages in
 * dist/. A page is listed when search engines may index it and its canonical
 * address is its own, with the translations its own `hreflang` links name, so
 * the sitemap can't disagree with the pages. Fails the build when they
 * disagree with each other:
 *
 * - an indexable page without a title, description, canonical or single <h1>;
 * - a canonical or hreflang address that isn't an indexable page;
 * - translations that don't link back to each other;
 * - two pages in one language with the same title or description.
 *
 * Usage: node scripts/build-sitemap.mjs [distDir]
 */
import fs from "node:fs";
import path from "node:path";

const ORIGIN = "https://psy.cards";
const dist = path.resolve(process.argv[2] ?? new URL("../dist", import.meta.url).pathname);
/** Card markup fetched by other pages; public/_headers keeps it out of search. */
const FRAGMENT = /^\/(?:[a-z]{2}\/)?card\//;

const decode = (text) =>
  text.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, dec, hex, name) =>
    name ? ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" })[name] ?? all : String.fromCodePoint(dec ? Number(dec) : parseInt(hex, 16))
  );
const escape = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

const errors = [];
const pages = new Map();
for (const entry of fs.readdirSync(dist, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile() || !entry.name.endsWith(".html")) continue;
  const file = path.join(entry.parentPath, entry.name);
  const pathname = `/${path.relative(dist, file).split(path.sep).join("/")}`.replace(/index\.html$/, "");
  if (FRAGMENT.test(pathname)) continue;
  const html = fs.readFileSync(file, "utf8");
  const head = html.slice(0, html.indexOf("</head>"));
  if (/<meta name="robots" content="[^"]*noindex/.test(head)) continue;

  const attribute = (pattern) => decode(head.match(pattern)?.[1] ?? "");
  const page = {
    url: ORIGIN + pathname,
    lang: html.match(/<html[^>]* lang="([^"]+)"/)?.[1] ?? "",
    title: attribute(/<title>([^<]*)<\/title>/),
    description: attribute(/<meta name="description" content="([^"]*)"/),
    canonical: attribute(/<link rel="canonical" href="([^"]*)"/),
    alternates: [...head.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)].map(([, hreflang, href]) => ({ hreflang, href })),
  };
  pages.set(page.url, page);
  for (const field of ["lang", "title", "description", "canonical"]) if (!page[field]) errors.push(`${pathname}: no ${field}`);
  const body = html.slice(head.length).replace(/<(script|style|template)\b[\s\S]*?<\/\1>/g, "");
  // The print gallery embeds whole printed pages, each with its own.
  const headings = body.match(/<h1\b/g)?.length ?? 0;
  if (headings === 0 || (headings > 1 && !pathname.includes("/print-cards/"))) errors.push(`${pathname}: ${headings} <h1> elements`);
}

const listed = [...pages.values()].filter((page) => page.canonical === page.url).sort((a, b) => (a.url < b.url ? -1 : 1));
for (const page of pages.values()) {
  const target = pages.get(page.canonical);
  if (page.canonical && target?.canonical !== page.canonical) errors.push(`${page.url}: canonical ${page.canonical} is not an indexable page`);
}
const seen = new Map();
for (const page of listed) {
  for (const { hreflang, href } of page.alternates) {
    const other = pages.get(href);
    if (!other) errors.push(`${page.url}: hreflang ${hreflang} leads to ${href}, which is not an indexable page`);
    else if (hreflang !== "x-default" && other.lang !== hreflang) errors.push(`${page.url}: ${href} is in ${other.lang}, not ${hreflang}`);
    else if (!other.alternates.some((back) => back.href === page.url)) errors.push(`${href} doesn't link back to its translation ${page.url}`);
  }
  for (const field of ["title", "description"]) {
    const key = `${page.lang} ${field} ${page[field]}`;
    if (seen.has(key)) errors.push(`${page.url}: same ${field} as ${seen.get(key)}`);
    seen.set(key, page.url);
  }
}

if (errors.length) {
  console.error(`build-sitemap: ${errors.length} problem(s)`);
  for (const error of errors.slice(0, 40)) console.error(`  - ${error}`);
  if (errors.length > 40) console.error(`  … and ${errors.length - 40} more`);
  process.exit(1);
}

const languages = [...new Set(listed.map((page) => page.lang))].sort();
for (const lang of languages) {
  const urls = listed
    .filter((page) => page.lang === lang)
    .map(({ url, alternates }) =>
      [
        "  <url>",
        `    <loc>${escape(url)}</loc>`,
        ...alternates.map(({ hreflang, href }) => `    <xhtml:link rel="alternate" hreflang="${hreflang}" href="${escape(href)}"/>`),
        "  </url>",
      ].join("\n")
    );
  fs.writeFileSync(
    path.join(dist, `sitemap-${lang}.xml`),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join("\n")}\n</urlset>\n`
  );
}
fs.writeFileSync(
  path.join(dist, "sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${languages.map((lang) => `  <sitemap><loc>${ORIGIN}/sitemap-${lang}.xml</loc></sitemap>`).join("\n")}\n</sitemapindex>\n`
);
console.log(`build-sitemap: ${listed.length} pages in ${languages.length} languages, ${pages.size - listed.length} duplicates left out`);
