import type { APIRoute } from "astro";
import { isLocale, locales, type Locale } from "../../../i18n/locales";
import { getSubjectiveEffectsCatalog } from "../../../data/subjective-effects";

export const prerender = true;

export function getStaticPaths() {
  return locales.map((locale) => ({ params: { locale } }));
}

export const GET: APIRoute = ({ params }) => {
  const locale = params.locale;
  if (!locale || !isLocale(locale)) {
    return new Response("Not found", { status: 404 });
  }
  const catalog = getSubjectiveEffectsCatalog(locale as Locale);
  return new Response(JSON.stringify(catalog), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "public, max-age=3600",
    },
  });
};
