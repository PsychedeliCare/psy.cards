/**
 * Choreography for the /logo animation: the centre Dissociative Liquid Glass
 * card appears first with its bold symmetrical Ψ glyph, followed by the side
 * cards emerging pair-by-pair from behind it and blooming into the seven-card
 * lotus fan before the light sweeps across and the wordmark fades in.
 */

import type { CardPose } from "./card-geometry";

export const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const progress = (t: number, start: number, duration: number) => clamp((t - start) / duration);
export const easeOutCubic = (p: number) => 1 - (1 - p) ** 3;
export const easeOutQuart = (p: number) => 1 - (1 - p) ** 4;
export const easeInOutCubic = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);
export const easeInOutSine = (p: number) => -(Math.cos(Math.PI * p) - 1) / 2;

/** Under-damped spring settling on 1: a soft overshoot, like a petal flexing open. */
export const spring = (p: number, damping = 5.6, frequency = 6.8) =>
  p <= 0 ? 0 : p >= 1 ? 1 : 1 - Math.exp(-damping * p) * Math.cos(frequency * p) * (1 - p) ** 0.2;

/** Key times (seconds). */
export const T = {
  backdrop: [0, 1.1],
  deck: [0.08, 0.95],
  psi: [0.34, 0.85],
  bloom: 0.98,
  bloomDuration: 2.15,
  bloomStagger: 0.28,
  sweep: [2.5, 1.55],
  wordmark: 3.35,
  settled: 5.1,
} as const;

/** Fan pose per tier (0 = centre card, 3 = outermost); mirrored for the right side. */
export type Tier = CardPose;

/**
 * Fitted to the Liquid Glass lotus mark's per-card regions: the side cards step
 * cleanly below the centre crown, their bases tuck behind the centre card and
 * the in-plane arc bends their tips upward into a cupped lotus bowl.
 */
export const FAN: Tier[] = [
  { roll: 0, tilt: 0, twist: 0, curl: 0.02, curlBase: 0, arc: 0, cup: 0.035, z: 0, pivot: 0.42, x: 0, y: 0.43, scale: 1.02 },
  { roll: 0.52, tilt: 0.035, twist: 0.04, curl: 0.07, curlBase: 0.55, arc: 0.145, cup: 0.042, z: -0.07, pivot: 0.10, x: 0.045, y: 0.365, scale: 0.865 },
  { roll: 0.98, tilt: 0.03, twist: 0.025, curl: 0.11, curlBase: 0.58, arc: 0.24, cup: 0.052, z: -0.19, pivot: 0.11, x: 0.165, y: 0.365, scale: 0.845 },
  { roll: 1.40, tilt: 0.02, twist: 0, curl: 0.15, curlBase: 0.6, arc: 0.32, cup: 0.062, z: -0.31, pivot: 0.07, x: 0.39, y: 0.36, scale: 0.78 },
];

export const STACK_LAYERS = 7;

/** Deck layer front → back: centre (0), then each tier's left and right card. */
export function stackLayer(index: number): number {
  const tier = Math.abs(index);
  return tier === 0 ? 0 : tier * 2 - (index < 0 ? 1 : 0);
}

const stackDepth = (index: number) => -stackLayer(index) * 0.018;

/** Per-card visibility (0..1): centre card appears first; side pairs emerge sequentially after it. */
export function cardVisibility(index: number, t: number): number {
  const tier = Math.abs(index);
  if (tier === 0) {
    return easeOutCubic(progress(t, T.deck[0], 0.72));
  }
  const start = T.bloom + (tier - 1) * T.bloomStagger;
  return easeOutCubic(progress(t, start, 0.52));
}

/** Pose of card `index` (−3…3) at time `t`. */
export function cardPose(index: number, t: number, fan: Tier[] = FAN): CardPose {
  const tier = Math.abs(index);
  const side = index < 0 ? 1 : -1;
  const target = fan[tier]!;
  const centre = fan[0]!;

  if (tier === 0) {
    const enter = easeOutQuart(progress(t, T.deck[0], T.deck[1]));
    return {
      ...centre,
      y: lerp(centre.y - 0.18, centre.y, enter),
      z: lerp(-0.22, centre.z, enter),
      tilt: lerp(0.14, centre.tilt, enter),
      scale: lerp(centre.scale * 0.9, centre.scale, enter),
    };
  }

  const start = T.bloom + (tier - 1) * T.bloomStagger;
  const p = progress(t, start, T.bloomDuration);
  const open = spring(p);
  // Petals flex back a little while they travel, then settle.
  const flex = Math.sin(Math.PI * clamp(p * 1.25)) * (tier / 3);

  return {
    x: lerp(centre.x, target.x * -side, open),
    y: lerp(centre.y, target.y, open),
    z: lerp(stackDepth(index), target.z, easeInOutCubic(p)),
    pivot: lerp(centre.pivot, target.pivot, open),
    roll: side * target.roll * open,
    tilt: target.tilt * open + flex * 0.1,
    twist: side * target.twist * open,
    curl: lerp(centre.curl, target.curl, open) + flex * 0.12,
    curlBase: lerp(centre.curlBase, target.curlBase, open),
    arc: side * target.arc * open,
    cup: lerp(centre.cup, target.cup, open) + flex * 0.025,
    scale: lerp(centre.scale * 0.88, target.scale, open),
  };
}
