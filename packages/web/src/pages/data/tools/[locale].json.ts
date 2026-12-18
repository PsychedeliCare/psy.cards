import type { APIRoute } from "astro";
import { isLocale, locales } from "../../../i18n/locales";
import { getToolsData } from "../../../data/tools-data";

export const prerender = true;

export function getStaticPaths() {
  return locales.map((locale) => ({ params: { locale } }));
}

/** Per-substance timing, dose levels and spacing for the tools (data/tools-data.ts). */
export const GET: APIRoute = ({ params }) => {
  const locale = params.locale;
  if (!locale || !isLocale(locale)) {
    return new Response("Not found", { status: 404 });
  }
  return new Response(JSON.stringify(getToolsData(locale)), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "public, max-age=3600",
    },
  });
};
