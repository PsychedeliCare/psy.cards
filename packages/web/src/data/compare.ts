/**
 * Structured ecosystem benchmark data for the unlisted `/compare` page.
 *
 * Compares psy.cards against global harm-reduction encyclopedias/apps
 * (dose.wiki, KnowDrugs, PsychonautWiki, TripSit, Erowid) and the primary
 * national platforms in Switzerland (de.know-drugs.ch, Saferparty.ch),
 * France (Psychoactif, Drogues Info Service, Techno+, Analyse ton prod'),
 * and Germany (drugcom.de, mindzone.info, Drug Scouts, Eve & Rave).
 *
 * Build-time only: import exclusively from Astro server frontmatter.
 */
import subjectiveEffectsFile from "../../../../packages/shared/data/subjective-effects.json";
import organisationsFile from "../../../../packages/shared/data/organisations.json";
import knowdrugsFile from "../../../../packages/shared/data/knowdrugs.json";
import { getColumns } from "./config";
import { getDosewikiCrosslinkCounts } from "./dosewiki";

export type PlatformScope =
  | "baseline"
  | "international"
  | "switzerland"
  | "france"
  | "germany";

export type CellTone = "yes" | "partial" | "planned" | "intentional-no" | "no";

export type CriterionCell = {
  /** Short badge or figure shown in the matrix header line. */
  badge: string;
  /** Visual tone for quick scanning. */
  tone: CellTone;
  /** Supporting factual detail shown below the badge. */
  detail: string;
};

export type ComparedPlatform = {
  id: string;
  name: string;
  url: string;
  displayUrl: string;
  scope: PlatformScope;
  countryLabel: string;
  flag: string;
  operator: string;
  founded?: string;
  tagline: string;
  /** Whether this organisation is linked on psy.cards card backs or popovers. */
  psyCardsIntegration?: string;
  /** Filter flags for interactive toolbar toggles. */
  flags: {
    openSourceOrContent: boolean;
    hasMobileApp: boolean;
    hasDrugCheckingAlerts: boolean;
    hasTripReports: boolean;
    multilingual: boolean;
  };
  criteria: {
    substances: CriterionCell;
    mobileApp: CriterionCell;
    drugCheckingAlerts: CriterionCell;
    tripReports: CriterionCell;
    replications: CriterionCell;
    languages: CriterionCell;
    openSource: CriterionCell;
  };
  extras: {
    combinations: string;
    drugChecking: string;
    printMaterials: string;
    localContext: string;
  };
  strengths: string[];
};

export type DosewikiCollectionAudit = {
  id: string;
  title: string;
  path: string;
  url: string;
  sitemapCount: string;
  license: string;
  whatItContains: string;
  psyCardsLinkage: string;
  linked: boolean;
};

export function buildCompareSnapshot() {
  const columns = getColumns("en");
  const totalSubstances = columns.length;
  const coreSubstances = columns.filter((c) => c.review.origin === "tripsit").length;
  const extSubstances = totalSubstances - coreSubstances;
  const totalPairs = (totalSubstances * (totalSubstances - 1)) / 2;
  const effectIds = Object.keys(subjectiveEffectsFile);
  const dwCounts = getDosewikiCrosslinkCounts(effectIds);
  const kdSubstanceCount = Object.keys((knowdrugsFile as { substances?: Record<string, string> }).substances ?? {}).length;
  const kdServiceCount = Object.keys((knowdrugsFile as { services?: Record<string, string> }).services ?? {}).length;
  const orgIds = new Set(
    (organisationsFile as { organisations: Array<{ id: string }> }).organisations.map((o) => o.id)
  );

  const platforms: ComparedPlatform[] = [
    {
      id: "psy-cards",
      name: "psy.cards",
      url: "https://psy.cards",
      displayUrl: "psy.cards",
      scope: "baseline",
      countryLabel: "Europe / International",
      flag: "🇪🇺",
      operator: "PsychedeliCare.eu & open-source contributors",
      founded: "2025",
      tagline:
        `Two-sided A6 harm-reduction cards, ${totalSubstances}×${totalSubstances} interaction matrix, and offline tools across print, web PWA, and native mobile apps.`,
      psyCardsIntegration: "Reference baseline",
      flags: {
        openSourceOrContent: true,
        hasMobileApp: true,
        hasDrugCheckingAlerts: false,
        hasTripReports: false,
        multilingual: true,
      },
      criteria: {
        substances: {
          badge: `${totalSubstances} cards`,
          tone: "yes",
          detail: `${coreSubstances} TripSit chart substances/classes + ${extSubstances} extensions · ${totalPairs} checked interaction pairs`,
        },
        mobileApp: {
          badge: "In development",
          tone: "planned",
          detail: "Native SwiftUI (iOS/iPadOS 26) & Jetpack Compose (Android) in monorepo; offline web PWA live",
        },
        drugCheckingAlerts: {
          badge: "Not planned",
          tone: "intentional-no",
          detail: "No live pill/sample alert feed (not planned); cards show expected reagent colours & strip prompts and deep-link to KnowDrugs & local labs",
        },
        tripReports: {
          badge: "Not planned",
          tone: "intentional-no",
          detail: "Out of scope for pocket reference cards; cross-links to Erowid & dose.wiki",
        },
        replications: {
          badge: "Not planned",
          tone: "intentional-no",
          detail: `48 minimalist animated vector motifs across ${effectIds.length} effects; cross-links to dose.wiki`,
        },
        languages: {
          badge: "8 (24 planned)",
          tone: "yes",
          detail: "EN, FR, DE, IT, ES, PT, PL, GA live; architecture targets all 24 official EU languages",
        },
        openSource: {
          badge: "Yes",
          tone: "yes",
          detail: "Public GitHub monorepo (psychedelicare/psy.cards); ISC TripSit baseline + open JSON overlays & SHA-256 provenance audit",
        },
      },
      extras: {
        combinations: `${totalSubstances}×${totalSubstances} interactive matrix (${totalPairs} pairs) + slang search`,
        drugChecking: "Expected reagent colour swatches + fentanyl/nitazene strip alerts; deep-links to KnowDrugs & local labs",
        printMaterials: "Print-ready two-sided A6 substance deck & folded pocket emergency cards",
        localContext: "50 European countries: legal status, emergency/poison numbers, drug-checking & counselling directory",
      },
      strengths: [
        "Designed around a strict two-sided A6 budget readable in 15 seconds at an event or in print",
        "Personalised mg/kg & Widmark BAC dose limits, daylight effect timeline, and private on-device tools",
        "Explicit peer-review badges separating upstream TripSit baseline from unreviewed extensions",
      ],
    },

    // ======================== INTERNATIONAL ========================
    {
      id: "dose-wiki",
      name: "dose.wiki",
      url: "https://dose.wiki/",
      displayUrl: "dose.wiki",
      scope: "international",
      countryLabel: "International",
      flag: "🌐",
      operator: "Josie Kins & Lyrea (independent open dataset project)",
      founded: "2025–2026 (v0.9 beta)",
      tagline:
        "Open psychopharmacology encyclopedia, structured dataset, Subjective Effect Index, replication archive, and public REST API.",
      psyCardsIntegration: `Cross-linked on ${dwCounts.totalCardsLinked}/${totalSubstances} substance cards, ${dwCounts.articles} intensity-scale guides & ${dwCounts.matchedEffects}/${dwCounts.totalEffects} subjective-effect cards`,
      flags: {
        openSourceOrContent: true,
        hasMobileApp: false,
        hasDrugCheckingAlerts: false,
        hasTripReports: true,
        multilingual: true,
      },
      criteria: {
        substances: {
          badge: "265",
          tone: "yes",
          detail: "265 live substance monographs (266 in beta JSON snapshot) + 13 categories & 137 mechanism pages",
        },
        mobileApp: {
          badge: "Companion (Piru)",
          tone: "partial",
          detail: "No first-party app; official partner Piru (iOS TestFlight, Android & macOS) bundles dose.wiki data offline",
        },
        drugCheckingAlerts: {
          badge: "No (reagents only)",
          tone: "no",
          detail: "No pill/sample warning feed; monographs embed expected PRO Test Kit colorimetric reagent reactions",
        },
        tripReports: {
          badge: "Yes (276)",
          tone: "yes",
          detail: "276 editor-reviewed experience reports + public CC0 report intake form (/reports)",
        },
        replications: {
          badge: "Yes (8,700+)",
          tone: "yes",
          detail: "8,741 indexed image, video & audio replications (~6,626 curated items) + tutorials & /embed/replications",
        },
        languages: {
          badge: "3",
          tone: "partial",
          detail: "English (dose.wiki), Simplified Chinese (zh.dose.wiki), Russian (ru.dose.wiki) + translation glossary",
        },
        openSource: {
          badge: "Yes (MIT + CC0)",
          tone: "yes",
          detail: "MIT Next.js code (josikinzz/dosewiki); CC0 1.0 prose, SubstanceIndex.json & molecule SVGs; open REST API (/api/v1)",
        },
      },
      extras: {
        combinations: "Per-substance Dangerous / Unsafe / Caution lists imported from TripSit",
        drugChecking: "Live normalized colorimetric reagent tables fetched from PRO Test Kit (protestkit.eu)",
        printMaterials: "Web & JSON/SVG downloads only (no print card layouts)",
        localContext: "International UN scheduling + statutory country & US-state legality citations per substance",
      },
      strengths: [
        "Deepest open-data psychopharmacology schema online with unauthenticated CORS REST API & OpenAPI 3.1 spec",
        "Automated entailment auditing + human expert review status tracked per monograph",
        "Canonical modern home of the 233-article Subjective Effect Index and 8,700+ artist replications",
      ],
    },
    {
      id: "knowdrugs-app",
      name: "KnowDrugs",
      url: "https://knowdrugs.app/en",
      displayUrl: "knowdrugs.app",
      scope: "international",
      countryLabel: "Europe / International",
      flag: "🌐",
      operator: "KnowDrugs (Philipp Krehl, Berlin)",
      founded: "2016",
      tagline:
        "Mobile-first European harm-reduction app aggregating real-time drug-checking pill/powder warnings, 300+ factsheets, and local services.",
      psyCardsIntegration: `Cross-linked on ${kdSubstanceCount}/${totalSubstances} substance cards & ${kdServiceCount} European drug-checking services (knowdrugs.json)`,
      flags: {
        openSourceOrContent: false,
        hasMobileApp: true,
        hasDrugCheckingAlerts: true,
        hasTripReports: false,
        multilingual: true,
      },
      criteria: {
        substances: {
          badge: "302",
          tone: "yes",
          detail: "Plain-language substance factsheets with cited dose/duration by route, risks & interactions",
        },
        mobileApp: {
          badge: "Yes (iOS & Android)",
          tone: "yes",
          detail: "Native iOS & Android apps with offline factsheets, emergency first-aid steps & pill alerts",
        },
        drugCheckingAlerts: {
          badge: "Yes (live EU feed)",
          tone: "yes",
          detail: "Aggregates real-time lab-tested pill, powder, blotter & cannabis warnings (photos, mg dose, adulterants) from 13+ European drug-checking services + push notifications",
        },
        tripReports: {
          badge: "No",
          tone: "no",
          detail: "Not offered",
        },
        replications: {
          badge: "No",
          tone: "no",
          detail: "Not offered",
        },
        languages: {
          badge: "5",
          tone: "yes",
          detail: "EN, DE, FR, ES, PL (no Italian edition)",
        },
        openSource: {
          badge: "No",
          tone: "no",
          detail: "Proprietary codebase & restrictive anti-scraping terms; free, ad-free & no user tracking",
        },
      },
      extras: {
        combinations: "Per-substance interaction warnings within each factsheet",
        drugChecking: "Core feature: live European lab pill, powder & blotter alerts (CH, AT, DE, FR, ES, NL)",
        printMaterials: "Digital mobile app & web portal only",
        localContext: "Test & Talk directory of European drug-checking & counselling centres + one-tap emergency numbers",
      },
      strengths: [
        "Best-in-class aggregation of live European drug-checking lab alerts searchable by pill logo or compound",
        "Battle-tested native iOS and Android apps widely used across European festival & club scenes",
      ],
    },
    {
      id: "psychonautwiki",
      name: "PsychonautWiki",
      url: "https://psychonautwiki.org",
      displayUrl: "psychonautwiki.org",
      scope: "international",
      countryLabel: "International",
      flag: "🌐",
      operator: "PsychonautWiki community volunteers",
      founded: "2011",
      tagline:
        "Long-standing community MediaWiki documenting psychoactive substances, pharmacology, dosing, and subjective phenomenology.",
      psyCardsIntegration: `Subjective effect taxonomy & ${effectIds.length} intro descriptions imported via MediaWiki API with attribution links`,
      flags: {
        openSourceOrContent: true,
        hasMobileApp: true,
        hasDrugCheckingAlerts: false,
        hasTripReports: true,
        multilingual: false,
      },
      criteria: {
        substances: {
          badge: "400+",
          tone: "yes",
          detail: "Encyclopedic MediaWiki articles spanning classical drugs, pharmaceuticals & research chemicals",
        },
        mobileApp: {
          badge: "Yes (freemium)",
          tone: "partial",
          detail: "PsychonautWiki Journal (iOS & Android): originally open-source, later closed-source/monetized; GPLv3 forks exist",
        },
        drugCheckingAlerts: {
          badge: "No",
          tone: "no",
          detail: "Static reagent testing wiki guides only; no lab sample results or pill warnings",
        },
        tripReports: {
          badge: "Yes (~200+)",
          tone: "yes",
          detail: "Curated Experience Index categorized by substance",
        },
        replications: {
          badge: "Yes",
          tone: "yes",
          detail: "Curated image, animation & audio replications gallery",
        },
        languages: {
          badge: "1",
          tone: "no",
          detail: "English only",
        },
        openSource: {
          badge: "Content (CC BY-SA)",
          tone: "partial",
          detail: "Wiki prose under CC BY-SA 4.0; GraphQL API public; official Journal mobile app now closed-source",
        },
      },
      extras: {
        combinations: "Dangerous/unsafe interaction callouts on substance articles",
        drugChecking: "General reagent testing guides (no live pill warnings)",
        printMaterials: "Web encyclopedia only",
        localContext: "Selected country legal status summaries on substance pages",
      },
      strengths: [
        "Decade-long reference standard for research-chemical dosing tables and subjective-effect vocabulary",
      ],
    },
    {
      id: "tripsit",
      name: "TripSit",
      url: "https://tripsit.me",
      displayUrl: "tripsit.me",
      scope: "international",
      countryLabel: "International",
      flag: "🌐",
      operator: "TripSit volunteer harm-reduction collective",
      founded: "2011",
      tagline:
        "Creator of the canonical drug combination chart, 555-substance JSON factsheet database, and live peer support chat.",
      psyCardsIntegration: "Primary upstream dataset (drugs/ submodule + vendored combogen/config.json)",
      flags: {
        openSourceOrContent: true,
        hasMobileApp: false,
        hasDrugCheckingAlerts: false,
        hasTripReports: false,
        multilingual: true,
      },
      criteria: {
        substances: {
          badge: "555 (25–31 chart)",
          tone: "yes",
          detail: "555 concise factsheets in TripSit/drugs; 25 columns in the classic combination chart",
        },
        mobileApp: {
          badge: "Discontinued",
          tone: "no",
          detail: "Legacy mobile app unmaintained; web factsheets + Discord/IRC live tripsitting chat",
        },
        drugCheckingAlerts: {
          badge: "No",
          tone: "no",
          detail: "Basic expected test-kit notes per factsheet; no sample results or pill alerts",
        },
        tripReports: {
          badge: "No",
          tone: "no",
          detail: "Links out to Erowid Experience Vaults",
        },
        replications: {
          badge: "No",
          tone: "no",
          detail: "Not offered",
        },
        languages: {
          badge: "1 (4+ chart)",
          tone: "partial",
          detail: "Factsheets in English; combination chart labels translated into EN, FR, DE, IT & more",
        },
        openSource: {
          badge: "Yes (ISC)",
          tone: "yes",
          detail: "Open JSON datasets on GitHub (TripSit/drugs, ISC license) powering psy.cards, dose.wiki & others",
        },
      },
      extras: {
        combinations: "Originator of the widely adopted 6-tier drug combination matrix",
        drugChecking: "Basic test-kit notes per factsheet",
        printMaterials: "Downloadable combination chart posters",
        localContext: "Global helpline directory on wiki; no per-substance country legality pack",
      },
      strengths: [
        "Foundational open-source interaction matrix trusted across the global harm-reduction ecosystem",
        "24/7 volunteer peer support & tripsitting chat",
      ],
    },
    {
      id: "erowid",
      name: "Erowid",
      url: "https://www.erowid.org",
      displayUrl: "erowid.org",
      scope: "international",
      countryLabel: "United States / International",
      flag: "🌐",
      operator: "Erowid Center (501(c)(3) non-profit)",
      founded: "1995",
      tagline:
        "Historic digital library of psychoactive plants, chemicals, literature archives (PiHKAL/TiHKAL), and 35,000+ experience reports.",
      psyCardsIntegration: "Linked from substance cards for Trip Reports, PiHKAL & TiHKAL entries",
      flags: {
        openSourceOrContent: false,
        hasMobileApp: false,
        hasDrugCheckingAlerts: true,
        hasTripReports: true,
        multilingual: false,
      },
      criteria: {
        substances: {
          badge: "700+",
          tone: "yes",
          detail: "700+ plant, chemical, smart-drug & pharmaceutical vaults",
        },
        mobileApp: {
          badge: "No",
          tone: "no",
          detail: "Classic static desktop/mobile web pages only",
        },
        drugCheckingAlerts: {
          badge: "Archive (DrugsData)",
          tone: "partial",
          detail: "Co-runs DrugsData.org (18,000+ GC/MS pill & powder lab results since 1996; new US mail-in submissions paused in 2024)",
        },
        tripReports: {
          badge: "Yes (35,000+)",
          tone: "yes",
          detail: "Experience Vaults: largest human-moderated trip-report archive in the world",
        },
        replications: {
          badge: "No",
          tone: "no",
          detail: "Visionary art vaults, but no structured subjective-effect replications",
        },
        languages: {
          badge: "1",
          tone: "no",
          detail: "English only",
        },
        openSource: {
          badge: "No",
          tone: "no",
          detail: "Closed-source archive; custom non-commercial educational copyright",
        },
      },
      extras: {
        combinations: "Scattered vault notes & experience reports; no unified matrix",
        drugChecking: "Co-runs DrugsData.org (formerly EcstasyData) GC/MS laboratory testing archive",
        printMaterials: "Archival newsletters (Erowid Extracts)",
        localContext: "US-centric legal vaults",
      },
      strengths: [
        "Unmatched 30-year primary archive of qualitative trip reports, chemistry texts, and forensic DrugsData history",
      ],
    },

    // ======================== SWITZERLAND (CH) ========================
    {
      id: "know-drugs-ch",
      name: "Drugs – Just Say Know (know-drugs.ch)",
      url: "https://de.know-drugs.ch",
      displayUrl: "de.know-drugs.ch",
      scope: "switzerland",
      countryLabel: "Switzerland",
      flag: "🇨🇭",
      operator: "Arbeitsgruppe Know-Drugs (11 Swiss harm-reduction services & toxicologists)",
      founded: "Swiss coalition",
      tagline:
        "Trilingual Swiss coalition portal & printed booklet covering 30 recreational substances, Mischkonsum, and Swiss drug-checking warnings.",
      psyCardsIntegration: "Coalition members (Infodrog, Saferparty, Nuit Blanche, Danno.ch, eve&rave CH, rave it safe, DIBS) featured on CH card backs",
      flags: {
        openSourceOrContent: false,
        hasMobileApp: false,
        hasDrugCheckingAlerts: true,
        hasTripReports: false,
        multilingual: true,
      },
      criteria: {
        substances: {
          badge: "30",
          tone: "yes",
          detail: "30 recreational substance profiles + common Mischkonsum combinations (distinct from knowdrugs.app)",
        },
        mobileApp: {
          badge: "No",
          tone: "no",
          detail: "Responsive web app (with web manifest), no App Store / Google Play app",
        },
        drugCheckingAlerts: {
          badge: "Yes (CH alerts)",
          tone: "yes",
          detail: "Publishes current Swiss cantonal drug-checking high-dose & adulterant warnings (/drugchecking)",
        },
        tripReports: {
          badge: "No",
          tone: "no",
          detail: "Not offered",
        },
        replications: {
          badge: "No",
          tone: "no",
          detail: "Not offered",
        },
        languages: {
          badge: "3",
          tone: "yes",
          detail: "DE (de.know-drugs.ch), FR (fr.know-drugs.ch), IT (it.know-drugs.ch)",
        },
        openSource: {
          badge: "No",
          tone: "no",
          detail: "Closed-source institutional coalition site (© Arbeitsgruppe Know-Drugs)",
        },
      },
      extras: {
        combinations: "Dedicated Mischkonsum (polydrug) risk guidance per substance",
        drugChecking: "Publishes current Swiss cantonal drug-checking substance warnings (/drugchecking)",
        printMaterials: "Free orderable printed pocket brochure ('Drugs – Just Say Know') across Switzerland",
        localContext: "Swiss law, cantonal drug-checking offices & addiction services",
      },
      strengths: [
        "Scientifically reviewed by Swiss forensic toxicologists (CURML, UZH, Cantonal Bern Lab) and 11 frontline services",
        "Closest conceptual cousin to psy.cards in Switzerland: concise 30-substance scope, trilingual (DE/FR/IT), web + print booklet",
      ],
    },
    {
      id: "saferparty-ch",
      name: "Saferparty.ch (DIZ Zürich)",
      url: "https://www.saferparty.ch",
      displayUrl: "saferparty.ch",
      scope: "switzerland",
      countryLabel: "Switzerland (widely read across DACH)",
      flag: "🇨🇭",
      operator: "Stadt Zürich — Drogeninformationszentrum (DIZ)",
      founded: "2001",
      tagline:
        "Gold-standard DACH municipal drug-checking and substance-information portal publishing weekly lab alerts from Zürich.",
      psyCardsIntegration: orgIds.has("saferparty-zh")
        ? "Featured on CH card backs (saferparty-zh) & cited for MDMA 1.5/1.3 mg/kg personal dosing"
        : "Cited for MDMA mg/kg dosing",
      flags: {
        openSourceOrContent: false,
        hasMobileApp: false,
        hasDrugCheckingAlerts: true,
        hasTripReports: false,
        multilingual: true,
      },
      criteria: {
        substances: {
          badge: "64",
          tone: "yes",
          detail: "64 detailed clinical/nightlife substance profiles including NPS, cathinones & psychedelics",
        },
        mobileApp: {
          badge: "No",
          tone: "no",
          detail: "Mobile-optimized web portal; warnings syndicated into KnowDrugs app",
        },
        drugCheckingAlerts: {
          badge: "Yes (primary lab)",
          tone: "yes",
          detail: "Primary HPLC/GC-MS municipal lab publishing weekly quantitative mg pill & adulterated powder alerts (upstream feed for KnowDrugs)",
        },
        tripReports: {
          badge: "No",
          tone: "no",
          detail: "Not offered",
        },
        replications: {
          badge: "No",
          tone: "no",
          detail: "Not offered",
        },
        languages: {
          badge: "2",
          tone: "partial",
          detail: "DE, EN",
        },
        openSource: {
          badge: "No",
          tone: "no",
          detail: "Municipal public-health portal (City of Zürich)",
        },
      },
      extras: {
        combinations: "Mischkonsum danger notes on every substance profile",
        drugChecking: "Primary laboratory source: high-dose pill & adulterated powder alerts with quantitative mg results",
        printMaterials: "Printed flyers & info cards at Zürich DIZ and mobile festival labs",
        localContext: "Swiss legal status, Zürich walk-in/appointment checking & online counselling",
      },
      strengths: [
        "Primary quantitative HPLC/GC-MS lab data source relied upon across Switzerland, Germany, and Austria",
      ],
    },

    // ======================== FRANCE (FR) ========================
    {
      id: "psychoactif",
      name: "Psychoactif & PsychoWiki",
      url: "https://www.psychoactif.org",
      displayUrl: "psychoactif.org",
      scope: "france",
      countryLabel: "France",
      flag: "🇫🇷",
      operator: "Association PsychoACTIF (peer self-support NGO)",
      founded: "2006",
      tagline:
        "France's largest peer-run harm-reduction community: active Q&A forum, thousands of lived-experience témoignages, collaborative PsychoWiki, and remote drug checking.",
      psyCardsIntegration: orgIds.has("psychoactif")
        ? "Featured on FR card backs (organisations.json: psychoactif)"
        : undefined,
      flags: {
        openSourceOrContent: true,
        hasMobileApp: false,
        hasDrugCheckingAlerts: true,
        hasTripReports: true,
        multilingual: false,
      },
      criteria: {
        substances: {
          badge: "~100+",
          tone: "yes",
          detail: "Collaborative French PsychoWiki substance, substitution, route & harm-reduction articles",
        },
        mobileApp: {
          badge: "No",
          tone: "no",
          detail: "Responsive web forum & MediaWiki only",
        },
        drugCheckingAlerts: {
          badge: "Mail-in + forum alerts",
          tone: "partial",
          detail: "Operates mail-in lab analysis ('analyse à distance') & relays French adulterant alerts on forum boards; no searchable pill database",
        },
        tripReports: {
          badge: "Yes (thousands)",
          tone: "yes",
          detail: "Dedicated Trip Reports & Témoignages forum boards with peer harm-reduction replies",
        },
        replications: {
          badge: "No",
          tone: "no",
          detail: "Not offered",
        },
        languages: {
          badge: "1",
          tone: "no",
          detail: "FR",
        },
        openSource: {
          badge: "Content (CC BY-NC-SA)",
          tone: "partial",
          detail: "Wiki & forum content licensed CC BY-NC-SA; built on open MediaWiki/FluxBB without a custom public repo",
        },
      },
      extras: {
        combinations: "PsychoWiki interaction notes & TripSit translations cited by peers",
        drugChecking: "Operates mail-in remote laboratory analysis ('analyse à distance') for French users",
        printMaterials: "Web community only",
        localContext: "French law, CAARUD/CSAPA navigation, opioid substitution & French street-market trends",
      },
      strengths: [
        "Unrivalled organic search reach and peer trust among French-speaking people who use drugs",
        "Bridges recreational nightlife substances, prescription/substitution care, and mail-in lab checking",
      ],
    },
    {
      id: "drogues-info-service",
      name: "Drogues Info Service",
      url: "https://www.drogues-info-service.fr",
      displayUrl: "drogues-info-service.fr",
      scope: "france",
      countryLabel: "France",
      flag: "🇫🇷",
      operator: "Santé publique France (national public-health agency)",
      founded: "1990 (helpline) / web portal",
      tagline:
        "France's official state drug-information portal combining Le dico des drogues, 7/7 free helpline & chat, Q&A forums, and a 3,000-service directory.",
      psyCardsIntegration: orgIds.has("drogues-info-service")
        ? "Featured on FR card backs (organisations.json: drogues-info-service · 0 800 23 13 13)"
        : undefined,
      flags: {
        openSourceOrContent: false,
        hasMobileApp: false,
        hasDrugCheckingAlerts: false,
        hasTripReports: true,
        multilingual: false,
      },
      criteria: {
        substances: {
          badge: "~45",
          tone: "yes",
          detail: "Alphabetical Dico des drogues covering illicit drugs, alcohol, tobacco, medications & NPS classes",
        },
        mobileApp: {
          badge: "No",
          tone: "no",
          detail: "No general substance app (only targeted cessation tools such as Jeanne for cannabis)",
        },
        drugCheckingAlerts: {
          badge: "No",
          tone: "no",
          detail: "Refers callers to local CAARUDs; publishes no sample results or pill warnings",
        },
        tripReports: {
          badge: "Forum témoignages",
          tone: "partial",
          detail: "Moderated user testimonies focused on support & cessation rather than dosage/trip documentation",
        },
        replications: {
          badge: "No",
          tone: "no",
          detail: "Not offered",
        },
        languages: {
          badge: "1",
          tone: "no",
          detail: "FR",
        },
        openSource: {
          badge: "No",
          tone: "no",
          detail: "Government public-health platform (Santé publique France)",
        },
      },
      extras: {
        combinations: "General poly-consumption warnings; no quantitative dosing or interaction matrix",
        drugChecking: "Refers users to CAARUDs (does not publish pill warnings or dosing guides)",
        printMaterials: "Santé publique France prevention brochures",
        localContext: "Authoritative French legal penalties, detection windows & 3,000+ CAARUD/CSAPA/CJC directory",
      },
      strengths: [
        "Highest mainstream French web traffic; free 7/7 anonymous helpline (0 800 23 13 13) & live professional chat",
        "Deliberately omits practical dosing ranges (leaving a major gap that Psychoactif, Techno+ & psy.cards fill)",
      ],
    },
    {
      id: "techno-plus",
      name: "Techno+",
      url: "https://technoplus.org",
      displayUrl: "technoplus.org",
      scope: "france",
      countryLabel: "France",
      flag: "🇫🇷",
      operator: "Techno+ (community party-health association)",
      founded: "1995",
      tagline:
        "France's pioneering rave and free-party peer harm-reduction NGO, famous for pocket substance flyers and its offline festival mobile app.",
      psyCardsIntegration: orgIds.has("techno-plus")
        ? "Featured on FR card backs (organisations.json: techno-plus)"
        : undefined,
      flags: {
        openSourceOrContent: false,
        hasMobileApp: true,
        hasDrugCheckingAlerts: false,
        hasTripReports: false,
        multilingual: false,
      },
      criteria: {
        substances: {
          badge: "~20",
          tone: "partial",
          detail: "Curated party-substance & practice sheets (MDMA, Ketamine, LSD, Speed, Coke, GHB/GBL, 2C-B, RC, Sniff, Drug Mix)",
        },
        mobileApp: {
          badge: "Yes (Android APK)",
          tone: "partial",
          detail: "Offline festival app with substance sheets & TripSit Drug Mix; sideloaded via technoplus.org after app-store removals",
        },
        drugCheckingAlerts: {
          badge: "Site map only",
          tone: "no",
          detail: "Maps French drug-checking points & runs festival stands; no public pill/sample warning feed",
        },
        tripReports: {
          badge: "No",
          tone: "no",
          detail: "Not offered",
        },
        replications: {
          badge: "No",
          tone: "no",
          detail: "Not offered",
        },
        languages: {
          badge: "1",
          tone: "no",
          detail: "FR (selected print flyers translated into EN/ES)",
        },
        openSource: {
          badge: "No",
          tone: "no",
          detail: "Volunteer-built NGO website & APK without a public source repository",
        },
      },
      extras: {
        combinations: "Printed & in-app 'Drug Mix' chart adapted from TripSit",
        drugChecking: "Interactive map of French drug-checking services + on-site festival outreach",
        printMaterials: "Iconic illustrated accordion pocket flyers ('dépliants') handed out at raves since 1995",
        localContext: "French rave law, roadside drug-testing rules, hearing protection & party first aid",
      },
      strengths: [
        "Closest French cultural parallel to psy.cards: pocket print cards + offline mobile reference + TripSit combo matrix",
        "Illustrates app-store moderation risk for harm-reduction apps (why psy.cards maintains an installable offline PWA alongside native apps)",
      ],
    },
    {
      id: "analyse-ton-prod",
      name: "Analyse ton prod' (ATP)",
      url: "https://www.analysetonprod.fr",
      displayUrl: "analysetonprod.fr",
      scope: "france",
      countryLabel: "France",
      flag: "🇫🇷",
      operator: "Fédération Addiction (national harm-reduction network)",
      founded: "2023–2024",
      tagline:
        "France's national drug-checking gateway mapping 200+ anonymous laboratory sample-collection points across metropolitan and overseas France.",
      psyCardsIntegration: orgIds.has("analyse-ton-prod")
        ? "Featured on FR card backs (organisations.json: analyse-ton-prod)"
        : undefined,
      flags: {
        openSourceOrContent: false,
        hasMobileApp: false,
        hasDrugCheckingAlerts: true,
        hasTripReports: false,
        multilingual: true,
      },
      criteria: {
        substances: {
          badge: "Service map",
          tone: "partial",
          detail: "Covers any submitted street substance via lab testing rather than hosting a static substance encyclopedia",
        },
        mobileApp: {
          badge: "No",
          tone: "no",
          detail: "Mobile-friendly web locator map",
        },
        drugCheckingAlerts: {
          badge: "Yes (200+ lab points)",
          tone: "yes",
          detail: "National French network of 200+ anonymous HPLC/GC-MS/NMR collection points & regional toxicovigilance alerts",
        },
        tripReports: {
          badge: "No",
          tone: "no",
          detail: "Not offered",
        },
        replications: {
          badge: "No",
          tone: "no",
          detail: "Not offered",
        },
        languages: {
          badge: "2",
          tone: "partial",
          detail: "FR, EN",
        },
        openSource: {
          badge: "No",
          tone: "no",
          detail: "Non-profit federation portal",
        },
      },
      extras: {
        combinations: "Delivered 1-on-1 during lab result restitution interviews",
        drugChecking: "200+ free, anonymous HPLC/GC-MS/NMR collection sites (CAARUD, CSAPA, party NGOs)",
        printMaterials: "Partner flyers & posters for collection sites",
        localContext: "French public-health code Art. L3411-8 legal protections & regional checking access",
      },
      strengths: [
        "Essential national infrastructure connecting French users to quantitative laboratory drug checking",
      ],
    },

    // ======================== GERMANY (DE) ========================
    {
      id: "drugcom-de",
      name: "drugcom.de",
      url: "https://www.drugcom.de",
      displayUrl: "drugcom.de",
      scope: "germany",
      countryLabel: "Germany",
      flag: "🇩🇪",
      operator: "BIÖG — Bundesinstitut für Öffentliche Gesundheit (formerly BZgA)",
      founded: "2001",
      tagline:
        "Germany's highest-traffic federal drug prevention and harm-reduction portal with a 253-entry Drogenlexikon, self-tests, and anonymous counselling.",
      psyCardsIntegration: orgIds.has("drugcom")
        ? "Featured on DE card backs (organisations.json: drugcom)"
        : undefined,
      flags: {
        openSourceOrContent: false,
        hasMobileApp: false,
        hasDrugCheckingAlerts: false,
        hasTripReports: false,
        multilingual: false,
      },
      criteria: {
        substances: {
          badge: "253 entries",
          tone: "yes",
          detail: "A–Z Drogenlexikon covering psychoactive substances, drug classes, pharmacology & legal terms",
        },
        mobileApp: {
          badge: "No",
          tone: "no",
          detail: "Responsive web portal & web-based coaching tools",
        },
        drugCheckingAlerts: {
          badge: "No",
          tone: "no",
          detail: "Occasional trend news articles; no live pill or sample warning database",
        },
        tripReports: {
          badge: "No",
          tone: "no",
          detail: "Publishes research news & FAQs rather than user trip reports",
        },
        replications: {
          badge: "No",
          tone: "no",
          detail: "Not offered",
        },
        languages: {
          badge: "1",
          tone: "no",
          detail: "DE",
        },
        openSource: {
          badge: "No",
          tone: "no",
          detail: "Federal public-health institute portal (BIÖG)",
        },
      },
      extras: {
        combinations: "Narrative risk descriptions; no dosing tables or combination matrix",
        drugChecking: "News articles on drug trends; no live pill warning database",
        printMaterials: "Federal BIÖG brochures",
        localContext: "German BtMG/CanG/NpSG context, anonymous chat/email counselling & nationwide clinic finder",
      },
      strengths: [
        "Dominant German organic search presence for youth/adult substance queries + free professional chat counselling",
        "Like Drogues Info Service in France, avoids quantitative dose scales — creating demand for scene-specific tools",
      ],
    },
    {
      id: "mindzone-info",
      name: "mindzone.info",
      url: "https://mindzone.info",
      displayUrl: "mindzone.info",
      scope: "germany",
      countryLabel: "Germany (Bavaria / nationwide online)",
      flag: "🇩🇪",
      operator: "Mindzone / Caritas Bayern (state-supported party prevention)",
      founded: "1996",
      tagline:
        "Germany's premier club and festival safer-use platform ('sauber drauf!'), featuring 60 substance profiles, pill alerts, podcast, and a 22-language app.",
      psyCardsIntegration: orgIds.has("mindzone")
        ? "Featured on DE card backs & KnowDrugs service links (organisations.json: mindzone)"
        : undefined,
      flags: {
        openSourceOrContent: false,
        hasMobileApp: true,
        hasDrugCheckingAlerts: true,
        hasTripReports: false,
        multilingual: true,
      },
      criteria: {
        substances: {
          badge: "60",
          tone: "yes",
          detail: "60 Substanzen A–Z profiles covering party drugs, psychedelics, benzos, opioids, Kratom, Poppers & NPS",
        },
        mobileApp: {
          badge: "Yes (iOS & Android)",
          tone: "yes",
          detail: "'MINDZONE – sauberdrauf!' app with offline safer-use info, pill warnings, emergency steps & chat link",
        },
        drugCheckingAlerts: {
          badge: "Yes (curated feed)",
          tone: "yes",
          detail: "Publishes curated DACH/European pill & adulterant warnings on web and inside the Mindzone mobile app",
        },
        tripReports: {
          badge: "No",
          tone: "no",
          detail: "Not offered",
        },
        replications: {
          badge: "No",
          tone: "no",
          detail: "Not offered",
        },
        languages: {
          badge: "1 web · 22 app",
          tone: "yes",
          detail: "German website; mobile app localized into 22 languages (DE, EN, FR, IT, ES, PL, TR, UK, AR, RU, ZH…)",
        },
        openSource: {
          badge: "No",
          tone: "no",
          detail: "Closed-source public-health project",
        },
      },
      extras: {
        combinations: "Safer-Use & Mischkonsum risk sections per substance",
        drugChecking: "Curated European pill & adulterant warnings (syndicated from DACH labs)",
        printMaterials: "Widely distributed pocket info flyers at Bavarian & German clubs/festivals",
        localContext: "German law (BtMG/NpSG/KCanG), DigiSucht anonymous online counselling & festival stands",
      },
      strengths: [
        "Benchmark German nightlife resource combining credible peer tone, 60 substance profiles, and 22-language mobile app accessibility",
      ],
    },
    {
      id: "drug-scouts",
      name: "Drug Scouts",
      url: "https://www.drugscouts.de",
      displayUrl: "drugscouts.de",
      scope: "germany",
      countryLabel: "Germany (Leipzig / nationwide online)",
      flag: "🇩🇪",
      operator: "Drug Scouts — Suchtzentrum Leipzig gGmbH",
      founded: "1996",
      tagline:
        "Renowned German harm-reduction project combining an in-depth Stofflexikon, moderated Erfahrungsberichte (trip reports), and 'Frag die Scouts' Q&A.",
      psyCardsIntegration: orgIds.has("drug-scouts")
        ? "Featured on DE card backs & KnowDrugs service links (organisations.json: drug-scouts)"
        : undefined,
      flags: {
        openSourceOrContent: false,
        hasMobileApp: false,
        hasDrugCheckingAlerts: true,
        hasTripReports: true,
        multilingual: false,
      },
      criteria: {
        substances: {
          badge: "~80+",
          tone: "yes",
          detail: "Detailed Stofflexikon & Substanzinfos A–Z with safer-use rules & pharmacology",
        },
        mobileApp: {
          badge: "No",
          tone: "no",
          detail: "Web portal & printed flyers only",
        },
        drugCheckingAlerts: {
          badge: "Regional warnings",
          tone: "partial",
          detail: "Publishes regional/European Pillenwarnungen & campaigns for German drug checking",
        },
        tripReports: {
          badge: "Yes",
          tone: "yes",
          detail: "Long-running moderated Erfahrungsberichte archive organized by substance for consumption reflection",
        },
        replications: {
          badge: "No",
          tone: "no",
          detail: "Not offered",
        },
        languages: {
          badge: "1",
          tone: "no",
          detail: "DE (selected print leaflets translated into EN & other languages)",
        },
        openSource: {
          badge: "No",
          tone: "no",
          detail: "Non-profit regional project website",
        },
      },
      extras: {
        combinations: "Mischkonsum warnings & dedicated combination leaflets",
        drugChecking: "Publishes regional warnings & campaigns for German drug checking",
        printMaterials: "Well-known pocket substance & safer-sniffing brochures across East German clubs/festivals",
        localContext: "German law, Leipzig walk-in/phone counselling & public Q&A archive",
      },
      strengths: [
        "One of the few institutional German harm-reduction portals that hosts curated user trip reports alongside professional Q&A",
      ],
    },
    {
      id: "eve-rave",
      name: "Eve & Rave (eve-rave.net / eve-rave.ch)",
      url: "https://www.eve-rave.ch",
      displayUrl: "eve-rave.net · eve-rave.ch",
      scope: "germany",
      countryLabel: "Germany & Switzerland (German-speaking community)",
      flag: "🇩🇪",
      operator: "Eve & Rave e.V. (Berlin/Münster) & eve&rave Schweiz",
      founded: "1994 (Berlin) / 1996 (CH)",
      tagline:
        "Historic German-language rave harm-reduction movement running the largest German peer drug forum, Erfahrungsberichte archive, and Substanzhandbuch.",
      psyCardsIntegration: orgIds.has("eve-rave-ch")
        ? "Featured on CH card backs (organisations.json: eve-rave-ch)"
        : undefined,
      flags: {
        openSourceOrContent: false,
        hasMobileApp: false,
        hasDrugCheckingAlerts: true,
        hasTripReports: true,
        multilingual: false,
      },
      criteria: {
        substances: {
          badge: "~35+ (hundreds in forum)",
          tone: "yes",
          detail: "Structured Substanzinfos & PDF Substanzhandbuch + hundreds of compounds discussed in forum boards",
        },
        mobileApp: {
          badge: "No",
          tone: "no",
          detail: "Web sites, phpBB community forum & downloadable PDF handbook",
        },
        drugCheckingAlerts: {
          badge: "Forum & CH alerts",
          tone: "partial",
          detail: "Dedicated Substanzwarnungen boards & eve&rave CH coalition warnings syndicated from Swiss/Austrian/Berlin labs",
        },
        tripReports: {
          badge: "Yes (thousands)",
          tone: "yes",
          detail: "Largest German-language peer Erfahrungsberichte & safer-use discussion forum",
        },
        replications: {
          badge: "No",
          tone: "no",
          detail: "Not offered",
        },
        languages: {
          badge: "1",
          tone: "no",
          detail: "DE",
        },
        openSource: {
          badge: "No",
          tone: "no",
          detail: "Non-profit association sites & phpBB forum",
        },
      },
      extras: {
        combinations: "Safer-use handbook sections & peer forum threads",
        drugChecking: "Decades of drug-checking advocacy + republished Swiss/Austrian/Berlin pill warnings",
        printMaterials: "Free downloadable & printed Substanzhandbuch + festival info stands & PsyCare",
        localContext: "German & Swiss drug law, festival PsyCare support & peer self-help",
      },
      strengths: [
        "German-speaking equivalent to France's Psychoactif: massive peer-authored forum memory and grassroots festival credibility since 1994",
      ],
    },
  ];

  const dosewikiCollections: DosewikiCollectionAudit[] = [
    {
      id: "substances",
      title: "Substance monographs",
      path: "/<slug> & /substances",
      url: "https://dose.wiki/substances",
      sitemapCount: "265 monographs",
      license: "CC0 1.0 prose & schema (interactions: TripSit; reagents: PRO Test Kit)",
      whatItContains:
        "Standardized psychopharmacology articles: summary, IUPAC/CAS/SMILES, dose & duration by route, subjective effects, receptor pharmacology, interactions, live reagent colours, tolerance, harm potential, country/US-state legality, entailment-audited citations, and human review status.",
      psyCardsLinkage: `Linked on ${dwCounts.monographs} substance cards in About (#pop-about), Test & prepare (#reagent-testing), Effects (#subjective-effects), and Legal status (#legality) — web, iOS & Android.`,
      linked: true,
    },
    {
      id: "categories",
      title: "Substance categories & groups",
      path: "/category/<key> & /substances/group/<group>",
      url: "https://dose.wiki/category/opioid",
      sitemapCount: "13 categories · 13 groups",
      license: "CC0 1.0",
      whatItContains:
        "Structured class directories grouping all catalogued compounds (e.g. 23 opioids, 28 benzodiazepines under GABAergics, synthetic cannabinoids, psychedelics, dissociatives, stimulants, antidepressants).",
      psyCardsLinkage: `Linked as class-directory fallbacks on ${dwCounts.categories} broad class cards (Opioids → /category/opioid, Benzodiazepines → /category/gabaergic, Synthetic Cannabinoids → /category/cannabinoid).`,
      linked: true,
    },
    {
      id: "effects",
      title: "Subjective Effect Index",
      path: "/effects & /effects/<slug>",
      url: "https://dose.wiki/effects",
      sitemapCount: "233 effect articles (+ 31 category/group pages)",
      license: "CC0 1.0 / CC BY-SA 4.0 historical PW staging noted",
      whatItContains:
        "Component-level phenomenology of altered states across visual, auditory, tactile, multisensory, cognitive, physical, disconnective, and transpersonal domains, paired with embedded replications.",
      psyCardsLinkage: `Linked on ${dwCounts.matchedEffects} of ${dwCounts.totalEffects} interactive Subjective Experience cards across web, iOS & Android alongside PsychonautWiki (30 slug renames normalized; 5 legacy PW-only slugs omitted).`,
      linked: true,
    },
    {
      id: "articles",
      title: "Effect Index reference & intensity articles",
      path: "/articles/<slug>",
      url: "https://dose.wiki/articles",
      sitemapCount: "10 pages (hub + 9 articles)",
      license: "CC0 1.0",
      whatItContains:
        "Long-form progression and methodology guides: DMT & DXM stage/plateau models, psychedelic & dissociative intensity scales, duration terminology, meditation, dreams, and lucid dreaming.",
      psyCardsLinkage: `Linked directly from the DMT (/articles/dmt) and DXM (/articles/dxm) substance cards' More section on web, iOS & Android.`,
      linked: true,
    },
    {
      id: "replications",
      title: "Visual, video & audio replications",
      path: "/replications & /replications/<slug>",
      url: "https://dose.wiki/replications",
      sitemapCount: "8,745 URLs (8,741 items + audio/tutorials)",
      license: "Creator copyright retained (not CC0; credited per artist)",
      whatItContains:
        "Community artwork, shader/video animations, and audio tracks recreating altered perception, cross-indexed to effects, substances, and 39 contributor profiles, plus /embed/replications.",
      psyCardsLinkage:
        "Not replicated inside psy.cards; reached directly via our 142 Subjective Experience card links (/effects/<slug>) and substance Effects popovers (#subjective-effects).",
      linked: true,
    },
    {
      id: "reports",
      title: "Experience / trip reports",
      path: "/reports & /reports/<slug>",
      url: "https://dose.wiki/reports",
      sitemapCount: "277 URLs (276 reports + hub)",
      license: "Legacy reports: author retained; new submissions (/reports/submit): CC0 1.0",
      whatItContains:
        "Editor-reviewed first-person qualitative accounts tagged with exact substances, routes, doses, timelines, and subjective effects.",
      psyCardsLinkage:
        "Not hosted on psy.cards; reachable on every linked dose.wiki substance monograph (#trip-reports) alongside Erowid Experience Vault links.",
      linked: true,
    },
    {
      id: "mechanisms",
      title: "Pharmacological mechanism indices",
      path: "/mechanism/<target>",
      url: "https://dose.wiki/mechanism/5-ht2a-receptor-agonist",
      sitemapCount: "137 receptor/transporter pages",
      license: "CC0 1.0",
      whatItContains:
        "Cross-substance binding-target directories (5-HT2A agonists, NMDA antagonists, KOR agonists, GABA-A benzodiazepine-site PAMs, SSRIs, MAOIs, etc.).",
      psyCardsLinkage:
        "Not linked directly from class cards because mechanism pages list every recreational compound sharing partial affinity (e.g. amphetamines on MAOI pages) without harm-reduction prose.",
      linked: false,
    },
    {
      id: "i18n-glossary",
      title: "Translated mirrors & terminology glossary",
      path: "zh.dose.wiki · ru.dose.wiki · /glossary",
      url: "https://dose.wiki/glossary",
      sitemapCount: "3 locales (en, zh-Hans, ru)",
      license: "CC0 1.0",
      whatItContains:
        "Translated article mirrors labelled with translation status, backed by a queryable approved psychopharmacology glossary.",
      psyCardsLinkage:
        "dose.wiki does not yet offer FR, DE, or IT; psy.cards links to the canonical English URLs and marks non-English links with hreflang='en'.",
      linked: false,
    },
    {
      id: "open-data-api",
      title: "Nightly JSON dumps, molecule SVGs & REST API",
      path: "/api/v1 · /about#data · /docs/license",
      url: "https://dose.wiki/about#data",
      sitemapCount: "18 OpenAPI v1.5.0 endpoints + 5 downloadable archives",
      license: "Code: MIT · Dataset & OpenChemLib SVGs: CC0 1.0 (strip TripSit interactions for commercial use)",
      whatItContains:
        "Unauthenticated CORS REST API (/api/v1/substances, /effects, /reports, /replications, /search, /glossary, /molecules/{slug}.svg) and nightly SubstanceIndex.json, EffectIndex.json, TripReports.json, Glossary.json & dosewiki-molecules.zip.",
      psyCardsLinkage:
        "Verified offline via packages/shared/data/dosewiki.json, check-dosewiki-links.mjs, and dosewiki.test.mjs without runtime external requests.",
      linked: true,
    },
  ];

  return {
    asOf: dwCounts.checked,
    psyCardsStats: {
      totalSubstances,
      coreSubstances,
      extSubstances,
      totalPairs,
      totalEffects: effectIds.length,
    },
    dosewikiCrosslinks: dwCounts,
    platforms,
    dosewikiCollections,
  };
}
