import type { APIRoute } from "astro";
import { listLocalPackEntries } from "../../../data/packs";

export const prerender = true;

export function getStaticPaths() {
  return listLocalPackEntries().map(({ file, json }) => ({
    params: { file },
    props: { json },
  }));
}

export const GET: APIRoute = ({ props }) => {
  return new Response((props as { json: string }).json, {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "public, max-age=31536000, immutable",
    },
  });
};
