# psy.cards i18n

Multilingual overlay system for FR, DE, and IT on top of TripSit submodule data.

## Quick start

```bash
# Find missing, outdated and untranslated strings
pnpm i18n:check

# Also list differing numbers and text identical to English
pnpm i18n:check --verbose
```

## Architecture

1. **Upstream (read-only)**: `drugs/translations/{locale}.json`, `disclaimer-{locale}.html`
2. **Augmentation**: `i18n/content/{locale}/` — combo notes, status definitions, drug overlays
3. **UI chrome**: `i18n/ui/{locale}.json`
4. **Single pages**: `i18n/guides/<guide>/{locale}.json`, `i18n/instagram-preview/{locale}.json`

Runtime merge lives in `src/i18n/load-locale.ts`. Locale-prefixed routes: `/fr/combos`, `/de/lsd`, etc. English stays at root (`/combos`).

## Glossary

See `i18n/glossary/README.md` and per-language `fr.md`, `de.md`, `it.md` for LLM translation guidance.

## Field manifest

See `i18n/translatable-fields.md` for which fields to translate vs keep canonical.
