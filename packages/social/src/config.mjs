import { fileURLToPath } from "node:url";
import { join } from "node:path";

export const PACKAGE = fileURLToPath(new URL("..", import.meta.url));
export const WEB = join(PACKAGE, "../web");
export const WORK = join(PACKAGE, ".work");
export const OUT = join(PACKAGE, "out");

/** 4:5, the tallest shape Instagram's publishing API documents for feed posts. */
export const WIDTH = 1080;
export const HEIGHT = 1350;
export const FPS = 30;
export const MAX_SLIDES = 20;

/**
 * Brightness in nits. Normal white sits at the HDR reference level (BT.2408),
 * so text looks like the rest of the Instagram app; only light goes above it.
 */
export const WHITE_NITS = 203;
export const LIGHT_NITS = 900;
export const PEAK_NITS = 1000;
