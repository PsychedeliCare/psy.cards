// @ts-check
import { defineConfig } from 'astro/config';

import mdx from '@astrojs/mdx';
import icon from '@twodft/astro-icon';
import AstroPWA from '@vite-pwa/astro';

import tailwindcss from '@tailwindcss/vite';
import { parseCardRoute } from './src/lib/card-routes.ts';
import {
  PWA_BACKGROUND_COLOR,
  PWA_GLOB_IGNORES,
  PWA_GLOB_PATTERNS,
  PWA_MAX_CACHE_BYTES,
  PWA_START_URL,
  PWA_THEME_COLOR,
  canonicalPageEntries,
} from './src/pwa-config.ts';

// https://astro.build/config
export default defineConfig({
  site: "https://psy.cards",
  output: "static",
  integrations: [
    mdx(),
    icon(),
    AstroPWA({
      // Our own worker (src/sw.ts), registered by src/scripts/pwa.ts. The
      // plugin bundles it and lists the files of the build.
      strategies: "injectManifest",
      srcDir: "src",
      filename: "sw.ts",
      injectRegister: false,
      minify: false,
      includeAssets: ["favicon.png", "appicon.png", "logo.svg", "logo-animated.svg"],
      manifest: {
        name: "psy.cards",
        short_name: "psy.cards",
        description:
          "A quick harm-reduction guide to common drug combinations, based on TripSit information.",
        theme_color: PWA_THEME_COLOR,
        background_color: PWA_BACKGROUND_COLOR,
        display: "standalone",
        scope: "/",
        start_url: PWA_START_URL,
        icons: [
          {
            src: "/appicon.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "/appicon.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
        lang: "en",
        categories: ["health", "medical", "education"],
      },
      injectManifest: {
        globPatterns: PWA_GLOB_PATTERNS,
        globIgnores: PWA_GLOB_IGNORES,
        maximumFileSizeToCacheInBytes: PWA_MAX_CACHE_BYTES,
        manifestTransforms: [canonicalPageEntries],
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
  i18n: {
    defaultLocale: "en",
    locales: ["en", "fr", "de", "it", "es", "pt", "pl", "ga"],
    routing: {
      prefixDefaultLocale: false,
    },
  },

  vite: {
    plugins: [
      tailwindcss(),
      {
        name: "psy-nested-card-routes",
        configureServer(server) {
          server.middlewares.use((req, _res, next) => {
            if (!req.url || (req.method && req.method !== "GET" && req.method !== "HEAD")) {
              next();
              return;
            }
            const [pathname, search = ""] = req.url.split("?");
            if (/^\/(?:press|media)\/?$/.test(pathname ?? "")) {
              _res.writeHead(308, { Location: `/downloads/${search ? `?${search}` : ""}` });
              _res.end();
              return;
            }
            if (/^\/disclaimer\/?$/.test(pathname ?? "")) {
              _res.writeHead(308, { Location: `/legal/disclaimer/${search ? `?${search}` : ""}` });
              _res.end();
              return;
            }
            if (/^\/terms\/?$/.test(pathname ?? "")) {
              _res.writeHead(308, { Location: `/legal/terms/${search ? `?${search}` : ""}` });
              _res.end();
              return;
            }
            const parsed = parseCardRoute(pathname ?? "");
            if (parsed?.detailSlug) {
              req.url = `${parsed.substancePath}/${search ? `?${search}` : ""}`;
            }
            next();
          });
        },
      },
    ],
  },
});
