import substancesData from "../../../../packages/shared/data/substances.json";
import { getExtensionSubstances } from "./extensions";

export type SubstanceStructure = {
  smiles: string;
  compound: string;
  /** When true, the structure is a class representative rather than the substance itself. */
  representative?: boolean;
};

type SubstancesMap = Record<string, SubstanceStructure>;

const substances: SubstancesMap = { ...(substancesData as SubstancesMap) };
for (const ext of getExtensionSubstances()) {
  if (ext.structure) {
    substances[ext.key] = {
      smiles: ext.structure.smiles,
      compound: ext.structure.compound,
      ...(ext.structure.representative ? { representative: true } : {}),
    };
  }
}

export const SMILES_DRAWER_DOI =
  "https://pubs.acs.org/doi/10.1021/acs.jcim.7b00425";

export function getAllSubstanceStructures(): SubstancesMap {
  return substances;
}

export function getSubstanceStructure(
  key: string
): SubstanceStructure | undefined {
  return substances[key];
}

export function getSmilesForKey(key: string): string | undefined {
  return substances[key]?.smiles;
}
