# AGENTS.md

This file provides guidance to Codex (Codex.ai/code) when working with code in this repository.

## Project Overview

psy.cards is a multilingual harm reduction card project that turns verified substance knowledge bases into compact, readable guidance across print, web, and native apps. Content is authored as JSON overlays on TripSit datasets and published as a static site plus iOS/iPadOS and Android apps.

## Monorepo layout

```
packages/web/      Astro 7 static site (Cloudflare Pages + Worker)
packages/ios/      Native SwiftUI iOS/iPadOS 26 app
packages/android/  Native Jetpack Compose Android app
packages/shared/   Shared JSON datasets (data/, i18n/) + datapack generator
packages/social/   Instagram carousel videos from the guides (own lockfile, not in the workspace)
drugs/             TripSit/drugs git submodule
combogen/          TripSit/combogen git submodule
```

## Tech Stack

- **Web**: Astro 7, Tailwind CSS v4 (Vite plugin), Cloudflare Pages Worker
- **iOS**: SwiftUI, iOS/iPadOS 26, Liquid Glass
- **Android**: Jetpack Compose, Material 3, Navigation 3 (minSdk 26, compileSdk 36)
- **Package manager**: pnpm (required)
- **Node**: >= 22.12.0

## Commands

| Command | Purpose |
|---|---|
| `pnpm dev` | Start web local dev server |
| `pnpm build` | Production web build |
| `pnpm preview` | Preview production web build locally |
| `pnpm datapack` | Regenerate the native apps' data pack (iOS + Android) from shared JSON |
| `pnpm android:build` | Build the Android debug APK |
| `pnpm android:test` | Run the Android unit tests |
| `pnpm generate-types` | Generate Cloudflare worker types via wrangler |

## Dev servers — do not start new ones

**NEVER start a new `pnpm dev` / Astro / Vite server without asking for explicit user permission and receiving approval first.** Implementation requests, browser testing, and an unused port are not permission to start a server. Multiple concurrent servers (especially on ports 4321–4323) break Astro/Vite caching and can serve stale builds.

Before using a local URL:

1. Check whether a server is already listening (typically `4321`, then `4322` / `4323` if Astro auto-incremented).
2. Verify the listening process's working directory belongs to this repository before reusing its URL. A familiar port may belong to another project.
3. Reuse an existing server for this repository. If none exists, ask for explicit permission to start one and wait for approval; do not start one just to complete a preview or test.
4. Do not kill or restart an existing healthy server just to “use a preferred port.”

## Architecture

- `packages/web/src/pages/` — Astro page routes (file-based routing)
- `packages/web/src/styles/global.css` — Tailwind v4 entry point
- `packages/web/public/assets/` — Static assets
- `packages/web/astro.config.mjs` — Astro config (static output + PWA)
- `packages/shared/data/` — substances SMILES + extended combos
- `packages/shared/data/legality/<CC>.json` + `organisations.json` — per-country legal status, emergency numbers and harm reduction services for the card backs (web: `/data/local/<cc>.json` via `data/local-info.ts`; apps: `DataPack/local.json`)
- `packages/shared/i18n/` — UI strings + content overlays (en/fr/de/it)
- Output mode is **static** (not SSR); Cloudflare Worker remaps event domains and serves `/cache/reset` and the recovery for outdated pages
- `packages/web/src/instagram-preview.js` + `pages/preview/instagram/` — unlisted Instagram-style
  look at the carousels; videos come from the private R2 bucket `psy-cards-social`, never from git
- `packages/web/src/sw.ts` — service worker: network first when online, installs without downloading anything. Keep both properties; see "Deploys and offline copies" in README.md

## Native apps

- Both apps render the web's two-sided cards from the data pack written by
  `packages/shared/scripts/build-datapack.mjs`, which reuses the web's
  `lib/dose-chart.ts` and mirrors `data/harm-reduction.ts` (`getCardData`).
  When the web card data or its i18n keys change, update the generator and
  run `pnpm datapack`.
- UI strings use named `{placeholders}` on every platform.

## Notes

- Vite 7 is used via an override in `packages/web/package.json`
- TypeScript is configured in strict mode (`astro/tsconfigs/strict`)
- Matrix covers 25 curated substances from `combogen/config.json`
