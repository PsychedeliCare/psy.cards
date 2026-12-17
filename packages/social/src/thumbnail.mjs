/** A normal (SDR) JPEG from an HDR video: the grid on the website shows these. */
import { execFileSync } from "node:child_process";
import { PEAK_NITS, WHITE_NITS } from "./config.mjs";

const WIDTH = 540;
const HEIGHT = 675;

const toScene = (v) => (v <= 0.5 ? (v * v) / 3 : (Math.exp((v - 0.55991073) / 0.17883277) + 0.28466892) / 12);
const toSrgb = (v) => {
  const x = Math.min(1, Math.max(0, v));
  return Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055));
};

export function thumbnail(video, seconds, output) {
  const raw = execFileSync("ffmpeg", ["-v", "error", "-ss", seconds.toFixed(2), "-i", video, "-frames:v", "1",
    "-vf", `scale=${WIDTH}:${HEIGHT}:in_color_matrix=bt2020:in_range=tv:out_range=full`, "-f", "rawvideo", "-pix_fmt", "rgb48le", "-"], { maxBuffer: 1e8 });
  const hlg = new Uint16Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
  const rgb = Buffer.alloc(WIDTH * HEIGHT * 3);
  for (let i = 0; i < hlg.length; i += 3) {
    const [R, G, B] = [toScene(hlg[i] / 65535), toScene(hlg[i + 1] / 65535), toScene(hlg[i + 2] / 65535)];
    // To display light relative to white, then from BT.2020 to sRGB primaries.
    const k = ((0.2627 * R + 0.678 * G + 0.0593 * B) ** 0.2 * PEAK_NITS) / WHITE_NITS;
    rgb[i] = toSrgb((1.660491 * R - 0.587641 * G - 0.07285 * B) * k);
    rgb[i + 1] = toSrgb((-0.12455 * R + 1.1329 * G - 0.008349 * B) * k);
    rgb[i + 2] = toSrgb((-0.018151 * R - 0.100579 * G + 1.11873 * B) * k);
  }
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${WIDTH}x${HEIGHT}`, "-i", "-", "-frames:v", "1", "-update", "1", "-q:v", "3", output], { input: rgb });
}
