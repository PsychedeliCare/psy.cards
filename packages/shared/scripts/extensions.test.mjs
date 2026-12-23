/**
 * Validation tests for the composable dataset extension layer:
 * - schema, provenance, source citations, SMILES, harm-reduction shape
 * - interaction matrix completeness & status vocabulary
 * - 4-locale extension translation completeness & _source drift checks
 * - upstream conflict detector unit tests
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  TRIPSIT_REVIEW_META,
  canonicalPairKey,
  combineReviewMeta,
  detectUpstreamConflicts,
  isSpecialCardExtension,
  isUnreviewed,
  normalizeReviewMeta,
  resolveExtensionSources,
} from "../lib/extension-types.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const sharedRoot = path.resolve(__dirname, "..");
const repoRoot = path.resolve(sharedRoot, "../..");
const extDataRoot = path.join(sharedRoot, "data/extensions");
const extI18nRoot = path.join(sharedRoot, "i18n/extensions");

const readJson = (filePath) => JSON.parse(fs.readFileSync(filePath, "utf8"));

const VALID_GROUPS = new Set([
  "psychedelic",
  "dissociative",
  "stimulant",
  "depressant",
  "antidepressant",
  "empathogen",
  "opioid",
  "cannabinoid",
]);

const VALID_STATUSES = new Set([
  "Low Risk & Synergy",
  "Low Risk & No Synergy",
  "Low Risk & Decrease",
  "Caution",
  "Unsafe",
  "Dangerous",
  "Unknown",
]);

const LOCALES = ["en", "fr", "de", "it", "es", "pt", "pl", "ga"];

const manifest = readJson(path.join(extDataRoot, "manifest.json"));
const sourcesFile = readJson(path.join(extDataRoot, "sources.json"));
const combosFile = readJson(path.join(extDataRoot, "combos.json"));
const hrBase = readJson(path.join(sharedRoot, "data/harm-reduction.json"));
const combogen = readJson(path.join(repoRoot, "combogen/config.json"));
const enTripsit = readJson(path.join(repoRoot, "drugs/translations/en.json"));
const enLabelToKey = Object.fromEntries(
  Object.entries(enTripsit.drugs).map(([key, label]) => [label, key])
);
const coreKeys = combogen.tableOrder
  .flat()
  .map((label) => enLabelToKey[label] ?? label.toLowerCase());

const allKnownSourceIds = new Set([
  ...Object.keys(hrBase.sources),
  ...Object.keys(sourcesFile.sources),
]);

const substances = manifest.substances.map((slug) =>
  readJson(path.join(extDataRoot, "substances", `${slug}.json`))
);

const specialCards = (manifest.specialCards ?? []).map((slug) =>
  readJson(path.join(extDataRoot, "substances", `${slug}.json`))
);

const specialSourceRegistry = { ...sourcesFile.sources };
for (const card of specialCards) {
  for (const src of card.sources ?? []) {
    if (src && typeof src === "object" && typeof src.id === "string") {
      specialSourceRegistry[src.id] = src;
      allKnownSourceIds.add(src.id);
    }
  }
}

test("extension manifest lists valid, unique substances", () => {
  assert.equal(manifest.schemaVersion, 1);
  assert.ok(manifest.substances.length >= 3, "at least 3 extended substances");
  assert.equal(new Set(manifest.substances).size, manifest.substances.length, "unique manifest keys");
  for (const sub of substances) {
    assert.ok(sub.key && typeof sub.key === "string");
    assert.ok(VALID_GROUPS.has(sub.group), `${sub.key}: valid group ${sub.group}`);
    assert.ok(["add", "enrich"].includes(sub.mode), `${sub.key}: valid mode`);
    assert.equal(sub.review.origin, "extension", `${sub.key}: origin is extension`);
    assert.equal(sub.review.peerReviewed, false, `${sub.key}: initially unreviewed`);
    assert.equal(sub.review.verificationStatus, "unreviewed", `${sub.key}: status unreviewed`);
    assert.ok(sub.structure?.smiles?.length > 2, `${sub.key}: non-empty SMILES`);
    assert.ok(sub.structure?.compound?.length > 1, `${sub.key}: compound name`);
    assert.ok(sub.sources?.length >= 2, `${sub.key}: at least 2 citations`);
    assert.ok(sub.harmReduction, `${sub.key}: harmReduction block present`);
    assert.ok(
      sub.harmReduction.dependence.level >= 1 && sub.harmReduction.dependence.level <= 5,
      `${sub.key}: dependence level 1..5`
    );
    for (const srcId of sub.harmReduction.sourceIds ?? []) {
      assert.ok(allKnownSourceIds.has(srcId), `${sub.key}: unknown harmReduction sourceId ${srcId}`);
    }
    const resolved = resolveExtensionSources({ sources: sub.sources }, sourcesFile.sources);
    assert.ok(resolved.length >= 2, `${sub.key}: resolves >= 2 citations`);
    for (const citation of resolved) {
      assert.ok(citation.author && citation.title && citation.url, `${sub.key}: complete citation`);
    }
  }
});

test("extension combos cover every (extension x core) and (extension x extension) pair with valid statuses & sources", () => {
  const extKeys = substances.map((s) => s.key);
  const expectedPairs = new Set();
  for (const extKey of extKeys) {
    for (const coreKey of coreKeys) {
      expectedPairs.add(canonicalPairKey(extKey, coreKey));
    }
  }
  for (let i = 0; i < extKeys.length; i++) {
    for (let j = i + 1; j < extKeys.length; j++) {
      expectedPairs.add(canonicalPairKey(extKeys[i], extKeys[j]));
    }
  }

  const actualKeys = Object.keys(combosFile.pairs);
  assert.equal(actualKeys.length, expectedPairs.size, "exact pair count");

  for (const pairKey of expectedPairs) {
    const entry = combosFile.pairs[pairKey];
    assert.ok(entry, `missing extension combo pair: ${pairKey}`);
    assert.ok(VALID_STATUSES.has(entry.status), `${pairKey}: invalid status "${entry.status}"`);
    assert.ok(entry.note && entry.note.length > 10, `${pairKey}: non-empty mechanistic note`);
    assert.equal(entry.review.origin, "extension");
    assert.equal(entry.review.peerReviewed, false);
    assert.equal(entry.review.verificationStatus, "unreviewed");
    assert.ok((entry.sourceIds?.length ?? 0) + (entry.sources?.length ?? 0) >= 1, `${pairKey}: cites >= 1 source`);
    for (const srcId of entry.sourceIds ?? []) {
      assert.ok(sourcesFile.sources[srcId], `${pairKey}: unknown sourceId "${srcId}"`);
    }
  }
});

test("extension translations cover en/fr/de/it completely with zero _source drift", () => {
  const enLabels = readJson(path.join(extI18nRoot, "en/drug-labels.json"));
  const enClassDesc = readJson(path.join(extI18nRoot, "en/class-descriptions.json"));
  const enHr = readJson(path.join(extI18nRoot, "en/harm-reduction.json"));
  const enComboNotes = readJson(path.join(extI18nRoot, "en/combo-notes.json"));

  for (const sub of substances) {
    assert.ok(enLabels[sub.key], `en drug-labels missing ${sub.key}`);
    assert.ok(enHr[sub.key]?.risks?.length === 3, `en harm-reduction ${sub.key}: 3 risks`);
    assert.ok(enHr[sub.key]?.overdose?.signs?.length >= 2, `en harm-reduction ${sub.key}: overdose signs`);
    assert.ok(enHr[sub.key]?.overdose?.actions?.length >= 2, `en harm-reduction ${sub.key}: overdose actions`);
    assert.ok(enHr[sub.key]?.effects?.length >= 3, `en harm-reduction ${sub.key}: effects`);
  }

  for (const locale of LOCALES) {
    const labels = readJson(path.join(extI18nRoot, locale, "drug-labels.json"));
    const classDesc = readJson(path.join(extI18nRoot, locale, "class-descriptions.json"));
    const hr = readJson(path.join(extI18nRoot, locale, "harm-reduction.json"));
    const comboNotes = readJson(path.join(extI18nRoot, locale, "combo-notes.json"));

    for (const key of Object.keys(enLabels)) {
      assert.ok(labels[key], `${locale}/drug-labels missing ${key}`);
    }
    for (const [key, enEntry] of Object.entries(enClassDesc)) {
      const localEntry = classDesc[key];
      assert.ok(localEntry?.text, `${locale}/class-descriptions missing ${key}`);
      assert.equal(localEntry._source, enEntry._source, `${locale}/class-descriptions _source drift on ${key}`);
    }
    for (const [key, enEntry] of Object.entries(enHr)) {
      const localEntry = hr[key];
      assert.ok(localEntry, `${locale}/harm-reduction missing ${key}`);
      assert.equal(localEntry.risks.length, enEntry.risks.length, `${locale}/harm-reduction ${key} risks`);
      assert.equal(localEntry.overdose.actions.length, enEntry.overdose.actions.length, `${locale}/harm-reduction ${key} actions`);
      assert.equal(localEntry.effects.length, enEntry.effects.length, `${locale}/harm-reduction ${key} effects`);
    }
    for (const [pairKey, enEntry] of Object.entries(enComboNotes)) {
      const localEntry = comboNotes[pairKey];
      assert.ok(localEntry?.text, `${locale}/combo-notes missing ${pairKey}`);
      assert.equal(localEntry._source, enEntry._source, `${locale}/combo-notes _source drift on ${pairKey}`);
    }
    for (const sub of substances) {
      const drugOverlay = readJson(path.join(extI18nRoot, locale, "drugs", `${sub.slug ?? sub.key}.json`));
      assert.equal(drugOverlay.properties.summary._source, sub.drug.properties.summary, `${locale}/drugs/${sub.key} summary _source`);
      assert.ok(drugOverlay.properties.summary.text, `${locale}/drugs/${sub.key} summary text`);
    }
  }
});

test("review helpers and upstream conflict detector behave deterministically", () => {
  assert.equal(isUnreviewed(TRIPSIT_REVIEW_META), false);
  const unreviewed = normalizeReviewMeta({ origin: "extension", verificationStatus: "unreviewed" });
  assert.equal(isUnreviewed(unreviewed), true);
  const peerReviewed = normalizeReviewMeta({ origin: "extension", verificationStatus: "peer-reviewed", peerReviewed: true });
  assert.equal(isUnreviewed(peerReviewed), false);

  // Pair between a peer-reviewed entry and an unreviewed substance stays unreviewed.
  const combined = combineReviewMeta(peerReviewed, TRIPSIT_REVIEW_META, unreviewed);
  assert.equal(combined.peerReviewed, false);
  assert.equal(combined.verificationStatus, "unreviewed");

  const conflicts = detectUpstreamConflicts({
    combogenKeys: ["mdma", "x-mmc"],
    drugsKeys: ["mdma", "mephedrone", "kratom"],
    upstreamCombos: { mdma: { "x-mmc": { status: "Dangerous" } } },
    extensionSubstances: substances,
    extensionCombos: {
      schemaVersion: 1,
      pairs: {
        "mdma|x-mmc": { status: "Dangerous", review: unreviewed },
      },
    },
  });

  assert.ok(conflicts.some((c) => c.kind === "chart-collision" && c.key === "x-mmc"));
  assert.ok(conflicts.some((c) => c.kind === "factsheet-overlap" && c.key === "x-mmc"));
  const kratomOverlap = conflicts.find((c) => c.kind === "factsheet-overlap" && c.key === "kratom");
  assert.ok(kratomOverlap);
  assert.equal(kratomOverlap.matchedUpstreamKey, "kratom");
    assert.ok(conflicts.some((c) => c.kind === "combo-overlap" && c.key === "mdma|x-mmc" && c.resolution === "upstream-wins"));
});

test("special cards (mixtures & non-psychoactive) are excluded from combo matrix, peer-reviewed, and translated across all locales", () => {
  assert.ok(specialCards.length >= 2, "at least 2 flagship special cards (tusi & kambo)");
  const specialKeys = specialCards.map((c) => c.key);
  assert.ok(specialKeys.includes("tusi"), "includes flagship mixture tusi");
  assert.ok(specialKeys.includes("kambo"), "includes flagship non-psychoactive kambo");
  assert.equal(new Set(specialKeys).size, specialKeys.length, "unique special card keys");

  const matrixKeySet = new Set([...coreKeys, ...substances.map((s) => s.key)]);
  for (const card of specialCards) {
    assert.equal(isSpecialCardExtension(card), true, `${card.key}: recognized as special card`);
    assert.equal(card.excludeFromMatrix, true, `${card.key}: excludeFromMatrix is true`);
    assert.ok(["mixture", "non-psychoactive"].includes(card.cardKind), `${card.key}: valid special cardKind`);
    assert.equal(card.group, card.cardKind, `${card.key}: group matches special cardKind`);
    assert.equal(matrixKeySet.has(card.key), false, `${card.key}: not in matrix columns`);
    assert.equal(card.structure ?? null, null, `${card.key}: no single-molecule SMILES assumption`);
    assert.equal(card.review.origin, "extension");
    assert.equal(card.review.peerReviewed, true, `${card.key}: peer-reviewed citations`);
    assert.equal(card.review.verificationStatus, "peer-reviewed");
    assert.ok(card.sources?.length >= 4, `${card.key}: >= 4 peer-reviewed citations`);
    const resolved = resolveExtensionSources({ sources: card.sources }, specialSourceRegistry);
    assert.equal(resolved.length, card.sources.length);
    for (const citation of resolved) {
      assert.ok(citation.author && citation.title && citation.url, `${card.key}: complete citation`);
    }
    for (const pairKey of Object.keys(combosFile.pairs)) {
      assert.equal(pairKey.split("|").includes(card.key), false, `${card.key}: excluded from combos.json (${pairKey})`);
    }
    for (const srcId of card.harmReduction.sourceIds ?? []) {
      assert.ok(allKnownSourceIds.has(srcId), `${card.key}: known sourceId ${srcId}`);
    }
  }

  const enSpecialLabels = readJson(path.join(extI18nRoot, "en/special-drug-labels.json"));
  const enSpecialClassDesc = readJson(path.join(extI18nRoot, "en/special-class-descriptions.json"));
  const enSpecialHr = readJson(path.join(extI18nRoot, "en/special-harm-reduction.json"));

  for (const locale of LOCALES) {
    const ui = readJson(path.join(sharedRoot, "i18n/ui", `${locale}.json`));
    assert.ok(ui.cardKinds?.mixture, `${locale}/ui cardKinds.mixture`);
    assert.ok(ui.cardKinds?.["non-psychoactive"], `${locale}/ui cardKinds.non-psychoactive`);

    const labels = readJson(path.join(extI18nRoot, locale, "special-drug-labels.json"));
    const classDesc = readJson(path.join(extI18nRoot, locale, "special-class-descriptions.json"));
    const hr = readJson(path.join(extI18nRoot, locale, "special-harm-reduction.json"));

    for (const card of specialCards) {
      assert.ok(labels[card.key], `${locale}/special-drug-labels missing ${card.key}`);
      const enCd = enSpecialClassDesc[card.key];
      assert.ok(classDesc[card.key]?.text, `${locale}/special-class-descriptions missing ${card.key}`);
      assert.equal(classDesc[card.key]._source, enCd._source, `${locale}/special-class-descriptions _source parity on ${card.key}`);

      const enEntry = enSpecialHr[card.key];
      const localEntry = hr[card.key];
      assert.ok(localEntry?.key, `${locale}/special-harm-reduction ${card.key}: key message`);
      assert.ok(localEntry?.breakdown?.length >= 2, `${locale}/special-harm-reduction ${card.key}: breakdown rows`);
      assert.equal(localEntry.breakdown.length, enEntry.breakdown.length, `${locale}/special-harm-reduction ${card.key}: breakdown row count`);
      assert.equal(localEntry.risks.length, 3, `${locale}/special-harm-reduction ${card.key}: 3 risks`);
      assert.equal(localEntry.overdose.actions.length, enEntry.overdose.actions.length, `${locale}/special-harm-reduction ${card.key}: actions count`);
      assert.equal(localEntry.effects.length, enEntry.effects.length, `${locale}/special-harm-reduction ${card.key}: effects count`);
      assert.ok(localEntry.contraindications?.avoid?.length >= 4, `${locale}/special-harm-reduction ${card.key}: contraindications.avoid`);
      assert.equal(localEntry.contraindications.avoid.length, enEntry.contraindications.avoid.length);

      const drugOverlay = readJson(path.join(extI18nRoot, locale, "drugs", `${card.slug ?? card.key}.json`));
      assert.equal(drugOverlay.properties.summary._source, card.drug.properties.summary, `${locale}/drugs/${card.key} summary _source`);
      assert.ok(drugOverlay.properties.summary.text, `${locale}/drugs/${card.key} summary text`);
    }
  }
});
