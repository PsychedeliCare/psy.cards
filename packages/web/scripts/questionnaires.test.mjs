import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  MEQ_ITEMS,
  MEQ_SUBSCALES,
  SPSI_ITEMS,
  questionnaires,
} from "../src/data/questionnaires.ts";
import {
  buildMeq30CsvExport,
  buildMeq30JsonExport,
  buildSpsiCsvExport,
  buildSpsiJsonExport,
  clearMeq30Storage,
  clearSpsiStorage,
  createEmptyMeq30State,
  createEmptySpsiState,
  csvCell,
  loadMeq30FromStorage,
  loadSpsiFromStorage,
  sanitizeSpsiState,
  saveMeq30ToStorage,
  saveSpsiToStorage,
  scoreMeq30,
  scoreSpsi,
} from "../src/lib/questionnaires.ts";
import { parseCardRoute } from "../src/lib/card-routes.ts";

const readJson = (relPath) => JSON.parse(readFileSync(new URL(relPath, import.meta.url), "utf8"));

const en = readJson("../../shared/i18n/questionnaires/en.json");
const fr = readJson("../../shared/i18n/questionnaires/fr.json");
const de = readJson("../../shared/i18n/questionnaires/de.json");
const it = readJson("../../shared/i18n/questionnaires/it.json");
const es = readJson("../../shared/i18n/questionnaires/es.json");
const pt = readJson("../../shared/i18n/questionnaires/pt.json");
const pl = readJson("../../shared/i18n/questionnaires/pl.json");
const ga = readJson("../../shared/i18n/questionnaires/ga.json");

function collectLeafPaths(obj, prefix = "") {
  const out = [];
  for (const [key, val] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (Array.isArray(val)) {
      out.push(`${path}[len=${val.length}]`);
      val.forEach((entry, idx) => {
        if (entry && typeof entry === "object") {
          out.push(...collectLeafPaths(entry, `${path}[${idx}]`));
        } else {
          assert.equal(typeof entry, "string", `${path}[${idx}] must be string`);
          assert.ok(entry.trim().length > 0, `${path}[${idx}] must not be empty`);
        }
      });
    } else if (val && typeof val === "object") {
      out.push(...collectLeafPaths(val, path));
    } else {
      assert.equal(typeof val, "string", `${path} must be string`);
      assert.ok(val.trim().length > 0, `${path} must not be empty`);
      out.push(path);
    }
  }
  return out;
}

test("all locales have complete, non-empty translation parity", () => {
  const enPaths = collectLeafPaths(en);
  for (const [code, data] of [
    ["fr", fr],
    ["de", de],
    ["it", it],
    ["es", es],
    ["pt", pt],
    ["pl", pl],
    ["ga", ga],
  ]) {
    const localePaths = collectLeafPaths(data);
    assert.deepEqual(localePaths, enPaths, `translation key mismatch in ${code}`);
    assert.deepEqual(
      data.meq30.sources.map((s) => s.url),
      en.meq30.sources.map((s) => s.url),
      `meq30 source URL order mismatch in ${code}`,
    );
    assert.deepEqual(
      data.spsi.sources.map((s) => s.url),
      en.spsi.sources.map((s) => s.url),
      `spsi source URL order mismatch in ${code}`,
    );
  }
});

test("MEQ-30 items 1..30 partition cleanly across the 4 official subscales", () => {
  assert.equal(MEQ_ITEMS.length, 30);
  const counts = Object.fromEntries(MEQ_SUBSCALES.map((s) => [s.id, s.items.length]));
  assert.deepEqual(counts, {
    mystical: 15,
    positiveMood: 6,
    transcendence: 6,
    ineffability: 3,
  });
  const seen = new Set(MEQ_SUBSCALES.flatMap((s) => s.items));
  assert.equal(seen.size, 30);
  for (let i = 1; i <= 30; i++) {
    assert.ok(seen.has(i), `missing item ${i}`);
    assert.ok(en.meq30.items[String(i)], `missing English text for MEQ-30 item ${i}`);
  }
});

test("MEQ-30 scoring computes subscale means, percentages and 60% complete mystical threshold", () => {
  const state = createEmptyMeq30State();
  for (let i = 1; i <= 30; i++) {
    state.answers[String(i)] = 3; // Exactly 60% (3/5) on every item
  }
  const scores = scoreMeq30(state);
  assert.equal(scores.complete, true);
  assert.equal(scores.totalSum, 90);
  assert.equal(scores.totalMean, 3);
  assert.equal(scores.percentOfMax, 60);
  assert.equal(scores.completeMysticalExperience, true);

  // Drop one Ineffability item (#3) from 3 to 2 -> Ineffability sum becomes 8/15 (53.3%) < 60%
  state.answers["3"] = 2;
  const below = scoreMeq30(state);
  assert.equal(below.subscales.ineffability.meetsCompleteThreshold, false);
  assert.equal(below.completeMysticalExperience, false);

  // Incomplete questionnaire (29/30) cannot claim completeMysticalExperience even if all answered items are 5
  const partial = createEmptyMeq30State();
  for (let i = 1; i <= 29; i++) partial.answers[String(i)] = 5;
  assert.equal(scoreMeq30(partial).completeMysticalExperience, false);
});

test("SPSI structure enforces Item 29 During=N/A and computes Severity - Impact burden & filters", () => {
  assert.equal(SPSI_ITEMS.length, 32);
  const item29 = SPSI_ITEMS.find((i) => i.number === 29);
  assert.equal(item29?.allowDuring, false);
  const item20 = SPSI_ITEMS.find((i) => i.number === 20);
  assert.equal(item20?.sensitiveSupport, true);

  const sanitized = sanitizeSpsiState({
    tolerability: "moderate",
    additionalDetails: "Hydrated and rested.",
    items: {
      // Severe headache, very adverse, probable causality, during, 4 hours
      "1": { present: true, severity: 3, impact: -2, causality: 3, during: true, after: false, duration: "4 hours", ongoing: false },
      // Crying / emotional release (custom item 33), moderate severity, very beneficial (+2), certain causality, during
      "33": { label: "Cathartic crying", present: true, severity: 2, impact: 2, causality: 4, during: true, after: false, duration: "1 hour", ongoing: false },
      // Item 29 (returning effects) tries to set during: true -> sanitizer must force during: false, ongoing via text
      "29": { present: true, severity: 1, impact: -1, causality: 2, during: true, after: true, duration: "ongoing", ongoing: false },
      // Item 2 marked No
      "2": { present: false },
    },
  });

  assert.equal(sanitized.items["29"].during, false);
  assert.equal(sanitized.items["29"].ongoing, true);

  const scores = scoreSpsi(sanitized);
  assert.equal(scores.answeredCoreCount, 3); // items 1, 2, 29
  // All endorsed (items 1, 29, 33):
  // Severity = 3 + 2 + 1 = 6; Impact = -2 + 2 + (-1) = -1; Overall burden = 6 - (-1) = 7
  assert.equal(scores.byFilter.all.endorsedCount, 3);
  assert.equal(scores.byFilter.all.totalSeverity, 6);
  assert.equal(scores.byFilter.all.totalImpact, -1);
  assert.equal(scores.byFilter.all.overallBurdenScore, 7);
  assert.equal(scores.byFilter.all.adverseCount, 2);
  assert.equal(scores.byFilter.all.beneficialCount, 1);
  assert.equal(scores.byFilter.all.unresolvedCount, 1);

  // Probable+ (causality >= 3 -> items 1 and 33):
  // Severity = 3 + 2 = 5; Impact = -2 + 2 = 0; Overall burden = 5 - 0 = 5
  assert.equal(scores.byFilter.probable.endorsedCount, 2);
  assert.equal(scores.byFilter.probable.overallBurdenScore, 5);

  // Unresolved only (item 29): Severity = 1, Impact = -1 -> Burden = 2
  assert.equal(scores.byFilter.unresolved.endorsedCount, 1);
  assert.equal(scores.byFilter.unresolved.overallBurdenScore, 2);
});

test("localStorage persistence round-trips MEQ-30 and SPSI cleanly", () => {
  const mem = new Map();
  const fakeStorage = {
    getItem: (k) => mem.get(k) ?? null,
    setItem: (k, v) => mem.set(k, v),
    removeItem: (k) => mem.delete(k),
  };

  const meq = createEmptyMeq30State();
  meq.meta.subjectId = "SUB-07";
  meq.answers["1"] = 4;
  meq.answers["30"] = 5;
  assert.equal(saveMeq30ToStorage(meq, fakeStorage).ok, true);

  const loadedMeq = loadMeq30FromStorage(fakeStorage);
  assert.equal(loadedMeq.meta.subjectId, "SUB-07");
  assert.equal(loadedMeq.answers["1"], 4);
  assert.equal(loadedMeq.answers["30"], 5);
  clearMeq30Storage(fakeStorage);
  assert.deepEqual(loadMeq30FromStorage(fakeStorage).answers, {});

  const spsi = createEmptySpsiState();
  spsi.tolerability = "good";
  spsi.items["5"] = {
    present: true,
    severity: 2,
    impact: -1,
    causality: 3,
    during: true,
    after: false,
    duration: "2h",
    ongoing: false,
  };
  assert.equal(saveSpsiToStorage(spsi, fakeStorage).ok, true);
  const loadedSpsi = loadSpsiFromStorage(fakeStorage);
  assert.equal(loadedSpsi.tolerability, "good");
  assert.equal(loadedSpsi.items["5"]?.severity, 2);
  clearSpsiStorage(fakeStorage);
  assert.equal(loadSpsiFromStorage(fakeStorage).tolerability, null);
});

test("JSON and CSV exports format UTF-8 BOM, negative numbers, and escape formulas safely", () => {
  assert.equal(csvCell(-2), "-2");
  assert.equal(csvCell("=CMD()"), "'=CMD()");
  assert.equal(csvCell('Hello, "world"'), '"Hello, ""world"""');

  const meq = createEmptyMeq30State();
  meq.answers["1"] = 4;
  const meqJson = buildMeq30JsonExport(meq, "fr", "2026-12-22T09:00:00.000Z");
  assert.equal(meqJson.schema, "psy.cards/questionnaire/v1");
  assert.equal(meqJson.items.length, 30);
  assert.equal(meqJson.items[0].rating, 4);
  const meqCsv = buildMeq30CsvExport(meq, "fr", "2026-12-22T09:00:00.000Z");
  assert.ok(meqCsv.startsWith("\uFEFFrecord_type,questionnaire,"));
  assert.ok(meqCsv.includes("total_summary,MEQ-30,fr"));

  const spsi = sanitizeSpsiState({
    tolerability: "good",
    items: {
      "1": { present: true, severity: 2, impact: -2, causality: 3, during: true, after: false, duration: "3h", ongoing: false },
    },
  });
  const spsiJson = buildSpsiJsonExport(spsi, "de", "2026-12-22T09:00:00.000Z");
  assert.equal(spsiJson.scores.allEndorsed.overallBurdenScore, 4);
  const spsiCsv = buildSpsiCsvExport(spsi, "de", "2026-12-22T09:00:00.000Z");
  assert.ok(spsiCsv.startsWith("\uFEFFrecord_type,questionnaire,"));
  assert.ok(spsiCsv.includes(",2,-2,4,3,true,false,3h,false,"));
  assert.ok(spsiCsv.includes("summary:all_endorsed"));
});

test("/questionnaires routes never collide with substance card routing", () => {
  for (const prefix of ["", "/fr", "/de", "/it"]) {
    assert.equal(parseCardRoute(`${prefix}/questionnaires`), null);
    for (const qn of questionnaires) {
      assert.equal(parseCardRoute(`${prefix}${qn.path}`), null);
    }
  }
});
