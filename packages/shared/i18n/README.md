# psy.cards i18n

Multilingual overlay system for FR, DE, IT, ES, PT (European Portuguese), PL and GA (Irish) on top of TripSit submodule data.

## Quick start

```bash
# Find missing, outdated and untranslated strings
pnpm i18n:check

# Also list differing numbers and text identical to English
pnpm i18n:check --verbose
```

## Architecture

1. **Upstream (read-only)**: `drugs/translations/{locale}.json`, `disclaimer-{locale}.html`. Spanish, Portuguese, Polish and Irish use `i18n/tripsit/` instead: TripSit has no Portuguese or Irish, and its Spanish and Polish needed corrections
2. **Augmentation**: `i18n/content/{locale}/` — combo notes, status definitions, drug overlays
3. **UI chrome**: `i18n/ui/{locale}.json`
4. **Single pages**: `i18n/guides/<guide>/{locale}.json`, `i18n/instagram-preview/{locale}.json`

Runtime merge lives in `src/i18n/load-locale.ts`. Locale-prefixed routes: `/fr/combos`, `/de/lsd`, etc. English stays at root (`/combos`).

## Reviewed and unreviewed languages

ES, PT, PL and GA are AI translations without a native-speaker review. The language menus on the web and in the apps show them under "Unreviewed translations". Once someone has reviewed a language, take it out of `unreviewedLocales` in `packages/web/src/i18n/locales.ts`, `packages/ios/PsyCards/Models/DataPackStore.swift` and `packages/android/…/data/DataPack.kt`.

## Glossary

See `i18n/glossary/README.md` and per-language `fr.md`, `de.md`, `it.md`, `es.md`, `pt.md`, `pl.md`, `ga.md` for LLM translation guidance.

## Field manifest

See `i18n/translatable-fields.md` for which fields to translate vs keep canonical.
