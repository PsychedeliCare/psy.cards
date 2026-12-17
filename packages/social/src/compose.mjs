/** Writes one Hyperframes composition per slide and language. */
import { copyFileSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { HEIGHT, PACKAGE, WEB, WIDTH } from "./config.mjs";

const require = createRequire(import.meta.url);
const escape = (text) => text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** Time to read the slide once at a calm pace, plus the entrance and the way back. */
export function secondsFor(slide, text) {
  return slide.seconds ?? Math.min(18, Math.max(10, Math.round(text.length / 42 + 3)));
}

/**
 * A carbon chain along the top edge. It leaves every video where the next one
 * picks it up, and the part up to the current slide is lit.
 */
function chain(hues, index) {
  const steps = 12;
  const step = WIDTH / steps;
  const points = Array.from({ length: steps + 3 }, (_, i) => [(i - 1) * step, (i - 1) % 2 === 0 ? 46 : 22]);
  const d = `M${points.map((p) => p.join(" ")).join("L")}`;
  const stop = (hue, at) => `<stop offset="${at}" style="stop-color:var(--gd-${hue})"/>`;
  const before = hues[index - 1] ?? hues[index];
  const after = hues[index + 1] ?? hues[index];
  const mix = (a, b, at) => `<stop offset="${at}" style="stop-color:color-mix(in oklab, var(--gd-${a}), var(--gd-${b}))"/>`;
  return (pane) => `<svg class="chain" viewBox="0 0 ${WIDTH} 68" aria-hidden="true">
    <defs><linearGradient id="chain-${pane}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${WIDTH}" y2="0">${mix(before, hues[index], 0)}${stop(hues[index], 0.5)}${mix(hues[index], after, 1)}</linearGradient></defs>
    <path class="chain__line" d="${d}" stroke="url(#chain-${pane})"/>
    <path class="chain__pulse" d="${d}" stroke="url(#chain-${pane})" pathLength="1000"/>
    ${points.slice(1, -1).map(([x, y], i) => `<circle class="chain__atom" style="--i:${i}" cx="${x}" cy="${y}" r="5" fill="url(#chain-${pane})"/>`).join("")}
  </svg>`;
}

function pane(kind, { slide, content, copy, drawChain, isFirst, isLast }) {
  const refs = content.refs ? `<p class="reel__refs">${escape(copy.sources)}: ${content.refs}</p>` : "";
  return `<div class="pane pane--${kind} clip" id="pane-${kind}" data-pane="${kind}" data-start="0" data-duration="${content.seconds}" data-track-index="${kind === "picture" ? 1 : 2}">
    <div class="reel gd-body-root reel--${slide.id} hue-${content.hue}" style="--e:${content.e ?? 34}px">
      <div class="reel__glow"></div>
      ${drawChain(kind)}
      ${content.html}
      <footer class="reel__foot">
        <img src="assets/favicon.png" alt="" width="46" height="46"><strong>psy.cards</strong>
        ${isLast ? `<span class="reel__look">${escape(copy.lookUp)}</span>` : refs}
        ${isFirst ? `<span class="reel__swipe">${escape(copy.swipe)}<svg viewBox="0 0 64 24" aria-hidden="true"><path d="M2 12h56M48 3l10 9-10 9"/></svg></span>` : ""}
      </footer>
    </div>
  </div>`;
}

export function compose({ directory, deck, guide, lang, slide, index, e }) {
  const source = guide.slides[slide.id];
  if (!source) throw new Error(`The guide has no slide "${slide.id}".`);
  const content = { ...source, e, seconds: secondsFor(slide, source.text) };
  // Source chips become one line of text in the footer.
  const refs = source.html.match(/<footer class="gd-refs[\s\S]*?<\/footer>/)?.[0];
  if (refs) {
    content.html = source.html.replace(refs, "");
    content.refs = [...refs.matchAll(/<\/svg>\s*(?:<span[^>]*>)?([^<]+)/g)].map((m) => m[1].trim()).join(", ");
  }
  const hues = deck.slides.map(({ id }) => guide.slides[id].hue);
  const options = {
    slide, content, copy: deck.copy[lang], drawChain: chain(hues, index),
    isFirst: index === 0, isLast: index === deck.slides.length - 1,
  };
  const panes = pane("picture", options) + pane("light", options);
  const used = new Set([...panes.matchAll(/href="#(ai:[^"]+)"/g)].map((m) => m[1]));
  const sprite = [...used].map((id) => {
    if (!guide.symbols[id]) throw new Error(`${slide.id}: the page never defines the icon ${id}.`);
    return guide.symbols[id];
  }).join("");
  const hidden = slide.hide?.length ? `${slide.hide.join(",")}{display:none!important}` : "";

  rmSync(directory, { recursive: true, force: true });
  mkdirSync(join(directory, "assets"), { recursive: true });
  for (const [file, data] of Object.entries(guide.fonts)) writeFileSync(join(directory, "assets", file), data);
  copyFileSync(join(WEB, "public/favicon.png"), join(directory, "assets/favicon.png"));
  copyFileSync(require.resolve("gsap/dist/gsap.min.js"), join(directory, "assets/gsap.min.js"));
  cpSync(join(PACKAGE, "src/page/scenes.js"), join(directory, "assets/scenes.js"));
  const reel = readFileSync(join(PACKAGE, "src/page/reel.css"), "utf8");
  writeFileSync(join(directory, "guide.css"), guide.css);
  writeFileSync(join(directory, "index.html"), `<!doctype html>
<html lang="${lang}" data-color-scheme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=${WIDTH * 2}, height=${HEIGHT}">
<title>${slide.id} (${lang})</title>
<link rel="stylesheet" href="guide.css">
<style>${reel}${hidden}</style>
<script src="assets/gsap.min.js"></script>
</head>
<body>
<svg width="0" height="0" style="position:absolute" aria-hidden="true">${sprite}</svg>
<div id="carousel" data-composition-id="carousel" data-start="0" data-width="${WIDTH * 2}" data-height="${HEIGHT}" data-duration="${content.seconds}" data-fps="30">
${panes}
</div>
<script src="assets/scenes.js"></script>
<script>window.__timelines = window.__timelines || {}; window.__timelines["carousel"] = buildScene(${JSON.stringify({ id: slide.id, seconds: content.seconds })});</script>
</body>
</html>
`);
  return { seconds: content.seconds };
}
