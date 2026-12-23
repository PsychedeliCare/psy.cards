import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";
import { getPublishedNativeDataPack } from "../src/data/native-datapack.ts";
import { buildStorePublicationSnapshot } from "../src/data/store-publication.ts";

test("OTA native DataPack publisher emits schema v2 and valid SHA-256 checksums for every file", () => {
  const { manifest, entries } = getPublishedNativeDataPack();
  assert.equal(manifest.version, 2);
  assert.equal(manifest.contentHash.length, 64);
  assert.equal(entries.length, 51); // 3 shared + 8 locales * 6 files
  assert.equal(Object.keys(manifest.files).length, 51);

  for (const entry of entries) {
    const computed = crypto.createHash("sha256").update(entry.rawJson, "utf8").digest("hex");
    assert.equal(computed, entry.sha256, `SHA-256 mismatch on ${entry.logicalPath}`);
    assert.equal(manifest.files[entry.logicalPath]?.sha256, entry.sha256);
    assert.match(entry.url, /^\/datapack\/files\/[a-z0-9_-]+\.[a-f0-9]{8}\.json$/);
  }
});

test("Store Publication Studio passes all readiness gates and enforces Apple & Google character limits", () => {
  const snap = buildStorePublicationSnapshot();

  for (const gate of snap.gates) {
    assert.equal(gate.status, "pass", `Readiness gate failed: ${gate.id} (${gate.detail})`);
  }

  for (const loc of ["en", "fr", "de", "it", "es", "pt", "pl"]) {
    const apple = snap.appleListings[loc];
    assert.ok(apple.name.length <= 30, `Apple name (${loc}) > 30: ${apple.name.length}`);
    assert.ok(apple.subtitle.length <= 30, `Apple subtitle (${loc}) > 30: ${apple.subtitle.length}`);
    assert.ok(apple.promotionalText.length <= 170, `Apple promo (${loc}) > 170: ${apple.promotionalText.length}`);
    assert.ok(apple.keywords.length <= 100, `Apple keywords (${loc}) > 100: ${apple.keywords.length}`);
    assert.ok(apple.description.length <= 4000, `Apple description (${loc}) > 4000`);
    assert.ok(apple.whatsNew.length <= 4000, `Apple whatsNew (${loc}) > 4000`);
    assert.ok(!/street price|pihkal|tihkal/i.test(apple.description), `Apple description (${loc}) must not advertise stripped modules`);

    const google = snap.googleListings[loc];
    assert.ok(google.title.length <= 30, `Google title (${loc}) > 30: ${google.title.length}`);
    assert.ok(google.shortDescription.length <= 80, `Google shortDesc (${loc}) > 80: ${google.shortDescription.length}`);
    assert.ok(google.fullDescription.length <= 4000, `Google fullDesc (${loc}) > 4000`);
    assert.ok(google.releaseNotes.length <= 500, `Google releaseNotes (${loc}) > 500: ${google.releaseNotes.length}`);
  }

  assert.match(snap.googlePlayDataSafetyCsv, /PSL_DATA_COLLECTION_COLLECTS_PERSONAL_DATA/);
  assert.match(snap.appleReviewNotes, /Guideline 1\.4\.1/);
  assert.equal(snap.slides.length, 6);
});
