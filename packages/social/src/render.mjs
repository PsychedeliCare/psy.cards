/** Composition to frames (Hyperframes) to HDR video. */
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { PACKAGE } from "./config.mjs";
import { encodeHdr } from "./hdr.mjs";

export async function renderVideo({ directory, output, seconds }, fps) {
  const frames = `${directory}-frames`;
  rmSync(frames, { recursive: true, force: true });
  mkdirSync(dirname(output), { recursive: true });
  // PNG frames: lossless, so the HDR step starts from exact colours.
  execFileSync(join(PACKAGE, "node_modules/.bin/hyperframes"), ["render", directory, "--format", "png-sequence", "--fps", fps, "--sdr", "--quiet", "--output", frames], {
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, HYPERFRAMES_NO_TELEMETRY: "1", DO_NOT_TRACK: "1" },
  });
  const files = readdirSync(frames).filter((file) => file.endsWith(".png")).sort();
  if (files.length !== Math.round(seconds * fps)) throw new Error(`Expected ${seconds * fps} frames, got ${files.length} in ${frames}.`);
  const [, prefix, digits] = files[0].match(/^(.*?)(\d+)\.png$/);
  if (Number(digits) > 4) throw new Error(`Unexpected first frame ${files[0]}.`);
  const result = await encodeHdr(join(frames, `${prefix}%0${digits.length}d.png`), output, fps);
  rmSync(frames, { recursive: true, force: true });
  return result;
}
