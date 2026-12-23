import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { spreadLabels } from "../src/lib/label-layout.ts";
import { buildEffectCurve } from "../src/lib/effect-curve.ts";
import {
  bacPerUnit,
  caffeineSingleDoseMg,
  lighterThanPct,
  perKgToMg,
  unitsToLimit,
  upperLimitMg,
} from "../src/lib/personal-dose.ts";
import { sortCategoryStack } from "../src/lib/category-stack-order.ts";

const shared = new URL("../../shared/", import.meta.url);
const readJson = (path) => JSON.parse(readFileSync(new URL(path, shared), "utf8"));

test("dose-scale labels never overlap and stay on the axis", () => {
  // Ketamine-like scale: a narrow threshold range next to wider ones.
  const placed = spreadLabels(
    [
      { pos: 3, width: 22, priority: 0 },
      { pos: 14, width: 12 },
      { pos: 35, width: 16, priority: 3 },
      { pos: 60, width: 15 },
      { pos: 85, width: 14 },
    ],
    2
  );
  const widths = [22, 12, 16, 15, 14];
  const boxes = placed
    .map(({ index, x }) => ({ left: x - widths[index] / 2, right: x + widths[index] / 2 }))
    .sort((a, b) => a.left - b.left);
  for (const box of boxes) {
    assert.ok(box.left >= -0.01 && box.right <= 100.01, "label stays within the axis");
  }
  for (let i = 1; i < boxes.length; i++) {
    assert.ok(boxes[i].left >= boxes[i - 1].right + 1.99, "labels keep their gap");
  }
});

test("lowest-priority labels are dropped when they cannot all fit", () => {
  const placed = spreadLabels(
    [
      { pos: 10, width: 40, priority: 0 },
      { pos: 50, width: 40, priority: 3 },
      { pos: 90, width: 40, priority: 1 },
    ],
    2
  );
  assert.deepEqual(placed.map((label) => label.index).sort(), [1, 2]);
});

test("personal dose maths matches the published guidelines", () => {
  // Saferparty: 80 kg man × 1.5 = 120 mg; 60 kg woman × 1.3 = 78 mg.
  assert.equal(upperLimitMg(80, 1.5), 120);
  assert.equal(upperLimitMg(60, 1.3), 78);
  // Widmark: 8 g per UK unit, 70 kg man (r = 0.68) ≈ 0.17 ‰ per unit.
  const perUnit = bacPerUnit(8, 70, 0.68);
  assert.ok(Math.abs(perUnit - 0.168) < 0.001);
  assert.equal(unitsToLimit(0.5, perUnit), 2.5);
  // EFSA: ~3 mg/kg single dose, capped at 200 mg.
  assert.equal(caffeineSingleDoseMg(55, 3, 200), 165);
  assert.equal(caffeineSingleDoseMg(90, 3, 200), 200);
  // DXM mg/kg conversions round to readable amounts.
  assert.equal(perKgToMg(2.5, 70), 175);
  assert.equal(perKgToMg(7.5, 70), 525);
  assert.equal(lighterThanPct(68, 55), 19);
  assert.equal(lighterThanPct(68, 80), 0);
});

test("every card substance has data, sourced numbers and complete English content", () => {
  const data = readJson("data/harm-reduction.json");
  const content = readJson("i18n/content/en/harm-reduction.json");
  const config = JSON.parse(readFileSync(new URL("../../combogen/config.json", shared), "utf8"));
  const labels = JSON.parse(readFileSync(new URL("../../drugs/translations/en.json", shared), "utf8")).drugs;
  const labelToKey = Object.fromEntries(Object.entries(labels).map(([key, label]) => [label, key]));
  const keys = config.tableOrder.flat().map((label) => labelToKey[label] ?? label.toLowerCase());

  for (const key of keys) {
    const entry = data.substances[key];
    assert.ok(entry, `${key}: missing data`);
    assert.ok(entry.dependence.level >= 1 && entry.dependence.level <= 5, `${key}: dependence level`);
    if (entry.margin) assert.ok(data.sources[entry.margin.source], `${key}: unknown margin source`);
    if (entry.personal?.source) assert.ok(data.sources[entry.personal.source], `${key}: unknown personal source`);
    const text = content[key];
    assert.ok(text?.spacing && text?.overdose && text?.risks?.length === 3, `${key}: incomplete content`);
  }
});

test("translations mirror the English structure", () => {
  const en = readJson("i18n/content/en/harm-reduction.json");
  for (const locale of ["fr", "de", "it", "es", "pt", "pl", "ga"]) {
    const translated = readJson(`i18n/content/${locale}/harm-reduction.json`);
    for (const [key, entry] of Object.entries(en)) {
      const other = translated[key];
      assert.ok(other, `${locale}/${key}: missing`);
      assert.equal(other.risks.length, entry.risks.length, `${locale}/${key}: risks`);
      assert.equal(other.overdose.actions.length, entry.overdose.actions.length, `${locale}/${key}: actions`);
    }
  }
});

test("effects curve rises, peaks, falls and compresses long after-effects", () => {
  const curve = buildEffectCurve({
    onset: { value: "20–70", unit: "minutes" },
    duration: { value: "3–5", unit: "hours" },
    after: { value: "1–72", unit: "hours" },
  });
  assert.ok(curve);
  const phases = curve.phases.map((phase) => phase.phase);
  assert.deepEqual(phases, ["onset", "peak", "comedown", "after"]);
  const heights = curve.bars.map((bar) => bar.height);
  const peak = Math.max(...heights);
  assert.ok(heights[0] < peak && heights.at(-1) < peak, "starts and ends below the peak");
  // A 36 h tail must not squash the 4 h experience: it gets a fixed slice.
  const after = curve.phases.find((phase) => phase.phase === "after");
  assert.ok(after.end - after.start < 25);
  assert.equal(buildEffectCurve({ onset: { value: "1", unit: "hours" } }), undefined, "no duration, no curve");
});

test("category stacks lead with common substances across all locales", () => {
  for (const locale of ["en", "fr", "de", "it", "es", "pt", "pl", "ga"]) {
    const pack = readJson(`../ios/PsyCards/Resources/DataPack/${locale}/substances.json`);
    const byGroup = (group) =>
      sortCategoryStack(
        pack.substances
          .filter((s) => s.group === group)
          .map((s) => ({
            key: s.key,
            group: s.group,
            displayName: s.prettyName,
            unreviewed: s.origin === "extension" && !s.peerReviewed,
          })),
        locale
      ).map((s) => s.key);

    assert.deepEqual(byGroup("psychedelic").slice(0, 3), ["lsd", "mushrooms", "2c-x"], `${locale} psychedelics`);
    assert.equal(byGroup("dissociative")[0], "ketamine", `${locale} dissociatives`);
    assert.equal(byGroup("stimulant")[0], "amphetamines", `${locale} stimulants`);
    assert.equal(byGroup("empathogen")[0], "mdma", `${locale} empathogens`);
    assert.equal(byGroup("depressant")[0], "alcohol", `${locale} depressants`);
    assert.equal(byGroup("opioid")[0], "opioids", `${locale} opioids`);
    assert.equal(byGroup("cannabinoid")[0], "cannabis", `${locale} cannabinoids`);
    assert.equal(byGroup("antidepressant")[0], "ssris", `${locale} antidepressants`);
  }
});

test("aftercare items resolve verified peer-reviewed citations across all locales and all 8 new cards", () => {
  const aftercare = readJson("data/aftercare.json");
  const locales = ["en", "fr", "de", "it", "es", "pt", "pl", "ga"];
  const localeCopy = Object.fromEntries(locales.map((l) => [l, readJson(`i18n/content/${l}/aftercare.json`)]));

  // Verify every active item has valid sources and translations in all locales.
  for (const [itemId, meta] of Object.entries(aftercare.items)) {
    assert.ok(Array.isArray(meta.sourceIds) && meta.sourceIds.length > 0, `${itemId}: missing sourceIds`);
    for (const srcId of meta.sourceIds) {
      const src = aftercare.sources[srcId];
      assert.ok(src, `${itemId}: unknown source ${srcId}`);
      assert.match(src.url, /^https:\/\/(doi\.org|pubmed\.ncbi\.nlm\.nih\.gov|www\.ncbi\.nlm\.nih\.gov)\//, `${srcId}: expected peer-reviewed DOI/PubMed URL`);
    }
    for (const locale of locales) {
      const copy = localeCopy[locale][itemId];
      assert.ok(copy?.title && copy?.text, `${locale}/${itemId}: missing title or text`);
    }
  }

  // Verify key user-requested aftercare entries on cards and datapack source registration.
  assert.ok(aftercare.substances.ketamine.includes("ketamine-bladder-egcg"));
  assert.ok(aftercare.substances.ketamine.includes("intranasal-rinse"));
  assert.ok(aftercare.substances.mdma.includes("mdma-5htp"));
  assert.ok(aftercare.substances.mdma.includes("magnesium-bruxism"));
  assert.ok(aftercare.substances.mdma.includes("mdma-antioxidants"));
  assert.ok(aftercare.substances.nitrous.includes("nitrous-b12"));

  for (const locale of locales) {
    const cardsPack = readJson(`../ios/PsyCards/Resources/DataPack/${locale}/cards.json`);
    const ket = cardsPack.cards.ketamine;
    assert.ok(ket.aftercare?.length >= 2, `${locale} ketamine aftercare`);
    assert.ok(ket.sources.some((s) => s.id === "jang2015"), `${locale} ketamine registers jang2015 in card.sources`);
    const mdma = cardsPack.cards.mdma;
    assert.ok(mdma.aftercare?.length >= 3, `${locale} mdma aftercare`);
    assert.ok(mdma.sources.some((s) => s.id === "silins2007"), `${locale} mdma registers silins2007 in card.sources`);
  }

  // Verify all 8 newly added cards (6 matrix extensions + 2 special cards) resolve cleanly in aftercare.json + DataPack.
  for (const newKey of ["ibogaine", "pregabalin", "kanna", "kava", "pcp", "methylphenidate", "tusi", "kambo"]) {
    const ids = aftercare.substances[newKey];
    assert.ok(Array.isArray(ids) && ids.length > 0, `${newKey}: active aftercare itemIds`);
    for (const itemId of ids) {
      assert.ok(aftercare.items[itemId], `${newKey}: item ${itemId} exists`);
    }
    for (const locale of locales) {
      const cardsPack = readJson(`../ios/PsyCards/Resources/DataPack/${locale}/cards.json`);
      assert.ok((cardsPack.cards[newKey]?.aftercare?.length ?? 0) >= 1, `${locale} ${newKey} datapack aftercare`);
    }
  }
});
