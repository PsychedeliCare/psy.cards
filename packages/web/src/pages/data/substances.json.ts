import type { APIRoute } from "astro";
import { getAllSubstanceStructures } from "../../data/substances";

export const prerender = true;

export const GET: APIRoute = () => {
  return new Response(JSON.stringify(getAllSubstanceStructures()), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "public, max-age=31536000, immutable",
    },
  });
};
