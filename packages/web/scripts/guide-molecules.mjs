/**
 * Lays out the molecules of the guides (src/data/guides/) once, so the slides
 * can draw them as plain SVG at build time: no script in the browser, and
 * every bond is an element of its own that CSS can animate.
 *
 * SmilesDrawer (which also draws the substance cards) computes the positions.
 * Only run this when a molecule is added or changed:
 *
 *   node scripts/guide-molecules.mjs
 */
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";

const { window } = new JSDOM("<!doctype html><body></body>");
Object.assign(globalThis, { window, document: window.document });
// The package's source entry has extensionless imports, which Node can't resolve.
await import("smiles-drawer/dist/smiles-drawer.js");
const SmilesDrawer = window.SmilesDrawer ?? globalThis.SmilesDrawer ?? window.SmiDrawer;

/** id -> SMILES. The structures are those shown in the chemsex deck. */
const MOLECULES = {
  methamphetamine: "CC(CC1=CC=CC=C1)NC",
  "2-mmc": "CC(C(=O)C1=CC=CC=C1C)NC",
  "3-mmc": "CC(C(=O)C1=CC=CC(=C1)C)NC",
  "4-mmc": "CC(C(=O)C1=CC=C(C=C1)C)NC",
  mdpv: "CCCC(C(=O)C1=CC2=C(C=C1)OCO2)N3CCCC3",
  "a-pvp": "CCCC(C(=O)C1=CC=CC=C1)N2CCCC2",
  "a-php": "CCCCC(C(=O)C1=CC=CC=C1)N2CCCC2",
  mdphp: "CCCCC(C(=O)C1=CC2=C(C=C1)OCO2)N3CCCC3",
  alcohol: "CCO",
  gbl: "C1CC(=O)OC1",
  bdo: "C(CCO)CO",
  ghb: "C(CC(=O)O)CO",
  cocaine: "CN1C2CCC1C(C(C2)OC(=O)C3=CC=CC=C3)C(=O)OC",
  mdma: "CC(CC1=CC2=C(C=C1)OCO2)NC",
  ketamine: "CNC1(CCCCC1=O)C2=CC=CC=C2Cl",
  poppers: "CC(C)ON=O",
  sildenafil: "CCCC1=NN(C2=C1N=C(NC2=O)C3=C(C=CC(=C3)S(=O)(=O)N4CCN(CC4)C)OCC)C",
  tadalafil: "CN1CC(=O)N2C(C1=O)CC3=C(C2C4=CC5=C(C=C4)OCO5)NC6=CC=CC=C36",
  tramadol: "CN(C)CC1CCCCC1(C2=CC(=CC=C2)OC)O",
};

const VALENCE = { C: 4, N: 3, O: 2, S: 6, Cl: 1 };
const ORDER = { "-": 1, "/": 1, "\\": 1, "=": 2, "#": 3 };
const round = (value) => Math.round(value * 10) / 10;

function layout(smiles) {
  const drawer = new SmilesDrawer.SvgDrawer({ bondLength: 30, compactDrawing: false, terminalCarbons: true, explicitHydrogens: false });
  const { preprocessor } = drawer;
  preprocessor.initDraw(SmilesDrawer.Parser.parse(smiles, {}), "light", false, []);
  preprocessor.processGraph();
  const { vertices, edges } = preprocessor.graph;
  const points = vertices.map((vertex) => ({ x: vertex.position.x, y: vertex.position.y, el: vertex.value.element, valence: 0 }));
  const bonds = edges.map((edge) => {
    const order = ORDER[edge.bondType] ?? 1;
    points[edge.sourceId].valence += order;
    points[edge.targetId].valence += order;
    const ring = preprocessor.rings.find((item) => item.members.includes(edge.sourceId) && item.members.includes(edge.targetId));
    return { a: edge.sourceId, b: edge.targetId, order, ring };
  });
  // Wide rather than tall: the slides give molecules a landscape frame.
  let best = { ratio: -Infinity, angle: 0 };
  for (let degrees = 0; degrees < 180; degrees += 30) {
    const angle = (degrees * Math.PI) / 180;
    const turned = points.map(({ x, y }) => [x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle)]);
    const span = (axis) => Math.max(...turned.map((p) => p[axis])) - Math.min(...turned.map((p) => p[axis]));
    const ratio = span(0) / (span(1) + 1);
    if (ratio > best.ratio + 0.01) best = { ratio, angle };
  }
  const turn = ({ x, y }) => ({ x: x * Math.cos(best.angle) - y * Math.sin(best.angle), y: x * Math.sin(best.angle) + y * Math.cos(best.angle) });
  const turned = points.map(turn);
  const minX = Math.min(...turned.map((p) => p.x));
  const minY = Math.min(...turned.map((p) => p.y));
  const at = (p) => [round(p.x - minX), round(p.y - minY)];
  return {
    atoms: points.map((point, index) => {
      const [x, y] = at(turned[index]);
      const hydrogens = point.el === "S" ? 0 : Math.max(0, (VALENCE[point.el] ?? 0) - point.valence);
      return point.el === "C" ? [x, y] : [x, y, point.el, hydrogens];
    }),
    bonds: bonds.map(({ a, b, order, ring }) => {
      if (order === 1) return [a, b];
      if (!ring) return [a, b, order];
      const members = ring.members.map((id) => turned[id]);
      const centre = { x: members.reduce((sum, p) => sum + p.x, 0) / members.length, y: members.reduce((sum, p) => sum + p.y, 0) / members.length };
      return [a, b, order, ...at(centre)];
    }),
  };
}

const result = Object.fromEntries(Object.entries(MOLECULES).map(([id, smiles]) => [id, { smiles, ...layout(smiles) }]));
const target = fileURLToPath(new URL("../src/data/guides/molecules.json", import.meta.url));
fs.mkdirSync(new URL("../src/data/guides/", import.meta.url), { recursive: true });
fs.writeFileSync(target, `${JSON.stringify(result).replace(/\},"/g, '},\n"')}\n`);
console.log(`guide-molecules: ${Object.keys(result).length} molecules`);
