import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import SunCalc from "suncalc";
import { clockTicks, skyGradient, sunEvents } from "../src/lib/daylight.ts";
import { buildEffectTimeline } from "../src/lib/effect-curve.ts";
import { formatApproxHours, formatTimingRange } from "../src/lib/format-timing.ts";

const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const HOUR = 3_600_000;
const altitudeAt = (lat, lng) => (time) => (SunCalc.getPosition(new Date(time), lat, lng).altitude * 180) / Math.PI;

test("the timeline keeps real time and says when after-effects go on", () => {
  const mdma = buildEffectTimeline({
    onset: { value: "20–70", unit: "minutes" },
    duration: { value: "3–5", unit: "hours" },
    after: { value: "1–72", unit: "hours" },
  });
  assert.equal(mdma.onset.min, 20 / 60);
  assert.equal(mdma.afterEnd, 77);
  assert.ok(mdma.continues);
  assert.ok(mdma.span >= 5 && mdma.span < 10, "72 h of after-effects don't squash the chart");
  assert.equal(mdma.phases[0].start, 0);
  assert.equal(mdma.phases.at(-1).end, 100);
  for (const bar of mdma.bars) assert.ok(bar.height > 0 && bar.height <= 1);

  const short = buildEffectTimeline({ duration: { value: "1–1.5", unit: "hours" } });
  assert.equal(short.continues, false);
  assert.equal(short.span, 1.5);
  assert.equal(buildEffectTimeline({}), undefined);
});

test("durations are short, localized and never in the wrong unit", () => {
  assert.deepEqual(formatTimingRange({ value: "5–15", unit: "seconds" }, "en"), { value: "5–15", unit: "s" });
  assert.deepEqual(formatTimingRange({ value: "60–180", unit: "minutes" }, "en"), { value: "1–3", unit: "h" });
  assert.deepEqual(formatTimingRange({ value: "45–90", unit: "minutes" }, "en"), { value: "45–90", unit: "min" });
  assert.deepEqual(formatTimingRange({ value: "7.5–20", unit: "minutes" }, "fr"), { value: "7,5–20", unit: "min" });
  assert.deepEqual(formatApproxHours(1.27, "en"), { value: "1.5", unit: "h" });
  assert.deepEqual(formatApproxHours(50 / 3600, "en"), { value: "50", unit: "s" });
});

test("sunrise and sunset match an almanac", () => {
  // Zurich, 21 June 2026: sunrise about 05:29, sunset about 21:26 (UTC+2).
  const start = Date.UTC(2026, 5, 21, 0);
  const events = sunEvents(start, start + 24 * HOUR, altitudeAt(47.4, 8.5));
  assert.deepEqual(events.map((event) => event.type), ["sunrise", "sunset"]);
  assert.ok(Math.abs(events[0].time - Date.UTC(2026, 5, 21, 3, 29)) < 5 * 60_000);
  assert.ok(Math.abs(events[1].time - Date.UTC(2026, 5, 21, 19, 26)) < 5 * 60_000);
  // Tromsø has neither in midsummer.
  assert.deepEqual(sunEvents(start, start + 24 * HOUR, altitudeAt(69.6, 19)), []);
  assert.match(skyGradient(start, start + HOUR, altitudeAt(47.4, 8.5)), /^linear-gradient\(90deg, rgb\(/);
});

test("time marks fall on round local times and fit the chart", () => {
  const start = Date.UTC(2026, 11, 17, 21, 7);
  const ticks = clockTicks(start, start + 7.2 * HOUR, 5.5 * HOUR, 8);
  assert.ok(ticks.length > 2 && ticks.length <= 8);
  for (const tick of ticks) {
    assert.ok(tick >= start && tick <= start + 7.2 * HOUR);
    assert.equal((tick + 5.5 * HOUR) % HOUR, 0);
  }
});

test("neuroplasticity entries are sourced and translated", () => {
  const { sources, substances, reviewSource } = readJson("../../shared/data/neuroplasticity.json");
  assert.ok(sources[reviewSource]);
  for (const source of Object.values(sources)) assert.match(source.url, /^https:\/\/doi\.org\/10\./);
  for (const locale of ["en", "fr", "de", "it", "es", "pt", "pl", "ga"]) {
    const texts = readJson(`../../shared/i18n/content/${locale}/neuroplasticity.json`);
    assert.deepEqual(Object.keys(texts).sort(), Object.keys(substances).sort(), locale);
    for (const [key, entry] of Object.entries(substances)) {
      assert.equal(texts[key].length, entry.findings.length, `${locale} ${key}`);
      for (const { source } of entry.findings) assert.ok(sources[source], `${key}: ${source}`);
      if (entry.window?.closedByDays) assert.ok(entry.window.closedByDays > entry.window.openDays);
    }
  }
});
