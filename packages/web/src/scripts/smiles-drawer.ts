/**
 * Lazy-loads SmilesDrawer and renders molecule figures in card headers.
 * Watches for dynamically injected modal content (combo + substance cards).
 */

type SmilesDrawerModule = typeof import("smiles-drawer").default;

const DRAW_OPTIONS = {
  bondLength: 22,
  bondThickness: 1.1,
  shortBondLength: 0.6,
  bondSpacing: 3.2,
  fontSizeLarge: 6.3,
  explicitHydrogens: false,
  compactDrawing: true,
  padding: 8,
  themes: {
    "psy-dark": {
      FOREGROUND: "#f5f5f5",
      BACKGROUND: "transparent",
      C: "#f5f5f5",
      O: "#e74c3c",
      N: "#3498db",
      F: "#27ae60",
      CL: "#16a085",
      BR: "#d35400",
      I: "#8e44ad",
      P: "#d35400",
      S: "#f1c40f",
      B: "#e67e22",
      SI: "#e67e22",
      H: "#888888",
    },
    "psy-light": {
      FOREGROUND: "#171813",
      BACKGROUND: "transparent",
      C: "#171813",
      O: "#c0392b",
      N: "#2471a3",
      F: "#1e8449",
      CL: "#117a65",
      BR: "#ba4a00",
      I: "#6c3483",
      P: "#ba4a00",
      S: "#d4ac0d",
      B: "#ca6f1e",
      SI: "#ca6f1e",
      H: "#62665b",
    },
  },
} as const;

let drawerModule: SmilesDrawerModule | null = null;
let themeObserver: MutationObserver | null = null;
let contentObserver: MutationObserver | null = null;
let initialised = false;

function getColorScheme(): "light" | "dark" {
  const scheme = document.documentElement.getAttribute("data-color-scheme");
  return scheme === "light" ? "light" : "dark";
}

function getThemeName(): "psy-light" | "psy-dark" {
  return getColorScheme() === "light" ? "psy-light" : "psy-dark";
}

async function loadDrawer(): Promise<SmilesDrawerModule> {
  if (!drawerModule) {
    const module = await import("smiles-drawer");
    drawerModule = module.default;
  }
  return drawerModule;
}

function parseSmilesList(root: HTMLElement): string[] {
  const smiles = root.dataset.smiles;
  return smiles ? smiles.split("|") : [];
}

const DEFAULT_FRAME_SIZE = 224;
const LABEL_GAP = 10;
const COMBO_PAD = 16;
const MIN_COMBO_VIEW_W = 110;
const MIN_COMBO_VIEW_H = 72;

const VALENCE: Record<string, number> = {
  C: 4,
  N: 3,
  O: 2,
  S: 6,
  Cl: 1,
  F: 1,
  Br: 1,
  I: 1,
  P: 3,
  B: 3,
};

const BOND_ORDER: Record<string, number> = {
  "-": 1,
  "/": 1,
  "\\": 1,
  "=": 2,
  "#": 3,
};

type PreprocessorVertex = {
  position: { x: number; y: number };
  value: {
    element: string;
    isPartOfAromaticRing?: boolean;
    bracket?: { hcount?: number; charge?: number } | null;
  };
};

type PreprocessorEdge = {
  sourceId: number;
  targetId: number;
  bondType: string;
  isPartOfAromaticRing?: boolean;
};

type PreprocessorRing = {
  members: number[];
};

type ComboAtomLabel = {
  x: number;
  y: number;
  anchor: "start" | "middle" | "end";
  parts: Array<{ text: string; sub?: boolean; sup?: boolean }>;
  element: string;
  hydrogenAbove?: boolean;
  hydrogenBelow?: boolean;
};

type ComboMoleculeDrawing = {
  viewBox: string;
  bonds: string[];
  labels: ComboAtomLabel[];
};

const comboDrawingCache = new Map<string, ComboMoleculeDrawing>();

const round = (value: number): number => Math.round(value * 10) / 10;

function stripChiralCarbons(smiles: string): string {
  return smiles.replace(/\[C@@?H?\]/g, "C");
}

function computeComboDrawing(
  module: SmilesDrawerModule,
  rawSmiles: string
): ComboMoleculeDrawing {
  const cached = comboDrawingCache.get(rawSmiles);
  if (cached) return cached;

  const smiles = stripChiralCarbons(rawSmiles);
  const drawer = new module.SvgDrawer({
    bondLength: 30,
    compactDrawing: false,
    terminalCarbons: true,
    explicitHydrogens: false,
  });
  const preprocessor = drawer.preprocessor as unknown as {
    initDraw: (
      tree: unknown,
      theme: string,
      infoOnly: boolean,
      highlights: unknown[]
    ) => void;
    processGraph: () => void;
    getRingbondType: (
      vertexA: PreprocessorVertex,
      vertexB: PreprocessorVertex
    ) => string | null;
    bridgedRing?: boolean;
    graph: { vertices: PreprocessorVertex[]; edges: PreprocessorEdge[] };
    rings: PreprocessorRing[];
  };

  preprocessor.initDraw(module.Parser.parse(smiles, {}), "light", false, []);
  preprocessor.processGraph();

  const { vertices, edges } = preprocessor.graph;
  const points = vertices.map((vertex) => ({
    x: vertex.position.x,
    y: vertex.position.y,
    el: vertex.value.element,
    aromatic: Boolean(vertex.value.isPartOfAromaticRing),
    bracket: vertex.value.bracket ?? null,
    valence: 0,
  }));

  const rawBonds = edges.map((edge) => {
    const vertexA = vertices[edge.sourceId]!;
    const vertexB = vertices[edge.targetId]!;
    const isRingDouble =
      edge.bondType === "=" ||
      preprocessor.getRingbondType(vertexA, vertexB) === "=" ||
      Boolean(edge.isPartOfAromaticRing && preprocessor.bridgedRing);
    const order = isRingDouble ? 2 : (BOND_ORDER[edge.bondType] ?? 1);
    points[edge.sourceId]!.valence += order;
    points[edge.targetId]!.valence += order;
    const ring = preprocessor.rings.find(
      (item) =>
        item.members.includes(edge.sourceId) &&
        item.members.includes(edge.targetId)
    );
    return { a: edge.sourceId, b: edge.targetId, order, ring };
  });

  // Orient wider than tall so each molecule fills its landscape half-card slot.
  let best = { ratio: -Infinity, angle: 0 };
  for (let degrees = 0; degrees < 180; degrees += 30) {
    const angle = (degrees * Math.PI) / 180;
    const turned = points.map(
      ({ x, y }) =>
        [
          x * Math.cos(angle) - y * Math.sin(angle),
          x * Math.sin(angle) + y * Math.cos(angle),
        ] as const
    );
    const spanX =
      Math.max(...turned.map((p) => p[0])) -
      Math.min(...turned.map((p) => p[0]));
    const spanY =
      Math.max(...turned.map((p) => p[1])) -
      Math.min(...turned.map((p) => p[1]));
    const ratio = spanX / (spanY + 1);
    if (ratio > best.ratio + 0.01) best = { ratio, angle };
  }

  const turn = ({ x, y }: { x: number; y: number }) => ({
    x: x * Math.cos(best.angle) - y * Math.sin(best.angle),
    y: x * Math.sin(best.angle) + y * Math.cos(best.angle),
  });
  const turned = points.map(turn);
  const minX = Math.min(...turned.map((p) => p.x));
  const minY = Math.min(...turned.map((p) => p.y));
  const at = (p: { x: number; y: number }): [number, number] => [
    round(p.x - minX),
    round(p.y - minY),
  ];

  const atoms = points.map((point, index) => {
    const [x, y] = at(turned[index]!);
    const charge = point.bracket?.charge ?? 0;
    if (point.el === "C" && charge === 0) {
      return { x, y, labeled: false as const, el: "C", hydrogens: 0, charge: 0 };
    }
    const hydrogens = point.bracket
      ? (point.bracket.hcount ?? 0)
      : point.el === "S" || (point.el === "N" && point.aromatic)
        ? 0
        : Math.max(0, (VALENCE[point.el] ?? 0) - point.valence);
    return { x, y, labeled: true as const, el: point.el, hydrogens, charge };
  });

  const neighbours = atoms.map((_, i) =>
    rawBonds.flatMap(({ a, b }) => (a === i ? [b] : b === i ? [a] : []))
  );

  const bonds = rawBonds.flatMap(({ a, b, order, ring }) => {
    let x1 = atoms[a]!.x;
    let y1 = atoms[a]!.y;
    let x2 = atoms[b]!.x;
    let y2 = atoms[b]!.y;
    const length = Math.hypot(x2 - x1, y2 - y1);
    if (length === 0) return [];
    const ux = (x2 - x1) / length;
    const uy = (y2 - y1) / length;
    const startGap = atoms[a]!.labeled ? LABEL_GAP : 0;
    const endGap = atoms[b]!.labeled ? LABEL_GAP : 0;
    x1 += ux * startGap;
    y1 += uy * startGap;
    x2 -= ux * endGap;
    y2 -= uy * endGap;

    const line = (
      offsetX: number,
      offsetY: number,
      trimStart = 0,
      trimEnd = 0
    ) =>
      `M${round(x1 + offsetX + ux * trimStart)} ${round(y1 + offsetY + uy * trimStart)}L${round(x2 + offsetX - ux * trimEnd)} ${round(y2 + offsetY - uy * trimEnd)}`;

    if (order === 1) return [line(0, 0)];
    let nx = -uy;
    let ny = ux;
    if (order === 3) {
      return [line(0, 0) + line(nx * 4.4, ny * 4.4) + line(-nx * 4.4, -ny * 4.4)];
    }
    if (ring) {
      const members = ring.members.map((id) => turned[id]!);
      const [ringX, ringY] = at({
        x: members.reduce((sum, p) => sum + p.x, 0) / members.length,
        y: members.reduce((sum, p) => sum + p.y, 0) / members.length,
      });
      if ((ringX - x1) * nx + (ringY - y1) * ny < 0) {
        nx = -nx;
        ny = -ny;
      }
      return [
        line(0, 0) +
          line(nx * 5.5, ny * 5.5, startGap ? 0 : 4, endGap ? 0 : 4),
      ];
    }
    return [line(nx * 2.7, ny * 2.7) + line(-nx * 2.7, -ny * 2.7)];
  });

  const labels: ComboAtomLabel[] = atoms.flatMap((atom, i) => {
    if (!atom.labeled) return [];
    const { x, y, el, hydrogens, charge } = atom;
    const around = neighbours[i]!.map((n) => atoms[n]!);
    const dx = around.reduce((sum, n) => sum + n.x - x, 0);
    const dy = around.reduce((sum, n) => sum + n.y - y, 0);
    const chargePart =
      charge !== 0
        ? [
            {
              text:
                (Math.abs(charge) > 1 ? String(Math.abs(charge)) : "") +
                (charge > 0 ? "+" : "−"),
              sup: true,
            },
          ]
        : [];
    const heavy = [{ text: el }, ...chargePart];
    const hydrogen = hydrogens
      ? [
          { text: "H" },
          ...(hydrogens > 1 ? [{ text: String(hydrogens), sub: true }] : []),
        ]
      : [];
    if (!hydrogens) {
      return [{ x, y, anchor: "middle" as const, parts: heavy, element: el }];
    }
    if (around.length > 1) {
      const above = dy > 0;
      return [
        {
          x,
          y,
          anchor: "middle" as const,
          parts: heavy,
          element: el,
          hydrogenAbove: above,
          hydrogenBelow: !above,
        },
      ];
    }
    return dx > 0
      ? [
          {
            x: x + 5.5,
            y,
            anchor: "end" as const,
            parts: [...hydrogen, ...heavy],
            element: el,
          },
        ]
      : [
          {
            x: x - 5.5,
            y,
            anchor: "start" as const,
            parts: [...heavy, ...hydrogen],
            element: el,
          },
        ];
  });

  const xs = atoms.map((a) => a.x);
  const ys = atoms.map((a) => a.y);
  const rawW = Math.max(...xs) - Math.min(...xs) + COMBO_PAD * 2;
  const rawH = Math.max(...ys) - Math.min(...ys) + COMBO_PAD * 2;
  const viewW = Math.max(rawW, MIN_COMBO_VIEW_W);
  const viewH = Math.max(rawH, MIN_COMBO_VIEW_H);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const viewBox = [cx - viewW / 2, cy - viewH / 2, viewW, viewH]
    .map(round)
    .join(" ");

  const drawing: ComboMoleculeDrawing = { viewBox, bonds, labels };
  comboDrawingCache.set(rawSmiles, drawing);
  return drawing;
}

function renderComboSvg(svg: SVGSVGElement, drawing: ComboMoleculeDrawing): void {
  const ns = "http://www.w3.org/2000/svg";
  svg.setAttribute("viewBox", drawing.viewBox);
  svg.classList.add("gd-mol");
  svg.replaceChildren();

  const bondsGroup = document.createElementNS(ns, "g");
  bondsGroup.setAttribute("class", "gd-mol__bonds");
  drawing.bonds.forEach((d, index) => {
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", d);
    path.setAttribute("pathLength", "1");
    path.style.setProperty("--i", String(index));
    bondsGroup.appendChild(path);
  });

  const atomsGroup = document.createElementNS(ns, "g");
  atomsGroup.setAttribute("class", "gd-mol__atoms");
  for (const label of drawing.labels) {
    const group = document.createElementNS(ns, "g");
    group.setAttribute(
      "class",
      `gd-mol__atom gd-mol__atom--${label.element.toLowerCase()}`
    );

    const text = document.createElementNS(ns, "text");
    text.setAttribute("x", String(label.x));
    text.setAttribute("y", String(label.y));
    text.setAttribute("text-anchor", label.anchor);
    text.setAttribute("dominant-baseline", "central");

    for (const part of label.parts) {
      const tspan = document.createElementNS(ns, "tspan");
      if (part.sub) {
        tspan.setAttribute("font-size", "10");
        tspan.setAttribute("dy", "4");
      } else if (part.sup) {
        tspan.setAttribute("font-size", "10");
        tspan.setAttribute("dy", "-4");
      }
      tspan.textContent = part.text;
      text.appendChild(tspan);
    }
    group.appendChild(text);

    if (label.hydrogenAbove || label.hydrogenBelow) {
      const hText = document.createElementNS(ns, "text");
      hText.setAttribute("x", String(label.x));
      hText.setAttribute(
        "y",
        String(label.y + (label.hydrogenAbove ? -14 : 14))
      );
      hText.setAttribute("text-anchor", "middle");
      hText.setAttribute("dominant-baseline", "central");
      hText.textContent = "H";
      group.appendChild(hText);
    }

    atomsGroup.appendChild(group);
  }

  svg.append(bondsGroup, atomsGroup);
}

function getFrameSize(element: HTMLElement, fallback: number): number {
  const size = Math.max(element.clientWidth, element.clientHeight);
  return size > 0 ? size : fallback;
}

function getDrawTarget(element: HTMLElement): HTMLElement {
  return element.querySelector<HTMLElement>(".molecule-frame") ?? element;
}

function waitForLayout(root: HTMLElement): Promise<void> {
  const frame = getDrawTarget(root);
  if (getFrameSize(frame, 0) > 0) {
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => resolve());
    });
  });
}

function getSquareDrawSize(
  element: HTMLElement,
  fallback: number
): { width: number; height: number } {
  const size = getFrameSize(element, fallback);
  return { width: size, height: size };
}

function createDrawer(
  module: SmilesDrawerModule,
  width: number,
  height: number
): InstanceType<SmilesDrawerModule["SmiDrawer"]> {
  return new module.SmiDrawer({
    ...DRAW_OPTIONS,
    width,
    height,
  });
}

async function drawSmiles(
  svg: SVGSVGElement,
  smiles: string,
  width: number,
  height: number
): Promise<void> {
  const module = await loadDrawer();
  const drawer = createDrawer(module, width, height);
  await new Promise<void>((resolve, reject) => {
    drawer.draw(
      smiles,
      svg,
      getThemeName(),
      () => resolve(),
      (error: unknown) => reject(error)
    );
  });
}

function guardHdrImage(root: HTMLElement): void {
  const img = root.querySelector<HTMLImageElement>(".molecule-hdr");
  if (!img || img.dataset.hdrGuarded === "true") return;
  img.dataset.hdrGuarded = "true";
  const fail = () => {
    if (img.currentSrc && img.currentSrc.endsWith(".avif")) {
      img.dataset.hdrFailed = "true";
    }
  };
  img.addEventListener("error", fail, { once: true });
  if (img.complete && img.naturalWidth === 0 && img.currentSrc.endsWith(".avif")) {
    img.dataset.hdrFailed = "true";
  }
}

async function renderMoleculeFigure(root: HTMLElement): Promise<void> {
  guardHdrImage(root);
  if (root.dataset.moleculeRendered === "true") return;

  const smilesList = parseSmilesList(root);
  if (!smilesList.some(Boolean)) return;

  const layout = root.dataset.moleculeLayout ?? "single";
  const slots = root.querySelectorAll<HTMLElement>("[data-molecule-slot]");

  if (layout === "combo" && slots.length >= 2) {
    const module = await loadDrawer();
    Array.from(slots).forEach((slot, index) => {
      const smiles = smilesList[index];
      if (!smiles) return;
      const svg = slot.querySelector<SVGSVGElement>(".molecule-svg");
      if (!svg) return;
      renderComboSvg(svg, computeComboDrawing(module, smiles));
    });
  } else {
    await waitForLayout(root);
    const smiles = smilesList[0];
    if (!smiles) return;
    const frame = getDrawTarget(root);
    const svg = frame.querySelector<SVGSVGElement>(".molecule-svg");
    if (!svg) return;
    const { width, height } = getSquareDrawSize(frame, DEFAULT_FRAME_SIZE);
    await drawSmiles(svg, smiles, width, height);
  }

  root.dataset.moleculeRendered = "true";
}

function scanAndRender(root: ParentNode = document): void {
  const figures = root.querySelectorAll<HTMLElement>(
    ".molecule-figure:not([data-molecule-rendered='true'])"
  );
  for (const figure of figures) {
    void renderMoleculeFigure(figure).catch(() => {
      figure.dataset.moleculeRendered = "error";
    });
  }
}

function redrawAll(): void {
  const figures = document.querySelectorAll<HTMLElement>(
    ".molecule-figure:not([data-molecule-layout='combo'])"
  );
  for (const figure of figures) {
    delete figure.dataset.moleculeRendered;
    const svgs = figure.querySelectorAll("svg");
    for (const svg of svgs) {
      svg.replaceChildren();
    }
  }
  scanAndRender();
}

function observeThemeChanges(): void {
  if (themeObserver) return;
  themeObserver = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (
        mutation.type === "attributes" &&
        mutation.attributeName === "data-color-scheme"
      ) {
        redrawAll();
        return;
      }
    }
  });
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-color-scheme"],
  });
}

function observeContentChanges(): void {
  if (contentObserver) return;
  contentObserver = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      for (const node of mutation.addedNodes) {
        if (!(node instanceof HTMLElement)) continue;
        if (node.matches(".molecule-figure")) {
          void renderMoleculeFigure(node).catch(() => {
            node.dataset.moleculeRendered = "error";
          });
        } else {
          scanAndRender(node);
        }
      }
    }
  });
  contentObserver.observe(document.body, { childList: true, subtree: true });
}

export function initSmilesDrawer(): void {
  if (initialised) return;
  initialised = true;

  observeThemeChanges();
  observeContentChanges();
  scanAndRender();
}
