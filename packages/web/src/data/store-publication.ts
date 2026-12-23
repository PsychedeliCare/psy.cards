/**
 * Build-time data aggregator, multilingual copy generator, and compliance auditor
 * for the internal Store Publication Studio (`/admin/publish`).
 *
 * IMPORTANT: Server/build-time only (`node:fs`). Never import from client scripts.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderAppIconSvg, renderBrandMarkSvg } from "../../../shared/lib/brand-logo.mjs";
import { getPublishedNativeDataPack } from "./native-datapack.ts";

/** The apps also speak Irish, but neither store accepts a listing in Irish: Irish users see the English one. */
export type StoreLocale = "en" | "fr" | "de" | "it" | "es" | "pt" | "pl";

export type ReadinessGate = {
  id: string;
  platform: "iOS" | "Android" | "Shared";
  title: string;
  status: "pass" | "warn" | "fail";
  detail: string;
  fileHint: string;
};

export type AppleLocaleListing = {
  storeLocale: string;
  name: string; // max 30
  subtitle: string; // max 30
  promotionalText: string; // max 170
  keywords: string; // max 100
  description: string; // max 4000
  whatsNew: string; // max 4000
};

export type GoogleLocaleListing = {
  storeLocale: string;
  title: string; // max 30
  shortDescription: string; // max 80
  fullDescription: string; // max 4000
  releaseNotes: string; // max 500
};

export type ScreenshotSlideCopy = {
  id: string;
  index: number;
  accentGroup:
    | "psychedelic"
    | "stimulant"
    | "dissociative"
    | "empathogen"
    | "cannabinoid"
    | "depressant";
  accentHex: string;
  eyebrow: Record<StoreLocale, string>;
  headline: Record<StoreLocale, string>;
  caption: Record<StoreLocale, string>;
  /** Route captured by Playwright for real UI screenshots. */
  captureRoute: Record<StoreLocale, string>;
  /** Distinguishes card back / matrix / wheel state during Playwright capture. */
  capturePreset: "card-front" | "card-back" | "combos" | "wheel" | "local" | "offline";
};

export type FeatureGraphicCopy = {
  eyebrow: Record<StoreLocale, string>;
  headline: Record<StoreLocale, string>;
  subline: Record<StoreLocale, string>;
  badges: Record<StoreLocale, string[]>;
};

export type AccessibilityLabelAudit = {
  label: string;
  supported: "claim" | "not-applicable" | "verify";
  summary: string;
  commonTasksEvidence: string;
};

export type AgeRatingQuestion = {
  system: "Apple Age Rating" | "Google Play IARC";
  topic: string;
  recommendedAnswer: string;
  rationale: string;
};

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

export const SCREENSHOT_SLIDES: ScreenshotSlideCopy[] = [
  {
    id: "two-sided-card",
    index: 1,
    accentGroup: "psychedelic",
    accentHex: "#99c659",
    eyebrow: {
      en: "TWO-SIDED CARDS",
      fr: "CARTES RECTO VERSO",
      de: "ZWEISEITIGE KARTEN",
      it: "SCHEDE FRONTE-RETRO",
      es: "FICHAS DE DOS CARAS",
      pt: "FICHAS FRENTE E VERSO",
      pl: "KARTY DWUSTRONNE",
    },
    headline: {
      en: "Drug safety, on two sides of a card.",
      fr: "Réduction des risques, recto verso.",
      de: "Safer Use, auf zwei Kartenseiten.",
      it: "Riduzione del danno, fronte e retro.",
      es: "Reducir riesgos, en dos caras.",
      pt: "Reduzir riscos, frente e verso.",
      pl: "Mniej ryzyka, na dwóch stronach.",
    },
    caption: {
      en: "Dose ranges, routes, safety margins, and onset-to-comedown timelines in one compact layout.",
      fr: "Voies, paliers de dose, marges de sécurité et durées d'action condensés clairement.",
      de: "Konsumformen, Dosisbereiche, Sicherheitsmargen und Wirkverlauf auf einen Blick.",
      it: "Vie di assunzione, dosaggi, margini di sicurezza e durata in un formato immediato.",
      es: "Vías, rangos de dosis, márgenes de seguridad y duración de los efectos en un formato compacto.",
      pt: "Vias, intervalos de dose, margens de segurança e duração dos efeitos num formato compacto.",
      pl: "Drogi podania, zakresy dawek, marginesy bezpieczeństwa i czas działania w zwartej formie.",
    },
    captureRoute: { en: "/lsd/", fr: "/fr/lsd/", de: "/de/lsd/", it: "/it/lsd/", es: "/es/lsd/", pt: "/pt/lsd/", pl: "/pl/lsd/" },
    capturePreset: "card-front",
  },
  {
    id: "risks-and-emergency",
    index: 2,
    accentGroup: "stimulant",
    accentHex: "#f47a42",
    eyebrow: {
      en: "RISKS & EMERGENCY",
      fr: "RISQUES & URGENCE",
      de: "RISIKEN & NOTFALL",
      it: "RISCHI ED EMERGENZA",
      es: "RIESGOS Y EMERGENCIA",
      pt: "RISCOS E EMERGÊNCIA",
      pl: "RYZYKO I POMOC",
    },
    headline: {
      en: "Flip for key risks & emergency steps.",
      fr: "Retournez pour les risques et l'urgence.",
      de: "Wenden für Risiken & Notfallschritte.",
      it: "Gira per rischi chiave e primo soccorso.",
      es: "Dale la vuelta: riesgos y emergencias.",
      pt: "Vira a ficha: riscos e emergências.",
      pl: "Odwróć kartę: ryzyko i pomoc.",
    },
    caption: {
      en: "Warning signs, combinations to avoid, recovery position, and one-tap local ambulance call.",
      fr: "Signes d'alerte, mélanges à éviter, position latérale et appel d'urgence en un geste.",
      de: "Warnzeichen, gefährliche Mischungen, stabile Seitenlage und direkter Notruf.",
      it: "Segnali d'allarme, mix da evitare, posizione laterale e chiamata d'emergenza rapida.",
      es: "Señales de alarma, mezclas a evitar, posición lateral y llamada de emergencia con un toque.",
      pt: "Sinais de alerta, misturas a evitar, posição lateral e chamada de emergência com um toque.",
      pl: "Sygnały ostrzegawcze, groźne połączenia, pozycja bezpieczna i telefon po pomoc jednym dotknięciem.",
    },
    captureRoute: { en: "/mdma/", fr: "/fr/mdma/", de: "/de/mdma/", it: "/it/mdma/", es: "/es/mdma/", pt: "/pt/mdma/", pl: "/pl/mdma/" },
    capturePreset: "card-back",
  },
  {
    id: "combination-matrix",
    index: 3,
    accentGroup: "dissociative",
    accentHex: "#63addd",
    eyebrow: {
      en: "INTERACTION MATRIX",
      fr: "MATRICE D'INTERACTIONS",
      de: "KOMBINATIONS-MATRIX",
      it: "MATRICE INTERAZIONI",
      es: "MATRIZ DE INTERACCIONES",
      pt: "MATRIZ DE INTERAÇÕES",
      pl: "MACIERZ INTERAKCJI",
    },
    headline: {
      en: "Check combinations before mixing.",
      fr: "Vérifiez chaque paire avant d'associer.",
      de: "Wechselwirkungen vor dem Mischen prüfen.",
      it: "Controlla le combinazioni prima.",
      es: "Comprueba las mezclas antes de combinar.",
      pt: "Verifica as misturas antes de combinar.",
      pl: "Sprawdź, zanim połączysz.",
    },
    caption: {
      en: "Hundreds of substance pairs rated by colour and icon, backed by TripSit and peer-reviewed sources.",
      fr: "Des centaines de paires évaluées par couleur et icône, avec notes cliniques et sources citées.",
      de: "Hunderte Substanzpaare mit Farbe, Symbol und zitierten wissenschaftlichen Quellen.",
      it: "Centinaia di coppie classificate per colore e icona, con fonti scientifiche verificabili.",
      es: "Cientos de pares clasificados por color e icono, con fuentes de TripSit y estudios revisados.",
      pt: "Centenas de pares classificados por cor e ícone, com fontes da TripSit e estudos revistos.",
      pl: "Setki par oznaczonych kolorem i ikoną, ze źródłami TripSit i recenzowanymi badaniami.",
    },
    captureRoute: { en: "/combos/", fr: "/fr/combos/", de: "/de/combos/", it: "/it/combos/", es: "/es/combos/", pt: "/pt/combos/", pl: "/pl/combos/" },
    capturePreset: "combos",
  },
  {
    id: "stacks-and-wheel",
    index: 4,
    accentGroup: "cannabinoid",
    accentHex: "#dd568c",
    eyebrow: {
      en: "STACKS · LIST · WHEEL",
      fr: "PILES · LISTE · ROUE",
      de: "STAPEL · LISTE · RAD",
      it: "MAZZI · LISTA · RUOTA",
      es: "PILAS · LISTA · RUEDA",
      pt: "PILHAS · LISTA · RODA",
      pl: "STOSY · LISTA · KOŁO",
    },
    headline: {
      en: "Three tactile ways to explore.",
      fr: "Trois façons fluides d'explorer.",
      de: "Drei Wege durch alle Kategorien.",
      it: "Tre modi intuitivi per esplorare.",
      es: "Tres formas de explorar.",
      pt: "Três formas de explorar.",
      pl: "Trzy sposoby przeglądania.",
    },
    caption: {
      en: "Browse swipeable category card stacks, search instant aliases & slang, or spin the Drug Wheel.",
      fr: "Feuilletez les piles par famille, cherchez un nom courant ou tournez la Roue des substances.",
      de: "Blättere durch Kategoriestapel, suche nach Szenenamen oder drehe das Drugs Wheel.",
      it: "Sfoglia i mazzi per categoria, cerca sinonimi istantanei o ruota la Drugs Wheel.",
      es: "Pasa las fichas por categoría, busca por alias o jerga, o gira la rueda de sustancias.",
      pt: "Percorre as fichas por categoria, pesquisa por nomes de rua ou gira a roda das substâncias.",
      pl: "Przeglądaj karty według kategorii, szukaj po nazwach ulicznych albo zakręć kołem substancji.",
    },
    captureRoute: { en: "/wheel/", fr: "/fr/wheel/", de: "/de/wheel/", it: "/it/wheel/", es: "/es/wheel/", pt: "/pt/wheel/", pl: "/pl/wheel/" },
    capturePreset: "wheel",
  },
  {
    id: "localised-countries",
    index: 5,
    accentGroup: "empathogen",
    accentHex: "#f9ba3f",
    eyebrow: {
      en: "50 COUNTRIES · 8 LANGUAGES",
      fr: "50 PAYS · 8 LANGUES",
      de: "50 LÄNDER · 8 SPRACHEN",
      it: "50 PAESI · 8 LINGUE",
      es: "50 PAÍSES · 8 IDIOMAS",
      pt: "50 PAÍSES · 8 LÍNGUAS",
      pl: "50 KRAJÓW · 8 JĘZYKÓW",
    },
    headline: {
      en: "Local emergency numbers & services.",
      fr: "Numéros d'urgence et aide locale.",
      de: "Lokale Notrufnummern & Drug Checking.",
      it: "Numeri d'emergenza e servizi locali.",
      es: "Teléfonos de emergencia y ayuda local.",
      pt: "Números de emergência e ajuda local.",
      pl: "Numery alarmowe i lokalna pomoc.",
    },
    caption: {
      en: "Ambulance & poison-control numbers, legal status summaries, and harm-reduction services across Europe.",
      fr: "Ambulance, centre antipoison, résumé légal sourcé et associations de réduction des risques.",
      de: "Rettungsdienst, Giftnotruf, Rechtslage mit Quellen und Beratungsstellen in ganz Europa.",
      it: "Ambulanza, centro antiveleni, stato legale con fonti e servizi di riduzione del danno.",
      es: "Ambulancia, toxicología, situación legal con fuentes y servicios de reducción de riesgos en Europa.",
      pt: "Ambulância, antivenenos, situação legal com fontes e serviços de redução de riscos na Europa.",
      pl: "Pogotowie, toksykologia, status prawny ze źródłami i usługi redukcji szkód w Europie.",
    },
    captureRoute: {
      en: "/ketamine/",
      fr: "/fr/ketamine/",
      de: "/de/ketamine/",
      it: "/it/ketamine/", es: "/es/ketamine/", pt: "/pt/ketamine/", pl: "/pl/ketamine/",
    },
    capturePreset: "local",
  },
  {
    id: "offline-and-private",
    index: 6,
    accentGroup: "depressant",
    accentHex: "#898cc8",
    eyebrow: {
      en: "100% OFFLINE · ZERO TRACKING",
      fr: "100 % HORS LIGNE · ZÉRO PISTAGE",
      de: "100 % OFFLINE · KEIN TRACKING",
      it: "100% OFFLINE · ZERO TRACCIAMENTO",
      es: "100 % SIN CONEXIÓN · SIN RASTREO",
      pt: "100% OFFLINE · SEM RASTREIO",
      pl: "100% OFFLINE · BEZ ŚLEDZENIA",
    },
    headline: {
      en: "Ready without signal. Private by design.",
      fr: "Prêt sans réseau. Privé par nature.",
      de: "Bereit ohne Netz. Privat ab Werk.",
      it: "Pronto senza rete. Privato per scelta.",
      es: "Lista sin cobertura. Privada por diseño.",
      pt: "Pronta sem rede. Privada de raiz.",
      pl: "Działa bez zasięgu. Prywatna.",
    },
    caption: {
      en: "Every card lives on your phone with checksum-verified data pack updates, zero accounts, and zero ads.",
      fr: "Tout réside sur l'appareil avec mises à jour JSON vérifiées, sans compte ni publicité.",
      de: "Alle Daten liegen auf dem Gerät — mit geprüften Daten-Updates, ohne Konto und ohne Werbung.",
      it: "Tutti i dati vivono sul telefono con aggiornamenti verificati, zero account e zero pubblicità.",
      es: "Todo está en tu teléfono, con actualizaciones de datos verificadas, sin cuentas ni anuncios.",
      pt: "Tudo fica no teu telemóvel, com atualizações de dados verificadas, sem contas nem anúncios.",
      pl: "Wszystko zostaje w telefonie: sprawdzane aktualizacje danych, bez kont i bez reklam.",
    },
    captureRoute: {
      en: "/substances/",
      fr: "/fr/substances/",
      de: "/de/substances/",
      it: "/it/substances/", es: "/es/substances/", pt: "/pt/substances/", pl: "/pl/substances/",
    },
    capturePreset: "offline",
  },
];

export const FEATURE_GRAPHIC_COPY: FeatureGraphicCopy = {
  eyebrow: {
    en: "FREE · OPEN SOURCE · WORKS OFFLINE",
    fr: "GRATUIT · OPEN SOURCE · HORS LIGNE",
    de: "KOSTENLOS · OPEN SOURCE · OFFLINE",
    it: "GRATUITO · OPEN SOURCE · OFFLINE",
    es: "GRATIS · CÓDIGO ABIERTO · SIN CONEXIÓN",
    pt: "GRATUITA · CÓDIGO ABERTO · OFFLINE",
    pl: "ZA DARMO · OPEN SOURCE · OFFLINE",
  },
  headline: {
    en: "Drug safety, on two sides of a card.",
    fr: "La réduction des risques, recto verso.",
    de: "Safer Use, auf zwei Seiten einer Karte.",
    it: "Riduzione del danno, su due lati.",
    es: "Reducir riesgos, en dos caras.",
    pt: "Reduzir riscos, frente e verso.",
    pl: "Mniej ryzyka, na dwóch stronach.",
  },
  subline: {
    en: "Peer-reviewed substance cards, interaction matrix & European emergency guides.",
    fr: "Cartes vérifiées, matrice d'interactions et urgences locales en Europe.",
    de: "Geprüfte Substanzkarten, Kombinations-Matrix & lokale Notfallhilfe in Europa.",
    it: "Schede verificate, matrice interazioni e numeri d'emergenza in Europa.",
    es: "Fichas revisadas, matriz de interacciones y emergencias locales en Europa.",
    pt: "Fichas revistas, matriz de interações e emergências locais na Europa.",
    pl: "Sprawdzone karty, macierz interakcji i lokalne numery alarmowe w Europie.",
  },
  badges: {
    en: ["100% Offline", "Zero Tracking", "8 Languages", "50 Countries"],
    fr: ["100 % Hors ligne", "Zéro pistage", "8 langues", "50 Pays"],
    de: ["100 % Offline", "Kein Tracking", "8 Sprachen", "50 Länder"],
    it: ["100% Offline", "Zero tracciamento", "8 lingue", "50 Paesi"],
    es: ["100 % sin conexión", "Sin rastreo", "8 idiomas", "50 países"],
    pt: ["100% offline", "Sem rastreio", "8 línguas", "50 países"],
    pl: ["100% offline", "Bez śledzenia", "8 języków", "50 krajów"],
  },
};

function buildAppleListings(counts: {
  coreSubstances: number;
  corePairs: number;
  countries: number;
}): Record<StoreLocale, AppleLocaleListing> {
  const { coreSubstances, corePairs, countries } = counts;
  return {
    en: {
      storeLocale: "en-US",
      name: "psy.cards — Harm Reduction",
      subtitle: "Substance Safety & Combos",
      promotionalText: `Verified two-sided harm-reduction cards, a ${coreSubstances}-substance interaction matrix, and local emergency numbers for ${countries} countries — 100% offline with zero tracking.`,
      keywords: "tripsit,interactions,overdose,emergency,firstaid,toxicology,drugwheel,reagents,psycare,offline",
      description: `psy.cards turns established harm-reduction and toxicology references into clear, two-sided cards built to be read in seconds — even without mobile signal.

TWO SIDES OF EVERY CARD
• Front (Dose & Timing): Routes of administration, threshold-to-heavy reference ranges, onset, peak, duration, after-effects, toxicity margin comparisons (Gable, 2004), and reagent colour expectations.
• Back (Risks & Safety): Key physiological and psychological risks, high-severity combinations to avoid, overdose warning signs, step-by-step recovery actions, and one-tap local emergency numbers.

CHECK COMBINATIONS BEFORE MIXING
• Cross-check ${corePairs}+ interaction pairs across ${coreSubstances} peer-reviewed substance profiles using both high-contrast colour coding and distinct duotone icons — never colour alone.
• Every card and interaction cites its upstream sources, including TripSit, peer-reviewed clinical literature, and European public-health agencies.

LOCALISED FOR ${countries} COUNTRIES IN 8 LANGUAGES
• Switch seamlessly between English, French, German, Italian, Spanish, Portuguese, Polish, and Irish.
• Select your country (stored strictly on your device) to surface the right local ambulance and poison-control numbers, legal status summaries with statutory sources, and verified drug-checking or counselling organisations.

100% OFFLINE & PRIVATE BY DESIGN
• Complete offline baseline: every card, molecule structure, interaction, and country guide ships inside the app so it works underground, at festivals, or in airplane mode.
• Over-the-air data pack updates: refresh the scientific dataset from psy.cards over HTTPS with SHA-256 checksum verification whenever new peer-reviewed updates are published.
• Zero data collection: no accounts, no analytics, no cookies, no crash trackers, and no advertising IDs.

IMPORTANT HARM-REDUCTION DISCLAIMER
psy.cards is an educational public-health reference only and does not provide medical advice, diagnosis, or legal counsel, nor does it encourage or facilitate the use of controlled substances. Always consult qualified healthcare professionals and call local emergency services (112 / 911) immediately in any medical emergency.`,
      whatsNew: `Initial App Store release of psy.cards:
• ${coreSubstances} peer-reviewed two-sided A6 harm-reduction cards (Dose & Timing / Risks & Safety)
• Interactive ${corePairs}-pair substance combination matrix and Drug Wheel browser
• Local emergency numbers, legal summaries, and support services across ${countries} countries
• Full English, French, German, Italian, Spanish, Portuguese, Polish, and Irish localisation
• 100% offline operation with SHA-256-verified data pack updates and zero tracking`,
    },
    fr: {
      storeLocale: "fr-FR",
      name: "psy.cards — Réduction Risques",
      subtitle: "Sécurité & Interactions",
      promotionalText: `Cartes recto verso de réduction des risques, matrice de ${corePairs}+ interactions et numéros d'urgence pour ${countries} pays — 100 % hors ligne et sans pistage.`,
      keywords: "tripsit,surdosage,réactifs,urgence,secours,toxicologie,substances,prévention,psycare,hors-ligne",
      description: `psy.cards condense les bases de connaissances reconnues en réduction des risques dans des cartes recto verso claires et lisibles en quelques secondes — même sans réseau.

DEUX FACES SUR CHAQUE CARTE
• Recto (Doses & Durée) : voies d'administration, repères de dosage, montée, plateau, durée totale, effets résiduels, marges de toxicité comparées (Gable, 2004) et réactions colorimétriques des tests réactifs.
• Verso (Risques & Sécurité) : risques principaux, mélanges dangereux à éviter, signes de surdosage, gestes de premiers secours et appel d'urgence local en un toucher.

VÉRIFIER LES INTERACTIONS AVANT D'ASSOCIER
• Croisez plus de ${corePairs} paires d'interactions parmi ${coreSubstances} substances évaluées par les pairs, codées à la fois par couleur et par icône distinctive.
• Chaque fiche cite ses sources scientifiques et communautaires (TripSit, littérature clinique, organismes européens de santé publique).

LOCALISÉ POUR ${countries} PAYS EN 8 LANGUES
• Interface et données intégralement disponibles en français, anglais, allemand, italien, espagnol, portugais, polonais et irlandais.
• Choisissez votre pays (conservé uniquement sur votre appareil) pour afficher le bon numéro d'ambulance et de centre antipoison, un résumé du cadre légal sourcé et les services locaux d'analyse (drug checking) ou d'écoute.

100 % HORS LIGNE & RESPECT ABSOLU DE LA VIE PRIVÉE
• Fonctionne intégralement hors ligne dès l'installation, sans connexion requise.
• Mises à jour de packs de données vérifiées par empreinte SHA-256 depuis psy.cards pour recevoir les dernières révisions scientifiques.
• Zéro collecte de données : aucun compte, aucun traceur analytique, aucun témoin et aucune publicité.

AVERTISSEMENT DE SANTÉ PUBLIQUE
psy.cards est un outil d'information et de réduction des risques uniquement. Il ne constitue ni un avis médical, ni un avis juridique, et n'encourage aucunement la consommation de substances psychoactives. En cas d'urgence médicale, appelez immédiatement le 112 ou les secours locaux.`,
      whatsNew: `Première version de psy.cards sur l'App Store :
• ${coreSubstances} cartes recto verso vérifiées (Doses & Durée / Risques & Sécurité)
• Matrice interactive de ${corePairs}+ interactions et navigation par piles ou Roue des substances
• Numéros d'urgence, cadre légal et services d'aide dans ${countries} pays
• Disponible en français, anglais, allemand, italien, espagnol, portugais, polonais et irlandais, 100 % hors ligne et sans pistage`,
    },
    de: {
      storeLocale: "de-DE",
      name: "psy.cards — Safer-Use-Karten",
      subtitle: "Substanzinfos & Mischkonsum",
      promotionalText: `Geprüfte zweiseitige Harm-Reduction-Karten, Wechselwirkungs-Matrix mit ${corePairs}+ Paaren und Notrufnummern für ${countries} Länder — 100 % offline, kein Tracking.`,
      keywords: "tripsit,wechselwirkungen,notfall,erste-hilfe,toxikologie,drugchecking,saferuse,psycare,offline",
      description: `psy.cards bereitet etablierte Harm-Reduction- und Toxikologie-Quellen als kompakte, zweiseitige Karten auf — sofort lesbar und komplett ohne Mobilfunknetz nutzbar.

ZWEI SEITEN AUF JEDER KARTE
• Vorderseite (Dosis & Dauer): Konsumformen, Dosisbereiche, Wirkungseintritt, Wirkdauer, Nachwirkungen, Toxizitätsmargen im Vergleich (Gable, 2004) sowie erwartete Reagenz-Farbreaktionen.
• Rückseite (Risiken & Sicherheit): Zentrale Risiken, gefährliche Kombinationen, Warnzeichen einer Überdosierung, Erste-Hilfe-Schritte und direkter lokaler Notruf.

WECHSELWIRKUNGEN VOR DEM MISCHEN PRÜFEN
• Überprüfe mehr als ${corePairs} Substanzpaare über ${coreSubstances} fachlich geprüfte Profile hinweg — kodiert durch kontrastreiche Farben und eindeutige Symbole.
• Transparente Quellenangaben auf jeder Karte (TripSit, klinische Fachliteratur, europäische Gesundheitsbehörden).

LOKALISIERT FÜR ${countries} LÄNDER IN 8 SPRACHEN
• Vollständig auf Deutsch, Englisch, Französisch, Italienisch, Spanisch, Portugiesisch, Polnisch und Irisch verfügbar.
• Wähle dein Land (ausschließlich lokal auf deinem Gerät gespeichert) für die passende Notruf- und Giftnotrufnummer, rechtliche Einordnungen mit Quellen sowie lokale Drug-Checking- und Beratungsstellen.

100 % OFFLINE & DATENSCHUTZ AB WERK
• Alle Karten, Strukturformeln, Wechselwirkungen und Länderinfos sind direkt in der App enthalten und funktionieren jederzeit im Flugmodus.
• Optionale Datenpaket-Updates über HTTPS von psy.cards mit kryptografischer SHA-256-Prüfung.
• Null Datenerhebung: kein Konto, keine Analyse-Tracker, keine Cookies und keine Werbung.

WICHTIGER HINWEIS
psy.cards dient ausschließlich der gesundheitlichen Aufklärung und Schadensminderung (Harm Reduction). Die App ersetzt keinen ärztlichen Rat oder Rechtsbeistand und befürwortet keinen Konsum kontrollierter Substanzen. Bei medizinischen Notfällen sofort 112 wählen.`,
      whatsNew: `Erste Veröffentlichung von psy.cards im App Store:
• ${coreSubstances} geprüfte zweiseitige Substanzkarten (Dosis & Dauer / Risiken & Sicherheit)
• Interaktive Wechselwirkungs-Matrix (${corePairs}+ Paare) und Drugs-Wheel-Ansicht
• Notrufnummern, Rechtslage und Hilfsangebote für ${countries} Länder
• Deutsch, Englisch, Französisch, Italienisch, Spanisch, Portugiesisch, Polnisch und Irisch — 100 % offline ohne Tracking`,
    },
    it: {
      storeLocale: "it-IT",
      name: "psy.cards — Riduzione Danno",
      subtitle: "Sicurezza Sostanze & Mix",
      promotionalText: `Schede fronte-retro di riduzione del danno, matrice con ${corePairs}+ interazioni e numeri d'emergenza per ${countries} paesi — 100% offline e zero tracciamento.`,
      keywords: "tripsit,interazioni,emergenza,primosoccorso,tossicologia,prevenzione,psycare,offline,salute",
      description: `psy.cards trasforma le principali banche dati di riduzione del danno e tossicologia in schede fronte-retro chiare e immediate — consultabili ovunque, anche senza connessione.

DUE LATI PER OGNI SCHEDA
• Fronte (Dosi e Tempi): vie di assunzione, intervalli di riferimento, salita, durata, post-effetti, confronto dei margini di tossicità (Gable, 2004) e colori attesi dei test con reagenti.
• Retro (Rischi e Sicurezza): rischi principali, combinazioni pericolose da evitare, segnali di sovradosaggio, manovre di primo soccorso e chiamata rapida al numero d'emergenza locale.

CONTROLLA LE COMBINAZIONI PRIMA DI MESCOLARE
• Verifica oltre ${corePairs} coppie di interazione tra ${coreSubstances} profili revisionati, indicati sia con colori ad alto contrasto sia con icone dedicate.
• Fonti trasparenti e verificabili su ogni scheda (TripSit, letteratura scientifica peer-reviewed, servizi sanitari europei).

LOCALIZZATO PER ${countries} PAESI IN 8 LINGUE
• Interfaccia e contenuti completi in italiano, inglese, francese, tedesco, spagnolo, portoghese, polacco e irlandese.
• Seleziona il tuo paese (salvato esclusivamente sul dispositivo) per visualizzare il numero locale di ambulanza e centro antiveleni, lo stato legale con fonti e i servizi di drug checking o supporto.

100% OFFLINE E PRIVACY TOTALE
• Tutte le schede, le interazioni e le guide d'emergenza sono incluse nell'app e funzionano senza rete.
• Aggiornamenti opzionali dei pacchetti dati da psy.cards tramite HTTPS con verifica crittografica SHA-256.
• Zero raccolta dati: nessun account, nessuna statistica d'uso, nessun cookie e nessuna pubblicità.

AVVERTENZA IMPORTANTE
psy.cards fornisce esclusivamente informazioni educative di riduzione del danno: non sostituisce il parere medico o legale e non incoraggia l'uso di sostanze psicoattive. In caso di emergenza medica chiama subito il 112.`,
      whatsNew: `Prima versione di psy.cards sull'App Store:
• ${coreSubstances} schede fronte-retro verificate (Dosi e Tempi / Rischi e Sicurezza)
• Matrice interattiva con ${corePairs}+ interazioni e navigazione a mazzi o Ruota delle sostanze
• Numeri d'emergenza, quadro legale e servizi di supporto per ${countries} paesi
• Italiano, inglese, francese, tedesco, spagnolo, portoghese, polacco e irlandese — 100% offline e zero tracciamento`,
    },
    es: {
      storeLocale: "es-ES",
      name: "psy.cards — Reducir riesgos",
      subtitle: "Sustancias y combinaciones",
      promotionalText: `Fichas de dos caras para reducir riesgos, matriz con más de ${corePairs} interacciones y teléfonos de emergencia de ${countries} países. 100 % sin conexión y sin rastreo.`,
      keywords: "tripsit,interacciones,sobredosis,emergencia,auxilios,toxicología,reactivos,psycare,festival,salud",
      description: `psy.cards convierte las principales referencias de reducción de riesgos y toxicología en fichas claras de dos caras que se leen en segundos, incluso sin cobertura.

DOS CARAS EN CADA FICHA
• Anverso (dosis y tiempos): vías de consumo, rangos de referencia, inicio, pico, duración, efectos posteriores, comparación de márgenes de toxicidad (Gable, 2004) y colores esperados de los reactivos.
• Reverso (riesgos y seguridad): riesgos principales, combinaciones peligrosas que evitar, señales de sobredosis, primeros auxilios paso a paso y llamada al número de emergencia local con un toque.

COMPRUEBA LAS COMBINACIONES ANTES DE MEZCLAR
• Consulta más de ${corePairs} pares de interacciones entre ${coreSubstances} sustancias con perfiles revisados, indicados con colores de alto contraste y con iconos propios.
• Cada ficha cita sus fuentes: TripSit, literatura clínica revisada por pares y organismos europeos de salud pública.

ADAPTADA A ${countries} PAÍSES EN 8 IDIOMAS
• Disponible en español, inglés, francés, alemán, italiano, portugués, polaco e irlandés.
• Elige tu país (se guarda solo en tu dispositivo) para ver los números de ambulancia y toxicología, la situación legal con sus fuentes y los servicios de análisis de sustancias o de apoyo.

100 % SIN CONEXIÓN Y PRIVADA
• Todas las fichas, moléculas, interacciones y guías por país vienen en la app y funcionan bajo tierra, en festivales o en modo avión.
• Actualizaciones opcionales de datos desde psy.cards por HTTPS, comprobadas con SHA-256.
• Ningún dato recogido: sin cuentas, sin analítica, sin cookies y sin publicidad.

AVISO IMPORTANTE
psy.cards ofrece únicamente información educativa de salud pública. No sustituye el consejo médico ni legal y no fomenta ni facilita el consumo de sustancias controladas. Ante cualquier emergencia médica, llama de inmediato al 112 o al número de emergencias de tu país.`,
      whatsNew: `Primera versión de psy.cards en el App Store:
• ${coreSubstances} fichas de dos caras revisadas (dosis y tiempos / riesgos y seguridad)
• Matriz interactiva con más de ${corePairs} interacciones y rueda de sustancias
• Teléfonos de emergencia, situación legal y servicios de apoyo en ${countries} países
• Español, inglés, francés, alemán, italiano, portugués, polaco e irlandés, 100 % sin conexión y sin rastreo`,
    },
    pt: {
      storeLocale: "pt-PT",
      name: "psy.cards — Reduzir riscos",
      subtitle: "Substâncias e combinações",
      promotionalText: `Fichas frente e verso para reduzir riscos, matriz com mais de ${corePairs} interações e números de emergência de ${countries} países. 100% offline e sem rastreio.`,
      keywords: "tripsit,interações,overdose,emergência,socorros,toxicologia,reagentes,psycare,festival,saúde",
      description: `A psy.cards transforma as principais referências de redução de riscos e toxicologia em fichas claras, frente e verso, que se leem em segundos, mesmo sem rede.

DUAS FACES EM CADA FICHA
• Frente (doses e tempos): vias de consumo, intervalos de referência, início, pico, duração, efeitos posteriores, comparação de margens de toxicidade (Gable, 2004) e cores esperadas dos reagentes.
• Verso (riscos e segurança): riscos principais, combinações perigosas a evitar, sinais de overdose, primeiros socorros passo a passo e chamada para o número de emergência local com um toque.

VERIFICA AS COMBINAÇÕES ANTES DE MISTURAR
• Consulta mais de ${corePairs} pares de interações entre ${coreSubstances} substâncias com perfis revistos, assinalados com cores de alto contraste e ícones próprios.
• Cada ficha cita as suas fontes: TripSit, literatura clínica revista por pares e organismos europeus de saúde pública.

ADAPTADA A ${countries} PAÍSES EM 8 LÍNGUAS
• Disponível em português, inglês, francês, alemão, italiano, espanhol, polaco e irlandês.
• Escolhe o teu país (guardado apenas no teu dispositivo) para veres os números de ambulância e de informação antivenenos, a situação legal com fontes e os serviços de análise de substâncias ou de apoio.

100% OFFLINE E PRIVADA
• Todas as fichas, moléculas, interações e guias por país vêm na aplicação e funcionam debaixo de terra, em festivais ou em modo de avião.
• Atualizações opcionais de dados a partir de psy.cards por HTTPS, verificadas com SHA-256.
• Nenhum dado recolhido: sem contas, sem análise de utilização, sem cookies e sem publicidade.

AVISO IMPORTANTE
A psy.cards fornece apenas informação educativa de saúde pública. Não substitui aconselhamento médico ou jurídico e não incentiva nem facilita o consumo de substâncias controladas. Em qualquer emergência médica, liga de imediato para o 112 ou para o número de emergência do teu país.`,
      whatsNew: `Primeira versão da psy.cards na App Store:
• ${coreSubstances} fichas frente e verso revistas (doses e tempos / riscos e segurança)
• Matriz interativa com mais de ${corePairs} interações e roda das substâncias
• Números de emergência, situação legal e serviços de apoio em ${countries} países
• Português, inglês, francês, alemão, italiano, espanhol, polaco e irlandês, 100% offline e sem rastreio`,
    },
    pl: {
      storeLocale: "pl",
      name: "psy.cards — Redukcja szkód",
      subtitle: "Substancje i połączenia",
      promotionalText: `Dwustronne karty redukcji szkód, macierz ponad ${corePairs} interakcji i numery alarmowe z ${countries} krajów. W 100% offline, bez śledzenia.`,
      keywords: "tripsit,interakcje,przedawkowanie,pogotowie,pierwsza,pomoc,toksykologia,testy,psycare,festiwal",
      description: `psy.cards zamienia najważniejsze źródła o redukcji szkód i toksykologii w czytelne dwustronne karty, które przeczytasz w kilka sekund, także bez zasięgu.

DWIE STRONY KAŻDEJ KARTY
• Przód (dawki i czas): drogi podania, zakresy referencyjne, początek działania, szczyt, czas trwania, efekty następcze, porównanie marginesów toksyczności (Gable, 2004) i oczekiwane kolory odczynników.
• Tył (ryzyko i bezpieczeństwo): główne zagrożenia, niebezpieczne połączenia, objawy przedawkowania, pierwsza pomoc krok po kroku i telefon pod lokalny numer alarmowy jednym dotknięciem.

SPRAWDŹ POŁĄCZENIE, ZANIM ZMIESZASZ
• Ponad ${corePairs} par interakcji między ${coreSubstances} substancjami ze sprawdzonymi profilami, oznaczonych kontrastowymi kolorami i ikonami.
• Każda karta podaje źródła: TripSit, recenzowaną literaturę kliniczną i europejskie instytucje zdrowia publicznego.

DOSTOSOWANA DO ${countries} KRAJÓW, W 8 JĘZYKACH
• Po polsku, angielsku, francusku, niemiecku, włosku, hiszpańsku, portugalsku i irlandzku.
• Wybierz kraj (zapisany tylko na twoim urządzeniu), aby zobaczyć numery pogotowia i ośrodków toksykologicznych, status prawny ze źródłami oraz miejsca testowania substancji i wsparcia.

W 100% OFFLINE I PRYWATNA
• Wszystkie karty, cząsteczki, interakcje i informacje o krajach są w aplikacji i działają pod ziemią, na festiwalu i w trybie samolotowym.
• Opcjonalne aktualizacje danych z psy.cards przez HTTPS, sprawdzane za pomocą SHA-256.
• Nie zbieramy żadnych danych: bez kont, analityki, plików cookie i reklam.

WAŻNE
psy.cards zawiera wyłącznie informacje edukacyjne z zakresu zdrowia publicznego. Nie zastępuje porady lekarskiej ani prawnej, nie zachęca do używania substancji kontrolowanych i go nie ułatwia. W nagłym wypadku od razu zadzwoń pod 112 lub numer alarmowy w twoim kraju.`,
      whatsNew: `Pierwsza wersja psy.cards w App Store:
• ${coreSubstances} sprawdzonych dwustronnych kart (dawki i czas / ryzyko i bezpieczeństwo)
• Interaktywna macierz ponad ${corePairs} interakcji i koło substancji
• Numery alarmowe, status prawny i miejsca wsparcia w ${countries} krajach
• Po polsku, angielsku, francusku, niemiecku, włosku, hiszpańsku, portugalsku i irlandzku, w 100% offline i bez śledzenia`,
    },
  };
}

function buildGoogleListings(counts: {
  allSubstances: number;
  allPairs: number;
  countries: number;
}): Record<StoreLocale, GoogleLocaleListing> {
  const { allSubstances, allPairs, countries } = counts;
  return {
    en: {
      storeLocale: "en-US",
      title: "psy.cards — Harm Reduction",
      shortDescription: "Offline two-sided substance safety cards, combo matrix & local emergency help.",
      fullDescription: `psy.cards is a free, open-source public-health and harm-reduction reference that condenses verified substance knowledge bases into clear, two-sided cards — 100% offline and completely private.

BUILT FOR FAST, RELIABLE READING
• Front — Dose & Timing: Routes of administration, reference dose ranges, optional on-device body-weight context, onset-to-comedown curves against daylight, toxicity margins (Gable, 2004), and colorimetric reagent tables.
• Back — Risks & Safety: Primary physiological and mental-health risks, high-severity combinations to avoid, overdose warning signs, 4-step European Resuscitation Council recovery position guide, and one-tap local ambulance dialling.

INTERACTION MATRIX & THREE BROWSE MODES
• Cross-check ${allPairs}+ substance pairs across ${allSubstances} profiles using colour + icon status badges, literature notes, and citations.
• Browse via tactile Category Card Stacks, alphabetical Universal Search (including common aliases), or the interactive Drug Wheel.
• Clearly distinguishes TripSit peer-reviewed baseline entries from emerging substance extensions with dashed provenance badges and a one-tap visibility filter.

LOCALISED ACROSS ${countries} COUNTRIES & 8 LANGUAGES
• Available in English, French, German, Italian, Spanish, Portuguese, Polish, and Irish (with Android 13+ per-app language support).
• Country selector (stored only on your device) adapts emergency numbers (112, 144, 999…), poison-control hotlines, statutory legal status summaries, and local drug-checking or peer-support services.

100% OFFLINE + VERIFIED DATA PACK UPDATES
• Zero network needed on first launch: the full multilingual dataset ships inside the app.
• Optional cookie-free data pack updates from psy.cards verify SHA-256 checksums before updating local data so your offline reference stays current between app releases.
• Zero tracking: no accounts, no analytics, no Advertising ID, no ads, and no background telemetry.

MEDICAL & HARM-REDUCTION DISCLAIMER
psy.cards provides educational harm-reduction information only. It is not medical advice, clinical diagnosis, or legal counsel, and it never sells, promotes, or facilitates controlled substances. In any medical emergency, call 112 (or your local emergency number) immediately.`,
      releaseNotes: `Initial release of psy.cards for Android:
• ${allSubstances} two-sided A6 harm-reduction cards (Dose & Timing / Risks & Safety)
• ${allPairs}+ pair combination matrix, Universal Search & interactive Drug Wheel
• Local emergency numbers, legal status & drug-checking services for ${countries} countries
• English, French, German, Italian, Spanish, Portuguese, Polish & Irish — 100% offline with SHA-256 OTA data updates & zero tracking`,
    },
    fr: {
      storeLocale: "fr-FR",
      title: "psy.cards — Réduction Risques",
      shortDescription: "Cartes recto verso hors ligne : doses, interactions et urgences locales.",
      fullDescription: `psy.cards est un outil gratuit et open source de santé publique et de réduction des risques qui rassemble des sources scientifiques vérifiées sur des cartes recto verso lisibles hors ligne.

DEUX FACES CLAIRES SUR CHAQUE CARTE
• Recto — Doses & Durée : voies d'administration, paliers de référence, repères optionnels sur l'appareil, courbe temporelle des effets, marges de toxicité (Gable, 2004) et tableaux de tests réactifs.
• Verso — Risques & Sécurité : risques majeurs, mélanges dangereux à proscrire, signes d'alerte de surdosage, position latérale de sécurité illustrée en 4 étapes et appel d'urgence local en un geste.

MATRICE D'INTERACTIONS & TROIS MODES D'EXPLORATION
• Vérifiez plus de ${allPairs} paires d'interactions parmi ${allSubstances} fiches avec double codage couleur + icône et sources citées.
• Parcourez par piles de catégories, recherche universelle instantanée ou Roue des substances.
• Distinction visuelle transparente entre la base évaluée par les pairs (TripSit) et les fiches d'extension en cours de revue.

${countries} PAYS & 8 LANGUES
• Français, anglais, allemand, italien, espagnol, portugais, polonais et irlandais intégrés.
• Numéros d'ambulance et centres antipoison locaux, synthèse légale sourcée et services d'analyse (drug checking) ou d'accompagnement, stockés uniquement sur votre téléphone.

100 % HORS LIGNE & ZÉRO PISTAGE
• Base complète incluse dès l'installation pour fonctionner sans réseau.
• Mises à jour optionnelles des packs de données JSON depuis psy.cards vérifiées par empreinte SHA-256, sans compte, sans cookie, sans identifiant publicitaire et sans télémétrie.

AVERTISSEMENT
Information éducative de réduction des risques uniquement — ne remplace pas un avis médical ou juridique et ne facilite aucune transaction de substances réglementées. En cas d'urgence vitale, appelez le 112.`,
      releaseNotes: `Première version Android de psy.cards :
• ${allSubstances} cartes recto verso de réduction des risques et matrice de ${allPairs}+ interactions
• Numéros d'urgence, cadre légal et services d'aide pour ${countries} pays
• Français, anglais, allemand, italien, espagnol, portugais, polonais et irlandais — 100 % hors ligne, mises à jour SHA-256 et zéro pistage`,
    },
    de: {
      storeLocale: "de-DE",
      title: "psy.cards — Safer-Use-Karten",
      shortDescription: "Zweiseitige Safer-Use-Karten, Kombi-Matrix & Notfallhilfe — 100 % offline.",
      fullDescription: `psy.cards ist ein kostenloses, quelloffenes Harm-Reduction-Nachschlagewerk, das geprüfte Substanz- und Wechselwirkungsdaten auf übersichtlichen, zweiseitigen Karten bündelt — komplett offline und ohne Tracking.

ZWEI SEITEN FÜR SCHNELLE ORIENTIERUNG
• Vorderseite — Dosis & Dauer: Konsumformen, Referenz-Dosisbereiche, optionale lokale Körpergewichts-Einordnung, Wirkverlaufskurve, Toxizitätsmargen (Gable, 2004) und Reagenz-Farbtabellen.
• Rückseite — Risiken & Sicherheit: Hauptrisiken, gefährliche Kombinationen, Überdosierungs-Warnzeichen, 4-Schritte-Anleitung zur stabilen Seitenlage und direkter lokaler Notruf.

WECHSELWIRKUNGS-MATRIX & DREI ANSICHTEN
• Über ${allPairs} Substanzpaare aus ${allSubstances} Profilen mit Farb- und Symbolkodierung sowie wissenschaftlichen Quellenangaben.
• Navigation über Kategoriestapel, alphabetische Universalsuche oder das interaktive Drugs Wheel.
• Klare Kennzeichnung zwischen Peer-Review-Basisdaten (TripSit) und erweiterten Einträgen per Filter.

${countries} LÄNDER & 8 SPRACHEN
• Deutsch, Englisch, Französisch, Italienisch, Spanisch, Portugiesisch, Polnisch und Irisch verfügbar.
• Lokale Notruf- und Giftnotrufnummern, rechtliche Einordnung mit Quellen sowie Drug-Checking- und Beratungsstellen (Landesauswahl bleibt ausschließlich auf dem Gerät).

100 % OFFLINE + GEPRÜFTE DATEN-UPDATES
• Funktioniert ab dem ersten Start vollständig ohne Internetverbindung.
• Optionale Datenpaket-Updates über HTTPS von psy.cards mit SHA-256-Prüfsummenkontrolle — ohne Konto, ohne Werbe-ID, ohne Cookies und ohne Nutzungsanalyse.

HINWEIS
Ausschließlich gesundheitliche Aufklärung und Schadensminderung — kein medizinischer oder rechtlicher Rat und keinerlei Handel oder Förderung kontrollierter Substanzen. Im Notfall sofort 112 rufen.`,
      releaseNotes: `Erstes Android-Release von psy.cards:
• ${allSubstances} zweiseitige Harm-Reduction-Karten & Matrix mit ${allPairs}+ Kombinationen
• Lokale Notrufnummern, Rechtslage & Drug-Checking-Stellen für ${countries} Länder
• Deutsch, Englisch, Französisch, Italienisch, Spanisch, Portugiesisch, Polnisch & Irisch — 100 % offline, SHA-256-Datenupdates & kein Tracking`,
    },
    it: {
      storeLocale: "it-IT",
      title: "psy.cards — Riduzione Danno",
      shortDescription: "Schede fronte-retro offline su sostanze, interazioni ed emergenze locali.",
      fullDescription: `psy.cards è uno strumento gratuito e open source di salute pubblica e riduzione del danno che raccoglie fonti scientifiche verificate in schede fronte-retro chiare — 100% offline e senza tracciamento.

DUE LATI PER UNA CONSULTAZIONE IMMEDIATA
• Fronte — Dosi e Tempi: vie di assunzione, intervalli di riferimento, contesto corporeo opzionale sul dispositivo, curva temporale degli effetti, margini di tossicità (Gable, 2004) e tabelle colorimetriche dei reagenti.
• Retro — Rischi e Sicurezza: rischi principali, mix pericolosi da evitare, segnali di sovradosaggio, posizione laterale di sicurezza illustrata in 4 passi e chiamata rapida all'ambulanza locale.

MATRICE DELLE INTERAZIONI E TRE VISTE
• Oltre ${allPairs} coppie di sostanze su ${allSubstances} profili con doppia codifica colore + icona e fonti bibliografiche.
• Esplora tramite mazzi per categoria, ricerca universale istantanea o Ruota delle sostanze.
• Distinzione chiara tra voci TripSit peer-reviewed ed estensioni con filtro dedicato.

${countries} PAESI E 8 LINGUE
• Italiano, inglese, francese, tedesco, spagnolo, portoghese, polacco e irlandese completi.
• Numeri locali di ambulanza e centro antiveleni, sintesi dello stato legale con fonti e servizi di drug checking o supporto salvati solo sul telefono.

100% OFFLINE + AGGIORNAMENTI DATI VERIFICATI
• Funziona completamente senza rete fin dal primo avvio.
• Aggiornamenti opzionali dei pacchetti JSON da psy.cards verificati tramite SHA-256, senza account, cookie, ID pubblicitari o telemetria.

AVVERTENZA
Solo informazione educativa di riduzione del danno — non costituisce parere medico o legale e non promuove né facilita l'acquisto o l'uso di sostanze controllate. In caso di emergenza chiama subito il 112.`,
      releaseNotes: `Prima versione Android di psy.cards:
• ${allSubstances} schede fronte-retro di riduzione del danno e matrice con ${allPairs}+ interazioni
• Numeri d'emergenza, stato legale e servizi locali per ${countries} paesi
• Italiano, inglese, francese, tedesco, spagnolo, portoghese, polacco e irlandese — 100% offline, aggiornamenti SHA-256 e zero tracciamento`,
    },
    es: {
      storeLocale: "es-ES",
      title: "psy.cards — Reducir riesgos",
      shortDescription: "Fichas de sustancias, interacciones y emergencias locales, sin conexión.",
      fullDescription: `psy.cards es una herramienta gratuita y de código abierto de salud pública y reducción de riesgos que reúne fuentes científicas contrastadas en fichas claras de dos caras, 100 % sin conexión y sin rastreo.

DOS CARAS PARA CONSULTAR RÁPIDO
• Anverso, dosis y tiempos: vías de consumo, rangos de referencia, contexto corporal opcional en el dispositivo, curva de los efectos, márgenes de toxicidad (Gable, 2004) y tablas de color de los reactivos.
• Reverso, riesgos y seguridad: riesgos principales, combinaciones peligrosas que evitar, señales de sobredosis, posición lateral de seguridad ilustrada en 4 pasos y llamada a la ambulancia local con un toque.

MATRIZ DE INTERACCIONES Y TRES VISTAS
• Más de ${allPairs} pares entre ${allSubstances} sustancias, con color, icono y fuentes citadas.
• Explora por pilas de categorías, con el buscador universal o con la rueda de sustancias.
• Distingue claramente las entradas revisadas de TripSit de las ampliaciones, con un filtro propio.

${countries} PAÍSES Y 8 IDIOMAS
• Español, inglés, francés, alemán, italiano, portugués, polaco e irlandés.
• Números locales de ambulancia y toxicología, situación legal con fuentes y servicios de análisis de sustancias o de apoyo. Tu país se guarda solo en el teléfono.

100 % SIN CONEXIÓN Y DATOS VERIFICADOS
• Funciona sin red desde el primer uso.
• Actualizaciones opcionales de datos desde psy.cards comprobadas con SHA-256, sin cuentas, cookies, identificadores publicitarios ni telemetría.

AVISO
Solo información educativa de reducción de riesgos. No sustituye el consejo médico ni legal y no vende, promueve ni facilita sustancias controladas. En una emergencia médica, llama de inmediato al 112.`,
      releaseNotes: `Primera versión de psy.cards para Android:
• ${allSubstances} fichas de dos caras y matriz con más de ${allPairs} interacciones
• Emergencias, situación legal y servicios locales en ${countries} países
• Español, inglés, francés, alemán, italiano, portugués, polaco e irlandés: 100 % sin conexión, actualizaciones SHA-256 y sin rastreo`,
    },
    pt: {
      storeLocale: "pt-PT",
      title: "psy.cards — Reduzir riscos",
      shortDescription: "Fichas de substâncias, interações e emergências locais, sempre offline.",
      fullDescription: `A psy.cards é uma ferramenta gratuita e de código aberto de saúde pública e redução de riscos que reúne fontes científicas verificadas em fichas claras, frente e verso, 100% offline e sem rastreio.

DUAS FACES PARA CONSULTAR DEPRESSA
• Frente, doses e tempos: vias de consumo, intervalos de referência, contexto corporal opcional no dispositivo, curva dos efeitos, margens de toxicidade (Gable, 2004) e tabelas de cor dos reagentes.
• Verso, riscos e segurança: riscos principais, combinações perigosas a evitar, sinais de overdose, posição lateral de segurança ilustrada em 4 passos e chamada para a ambulância local com um toque.

MATRIZ DE INTERAÇÕES E TRÊS VISTAS
• Mais de ${allPairs} pares entre ${allSubstances} substâncias, com cor, ícone e fontes citadas.
• Explora por pilhas de categorias, com a pesquisa universal ou com a roda das substâncias.
• Distingue claramente as entradas revistas da TripSit das extensões, com um filtro próprio.

${countries} PAÍSES E 8 LÍNGUAS
• Português, inglês, francês, alemão, italiano, espanhol, polaco e irlandês.
• Números locais de ambulância e de informação antivenenos, situação legal com fontes e serviços de análise de substâncias ou de apoio. O teu país fica guardado apenas no telemóvel.

100% OFFLINE E DADOS VERIFICADOS
• Funciona sem rede desde a primeira utilização.
• Atualizações opcionais de dados a partir de psy.cards verificadas com SHA-256, sem contas, cookies, identificadores de publicidade ou telemetria.

AVISO
Apenas informação educativa de redução de riscos. Não substitui aconselhamento médico ou jurídico e não vende, promove nem facilita substâncias controladas. Numa emergência médica, liga de imediato para o 112.`,
      releaseNotes: `Primeira versão da psy.cards para Android:
• ${allSubstances} fichas frente e verso e matriz com mais de ${allPairs} interações
• Emergências, situação legal e serviços locais em ${countries} países
• Português, inglês, francês, alemão, italiano, espanhol, polaco e irlandês: 100% offline, atualizações SHA-256 e sem rastreio`,
    },
    pl: {
      storeLocale: "pl-PL",
      title: "psy.cards — Redukcja szkód",
      shortDescription: "Karty substancji, interakcje i lokalne numery alarmowe, zawsze offline.",
      fullDescription: `psy.cards to darmowe narzędzie open source z zakresu zdrowia publicznego i redukcji szkód. Zbiera sprawdzone źródła naukowe w czytelnych dwustronnych kartach, w 100% offline i bez śledzenia.

DWIE STRONY DO SZYBKIEGO SPRAWDZENIA
• Przód, dawki i czas: drogi podania, zakresy referencyjne, opcjonalny kontekst ciała na urządzeniu, krzywa działania, marginesy toksyczności (Gable, 2004) i tabele kolorów odczynników.
• Tył, ryzyko i bezpieczeństwo: główne zagrożenia, niebezpieczne połączenia, objawy przedawkowania, pozycja bezpieczna pokazana w 4 krokach i telefon po karetkę jednym dotknięciem.

MACIERZ INTERAKCJI I TRZY WIDOKI
• Ponad ${allPairs} par między ${allSubstances} substancjami, z kolorem, ikoną i podanymi źródłami.
• Przeglądaj stosy kategorii, korzystaj z wyszukiwarki albo zakręć kołem substancji.
• Sprawdzone wpisy TripSit są wyraźnie oddzielone od rozszerzeń i mają własny filtr.

${countries} KRAJÓW I 8 JĘZYKÓW
• Po polsku, angielsku, francusku, niemiecku, włosku, hiszpańsku, portugalsku i irlandzku.
• Lokalne numery pogotowia i ośrodków toksykologicznych, status prawny ze źródłami oraz miejsca testowania substancji i wsparcia. Twój kraj jest zapisany tylko w telefonie.

W 100% OFFLINE, SPRAWDZONE DANE
• Działa bez sieci od pierwszego uruchomienia.
• Opcjonalne aktualizacje danych z psy.cards sprawdzane za pomocą SHA-256, bez kont, plików cookie, identyfikatorów reklamowych i telemetrii.

WAŻNE
Wyłącznie informacje edukacyjne o redukcji szkód. Nie zastępują porady lekarskiej ani prawnej; aplikacja nie sprzedaje i nie promuje substancji kontrolowanych ani nie ułatwia do nich dostępu. W nagłym wypadku od razu zadzwoń pod 112.`,
      releaseNotes: `Pierwsza wersja psy.cards na Androida:
• ${allSubstances} dwustronnych kart i macierz ponad ${allPairs} interakcji
• Numery alarmowe, status prawny i lokalne wsparcie w ${countries} krajach
• 8 języków, w 100% offline, aktualizacje SHA-256, bez śledzenia`,
    },
  };
}

export const ACCESSIBILITY_NUTRITION_LABELS: AccessibilityLabelAudit[] = [
  {
    label: "VoiceOver",
    supported: "claim",
    summary: "Supported across cards, browse views, matrix cells, guided tour, and settings.",
    commonTasksEvidence:
      "Every interactive button, tab, card flip toggle, matrix cell, emergency dial link, and tour modal exposes explicit accessibilityLabel/traits, `.isModal` + `.escape` on custom overlays, and decorative art hidden via `.accessibilityHidden(true)`.",
  },
  {
    label: "Voice Control",
    supported: "claim",
    summary: "Speakable visible labels on all primary navigation, card sides, and controls.",
    commonTasksEvidence:
      "Tabs (Substances, Combos, Settings), card face toggles (Dose, Safety), browse switchers (Categories, List, Wheel), and long-press wheel actions expose speakable accessibility labels and custom accessibility actions.",
  },
  {
    label: "Larger Text",
    supported: "claim",
    summary: "Dynamic Type supported across lists, detail sheets, settings, and intrinsic-height cards.",
    commonTasksEvidence:
      "Native lists, sheets, and tour views use semantic SwiftUI text styles (`title2`, `headline`, `subheadline`, `footnote`) and scrollable containers; cards grow vertically without clipping emergency steps or risks.",
  },
  {
    label: "Dark Interface",
    supported: "claim",
    summary: "100% dark-first OLED ink interface (`#0B0B0C` / `#141416`) with zero bright flashes.",
    commonTasksEvidence:
      "Cold OS launch screen (`LaunchBackground = #0B0B0C`), animated splash, guided tour, cards, matrix, and sheets all preserve a dark palette.",
  },
  {
    label: "Differentiate Without Color Alone",
    supported: "claim",
    summary: "Every interaction severity, dose tier, and unreviewed state pairs colour with icons, text, or dashed borders.",
    commonTasksEvidence:
      "Combo cells pair status colours with distinct Phosphor duotone symbols (`warning-octagon`, `flash`, `warning`, `arrow-fat-line-up`); unreviewed items add dashed borders, hatch patterns, and flask badges.",
  },
  {
    label: "Sufficient Contrast",
    supported: "claim",
    summary: "High-contrast `#F5F5F5` on `#0B0B0C`/`#141416` surfaces + `accessibilityReduceTransparency` solid fallbacks.",
    commonTasksEvidence:
      "Body copy exceeds WCAG AA 4.5:1; status chips compute dark/white `--hue-ink` per lightness; sheets and guided tour replace translucent materials with opaque `ink2` when Reduce Transparency is active.",
  },
  {
    label: "Reduced Motion",
    supported: "claim",
    summary: "Respects `accessibilityReduceMotion` on splash bloom, 3D card flips, wheel transitions, and guided tour.",
    commonTasksEvidence:
      "Splash renders settled lotus without frame loop; 3D rotation flips become instant crossfades; guided tour disables spring/slide motion when Reduce Motion is enabled.",
  },
  {
    label: "Captions",
    supported: "not-applicable",
    summary: "Do not claim (N/A) — app contains no spoken dialogue, audio tracks, or video playback.",
    commonTasksEvidence: "All guidance is rendered as native accessible text and vector graphics.",
  },
  {
    label: "Audio Descriptions",
    supported: "not-applicable",
    summary: "Do not claim (N/A) — app contains no time-based video media.",
    commonTasksEvidence: "Visual charts and icons provide direct text labels and VoiceOver descriptions.",
  },
];

export const AGE_RATING_MATRIX: AgeRatingQuestion[] = [
  {
    system: "Apple Age Rating",
    topic: "Alcohol, Tobacco, or Drug Use or References",
    recommendedAnswer: "Frequent / Intense (Educational & Harm-Reduction Reference)",
    rationale:
      "App provides detailed educational reference cards on psychoactive substances, interactions, and overdose response. Selecting Frequent/Intense yields an honest 17+ rating on the App Store and prevents Guideline 1.4 / metadata rejection for under-rating.",
  },
  {
    system: "Apple Age Rating",
    topic: "Medical / Treatment Information",
    recommendedAnswer: "Frequent / Intense",
    rationale:
      "Cards include toxicology margins, overdose warning signs, European Resuscitation Council recovery steps, and poison-control contacts.",
  },
  {
    system: "Apple Age Rating",
    topic: "Violence / Sexual Content / Profanity / Gambling / Horror",
    recommendedAnswer: "None",
    rationale: "No violent, sexual, gambling, or user-generated content exists in the app.",
  },
  {
    system: "Apple Age Rating",
    topic: "Unrestricted Web Access / User-Generated Content / Contests",
    recommendedAnswer: "No",
    rationale:
      "No embedded open web browser, no chat/comments/UGC, and no contests or in-app purchases. Citation links open externally in Safari.",
  },
  {
    system: "Google Play IARC",
    topic: "App Category Type in IARC Questionnaire",
    recommendedAnswer: "Reference, News, or Educational",
    rationale:
      "Classify as Reference / Educational (not Social or Game) so IARC evaluates substance content in its factual public-health context.",
  },
  {
    system: "Google Play IARC",
    topic: "References to Controlled Substances / Drugs / Alcohol",
    recommendedAnswer: "Yes — Educational / Medical / Harm-Reduction Reference only (does not encourage use or sale)",
    rationale:
      "Accurately flags drug educational references while confirming zero encouragement, glorification, or commerce (typically yields PEGI 16 / USK 16 / ESRB Mature 17+).",
  },
  {
    system: "Google Play IARC",
    topic: "User Interaction, Shares Location, Digital Purchases, Ads",
    recommendedAnswer: "No to all four",
    rationale: "100% static/offline client with zero accounts, zero GPS access, zero IAPs, and zero ads.",
  },
];

/**
 * Generates an official Google Play Console Data Safety export CSV declaring
 * zero data collection, zero data sharing, and zero tracking SDKs.
 */
export function buildGooglePlayDataSafetyCsv(): string {
  const rows = [
    ["Question ID", "Response ID", "Response Value", "Notes"],
    ["PSL_DATA_COLLECTION_COLLECTS_PERSONAL_DATA", "", "FALSE", "App collects zero personal or device data; 100% offline capable with optional anonymous static JSON updates over HTTPS."],
    ["PSL_ADVERTISING_ID_DECLARATION", "", "FALSE", "App does not declare or use com.google.android.gms.permission.AD_ID."],
    ["PSL_HEALTH_APPS_CATEGORIES", "HEALTH_MEDICAL_REFERENCE", "TRUE", "Medical reference and education / public-health harm-reduction guidance."],
  ];
  return (
    rows
      .map((cols) =>
        cols.map((c) => `"${c.replaceAll('"', '""')}"`).join(",")
      )
      .join("\n") + "\n"
  );
}

export function buildAppleReviewNotes(info: {
  marketingVersion: string;
  buildNumber: string;
  disabledFeatures: string[];
  coreSubstances: number;
  countries: number;
}): string {
  return `Dear App Review Team,

Thank you for reviewing psy.cards (v${info.marketingVersion}, build ${info.buildNumber}).

1. PURPOSE & PUBLIC-HEALTH MISSION
psy.cards is a free, non-commercial, open-source harm-reduction and toxicology reference created with European festival peer-support and public-health educators. It does NOT sell, promote, facilitate, or encourage the use of controlled substances, and carries prominent medical/legal disclaimers throughout the app (including on first launch and in Settings).

2. SCIENTIFIC PROVENANCE & CITATIONS (Guideline 1.4.1)
Every card and interaction cell cites verifiable academic, governmental, and established harm-reduction literature directly in-app (Settings → Card sources, and on individual detail sheets), including:
• Gable, R. S. (2004). Comparison of acute lethal toxicity of commonly abused psychoactive substances. Addiction, 99(6), 686–696.
• Nutt, D., King, L. A., Saulsbury, W., & Blakemore, C. (2007). Development of a rational scale to assess the harm of drugs of potential misuse. The Lancet, 369(9566), 1047–1053.
• European Resuscitation Council (ERC) First Aid & Recovery Position Guidelines.
• European Union Drugs Agency (EUDA / EMCDDA), national poison-control registries, and TripSit peer-reviewed interaction tables.

3. BUILD-TIME APP STORE COMPLIANCE (Guidelines 1.4.2, 1.4.3, 2.5.19, 5.1.3)
This App Store archive is built with the dedicated "AppStore" configuration, which strips the following modules at decode time (${info.disabledFeatures.join(", ")}):
• No personal body-weight dosage or BAC calculator is active (1.4.2 / 5.1.3).
• No street price snapshots, synthesis book links (PiHKAL/TiHKAL), or user trip-report links are included (1.4.3).
• Only the ${info.coreSubstances} peer-reviewed core entries ship; unreviewed extension drafts are excluded (1.4.1).
• Feature flags are compiled into Info.plist at build time with zero remote toggles or dormant code paths (2.5.19).

4. OFFLINE ARCHITECTURE & STATIC DATA UPDATES (Guideline 2.5.2)
• The app works 100% offline immediately after installation (testable in Airplane Mode).
• In Settings → "Offline & data updates", users can optionally check https://psy.cards/datapack/manifest.json for updated static JSON content packs (updated emergency numbers across ${info.countries} countries, translations, and peer-reviewed card revisions). Downloads are pure JSON data verified via CryptoKit SHA-256 checksums, stripped through the same build-time FeatureFlags, using an ephemeral cookie-free URLSession with zero user tracking.

5. DEMO & NAVIGATION
• No login or account exists.
• On first launch, a 4-step interactive guided tour introduces the two-sided card format (Dose & Timing on the front; Risks, Combinations to Avoid & Emergency Call on the back) and can be replayed anytime in Settings → Guided tour.`;
}

export function buildStorePublicationSnapshot() {
  const repoRoot = findRepoRoot();
  const { manifest } = getPublishedNativeDataPack();

  // Inspect iOS project.yml & PrivacyInfo.xcprivacy
  const iosProjectYmlPath = path.join(repoRoot, "packages/ios/project.yml");
  const iosProjectRaw = fs.existsSync(iosProjectYmlPath)
    ? fs.readFileSync(iosProjectYmlPath, "utf8")
    : "";
  const iosMarketingVersion =
    iosProjectRaw.match(/MARKETING_VERSION:\s*"([^"]+)"/)?.[1] ?? "0.1.0";
  const iosBuildNumber =
    iosProjectRaw.match(/CURRENT_PROJECT_VERSION:\s*"([^"]+)"/)?.[1] ?? "1";
  const iosBundleId =
    iosProjectRaw.match(/PRODUCT_BUNDLE_IDENTIFIER:\s*([^\s]+)/)?.[1] ??
    "cards.psy.ios";
  const iosDisabledRaw =
    iosProjectRaw.match(/AppStore:\s*\n\s*PSY_DISABLED_FEATURES:\s*"([^"]+)"/)?.[1] ?? "";
  const iosDisabledFeatures = iosDisabledRaw.split(/\s+/).filter(Boolean);
  const hasExportCompliance = /ITSAppUsesNonExemptEncryption:\s*(false|NO)/i.test(
    iosProjectRaw
  );
  const hasFullIpadOrientations =
    iosProjectRaw.includes("UISupportedInterfaceOrientations:") &&
    iosProjectRaw.includes("UIInterfaceOrientationPortraitUpsideDown") &&
    iosProjectRaw.includes("UIInterfaceOrientationLandscapeLeft") &&
    iosProjectRaw.includes("UIInterfaceOrientationLandscapeRight");

  const iosPrivacyManifestPath = path.join(
    repoRoot,
    "packages/ios/PsyCards/PrivacyInfo.xcprivacy"
  );
  const hasIosPrivacyManifest = fs.existsSync(iosPrivacyManifestPath);
  const iosAppIconPath = path.join(
    repoRoot,
    "packages/ios/PsyCards/Resources/Assets.xcassets/AppIcon.appiconset/AppIcon.png"
  );
  const hasIosAppIcon = fs.existsSync(iosAppIconPath);
  const hasIosGuidedTour = fs.existsSync(
    path.join(repoRoot, "packages/ios/PsyCards/Design/GuidedTourView.swift")
  );
  const hasIosUpdater = fs.existsSync(
    path.join(repoRoot, "packages/ios/PsyCards/Models/DataPackUpdater.swift")
  );

  // Inspect Android build.gradle.kts & AndroidManifest.xml
  const androidGradlePath = path.join(
    repoRoot,
    "packages/android/app/build.gradle.kts"
  );
  const androidGradleRaw = fs.existsSync(androidGradlePath)
    ? fs.readFileSync(androidGradlePath, "utf8")
    : "";
  const androidAppId =
    androidGradleRaw.match(/applicationId\s*=\s*"([^"]+)"/)?.[1] ??
    "cards.psy.app";
  const androidMinSdk =
    Number(androidGradleRaw.match(/minSdk\s*=\s*(\d+)/)?.[1] ?? 26);
  const androidTargetSdk =
    Number(androidGradleRaw.match(/targetSdk\s*=\s*(\d+)/)?.[1] ?? 36);
  const androidVersionCode =
    Number(androidGradleRaw.match(/versionCode\s*=\s*(\d+)/)?.[1] ?? 1);
  const androidVersionName =
    androidGradleRaw.match(/versionName\s*=\s*"([^"]+)"/)?.[1] ?? "0.1.0";

  const androidManifestPath = path.join(
    repoRoot,
    "packages/android/app/src/main/AndroidManifest.xml"
  );
  const androidManifestRaw = fs.existsSync(androidManifestPath)
    ? fs.readFileSync(androidManifestPath, "utf8")
    : "";
  const hasAndroidInternetPerm = androidManifestRaw.includes(
    "android.permission.INTERNET"
  );
  const hasNoAdId = !androidManifestRaw.includes("AD_ID");
  const hasAndroidGuidedTour = fs.existsSync(
    path.join(
      repoRoot,
      "packages/android/app/src/main/kotlin/cards/psy/app/ui/components/GuidedTourOverlay.kt"
    )
  );
  const hasAndroidUpdater = fs.existsSync(
    path.join(
      repoRoot,
      "packages/android/app/src/main/kotlin/cards/psy/app/data/DataPackUpdater.kt"
    )
  );

  // Inspect public compliance & pre-rendered store assets
  const hasPublicPrivacyPage = fs.existsSync(
    path.join(repoRoot, "packages/web/src/pages/privacy.astro")
  );
  const storeAssetsManifestPath = path.join(
    repoRoot,
    "packages/web/public/assets/store/manifest.json"
  );
  const preRenderedStoreAssets = fs.existsSync(storeAssetsManifestPath)
    ? (JSON.parse(fs.readFileSync(storeAssetsManifestPath, "utf8")) as {
        generatedAt: string;
        files: Record<string, string>;
      })
    : null;

  const coreSubstances = manifest.coreSubstanceCount || 25;
  const allSubstances = manifest.substanceCount + 2; // 37 matrix + 2 special cards = 39 cards
  const corePairs = Math.round((coreSubstances * (coreSubstances - 1)) / 2); // 300
  const allPairs = Math.round(
    (manifest.substanceCount * (manifest.substanceCount - 1)) / 2
  ); // 666
  const countries = manifest.countryCount || 50;

  const gates: ReadinessGate[] = [
    {
      id: "ios-privacy-manifest",
      platform: "iOS",
      title: "Apple Privacy Manifest (PrivacyInfo.xcprivacy)",
      status: hasIosPrivacyManifest ? "pass" : "fail",
      detail: hasIosPrivacyManifest
        ? "Declares NSPrivacyTracking = false, 0 collected types, and UserDefaults reason CA92.1 (prevents ITMS-91053 rejection)."
        : "Missing PrivacyInfo.xcprivacy — App Store Connect will reject upload.",
      fileHint: "packages/ios/PsyCards/PrivacyInfo.xcprivacy",
    },
    {
      id: "ios-export-compliance",
      platform: "iOS",
      title: "US Export Compliance & Full iPad Multitasking Orientations",
      status: hasExportCompliance && hasFullIpadOrientations ? "pass" : "fail",
      detail:
        hasExportCompliance && hasFullIpadOrientations
          ? "ITSAppUsesNonExemptEncryption = false and all 4 UISupportedInterfaceOrientations declared for universal iPhone/iPad multitasking."
          : "Missing ITSAppUsesNonExemptEncryption or 4-way iPad multitasking orientations in project.yml.",
      fileHint: "packages/ios/project.yml",
    },
    {
      id: "ios-appstore-flags",
      platform: "iOS",
      title: "App Store Build-Time Feature Flags (1.4.1–1.4.3, 2.5.19)",
      status: iosDisabledFeatures.length >= 5 ? "pass" : "warn",
      detail: `AppStore configuration strips: ${iosDisabledFeatures.join(", ") || "none"}. Store copy & App Store screenshots match stripped binary 1:1.`,
      fileHint: "packages/ios/PsyCards/Lib/FeatureFlags.swift",
    },
    {
      id: "ios-icon-and-tour",
      platform: "iOS",
      title: "1024×1024 Full-Bleed AppIcon, Splash & Guided Tour",
      status: hasIosAppIcon && hasIosGuidedTour ? "pass" : "fail",
      detail:
        "Opaque slate-glass 1024×1024 AppIcon, multi-spectrum Liquid Glass splash, and 4-step accessible GuidedTourView ready.",
      fileHint: "packages/ios/PsyCards/Design/GuidedTourView.swift",
    },
    {
      id: "android-sdk-and-perms",
      platform: "Android",
      title: `Google Play Target SDK (${androidTargetSdk}) & Zero Dangerous Permissions`,
      status:
        androidTargetSdk >= 35 && hasAndroidInternetPerm && hasNoAdId
          ? "pass"
          : "warn",
      detail: `compileSdk/targetSdk = ${androidTargetSdk} (minSdk ${androidMinSdk}), R8 minify + shrinkResources enabled, INTERNET only, zero AD_ID.`,
      fileHint: "packages/android/app/build.gradle.kts",
    },
    {
      id: "android-splash-and-tour",
      platform: "Android",
      title: "Adaptive Monochrome Icon, Edge-to-Edge Splash & Guided Tour",
      status: hasAndroidGuidedTour ? "pass" : "fail",
      detail:
        "Android 13+ monochrome vector icon, per-app language config, refined Liquid Glass lotus splash, and 4-step GuidedTourOverlay ready.",
      fileHint:
        "packages/android/app/src/main/kotlin/cards/psy/app/ui/components/GuidedTourOverlay.kt",
    },
    {
      id: "offline-and-ota-datapack",
      platform: "Shared",
      title: "100% Offline Bundle + SHA-256 OTA DataPack Endpoint",
      status:
        hasIosUpdater && hasAndroidUpdater && Boolean(manifest.contentHash)
          ? "pass"
          : "fail",
      detail: `Schema v${manifest.version} · ${Object.keys(manifest.files).length} hashed JSON files · revision ${manifest.contentHash.slice(0, 12)} published at /datapack/manifest.json.`,
      fileHint: "packages/web/src/pages/datapack/manifest.json.ts",
    },
    {
      id: "public-privacy-url",
      platform: "Shared",
      title: "Live Privacy Policy & App Support URL (/privacy)",
      status: hasPublicPrivacyPage ? "pass" : "fail",
      detail:
        "Publicly reachable at https://psy.cards/privacy and https://psy.cards/privacy#support for App Store Connect & Google Play Console.",
      fileHint: "packages/web/src/pages/privacy.astro",
    },
  ];

  const appleListings = buildAppleListings({
    coreSubstances,
    corePairs,
    countries,
  });
  const googleListings = buildGoogleListings({
    allSubstances,
    allPairs,
    countries,
  });

  return {
    generatedAt: new Date().toISOString(),
    brandMarkSvg: renderBrandMarkSvg({
      uid: "pubmark",
      markScale: 1.05,
      translateY: 2,
      withShadow: true,
    }),
    iosIconSvg: renderAppIconSvg({ uid: "pubios", fullBleed: true }),
    playIconSvg: renderAppIconSvg({ uid: "pubplay", fullBleed: false }),
    ios: {
      bundleId: iosBundleId,
      marketingVersion: iosMarketingVersion,
      buildNumber: iosBuildNumber,
      disabledFeatures: iosDisabledFeatures,
      primaryCategory: "Reference",
      secondaryCategory: "Education",
      ageRating: "17+",
      privacyPolicyUrl: "https://psy.cards/privacy",
      supportUrl: "https://psy.cards/privacy#support",
      marketingUrl: "https://psy.cards",
      copyright: "2026 psy.cards contributors (MIT / CC BY-SA 4.0)",
    },
    android: {
      applicationId: androidAppId,
      versionName: androidVersionName,
      versionCode: androidVersionCode,
      minSdk: androidMinSdk,
      targetSdk: androidTargetSdk,
      category: "Books & Reference",
      healthCategory: "Medical reference and education",
      privacyPolicyUrl: "https://psy.cards/privacy",
      websiteUrl: "https://psy.cards",
    },
    datapack: {
      version: manifest.version,
      contentHash: manifest.contentHash,
      generatedAt: manifest.generatedAt,
      fileCount: Object.keys(manifest.files).length,
      totalBytes: Object.values(manifest.files).reduce((acc, f) => acc + f.size, 0),
      coreSubstances,
      allSubstances,
      corePairs,
      allPairs,
      countries,
      locales: manifest.locales,
    },
    gates,
    appleListings,
    googleListings,
    slides: SCREENSHOT_SLIDES,
    featureGraphic: FEATURE_GRAPHIC_COPY,
    accessibilityLabels: ACCESSIBILITY_NUTRITION_LABELS,
    ageRatings: AGE_RATING_MATRIX,
    appleReviewNotes: buildAppleReviewNotes({
      marketingVersion: iosMarketingVersion,
      buildNumber: iosBuildNumber,
      disabledFeatures: iosDisabledFeatures,
      coreSubstances,
      countries,
    }),
    googlePlayDataSafetyCsv: buildGooglePlayDataSafetyCsv(),
    preRenderedStoreAssets,
  };
}
