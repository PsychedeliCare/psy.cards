import type { APIRoute } from "astro";
import { getPublishedNativeDataPack } from "../../data/native-datapack";

export const prerender = true;

export const GET: APIRoute = () => {
  const { manifestJson } = getPublishedNativeDataPack();
  return new Response(manifestJson, {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "public, max-age=300, must-revalidate",
    },
  });
};
