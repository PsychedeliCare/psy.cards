package cards.psy.app.data

import android.content.res.AssetManager
import kotlinx.serialization.builtins.MapSerializer
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.builtins.serializer
import kotlinx.serialization.json.Json
import java.io.File
import java.text.Collator
import java.text.Normalizer
import java.text.NumberFormat
import java.util.Locale

/** Locales with a data pack; the UI language picker offers exactly these. */
val SupportedLocales = listOf("en", "fr", "de", "it", "es", "pt", "pl", "ga")

/**
 * AI translations no native speaker has checked yet; listed apart in settings
 * (web: `unreviewedLocales` in i18n/locales.ts).
 */
val UnreviewedLocales = setOf("es", "pt", "pl", "ga")

private val localeCountries =
    mapOf("en" to "GB", "fr" to "FR", "de" to "DE", "it" to "IT", "es" to "ES", "pt" to "PT", "pl" to "PL", "ga" to "IE")

fun localeFlag(locale: String): String = localeCountries[locale]?.let { LocalInfoStore.flag(it) }.orEmpty()

private val json = Json { ignoreUnknownKeys = true }

/**
 * One locale's data pack (substances, combos, cards, effects, illustrations,
 * timezone coords, UI strings), loaded from `assets/datapack/`. Immutable:
 * switching language loads a new one.
 */
class DataPack(
    val locale: String,
    val substancesPack: SubstancesPack,
    val combosPack: CombosPack,
    val cardsPack: CardsPack,
    val meta: MetaPack,
    val effectsPack: EffectsPack = EffectsPack(locale),
    val illustrationsPack: EffectIllustrationsPack = EffectIllustrationsPack(),
    val timezoneCoords: Map<String, List<Double>> = emptyMap(),
    private val strings: Map<String, String>,
) {
    val substances get() = substancesPack.substances
    val specialSubstances get() = substancesPack.specialSubstances
    val allSubstances get() = substances + specialSubstances
    val groups get() = substancesPack.groups
    val visibleGroups = substancesPack.groups.filter { it != "antidepressant" }
    val browseGroups: List<String> = visibleGroups + listOfNotNull("antidepressant".takeIf { substances.any { s -> s.group == "antidepressant" } })
    val gable get() = cardsPack.gable
    val mushroomStrains get() = cardsPack.mushroomStrains
    val javaLocale: Locale = Locale.forLanguageTag(locale)
    val effectCategoryOrder: List<String>
        get() = meta.effectCategoryOrder.ifEmpty {
            effectsPack.categoryOrder.ifEmpty {
                listOf("visual", "cognitive", "physical", "auditory", "tactile", "disconnective", "transpersonal", "multisensory")
            }
        }

    private val substanceByKey = allSubstances.associateBy { it.key }
    private val substanceBySlug = allSubstances.associateBy { it.slug }
    private val pairLookup: Map<Pair<String, String>, ComboPair> = buildMap {
        for (p in combosPack.pairs) {
            put(p.a to p.b, p)
            put(p.b to p.a, p)
        }
    }
    private val numberFormats = mutableMapOf<Int, NumberFormat>()

    fun groupLabel(key: String) = substancesPack.groupLabels[key] ?: key.replaceFirstChar { it.uppercase() }
    fun substance(key: String) = substanceByKey[key]
    fun substanceBySlug(slug: String) = substanceBySlug[slug]
    fun substanceByKeyOrSlug(id: String) = substanceByKey[id] ?: substanceBySlug[id]
    fun card(key: String) = cardsPack.cards[key]
    fun effect(id: String) = effectsPack.effects[id]

    fun illustrationPrimitives(illustrationKey: String?, category: String): List<IllustrationPrimitive> {
        if (!illustrationKey.isNullOrBlank()) {
            illustrationsPack.illustrations[illustrationKey]?.let { return it }
        }
        val fallbackKey = illustrationsPack.categoryFallback[category]
        return fallbackKey?.let { illustrationsPack.illustrations[it] } ?: emptyList()
    }

    /** Every substance in the language's alphabetical order; collation is too slow to repeat per screen. */
    private val alphabetical: List<Substance> by lazy {
        val collator = Collator.getInstance(javaLocale).apply { strength = Collator.PRIMARY }
        substances.map { it to collator.getCollationKey(it.prettyName) }.sortedBy { it.second }.map { it.first }
    }

    /** Visible substances for the Drug Wheel (excludes `antidepressant`), sorted alphabetically. */
    fun visibleSubstances(showUnreviewed: Boolean): List<Substance> =
        alphabetical.filter { it.group != "antidepressant" && (showUnreviewed || !it.isUnreviewed) }

    /** Substances for Categories & List browse views (all 8 categories including `antidepressant`). */
    fun browseSubstances(showUnreviewed: Boolean): List<Substance> =
        alphabetical.filter { it.group in browseGroups && (showUnreviewed || !it.isUnreviewed) }

    /** Built on the first search; every keystroke after that only compares strings. */
    internal val searchIndex by lazy { SearchIndex(this) }

    val unreviewedVisibleCount: Int
        get() = substances.count { it.group != "antidepressant" && it.isUnreviewed }

    val unreviewedBrowseCount: Int
        get() = substances.count { it.isUnreviewed }

    /** UI string from the shared i18n JSON, with named `{placeholders}`. */
    fun t(key: String, vararg vars: Pair<String, String>): String {
        var text = strings[key] ?: key
        for ((name, value) in vars) text = text.replace("{$name}", value)
        return text
    }

    /** Locale-aware number formatting (web `Intl.NumberFormat`). */
    fun number(value: Double, digits: Int = 0): String {
        val format = numberFormats.getOrPut(digits) {
            NumberFormat.getNumberInstance(javaLocale).apply {
                minimumFractionDigits = digits
                maximumFractionDigits = digits
            }
        }
        return format.format(value)
    }

    fun interaction(a: String, b: String) = combosPack.matrix[a]?.get(b) ?: combosPack.matrix[b]?.get(a)

    fun pair(a: String, b: String): ComboPair? {
        val keyA = substanceByKeyOrSlug(a)?.key ?: a
        val keyB = substanceByKeyOrSlug(b)?.key ?: b
        return pairLookup[keyA to keyB]
    }

    fun comboGroups(key: String) = ComboGrouping.groups(key, substances, combosPack.matrix) { a, b -> pair(a, b) }

    fun search(query: String): List<Substance> {
        val trimmed = query.trim().lowercase(javaLocale)
        if (trimmed.isEmpty()) return substances
        return allSubstances.filter { substance ->
            substance.key.contains(trimmed) || substance.searchTerms.any { it.lowercase(javaLocale).contains(trimmed) }
        }
    }

    companion object {
        @Volatile
        private var cached: Pair<String, DataPack>? = null

        fun getCached(locale: String): DataPack? = cached?.takeIf { it.first == locale }?.second

        fun invalidateCache() {
            cached = null
        }

        fun load(assets: AssetManager, locale: String, overlayDir: File? = null): DataPack {
            val resolved = locale.takeIf { it in SupportedLocales } ?: "en"
            getCached(resolved)?.let { return it }
            fun readBundled(logicalPath: String) =
                assets.open("datapack/$logicalPath").bufferedReader().use { it.readText() }
            fun read(logicalPath: String): String {
                if (overlayDir != null) {
                    val candidate = File(overlayDir, logicalPath)
                    if (candidate.isFile) {
                        runCatching { candidate.readText(Charsets.UTF_8) }.getOrNull()?.let { return it }
                    }
                }
                return readBundled(logicalPath)
            }
            fun readOptional(logicalPath: String) = runCatching { read(logicalPath) }.getOrNull()

            val pack = runCatching {
                fromJson(
                    locale = resolved,
                    substances = read("$resolved/substances.json"),
                    combos = read("$resolved/combos.json"),
                    cards = read("$resolved/cards.json"),
                    meta = read("$resolved/meta.json"),
                    ui = read("$resolved/ui.json"),
                    effects = readOptional("$resolved/effects.json"),
                    illustrations = readOptional("effect-illustrations.json"),
                    timezoneCoords = readOptional("timezone-coords.json"),
                )
            }.getOrElse {
                // Unbreakable offline guarantee: if an overlay file fails to decode, fall back to bundled APK assets.
                fromJson(
                    locale = resolved,
                    substances = readBundled("$resolved/substances.json"),
                    combos = readBundled("$resolved/combos.json"),
                    cards = readBundled("$resolved/cards.json"),
                    meta = readBundled("$resolved/meta.json"),
                    ui = readBundled("$resolved/ui.json"),
                    effects = runCatching { readBundled("$resolved/effects.json") }.getOrNull(),
                    illustrations = runCatching { readBundled("effect-illustrations.json") }.getOrNull(),
                    timezoneCoords = runCatching { readBundled("timezone-coords.json") }.getOrNull(),
                )
            }
            cached = resolved to pack
            return pack
        }

        internal fun validateDirectory(directory: File, locale: String): DataPack {
            fun readStrict(logicalPath: String) = File(directory, logicalPath).readText(Charsets.UTF_8)
            fun readOpt(logicalPath: String) = File(directory, logicalPath).takeIf { it.isFile }?.readText(Charsets.UTF_8)
            return fromJson(
                locale = locale,
                substances = readStrict("$locale/substances.json"),
                combos = readStrict("$locale/combos.json"),
                cards = readStrict("$locale/cards.json"),
                meta = readStrict("$locale/meta.json"),
                ui = readStrict("$locale/ui.json"),
                effects = readOpt("$locale/effects.json"),
                illustrations = readOpt("effect-illustrations.json"),
                timezoneCoords = readOpt("timezone-coords.json"),
            )
        }

        fun fromJson(
            locale: String,
            substances: String,
            combos: String,
            cards: String,
            meta: String,
            ui: String,
            effects: String? = null,
            illustrations: String? = null,
            timezoneCoords: String? = null,
        ) = DataPack(
            locale = locale,
            substancesPack = json.decodeFromString(substances),
            combosPack = json.decodeFromString(combos),
            cardsPack = json.decodeFromString(cards),
            meta = json.decodeFromString(meta),
            effectsPack = effects?.let { json.decodeFromString(it) } ?: EffectsPack(locale),
            illustrationsPack = illustrations?.let { json.decodeFromString(it) } ?: EffectIllustrationsPack(),
            timezoneCoords = timezoneCoords?.let {
                json.decodeFromString(MapSerializer(String.serializer(), ListSerializer(Double.serializer())), it)
            } ?: emptyMap(),
            strings = json.decodeFromString(ui),
        )
    }
}

// --------------------------------------------------- Universal Search

sealed interface SearchHit {
    val destinationId: String
    val isUnreviewed: Boolean
    val matchedHint: String?

    data class SubstanceHit(
        val substance: Substance,
        override val matchedHint: String? = null,
    ) : SearchHit {
        override val destinationId = "sub:${substance.key}"
        override val isUnreviewed get() = substance.isUnreviewed
    }

    data class ComboHit(
        val pair: ComboPair,
        val a: Substance,
        val b: Substance,
        val matchedSlang: String? = null,
        override val matchedHint: String? = null,
    ) : SearchHit {
        override val destinationId = "combo:${pair.id}"
        override val isUnreviewed get() = pair.isUnreviewed
    }
}

/** Text folded for matching (no accents, case or separators) next to how it is shown. */
internal class SearchTerm(val shown: String) {
    val norm = UniversalSearchEngine.normalize(shown)
}

/** Every searchable name, normalised once per data pack. */
internal class SearchIndex(pack: DataPack) {
    class SubstanceEntry(val substance: Substance) {
        val title = UniversalSearchEngine.normalize(substance.prettyName)
        val label = UniversalSearchEngine.normalize(substance.label)
        val key = UniversalSearchEngine.normalize(substance.key)
        val aliases = substance.aliases.map(::SearchTerm)
        val terms = substance.searchTerms.map(::SearchTerm)
        val names = listOf(title, label, key) + aliases.map { it.norm }
    }

    class ComboEntry(val pair: ComboPair, val a: SubstanceEntry, val b: SubstanceEntry) {
        val titles = setOf("${a.title} ${b.title}", "${b.title} ${a.title}", "${a.label} ${b.label}", "${b.label} ${a.label}")
        val slang = pair.slang.map(::SearchTerm)
        val terms = pair.searchTerms.map(::SearchTerm)
        val primarySlang = pair.primarySlang?.let(UniversalSearchEngine::normalize)
    }

    val substances = pack.allSubstances.map(::SubstanceEntry)
    val combos: List<ComboEntry>

    init {
        val byKey = substances.associateBy { it.substance.key }
        combos = pack.combosPack.pairs.mapNotNull { pair ->
            val a = byKey[pair.a] ?: return@mapNotNull null
            val b = byKey[pair.b] ?: return@mapNotNull null
            ComboEntry(pair, a, b)
        }
    }
}

/**
 * Universal search across all 30 substances, 435 combo pairs, and Wikipedia
 * combo slang/intoxication names (web `search-palette.ts`).
 */
object UniversalSearchEngine {
    private const val MAX_RESULTS = 12
    private val combiningMarks = Regex("\\p{InCombiningDiacriticalMarks}+")

    private val separators = Regex("[\\s/+_-]+")

    internal fun normalize(text: String): String =
        combiningMarks.replace(Normalizer.normalize(text, Normalizer.Form.NFD), "")
            .lowercase(Locale.ROOT)
            .replace(separators, " ")
            .trim()

    fun defaultHits(pack: DataPack, showUnreviewed: Boolean): List<SearchHit> {
        val keys = pack.meta.defaultSearchKeys.ifEmpty {
            listOf("amphetamines", "cocaine", "caffeine", "mdma", "lsd", "mushrooms", "ketamine", "alcohol", "ghb/gbl", "benzodiazepines", "cannabis")
        }
        return keys.mapNotNull { pack.substance(it) }
            .filter { showUnreviewed || !it.isUnreviewed }
            .map { SearchHit.SubstanceHit(it) }
    }

    fun search(pack: DataPack, query: String, showUnreviewed: Boolean): List<SearchHit> {
        val raw = query.trim()
        if (raw.isEmpty()) return defaultHits(pack, showUnreviewed)
        val norm = normalize(raw)
        if (norm.isEmpty()) return defaultHits(pack, showUnreviewed)
        val tokens = norm.split(' ').filter { it.isNotEmpty() }

        data class Scored(val score: Int, val hit: SearchHit)

        val candidates = mutableListOf<Scored>()

        // 1. Substances (including searchable non-matrix mixtures & non-psychoactive cards)
        for (entry in pack.searchIndex.substances) {
            val sub = entry.substance
            if (!showUnreviewed && sub.isUnreviewed) continue
            val titleNorm = entry.title
            val labelNorm = entry.label
            val keyNorm = entry.key

            var best = 0
            var hint: String? = null

            when {
                titleNorm == norm || labelNorm == norm || keyNorm == norm -> best = 1000
                entry.aliases.any { it.norm == norm } -> {
                    best = 950
                    hint = entry.aliases.first { it.norm == norm }.shown
                }
                titleNorm.startsWith(norm) || labelNorm.startsWith(norm) -> best = 860
                entry.aliases.any { it.norm.startsWith(norm) } -> {
                    best = 800
                    hint = entry.aliases.first { it.norm.startsWith(norm) }.shown
                }
                titleNorm.contains(norm) || labelNorm.contains(norm) -> best = 720
                entry.aliases.any { it.norm.contains(norm) } -> {
                    best = 660
                    hint = entry.aliases.first { it.norm.contains(norm) }.shown
                }
                entry.terms.any { it.norm == norm } -> {
                    best = 620
                    hint = entry.terms.first { it.norm == norm }.shown
                }
                entry.terms.any { it.norm.contains(norm) } -> {
                    best = 520
                    hint = entry.terms.first { it.norm.contains(norm) }.shown
                }
                tokens.size > 1 && tokens.all { tok ->
                    titleNorm.contains(tok) || entry.aliases.any { it.norm.contains(tok) } || entry.terms.any { it.norm.contains(tok) }
                } -> best = 460
            }
            if (best > 0) {
                val cleanHint = hint?.takeUnless { normalize(it) == titleNorm }
                candidates += Scored(best, SearchHit.SubstanceHit(sub, cleanHint))
            }
        }

        // 2. Combos & Wikipedia slang names
        for (entry in pack.searchIndex.combos) {
            val pair = entry.pair
            val subA = entry.a.substance
            val subB = entry.b.substance
            if (!showUnreviewed && (pair.isUnreviewed || subA.isUnreviewed || subB.isUnreviewed)) continue

            var best = 0
            var matchedSlang: String? = null
            var hint: String? = null
            val primaryNorm = entry.primarySlang

            when {
                primaryNorm == norm -> {
                    best = 995
                    matchedSlang = pair.primarySlang
                }
                entry.slang.any { it.norm == norm } -> {
                    best = 970
                    matchedSlang = entry.slang.first { it.norm == norm }.shown
                }
                primaryNorm?.startsWith(norm) == true -> {
                    best = 860
                    matchedSlang = pair.primarySlang
                }
                entry.slang.any { it.norm.startsWith(norm) } -> {
                    best = 840
                    matchedSlang = entry.slang.first { it.norm.startsWith(norm) }.shown
                }
                entry.slang.any { it.norm.contains(norm) } -> {
                    best = 740
                    matchedSlang = entry.slang.first { it.norm.contains(norm) }.shown
                }
                norm in entry.titles -> {
                    best = 920
                    matchedSlang = pair.primarySlang
                }
                tokens.size >= 2 && matchesBothSubstances(tokens, entry.a.names, entry.b.names) -> {
                    best = 780
                    matchedSlang = pair.primarySlang
                }
                entry.terms.any { it.norm.contains(norm) } -> {
                    best = 500
                    val term = entry.terms.first { it.norm.contains(norm) }.shown
                    matchedSlang = pair.primarySlang
                    hint = term
                }
            }
            if (best > 0) {
                // Promote exact-pair named combos and high-severity / common pairs when slang ties across a class.
                if (pair.primarySlang != null) best += 8
                if (pair.statusKey == "dangerous" || pair.statusKey == "serotoninsyndrome") best += 12
                else if (pair.statusKey == "unsafe") best += 6
                candidates += Scored(best, SearchHit.ComboHit(pair, subA, subB, matchedSlang, hint))
            }
        }

        val seen = HashSet<String>()
        return candidates
            .sortedByDescending { it.score }
            .map { it.hit }
            .filter { seen.add(it.destinationId) }
            .take(MAX_RESULTS)
    }

    private fun matchesBothSubstances(tokens: List<String>, aKeys: List<String>, bKeys: List<String>): Boolean {
        if (tokens.size < 2) return false
        val aMatches = tokens.indices.filter { idx -> aKeys.any { it.contains(tokens[idx]) } }
        val bMatches = tokens.indices.filter { idx -> bKeys.any { it.contains(tokens[idx]) } }
        if (aMatches.isEmpty() || bMatches.isEmpty()) return false
        return aMatches.any { ai -> bMatches.any { bi -> bi != ai } }
    }
}

data class ComboPartner(
    val key: String,
    val name: String,
    val primarySlang: String? = null,
    val isUnreviewed: Boolean = false,
)

data class ComboStatusGroup(
    val statusKey: String,
    val label: String,
    val icon: String,
    val partners: List<ComboPartner>,
)

object ComboGrouping {
    /** Riskiest first, then low-risk combinations (web SubstanceComboTable). */
    val riskOrder = listOf(
        "serotoninsyndrome", "dangerous", "unsafe", "caution",
        "synergy", "safe", "decrease", "unknown",
    )

    fun groups(
        key: String,
        substances: List<Substance>,
        matrix: Map<String, Map<String, ComboCell>>,
        pairLookup: ((String, String) -> ComboPair?)? = null,
    ): List<ComboStatusGroup> {
        val buckets = linkedMapOf<String, ComboStatusGroup>()
        for (other in substances) {
            if (other.key == key) continue
            val cell = matrix[key]?.get(other.key) ?: matrix[other.key]?.get(key) ?: continue
            val pair = pairLookup?.invoke(key, other.key)
            val group = buckets[cell.statusKey] ?: ComboStatusGroup(cell.statusKey, cell.label, cell.icon, emptyList())
            buckets[cell.statusKey] = group.copy(
                partners = group.partners + ComboPartner(
                    key = other.key,
                    name = other.label,
                    primarySlang = pair?.primarySlang,
                    isUnreviewed = cell.isUnreviewed || other.isUnreviewed,
                ),
            )
        }
        return riskOrder.mapNotNull { buckets[it] }
    }
}
