package cards.psy.app.data

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonClassDiscriminator

/*
 * Mirrors the data pack written by packages/shared/scripts/build-datapack.mjs
 * (the same files the iOS app decodes).
 */

@Serializable
data class DataPackFileEntry(
    val sha256: String,
    val size: Int = 0,
    val url: String,
)

@Serializable
data class DataPackManifest(
    val version: Int = 2,
    val contentHash: String? = null,
    val generatedAt: String = "",
    val locales: List<String> = listOf("en", "fr", "de", "it", "es", "pt", "pl", "ga"),
    val substanceCount: Int = 0,
    val coreSubstanceCount: Int = 0,
    val extensionSubstanceCount: Int = 0,
    val countryCount: Int = 50,
    val effectCount: Int = 0,
    val illustrationCount: Int = 0,
    val timezoneCount: Int = 0,
    val files: Map<String, DataPackFileEntry> = emptyMap(),
)

@Serializable
data class SubstancesPack(
    val locale: String,
    val groups: List<String>,
    val groupLabels: Map<String, String>,
    val substances: List<Substance>,
    val specialSubstances: List<Substance> = emptyList(),
)

@Serializable
data class Substance(
    val key: String,
    val slug: String,
    val label: String,
    val prettyName: String,
    val group: String,
    val cardKind: String = "substance",
    val excludeFromMatrix: Boolean = false,
    val origin: String = "tripsit",
    val verificationStatus: String = "peer-reviewed",
    val peerReviewed: Boolean = true,
    val lastUpdated: String? = null,
    val aliases: List<String> = emptyList(),
    val listAliases: List<String> = emptyList(),
    val listMeta: ListMeta = ListMeta(),
    val searchTerms: List<String> = emptyList(),
    val summary: String? = null,
    val molecule: MoleculeInfo? = null,
) {
    val isUnreviewed get() = origin == "extension" && !peerReviewed
    val isSpecialCard get() = cardKind != "substance"
}

@Serializable
data class ListMeta(
    val onset: String? = null,
    val duration: String? = null,
    val commonDose: String? = null,
) {
    val isEmpty get() = onset == null && duration == null && commonDose == null
}

@Serializable
data class MoleculeInfo(
    val smiles: String,
    val compound: String,
    val representative: Boolean,
    val assetName: String,
)

@Serializable
data class CombosPack(
    val locale: String,
    val columns: List<ComboColumn>,
    val matrix: Map<String, Map<String, ComboCell>>,
    val pairs: List<ComboPair>,
    val legend: List<StatusDefinition>,
)

@Serializable
data class ComboColumn(
    val key: String,
    val slug: String,
    val label: String,
    val group: String,
    val common: Boolean = false,
    val origin: String = "tripsit",
    val verificationStatus: String = "peer-reviewed",
    val peerReviewed: Boolean = true,
    val lastUpdated: String? = null,
) {
    val isUnreviewed get() = origin == "extension" && !peerReviewed
}

@Serializable
data class ComboCell(
    val statusKey: String,
    val label: String,
    val icon: String,
    val origin: String = "tripsit",
    val verificationStatus: String = "peer-reviewed",
    val peerReviewed: Boolean = true,
    val lastUpdated: String? = null,
) {
    val isUnreviewed get() = origin == "extension" && !peerReviewed
}

@Serializable
data class ComboPair(
    val id: String,
    val a: String,
    val b: String,
    val statusKey: String,
    val label: String,
    val icon: String,
    val definition: String,
    val note: String? = null,
    val sources: List<ComboSource> = emptyList(),
    val origin: String = "tripsit",
    val verificationStatus: String = "peer-reviewed",
    val peerReviewed: Boolean = true,
    val lastUpdated: String? = null,
    val primarySlang: String? = null,
    val slang: List<String> = emptyList(),
    val searchTerms: List<String> = emptyList(),
) {
    val isUnreviewed get() = origin == "extension" && !peerReviewed
}

@Serializable
data class ComboSource(val author: String = "", val title: String = "", val url: String = "")

@Serializable
data class StatusDefinition(
    val statusKey: String,
    val icon: String,
    val label: String,
    val definition: String,
)

@Serializable
data class MetaPack(
    val locale: String,
    val siteTitle: String,
    val siteDescription: String,
    val disclaimer: String,
    val about: String,
    val commonSubstanceKeys: List<String> = emptyList(),
    val defaultSearchKeys: List<String> = emptyList(),
    val effectCategoryOrder: List<String> = emptyList(),
)

// ---------------------------------------------------------------- Cards

@Serializable
data class CardsPack(
    val locale: String,
    val sources: Map<String, CardSource>,
    val gable: List<GableRow>,
    val mushroomStrains: List<MushroomStrain> = emptyList(),
    val cards: Map<String, SubstanceCard>,
)

@Serializable
data class MushroomStrain(
    val id: String,
    val species: String,
    val kind: String,
    val multiplier: MultiplierRange,
) {
    @Serializable
    data class MultiplierRange(val low: Double, val high: Double)
}

@Serializable
data class CardSource(
    val id: String? = null,
    val author: String,
    val title: String,
    val publication: String? = null,
    val url: String? = null,
)

@Serializable
data class GableRow(
    val name: String,
    val key: String? = null,
    val label: String,
    val route: String,
    val ratio: Double,
    val extrapolated: Boolean = false,
    val atLeast: Boolean = false,
)

@Serializable
data class Neuroplasticity(
    val window: PlasticityWindow? = null,
    val findings: List<PlasticityFinding> = emptyList(),
    val review: CardSource? = null,
)

@Serializable
data class PlasticityWindow(
    val species: String,
    val openDays: Double,
    val closedByDays: Double? = null,
    val source: CardSource? = null,
)

@Serializable
data class PlasticityFinding(
    val species: String,
    val text: String,
    val source: CardSource? = null,
)

@Serializable
data class SubstanceReagents(
    val reactions: List<ReagentReaction> = emptyList(),
    val strips: List<String> = emptyList(),
    val caveatKey: String? = null,
)

@Serializable
data class ReagentReaction(
    val reagent: String,
    val label: String,
    val role: String = "confirm",
    val colors: List<String> = emptyList(),
    val colorKey: String,
    val none: Boolean = false,
)

@Serializable
data class AftercareItem(
    val id: String,
    val icon: String? = null,
    val title: String,
    val text: String,
    val note: String? = null,
    val noteKind: String = "evidence",
    val sources: List<AftercareCitation> = emptyList(),
) {
    val isCaution get() = noteKind == "caution"
}

@Serializable
data class AftercareCitation(
    val id: String,
    val label: String,
    val author: String? = null,
    val title: String? = null,
    val publication: String? = null,
    val url: String,
)

@Serializable
data class SubstanceCard(
    val key: String,
    val slug: String,
    val group: String,
    val cardKind: String = "substance",
    val excludeFromMatrix: Boolean = false,
    val origin: String = "tripsit",
    val verificationStatus: String = "peer-reviewed",
    val peerReviewed: Boolean = true,
    val lastUpdated: String? = null,
    val displayName: String,
    val groupLabel: String,
    val aliases: List<String> = emptyList(),
    val content: CardContent,
    val primary: DoseChart? = null,
    val otherRoutes: List<DoseChart> = emptyList(),
    val referenceName: String? = null,
    val doseNote: String? = null,
    val timing: CardTiming,
    val plasticity: Neuroplasticity? = null,
    val aftercare: List<AftercareItem> = emptyList(),
    val reagents: SubstanceReagents? = null,
    val margin: ToxicityMargin? = null,
    val marginDanger: Boolean = false,
    val dependence: DependenceRating,
    val spacing: SpacingPattern = SpacingPattern(),
    val personal: PersonalDose? = null,
    val avoid: List<AvoidCombo> = emptyList(),
    val caution: List<AvoidCombo> = emptyList(),
    val sources: List<CardSource> = emptyList(),
    val details: CardDetails,
) {
    val isUnreviewed get() = origin == "extension" && !peerReviewed
    val isSpecialCard get() = cardKind != "substance"
    val hasTiming get() = timing.onset != null || timing.duration != null || timing.after != null
    val allRoutes get() = buildList {
        primary?.let { add(it) }
        addAll(otherRoutes)
    }
    val hasDoseDetails get() = allRoutes.isNotEmpty() || !doseNote.isNullOrBlank()
}

@Serializable
data class CardContent(
    /** The one sentence to remember, shown first on the front (web `content.key`). */
    val key: String? = null,
    val breakdown: List<BreakdownRow>? = null,
    val dose: String? = null,
    val prepare: String? = null,
    val marginNote: String? = null,
    val spacing: SpacingText? = null,
    val dependence: String? = null,
    val risks: List<RiskItem>? = null,
    val overdose: Overdose? = null,
    val effects: List<CardEffect>? = null,
    val contraindications: ContraindicationsBlock? = null,
)

@Serializable
data class BreakdownRow(val label: String, val value: String)

@Serializable
data class ContraindicationItem(
    val label: String,
    val statusKey: String = "dangerous",
    val targetSlug: String? = null,
    val note: String? = null,
)

@Serializable
data class ContraindicationsBlock(
    val avoid: List<ContraindicationItem> = emptyList(),
    val caution: List<String> = emptyList(),
    val note: String? = null,
)

/** An effect on the card front (authored with its Phosphor icon). */
@Serializable
data class CardEffect(val icon: String, val label: String)

@Serializable
data class SpacingText(val value: String, val label: String, val text: String)

@Serializable
data class RiskItem(val icon: String, val title: String, val text: String)

@Serializable
data class Overdose(val signs: List<String>, val actions: List<String>)

@Serializable
data class CardTiming(
    val onset: TimingValue? = null,
    val duration: TimingValue? = null,
    val after: TimingValue? = null,
)

@Serializable
data class TimingValue(val value: String, val unit: String) {
    /** Card shorthand for units (web CardFront `unitLabel`). */
    val shortUnit get() = when (unit) {
        "seconds" -> "s"
        "minutes" -> "min"
        "hours" -> "h"
        "days" -> "d"
        else -> unit
    }
}

@Serializable
data class ToxicityMargin(
    val ratio: Double,
    val source: String,
    val extrapolated: Boolean = false,
    val atLeast: Boolean = false,
    val compound: String? = null,
)

@Serializable
data class DependenceRating(
    val level: Int,
    val nutt: Double? = null,
    val nuttDrug: String? = null,
    val editorial: Boolean = false,
) {
    val clampedLevel get() = level.coerceIn(1, 5)
}

@Serializable
data class SpacingPattern(val pattern: String? = null, val unit: String? = null) {
    val cells get() = (pattern ?: "").map { it == 'x' }
}

@Serializable
data class AvoidCombo(
    val key: String,
    val label: String,
    val statusKey: String,
    val statusLabel: String,
    val icon: String,
    val origin: String = "tripsit",
    val verificationStatus: String = "peer-reviewed",
    val peerReviewed: Boolean = true,
    val lastUpdated: String? = null,
) {
    val isUnreviewed get() = origin == "extension" && !peerReviewed
}

@Serializable
data class CardDetails(
    val summary: String? = null,
    val isClassFallback: Boolean = false,
    val warning: String? = null,
    val avoidText: String? = null,
    val testKits: String? = null,
    val effects: List<EffectItem> = emptyList(),
    val pwEffects: List<PsychonautEffect> = emptyList(),
    val links: SubstanceLinks = SubstanceLinks(),
    val doseCharts: List<DoseChart> = emptyList(),
    val doseNote: String? = null,
    val hasStructure: Boolean = false,
    val knowdrugsUrl: String? = null,
    val dosewikiUrl: String? = null,
    val dosewikiArticleUrl: String? = null,
    val dosewikiReagentsUrl: String? = null,
    val dosewikiEffectsUrl: String? = null,
)

@Serializable
data class EffectItem(val text: String, val icon: String)

@Serializable
data class PsychonautEffect(
    val id: String = "",
    val label: String,
    val url: String,
    val category: String = "cognitive",
    val illustrationKey: String? = null,
    val description: String? = null,
)

@Serializable
data class SubstanceLinks(
    val experiences: String? = null,
    val pihkal: String? = null,
    val tihkal: String? = null,
) {
    val isEmpty get() = experiences == null && pihkal == null && tihkal == null
}

// --------------------------------------------------- Subjective effects

@Serializable
data class EffectsPack(
    val locale: String,
    val categoryOrder: List<String> = emptyList(),
    val effects: Map<String, SubjectiveEffect> = emptyMap(),
)

@Serializable
data class SubjectiveEffect(
    val id: String,
    val pwKey: String = "",
    val name: String,
    val description: String? = null,
    val category: String = "cognitive",
    val url: String = "",
    val dosewikiUrl: String? = null,
    val illustrationKey: String = "",
    val substances: List<EffectSubstanceRef> = emptyList(),
)

@Serializable
data class EffectSubstanceRef(
    val key: String,
    val slug: String,
    val label: String,
    val group: String,
)

@Serializable
data class EffectIllustrationsPack(
    val viewBox: List<Float> = listOf(280f, 112f),
    val categoryFallback: Map<String, String> = emptyMap(),
    val illustrations: Map<String, List<IllustrationPrimitive>> = emptyMap(),
)

@Serializable
data class IllustrationRotate(
    val angle: Float,
    val cx: Float = 0f,
    val cy: Float = 0f,
)

@Serializable
data class IllustrationPrimitive(
    val type: String,
    val role: String = "line",
    val cx: Float? = null,
    val cy: Float? = null,
    val r: Float? = null,
    val rx: Float? = null,
    val ry: Float? = null,
    val x: Float? = null,
    val y: Float? = null,
    val width: Float? = null,
    val height: Float? = null,
    val x1: Float? = null,
    val y1: Float? = null,
    val x2: Float? = null,
    val y2: Float? = null,
    val points: List<List<Float>> = emptyList(),
    val d: String? = null,
    val rotate: IllustrationRotate? = null,
    val dash: List<Float>? = null,
)

// ------------------------------------------------------------ Dose chart

/** One route's dose scale, parsed by the web's `lib/dose-chart.ts`. */
@Serializable
data class DoseChart(
    val route: String,
    val routeLabel: String,
    val routeIcon: String,
    val chartable: Boolean,
    val unit: String? = null,
    val perKg: Boolean = false,
    val scaleMax: Double = 1.0,
    val segments: List<DoseSegment> = emptyList(),
    val labels: List<ScaleLabel> = emptyList(),
    val ticks: List<ScaleTick> = emptyList(),
    val rows: List<DoseRow> = emptyList(),
)

@Serializable
data class DoseSegment(
    val level: String,
    val amount: String,
    val color: String,
    val left: Double,
    val width: Double,
    val start: Double,
    val end: Double,
    val openEnd: Boolean,
    val isPoint: Boolean,
)

@Serializable
data class ScaleLabel(val text: String, val pos: Double, val color: String, val priority: Int)

@Serializable
data class ScaleTick(val value: Double, val text: String, val pos: Double, val priority: Int, val suffix: String)

@Serializable
data class DoseRow(val level: String, val amount: String)

/** Body-dependent guidance for the "For you" tile (web `Personal`). */
@OptIn(kotlinx.serialization.ExperimentalSerializationApi::class)
@Serializable
@JsonClassDiscriminator("kind")
sealed interface PersonalDose {
    /** Upper limit from a mg/kg guideline (MDMA, Saferparty). */
    @Serializable @SerialName("mgPerKg")
    data class MgPerKg(val male: Double, val female: Double) : PersonalDose

    /** The chart itself is in mg/kg (DXM); the common range converts to mg. */
    @Serializable @SerialName("perKgChart")
    data class PerKgChart(val minMgPerKg: Double? = null, val maxMgPerKg: Double? = null) : PersonalDose

    /** Figures assume a reference body weight (ketamine, MXE). */
    @Serializable @SerialName("referenceWeight")
    data class ReferenceWeight(val weightKg: Double) : PersonalDose

    /** EFSA single-dose and daily guidance. */
    @Serializable @SerialName("caffeine")
    data class Caffeine(val singleMgPerKg: Double, val singleMaxMg: Double, val dailyMg: Double) : PersonalDose

    /** Widmark blood alcohol estimate. */
    @Serializable @SerialName("bac")
    data class Bac(val gramsPerUnit: Double, val rMale: Double, val rFemale: Double, val limitPermille: Double) : PersonalDose
}
