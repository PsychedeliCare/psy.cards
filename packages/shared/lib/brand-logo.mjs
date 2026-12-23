/**
 * Canonical vector geometry and SVG generator for the psy.cards brand mark:
 * 7 curved Liquid Glass cards (one per psychoactive category, in combo-table
 * order) fanned into an upward-cupped lotus, crowned on the centre Dissociative
 * petal by a bold, sculpted, strictly symmetrical Greek letter Ψ (Psi).
 */

export const BRAND_GROUPS = [
  { id: "stimulant",    name: "Stimulant",    hex: "#f47a42" },
  { id: "empathogen",   name: "Empathogen",   hex: "#f9ba3f" },
  { id: "psychedelic",  name: "Psychedelic",  hex: "#99c659" },
  { id: "dissociative", name: "Dissociative", hex: "#63addd" },
  { id: "depressant",   name: "Depressant",   hex: "#898cc8" },
  { id: "opioid",       name: "Opioid",       hex: "#b881b9" },
  { id: "cannabinoid",  name: "Cannabinoid",  hex: "#dd568c" },
];

export const BRAND_COLORS = BRAND_GROUPS.map((g) => g.hex);

function parseHex(hex) {
  const v = hex.replace("#", "");
  const n = Number.parseInt(v, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGam = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const cl01 = (c) => Math.min(1, Math.max(0, c));

function toOklch([r, g, b]) {
  const [lr, lg, lb] = [toLin(r), toLin(g), toLin(b)];
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), (Math.atan2(B, A) * 180) / Math.PI];
}

function fromOklch([L, C, H]) {
  const h = (H * Math.PI) / 180;
  const A = C * Math.cos(h);
  const B = C * Math.sin(h);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [
    cl01(toGam(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s)),
    cl01(toGam(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s)),
    cl01(toGam(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)),
  ];
}

export function shadeHex(hex, dL, dC, hueShift) {
  const [L, C, H] = toOklch(parseHex(hex));
  const towardYellow = Math.sign(((100 - H + 540) % 360) - 180) || 1;
  const [r, g, b] = fromOklch([cl01(L + dL), Math.max(0, C + dC), H + towardYellow * hueShift]);
  const h2 = (x) => Math.round(x * 255).toString(16).padStart(2, "0");
  return `#${h2(r)}${h2(g)}${h2(b)}`;
}

const f2 = (n) => Number(n).toFixed(2);

/** Fan tiers (0 = centre card, 3 = outermost) in 256×256 design space. */
export const LOTUS_TIERS = [
  { roll: 0,    arc: 0,    pivot: 0.42, x: 0,    y: 0.455, scale: 1.03 },
  { roll: 0.50, arc: 0.14, pivot: 0.10, x: 0.05, y: 0.365, scale: 0.86 },
  { roll: 0.96, arc: 0.24, pivot: 0.11, x: 0.17, y: 0.365, scale: 0.84 },
  { roll: 1.38, arc: 0.32, pivot: 0.07, x: 0.39, y: 0.375, scale: 0.78 },
];

/**
 * Samples a rounded card perimeter and applies the 2D in-plane circular arc
 * bend (`arc`) + rotation (`roll`) + scale + translation into 256×256 space.
 */
export function buildCurvedCardPoints(pose, inset = 0, options = {}) {
  const W = 1.0 - inset * 2;
  const H = 1.72 - inset * 2;
  const R = Math.max(0.04, 0.135 - inset * 0.85);
  const vShift = inset;
  const cornerSegs = options.cornerSegs ?? 7;
  const sideSegs = options.sideSegs ?? 14;
  const S = options.scalePx ?? 62.5;
  const cx = options.cx ?? 128;
  const baseY = options.baseY ?? 187;

  const pts = [];
  for (let i = 0; i <= cornerSegs; i++) {
    const a = Math.PI + (i / cornerSegs) * (Math.PI / 2);
    pts.push([-W / 2 + R + R * Math.cos(a), vShift + R + R * Math.sin(a)]);
  }
  for (let i = 0; i <= cornerSegs; i++) {
    const a = -Math.PI / 2 + (i / cornerSegs) * (Math.PI / 2);
    pts.push([W / 2 - R + R * Math.cos(a), vShift + R + R * Math.sin(a)]);
  }
  for (let i = 1; i < sideSegs; i++) {
    pts.push([W / 2, vShift + R + ((H - 2 * R) * i) / sideSegs]);
  }
  for (let i = 0; i <= cornerSegs; i++) {
    const a = (i / cornerSegs) * (Math.PI / 2);
    pts.push([W / 2 - R + R * Math.cos(a), vShift + H - R + R * Math.sin(a)]);
  }
  for (let i = 0; i <= cornerSegs; i++) {
    const a = Math.PI / 2 + (i / cornerSegs) * (Math.PI / 2);
    pts.push([-W / 2 + R + R * Math.cos(a), vShift + H - R + R * Math.sin(a)]);
  }
  for (let i = sideSegs - 1; i >= 1; i--) {
    pts.push([-W / 2, vShift + R + ((H - 2 * R) * i) / sideSegs]);
  }

  const cr = Math.cos(pose.roll);
  const sr = Math.sin(pose.roll);

  return pts.map(([u0, v0]) => {
    let x = u0;
    let y = v0 - pose.pivot;
    if (Math.abs(pose.arc) > 1e-5) {
      const radius = 1 / pose.arc;
      const angle = y * pose.arc;
      const r = radius - x;
      x = radius - r * Math.cos(angle);
      y = r * Math.sin(angle);
    }
    const rx = x * cr - y * sr;
    const ry = x * sr + y * cr;
    const wx = rx * pose.scale + pose.x;
    const wy = ry * pose.scale + pose.y;
    return [cx + wx * S, baseY - wy * S];
  });
}

export function pointsToPath(pts) {
  return `M ${pts.map(([px, py]) => `${f2(px)} ${f2(py)}`).join(" L ")} Z`;
}

export function poseForCard(index, openProgress = 1) {
  const tier = Math.abs(index);
  const side = index < 0 ? 1 : -1;
  const target = LOTUS_TIERS[tier];
  const centre = LOTUS_TIERS[0];
  const lerp = (a, b, t) => a + (b - a) * t;
  return {
    x: lerp(centre.x, target.x * -side, openProgress),
    y: lerp(centre.y, target.y, openProgress),
    pivot: lerp(centre.pivot, target.pivot, openProgress),
    roll: side * target.roll * openProgress,
    arc: side * target.arc * openProgress,
    scale: lerp(centre.scale, target.scale, openProgress),
  };
}

/**
 * Bold, sculpted, strictly symmetrical Greek Ψ (Psi) path centered optically
 * at (128, 124.5) on the 256×256 canvas — flared lotus-petal outer wings,
 * proud rounded central spine, smooth inner calyx fillets, and a clean rounded
 * stem base with no dot underneath.
 */
export function buildPsiPath(cx = 128, cy = 124.5, scale = 1) {
  const tx = (dx) => f2(cx + dx * scale);
  const ty = (dy) => f2(cy + dy * scale);
  // All coordinates are exact mirror-symmetric offsets (dx, dy) around (cx, cy).
  return [
    `M ${tx(-3.3)} ${ty(-22.5)}`,
    `C ${tx(-3.3)} ${ty(-24.6)}, ${tx(-1.85)} ${ty(-26.0)}, ${tx(0)} ${ty(-26.0)}`,
    `C ${tx(1.85)} ${ty(-26.0)}, ${tx(3.3)} ${ty(-24.6)}, ${tx(3.3)} ${ty(-22.5)}`,
    `L ${tx(3.3)} ${ty(5.4)}`,
    `C ${tx(9.2)} ${ty(4.5)}, ${tx(13.0)} ${ty(-0.1)}, ${tx(13.3)} ${ty(-8.0)}`,
    `C ${tx(13.5)} ${ty(-12.6)}, ${tx(15.0)} ${ty(-16.5)}, ${tx(18.0)} ${ty(-19.2)}`,
    `C ${tx(19.4)} ${ty(-20.5)}, ${tx(21.6)} ${ty(-20.1)}, ${tx(22.4)} ${ty(-18.5)}`,
    `C ${tx(23.1)} ${ty(-17.1)}, ${tx(22.7)} ${ty(-15.4)}, ${tx(21.5)} ${ty(-13.9)}`,
    `C ${tx(20.0)} ${ty(-12.0)}, ${tx(19.4)} ${ty(-9.4)}, ${tx(19.2)} ${ty(-6.0)}`,
    `C ${tx(18.7)} ${ty(5.5)}, ${tx(11.8)} ${ty(11.8)}, ${tx(3.3)} ${ty(12.6)}`,
    `L ${tx(3.3)} ${ty(22.5)}`,
    `C ${tx(3.3)} ${ty(24.6)}, ${tx(1.85)} ${ty(26.0)}, ${tx(0)} ${ty(26.0)}`,
    `C ${tx(-1.85)} ${ty(26.0)}, ${tx(-3.3)} ${ty(24.6)}, ${tx(-3.3)} ${ty(22.5)}`,
    `L ${tx(-3.3)} ${ty(12.6)}`,
    `C ${tx(-11.8)} ${ty(11.8)}, ${tx(-18.7)} ${ty(5.5)}, ${tx(-19.2)} ${ty(-6.0)}`,
    `C ${tx(-19.4)} ${ty(-9.4)}, ${tx(-20.0)} ${ty(-12.0)}, ${tx(-21.5)} ${ty(-13.9)}`,
    `C ${tx(-22.7)} ${ty(-15.4)}, ${tx(-23.1)} ${ty(-17.1)}, ${tx(-22.4)} ${ty(-18.5)}`,
    `C ${tx(-21.6)} ${ty(-20.1)}, ${tx(-19.4)} ${ty(-20.5)}, ${tx(-18.0)} ${ty(-19.2)}`,
    `C ${tx(-15.0)} ${ty(-16.5)}, ${tx(-13.5)} ${ty(-12.6)}, ${tx(-13.3)} ${ty(-8.0)}`,
    `C ${tx(-13.0)} ${ty(-0.1)}, ${tx(-9.2)} ${ty(4.5)}, ${tx(-3.3)} ${ty(5.4)}`,
    "Z",
  ].join(" ");
}

/**
 * Generates the standalone transparent Liquid Glass #23 mark SVG.
 *
 * @param {object} [options]
 * @param {string} [options.uid="psy"]
 * @param {number} [options.viewBoxSize=256]
 * @param {number} [options.markScale=1] - Optional uniform scale around (128, 125)
 * @param {number} [options.translateY=0] - Optional vertical shift in 256-space
 * @param {boolean} [options.withShadow=true]
 */
export function renderBrandMarkSvg(options = {}) {
  const uid = options.uid ?? "psy";
  const markScale = options.markScale ?? 1;
  const translateY = options.translateY ?? 0;
  const withShadow = options.withShadow ?? true;
  const order = [-3, 3, -2, 2, -1, 1, 0];

  const glassGrads = BRAND_COLORS.map((hex, i) => {
    const hi = shadeHex(hex, 0.13, 0.016, 10);
    const mid = shadeHex(hex, 0.04, 0.012, 3);
    const lo = shadeHex(hex, -0.05, 0.018, -7);
    return `<linearGradient id="${uid}-gg${i}" x1="80%" y1="0%" x2="20%" y2="100%">
      <stop offset="0%" stop-color="${hi}"/>
      <stop offset="48%" stop-color="${mid}"/>
      <stop offset="100%" stop-color="${lo}"/>
    </linearGradient>`;
  }).join("");

  const shadowDef = withShadow
    ? `<filter id="${uid}-sh" x="-16%" y="-16%" width="132%" height="138%">
        <feDropShadow dx="0" dy="4" stdDeviation="4.5" flood-color="#000000" flood-opacity="0.38"/>
      </filter>`
    : "";

  const defs = `<defs>
    ${glassGrads}
    <linearGradient id="${uid}-sheen" x1="50%" y1="0%" x2="50%" y2="100%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.32"/>
      <stop offset="36%" stop-color="#ffffff" stop-opacity="0.06"/>
      <stop offset="76%" stop-color="#ffffff" stop-opacity="0.0"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0.15"/>
    </linearGradient>
    <linearGradient id="${uid}-fresnel" x1="30%" y1="0%" x2="70%" y2="100%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.96"/>
      <stop offset="48%" stop-color="#ffffff" stop-opacity="0.50"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0.88"/>
    </linearGradient>
    ${shadowDef}
  </defs>`;

  const cardsSvg = order.map((index) => {
    const isHero = index === 0;
    const colorIdx = index + 3;
    const pose = poseForCard(index, 1);
    const d = pointsToPath(buildCurvedCardPoints(pose, 0));
    const op = isHero ? 0.77 : 0.72;
    const rimSw = isHero ? 2.55 : 2.05;
    const bevel = isHero
      ? `<path d="${pointsToPath(buildCurvedCardPoints(pose, 0.055))}" fill="none" stroke="rgba(255,255,255,0.24)" stroke-width="1.15" stroke-linejoin="round"/>`
      : "";
    return `<g>
      <path d="${d}" fill="url(#${uid}-gg${colorIdx})" fill-opacity="${op}" stroke="url(#${uid}-fresnel)" stroke-width="${rimSw}" stroke-linejoin="round"/>
      <path d="${d}" fill="url(#${uid}-sheen)"/>
      ${bevel}
    </g>`;
  }).join("");

  const psiPath = buildPsiPath(128, 124.5, 1.03);
  const psi = `<path d="${psiPath}" fill="#ffffff"/>`;

  const xf =
    markScale !== 1 || translateY !== 0
      ? ` transform="translate(128 ${f2(125 + translateY)}) scale(${f2(markScale)}) translate(-128 -125)"`
      : "";
  const flt = withShadow ? ` filter="url(#${uid}-sh)"` : "";

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">${defs}<g${flt}${xf}>${cardsSvg}${psi}</g></svg>`;
}

/**
 * Generates a monochrome (single-colour) brand mark SVG without filters,
 * suited for vector editors, print, and single-ink overlays.
 *
 * @param {object} [options]
 * @param {string} [options.uid="psymono"]
 * @param {string} [options.color="#ffffff"]
 * @param {number} [options.petalOpacity]
 * @param {number} [options.heroOpacity]
 * @param {number} [options.markScale=1.06]
 * @param {number} [options.translateY=2]
 */
export function renderMonochromeMarkSvg(options = {}) {
  const color = options.color ?? "#ffffff";
  const hex = color.replace("#", "");
  const isLight =
    hex.length === 6
      ? (Number.parseInt(hex.slice(0, 2), 16) * 299 +
          Number.parseInt(hex.slice(2, 4), 16) * 587 +
          Number.parseInt(hex.slice(4, 6), 16) * 114) /
          1000 >=
        128
      : true;
  const petalOpacity = options.petalOpacity ?? (isLight ? 0.16 : 0.10);
  const heroOpacity = options.heroOpacity ?? (isLight ? 0.28 : 0.18);
  const markScale = options.markScale ?? 1.06;
  const translateY = options.translateY ?? 2;
  const order = [-3, 3, -2, 2, -1, 1, 0];

  const cardsSvg = order
    .map((index) => {
      const isHero = index === 0;
      const pose = poseForCard(index, 1);
      const d = pointsToPath(buildCurvedCardPoints(pose, 0));
      const fillOp = isHero ? heroOpacity : petalOpacity;
      const rimSw = isHero ? 2.55 : 2.05;
      return `<path d="${d}" fill="${color}" fill-opacity="${fillOp}" stroke="${color}" stroke-width="${rimSw}" stroke-linejoin="round"/>`;
    })
    .join("");

  const psiPath = buildPsiPath(128, 124.5, 1.03);
  const psi = `<path d="${psiPath}" fill="${color}"/>`;

  const xf =
    markScale !== 1 || translateY !== 0
      ? ` transform="translate(128 ${f2(125 + translateY)}) scale(${f2(markScale)}) translate(-128 -125)"`
      : "";

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><g${xf}>${cardsSvg}${psi}</g></svg>`;
}

/**
 * Generates an App Icon SVG:
 * - `fullBleed: true`  -> Full 256×256 opaque slate-glass square (for iOS AppIcon.xcassets)
 * - `fullBleed: false` -> Rounded squircle (for Web `/appicon.png` & social previews)
 */
export function renderAppIconSvg(options = {}) {
  const uid = options.uid ?? "psyicon";
  const fullBleed = options.fullBleed ?? false;
  const innerMark = renderBrandMarkSvg({
    uid: `${uid}m`,
    markScale: fullBleed ? 0.96 : 0.87,
    translateY: fullBleed ? 2 : 2,
    withShadow: true,
  })
    .replace(/^<svg[^>]*>/, "")
    .replace(/<\/svg>\s*$/, "");

  const bgDefs = `<defs>
    <radialGradient id="${uid}-glow" cx="50%" cy="34%" r="68%">
      <stop offset="0%" stop-color="#2c3c52"/>
      <stop offset="56%" stop-color="#182231"/>
      <stop offset="100%" stop-color="#0d121a"/>
    </radialGradient>
    <radialGradient id="${uid}-aura" cx="50%" cy="48%" r="48%">
      <stop offset="0%" stop-color="#63addd" stop-opacity="0.18"/>
      <stop offset="65%" stop-color="#898cc8" stop-opacity="0.06"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
    </radialGradient>
    ${
      fullBleed
        ? ""
        : `<clipPath id="${uid}-sq"><rect x="12" y="12" width="232" height="232" rx="54"/></clipPath>`
    }
  </defs>`;

  if (fullBleed) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">
      ${bgDefs}
      <rect width="256" height="256" fill="url(#${uid}-glow)"/>
      <rect width="256" height="256" fill="url(#${uid}-aura)"/>
      ${innerMark}
    </svg>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">
    ${bgDefs}
    <rect x="12" y="12" width="232" height="232" rx="54" fill="url(#${uid}-glow)"/>
    <g clip-path="url(#${uid}-sq)">
      <rect x="12" y="12" width="232" height="232" fill="url(#${uid}-aura)"/>
      ${innerMark}
    </g>
    <rect x="13" y="13" width="230" height="230" rx="53" fill="none" stroke="rgba(255,255,255,0.20)" stroke-width="2"/>
  </svg>`;
}
