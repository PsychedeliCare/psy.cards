/**
 * Gives the build in dist/ an id, derived from its content so that a rebuild
 * of the same site keeps the same one. Writes it to /version.json, into every
 * page (`<meta name="psy-build">`) and into the service worker; pages compare
 * the two to notice that they are outdated (src/lib/page-version.ts).
 *
 * Usage: node scripts/stamp-build.mjs [distDir]
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const PLACEHOLDER = "__PSY_BUILD__";
const dist = path.resolve(process.argv[2] ?? new URL("../dist", import.meta.url).pathname);

const files = fs
  .readdirSync(dist, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => path.join(entry.parentPath, entry.name))
  .sort();

const hash = createHash("sha256");
for (const file of files) {
  hash.update(path.relative(dist, file)).update("\0").update(fs.readFileSync(file));
}
const build = hash.digest("hex").slice(0, 12);

let stamped = 0;
for (const file of files) {
  if (!file.endsWith(".html") && file !== path.join(dist, "sw.js")) continue;
  const text = fs.readFileSync(file, "utf8");
  if (!text.includes(PLACEHOLDER)) continue;
  fs.writeFileSync(file, text.replaceAll(PLACEHOLDER, build));
  stamped += 1;
}
fs.writeFileSync(path.join(dist, "version.json"), `${JSON.stringify({ build })}\n`);
console.log(`stamp-build: ${build} in ${stamped} files`);
