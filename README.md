# psy.cards

![psy.cards prototype](./packages/web/public/assets/opengraph.jpg)

`psy.cards` is a multilingual harm reduction card project that turns verified knowledge bases into compact, readable guidance across print, web, iOS, and social media formats.

## Monorepo

| Package | Role |
| :-- | :-- |
| `packages/web` | Astro static site + Cloudflare Worker |
| `packages/ios` | Native SwiftUI iOS/iPadOS app |
| `packages/android` | Native Jetpack Compose Android app |
| `packages/shared` | Shared JSON datasets (`data/`, `i18n/`) + datapack generator |
| `packages/social` | Instagram carousel videos made from the guides ([README](packages/social/README.md)) |
| `drugs/` | TripSit git submodule (shared by web + apps) |
| `combogen/` | Our copy of TripSit's chart configuration; the original repository is gone | 

The goal is to make high-quality substance information easier to access, easier to translate, and easier to distribute responsibly across Europe.

## Constraints and Scope

The project is designed around strong space constraints: each format must surface the most important information clearly, whether it appears on a printed card, in a carousel post, or behind a QR code on the web. Alongside substance-specific cards, the system will also support shared harm reduction content such as preparation, set and setting, integration prompts, common effects, and local support resources.

## Channels

| Channel | Description |
| :-- | :-- |
| **Print (Standard)** | Affordable large-run card sets for festivals, outreach teams, and partner organisations. |
| **Print (Premium)** | Higher-quality boxed editions for supporters, gifting, and crowdfunding rewards. |
| **Instagram** | Localised carousel-friendly versions for `@psychedelicards` and language-specific accounts. |
| **Web** | Mobile-friendly reference pages linked from QR codes and backed by transparent sources. |
| **iOS & Android** | Native apps with the same two-sided cards, offline, personalised to the reader's body. |
| **AI / Chatbot** | A later safety-focused conversational layer for questions such as dosage, interactions, and risk reduction. |

## Roadmap

| Milestone | Description |
| :-- | :-- |
| **Q2 2026** | Define the core data model, card template, and multilingual publishing workflow. |
| **Q3 2026** | Launch the first web companion and first standard printed card sets. |
| **Q4 2026** | Expand language coverage and prepare premium print editions, packaging, and art direction. |
| **End of 2026** | Deliver a stable print-first system with QR-linked web support. |
| **Early 2027** | Prototype and launch an initial source-grounded AI/chatbot for tightly scoped harm reduction Q&A. |

## Data Sources

Some of the core data used by `psy.cards` comes from TripSit: the `TripSit/drugs` Git submodule, and a copy of the chart configuration from `TripSit/combogen`, which is no longer on GitHub. They contain valuable harm reduction knowledge that this project builds on in order to make the information easier to publish, translate, and distribute in compact card-based formats.

The aim is not only to reuse these amazing data sources from the `TripSit` project, but also to contribute improvements back upstream whenever possible so the broader harm reduction community can benefit from better data, clearer structures, and shared maintenance.

## Deploys and offline copies

The website works offline through a service worker (`packages/web/src/sw.ts`). Online, pages, cards and data always come from the network, so a deploy is visible on the next page load; tabs left open reload when they are returned to. The offline copy is only used when the network fails or takes more than three seconds.

If a visitor still sees an old version:

| Situation | Action |
| :-- | :-- |
| One person | Send them `https://psy.cards/cache/reset`. It removes the service worker and caches, keeps their settings and opens the site (`?to=/mdma` opens a specific page). |
| Everyone | Increase `OFFLINE_EPOCH` in `sw.ts` and deploy. On its next visit every browser reloads its open tabs and replaces its offline copy. |

Neither action touches the logbook of the Tools section (IndexedDB `psy-cards-private`): it is the visitor's own data, and only "Delete my logbook" on `/cache` or the logbook's own delete button removes it.

A redirect on Cloudflare can't do this: a service worker answers for the page before the request leaves the device. `/sw.js` is the one file browsers always ask the server for.

## Search engines and unknown addresses

`Layout.astro` writes each page's canonical address, translations (`hreflang`), sharing tags and structured data (`packages/web/src/lib/seo.ts`); titles and descriptions are in `packages/shared/i18n/web/`. Pages say about themselves:

| Prop | Use |
| :-- | :-- |
| `noindex` | Internal pages |
| `canonicalPath` | A page that repeats another one, such as `/privacy` for `/legal/privacy` |
| `showLanguageSwitcher={false}` | English-only pages, which get no `hreflang` |
| `heading` | The `<h1>`, when the design shows none |

`scripts/build-sitemap.mjs` then derives `/sitemap.xml` and one sitemap per language from the built pages, and fails the build on missing or repeated titles and descriptions, or on addresses that don't exist.

The worker answers unknown addresses with a 404 page in the language of the address. It suggests up to three pages (`src/lib/suggest-routes.ts`, tested by `pnpm --filter @psy.cards/web test:not-found`) from the list in `src/data/destinations.ts`: add new public pages there. It never redirects, because names a letter apart can be very different substances.

## Local Development

All commands run from the project root:

| Command | Action |
| :-- | :-- |
| `pnpm install` | Install dependencies |
| `pnpm dev` | Start the local dev server |
| `pnpm build` | Build the production site |
| `pnpm sources:refresh` | Refresh source metadata from pinned local inputs and Git history (no network) |
| `pnpm sources:check` | Verify source revisions, file hashes and registry freshness |
| `pnpm sources:test` | Test provenance generation and failure cases |
| `pnpm test:cards` | Test card layout, dose parsing, personal-dose maths and harm reduction content completeness |
| `pnpm preview` | Preview the production build locally |
| `pnpm preview:cloudflare` | Preview the built `dist` directory with the Cloudflare Worker and assets binding |
| `pnpm smoke:worker-routes` | Check custom-domain Worker routing without starting a server |
| `pnpm datapack` | Regenerate the native apps' data pack (iOS + Android) from shared JSON |
| `pnpm android:build` | Build the Android debug APK |
| `pnpm android:test` | Run the Android unit tests |

To debug Cloudflare behavior locally, run `pnpm build` and then `pnpm preview:cloudflare`.
For fast custom-domain routing checks, run `pnpm smoke:worker-routes`.

The English `/sources` page describes the data actually consumed, its revisions,
and the differences between direct inputs, inherited references and credits.
`pnpm build` verifies the checked-in source registry before building. Initialize
submodules and retain their file history; commit local source-content edits before
running `pnpm sources:refresh` so file dates identify real committed revisions.

See the [data, localization and review audit](docs/data-and-localization-audit.md)
for current translation limitations, reproducible enrichment, GitHub review
workflows and the roadmap to 24 languages. `pnpm i18n:check` finds missing,
outdated and untranslated strings in every language; it does not judge the
quality of a translation and is not publication validation.

## Acknowledgements

`psy.cards` is standing on the shoulders of projects and communities that have already done essential harm reduction, research, and public education work.

| [TripSit](https://tripsit.me) | [PsychonautWiki](https://psychonautwiki.org) | [Drugwatch](https://www.drugwatch.org) |
| :--: | :--: | :--: |
| <img src="./packages/web/public/assets/tripsit-logo.png" alt="TripSit logo" width="140" /> | <img src="./packages/web/public/assets/psychonautwiki-logo.png" alt="PsychonautWiki logo" width="140" /> | <img src="./packages/web/public/assets/drugwatch-logo.png" alt="Drugwatch logo" width="140" /> |
