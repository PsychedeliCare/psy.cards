/**
 * Adds the light to the picture and converts to HLG (BT.2100).
 *
 * In:  one 8-bit sRGB frame, picture on the left, light on the right.
 * Out: one 16-bit RGB frame, BT.2020 primaries, HLG transfer.
 */
import { parentPort, workerData } from "node:worker_threads";

const { width, height, whiteNits, lightNits, peakNits } = workerData;

// sRGB to linear, with 16 steps between two 8-bit values for the dither.
const FINE = 16;
const linear = new Float32Array(256 * FINE);
for (let i = 0; i < linear.length; i++) {
  const v = i / (255 * FINE);
  linear[i] = v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

const STEPS = 65535;
const GAMMA = 1.2; // the HLG system gamma for a 1000 nit display
const inverseOotf = new Float32Array(STEPS + 1);
const oetf = new Uint16Array(STEPS + 1);
for (let i = 0; i <= STEPS; i++) {
  const v = i / STEPS;
  inverseOotf[i] = i === 0 ? 0 : v ** ((1 - GAMMA) / GAMMA);
  // Square root scale: most steps where the eye needs them.
  const scene = v * v;
  oetf[i] = Math.round(65535 * (scene <= 1 / 12 ? Math.sqrt(3 * scene) : 0.17883277 * Math.log(12 * scene - 0.28466892) + 0.55991073));
}

// A fixed grain of half an 8-bit step hides the bands of dark gradients.
const grain = new Int8Array(width * height * 3);
let seed = 0x2545f491;
for (let i = 0; i < grain.length; i++) {
  seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
  grain[i] = ((seed >>> 0) % FINE) - FINE / 2;
}

const white = whiteNits / peakNits;
const glow = lightNits / peakNits;
const KNEE = 0.75;

parentPort.on("message", ({ id, input, output }) => {
  const source = new Uint8Array(input);
  const target = new Uint16Array(output);
  const stride = width * 2 * 3;
  let brightest = 0;
  for (let y = 0, t = 0; y < height; y++) {
    let p = y * stride;
    let q = p + width * 3;
    for (let x = 0; x < width; x++, p += 3, q += 3, t += 3) {
      const r8 = source[p], g8 = source[p + 1], b8 = source[p + 2];
      const dither = r8 + g8 + b8 < 330 ? 1 : 0;
      let r = linear[Math.max(0, r8 * FINE + dither * (r8 && grain[t]))] * white;
      let g = linear[Math.max(0, g8 * FINE + dither * (g8 && grain[t + 1]))] * white;
      let b = linear[Math.max(0, b8 * FINE + dither * (b8 && grain[t + 2]))] * white;
      if (source[q] | source[q + 1] | source[q + 2]) {
        r += linear[source[q] * FINE] * glow;
        g += linear[source[q + 1] * FINE] * glow;
        b += linear[source[q + 2] * FINE] * glow;
        // Roll off towards the peak instead of clipping, at a constant hue.
        const most = Math.max(r, g, b);
        if (most > KNEE) {
          const scale = (KNEE + (1 - KNEE) * (1 - Math.exp(-(most - KNEE) / (1 - KNEE)))) / most;
          r *= scale; g *= scale; b *= scale;
        }
      }
      // BT.709 to BT.2020 primaries
      const R = 0.627404 * r + 0.329283 * g + 0.043313 * b;
      const G = 0.069097 * r + 0.91954 * g + 0.011362 * b;
      const B = 0.016391 * r + 0.088013 * g + 0.895595 * b;
      const Y = 0.2627 * R + 0.678 * G + 0.0593 * B;
      if (Y > brightest) brightest = Y;
      const toScene = inverseOotf[Math.min(STEPS, Math.round(Y * STEPS))];
      target[t] = oetf[Math.min(STEPS, Math.round(Math.sqrt(R * toScene) * STEPS))];
      target[t + 1] = oetf[Math.min(STEPS, Math.round(Math.sqrt(G * toScene) * STEPS))];
      target[t + 2] = oetf[Math.min(STEPS, Math.round(Math.sqrt(B * toScene) * STEPS))];
    }
  }
  parentPort.postMessage({ id, brightest: brightest * peakNits });
});
