/**
 * Build-time-only status aggregator for the internal `/admin` dashboard.
 *
 * IMPORTANT: Import ONLY from Astro server frontmatter (`src/pages/admin.astro`).
 * Uses `node:fs` and `node:child_process` and must never enter a client bundle.
 * All Git lookups are fault-tolerant so shallow CI/Cloudflare clones never fail.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import combogenConfig from "../../../../combogen/config.json";
import combosData from "../../../../drugs/combos.json";
import drugsData from "../../../../drugs/drugs.json";
import enTripsit from "../../../../drugs/translations/en.json";
import sourcesRegistry from "../../../shared/data/sources.json";
import {
  canonicalPairKey,
  detectUpstreamConflicts,
  type DataOrigin,
  type ExtensionSubstanceFile,
  type UpstreamConflict,
  type VerificationStatus,
} from "../../../shared/lib/extension-types";
import { resolveMatrixKey } from "../i18n/key-aliases";
import { locales, type Locale } from "../i18n/locales";
import { getInteraction } from "./combos";
import { getColumns, sortPair, type GroupName } from "./config";
import { getDrugByKey } from "./drugs";
import {
  getExtensionCombos,
  getExtensionManifest,
  getExtensionSources,
  getExtensionSubstance,
  getExtensionSubstances,
} from "./extensions";
import { pairSlug } from "./slug";
import { getSubstanceStructure } from "./substances";

function findRepoRoot(): string {
  const starts = [process.cwd(), path.dirname(fileURLToPath(import.meta.url))];
  for (const start of starts) {
    let current = path.resolve(start);
    for (let depth = 0; depth < 10; depth += 1) {
      if (
        fs.existsSync(path.join(current, "pnpm-workspace.yaml")) &&
        fs.existsSync(path.join(current, "packages/shared"))
      ) {
        return current;
      }
      const parent = path.dirname(current);
      if (parent === current) break;
      current = parent;
    }
  }
  return path.resolve(process.cwd(), "../..");
}

const repoRoot = findRepoRoot();
const sharedRoot = path.join(repoRoot, "packages/shared");

const TARGET_LOCALES = ["fr", "de", "it", "es", "pt", "pl", "ga"] as const;
export type TargetLocale = (typeof TARGET_LOCALES)[number];

/* ------------------------------------------------------------------ Types */

export type SubmoduleSyncStatus = {
  id: "drugs" | "combogen";
  name: string;
  repoUrl: string;
  /** Our own copy of a repository that no longer exists upstream. */
  vendored?: boolean;
  gitCommit: string | null;
  gitDate: string | null;
  gitDirty: boolean;
  recordedCommit: string | null;
  recordedDate: string | null;
  inSyncWithRegistry: boolean | null;
  stats: Array<{ label: string; value: string }>;
};

export type DataPackPlatformStatus = {
  platform: "iOS" | "Android";
  manifestPath: string;
  status: "in-sync" | "stale" | "missing";
  version: number | null;
  generatedAt: string | null;
  packSubstanceCount: number | null;
  liveSubstanceCount: number;
  missingExtensionKeys: string[];
  reason: string;
};

export type ExtensionSyncSummary = {
  schemaVersion: number;
  totalSubstances: number;
  addedCount: number;
  enrichedCount: number;
  comboPairsCount: number;
  overridePairsCount: number;
  sourcesCount: number;
  latestUpdated: string | null;
};

export type ReadinessCheck = {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
};

export type SubstanceVerificationRow = {
  key: string;
  slug: string;
  label: string;
  group: GroupName;
  origin: DataOrigin;
  mode: "core" | "add" | "enrich";
  verificationStatus: VerificationStatus;
  peerReviewed: boolean;
  sourceCount: number;
  lastUpdated: string | null;
  authoredBy: string | null;
  reviewedBy: string[];
  reviewedAt: string | null;
  reviewNotes: string | null;
  checklist: ReadinessCheck[];
  readinessPassed: number;
  readinessTotal: number;
};

export type InteractionVerificationRow = {
  pairKey: string;
  slug: string;
  keyA: string;
  keyB: string;
  labelA: string;
  labelB: string;
  statusKey: string;
  statusLabel: string;
  origin: DataOrigin;
  overrideUpstream: boolean;
  verificationStatus: VerificationStatus;
  peerReviewed: boolean;
  hasNote: boolean;
  sourceCount: number;
  lastUpdated: string | null;
  reviewedBy: string[];
  reviewedAt: string | null;
  isGap: boolean;
};

export type TranslationIssueKind = "missing" | "stale" | "untranslated";

export type TranslationIssue = {
  key: string;
  kind: TranslationIssueKind;
  enPreview?: string;
  targetPreview?: string;
};

export type TranslationCellStats = {
  locale: TargetLocale;
  total: number;
  translated: number;
  missing: number;
  stale: number;
  untranslated: number;
  /** Percentage of English keys present and not stale (0–100). */
  coveragePct: number;
  /** Percentage strictly translated (non-missing, non-stale, non-identical to EN). */
  strictPct: number;
  issues: TranslationIssue[];
};

export type TranslationLayerRow = {
  id: string;
  label: string;
  scope: "core" | "extension";
  enCount: number;
  byLocale: Record<TargetLocale, TranslationCellStats>;
};

export type ExtensionSubstanceLocaleCell = {
  locale: Locale;
  status: "complete" | "partial" | "missing";
  labelOk: boolean;
  harmReductionOk: boolean;
  drugOverlayOk: boolean;
  classDescOk: boolean | null;
  comboNotesTranslated: number;
  comboNotesTotal: number;
};

export type ExtensionSubstanceLocaleRow = {
  key: string;
  slug: string;
  label: string;
  group: GroupName;
  byLocale: Record<Locale, ExtensionSubstanceLocaleCell>;
};

export type AdminSnapshot = {
  builtAt: string;
  kpis: {
    totalSubstances: number;
    coreSubstances: number;
    extensionSubstances: number;
    extensionsReviewed: number;
    extensionsInReview: number;
    extensionsUnreviewed: number;
    extensionCombosTotal: number;
    extensionCombosReviewed: number;
    unknownExtensionPairs: number;
    conflictsTotal: number;
    conflictsActionable: number;
    avgTranslationPct: number;
    datapacksInSync: number;
    datapacksTotal: number;
  };
  sync: {
    submodules: SubmoduleSyncStatus[];
    extensions: ExtensionSyncSummary;
    conflicts: UpstreamConflict[];
    conflictCounts: { error: number; warning: number; info: number };
    datapacks: DataPackPlatformStatus[];
  };
  verification: {
    substances: SubstanceVerificationRow[];
    interactions: InteractionVerificationRow[];
  };
  translations: {
    layers: TranslationLayerRow[];
    extensionSubstances: ExtensionSubstanceLocaleRow[];
    localeTotals: Record<
      TargetLocale,
      {
        total: number;
        missing: number;
        stale: number;
        untranslated: number;
        coveragePct: number;
      }
    >;
  };
};

/* ----------------------------------------------------------- FS & Git IO */

function readJsonSafe<T>(fullPath: string): T | null {
  try {
    if (!fs.existsSync(fullPath)) return null;
    return JSON.parse(fs.readFileSync(fullPath, "utf8")) as T;
  } catch {
    return null;
  }
}

function readGitInfo(dir: string): {
  commit: string | null;
  date: string | null;
  dirty: boolean;
} {
  try {
    // Without its own .git, Git would answer for the parent repository.
    if (!fs.existsSync(path.join(dir, ".git"))) return { commit: null, date: null, dirty: false };
    const logOut = execFileSync("git", ["-C", dir, "log", "-1", "--format=%H%n%cI"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    const [commit, date] = logOut.split("\n");
    let dirty = false;
    try {
      const porcelain = execFileSync("git", ["-C", dir, "status", "--porcelain"], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      }).trim();
      dirty = porcelain.length > 0;
    } catch {
      dirty = false;
    }
    return {
      commit: commit || null,
      date: date || null,
      dirty,
    };
  } catch {
    return { commit: null, date: null, dirty: false };
  }
}

/* ----------------------------------------------------- Translation Utils */

type OverlayLeaf = { _source?: string; text?: string };

function isOverlayLeaf(value: unknown): value is OverlayLeaf {
  return (
    Boolean(value) &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    ("text" in (value as Record<string, unknown>) || "_source" in (value as Record<string, unknown>))
  );
}

function flattenStringLeaves(obj: unknown, prefix = ""): Record<string, string> {
  const out: Record<string, string> = {};
  if (!obj || typeof obj !== "object") return out;
  if (Array.isArray(obj)) {
    obj.forEach((item, index) => {
      Object.assign(out, flattenStringLeaves(item, `${prefix}[${index}]`));
    });
    return out;
  }
  for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
    if (key === "icon" || key === "$comment") continue;
    const next = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "string") {
      out[next] = value;
    } else if (value && typeof value === "object") {
      Object.assign(out, flattenStringLeaves(value, next));
    }
  }
  return out;
}

function flattenOverlayLeaves(obj: unknown, prefix = ""): Record<string, OverlayLeaf> {
  const out: Record<string, OverlayLeaf> = {};
  if (!obj || typeof obj !== "object") return out;
  if (isOverlayLeaf(obj)) {
    if (prefix) out[prefix] = obj;
    return out;
  }
  if (Array.isArray(obj)) {
    obj.forEach((item, index) => {
      const next = `${prefix}[${index}]`;
      if (isOverlayLeaf(item)) {
        out[next] = item;
      } else if (item && typeof item === "object") {
        Object.assign(out, flattenOverlayLeaves(item, next));
      }
    });
    return out;
  }
  for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
    const next = prefix ? `${prefix}.${key}` : key;
    if (isOverlayLeaf(value)) {
      out[next] = value;
    } else if (value && typeof value === "object") {
      Object.assign(out, flattenOverlayLeaves(value, next));
    }
  }
  return out;
}

function loadDrugOverlayDirectory(dir: string): Record<string, OverlayLeaf> {
  const combined: Record<string, OverlayLeaf> = {};
  if (!fs.existsSync(dir)) return combined;
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort();
  for (const file of files) {
    const slug = file.replace(/\.json$/, "").replace(/__/g, "/");
    const parsed = readJsonSafe<Record<string, unknown>>(path.join(dir, file));
    if (!parsed) continue;
    Object.assign(combined, flattenOverlayLeaves(parsed, slug));
  }
  return combined;
}

function preview(text: string | undefined, max = 90): string | undefined {
  if (!text) return undefined;
  const cleaned = text.replace(/\s+/g, " ").trim();
  return cleaned.length > max ? `${cleaned.slice(0, max - 1)}…` : cleaned;
}

/** Short chemical/proper-noun strings that legitimately stay identical across languages. */
function isLikelyInvariantToken(key: string, value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (key.endsWith(".pretty_name") || key.endsWith(".brand")) return true;
  if (trimmed.length <= 16 && /^[A-Z0-9α-ωΔ₂\-+/.\s()]+$/i.test(trimmed) && !/\s.+\s/.test(trimmed)) {
    return true;
  }
  return false;
}

const MAX_ISSUES_PER_CELL = 60;

function comparePlainMaps(
  enMap: Record<string, string>,
  targetMap: Record<string, string>,
  locale: TargetLocale,
  allowIdenticalValues = false
): TranslationCellStats {
  const enEntries = Object.entries(enMap);
  let missing = 0;
  let untranslated = 0;
  let translated = 0;
  const issues: TranslationIssue[] = [];

  for (const [key, enVal] of enEntries) {
    const targetVal = targetMap[key];
    if (!targetVal || !targetVal.trim()) {
      missing += 1;
      if (issues.length < MAX_ISSUES_PER_CELL) {
        issues.push({ key, kind: "missing", enPreview: preview(enVal) });
      }
      continue;
    }
    if (
      !allowIdenticalValues &&
      targetVal.trim() === enVal.trim() &&
      !isLikelyInvariantToken(key, enVal)
    ) {
      untranslated += 1;
      if (issues.length < MAX_ISSUES_PER_CELL) {
        issues.push({
          key,
          kind: "untranslated",
          enPreview: preview(enVal),
          targetPreview: preview(targetVal),
        });
      }
    } else {
      translated += 1;
    }
  }

  const total = enEntries.length;
  const present = total - missing;
  return {
    locale,
    total,
    translated,
    missing,
    stale: 0,
    untranslated,
    coveragePct: total === 0 ? 100 : Math.round((present / total) * 100),
    strictPct: total === 0 ? 100 : Math.round((translated / total) * 100),
    issues,
  };
}

function compareOverlayMaps(
  enMap: Record<string, OverlayLeaf>,
  targetMap: Record<string, OverlayLeaf>,
  locale: TargetLocale
): TranslationCellStats {
  const enEntries = Object.entries(enMap);
  let missing = 0;
  let stale = 0;
  let untranslated = 0;
  let translated = 0;
  const issues: TranslationIssue[] = [];

  for (const [key, enLeaf] of enEntries) {
    const enSource = (enLeaf.text ?? enLeaf._source ?? "").trim();
    if (!enSource) continue;
    const targetLeaf = targetMap[key];
    const targetText = targetLeaf?.text?.trim() ?? "";

    if (!targetLeaf || !targetText) {
      missing += 1;
      if (issues.length < MAX_ISSUES_PER_CELL) {
        issues.push({ key, kind: "missing", enPreview: preview(enSource) });
      }
      continue;
    }

    const targetSource = targetLeaf._source?.trim();
    if (targetSource && targetSource !== enSource) {
      stale += 1;
      if (issues.length < MAX_ISSUES_PER_CELL) {
        issues.push({
          key,
          kind: "stale",
          enPreview: preview(enSource),
          targetPreview: preview(targetText),
        });
      }
      continue;
    }

    if (targetText === enSource && !isLikelyInvariantToken(key, enSource)) {
      untranslated += 1;
      if (issues.length < MAX_ISSUES_PER_CELL) {
        issues.push({
          key,
          kind: "untranslated",
          enPreview: preview(enSource),
          targetPreview: preview(targetText),
        });
      }
    } else {
      translated += 1;
    }
  }

  const total = enEntries.length;
  const freshPresent = Math.max(0, total - missing - stale);
  return {
    locale,
    total,
    translated,
    missing,
    stale,
    untranslated,
    coveragePct: total === 0 ? 100 : Math.round((freshPresent / total) * 100),
    strictPct: total === 0 ? 100 : Math.round((translated / total) * 100),
    issues,
  };
}

function buildLayerRow(
  id: string,
  label: string,
  scope: "core" | "extension",
  enCount: number,
  computeForLocale: (locale: TargetLocale) => TranslationCellStats
): TranslationLayerRow {
  return {
    id,
    label,
    scope,
    enCount,
    byLocale: {
      fr: computeForLocale("fr"),
      de: computeForLocale("de"),
      it: computeForLocale("it"),
      es: computeForLocale("es"),
      pt: computeForLocale("pt"),
      pl: computeForLocale("pl"),
      ga: computeForLocale("ga"),
    },
  };
}

/* ----------------------------------------------------------- Main Builder */

export function buildAdminSnapshot(): AdminSnapshot {
  const builtAt = new Date().toISOString();

  const columnsEn = getColumns("en");
  const columnByKeyEn = new Map(columnsEn.map((col) => [col.key, col]));
  const extensionManifest = getExtensionManifest();
  const extensionSubstances = getExtensionSubstances();
  const extensionCombos = getExtensionCombos();
  const extensionSources = getExtensionSources();

  const labelToKeyEn: Record<string, string> = {};
  for (const [key, label] of Object.entries(enTripsit.drugs)) {
    labelToKeyEn[label] = key;
  }
  const combogenKeys = combogenConfig.tableOrder
    .flat()
    .map((label) => labelToKeyEn[label] ?? label.toLowerCase());
  const combogenKeySet = new Set(combogenKeys);
  const drugsKeys = Object.keys(drugsData as Record<string, unknown>);
  const upstreamCombos = combosData as Record<
    string,
    Record<string, { status?: string } | undefined> | undefined
  >;

  /* ---- 1. Sync & Upstream Submodules ---- */
  const providerById = new Map(sourcesRegistry.providers.map((p) => [p.id, p]));
  const drugsGit = readGitInfo(path.join(repoRoot, "drugs"));
  const combogenGit = readGitInfo(path.join(repoRoot, "combogen"));
  const drugsProvider = providerById.get("tripsit-facts");
  const combogenProvider = providerById.get("combogen");

  const drugsRecordedCommit = drugsProvider?.repositoryRevision?.id ?? null;
  const combogenRecordedCommit = combogenProvider?.repositoryRevision?.id ?? null;

  const submodules: SubmoduleSyncStatus[] = [
    {
      id: "drugs",
      name: "TripSit / drugs",
      repoUrl: "https://github.com/TripSit/drugs",
      gitCommit: drugsGit.commit ?? drugsRecordedCommit,
      gitDate: drugsGit.date ?? drugsProvider?.repositoryRevision?.date ?? null,
      gitDirty: drugsGit.dirty,
      recordedCommit: drugsRecordedCommit,
      recordedDate: drugsProvider?.repositoryRevision?.date ?? null,
      inSyncWithRegistry:
        drugsGit.commit && drugsRecordedCommit
          ? drugsGit.commit === drugsRecordedCommit
          : null,
      stats: [
        { label: "Factsheets", value: String(drugsKeys.length) },
        { label: "Matrix keys", value: String(Object.keys(upstreamCombos).length) },
      ],
    },
    {
      id: "combogen",
      name: "TripSit / combogen",
      repoUrl: "https://github.com/psychedelicare/psy.cards/tree/main/combogen",
      vendored: true,
      gitCommit: combogenGit.commit ?? combogenRecordedCommit,
      gitDate: combogenGit.date ?? combogenProvider?.repositoryRevision?.date ?? null,
      gitDirty: combogenGit.dirty,
      recordedCommit: combogenRecordedCommit,
      recordedDate: combogenProvider?.repositoryRevision?.date ?? null,
      inSyncWithRegistry:
        combogenGit.commit && combogenRecordedCommit
          ? combogenGit.commit === combogenRecordedCommit
          : null,
      stats: [
        { label: "Config version", value: combogenConfig.version },
        { label: "Chart columns", value: String(combogenKeys.length) },
      ],
    },
  ];

  const allUpdatedDates = [
    ...extensionSubstances.map((s) => s.review.lastUpdated),
    ...Object.values(extensionCombos.pairs).map((c) => c.review.lastUpdated),
  ].filter((d): d is string => Boolean(d));
  const latestUpdated = allUpdatedDates.length
    ? [...allUpdatedDates].sort().at(-1) ?? null
    : null;

  const extensionsSummary: ExtensionSyncSummary = {
    schemaVersion: extensionManifest.schemaVersion ?? 1,
    totalSubstances: extensionSubstances.length,
    addedCount: extensionSubstances.filter((s) => s.mode === "add").length,
    enrichedCount: extensionSubstances.filter((s) => s.mode === "enrich").length,
    comboPairsCount: Object.keys(extensionCombos.pairs).length,
    overridePairsCount: Object.values(extensionCombos.pairs).filter((c) => c.overrideUpstream).length,
    sourcesCount: Object.keys(extensionSources).length,
    latestUpdated,
  };

  const conflicts = detectUpstreamConflicts({
    combogenKeys,
    drugsKeys,
    upstreamCombos,
    extensionSubstances,
    extensionCombos,
    resolveMatrixKey,
  });
  const conflictCounts = {
    error: conflicts.filter((c) => c.severity === "error").length,
    warning: conflicts.filter((c) => c.severity === "warning").length,
    info: conflicts.filter((c) => c.severity === "info").length,
  };

  const expectedExtKeys = extensionSubstances.filter((s) => s.mode === "add").map((s) => s.key);
  const checkDataPack = (
    platform: "iOS" | "Android",
    relativeRoot: string
  ): DataPackPlatformStatus => {
    const rootDir = path.join(repoRoot, relativeRoot);
    const manifestFile = path.join(rootDir, "manifest.json");
    const manifest = readJsonSafe<{
      version?: number;
      generatedAt?: string;
      substanceCount?: number;
    }>(manifestFile);
    if (!manifest) {
      return {
        platform,
        manifestPath: `${relativeRoot}/manifest.json`,
        status: "missing",
        version: null,
        generatedAt: null,
        packSubstanceCount: null,
        liveSubstanceCount: columnsEn.length,
        missingExtensionKeys: expectedExtKeys,
        reason: "DataPack manifest not found — run pnpm datapack",
      };
    }

    const enSubstancesPack = readJsonSafe<{
      substances?: Array<{ key: string }>;
    }>(path.join(rootDir, "en/substances.json"));
    const packKeySet = new Set((enSubstancesPack?.substances ?? []).map((s) => s.key));
    const missingExtensionKeys = expectedExtKeys.filter((k) => !packKeySet.has(k));
    const countMatches = manifest.substanceCount === columnsEn.length;
    const inSync = countMatches && missingExtensionKeys.length === 0;

    return {
      platform,
      manifestPath: `${relativeRoot}/manifest.json`,
      status: inSync ? "in-sync" : "stale",
      version: manifest.version ?? null,
      generatedAt: manifest.generatedAt ?? null,
      packSubstanceCount: manifest.substanceCount ?? null,
      liveSubstanceCount: columnsEn.length,
      missingExtensionKeys,
      reason: inSync
        ? `All ${columnsEn.length} substances present (incl. ${expectedExtKeys.length} extensions)`
        : `${manifest.substanceCount ?? "?"} in pack vs ${columnsEn.length} live${
            missingExtensionKeys.length ? ` · missing: ${missingExtensionKeys.join(", ")}` : ""
          } — run pnpm datapack`,
    };
  };

  const datapacks: DataPackPlatformStatus[] = [
    checkDataPack("iOS", "packages/ios/PsyCards/Resources/DataPack"),
    checkDataPack("Android", "packages/android/app/src/main/assets/datapack"),
  ];

  /* ---- 2. Translations (computed before verification so checklist can reuse per-substance locale readiness) ---- */

  const loadPlain = (rel: string) =>
    flattenStringLeaves(readJsonSafe<Record<string, unknown>>(path.join(sharedRoot, rel)) ?? {});
  const loadOverlayFile = (rel: string) =>
    flattenOverlayLeaves(readJsonSafe<Record<string, unknown>>(path.join(sharedRoot, rel)) ?? {});

  // Raw per-locale maps for extension substance readiness checks
  const extDrugLabelsByLocale = Object.fromEntries(
    locales.map((loc) => [
      loc,
      readJsonSafe<Record<string, string>>(path.join(sharedRoot, `i18n/extensions/${loc}/drug-labels.json`)) ?? {},
    ])
  ) as Record<Locale, Record<string, string>>;

  const extHarmReductionByLocale = Object.fromEntries(
    locales.map((loc) => [
      loc,
      readJsonSafe<Record<string, Record<string, unknown>>>(
        path.join(sharedRoot, `i18n/extensions/${loc}/harm-reduction.json`)
      ) ?? {},
    ])
  ) as Record<Locale, Record<string, Record<string, unknown>>>;

  const coreHarmReductionEn =
    readJsonSafe<Record<string, Record<string, unknown>>>(
      path.join(sharedRoot, "i18n/content/en/harm-reduction.json")
    ) ?? {};

  const extClassDescByLocale = Object.fromEntries(
    locales.map((loc) => [
      loc,
      readJsonSafe<Record<string, OverlayLeaf>>(
        path.join(sharedRoot, `i18n/extensions/${loc}/class-descriptions.json`)
      ) ?? {},
    ])
  ) as Record<Locale, Record<string, OverlayLeaf>>;

  const extComboNotesByLocale = Object.fromEntries(
    locales.map((loc) => [
      loc,
      readJsonSafe<Record<string, OverlayLeaf>>(
        path.join(sharedRoot, `i18n/extensions/${loc}/combo-notes.json`)
      ) ?? {},
    ])
  ) as Record<Locale, Record<string, OverlayLeaf>>;

  const extDrugOverlaysByLocale = Object.fromEntries(
    locales.map((loc) => [
      loc,
      loadDrugOverlayDirectory(path.join(sharedRoot, `i18n/extensions/${loc}/drugs`)),
    ])
  ) as Record<Locale, Record<string, OverlayLeaf>>;

  // Layer comparisons
  const uiEn = loadPlain("i18n/ui/en.json");
  const coreDrugLabelsEn = readJsonSafe<Record<string, string>>(
    path.join(sharedRoot, "i18n/content/en/drug-labels.json")
  ) ?? {};
  const coreClassDescEn = loadOverlayFile("i18n/content/en/class-descriptions.json");
  const coreDrugOverlaysEn = loadDrugOverlayDirectory(path.join(sharedRoot, "i18n/content/en/drugs"));
  const coreHrFlatEn = loadPlain("i18n/content/en/harm-reduction.json");
  const coreComboNotesEn = loadOverlayFile("i18n/content/en/combo-notes.json");
  const coreStatusDefsEn = loadOverlayFile("i18n/content/en/status-definitions.json");

  const extClassDescEn = loadOverlayFile("i18n/extensions/en/class-descriptions.json");
  const extHrFlatEn = loadPlain("i18n/extensions/en/harm-reduction.json");
  const extComboNotesEn: Record<string, OverlayLeaf> = {
    ...loadOverlayFile("i18n/extensions/en/combo-notes.json"),
  };
  for (const [pairKey, entry] of Object.entries(extensionCombos.pairs)) {
    if (entry.note?.trim() && !extComboNotesEn[pairKey]) {
      extComboNotesEn[pairKey] = { _source: entry.note, text: entry.note };
    }
  }

  const extDrugOverlaysEnBaseline: Record<string, OverlayLeaf> = {
    ...extDrugOverlaysByLocale.en,
  };
  for (const ext of extensionSubstances) {
    const props = (ext.drug?.properties ?? {}) as Record<string, unknown>;
    const summaryKey = `${ext.key}.properties.summary`;
    if (typeof props.summary === "string" && props.summary.trim() && !extDrugOverlaysEnBaseline[summaryKey]) {
      extDrugOverlaysEnBaseline[summaryKey] = { _source: props.summary, text: props.summary };
    }
    const doseNoteKey = `${ext.key}.dose_note`;
    if (typeof ext.drug?.dose_note === "string" && ext.drug.dose_note.trim() && !extDrugOverlaysEnBaseline[doseNoteKey]) {
      extDrugOverlaysEnBaseline[doseNoteKey] = { _source: ext.drug.dose_note, text: ext.drug.dose_note };
    }
  }

  const translationLayers: TranslationLayerRow[] = [
    buildLayerRow("ui", "UI chrome", "core", Object.keys(uiEn).length, (loc) =>
      comparePlainMaps(uiEn, loadPlain(`i18n/ui/${loc}.json`), loc)
    ),
    buildLayerRow(
      "drug-labels-core",
      "Drug labels (core augment)",
      "core",
      Object.keys(coreDrugLabelsEn).length,
      (loc) =>
        comparePlainMaps(
          coreDrugLabelsEn,
          readJsonSafe<Record<string, string>>(
            path.join(sharedRoot, `i18n/content/${loc}/drug-labels.json`)
          ) ?? {},
          loc,
          true
        )
    ),
    buildLayerRow(
      "drug-labels-ext",
      "Drug labels (extensions)",
      "extension",
      Object.keys(extDrugLabelsByLocale.en).length,
      (loc) => comparePlainMaps(extDrugLabelsByLocale.en, extDrugLabelsByLocale[loc], loc, true)
    ),
    buildLayerRow(
      "class-desc-core",
      "Class descriptions (core)",
      "core",
      Object.keys(coreClassDescEn).length,
      (loc) =>
        compareOverlayMaps(
          coreClassDescEn,
          loadOverlayFile(`i18n/content/${loc}/class-descriptions.json`),
          loc
        )
    ),
    buildLayerRow(
      "class-desc-ext",
      "Class descriptions (extensions)",
      "extension",
      Object.keys(extClassDescEn).length,
      (loc) =>
        compareOverlayMaps(
          extClassDescEn,
          loadOverlayFile(`i18n/extensions/${loc}/class-descriptions.json`),
          loc
        )
    ),
    buildLayerRow(
      "drug-overlays-core",
      "Drug factsheet overlays (core)",
      "core",
      Object.keys(coreDrugOverlaysEn).length,
      (loc) =>
        compareOverlayMaps(
          coreDrugOverlaysEn,
          loadDrugOverlayDirectory(path.join(sharedRoot, `i18n/content/${loc}/drugs`)),
          loc
        )
    ),
    buildLayerRow(
      "drug-overlays-ext",
      "Drug factsheet overlays (extensions)",
      "extension",
      Object.keys(extDrugOverlaysEnBaseline).length,
      (loc) => compareOverlayMaps(extDrugOverlaysEnBaseline, extDrugOverlaysByLocale[loc], loc)
    ),
    buildLayerRow(
      "harm-reduction-core",
      "Harm-reduction cards (core)",
      "core",
      Object.keys(coreHrFlatEn).length,
      (loc) => comparePlainMaps(coreHrFlatEn, loadPlain(`i18n/content/${loc}/harm-reduction.json`), loc)
    ),
    buildLayerRow(
      "harm-reduction-ext",
      "Harm-reduction cards (extensions)",
      "extension",
      Object.keys(extHrFlatEn).length,
      (loc) => comparePlainMaps(extHrFlatEn, loadPlain(`i18n/extensions/${loc}/harm-reduction.json`), loc)
    ),
    buildLayerRow(
      "combo-notes-core",
      "Combo notes (core)",
      "core",
      Object.keys(coreComboNotesEn).length,
      (loc) =>
        compareOverlayMaps(
          coreComboNotesEn,
          loadOverlayFile(`i18n/content/${loc}/combo-notes.json`),
          loc
        )
    ),
    buildLayerRow(
      "combo-notes-ext",
      "Combo notes (extensions)",
      "extension",
      Object.keys(extComboNotesEn).length,
      (loc) =>
        compareOverlayMaps(
          extComboNotesEn,
          loadOverlayFile(`i18n/extensions/${loc}/combo-notes.json`),
          loc
        )
    ),
    buildLayerRow(
      "status-defs-core",
      "Status definitions (core)",
      "core",
      Object.keys(coreStatusDefsEn).length,
      (loc) =>
        compareOverlayMaps(
          coreStatusDefsEn,
          loadOverlayFile(`i18n/content/${loc}/status-definitions.json`),
          loc
        )
    ),
  ];

  // Aggregate per-locale totals across all layers
  const localeTotals = Object.fromEntries(
    TARGET_LOCALES.map((loc) => {
      let total = 0;
      let missing = 0;
      let stale = 0;
      let untranslated = 0;
      for (const layer of translationLayers) {
        const cell = layer.byLocale[loc];
        total += cell.total;
        missing += cell.missing;
        stale += cell.stale;
        untranslated += cell.untranslated;
      }
      const coveragePct =
        total === 0 ? 100 : Math.round((Math.max(0, total - missing - stale) / total) * 100);
      return [loc, { total, missing, stale, untranslated, coveragePct }];
    })
  ) as AdminSnapshot["translations"]["localeTotals"];

  // Per-extended-substance locale readiness matrix
  const extensionSubstanceLocaleRows: ExtensionSubstanceLocaleRow[] = extensionSubstances.map(
    (ext) => {
      const col = columnByKeyEn.get(ext.key);
      const slug = col?.slug ?? ext.slug ?? ext.key.replace(/\//g, "-");
      const notedPairsForSub = Object.entries(extensionCombos.pairs)
        .filter(([pairKey, entry]) => {
          if (!entry.note?.trim()) return false;
          const parts = pairKey.split("|");
          return parts[0] === ext.key || parts[1] === ext.key;
        })
        .map(([pairKey]) => pairKey);

      const byLocale = Object.fromEntries(
        locales.map((loc) => {
          const labelOk = Boolean(extDrugLabelsByLocale[loc][ext.key]?.trim());
          const hrEntry = extHarmReductionByLocale[loc][ext.key];
          const hrRisks = Array.isArray(hrEntry?.risks) ? hrEntry.risks.length : 0;
          const hrOverdose = hrEntry?.overdose as { actions?: unknown[] } | undefined;
          const harmReductionOk =
            Boolean(hrEntry) && hrRisks >= 3 && Array.isArray(hrOverdose?.actions) && hrOverdose.actions.length > 0;

          const overlayPrefix = `${ext.key}.`;
          const overlayKeys = Object.keys(extDrugOverlaysByLocale[loc]).filter((k) =>
            k.startsWith(overlayPrefix)
          );
          const drugOverlayOk =
            loc === "en"
              ? Boolean(ext.drug && Object.keys(ext.drug).length > 0) || overlayKeys.length > 0
              : overlayKeys.length > 0;

          const classDescOk = ext.isClass
            ? Boolean(extClassDescByLocale[loc][ext.key]?.text?.trim())
            : null;

          let comboNotesTranslated = 0;
          for (const pairKey of notedPairsForSub) {
            if (loc === "en") {
              if (extComboNotesByLocale.en[pairKey]?.text?.trim() || extensionCombos.pairs[pairKey]?.note?.trim()) {
                comboNotesTranslated += 1;
              }
            } else {
              const leaf = extComboNotesByLocale[loc][pairKey];
              if (leaf?.text?.trim()) comboNotesTranslated += 1;
            }
          }

          const checks = [
            labelOk,
            harmReductionOk,
            drugOverlayOk,
            ...(classDescOk === null ? [] : [classDescOk]),
            ...(notedPairsForSub.length > 0 ? [comboNotesTranslated === notedPairsForSub.length] : []),
          ];
          const passed = checks.filter(Boolean).length;
          const status: "complete" | "partial" | "missing" =
            passed === checks.length ? "complete" : passed > 0 ? "partial" : "missing";

          return [
            loc,
            {
              locale: loc,
              status,
              labelOk,
              harmReductionOk,
              drugOverlayOk,
              classDescOk,
              comboNotesTranslated,
              comboNotesTotal: notedPairsForSub.length,
            } satisfies ExtensionSubstanceLocaleCell,
          ];
        })
      ) as Record<Locale, ExtensionSubstanceLocaleCell>;

      return {
        key: ext.key,
        slug,
        label: col?.label ?? ext.label,
        group: col?.group ?? ext.group,
        byLocale,
      };
    }
  );
  const extLocaleRowByKey = new Map(extensionSubstanceLocaleRows.map((r) => [r.key, r]));

  /* ---- 3. Verification & Peer-Review Tables ---- */

  const countExtensionSources = (ext: ExtensionSubstanceFile): number => {
    const ids = new Set<string>();
    for (const id of ext.harmReduction?.sourceIds ?? []) {
      if (extensionSources[id]) ids.add(id);
    }
    for (const ref of ext.sources ?? []) {
      ids.add(ref.id ?? `${ref.title}|${ref.url ?? ref.doi ?? ""}`);
    }
    return ids.size;
  };

  const substanceRows: SubstanceVerificationRow[] = columnsEn.map((col) => {
    const ext = getExtensionSubstance(col.key);
    const isExt = Boolean(ext);
    const drug = getDrugByKey(col.key, "en");
    const structure = getSubstanceStructure(col.key);
    const hrEn = isExt ? extHarmReductionByLocale.en[col.key] : coreHarmReductionEn[col.key];
    const risksCount = Array.isArray(hrEn?.risks) ? hrEn.risks.length : 0;
    const overdoseObj = hrEn?.overdose as { signs?: unknown[]; actions?: unknown[] } | undefined;
    const effectsCount = Array.isArray(hrEn?.effects) ? hrEn.effects.length : 0;
    const hrComplete =
      risksCount >= 3 &&
      Array.isArray(overdoseObj?.signs) &&
      overdoseObj.signs.length > 0 &&
      Array.isArray(overdoseObj?.actions) &&
      overdoseObj.actions.length > 0 &&
      effectsCount > 0;

    const hasProfile = Boolean(
      drug?.properties?.summary ||
        ext?.classDescription ||
        drug?.formatted_dose ||
        ext?.harmReduction?.doseFrom
    );

    const sourceCount = ext ? countExtensionSources(ext) : 1;
    const extLocaleRow = extLocaleRowByKey.get(col.key);
    const allLocalesComplete = extLocaleRow
      ? locales.every((loc) => extLocaleRow.byLocale[loc].status === "complete")
      : true;

    const reviewedBy = col.review.reviewedBy ?? [];
    const signOffPassed = isExt
      ? col.review.peerReviewed && reviewedBy.length > 0 && Boolean(col.review.reviewedAt)
      : false;

    const checklist: ReadinessCheck[] = [
      {
        id: "smiles",
        label: "Valid SMILES structure",
        passed: Boolean(structure?.smiles),
        detail: structure ? `${structure.compound}${structure.representative ? " (representative)" : ""}` : "Missing SMILES",
      },
      {
        id: "profile",
        label: "Drug profile & dosing",
        passed: hasProfile,
        detail: drug?.formatted_dose
          ? `Routes: ${Object.keys(drug.formatted_dose).join(", ")}`
          : hasProfile
            ? "Class / reference profile present"
            : "Missing summary and doses",
      },
      {
        id: "harmReduction",
        label: "Harm-reduction card complete",
        passed: hrComplete,
        detail: `${risksCount} risks · ${effectsCount} effects · ${
          overdoseObj?.actions?.length ?? 0
        } overdose actions`,
      },
      {
        id: "citations",
        label: "Scientific citations (≥ 2)",
        passed: isExt ? sourceCount >= 2 : true,
        detail: isExt ? `${sourceCount} citation(s) attached` : "TripSit upstream baseline",
      },
      {
        id: "translations",
        label: "All locales translated",
        passed: allLocalesComplete,
        detail: extLocaleRow
          ? locales
              .map((l) => `${l.toUpperCase()}:${extLocaleRow.byLocale[l].status}`)
              .join(" · ")
          : "Covered by core i18n overlays",
      },
      {
        id: "signOff",
        label: "Peer-reviewer sign-off",
        passed: signOffPassed,
        detail: isExt
          ? signOffPassed
            ? `${reviewedBy.join(", ")} (${col.review.reviewedAt})`
            : `Status: ${col.review.verificationStatus} — awaiting reviewer`
          : "TripSit upstream (no psy.cards scientific sign-off recorded)",
      },
    ];

    const readinessPassed = checklist.filter((c) => c.passed).length;

    return {
      key: col.key,
      slug: col.slug,
      label: col.label,
      group: col.group,
      origin: col.review.origin,
      mode: ext ? ext.mode : "core",
      verificationStatus: col.review.verificationStatus,
      peerReviewed: col.review.peerReviewed,
      sourceCount,
      lastUpdated: col.review.lastUpdated ?? null,
      authoredBy: col.review.authoredBy ?? null,
      reviewedBy,
      reviewedAt: col.review.reviewedAt ?? null,
      reviewNotes: col.review.reviewNotes ?? null,
      checklist,
      readinessPassed,
      readinessTotal: checklist.length,
    };
  });

  // Sort extensions first, then core substances in curated order
  substanceRows.sort((a, b) => {
    if (a.origin !== b.origin) return a.origin === "extension" ? -1 : 1;
    return 0;
  });

  // Interaction verification rows: every explicit extension combo + any unknown pair involving an extension substance
  const seenPairs = new Set<string>();
  const interactionRows: InteractionVerificationRow[] = [];

  for (const [pairKey, extEntry] of Object.entries(extensionCombos.pairs)) {
    const [rawA, rawB] = pairKey.split("|");
    if (!rawA || !rawB) continue;
    const colA = columnByKeyEn.get(rawA);
    const colB = columnByKeyEn.get(rawB);
    if (!colA || !colB) continue;

    const canonical = canonicalPairKey(rawA, rawB);
    seenPairs.add(canonical);
    const [sortedA, sortedB] = sortPair("en", rawA, rawB);
    const interaction = getInteraction(sortedA, sortedB, "en");

    interactionRows.push({
      pairKey: canonical,
      slug: pairSlug(sortedA, sortedB),
      keyA: sortedA,
      keyB: sortedB,
      labelA: columnByKeyEn.get(sortedA)?.label ?? sortedA,
      labelB: columnByKeyEn.get(sortedB)?.label ?? sortedB,
      statusKey: interaction.definition.statusKey,
      statusLabel: interaction.definition.label,
      origin: interaction.review.origin,
      overrideUpstream: Boolean(extEntry.overrideUpstream),
      verificationStatus: interaction.review.verificationStatus,
      peerReviewed: interaction.review.peerReviewed,
      hasNote: Boolean(interaction.note?.trim()),
      sourceCount: interaction.sources?.length ?? 0,
      lastUpdated: extEntry.review.lastUpdated ?? null,
      reviewedBy: extEntry.review.reviewedBy ?? [],
      reviewedAt: extEntry.review.reviewedAt ?? null,
      isGap: false,
    });
  }

  // Also detect any unpopulated pairs involving an extension substance (gap visibility)
  let unknownExtensionPairs = interactionRows.filter((r) => r.statusKey === "unknown").length;
  for (let i = 0; i < columnsEn.length; i++) {
    for (let j = i + 1; j < columnsEn.length; j++) {
      const a = columnsEn[i]!;
      const b = columnsEn[j]!;
      if (a.review.origin !== "extension" && b.review.origin !== "extension") continue;
      const canonical = canonicalPairKey(a.key, b.key);
      if (seenPairs.has(canonical)) continue;
      seenPairs.add(canonical);

      const [sortedA, sortedB] = sortPair("en", a.key, b.key);
      const interaction = getInteraction(sortedA, sortedB, "en");
      if (interaction.definition.statusKey === "unknown") {
        unknownExtensionPairs += 1;
      }
      interactionRows.push({
        pairKey: canonical,
        slug: pairSlug(sortedA, sortedB),
        keyA: sortedA,
        keyB: sortedB,
        labelA: columnByKeyEn.get(sortedA)?.label ?? sortedA,
        labelB: columnByKeyEn.get(sortedB)?.label ?? sortedB,
        statusKey: interaction.definition.statusKey,
        statusLabel: interaction.definition.label,
        origin: interaction.review.origin,
        overrideUpstream: false,
        verificationStatus: interaction.review.verificationStatus,
        peerReviewed: interaction.review.peerReviewed,
        hasNote: Boolean(interaction.note?.trim()),
        sourceCount: interaction.sources?.length ?? 0,
        lastUpdated: null,
        reviewedBy: [],
        reviewedAt: null,
        isGap: true,
      });
    }
  }

  const severityRank: Record<string, number> = {
    serotoninsyndrome: 0,
    dangerous: 1,
    unsafe: 2,
    caution: 3,
    synergy: 4,
    safe: 5,
    decrease: 6,
    unknown: 7,
  };
  interactionRows.sort(
    (a, b) =>
      (severityRank[a.statusKey] ?? 9) - (severityRank[b.statusKey] ?? 9) ||
      a.pairKey.localeCompare(b.pairKey)
  );

  /* ---- 4. KPIs ---- */
  const extSubRows = substanceRows.filter((r) => r.origin === "extension");
  const avgTranslationPct = Math.round(
    TARGET_LOCALES.reduce((sum, loc) => sum + localeTotals[loc].coveragePct, 0) /
      TARGET_LOCALES.length
  );

  return {
    builtAt,
    kpis: {
      totalSubstances: columnsEn.length,
      coreSubstances: combogenKeySet.size,
      extensionSubstances: extSubRows.length,
      extensionsReviewed: extSubRows.filter((r) => r.verificationStatus === "peer-reviewed").length,
      extensionsInReview: extSubRows.filter((r) => r.verificationStatus === "in-review").length,
      extensionsUnreviewed: extSubRows.filter((r) => r.verificationStatus === "unreviewed").length,
      extensionCombosTotal: interactionRows.length,
      extensionCombosReviewed: interactionRows.filter((r) => r.verificationStatus === "peer-reviewed").length,
      unknownExtensionPairs,
      conflictsTotal: conflicts.length,
      conflictsActionable: conflictCounts.error + conflictCounts.warning,
      avgTranslationPct,
      datapacksInSync: datapacks.filter((d) => d.status === "in-sync").length,
      datapacksTotal: datapacks.length,
    },
    sync: {
      submodules,
      extensions: extensionsSummary,
      conflicts,
      conflictCounts,
      datapacks,
    },
    verification: {
      substances: substanceRows,
      interactions: interactionRows,
    },
    translations: {
      layers: translationLayers,
      extensionSubstances: extensionSubstanceLocaleRows,
      localeTotals,
    },
  };
}
