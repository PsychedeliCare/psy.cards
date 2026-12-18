/** The pure rules behind the logbook, dose clock, calculators and buddy card. */
import test from "node:test";
import assert from "node:assert/strict";
import {
  buildExport,
  daysBetween,
  groupByDay,
  lastIntakes,
  parseExport,
  sanitizeIntake,
  sanitizeNote,
  spacingDays,
} from "../src/lib/tools/log-model.ts";
import { activeHours, elapsedParts, isActive, isInMainEffects, overlaps, phaseAt, progress } from "../src/lib/tools/dose-phase.ts";
import {
  baselineDays,
  estimateTolerance,
  roundAmount,
  toleranceCurve,
  toleranceFactor,
} from "../src/lib/tools/tolerance.ts";
import { checkScale, concentration, discDiameterMm, doseBounds, volumeFor } from "../src/lib/tools/powder.ts";
import { driedToFresh, freshToDried, mushroomDoseBands, psilocybinEquivalent } from "../src/lib/tools/mushrooms.ts";
import {
  BUDDY_MAX_ENTRIES,
  BUDDY_MAX_PAYLOAD,
  BUDDY_TTL_MS,
  buddyPayload,
  decodeBuddy,
  encodeBuddy,
} from "../src/lib/tools/buddy.ts";
import { displayStat, formatMoney, formatMoneyRange, formatPurity, mainStat, statRange } from "../src/lib/tools/market-format.ts";
import { readFileSync } from "node:fs";

const HOUR = 3_600_000;
const NOW = Date.UTC(2026, 11, 18, 20, 0);
const constants = JSON.parse(readFileSync(new URL("../../shared/data/tools.json", import.meta.url), "utf8")).tolerance;

/* ---------- Logbook ---------- */

test("an intake keeps only well-formed fields", () => {
  const intake = sanitizeIntake(
    { id: "a", substance: "ghb/gbl", at: NOW - HOUR, amount: 1.5, unit: "ml", route: " oral ", evil: "<script>" },
    NOW,
  );
  assert.deepEqual(intake, { id: "a", substance: "ghb/gbl", at: NOW - HOUR, amount: 1.5, unit: "ml", route: "oral" });
});

test("an intake with a bad substance, time or amount is refused or trimmed", () => {
  assert.equal(sanitizeIntake({ substance: "LSD <b>", at: NOW }, NOW), null);
  assert.equal(sanitizeIntake({ substance: "lsd", at: "yesterday" }, NOW), null);
  assert.equal(sanitizeIntake({ substance: "lsd", at: Date.UTC(1999, 0, 1) }, NOW), null, "before 2000");
  assert.equal(sanitizeIntake({ substance: "lsd", at: NOW + 3 * 24 * HOUR }, NOW), null, "days in the future");
  const noAmount = sanitizeIntake({ substance: "lsd", at: NOW, amount: -5, unit: "µg" }, NOW);
  assert.equal(noAmount.amount, undefined);
  assert.equal(noAmount.unit, undefined, "a unit without an amount is dropped");
});

test("a note needs text and a sane time", () => {
  assert.equal(sanitizeNote({ text: "   ", at: NOW }, NOW), null);
  assert.equal(sanitizeNote({ text: "x".repeat(5000), at: NOW }, NOW).text.length, 4000);
  assert.equal(sanitizeNote({ text: "hi", at: NOW, promptId: "prompts.dayAfter.3" }, NOW).promptId, "prompts.dayAfter.3");
});

test("an export reads back to the same records, and foreign files are refused", () => {
  const intakes = [
    { id: "b", substance: "mdma", at: NOW - 2 * HOUR, amount: 100, unit: "mg" },
    { id: "a", substance: "lsd", at: NOW - 30 * HOUR },
  ];
  const notes = [{ id: "n", at: NOW - HOUR, text: "slept well" }];
  const file = buildExport(intakes, notes, new Date(NOW));
  assert.deepEqual(file.intakes.map((intake) => intake.id), ["a", "b"], "oldest first");
  const back = parseExport(JSON.stringify(file), NOW);
  assert.deepEqual(back.intakes, file.intakes);
  assert.deepEqual(back.notes, notes);
  assert.throws(() => parseExport("not json", NOW), /not-json/);
  assert.throws(() => parseExport(JSON.stringify({ app: "other", intakes: [] }), NOW), /not-logbook/);
  assert.throws(() => parseExport("null", NOW), /not-logbook/);
});

test("an import drops broken records and keeps the good ones", () => {
  const file = { app: "psy.cards", kind: "logbook", version: 1, intakes: [{ substance: "lsd", at: NOW }, { at: NOW }, 7], notes: "x" };
  const back = parseExport(JSON.stringify(file), NOW);
  assert.equal(back.intakes.length, 1);
  assert.deepEqual(back.notes, []);
});

test("last intake per substance ignores entries dated ahead", () => {
  const latest = lastIntakes(
    [
      { id: "1", substance: "lsd", at: NOW - 100 * HOUR },
      { id: "2", substance: "lsd", at: NOW - 10 * HOUR },
      { id: "3", substance: "lsd", at: NOW + HOUR },
    ],
    NOW,
  );
  assert.equal(latest.get("lsd").id, "2");
});

test("days are counted by the calendar and records grouped by day", () => {
  const evening = new Date(2026, 11, 17, 23, 30).getTime();
  const morning = new Date(2026, 11, 18, 0, 30).getTime();
  assert.equal(daysBetween(evening, morning), 1);
  assert.equal(daysBetween(morning, morning + HOUR), 0);
  const groups = groupByDay([{ at: morning }, { at: evening }, { at: morning + HOUR }]);
  assert.equal(groups.length, 2);
});

test("the card's spacing pattern becomes days", () => {
  assert.equal(spacingDays("x.x.x.x.", "week"), 14);
  assert.equal(spacingDays("x..x..x..x..", "month"), 91);
  assert.equal(spacingDays("x", "week"), undefined);
  assert.equal(spacingDays(undefined, "week"), undefined);
});

/* ---------- Dose clock ---------- */

const lsd = { onset: 1.5, peakEnd: 5, end: 10, endMax: 12, afterEnd: 36 };

test("phases follow the card's timing", () => {
  assert.equal(phaseAt(0.5, lsd), "onset");
  assert.equal(phaseAt(3, lsd), "peak");
  assert.equal(phaseAt(8, lsd), "comedown");
  assert.equal(phaseAt(20, lsd), "after");
  assert.equal(phaseAt(40, lsd), "done");
  assert.equal(phaseAt(13, { ...lsd, afterEnd: undefined }), "done");
});

test("an intake is active until its effects end, capped at a day of after-effects", () => {
  assert.equal(activeHours(lsd), 24);
  assert.equal(activeHours({ onset: 0.1, peakEnd: 0.5, end: 1, endMax: 1.5 }), 1.5);
  assert.equal(activeHours(undefined), 24, "unknown substance: assume a day");
  assert.ok(isActive(NOW - 23 * HOUR, lsd, NOW));
  assert.ok(!isActive(NOW - 25 * HOUR, lsd, NOW));
  assert.ok(!isActive(NOW + HOUR, lsd, NOW), "not before it was taken");
  assert.ok(isInMainEffects(NOW - 11 * HOUR, lsd, NOW));
  assert.ok(!isInMainEffects(NOW - 13 * HOUR, lsd, NOW));
});

test("two intakes overlap when either is still active at the other", () => {
  const short = { onset: 0.1, peakEnd: 0.5, end: 1, endMax: 1.5 };
  assert.ok(overlaps(NOW, short, NOW - HOUR, short));
  assert.ok(!overlaps(NOW, short, NOW - 3 * HOUR, short));
  assert.ok(overlaps(NOW, short, NOW - 20 * HOUR, lsd), "a long-acting earlier dose still counts");
});

test("elapsed time never goes negative", () => {
  assert.deepEqual(elapsedParts(NOW - 135 * 60_000, NOW), { hours: 2, minutes: 15 });
  assert.deepEqual(elapsedParts(NOW + HOUR, NOW), { hours: 0, minutes: 0 });
});

/* ---------- Tolerance ---------- */

test("the curve matches the formula the public calculators share", () => {
  // extra = last × (2.80059565 × days^−0.412565956 − 1)
  assert.ok(Math.abs(toleranceFactor(1, constants) - 1.80059565) < 1e-9);
  assert.ok(Math.abs(toleranceFactor(3, constants) - (2.80059565 * 3 ** -0.412565956 - 1)) < 1e-12);
  const estimate = estimateTolerance(
    { last: { kind: "lsd", amount: 100 }, planned: { kind: "lsd", amount: 100 }, days: 3 },
    constants,
  );
  assert.equal(Math.round(estimate.needed.low), 178);
  assert.equal(Math.round(estimate.feelsLike.low), 22);
  assert.equal(estimate.converted, false);
});

test("the curve falls every day, reaches zero near day 12 and stays there", () => {
  const curve = toleranceCurve(constants);
  for (let index = 1; index < curve.length; index++) assert.ok(curve[index][1] <= curve[index - 1][1]);
  const baseline = baselineDays(constants);
  assert.ok(baseline > 11.5 && baseline < 13, `baseline ${baseline}`);
  assert.ok(toleranceFactor(baseline, constants) < 1e-9);
  assert.equal(toleranceFactor(30, constants), 0);
  const late = estimateTolerance({ last: { kind: "lsd", amount: 200 }, planned: { kind: "lsd", amount: 100 }, days: 30 }, constants);
  assert.deepEqual([late.needed.low, late.feelsLike.high, late.daysToBaseline], [100, 100, 0]);
});

test("the same day never divides towards infinity", () => {
  assert.equal(toleranceFactor(0, constants), toleranceFactor(1, constants));
  assert.ok(Number.isFinite(toleranceFactor(0, constants)));
});

test("a felt dose is never negative, and bad input gives no estimate", () => {
  const heavy = estimateTolerance({ last: { kind: "lsd", amount: 400 }, planned: { kind: "lsd", amount: 50 }, days: 1 }, constants);
  assert.equal(heavy.feelsLike.low, 0);
  for (const input of [
    { last: { kind: "lsd", amount: 0 }, planned: { kind: "lsd", amount: 100 }, days: 2 },
    { last: { kind: "lsd", amount: 100 }, planned: { kind: "lsd", amount: Number.NaN }, days: 2 },
    { last: { kind: "lsd", amount: 100 }, planned: { kind: "lsd", amount: 100 }, days: -1 },
  ]) {
    assert.equal(estimateTolerance(input, constants), undefined);
  }
});

test("cross-tolerance goes through LSD equivalents, and mushrooms give a range", () => {
  const cross = estimateTolerance(
    { last: { kind: "lsd", amount: 100 }, planned: { kind: "psilocybin", amount: 20 }, days: 3 },
    constants,
  );
  const same = estimateTolerance(
    { last: { kind: "psilocybin", amount: 20 }, planned: { kind: "psilocybin", amount: 20 }, days: 3 },
    constants,
  );
  // 100 µg LSD ≈ 20 mg psilocybin, so both come out alike.
  assert.ok(Math.abs(cross.needed.low - same.needed.low) < 1e-9);
  assert.equal(cross.converted, true);
  const shrooms = estimateTolerance(
    { last: { kind: "mushrooms", amount: 2 }, planned: { kind: "lsd", amount: 100 }, days: 3 },
    constants,
  );
  assert.ok(shrooms.extra.low < shrooms.extra.high);
  assert.ok(shrooms.feelsLike.low <= shrooms.feelsLike.high);
});

test("amounts round to what can be measured", () => {
  assert.equal(roundAmount("lsd", 177.6), 180);
  assert.equal(roundAmount("psilocybin", 21.4), 21);
  assert.equal(roundAmount("mushrooms", 1.26), 1.3);
});

/* ---------- Powder ---------- */

test("a scale check gives the offset and what it does to a dose", () => {
  const check = checkScale(7.5, 7.53);
  assert.ok(Math.abs(check.offsetMg - 30) < 1e-6);
  assert.ok(Math.abs(check.percent - 0.4) < 1e-6);
  assert.deepEqual(doseBounds(20, 30), { low: 0, high: 50 }, "a 20 mg dose on that scale could be anything to 50 mg");
  assert.deepEqual(doseBounds(100, -30), { low: 70, high: 130 });
  assert.equal(checkScale(0, 7.5), undefined);
  assert.equal(checkScale(7.5, Number.NaN), undefined);
});

test("volumetric dosing: mg per ml, then ml for a dose", () => {
  assert.equal(concentration(100, 10), 10);
  assert.equal(volumeFor(15, 10), 1.5);
  assert.equal(concentration(100, 0), undefined);
  assert.equal(volumeFor(15, 0), undefined);
  assert.equal(volumeFor(0, 10), undefined);
});

test("the same weight looks larger when the powder is fluffier", () => {
  const dense = discDiameterMm(100, 0.76, 1);
  const fluffy = discDiameterMm(100, 0.09, 1);
  assert.ok(fluffy > dense * 2.5);
  // 100 mg at 1 g/cm³ and 1 mm high is 100 mm³: a disc of 11.28 mm.
  assert.ok(Math.abs(discDiameterMm(100, 1, 1) - 11.2838) < 1e-3);
  assert.equal(discDiameterMm(0, 1, 1), 0);
});

/* ---------- Buddy card ---------- */

const card = {
  made: NOW,
  name: "Sam",
  message: "At the lake stage",
  entries: [
    { substance: "lsd", at: NOW - 2 * HOUR, amount: 100, unit: "µg" },
    { substance: "ghb/gbl", at: NOW - HOUR },
  ],
};

test("a buddy card survives the trip through a link", () => {
  const payload = encodeBuddy(card);
  assert.match(payload, /^[A-Za-z0-9_-]+$/, "safe in a URL fragment");
  const result = decodeBuddy(payload, NOW + HOUR);
  assert.equal(result.status, "ok");
  assert.equal(result.card.name, "Sam");
  assert.deepEqual(result.card.entries.map((entry) => entry.substance), ["lsd", "ghb/gbl"]);
  assert.equal(result.card.entries[0].amount, 100);
  // Times travel to the minute.
  assert.ok(Math.abs(result.card.entries[0].at - card.entries[0].at) < 60_000);
});

test("a buddy card expires after a day and junk is refused", () => {
  const payload = encodeBuddy(card);
  assert.equal(decodeBuddy(payload, NOW + BUDDY_TTL_MS + 60_000).status, "expired");
  assert.equal(decodeBuddy("not-a-card", NOW).status, "invalid");
  assert.equal(decodeBuddy("", NOW).status, "invalid");
  assert.equal(decodeBuddy("A".repeat(BUDDY_MAX_PAYLOAD + 1), NOW).status, "invalid");
  const html = encodeBuddy({ ...card, name: "<img src=x>", entries: [{ substance: "<b>", at: NOW }] });
  assert.notEqual(decodeBuddy(html, NOW).status, "ok", "an entry with a made-up substance is not shown");
});

test("a full buddy card still fits a scannable QR code", () => {
  const full = {
    made: NOW,
    name: "N".repeat(40),
    message: "M".repeat(300),
    entries: Array.from({ length: 12 }, (_, index) => ({ substance: "amphetamines", at: NOW - index * HOUR, amount: 123.5, unit: "mg" })),
  };
  const payload = encodeBuddy(full);
  assert.ok(payload.length <= BUDDY_MAX_PAYLOAD, `payload is ${payload.length} characters`);
  const result = decodeBuddy(payload, NOW);
  assert.equal(result.status, "ok");
  assert.equal(result.card.entries.length, BUDDY_MAX_ENTRIES);
});

test("the payload is read from the address fragment only", () => {
  assert.equal(buddyPayload("#b=abc"), "abc");
  assert.equal(buddyPayload("#other"), undefined);
  assert.equal(buddyPayload(""), undefined);
});

/* ---------- Market ---------- */

test("the headline figure prefers the mean, then typical, median, mode", () => {
  assert.deepEqual(mainStat({ median: 9, mean: 10 }), { kind: "mean", value: 10 });
  assert.deepEqual(mainStat({ mode: 8, typical: 9 }), { kind: "typical", value: 9 });
  assert.deepEqual(mainStat({ min: 1, max: 2 }), undefined);
  assert.deepEqual(statRange({ min: 1, max: 2, mean: 1.5 }), { min: 1, max: 2 });
  assert.equal(statRange({ mean: 1.5 }), undefined);
});

test("money and purity are written the local way", () => {
  assert.match(formatMoney(89.1, "CHF", "en-CH"), /89\.10/);
  assert.match(formatMoney(120, "EUR", "de-DE"), /120/);
  assert.equal(formatPurity(174, "mg/tablet", "en"), "174 mg");
  assert.equal(formatPurity(86.4, "%", "en"), "86 %");
});

test("dose progress guards non-positive durations", () => {
  assert.equal(progress(NOW - HOUR, { onset: 0, peakEnd: 0, end: 0, endMax: 0 }, NOW), 1);
});

test("tolerance rejects overflow inputs and powder guards non-finite values", () => {
  assert.equal(
    estimateTolerance({ last: { kind: "lsd", amount: 1e6 }, planned: { kind: "lsd", amount: 100 }, days: 2 }, constants),
    undefined,
  );
  assert.equal(concentration(Number.POSITIVE_INFINITY, 10), undefined);
  assert.equal(volumeFor(10, Number.NaN), undefined);
});

test("buddy card preserves optional route while reading older cards without it", () => {
  const withRoutes = encodeBuddy({
    made: NOW,
    entries: [
      { substance: "mdma", at: NOW - HOUR, amount: 100, unit: "mg", route: "oral" },
      { substance: "ketamine", at: NOW - HOUR / 2, route: "insufflated" },
    ],
  });
  const decoded = decodeBuddy(withRoutes, NOW + 60_000);
  assert.equal(decoded.status, "ok");
  assert.equal(decoded.card.entries[0].route, "oral");
  assert.equal(decoded.card.entries[1].route, "insufflated");
  assert.equal(decoded.card.entries[1].amount, undefined);
});

test("market displayStat handles range-only and max-only rows and money ranges keep cents aligned", () => {
  assert.deepEqual(displayStat({ min: 5, max: 10 }), { mode: "range", min: 5, max: 10 });
  assert.deepEqual(displayStat({ max: 16.22 }), { mode: "max", max: 16.22 });
  assert.equal(displayStat({}), undefined);
  assert.match(formatMoneyRange(5.41, 10, "EUR", "en-IE"), /5\.41.*10\.00/);
});

/* ---------- Mushrooms ---------- */

const mushroomConstants = JSON.parse(readFileSync(new URL("../../shared/data/tools.json", import.meta.url), "utf8")).mushrooms;

test("fresh and dried weights invert cleanly at typical 10:1 water ratio", () => {
  const dried = freshToDried(20, mushroomConstants.dryFraction);
  assert.ok(dried);
  assert.ok(Math.abs(dried.typical - 2) < 1e-9);
  assert.ok(dried.low < dried.typical && dried.typical < dried.high);

  const fresh = driedToFresh(2, mushroomConstants.dryFraction);
  assert.ok(fresh);
  assert.ok(Math.abs(fresh.typical - 20) < 1e-9);
  assert.ok(fresh.low < fresh.typical && fresh.typical < fresh.high);

  assert.equal(freshToDried(0, mushroomConstants.dryFraction), undefined);
  assert.equal(driedToFresh(-1, mushroomConstants.dryFraction), undefined);
});

test("psilocybin and cubensis equivalents scale with strain potency", () => {
  const cubensis = mushroomConstants.strains.find((s) => s.id === "cubensis");
  const ape = mushroomConstants.strains.find((s) => s.id === "ape");
  const enigma = mushroomConstants.strains.find((s) => s.id === "enigma");

  const baseEq = psilocybinEquivalent(2, cubensis);
  assert.deepEqual(baseEq, { psilocybinMg: { low: 12, high: 20 }, cubensisEquivG: { low: 2, high: 2 } });

  const apeEq = psilocybinEquivalent(2, ape);
  assert.deepEqual(apeEq, { psilocybinMg: { low: 22, high: 40 }, cubensisEquivG: { low: 3, high: 5 } });

  const enigmaEq = psilocybinEquivalent(1.5, enigma);
  assert.deepEqual(enigmaEq, { psilocybinMg: { low: 15, high: 37.5 }, cubensisEquivG: { low: 2.25, high: 4.5 } });

  assert.equal(psilocybinEquivalent(0, cubensis), undefined);
});

test("mushroom dose bands use the Mushrooms card levels", () => {
  const levels = { light: [0.5, 1.5], common: [1.5, 3.5], strong: [3.5, null] };
  assert.deepEqual(mushroomDoseBands(0.2, 0.3, levels), { low: "below", high: "below" });
  assert.deepEqual(mushroomDoseBands(1, 1.2, levels), { low: "light", high: "light" });
  assert.deepEqual(mushroomDoseBands(2, 3, levels), { low: "common", high: "common" });
  assert.deepEqual(mushroomDoseBands(3, 5, levels), { low: "common", high: "strong" });
});
