/**
 * Writes src/data/timezone-coords.json: [latitude, longitude] of the city each
 * IANA time zone is named after. Source: the public-domain tz database that
 * ships with the operating system (zone.tab and the aliases in tzdata.zi).
 *
 *   node scripts/build-timezone-coords.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";

const ZONEINFO = "/usr/share/zoneinfo";
const coords = {};

/** "+4723+00832" or "+404251-0740023" → decimal degrees. */
function parseIso6709(value) {
  const [, lat, lng] = value.match(/^([+-]\d+)([+-]\d+)$/);
  const degrees = (text, width) => {
    const sign = text[0] === "-" ? -1 : 1;
    const digits = text.slice(1);
    const d = Number(digits.slice(0, width));
    const m = Number(digits.slice(width, width + 2));
    const s = Number(digits.slice(width + 2) || 0);
    return Math.round(sign * (d + m / 60 + s / 3600) * 10) / 10;
  };
  return [degrees(lat, 2), degrees(lng, 3)];
}

for (const line of readFileSync(`${ZONEINFO}/zone.tab`, "utf8").split("\n")) {
  if (!line || line.startsWith("#")) continue;
  const [, position, zone] = line.split("\t");
  coords[zone] = parseIso6709(position);
}

// Browsers still report old names ("Asia/Calcutta", "Europe/Kiev").
for (const line of readFileSync(`${ZONEINFO}/tzdata.zi`, "utf8").split("\n")) {
  const [kind, target, alias] = line.split(" ");
  if (kind === "L" && alias.includes("/") && !alias.startsWith("Etc/") && coords[target]) {
    coords[alias] ??= coords[target];
  }
}

const body = Object.keys(coords)
  .sort()
  .map((zone) => `  ${JSON.stringify(zone)}: ${JSON.stringify(coords[zone])}`)
  .join(",\n");
writeFileSync(new URL("../src/data/timezone-coords.json", import.meta.url), `{\n${body}\n}\n`);
console.log(`${Object.keys(coords).length} time zones`);
