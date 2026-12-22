import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { keyToSlug } from "../src/data/slug.ts";
import { buildDoseCharts, formatDoseTick } from "../src/lib/dose-chart.ts";
import { estimateTextEm, spreadLabels } from "../src/lib/label-layout.ts";

const webRoot = new URL("../", import.meta.url);
const sharedRoot = new URL("../../shared/", import.meta.url);
const repoRoot = new URL("../../../", import.meta.url);

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function readJson(url) {
  return JSON.parse(readFileSync(url, "utf8"));
}

function parsePngHeader(filePath) {
  const bytes = readFileSync(filePath);
  assert.ok(bytes.length >= 33, `PNG file too short (${bytes.length} bytes)`);
  assert.ok(bytes.subarray(0, 8).equals(PNG_SIGNATURE), "invalid PNG signature");
  const ihdrLength = bytes.readUInt32BE(8);
  const ihdrType = bytes.subarray(12, 16).toString("ascii");
  assert.equal(ihdrType, "IHDR", "first PNG chunk must be IHDR");
  assert.equal(ihdrLength, 13, "IHDR chunk length must be 13");
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  const bitDepth = bytes.readUInt8(24);
  const colorType = bytes.readUInt8(25);
  return { width, height, bitDepth, colorType, sizeBytes: bytes.length };
}

function collectAllSubstanceSlugs() {
  const substances = readJson(new URL("data/substances.json", sharedRoot));
  const manifest = readJson(new URL("data/extensions/manifest.json", sharedRoot));
  const combogen = readJson(new URL("combogen/config.json", repoRoot));
  const enDrugs = readJson(new URL("drugs/translations/en.json", repoRoot)).drugs;
  const labelToKey = Object.fromEntries(
    Object.entries(enDrugs).map(([key, label]) => [label, key])
  );

  const keys = new Set([
    ...Object.keys(substances),
    ...combogen.tableOrder.flat().map((label) => labelToKey[label] ?? label.toLowerCase()),
  ]);

  const slugByKey = new Map();
  for (const key of keys) {
    slugByKey.set(key, keyToSlug(key));
  }

  for (const extId of [...(manifest.substances ?? []), ...(manifest.specialCards ?? [])]) {
    const ext = readJson(new URL(`data/extensions/substances/${extId}.json`, sharedRoot));
    const key = ext.key ?? extId;
    slugByKey.set(key, ext.slug ?? keyToSlug(key));
  }

  return slugByKey;
}

test("every substance across substances.json and extensions maps to a 1024x1024 hologram PNG mask", () => {
  const slugByKey = collectAllSubstanceSlugs();
  assert.equal(slugByKey.size, 39, "expected 39 total cards (25 core + 12 matrix extensions + 2 special cards)");
  assert.equal(slugByKey.get("ghb/gbl"), "ghb-gbl");
  assert.equal(slugByKey.get("5-meo-xxt"), "5-meo-xxt");
  assert.equal(slugByKey.get("amanita"), "amanita");
  assert.equal(slugByKey.get("salvia"), "salvia");
  assert.equal(slugByKey.get("ibogaine"), "ibogaine");
  assert.equal(slugByKey.get("kanna"), "kanna");
  assert.equal(slugByKey.get("pregabalin"), "pregabalin");
  assert.equal(slugByKey.get("kava"), "kava");
  assert.equal(slugByKey.get("pcp"), "pcp");
  assert.equal(slugByKey.get("methylphenidate"), "methylphenidate");
  assert.equal(slugByKey.get("tusi"), "tusi");
  assert.equal(slugByKey.get("kambo"), "kambo");

  const slugs = [...new Set(slugByKey.values())].sort();
  assert.equal(slugs.length, 39, "expected 39 unique hologram slugs");

  for (const [key, slug] of slugByKey.entries()) {
    const pngUrl = new URL(`public/assets/holograms/${slug}.png`, webRoot);
    assert.ok(
      existsSync(pngUrl),
      `${key} (${slug}): missing hologram mask at public/assets/holograms/${slug}.png`
    );
    const header = parsePngHeader(pngUrl);
    assert.equal(header.width, 1024, `${slug}.png: width must be 1024`);
    assert.equal(header.height, 1024, `${slug}.png: height must be 1024`);
    assert.ok(
      header.colorType === 6 || header.colorType === 4,
      `${slug}.png: expected alpha PNG colorType 6 (RGBA) or 4 (Gray+Alpha), got ${header.colorType}`
    );
  }
});

test("CardFront pairs 50/50 dose + vivid hologram tile, keeps gentle sheet overlay, and CardBack renders monochrome sheet foil", () => {
  const substanceCard = readFileSync(
    new URL("src/components/SubstanceCard.astro", webRoot),
    "utf8"
  );
  const cardFront = readFileSync(
    new URL("src/components/card/CardFront.astro", webRoot),
    "utf8"
  );
  const cardBack = readFileSync(
    new URL("src/components/card/CardBack.astro", webRoot),
    "utf8"
  );
  const css = readFileSync(new URL("src/styles/substance-card.css", webRoot), "utf8");

  const hologramPropMatches = substanceCard.match(/hologramSlug=\{slug\}/g) ?? [];
  assert.equal(
    hologramPropMatches.length,
    2,
    "SubstanceCard must pass hologramSlug={slug} unconditionally to both CardFront and CardBack"
  );
  assert.ok(
    !substanceCard.includes("hasStructure ? slug"),
    "hologramSlug must not be gated on hasStructure"
  );
  assert.ok(
    cardFront.includes("<MoleculeFigure substanceKey={data.key} />"),
    "CardFront must keep MoleculeFigure untouched in the header"
  );

  // Key message first, with the hologram beside it (not inside its tile); dose gets a full row.
  assert.ok(css.includes(".psy-span-12 { grid-column: span 12; }"), "CSS must define .psy-span-12");
  assert.ok(
    cardFront.includes('class="psy-lead psy-span-12"') && cardFront.includes('class="psy-tile psy-tile--key"'),
    "CardFront must open with the full-width key message"
  );
  assert.ok(
    cardFront.indexOf("psy-tile--key") < cardFront.indexOf("psy-tile--dose"),
    "the key message must come before the dose"
  );
  assert.ok(
    cardFront.includes('class="psy-holo-slot"'),
    "CardFront must render the hologram slot"
  );
  assert.ok(
    cardFront.indexOf('class="psy-holo-slot"') < cardFront.indexOf("psy-tile--key"),
    "the hologram must sit to the left of the key message"
  );
  assert.ok(
    !cardFront.includes("psy-tile--holo"),
    "CardFront top-right hologram must not be wrapped in a .psy-tile bento frame"
  );
  assert.ok(
    cardFront.includes('class="psy-holo-box"'),
    "CardFront slot must render .psy-holo-box"
  );
  assert.ok(
    /\.psy-holo-box\s*\{[^}]*aspect-ratio:\s*1\s*\/\s*1/s.test(css),
    ".psy-holo-box must enforce a strict 1:1 square aspect-ratio"
  );
  assert.ok(
    !css.includes(".psy-card__inner:has(> .psy-face[data-tilt])"),
    "spread perspective must be permanent rather than toggled via :has([data-tilt])"
  );
  assert.ok(
    !/\.psy-holo(?:__beam|-box)\s*\{[^}]*will-change:\s*transform/s.test(css),
    "masked mix-blend-mode hologram layers must not promote nested will-change: transform layers"
  );

  // Both CardFront and CardBack keep .psy-holo clipped inside .psy-face__sheet.
  for (const [name, source] of [
    ["CardFront.astro", cardFront],
    ["CardBack.astro", cardBack],
  ]) {
    assert.ok(
      source.includes("--mask: url(/assets/holograms/${hologramSlug}.png)"),
      `${name}: must point hologram --mask to /assets/holograms/\${hologramSlug}.png`
    );
    const sheetStart = source.indexOf('<div class="psy-face__sheet">');
    const holoPos = source.indexOf('class="psy-holo"');
    const sectionEnd = source.lastIndexOf("</section>");
    assert.ok(
      sheetStart !== -1 && holoPos > sheetStart && holoPos < sectionEnd,
      `${name}: .psy-holo must sit inside .psy-face__sheet`
    );
  }

  // Backside monochrome rules must use neutral zinc/silver/slate stops without rainbow hues.
  const backFoilMatch = css.match(/\.psy-face--back \.psy-holo__foil\s*\{([^}]+)\}/);
  assert.ok(backFoilMatch, "CSS must define monochrome .psy-face--back .psy-holo__foil");
  assert.ok(
    !/#ec4899|#facc15|#10b981|#22d3ee|#a855f7/i.test(backFoilMatch[1]),
    "backside .psy-holo__foil must be monochrome rather than iridescent rainbow"
  );

  // Header floating synonym word cloud + category badge + 1:1 hologram + URL/version/Sources footer.
  assert.ok(
    !cardFront.includes('class="psy-head__meta"'),
    "CardFront must remove .psy-head__meta from .psy-face__sheet"
  );
  assert.ok(
    cardFront.includes("psy-head__cloud") && cardFront.includes('class="psy-head__word"'),
    "CardFront must render 2D floating synonym word cloud inside .psy-head"
  );
  assert.ok(
    /\.psy-head__cloud\.has-mol\s*\{[^}]*margin-right:/s.test(css),
    ".psy-head__cloud.has-mol must reserve right clearance so synonyms never overlap MoleculeFigure"
  );
  assert.ok(
    /<div class="psy-holo-slot">(?:(?!<\/div>)[\s\S])*<\/div>\s*\)\}\s*<section class="psy-tile psy-tile--key"/.test(cardFront),
    "the hologram must sit beside the highlighted key message, not inside it"
  );
  assert.ok(
    cardFront.indexOf('class="psy-head__group"') < cardFront.indexOf("</header>"),
    "the category badge must sit in the header"
  );
  assert.ok(
    /\.psy-holo-slot\s*\{[^}]*flex:\s*none;/s.test(css),
    ".psy-holo-slot must keep its size so the key message wraps instead of shrinking it"
  );

  for (const [name, source] of [
    ["CardFront.astro", cardFront],
    ["CardBack.astro", cardBack],
  ]) {
    assert.ok(
      source.includes('class="psy-foot__url">{shortUrl}</span>'),
      `${name}: footer must display substance URL psy.cards/(lang/)(substance)`
    );
    assert.ok(
      source.includes('class="psy-foot__ver" datetime={versionDate}>{versionDate}</time>'),
      `${name}: footer must display yyyy-mm-dd version date`
    );
    assert.ok(
      source.includes('t(locale, ui, "comboCard.sources")'),
      `${name}: footer right-aligned button must use comboCard.sources ("Sources") instead of card.sources`
    );
    assert.ok(
      !source.includes('t(locale, ui, "card.sources")'),
      `${name}: footer must no longer use "Card sources"`
    );
  }
  assert.ok(
    /\.psy-foot__sources\s*\{[^}]*margin-left:\s*auto/s.test(css),
    ".psy-foot__sources must be right-aligned in .psy-foot__bar"
  );

  // Preserve uncommitted reagent preview dots in CardFront.astro & substance-card.css.
  assert.ok(
    cardFront.includes('class="psy-reagent-dots"') && css.includes(".psy-reagent-dots"),
    "reagent colour preview dots must remain intact on CardFront"
  );
});

test("DoseScale at half card width (widthEm = 9.5) places labels and ticks without overlap across chartable substances", () => {
  const drugs = readJson(new URL("drugs/drugs.json", repoRoot));
  const widthEm = 9.5;
  const fontEm = 0.68;
  const pct = (em) => (em / widthEm) * 100;

  let checkedCharts = 0;
  for (const key of ["lsd", "mdma", "ketamine", "amphetamines", "dxm", "2c-b", "psilocybin-mushrooms"]) {
    const drug = drugs[key];
    const roas = drug?.formatted_dose;
    if (!roas) continue;
    const charts = buildDoseCharts(roas);
    for (const parsed of charts) {
      if (!parsed.chartable) continue;
      const route = parsed.route;
      checkedCharts++;
      const labelWidths = parsed.segments.map((seg) => pct(estimateTextEm(seg.level, fontEm) + 0.2));
      const placedLabels = spreadLabels(
        parsed.segments.map((seg, i) => ({
          pos: seg.isPoint ? seg.left : seg.center,
          width: labelWidths[i],
          priority: seg.level === "common" ? 3 : seg.level === "threshold" ? 0 : 1,
        })),
        pct(0.45)
      );
      const labelBoxes = placedLabels
        .map(({ index, x }) => ({ left: x - labelWidths[index] / 2, right: x + labelWidths[index] / 2 }))
        .sort((a, b) => a.left - b.left);
      for (let i = 1; i < labelBoxes.length; i++) {
        assert.ok(
          labelBoxes[i].left >= labelBoxes[i - 1].right - 0.05,
          `${key}/${route}: 6-col dose labels must not overlap`
        );
      }

      const tickValues = new Set();
      for (const seg of parsed.segments) {
        tickValues.add(seg.start);
        if (!seg.openEnd && !seg.isPoint) tickValues.add(seg.end);
      }
      const ticks = [...tickValues].sort((a, b) => a - b);
      const tickWidths = ticks.map((v) => pct(estimateTextEm(formatDoseTick(v), fontEm) + 0.15));
      const placedTicks = spreadLabels(
        ticks.map((v, i) => ({
          pos: (v / parsed.scaleMax) * 100,
          width: tickWidths[i],
          priority: i === 0 ? 2 : 1,
        })),
        pct(0.5)
      );
      const tickBoxes = placedTicks
        .map(({ index, x }) => ({ left: x - tickWidths[index] / 2, right: x + tickWidths[index] / 2 }))
        .sort((a, b) => a.left - b.left);
      for (let i = 1; i < tickBoxes.length; i++) {
        assert.ok(
          tickBoxes[i].left >= tickBoxes[i - 1].right - 0.05,
          `${key}/${route}: 6-col dose ticks must not overlap`
        );
      }
    }
  }
  assert.ok(checkedCharts >= 5, "verified multiple real TripSit dose charts at 6-column width");
});

test("card-feel drives hologram sheen on both full decks and scaled preview stack cards without tilting preview cards", async (t) => {
  const dom = new JSDOM(
    `<!doctype html><html><body>
      <div class="psy-deck" data-psy-deck="">
        <div class="psy-deck__tabs"></div>
        <div class="psy-card" data-psy-card="">
          <div class="psy-card__inner">
            <section class="psy-face psy-face--front"></section>
          </div>
        </div>
      </div>
      <article class="cat-card" data-stack-card data-depth="0">
        <div class="cat-card__scaler" inert>
          <div class="psy-deck psy-deck--preview" data-psy-preview="true">
            <div class="psy-card psy-card--preview">
              <div class="psy-card__inner">
                <section class="psy-face psy-face--front"></section>
              </div>
            </div>
          </div>
        </div>
        <a class="cat-card__hit" href="/lsd"></a>
      </article>
    </body></html>`,
    { pretendToBeVisual: true }
  );

  const frames = [];
  dom.window.matchMedia = (query) => ({
    matches: query.includes("pointer: fine"),
    addEventListener() {},
    removeEventListener() {},
  });

  const globals = {
    window: dom.window,
    document: dom.window.document,
    Element: dom.window.Element,
    HTMLElement: dom.window.HTMLElement,
    HTMLInputElement: dom.window.HTMLInputElement,
    getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
    IntersectionObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
    requestAnimationFrame: (cb) => {
      frames.push(cb);
      return frames.length;
    },
  };

  const previous = new Map(
    Object.keys(globals).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)])
  );
  for (const [key, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
  t.after(() => {
    dom.window.close();
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });

  const fullCard = document.querySelector("[data-psy-card]");
  const fullInner = fullCard.querySelector(".psy-card__inner");
  const fullFace = fullCard.querySelector(".psy-face--front");
  fullCard.getBoundingClientRect = () => ({ left: 0, top: 0, width: 360, height: 508 });
  fullFace.getBoundingClientRect = () => ({ left: 0, top: 0, width: 360, height: 508 });

  const previewCard = document.querySelector(".psy-card--preview");
  const previewInner = previewCard.querySelector(".psy-card__inner");
  const previewFace = previewCard.querySelector(".psy-face--front");
  const hitLink = document.querySelector(".cat-card__hit");
  Object.defineProperties(previewFace, {
    offsetWidth: { value: 400 },
    offsetHeight: { value: 564 },
  });
  previewFace.getBoundingClientRect = () => ({ left: 100, top: 50, width: 168, height: 236.88 });

  const { initCardFeel } = await import("../src/scripts/card-feel.ts");
  initCardFeel();

  const move = (target, clientX, clientY) => {
    const event = new dom.window.Event("pointermove", { bubbles: true });
    Object.assign(event, { clientX, clientY, pointerType: "mouse" });
    target.dispatchEvent(event);
    while (frames.length) frames.shift()(16);
  };

  move(fullFace, 270, 127);
  assert.equal(fullFace.style.getPropertyValue("--sheen"), "1");
  assert.equal(fullFace.style.getPropertyValue("--holo-x"), "270.0px");
  assert.equal(fullFace.style.getPropertyValue("--holo-dx"), "0.250");
  assert.ok(fullInner.style.getPropertyValue("--tilt-a") !== "0deg" && fullInner.dataset.tilt === "on");

  move(hitLink, 184, 168.44);
  assert.equal(previewFace.style.getPropertyValue("--sheen"), "1");
  assert.equal(previewFace.style.getPropertyValue("--holo-x"), "200.0px");
  assert.equal(previewFace.style.getPropertyValue("--holo-y"), "282.0px");
  assert.equal(previewFace.style.getPropertyValue("--holo-dx"), "0.000");
  assert.equal(previewFace.style.getPropertyValue("--holo-dy"), "0.000");
  assert.equal(previewInner.dataset.tilt, undefined, "preview card inner must not tilt in 3D");
  assert.equal(previewInner.style.getPropertyValue("--tilt-a"), "");
});

test("every substance has alpha Gain-Map HDR AVIF molecule & illustration assets wired with dynamic-range-limit", () => {
  const slugByKey = collectAllSubstanceSlugs();
  const baseStructures = readJson(new URL("data/substances.json", sharedRoot));
  const manifest = readJson(new URL("data/extensions/manifest.json", sharedRoot));
  const structureKeys = new Set(Object.keys(baseStructures));
  for (const extId of [...(manifest.substances ?? []), ...(manifest.specialCards ?? [])]) {
    const ext = readJson(new URL(`data/extensions/substances/${extId}.json`, sharedRoot));
    if (ext.structure?.smiles) structureKeys.add(ext.key ?? extId);
  }
  assert.equal(structureKeys.size, 37, "expected 37 structure-bearing substances");

  for (const [key, slug] of slugByKey.entries()) {
    const kinds = structureKeys.has(key) ? ["molecules", "holograms"] : ["holograms"];
    for (const kind of kinds) {
      const avifUrl = new URL(`public/assets/hdr/${kind}/${slug}.avif`, webRoot);
      assert.ok(
        existsSync(avifUrl),
        `${key} (${slug}): missing HDR gain-map AVIF at public/assets/hdr/${kind}/${slug}.avif`
      );
      const bytes = readFileSync(avifUrl);
      assert.ok(bytes.length > 512, `${kind}/${slug}.avif: unexpectedly small (${bytes.length} bytes)`);
      assert.equal(bytes.subarray(4, 12).toString("ascii"), "ftypavif", `${kind}/${slug}.avif: must have ftypavif header`);
      assert.ok(bytes.includes(Buffer.from("tmap", "ascii")), `${kind}/${slug}.avif: must embed ISO 21496-1 tmap gain map`);
      assert.ok(
        bytes.includes(Buffer.from("urn:mpeg:mpegB:cicp:systems:auxiliary:alpha", "ascii")),
        `${kind}/${slug}.avif: must include auxiliary alpha plane`
      );
    }
  }

  const moleculeFigure = readFileSync(new URL("src/components/MoleculeFigure.astro", webRoot), "utf8");
  const cardFront = readFileSync(new URL("src/components/card/CardFront.astro", webRoot), "utf8");
  const substanceCss = readFileSync(new URL("src/styles/substance-card.css", webRoot), "utf8");
  const cardsCss = readFileSync(new URL("src/styles/cards.css", webRoot), "utf8");
  const landingCss = readFileSync(new URL("src/styles/landing.css", webRoot), "utf8");

  assert.ok(
    moleculeFigure.includes("/assets/hdr/molecules/${hdrSlug}.avif") &&
      moleculeFigure.includes('media="screen and (dynamic-range: high)"'),
    "MoleculeFigure must serve gain-map HDR AVIF on dynamic-range: high displays"
  );
  assert.ok(
    cardFront.includes("/assets/hdr/holograms/${hologramSlug}.avif") &&
      cardFront.includes('class="psy-holo-hdr"'),
    "CardFront .psy-holo-slot must serve gain-map HDR AVIF illustration on dynamic-range: high displays"
  );
  assert.ok(
    substanceCss.includes("dynamic-range-limit: no-limit") &&
      substanceCss.includes("dynamic-range-limit: standard"),
    "substance-card.css must unlock HDR on detail cards (no-limit) and restrain previews/stacks (standard)"
  );
  assert.ok(
    cardsCss.includes("dynamic-range-limit: no-limit"),
    "cards.css must allow extended HDR headroom on WebGPU .substance-hologram canvases"
  );
  assert.ok(
    landingCss.includes("dynamic-range-limit: standard"),
    "landing.css must restrain .list-card-tile molecule thumbnails to SDR-equivalent output"
  );
});
