/**
 * Pure TypeScript types and merge / provenance / conflict-detection helpers
 * for the psy.cards composable dataset extension layer.
 *
 * Strictly runtime-agnostic (zero `node:fs` and zero `import.meta.glob`) so it
 * can be imported identically by Vite browser bundles, Astro SSR build-time
 * pages, and Node.js CLI scripts (`build-datapack.mjs`, `render-molecules.mjs`).
 */

export type DataOrigin = "tripsit" | "extension";
export type VerificationStatus = "unreviewed" | "in-review" | "peer-reviewed";

export type ReviewMeta = {
  origin: DataOrigin;
  /** True for TripSit baseline OR extensions with verificationStatus === "peer-reviewed". */
  peerReviewed: boolean;
  verificationStatus: VerificationStatus;
  lastUpdated?: string | null;
  authoredBy?: string | null;
  reviewedBy?: string[] | null;
  reviewedAt?: string | null;
  reviewNotes?: string | null;
};

export const TRIPSIT_REVIEW_META: ReviewMeta = {
  origin: "tripsit",
  peerReviewed: true,
  verificationStatus: "peer-reviewed",
};

export const UNREVIEWED_EXTENSION_META: ReviewMeta = {
  origin: "extension",
  peerReviewed: false,
  verificationStatus: "unreviewed",
};

/** Returns true iff public UI surfaces should render desaturated / unreviewed styling. */
export function isUnreviewed(review?: ReviewMeta | null): boolean {
  return Boolean(review && review.origin === "extension" && !review.peerReviewed);
}

/** Normalizes raw review metadata from JSON into a complete ReviewMeta object. */
export function normalizeReviewMeta(
  raw?: Partial<ReviewMeta> | null,
  defaultOrigin: DataOrigin = "extension"
): ReviewMeta {
  const origin: DataOrigin = raw?.origin ?? defaultOrigin;
  if (origin === "tripsit") {
    return {
      origin: "tripsit",
      peerReviewed: true,
      verificationStatus: "peer-reviewed",
      lastUpdated: raw?.lastUpdated ?? null,
      authoredBy: raw?.authoredBy ?? null,
      reviewedBy: raw?.reviewedBy ?? null,
      reviewedAt: raw?.reviewedAt ?? null,
      reviewNotes: raw?.reviewNotes ?? null,
    };
  }
  const verificationStatus: VerificationStatus =
    raw?.verificationStatus === "peer-reviewed" ||
    raw?.verificationStatus === "in-review" ||
    raw?.verificationStatus === "unreviewed"
      ? raw.verificationStatus
      : raw?.peerReviewed
        ? "peer-reviewed"
        : "unreviewed";
  const peerReviewed =
    typeof raw?.peerReviewed === "boolean"
      ? raw.peerReviewed && verificationStatus === "peer-reviewed"
      : verificationStatus === "peer-reviewed";

  return {
    origin: "extension",
    peerReviewed,
    verificationStatus,
    lastUpdated: raw?.lastUpdated ?? null,
    authoredBy: raw?.authoredBy ?? null,
    reviewedBy: raw?.reviewedBy ?? null,
    reviewedAt: raw?.reviewedAt ?? null,
    reviewNotes: raw?.reviewNotes ?? null,
  };
}

/**
 * Combines an interaction's own review metadata with its two endpoint substances.
 * If either substance is an unreviewed extension, the pair is also treated as
 * an unreviewed extension even if an entry exists.
 */
export function combineReviewMeta(
  entryReview: ReviewMeta,
  substanceA?: ReviewMeta,
  substanceB?: ReviewMeta
): ReviewMeta {
  const anyExtension =
    entryReview.origin === "extension" ||
    substanceA?.origin === "extension" ||
    substanceB?.origin === "extension";
  if (!anyExtension) return TRIPSIT_REVIEW_META;

  const anyUnreviewed =
    isUnreviewed(entryReview) ||
    isUnreviewed(substanceA) ||
    isUnreviewed(substanceB);

  const statuses: VerificationStatus[] = [
    entryReview.origin === "extension" ? entryReview.verificationStatus : "peer-reviewed",
    substanceA?.origin === "extension" ? substanceA.verificationStatus : "peer-reviewed",
    substanceB?.origin === "extension" ? substanceB.verificationStatus : "peer-reviewed",
  ];
  const worstStatus: VerificationStatus = statuses.includes("unreviewed")
    ? "unreviewed"
    : statuses.includes("in-review")
      ? "in-review"
      : "peer-reviewed";

  return {
    ...entryReview,
    origin: "extension",
    peerReviewed: !anyUnreviewed && worstStatus === "peer-reviewed",
    verificationStatus: worstStatus,
  };
}

export type ExtensionGroupName =
  | "psychedelic"
  | "dissociative"
  | "stimulant"
  | "depressant"
  | "antidepressant"
  | "empathogen"
  | "opioid"
  | "cannabinoid";

export type CardKind = "substance" | "mixture" | "non-psychoactive";
export type SpecialCardKind = Exclude<CardKind, "substance">;
export type CardGroupOrKind = ExtensionGroupName | SpecialCardKind;

/** True when an extension entry is a special standalone card excluded from the combination matrix. */
export function isSpecialCardExtension(
  ext?: Pick<ExtensionSubstanceFile, "cardKind" | "excludeFromMatrix"> | null
): boolean {
  return Boolean(ext && (ext.excludeFromMatrix || (ext.cardKind && ext.cardKind !== "substance")));
}

export type ExtensionSourceRef = {
  id?: string;
  author: string;
  title: string;
  publication?: string;
  year?: number;
  url?: string;
  doi?: string;
};

export type ExtensionSourceRecord = {
  author: string;
  title: string;
  publication?: string;
  year?: number;
  url?: string;
  doi?: string;
};

export type ExtensionStructure = {
  smiles: string;
  compound: string;
  representative?: boolean;
};

export type ExtensionPersonal =
  | { kind: "mgPerKg"; male: number; female: number; source: string }
  | { kind: "perKgChart" }
  | { kind: "referenceWeight"; weightKg: number }
  | {
      kind: "caffeine";
      singleMgPerKg: number;
      singleMaxMg: number;
      dailyMg: number;
      source: string;
    }
  | {
      kind: "bac";
      gramsPerUnit: number;
      rMale: number;
      rFemale: number;
      limitPermille: number;
      source: string;
    };

export type ExtensionHarmReduction = {
  doseFrom?: string | null;
  primaryRoute: string | null;
  margin: {
    ratio: number;
    source: string;
    extrapolated?: boolean;
    atLeast?: boolean;
    compound?: string;
  } | null;
  marginDanger?: boolean;
  dependence: {
    level: number;
    nutt?: number;
    nuttDrug?: string;
    editorial?: boolean;
  };
  spacing: { pattern?: string; unit?: "week" | "month" };
  personal?: ExtensionPersonal;
  sourceIds?: string[];
};

export type ExtensionSubstanceFile = {
  schemaVersion: 1;
  key: string;
  slug?: string;
  mode: "add" | "enrich";
  label: string;
  group: CardGroupOrKind;
  /** Semantic card archetype; defaults to "substance" for single compounds/classes. */
  cardKind?: CardKind;
  /** When true, the card is searchable and has its own route, but is omitted from the combination matrix. */
  excludeFromMatrix?: boolean;
  insertAfter?: string;
  isClass?: boolean;
  upstreamAliases?: string[];
  /** Additional misspellings and localized search-only aliases (not shown in the card's synonym cloud). */
  searchOnlyAliases?: string[];
  structure?: ExtensionStructure;
  drug?: Record<string, unknown>;
  harmReduction?: ExtensionHarmReduction;
  classDescription?: string;
  sources: ExtensionSourceRef[];
  review: ReviewMeta;
};

export type ExtensionComboEntry = {
  status: string;
  note?: string;
  sources?: ExtensionSourceRef[];
  sourceIds?: string[];
  overrideUpstream?: boolean;
  review: ReviewMeta;
};

export type ExtensionCombosFile = {
  schemaVersion: 1;
  pairs: Record<string, ExtensionComboEntry>;
};

export type ExtensionSourcesFile = {
  schemaVersion: 1;
  sources: Record<string, ExtensionSourceRecord>;
};

export type ExtensionManifestFile = {
  schemaVersion: 1;
  substances: string[];
  /** Searchable non-matrix cards (mixtures like tusi, non-psychoactive preparations like kambo). */
  specialCards?: string[];
  defaultVerificationStatus: VerificationStatus;
};

export type ResolvedCitation = {
  author: string;
  title: string;
  publication?: string;
  year?: number;
  url: string;
};

/** Canonical pair key: alphabetically sorted lowercase keys joined with "|". */
export function canonicalPairKey(a: string, b: string): string {
  return [a.toLowerCase(), b.toLowerCase()].sort().join("|");
}

/** Resolves inline sources + sourceIds against the extension sources registry. */
export function resolveExtensionSources(
  entry: { sources?: ExtensionSourceRef[]; sourceIds?: string[] } | undefined,
  registry: Record<string, ExtensionSourceRecord>
): ResolvedCitation[] {
  if (!entry) return [];
  const out: ResolvedCitation[] = [];
  const seen = new Set<string>();

  const pushRef = (ref: ExtensionSourceRef | ExtensionSourceRecord | undefined) => {
    if (!ref) return;
    const url = ref.url ?? (ref.doi ? `https://doi.org/${ref.doi.replace(/^https?:\/\/doi\.org\//i, "")}` : "");
    const dedupeKey = `${ref.title}|${url}`;
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);
    out.push({
      author: ref.author,
      title: ref.title,
      publication: ref.publication,
      year: ref.year,
      url,
    });
  };

  for (const id of entry.sourceIds ?? []) {
    pushRef(registry[id]);
  }
  for (const ref of entry.sources ?? []) {
    if (ref.id && registry[ref.id]) {
      pushRef({ ...registry[ref.id], ...ref });
    } else {
      pushRef(ref);
    }
  }
  return out;
}

export type UpstreamConflictKind =
  | "chart-collision"
  | "factsheet-overlap"
  | "combo-overlap";

export type UpstreamConflictSeverity = "error" | "warning" | "info";

export type UpstreamConflict = {
  kind: UpstreamConflictKind;
  severity: UpstreamConflictSeverity;
  key: string;
  matchedUpstreamKey: string;
  resolution: "upstream-wins" | "extension-overrides" | "informational";
  upstreamStatus?: string;
  extensionStatus?: string;
  message: string;
};

/**
 * Detects collisions and overlaps between local extensions and upstream TripSit
 * datasets so future submodule updates never fail silently.
 */
export function detectUpstreamConflicts(params: {
  combogenKeys: string[];
  drugsKeys: string[];
  upstreamCombos: Record<string, Record<string, { status?: string } | undefined> | undefined>;
  extensionSubstances: ExtensionSubstanceFile[];
  extensionCombos: ExtensionCombosFile;
  resolveMatrixKey?: (key: string) => string;
}): UpstreamConflict[] {
  const {
    combogenKeys,
    drugsKeys,
    upstreamCombos,
    extensionSubstances,
    extensionCombos,
    resolveMatrixKey = (k) => k,
  } = params;

  const combogenSet = new Set(combogenKeys.map((k) => k.toLowerCase()));
  const drugsSet = new Set(drugsKeys.map((k) => k.toLowerCase()));
  const conflicts: UpstreamConflict[] = [];

  for (const ext of extensionSubstances) {
    const key = ext.key.toLowerCase();
    if (ext.mode === "add" && combogenSet.has(key)) {
      conflicts.push({
        kind: "chart-collision",
        severity: "error",
        key: ext.key,
        matchedUpstreamKey: key,
        resolution: "upstream-wins",
        message: `Extension substance "${ext.key}" (mode: add) now exists in TripSit combogen/config.json. Upstream column takes precedence; convert to mode: "enrich" or retire.`,
      });
    }

    const candidates = Array.from(
      new Set([key, ...(ext.upstreamAliases ?? []).map((a) => a.toLowerCase())])
    );
    const matchedFactsheets = candidates.filter((candidate) => drugsSet.has(candidate));
    if (ext.mode === "add" && matchedFactsheets.length > 0) {
      conflicts.push({
        kind: "factsheet-overlap",
        severity: "info",
        key: ext.key,
        matchedUpstreamKey: matchedFactsheets.join(", "),
        resolution: "informational",
        message: `Upstream TripSit drugs.json contains factsheet(s) matching "${ext.key}" (${matchedFactsheets.join(", ")}), though not in combogen/config.json.`,
      });
    }
  }

  for (const [pairKey, extEntry] of Object.entries(extensionCombos.pairs ?? {})) {
    const [rawA, rawB] = pairKey.split("|");
    if (!rawA || !rawB) continue;
    const dataA = resolveMatrixKey(rawA);
    const dataB = resolveMatrixKey(rawB);
    const upstreamEntry = upstreamCombos[dataA]?.[dataB] ?? upstreamCombos[dataB]?.[dataA];
    if (upstreamEntry?.status) {
      const overrides = Boolean(extEntry.overrideUpstream);
      conflicts.push({
        kind: "combo-overlap",
        severity: "warning",
        key: pairKey,
        matchedUpstreamKey: `${dataA}|${dataB}`,
        resolution: overrides ? "extension-overrides" : "upstream-wins",
        upstreamStatus: upstreamEntry.status,
        extensionStatus: extEntry.status,
        message: overrides
          ? `Extension combo "${pairKey}" explicitly overrides upstream TripSit ("${upstreamEntry.status}" -> "${extEntry.status}").`
          : `Upstream TripSit combos.json now covers "${pairKey}" ("${upstreamEntry.status}"). Upstream takes precedence over extension ("${extEntry.status}").`,
      });
    }
  }

  return conflicts;
}
