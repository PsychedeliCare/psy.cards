/**
 * A6 is fixed, so the text decides the type size: every printed face gets the
 * largest scale (`--fs`) at which its content still fits, in any language.
 */
const MIN = 0.86;
const MAX = 1.24;
/** Emergency cards are read in a hurry, maybe in the dark. */
const MAX_EMERGENCY = 1.44;
const STEP = 0.02;

function fitFace(face: HTMLElement): void {
  const body = face.querySelector<HTMLElement>(".print-face-body");
  if (!body) return;
  const max = face.classList.contains("print-face--emergency") ? MAX_EMERGENCY : MAX;
  for (let scale = max; scale >= MIN; scale -= STEP) {
    face.style.setProperty("--fs", scale.toFixed(2));
    if (body.scrollHeight <= body.clientHeight) return;
  }
}

/** Waits for the fonts: measured with a fallback font, text would not fit. */
export async function fitPrintFaces(): Promise<void> {
  await document.fonts.ready;
  document.querySelectorAll<HTMLElement>(".print-face").forEach(fitFace);
}
