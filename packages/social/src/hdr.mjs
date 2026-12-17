/**
 * Frames to HDR video: HEVC Main 10, HLG, the way iPhones record it and
 * Instagram accepts it. No B-frames, so the file needs no edit list, which
 * Instagram refuses.
 */
import { spawn } from "node:child_process";
import { once } from "node:events";
import { availableParallelism } from "node:os";
import { Worker } from "node:worker_threads";
import { HEIGHT, LIGHT_NITS, PEAK_NITS, WHITE_NITS, WIDTH } from "./config.mjs";

const IN_BYTES = WIDTH * 2 * HEIGHT * 3;
const OUT_BYTES = WIDTH * HEIGHT * 3 * 2;

export async function encodeHdr(pattern, output, fps) {
  const decoder = spawn("ffmpeg", ["-v", "error", "-framerate", fps, "-i", pattern, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], { stdio: ["ignore", "pipe", "inherit"] });
  const encoder = spawn("ffmpeg", [
    "-v", "error", "-y",
    "-f", "rawvideo", "-pix_fmt", "rgb48le", "-s", `${WIDTH}x${HEIGHT}`, "-framerate", fps, "-i", "-",
    "-vf", "scale=in_range=full:out_range=tv:out_color_matrix=bt2020:flags=lanczos+accurate_rnd+full_chroma_int,format=yuv420p10le,setparams=range=tv:color_primaries=bt2020:color_trc=arib-std-b67:colorspace=bt2020nc",
    "-c:v", "libx265", "-preset", "slow", "-profile:v", "main10", "-crf", "15", "-maxrate", "20M", "-bufsize", "20M",
    "-x265-params", `log-level=error:keyint=${fps}:min-keyint=${fps}:open-gop=0:bframes=0:repeat-headers=1:colorprim=bt2020:transfer=arib-std-b67:colormatrix=bt2020nc:range=limited`,
    "-color_primaries", "bt2020", "-color_trc", "arib-std-b67", "-colorspace", "bt2020nc", "-color_range", "tv",
    "-tag:v", "hvc1", "-an", "-use_editlist", "0", "-movflags", "+faststart", output,
  ], { stdio: ["pipe", "ignore", "inherit"] });
  const finished = once(encoder, "close");
  const decoded = once(decoder, "close");

  const workers = Array.from({ length: Math.max(2, Math.min(10, availableParallelism() - 4)) }, () =>
    new Worker(new URL("./hdr-worker.mjs", import.meta.url), { workerData: { width: WIDTH, height: HEIGHT, whiteNits: WHITE_NITS, lightNits: LIGHT_NITS, peakNits: PEAK_NITS } }));
  const idle = workers.map((worker) => ({ worker, input: new SharedArrayBuffer(IN_BYTES), output: new SharedArrayBuffer(OUT_BYTES) }));
  const running = [];
  let frames = 0;
  let brightest = 0;

  // Frames are converted in parallel and written in order.
  const writeNext = async () => {
    const { slot, done } = running.shift();
    const [message] = await done;
    brightest = Math.max(brightest, message.brightest);
    if (!encoder.stdin.write(Buffer.from(new Uint8Array(slot.output).slice()))) await once(encoder.stdin, "drain");
    idle.push(slot);
  };
  const convert = async (frame) => {
    if (!idle.length) await writeNext();
    const slot = idle.pop();
    new Uint8Array(slot.input).set(frame);
    const done = once(slot.worker, "message");
    slot.worker.postMessage({ id: frames++, input: slot.input, output: slot.output });
    running.push({ slot, done });
  };

  const frame = Buffer.alloc(IN_BYTES);
  let filled = 0;
  for await (const chunk of decoder.stdout) {
    for (let at = 0; at < chunk.length;) {
      const copied = chunk.copy(frame, filled, at, Math.min(chunk.length, at + IN_BYTES - filled));
      at += copied;
      filled += copied;
      if (filled === IN_BYTES) { await convert(frame); filled = 0; }
    }
  }
  while (running.length) await writeNext();
  encoder.stdin.end();
  await Promise.all(workers.map((worker) => worker.terminate()));
  const codes = [(await decoded)[0], (await finished)[0]];
  if (codes.some(Boolean)) throw new Error(`ffmpeg failed for ${output}`);
  return { frames, brightest: Math.round(brightest) };
}
