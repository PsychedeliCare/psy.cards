/**
 * Browser- & build-safe loader for the composable dataset extension layer.
 * Uses Vite static JSON imports and `import.meta.glob` (no `node:fs`) so it
 * can be imported freely by both Astro SSR pages and client-side scripts
 * (`combo-modal.ts`, `search-palette.ts`, `smiles-drawer.ts`).
 */

import manifestJson from "../../../../packages/shared/data/extensions/manifest.json";
import sourcesJson from "../../../../packages/shared/data/extensions/sources.json";
import combosJson from "../../../../packages/shared/data/extensions/combos.json";
import {
  TRIPSIT_REVIEW_META,
  canonicalPairKey,
  isSpecialCardExtension,
  normalizeReviewMeta,
  resolveExtensionSources,
  type ExtensionComboEntry,
  type ExtensionCombosFile,
  type ExtensionManifestFile,
  type ExtensionSourceRecord,
  type ExtensionSourcesFile,
  type ExtensionSubstanceFile,
  type ResolvedCitation,
  type ReviewMeta,
} from "../../../../packages/shared/lib/extension-types";

const substanceModules = import.meta.glob<ExtensionSubstanceFile>(
  "../../../../packages/shared/data/extensions/substances/*.json",
  { eager: true, import: "default" }
);

const manifest = manifestJson as ExtensionManifestFile;
const sourcesFile = sourcesJson as ExtensionSourcesFile;
const combosFile = combosJson as ExtensionCombosFile;

const substancesByKey = new Map<string, ExtensionSubstanceFile>();
const orderedSubstances: ExtensionSubstanceFile[] = [];

{
  const discovered = new Map<string, ExtensionSubstanceFile>();
  for (const mod of Object.values(substanceModules)) {
    if (!mod || typeof mod !== "object" || !mod.key) continue;
    const normalized: ExtensionSubstanceFile = {
      ...mod,
      review: normalizeReviewMeta(mod.review, "extension"),
      sources: Array.isArray(mod.sources) ? mod.sources : [],
    };
    discovered.set(normalized.key, normalized);
  }

  const seen = new Set<string>();
  for (const key of [...(manifest.substances ?? []), ...(manifest.specialCards ?? [])]) {
    const entry = discovered.get(key);
    if (!entry || seen.has(entry.key)) continue;
    seen.add(entry.key);
    substancesByKey.set(entry.key, entry);
    orderedSubstances.push(entry);
  }

  for (const [key, entry] of [...discovered.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    if (seen.has(key)) continue;
    seen.add(key);
    substancesByKey.set(key, entry);
    orderedSubstances.push(entry);
  }
}

const normalizedPairs: Record<string, ExtensionComboEntry> = {};
for (const [rawPairKey, entry] of Object.entries(combosFile.pairs ?? {})) {
  const parts = rawPairKey.split("|");
  if (parts.length !== 2 || !parts[0] || !parts[1]) continue;
  const canonical = canonicalPairKey(parts[0], parts[1]);
  normalizedPairs[canonical] = {
    ...entry,
    review: normalizeReviewMeta(entry.review, "extension"),
  };
}

export function getExtensionManifest(): ExtensionManifestFile {
  return manifest;
}

const mergedSources: Record<string, ExtensionSourceRecord> = {
  ...(sourcesFile.sources ?? {}),
};
for (const sub of orderedSubstances) {
  for (const ref of sub.sources ?? []) {
    if (ref.id && !mergedSources[ref.id] && ref.author && ref.title) {
      mergedSources[ref.id] = {
        author: ref.author,
        title: ref.title,
        publication: ref.publication,
        year: ref.year,
        url: ref.url,
        doi: ref.doi,
      };
    }
  }
}

export function getExtensionSubstances(): ExtensionSubstanceFile[] {
  return orderedSubstances;
}

export function getMatrixExtensionSubstances(): ExtensionSubstanceFile[] {
  return orderedSubstances.filter((sub) => !isSpecialCardExtension(sub));
}

export function getSpecialCardExtensions(): ExtensionSubstanceFile[] {
  return orderedSubstances.filter((sub) => isSpecialCardExtension(sub));
}

export function getExtensionSubstance(key: string): ExtensionSubstanceFile | undefined {
  return substancesByKey.get(key);
}

export function getExtensionCombos(): ExtensionCombosFile {
  return {
    schemaVersion: combosFile.schemaVersion ?? 1,
    pairs: normalizedPairs,
  };
}

export function getExtensionCombo(keyA: string, keyB: string): ExtensionComboEntry | undefined {
  return normalizedPairs[canonicalPairKey(keyA, keyB)];
}

export function getExtensionSources(): Record<string, ExtensionSourceRecord> {
  return mergedSources;
}

export function getResolvedExtensionComboSources(
  entry: ExtensionComboEntry | undefined
): ResolvedCitation[] {
  return resolveExtensionSources(entry, getExtensionSources());
}

export function getSubstanceReviewMeta(key: string): ReviewMeta {
  const ext = substancesByKey.get(key);
  if (!ext) return TRIPSIT_REVIEW_META;
  return ext.review;
}

export function isExtensionSubstance(key: string): boolean {
  return substancesByKey.has(key);
}
