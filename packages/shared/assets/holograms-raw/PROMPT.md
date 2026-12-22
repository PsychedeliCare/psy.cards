# Substance Hologram Foil Masks — Prompt & Processing Reference

Each substance card in `psy.cards` features a `1024×1024` pure-white (`#FFFFFF`) transparent-alpha monoline engraving mask rendered as:

- an unframed `1:1` iridescent holographic foil emblem in the top-right slot of the card front (`.psy-holo-box`),
- a subtle reduced-opacity iridescent foil watermark across the inner card front sheet (`.psy-face--front .psy-holo`), and
- a neutral monochrome silver/graphite metallic watermark across the card back sheet (`.psy-face--back .psy-holo`),

across Web (`packages/web/public/assets/holograms/<slug>.png`), iOS/iPadOS (`packages/ios/PsyCards/Resources/Assets.xcassets/Holograms/hologram_<slug_underscored>.imageset/`), and Android (`packages/android/app/src/main/res/drawable-nodpi/hologram_<slug_underscored>.png` + `GeneratedHolograms` in `GeneratedAssets.kt`).

---

## Provenance

- **Original generation swarm session**: `0afb4665-efb1-46d2-a1be-a1d860455e90` (2026-12-21, *"Iridescent substance hologram illustrations"*)
  - `illustrator-1` (8 botanicals via `image-generator` + ImageMagick): `9e7a11fb-9863-4a30-939d-fe29b8898ce6`
  - `illustrator-2` (7 fauna & iconic forms via `image-generator` + ImageMagick): `e10c5ff2-4100-4a0a-a2d8-1996b4f52f9f`
  - `illustrator-3` (8 psychedelic & dissociative geometric SVGs via `@resvg/resvg-js`): `a944fc39-5a8e-4267-9acd-de8dd518eb3d`
  - `illustrator-4` (8 stimulant, depressant & modulator geometric SVGs via `@resvg/resvg-js`): `9c2f3b68-ecda-4d92-8d5a-2af23ee0d232`
  - `art-verifier` (quantitative RGBA + iridescent contact-sheet audit): `3edaf341-6fef-4275-b106-fac9465f457e`
  - `web-holo` & `card-verifier` (web foil shader/CSS & Playwright verification): `fddf197e-125c-42fd-8a7c-2f188a5e6073`, `62e3c2e1-d397-4ed9-b0e1-972ce1c1fed8`
- **Original commits**:
  - `7dc9a03` — Raw sources in `packages/shared/assets/holograms-raw/`
  - `c4d77da` — `1024×1024` white-alpha masks in `packages/web/public/assets/holograms/` and web card hologram optics
  - `8c9e4d9` — Native iOS `Assets.xcassets/Holograms` and Android `drawable-nodpi` + `GeneratedHolograms` asset pipeline in `packages/shared/scripts/build-datapack.mjs`

---

## Art Direction & Master Prompt Templates

### Style Invariants

1. **Monoline Foil Engraving Linework**: Crisp, continuous, uniform-to-medium white contour lines and open internal linework (`#FFFFFF`) on a pure pitch-black background (`#000000`).
2. **Card-Scale Stroke Legibility**: Because the `1024×1024` mask renders at roughly `178px–280px` CSS pixels on cards (and smaller on category stack previews), strokes must be bold and airy enough never to vanish or turn muddy when downscaled.
3. **Zero Fills, Shading, Text, or Borders**:
   - **NO** solid white filled regions (which create blinding foil blobs that hurt text legibility).
   - **NO** gray washes, gradients, drop shadows, fog, or halftone glow.
   - **NO** outer square frame, border, or circular badge ring.
   - **NO** text, letters, numbers, pharmaceutical imprints, chemical formulas, or watermarks.
4. **Generous Floating Margins**: Every subject floats cleanly centered inside the `1:1` canvas with wide empty black margins on all four sides so no stroke ever clips against a square edge.

### Master Prompt Template A — Botanicals, Fauna & Iconic Objects (`image-generator`)

Invoke `invoke_subagent` with `TypeName: "image-generator"` using:

```text
Generate a 1:1 square illustration for holographic foil stamping:
Pure pitch-black background (#000000) edge-to-edge with generous empty black margin around all four sides. Single centered bold monoline white ink [botanical / zoological / technical / pharmaceutical] engraving illustration (#FFFFFF) of [SUBJECT & SPECIFIC ANATOMICAL OR STRUCTURAL HALLMARKS]. Clean crisp uniform white contour lines and medium-weight internal linework (strokes thick and clear enough to read when scaled down). Strictly white line drawing on pure black background ONLY — NO solid white filled areas, NO gray shading or glow, NO background texture, NO frame, NO border, NO circle badge, NO text, NO letters or numbers. Return the saved image path.
```

### Master Prompt Template B — Abstract / Phenomenological & Crystalline Motifs

For synthetic powders or abstract phenomenological concepts, either prompt `image-generator` with:

```text
Generate a 1:1 square illustration for holographic foil stamping:
Pure pitch-black background (#000000) edge-to-edge with generous empty black margin around all four sides. Single centered bold monoline white ink geometric/architectural engraving illustration (#FFFFFF) of [CONCEPT], contained cleanly inside a floating composition without touching any canvas edge. Clean crisp uniform white contour lines ONLY — NO solid white fills, NO gray shading/glows/fog, NO outer square frame/border, NO text or symbols/letters. Return the saved image path.
```

or author a mathematical `1024×1024` `<svg viewBox="0 0 1024 1024">` rasterized via `@resvg/resvg-js` obeying these stroke physics:

- **Primary contour strokes**: `7px–10px` (`stroke="#ffffff" fill="none" stroke-linecap="round" stroke-linejoin="round"`)
- **Secondary structure strokes**: `4.5px–6px`
- **Delicate engraving / detail lines**: `2.8px–3.8px` (never `< 2.5px`)
- **Safe margin**: `>= 92px` transparent margin on all 4 sides (all geometry within `[92..932, 92..932]`).

---

## Original Set (31 Substances) — Recovered Prompts & Visual Motifs

### Batch 1A: Botanicals & Fungi (`image-generator` -> `holograms-raw/<slug>.png`)

1. **`amanita`** (*Amanita muscaria* — Fly agaric mushroom)
   ```text
   Generate a 1:1 square illustration for holographic foil stamping:
   Pure pitch-black background (#000000) edge-to-edge with generous empty black margin around all four sides. Single centered bold monoline white ink botanical engraving illustration (#FFFFFF) of a fly agaric mushroom (Amanita muscaria): iconic dome cap with distinct raised warty spots, visible gill striations underneath the cap rim, delicate skirt-like annulus ring on the stalk, and bulbous volva base. Clean crisp uniform white contour lines and medium-weight internal botanical linework (strokes thick and clear enough to read when scaled down). Strictly white line drawing on pure black background ONLY — NO solid white filled areas, NO gray shading or glow, NO background texture, NO frame, NO border, NO circle badge, NO text or labels. Return the saved image path.
   ```

2. **`mushrooms`** (*Psilocybe cubensis* cluster)
   ```text
   Generate a 1:1 square illustration for holographic foil stamping:
   Pure pitch-black background (#000000) edge-to-edge with generous empty black margin around all four sides. Single centered bold monoline white ink botanical engraving illustration (#FFFFFF) of a graceful cluster of three Psilocybe cubensis mushrooms at varied heights: conical-campanulate caps with subtle umbo, visible fine gill lines underneath, slender organically curving stems, and delicate veil rings. Clean crisp uniform white contour lines and medium-weight internal botanical linework (strokes clear enough to read at small card scale). Strictly white line drawing on pure black background ONLY — NO solid white fills, NO gray shading or fog, NO frame, NO border, NO text or labels. Return the saved image path.
   ```

3. **`mescaline`** (*Echinopsis pachanoi* — San Pedro cactus)
   ```text
   Generate a 1:1 square illustration for holographic foil stamping:
   Pure pitch-black background (#000000) edge-to-edge with generous empty black margin around all four sides. Single centered bold monoline white ink botanical engraving illustration (#FFFFFF) of a San Pedro cactus cluster (Echinopsis pachanoi): two vertical ribbed columnar cactus stems (one taller, one shorter offset beside it) with 6-7 clean longitudinal ribs, subtle V-notched areoles with short spine tufts, and a single geometric cactus flower bud emerging near the crown. Clean crisp uniform white contour lines and medium-weight internal botanical linework. Strictly white line drawing on pure black background ONLY — NO solid white fills, NO gray washes, NO pot if avoidable or minimal clean botanical cut base, NO frame, NO border, NO text. Return the saved image path.
   ```

4. **`opioids`** (*Papaver somniferum* — Opium poppy blossom & seed pod)
   ```text
   Generate a 1:1 square illustration for holographic foil stamping:
   Pure pitch-black background (#000000) edge-to-edge with generous empty black margin around all four sides. Single centered bold monoline white ink botanical engraving illustration (#FFFFFF) of an opium poppy (Papaver somniferum): one graceful open ruffled four-petal poppy flower blossom paired beside one spherical crowned poppy seed pod capsule on slender curving botanical stems. Clean crisp uniform white contour lines and medium-weight internal petal/pod linework. Strictly white line drawing on pure black background ONLY — NO solid white fills, NO gray shading, NO frame, NO border, NO text. Return the saved image path.
   ```

5. **`cannabis`** (*Cannabis sativa* — 7-finger palmate leaf)
   ```text
   Generate a 1:1 square illustration for holographic foil stamping:
   Pure pitch-black background (#000000) edge-to-edge with generous empty black margin around all four sides. Single centered bold monoline white ink botanical engraving illustration (#FFFFFF) of a symmetrical 7-fingered serrated palmate Cannabis sativa leaf with sharp sawtooth margins, slender petiole stem, and clean central midribs and lateral veins on each leaflet. Clean crisp uniform white contour lines and medium-weight venation linework. Strictly white line drawing on pure black background ONLY — NO solid white fills, NO gray washes, NO frame, NO border, NO text. Return the saved image path.
   ```

6. **`cocaine`** (*Erythroxylum coca* — Coca leaf with twin longitudinal areolar lines)
   ```text
   Generate a 1:1 square illustration for holographic foil stamping:
   Pure pitch-black background (#000000) edge-to-edge with generous empty black margin around all four sides. Single centered bold monoline white ink botanical engraving illustration (#FFFFFF) of a single Erythroxylum coca (coca) leaf tilted slightly at a graceful angle: smooth entire elliptical-oval leaf margin, acute tip, short petiole, central midrib, AND its unmistakable botanical hallmark — two delicate curved longitudinal lines running parallel on either side of the central midrib from base to tip, with fine secondary net venation. Clean crisp uniform white contour lines. Strictly white line drawing on pure black background ONLY — NO solid white fills, NO gray shading, NO frame, NO border, NO text. Return the saved image path.
   ```

7. **`kratom`** (*Mitragyna speciosa* — Herringbone-veined leaf)
   ```text
   Generate a 1:1 square illustration for holographic foil stamping:
   Pure pitch-black background (#000000) edge-to-edge with generous empty black margin around all four sides. Single centered bold monoline white ink botanical engraving illustration (#FFFFFF) of a single Mitragyna speciosa (kratom) leaf: broad oval-lanceolate leaf tapering to a pointed acuminate tip with smooth margins and 12-15 very prominent, regular herringbone-like pinnate lateral veins arching cleanly from the central midrib toward the leaf edge. Clean crisp uniform white contour lines. Strictly white line drawing on pure black background ONLY — NO solid white fills, NO gray shading, NO frame, NO border, NO text. Return the saved image path.
   ```

8. **`salvia`** (*Salvia divinorum* — Opposite serrated leaves on square stem)
   ```text
   Generate a 1:1 square illustration for holographic foil stamping:
   Pure pitch-black background (#000000) edge-to-edge with generous empty black margin around all four sides. Single centered bold monoline white ink botanical engraving illustration (#FFFFFF) of a pair of opposite Salvia divinorum leaves on a short square-sectioned stem node: lush broad ovate leaves tapering to a pointed tip with distinctly scalloped-serrated toothed edges and quilted arcuate botanical net venation (clearly distinct from a smooth-edged kratom or coca leaf). Clean crisp uniform white contour lines. Strictly white line drawing on pure black background ONLY — NO solid white fills, NO gray washes, NO frame, NO border, NO text. Return the saved image path.
   ```

### Batch 1B: Fauna & Iconic Objects (`image-generator` -> `holograms-raw/<slug>.png`)

9. **`5-meo-xxt`** (*Incilius alvarius* — Sonoran Desert toad)
   ```text
   Generate a 1:1 square illustration for holographic foil stamping:
   Pure pitch-black background (#000000) edge-to-edge with generous empty black margin around all four sides. Single centered bold monoline white ink zoological engraving illustration (#FFFFFF) of a Sonoran Desert toad (Incilius alvarius) seated in poised three-quarter profile: clearly showing its large oval parotoid gland behind the eye, horizontal pupil eye, sturdy amphibian posture, and minimal crisp engraved contour lines and subtle warty line texture. Clean crisp uniform white lines ONLY — NO solid white fills, NO gray shading, NO ground clutter, NO frame, NO border, NO text. Return the saved image path.
   ```

10. **`amphetamines`** (Two-piece hard-shell pharmaceutical capsule — Round 2 final replacement; v1 was a round scored tablet, now assigned to `methylphenidate`)
    ```text
    Generate a 1:1 square illustration for holographic foil stamping:
    Pure pitch-black background (#000000) edge-to-edge with generous empty black margin around all four sides. Single centered bold monoline white ink technical/pharmaceutical engraving illustration (#FFFFFF) of a classic two-piece hard-shell medication capsule tilted diagonally at ~38 degrees in slight 3D perspective: clearly showing two smooth cylindrical halves with hemispherical rounded ends, a crisp central overlapping cap-to-body telescopic seam ring around the middle circumference, and delicate curved contour highlight arcs conveying sleek 3D cylindrical volume. Clean crisp uniform white contour lines ONLY — NO numbers, NO letters, NO solid white filled halves, NO gray shading or glow, NO powder spill unless minimal, NO frame, NO border. Return the saved image path.
    ```

11. **`mdma`** (Smiley-faced embossed round tablet)
    ```text
    Generate a 1:1 square illustration for holographic foil stamping:
    Pure pitch-black background (#000000) edge-to-edge with generous empty black margin around all four sides. Single centered bold monoline white ink engraving illustration (#FFFFFF) of an iconic round smiley-faced pill tablet floating in slight three-quarter 3D perspective tilt: showing clean cylindrical tablet edge thickness, bevelled circular rim, and a debossed classic smiley face (two vertical oval eyes and a cheerful wide curved smile arc) on the face. Clean crisp uniform white lines ONLY — NO solid white fills, NO gray shading, NO text, NO frame, NO border. Return the saved image path.
    ```

12. **`lsd`** (3×3 perforated blotter paper sheet)
    ```text
    Generate a 1:1 square illustration for holographic foil stamping:
    Pure pitch-black background (#000000) edge-to-edge with generous empty black margin around all four sides. Single centered bold monoline white ink engraving illustration (#FFFFFF) of a square 3x3 sheet of perforated LSD blotter paper floating at a gentle 3D perspective angle with one corner slightly curling up: clearly showing crisp serrated postage-stamp micro-perforation lines dividing the 9 square tabs and a delicate minimalist radiating sun-and-crescent line-art motif spanning across the sheet. Clean crisp uniform white lines ONLY — NO solid white fills, NO gray shading, NO text or numbers, NO outer frame. Return the saved image path.
    ```

13. **`caffeine`** (Two overlapping roasted coffee beans)
    ```text
    Generate a 1:1 square illustration for holographic foil stamping:
    Pure pitch-black background (#000000) edge-to-edge with generous empty black margin around all four sides. Single centered bold monoline white ink botanical engraving illustration (#FFFFFF) of two roasted coffee beans (one large primary bean in three-quarter view showing its characteristic sinuous S-curved central crease/cleft and sculptural contour lines, with a second bean subtly nestled at an angle behind it). Clean crisp uniform white lines ONLY — NO solid white fills, NO gray washes, NO text, NO frame, NO border. Return the saved image path.
    ```

14. **`nitrous`** (Inflated balloon with looping string)
    ```text
    Generate a 1:1 square illustration for holographic foil stamping:
    Pure pitch-black background (#000000) edge-to-edge with generous empty black margin around all four sides. Single centered bold monoline white ink engraving illustration (#FFFFFF) of an inflated round party/laughing-gas balloon tilted slightly with a tied rubber neck knot, a gently looping string below, and two clean curved contour highlight arcs on the balloon's curve conveying taut volume. Clean crisp uniform white lines ONLY — NO solid white fills, NO gray shading, NO text, NO frame, NO border. Return the saved image path.
    ```

15. **`alcohol`** (Stemmed wine glass with swirling meniscus)
    ```text
    Generate a 1:1 square illustration for holographic foil stamping:
    Pure pitch-black background (#000000) edge-to-edge with generous empty black margin around all four sides. Single centered bold monoline white ink engraving illustration (#FFFFFF) of an elegant stemmed wine glass in slight three-quarter perspective: delicate oval rim, tulip bowl containing a graceful swirling liquid meniscus wave line, slender stem, and oval foot base. Clean crisp uniform white contour lines ONLY — NO solid white fills, NO gray shading, NO text, NO frame, NO border. Return the saved image path.
    ```

### Batch 1C & 1D: Abstract / Phenomenological Synthetics & Modulators (Procedural SVGs -> `holograms-raw/<slug>.svg`)

16. **`ketamine`** — Recursive architectural illusion (Droste recursion): 3D bevelled rectangular portal monolith with 7 levels of nested isometric staircases spiralling inward into an infinite frame-within-a-frame tunnel.
17. **`mxe`** — Floating impossible Penrose architecture: Escher-style impossible isometric triangle stairway surrounded by weightless geometric platforms drifting along gentle 3D over/under orbital arcs.
18. **`dxm`** — Four floating topographic plateaus: 4 distinct vertically stacked, hovering stepped contour-line elevation strata with detached orbital halo rings (DXM's 4 plateaus).
19. **`dmt`** — Hyperdimensional chrysanthemum mandala: 12/24-fold sacred-geometry lotus & Merkaba crystalline core unfolding radially into a 3D toroidal dome lattice.
20. **`2c-x`** — Fluid synesthesia waves & organic bloom: intertwined Art-Nouveau harmonic sound-wave ribbons weaving smoothly into 5 blooming contour-rippled petals.
21. **`2c-t-x`** — Moiré interference rings: two slightly offset 15-ring concentric geometric wave-fields creating crisp optical harmonic interference fringes.
22. **`dox`** — Radiant solar astrolabe: 24-ray celestial clockwork sunburst wheel with eccentric Ptolemaic ecliptic rete, 72 degree graduations, and 5 orbital nodes (18–24h electric duration).
23. **`nbomes`** — Sharp prismatic crystal refraction: 3D faceted triangular optical prism splitting an incoming collimated ray into 7 diverging diffraction beams and 11 sharp crystal shards.
24. **`x-mmc`** — Radiant crystalline pulse-burst: double-terminated faceted hexagonal crystal cluster at center emitting concentric QRS-heartbeat kinetic shockwave rings and diamond sparks.
25. **`ghb-gbl`** — Concentric liquid droplet ripples: poised suspended liquid teardrop above a rising meniscus cusp sending out smooth, deep perspective elliptical wave rings.
26. **`poppers`** — Expanding vasodilation rush: 7 Euler-spiral rising volatile vapor curls opening into 6 concentric blooming arterial warmth pulse arcs.
27. **`benzodiazepines`** — Quieting wave-dampening horizon: tangled high-frequency jagged waveforms on the left smoothly attenuating into a tranquil flat horizon line with calm sanctuary arcs on the right.
28. **`tramadol`** — Dual-braided wave & spark helix: vertical 3D over/under double braid intertwining one soft scalloped cloud-like wave ribbon and one sharp zig-zag electric filament (dual mu-opioid + SNRI character).
29. **`synthetic-cannabinoids`** — Fractured glitch-polygon leaf: 7-finger serrated botanical palmate leaf silhouette dissolving on its right half into drifting angular Voronoi polygon shards and horizontal digital glitch scanlines.
30. **`maois`** — Interlocking vine & sacred lattice gate: twin braided woody *Banisteriopsis caapi* lianas with opposite veined leaves and coiled tendrils weaving through a geometric Rub el Hizb keyhole enzyme gate lattice.
31. **`ssris`** — Balanced gyroscopic equilibrium rings: steady horizontal harmonic standing sine wave poised inside three tilted concentric 3D armillary gimbal balance rings.

---

## Batch 2 (8 New Cards) — Prompts & Visual Motifs

Each of the 8 new cards uses an iconic botanical, zoological, pharmaceutical, or architectural/crystalline motif designed to read unmistakably at card scale without duplicating any silhouette from the original 31 cards:

1. **`ibogaine`** (*Tabernanthe iboga* fruiting branch with paired pointed ribbed pods & twisted root bark — distinct from all single leaves and round poppy pods)
   ```text
   Generate a 1:1 square illustration for holographic foil stamping:
   Pure pitch-black background (#000000) edge-to-edge with generous empty black margin around all four sides. Single centered bold monoline white ink botanical engraving illustration (#FFFFFF) of Tabernanthe iboga: a graceful forked woody shrub branch bearing two opposite elliptical leaves with pinnate veins and a signature hanging pair of elongated spindle-shaped ribbed iboga fruit pods tapering to pointed tips, above a curved gnarled piece of fibrous iboga root bark at the base. Clean crisp uniform white contour lines and medium-weight internal botanical linework (strokes thick and clear enough to read when scaled down). Strictly white line drawing on pure black background ONLY — NO solid white filled areas, NO gray shading or glow, NO background texture, NO frame, NO border, NO circle badge, NO text, NO letters or numbers. Return the saved image path.
   ```

2. **`pregabalin`** (Paired gabapentinoid capsules cradled by calm concentric calcium-channel wave arcs — distinct from `amphetamines`'s lone diagonal capsule)
   ```text
   Generate a 1:1 square illustration for holographic foil stamping:
   Pure pitch-black background (#000000) edge-to-edge with generous empty black margin around all four sides. Single centered bold monoline white ink pharmaceutical engraving illustration (#FFFFFF) of two smooth two-piece hard-shell gabapentinoid medication capsules arranged in a poised 3D composition (one primary capsule angled upright in three-quarter perspective overlapping a second capsule resting horizontally at its base, each showing domed ends, clean central telescopic cap-to-body band seams, and subtle curved highlight lines) flanked by two gentle concentric calming sine-ripple arcs suggesting neural wave dampening. Clean crisp uniform white contour lines ONLY — NO numbers, NO letters, NO pharmaceutical imprints, NO solid white fills, NO gray shading or glow, NO frame, NO border. Return the saved image path.
   ```

3. **`kanna`** (*Sceletium tortuosum* radiating filamentous-petal succulent flower & paired fleshy mesemb leaves)
   ```text
   Generate a 1:1 square illustration for holographic foil stamping:
   Pure pitch-black background (#000000) edge-to-edge with generous empty black margin around all four sides. Single centered bold monoline white ink botanical engraving illustration (#FFFFFF) of a blooming Sceletium tortuosum (kanna) succulent plant: an open daisy-like mesemb blossom at the crown with a dense ring of many slender radiating ribbon-like filamentous petals around a delicate stamen center, rising from a pair of plump opposite boat-shaped succulent leaves with subtle curved leaf venation. Clean crisp uniform white contour lines and medium-weight internal botanical linework (strokes thick and clear enough to read when scaled down). Strictly white line drawing on pure black background ONLY — NO solid white filled areas, NO gray shading or glow, NO pot or soil clutter, NO frame, NO border, NO circle badge, NO text, NO letters or numbers. Return the saved image path.
   ```

4. **`kava`** (*Piper methysticum* cordate heart-shaped leaf, knotted lateral root & ceremonial half-coconut *bilo* cup)
   ```text
   Generate a 1:1 square illustration for holographic foil stamping:
   Pure pitch-black background (#000000) edge-to-edge with generous empty black margin around all four sides. Single centered bold monoline white ink botanical and cultural engraving illustration (#FFFFFF) of Kava (Piper methysticum): a broad deeply heart-shaped (cordate) Piper methysticum leaf with prominent palmate veins radiating from its basal notch, poised behind a traditional half-coconut shell drinking bowl (bilo) holding a calm concentric liquid ripple surface, with a small gnarled lateral kava root segment resting beside the bowl base. Clean crisp uniform white contour lines and medium-weight internal linework (strokes thick and clear enough to read when scaled down). Strictly white line drawing on pure black background ONLY — NO solid white filled areas, NO gray shading or glow, NO frame, NO border, NO circle badge, NO text, NO letters or numbers. Return the saved image path.
   ```

5. **`pcp`** (Sheared isometric brutalist crystal monolith & industrial architectural shards — matching `ketamine` & `mxe` dissociative architectural style)
   ```text
   Generate a 1:1 square illustration for holographic foil stamping:
   Pure pitch-black background (#000000) edge-to-edge with generous empty black margin around all four sides. Single centered bold monoline white ink geometric/architectural engraving illustration (#FFFFFF) of a stark isometric industrial crystal monolith: interlocking angular orthorhombic crystal towers and cantilevered brutalist isometric architectural blocks sheared cleanly along a diagonal fault plane, surrounded by a few weightless detached angular geometric shards and crisp isometric grid lines, contained cleanly inside a floating composition without touching any canvas edge. Clean crisp uniform white contour lines ONLY — NO solid white fills, NO gray shading/glows/fog, NO outer square frame/border, NO text or symbols/letters. Return the saved image path.
   ```

6. **`methylphenidate`** (Classic round bevelled scored Ritalin-style pharmaceutical tablet in 3D perspective — originally designed in Round 1 before `amphetamines` moved to a capsule)
   ```text
   Generate a 1:1 square illustration for holographic foil stamping:
   Pure pitch-black background (#000000) edge-to-edge with generous empty black margin around all four sides. Single centered bold monoline white ink technical pharmaceutical engraving illustration (#FFFFFF) of a classic round scored Ritalin-style tablet pill floating in three-quarter 3D perspective tilt: clearly showing clean cylindrical side-wall thickness, a precision bevelled circular outer rim, and a sharp straight bisecting V-shaped score groove dividing the top face into two equal halves, accompanied by a smaller sleek cylindrical extended-release osmotic tablet silhouette tucked subtly behind it at an angle. Clean crisp uniform white contour lines ONLY — NO numbers, NO letters, NO imprints, NO solid white fills, NO gray shading or glow, NO frame, NO border. Return the saved image path.
   ```

7. **`tusi`** (Popped-open conical sample micro-vial & heterogeneous swirl of mixed crystals, crushed granules, and dyed powder eddies)
   ```text
   Generate a 1:1 square illustration for holographic foil stamping:
   Pure pitch-black background (#000000) edge-to-edge with generous empty black margin around all four sides. Single centered bold monoline white ink engraving illustration (#FFFFFF) of a tilted small conical snap-cap plastic party micro-vial with its hinged lid popped open on a tether strap, spilling a dynamic swirling cloud and small mound of visibly heterogeneous mixed powder particles — combining sharp angular crystal prisms, tiny crushed tablet fragments, a miniature dosing scoop, and fine swirling powder eddies to represent an unpredictable multi-substance powder mixture. Clean crisp uniform white contour lines ONLY — NO numbers, NO letters, NO labels, NO solid white fills, NO gray shading or fog, NO frame, NO border. Return the saved image path.
   ```

8. **`kambo`** (*Phyllomedusa bicolor* arboreal giant monkey tree frog with long grasping limbs & round adhesive toe discs perched on a flat wooden kambo stick — anatomically & compositionally distinct from the squat ground-sitting warty `5-meo-xxt` toad)
   ```text
   Generate a 1:1 square illustration for holographic foil stamping:
   Pure pitch-black background (#000000) edge-to-edge with generous empty black margin around all four sides. Single centered bold monoline white ink zoological engraving illustration (#FFFFFF) of an Amazonian giant monkey tree frog (Phyllomedusa bicolor) climbing gracefully in three-quarter left-facing arboreal posture along a diagonal flat wooden kambo applicator stick: clearly showing its sleek smooth-skinned slender tree-frog body (not warty like a toad), large prominent eye with vertical pupil, long agile grasping legs and fingers ending in distinct round adhesive tree-frog toe discs gripping the wooden stick, and a neat row of five small circular kambo resin burn-point dots near the tip of the wooden stick. Clean crisp uniform white contour lines ONLY — NO solid white fills, NO gray shading or washes, NO jungle background clutter, NO frame, NO border, NO text. Return the saved image path.
   ```

---

## Post-Processing & Multi-Platform Sync Pipeline

### 1. Save Canonical Raw PNG (`packages/shared/assets/holograms-raw/<slug>.png`)

Strip metadata and compress each raw `image-generator` output to a canonical white-on-black PNG:

```bash
/opt/homebrew/bin/magick "<generated-source.jpg|png>" \
  -strip \
  -define png:compression-level=9 \
  "packages/shared/assets/holograms-raw/<slug>.png"
```

### 2. Build `1024×1024` Pure-White Transparent-Alpha Mask (`packages/web/public/assets/holograms/<slug>.png`)

> **ImageMagick 7 Note**: In ImageMagick 7 (`7.1.2+`), `-colorspace Gray -alpha Copy -fill "#ffffff" -colorize 100 PNG32:out.png` writes opaque `alpha = 1.0` across the entire canvas when encoding Gray+Alpha to PNG32. Always use **`-background "#ffffff" -alpha shape`** so grayscale luminance becomes true anti-aliased alpha on pure `#FFFFFF` RGB pixels.

```bash
SLUG="<slug>"
RAW="packages/shared/assets/holograms-raw/${SLUG}.png"
OUT="packages/web/public/assets/holograms/${SLUG}.png"

MEAN=$(/opt/homebrew/bin/magick "$RAW" -colorspace Gray -format "%[fx:mean]" info:)
NEGATE=()
if awk "BEGIN { exit !($MEAN > 0.5) }"; then
  NEGATE=(-negate)
fi

/opt/homebrew/bin/magick "$RAW" \
  -colorspace Gray \
  "${NEGATE[@]}" \
  -shave 2%x2% +repage \
  -level 22%,86% \
  -trim +repage \
  -resize 840x840 \
  -gravity center \
  -background black \
  -extent 1024x1024 \
  -background "#ffffff" \
  -alpha shape \
  -strip \
  -define png:compression-level=9 \
  "PNG32:${OUT}"
```

What each step does:
- `-colorspace Gray` (+ conditional `-negate` if `mean > 0.5`): normalizes to white lines on black background.
- `-shave 2%x2% +repage`: strips any subtle outer edge noise from the image generator.
- `-level 22%,86%`: crushes dark JPEG noise below 22% to pure `0` (transparent) and lifts white strokes above 86% to crisp `1.0` opacity while keeping smooth anti-aliased stroke edges.
- `-trim +repage -resize 840x840 -gravity center -background black -extent 1024x1024`: centers the tight bounding box cleanly inside an `840×840` live area with `>= 92px` guaranteed transparent margin on all four sides of the `1024×1024` canvas.
- `-background "#ffffff" -alpha shape`: converts grayscale intensity into the alpha channel of a pure `#FFFFFF` (`rgb(255, 255, 255)`) 8-bit RGBA PNG (`colorType = 6`).

### 3. Quantitative & Visual Quality Checks

Every mask in `packages/web/public/assets/holograms/<slug>.png` must pass:

1. **Dimensions & PNG color type**: `1024×1024`, 8-bit RGBA (`colorType = 6`).
2. **Pure `#FFFFFF` RGB channels**: `min(R, G, B) == 1.0` across all non-transparent pixels.
3. **Line-art alpha density**:
   ```bash
   /opt/homebrew/bin/magick "$OUT" -channel A -separate -format "%w %h %[fx:mean]\n" info:
   ```
   `alpha_mean` must lie within **`[0.025, 0.22]`** (reject empty/faint specks `< 0.025` and solid-filled blobs `> 0.22`).
4. **Zero border clipping**: All four outer `16px` (and `20px`) edges must have `alpha_mean < 0.002` (ideally `maxima == 0`), confirming no line touches or clips against the canvas edge.
5. **Visual inspection**: Composite the mask with an iridescent foil gradient onto a `#141519` dark card background and inspect via `read_file` for anatomical/structural accuracy, uniform stroke weight, and absence of text, letters, numbers, or frames.

### 4. Sync Native iOS & Android Hologram Assets

`packages/shared/scripts/build-datapack.mjs` (`pnpm datapack`) automatically syncs every `.png` in `packages/web/public/assets/holograms/` to both native apps:

- **iOS (`syncIosHolograms`)**:
  - Copies `<slug>.png` -> `packages/ios/PsyCards/Resources/Assets.xcassets/Holograms/hologram_<slug_underscored>.imageset/hologram_<slug_underscored>.png`
  - Writes `Contents.json` with `"idiom": "universal"` and `"template-rendering-intent": "original"`.
- **Android (`syncAndroidHolograms` & `writeAndroidAssetIndex`)**:
  - Copies `<slug>.png` -> `packages/android/app/src/main/res/drawable-nodpi/hologram_<slug_underscored>.png`
  - Registers `"<slug>" to R.drawable.hologram_<slug_underscored>` in `GeneratedHolograms.bySlug` inside `packages/android/app/src/main/kotlin/cards/psy/app/generated/GeneratedAssets.kt`.
