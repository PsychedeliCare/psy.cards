/**
 * Canvas artwork for the /logo cards: the category gradient, the white
 * die-cut rim and a little grain, painted once per card and uploaded as a
 * texture. Molecules are a separate shader layer so they can be "drawn on".
 */

import { CARD_H, CARD_R, CARD_W } from "./card-geometry";

export type Rgb = [number, number, number];

export function parseHex(hex: string): Rgb {
  const value = hex.trim().replace("#", "");
  const full = value.length === 3 ? value.replace(/./g, "$&$&") : value;
  const int = Number.parseInt(full, 16);
  return [((int >> 16) & 255) / 255, ((int >> 8) & 255) / 255, (int & 255) / 255];
}

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const clamp01 = (c: number) => Math.min(1, Math.max(0, c));

function toOklch([r, g, b]: Rgb): Rgb {
  const [lr, lg, lb] = [toLinear(r), toLinear(g), toLinear(b)];
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), (Math.atan2(B, A) * 180) / Math.PI];
}

function fromOklch([L, C, H]: Rgb): Rgb {
  const h = (H * Math.PI) / 180;
  const A = C * Math.cos(h);
  const B = C * Math.sin(h);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [
    clamp01(toGamma(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s)),
    clamp01(toGamma(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s)),
    clamp01(toGamma(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)),
  ];
}

/**
 * Lightness / chroma nudge with the painter's hue shift: lit areas lean
 * toward yellow, shaded areas away from it (so blue lifts to cyan and
 * pink lifts to coral, like the logo artwork).
 */
export function shade(rgb: Rgb, dL: number, dC: number, hueShift: number): Rgb {
  const [L, C, H] = toOklch(rgb);
  const towardYellow = Math.sign(((100 - H + 540) % 360) - 180) || 1;
  return fromOklch([L + dL, Math.max(0, C + dC), H + towardYellow * hueShift]);
}

export const css = ([r, g, b]: Rgb, alpha = 1) =>
  `rgba(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)}, ${alpha})`;

const FACE_WIDTH = 768;

function roundedRect(ctx: CanvasRenderingContext2D, inset: number, width: number, height: number, radius: number) {
  ctx.beginPath();
  ctx.roundRect(inset, inset, width - inset * 2, height - inset * 2, Math.max(0, radius - inset));
}

function addGrain(ctx: CanvasRenderingContext2D, width: number, height: number, amount: number) {
  const image = ctx.getImageData(0, 0, width, height);
  const data = image.data;
  for (let i = 0; i < data.length; i += 4) {
    const n = (Math.random() - 0.5) * amount;
    data[i] = data[i]! + n;
    data[i + 1] = data[i + 1]! + n;
    data[i + 2] = data[i + 2]! + n;
  }
  ctx.putImageData(image, 0, 0);
}

/** Front: luminous Liquid Glass category gradient, top specular sheen, Fresnel rim & inner bevel. */
export function paintFace(color: Rgb): HTMLCanvasElement {
  const width = FACE_WIDTH;
  const height = Math.round(FACE_WIDTH * (CARD_H / CARD_W));
  const radius = (CARD_R / CARD_W) * width;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;

  const light = shade(color, 0.12, 0.014, 10);
  const mid = shade(color, 0.03, 0.01, 3);
  const deep = shade(color, -0.06, 0.016, -7);
  const base = ctx.createLinearGradient(width * 0.85, 0, width * 0.15, height);
  base.addColorStop(0, css(light));
  base.addColorStop(0.48, css(mid));
  base.addColorStop(1, css(deep));
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, width, height);

  // Top-down Liquid Glass lens specular reflection + subtle lower caustic lift.
  const sheen = ctx.createLinearGradient(0, 0, 0, height);
  sheen.addColorStop(0, "rgba(255,255,255,0.30)");
  sheen.addColorStop(0.36, "rgba(255,255,255,0.05)");
  sheen.addColorStop(0.75, "rgba(255,255,255,0)");
  sheen.addColorStop(1, "rgba(255,255,255,0.14)");
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, width, height);

  addGrain(ctx, width, height, 4);

  // Directional Fresnel glass rim + parallel inner glass bevel contour.
  const rimWidth = width * 0.022;
  const rim = ctx.createLinearGradient(width * 0.25, 0, width * 0.75, height);
  rim.addColorStop(0, "rgba(255,255,255,0.97)");
  rim.addColorStop(0.5, "rgba(255,255,255,0.56)");
  rim.addColorStop(1, "rgba(255,255,255,0.90)");
  ctx.lineWidth = rimWidth;
  ctx.strokeStyle = rim;
  roundedRect(ctx, rimWidth / 2, width, height, radius);
  ctx.stroke();

  ctx.lineWidth = width * 0.008;
  ctx.strokeStyle = "rgba(255,255,255,0.26)";
  roundedRect(ctx, width * 0.052, width, height, radius);
  ctx.stroke();

  return canvas;
}

/**
 * Alpha mask for the bold, sculpted, strictly symmetrical Greek Ψ (Psi) emblem
 * on the centre Dissociative Liquid Glass card (no dot underneath).
 */
export function paintPsiMask(): HTMLCanvasElement {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  const cx = size / 2;
  const cy = size / 2;
  const s = 6.9; // scales 52-unit tall Ψ cleanly inside 512×512 mask square
  const tx = (dx: number) => cx + dx * s;
  const ty = (dy: number) => cy + dy * s;

  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.moveTo(tx(-3.3), ty(-22.5));
  ctx.bezierCurveTo(tx(-3.3), ty(-24.6), tx(-1.85), ty(-26.0), tx(0), ty(-26.0));
  ctx.bezierCurveTo(tx(1.85), ty(-26.0), tx(3.3), ty(-24.6), tx(3.3), ty(-22.5));
  ctx.lineTo(tx(3.3), ty(5.4));
  ctx.bezierCurveTo(tx(9.2), ty(4.5), tx(13.0), ty(-0.1), tx(13.3), ty(-8.0));
  ctx.bezierCurveTo(tx(13.5), ty(-12.6), tx(15.0), ty(-16.5), tx(18.0), ty(-19.2));
  ctx.bezierCurveTo(tx(19.4), ty(-20.5), tx(21.6), ty(-20.1), tx(22.4), ty(-18.5));
  ctx.bezierCurveTo(tx(23.1), ty(-17.1), tx(22.7), ty(-15.4), tx(21.5), ty(-13.9));
  ctx.bezierCurveTo(tx(20.0), ty(-12.0), tx(19.4), ty(-9.4), tx(19.2), ty(-6.0));
  ctx.bezierCurveTo(tx(18.7), ty(5.5), tx(11.8), ty(11.8), tx(3.3), ty(12.6));
  ctx.lineTo(tx(3.3), ty(22.5));
  ctx.bezierCurveTo(tx(3.3), ty(24.6), tx(1.85), ty(26.0), tx(0), ty(26.0));
  ctx.bezierCurveTo(tx(-1.85), ty(26.0), tx(-3.3), ty(24.6), tx(-3.3), ty(22.5));
  ctx.lineTo(tx(-3.3), ty(12.6));
  ctx.bezierCurveTo(tx(-11.8), ty(11.8), tx(-18.7), ty(5.5), tx(-19.2), ty(-6.0));
  ctx.bezierCurveTo(tx(-19.4), ty(-9.4), tx(-20.0), ty(-12.0), tx(-21.5), ty(-13.9));
  ctx.bezierCurveTo(tx(-22.7), ty(-15.4), tx(-23.1), ty(-17.1), tx(-22.4), ty(-18.5));
  ctx.bezierCurveTo(tx(-21.6), ty(-20.1), tx(-19.4), ty(-20.5), tx(-18.0), ty(-19.2));
  ctx.bezierCurveTo(tx(-15.0), ty(-16.5), tx(-13.5), ty(-12.6), tx(-13.3), ty(-8.0));
  ctx.bezierCurveTo(tx(-13.0), ty(-0.1), tx(-9.2), ty(4.5), tx(-3.3), ty(5.4));
  ctx.closePath();
  ctx.fill();

  return canvas;
}

/** Back: deep version of the colour with fine concentric guilloché rings. */
export function paintBack(color: Rgb): HTMLCanvasElement {
  const width = FACE_WIDTH / 2;
  const height = Math.round(width * (CARD_H / CARD_W));
  const radius = (CARD_R / CARD_W) * width;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;

  const base = ctx.createLinearGradient(0, 0, width, height);
  base.addColorStop(0, css(shade(color, -0.1, 0, 6)));
  base.addColorStop(1, css(shade(color, -0.2, 0.01, -6)));
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = "rgba(255,255,255,0.07)";
  ctx.lineWidth = 1;
  for (let r = 6; r < height; r += 7) {
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.lineWidth = width * 0.016;
  ctx.strokeStyle = "rgba(255,255,255,0.9)";
  roundedRect(ctx, ctx.lineWidth / 2, width, height, radius);
  ctx.stroke();
  return canvas;
}
