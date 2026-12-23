#!/usr/bin/env node
/**
 * Compares every translation in packages/shared/i18n with its English file.
 *
 * Fails on: missing files or strings, strings English no longer has, English
 * that changed since the translation (`_source`), prose left in English,
 * lost `{placeholders}` and translation-service error messages saved as text.
 * Numbers that differ and identical short strings are only reported: both can
 * be right. It says nothing about the quality of a translation.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const TARGET_LOCALES = ["fr", "de", "it", "es", "pt", "pl", "ga"];

const I18N_DIR = fileURLToPath(new URL("../../shared/i18n/", import.meta.url));
const SERVICE_ERROR = /QUERY LENGTH LIMIT|MYMEMORY WARNING|INVALID (TARGET|SOURCE) LANGUAGE/i;
/** Below this, identical text is usually a name or an abbreviation. */
const PROSE_LENGTH = 25;
/** Presentation tokens that only the English files carry. */
const NOT_TEXT = new Set(["icon"]);

function englishFiles(dir, base = dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return englishFiles(full, base);
    const relative = path.relative(base, full).split(path.sep).join("/");
    return /(^|\/)en(\/.*)?\.json$/.test(relative) ? [relative] : [];
  });
}

const localeFile = (file, locale) => file.replace(/(^|\/)en(?=\/|\.json$)/, `$1${locale}`);

/** `path → { text, source? }`; a `{ _source, text }` pair is one string. */
function units(node, at = "", out = new Map()) {
  if (typeof node === "string") out.set(at, { text: node });
  else if (node && typeof node === "object") {
    if (typeof node.text === "string" && typeof node._source === "string") {
      out.set(at, { text: node.text, source: node._source });
    } else {
      for (const [key, value] of Object.entries(node)) {
        if (!NOT_TEXT.has(key)) units(value, at ? `${at}.${key}` : key, out);
      }
    }
  }
  return out;
}

const placeholders = (text) => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort().join();
const numbers = (text) => (text.match(/\d+(?:[.,]\d+)?/g) ?? []).map((n) => n.replace(",", ".")).sort().join();

export function checkI18n(dir = I18N_DIR, locales = TARGET_LOCALES) {
  const read = (file) => units(JSON.parse(fs.readFileSync(path.join(dir, file), "utf8")));
  const files = englishFiles(dir);
  const results = locales.map((locale) => {
    const result = { locale, total: 0, errors: [], warnings: [] };
    for (const file of files) {
      const english = read(file);
      result.total += english.size;
      const target = localeFile(file, locale);
      if (!fs.existsSync(path.join(dir, target))) {
        result.errors.push(`${target}: missing file (${english.size} strings)`);
        continue;
      }
      const translated = read(target);
      const error = (key, problem) => result.errors.push(`${target} › ${key}: ${problem}`);
      const warn = (key, problem) => result.warnings.push(`${target} › ${key}: ${problem}`);

      for (const [key, { text: en }] of english) {
        const unit = translated.get(key);
        if (!unit || (!unit.text.trim() && en.trim())) {
          error(key, "missing");
          continue;
        }
        if (SERVICE_ERROR.test(unit.text)) error(key, "translation service error saved as text");
        else if (unit.text === en && en.length > PROSE_LENGTH) {
          // Only `_source` pairs are always prose; other files also hold titles, names and links.
          if (unit.source !== undefined) error(key, "still in English");
          else warn(key, "same as English");
        }
        if (unit.source !== undefined && unit.source !== en) error(key, "English changed since this translation");
        if (placeholders(unit.text) !== placeholders(en)) error(key, "placeholders differ");
        else if (numbers(unit.text) !== numbers(en)) warn(key, "numbers differ");
      }
      for (const key of translated.keys()) if (!english.has(key)) error(key, "not in English");
    }
    return result;
  });
  return { files: files.length, results };
}

function main() {
  const verbose = process.argv.includes("--verbose");
  const { files, results } = checkI18n();
  if (!files || results.some(({ total }) => !total)) {
    console.error(`No English strings found in ${I18N_DIR}`);
    process.exit(1);
  }
  let failed = false;
  for (const { locale, total, errors, warnings } of results) {
    console.log(`${locale}: ${total} strings in ${files} files, ${errors.length} errors, ${warnings.length} to look at`);
    for (const line of errors) console.error(`  ERROR ${line}`);
    if (verbose) for (const line of warnings) console.log(`  look  ${line}`);
    if (errors.length) failed = true;
  }
  if (!verbose) console.log("Use --verbose to list what to look at.");
  if (failed) process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
