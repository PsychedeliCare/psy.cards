/** The check once passed after reading no files; each problem must be caught. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { checkI18n } from "./i18n-check.mjs";

const NOTE = "Both substances raise the heart rate considerably.";
const pair = (text, source = NOTE) => ({ _source: source, text });

function errorsFor(t, french, english = { "a|b": pair(NOTE) }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "i18n-check-"));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  for (const [locale, data] of Object.entries({ en: english, fr: french })) {
    if (!data) continue;
    fs.mkdirSync(path.join(dir, "content", locale), { recursive: true });
    fs.writeFileSync(path.join(dir, "content", locale, "notes.json"), JSON.stringify(data));
  }
  return checkI18n(dir, ["fr"]).results[0].errors.join("\n");
}

test("reads the real translations", () => {
  const { files, results } = checkI18n();
  assert.ok(files > 50);
  for (const { total } of results) assert.ok(total > 5000);
});

test("accepts a translated note", (t) => {
  assert.equal(errorsFor(t, { "a|b": pair("Les deux substances accélèrent le cœur.") }), "");
});

for (const [name, french, expected] of [
  ["missing file", null, /missing file/],
  ["missing string", {}, /missing/],
  ["untranslated note", { "a|b": pair(NOTE) }, /still in English/],
  ["service error", { "a|b": pair("QUERY LENGTH LIMIT EXCEEDED. MAX ALLOWED QUERY : 500 CHARS") }, /service error/],
  ["changed English", { "a|b": pair("Traduction", "Older English.") }, /English changed/],
  ["leftover string", { "a|b": pair("Traduction"), "a|c": pair("Traduction") }, /not in English/],
]) {
  test(`reports: ${name}`, (t) => assert.match(errorsFor(t, french), expected));
}

test("reports a lost placeholder", (t) => {
  assert.match(errorsFor(t, { hello: "Bonjour" }, { hello: "Hello {name}" }), /placeholders differ/);
});
