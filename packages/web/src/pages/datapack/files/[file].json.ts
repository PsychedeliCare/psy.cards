import type { APIRoute } from "astro";
import { getPublishedNativeDataPack } from "../../../data/native-datapack";

export const prerender = true;

export function getStaticPaths() {
  const { entries } = getPublishedNativeDataPack();
  return entries.map((entry) => ({
    params: { file: entry.routeParam },
    props: { rawJson: entry.rawJson },
  }));
}

export const GET: APIRoute = ({ props }) => {
  return new Response((props as { rawJson: string }).rawJson, {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "public, max-age=31536000, immutable",
    },
  });
};
