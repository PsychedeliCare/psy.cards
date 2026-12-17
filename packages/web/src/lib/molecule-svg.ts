/**
 * Turns the precomputed 2D structures in data/guides/molecules.json into SVG
 * primitives, so guide pages can draw (and animate) molecules at build time.
 */
import molecules from "../data/guides/molecules.json" with { type: "json" };

type Atom = [number, number] | [number, number, string, number];
type Bond = [number, number] | [number, number, number] | [number, number, number, number, number];
type Molecule = { smiles: string; atoms: Atom[]; bonds: Bond[] };

export type MoleculeDrawing = {
  viewBox: string;
  /** One path per bond (double bonds have two subpaths). */
  bonds: string[];
  labels: Array<{ x: number; y: number; anchor: "start" | "middle" | "end"; parts: Array<{ text: string; sub?: boolean }>; element: string; hydrogenAbove?: boolean; hydrogenBelow?: boolean }>;
};

const LABEL_GAP = 10;
const PAD = 16;
const round = (value: number) => Math.round(value * 10) / 10;

export function drawMolecule(id: string, omitBonds: number[] = []): MoleculeDrawing {
  const molecule = (molecules as unknown as Record<string, Molecule>)[id];
  if (!molecule) throw new Error(`No 2D structure for "${id}" in molecules.json`);
  const { atoms, bonds } = molecule;
  const neighbours = atoms.map((_, i) => bonds.flatMap(([a, b]) => (a === i ? [b] : b === i ? [a] : [])));
  const dropped = new Set(omitBonds);
  const droppedAtoms = new Set(omitBonds.map((index) => bonds[index]!).flatMap(([a, b]) => [a, b].filter((i) => neighbours[i]!.length === 1)));

  const paths = bonds.flatMap((bond, index) => {
    if (dropped.has(index)) return [];
    const [from, to, order = 1, ringX, ringY] = bond;
    let [x1, y1] = atoms[from]!;
    let [x2, y2] = atoms[to]!;
    const length = Math.hypot(x2 - x1, y2 - y1);
    const ux = (x2 - x1) / length;
    const uy = (y2 - y1) / length;
    const startGap = atoms[from]!.length > 2 ? LABEL_GAP : 0;
    const endGap = atoms[to]!.length > 2 ? LABEL_GAP : 0;
    x1 += ux * startGap; y1 += uy * startGap;
    x2 -= ux * endGap; y2 -= uy * endGap;
    const line = (offsetX: number, offsetY: number, trimStart = 0, trimEnd = 0) =>
      `M${round(x1 + offsetX + ux * trimStart)} ${round(y1 + offsetY + uy * trimStart)}L${round(x2 + offsetX - ux * trimEnd)} ${round(y2 + offsetY - uy * trimEnd)}`;
    if (order !== 2) return [line(0, 0)];
    let nx = -uy;
    let ny = ux;
    if (ringX !== undefined && ringY !== undefined) {
      if ((ringX - x1) * nx + (ringY - y1) * ny < 0) { nx = -nx; ny = -ny; }
      return [line(0, 0) + line(nx * 5.5, ny * 5.5, startGap ? 0 : 4, endGap ? 0 : 4)];
    }
    return [line(nx * 2.7, ny * 2.7) + line(-nx * 2.7, -ny * 2.7)];
  });

  const labels: MoleculeDrawing["labels"] = atoms.flatMap((atom, i) => {
    if (atom.length === 2 || droppedAtoms.has(i)) return [];
    const [x, y, element, hydrogens] = atom;
    const around = neighbours[i]!.map((n) => atoms[n]!);
    const dx = around.reduce((sum, n) => sum + n[0] - x, 0);
    const dy = around.reduce((sum, n) => sum + n[1] - y, 0);
    const heavy = { text: element };
    const hydrogen = hydrogens ? [{ text: "H" }, ...(hydrogens > 1 ? [{ text: String(hydrogens), sub: true }] : [])] : [];
    if (!hydrogens) return [{ x, y, anchor: "middle" as const, parts: [heavy], element }];
    if (around.length > 1) {
      const above = dy > 0;
      return [{ x, y, anchor: "middle" as const, parts: [heavy], element, hydrogenAbove: above, hydrogenBelow: !above }];
    }
    return dx > 0
      ? [{ x: x + 5.5, y, anchor: "end" as const, parts: [...hydrogen, heavy], element }]
      : [{ x: x - 5.5, y, anchor: "start" as const, parts: [heavy, ...hydrogen], element }];
  });

  const kept = atoms.filter((_, i) => !droppedAtoms.has(i));
  const xs = kept.map((atom) => atom[0]);
  const ys = kept.map((atom) => atom[1]);
  const left = Math.min(...xs) - PAD;
  const top = Math.min(...ys) - PAD;
  return {
    viewBox: [left, top, Math.max(...xs) + PAD - left, Math.max(...ys) + PAD - top].map(round).join(" "),
    bonds: paths,
    labels,
  };
}
