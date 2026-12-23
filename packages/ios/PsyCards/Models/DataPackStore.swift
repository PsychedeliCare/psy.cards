import Foundation
import Observation
import SwiftUI

private struct DecodedLocaleBundle: Sendable {
    var substances: SubstancesPack
    var combos: CombosPack
    var cards: CardsPack
    var meta: MetaPack
    var effects: EffectsPack
    var uiStrings: [String: String]
    var index: PackIndex
}

/// Lookups and lists derived from a locale's pack once, off the main thread.
/// Views ask for these on every body, so none of them may scan the pack.
struct PackIndex: Sendable {
    var substanceByKey: [String: Substance] = [:]
    var substanceBySlug: [String: Substance] = [:]
    var pairByKeys: [String: ComboPair] = [:]
    var search = UniversalSearchEngine.Index()
    /// Everything but `antidepressant`, for the Drug Wheel.
    var wheel: [Substance] = []
    /// All 8 categories, in the pack's order.
    var browse: [Substance] = []
    /// The same, alphabetical, for the list.
    var alphabetical: [Substance] = []
    var wheelGroups: [String] = []
    var browseGroups: [String] = []

    init() {}

    init(substances: [Substance], specialSubstances: [Substance] = [], pairs: [ComboPair]) {
        let all = substances + specialSubstances
        for substance in all {
            substanceByKey[substance.key] = substance
            substanceBySlug[substance.key.lowercased()] = substance
        }
        for substance in all {
            substanceBySlug[substance.slug.lowercased()] = substance
        }
        for pair in pairs {
            pairByKeys[Self.pairKey(pair.a, pair.b)] = pair
        }
        search = UniversalSearchEngine.Index(substances: all, pairs: pairs)
        let groups = Set(substances.map(\.group))
        wheelGroups = DataPackStore.visibleGroupOrder.filter(groups.contains)
        browseGroups = DataPackStore.allBrowseGroupOrder.filter(groups.contains)
        wheel = substances.filter { $0.group != "antidepressant" }
        let allowed = Set(DataPackStore.allBrowseGroupOrder)
        browse = substances.filter { allowed.contains($0.group) }
        alphabetical = browse.sorted {
            $0.prettyName.localizedStandardCompare($1.prettyName) == .orderedAscending
        }
    }

    static func pairKey(_ a: String, _ b: String) -> String {
        a < b ? "\(a)|\(b)" : "\(b)|\(a)"
    }
}

private struct DecodedSharedAssets: Sendable {
    var illustrations: EffectIllustrationsPack
    var timezones: [String: [Double]]
}

@Observable
@MainActor
final class DataPackStore {
    private(set) var locale: String
    private(set) var substancesPack: SubstancesPack?
    private(set) var combosPack: CombosPack?
    private(set) var cardsPack: CardsPack?
    private(set) var meta: MetaPack?
    private(set) var effectsPack: EffectsPack?
    private(set) var illustrationsPack: EffectIllustrationsPack?
    private(set) var timezoneCoords: [String: [Double]] = [:]
    private(set) var index = PackIndex()
    private(set) var isLoading = false
    private(set) var loadError: String?

    /// The selected locale's `.lproj`, so UI strings follow the in-app
    /// language picker rather than only the system language.
    private var strings: Bundle = .main
    /// Flattened UI strings from `<locale>/ui.json` (supports OTA string updates).
    private var uiStrings: [String: String] = [:]
    private var loadGeneration = 0
    private let features: FeatureFlags

    let supportedLocales = ["en", "fr", "de", "it", "es", "pt", "pl", "ga"]

    /// AI translations no native speaker has checked yet; listed apart in the
    /// language pickers (web: `unreviewedLocales` in i18n/locales.ts).
    let unreviewedLocales: Set<String> = ["es", "pt", "pl", "ga"]

    /// The language's own name with its flag, e.g. "🇮🇪  Gaeilge".
    static func localeLabel(_ code: String) -> String {
        guard let country = localeCountries[code] else { return localeName(code) }
        return "\(LocalInfoStore.flag(country))  \(localeName(code))"
    }

    static func localeFlag(_ code: String) -> String {
        localeCountries[code].map(LocalInfoStore.flag) ?? ""
    }

    static func localeName(_ code: String) -> String {
        switch code {
        case "en": "English"
        case "fr": "Français"
        case "de": "Deutsch"
        case "it": "Italiano"
        case "es": "Español"
        case "pt": "Português"
        case "pl": "Polski"
        case "ga": "Gaeilge"
        default: code
        }
    }

    private static let localeCountries = [
        "en": "GB", "fr": "FR", "de": "DE", "it": "IT", "es": "ES", "pt": "PT", "pl": "PL", "ga": "IE",
    ]

    /// Visible categories on the Drug Wheel (excludes `antidepressant`).
    nonisolated static let visibleGroupOrder = [
        "stimulant", "empathogen", "psychedelic", "dissociative",
        "depressant", "opioid", "cannabinoid",
    ]

    /// All 8 browse categories (7 Drug Wheel + `antidepressant` medications).
    nonisolated static let allBrowseGroupOrder = visibleGroupOrder + ["antidepressant"]

    init(locale: String? = nil, preloadSynchronously: Bool = false, features: FeatureFlags = .current) {
        self.features = features
        let saved = UserDefaults.standard.string(forKey: Self.localeDefaultsKey)
        let preferred = locale
            ?? saved
            ?? Locale.preferredLanguages.lazy.compactMap { Locale(identifier: $0).language.languageCode?.identifier }.first
            ?? "en"
        self.locale = supportedLocales.contains(preferred) ? preferred : "en"
        self.strings = Self.stringsBundle(for: self.locale)
        if preloadSynchronously {
            loadSynchronously()
        }
    }

    private static let localeDefaultsKey = "psy.cards:locale"

    var isReady: Bool {
        substancesPack != nil && combosPack != nil && cardsPack != nil && meta != nil
    }

    var substances: [Substance] {
        substancesPack?.substances ?? []
    }

    var specialSubstances: [Substance] {
        substancesPack?.specialSubstances ?? []
    }

    var allSubstances: [Substance] {
        substances + specialSubstances
    }

    /// Substances shown on the Drug Wheel (excludes `antidepressant`).
    var visibleSubstances: [Substance] { index.wheel }

    /// Substances shown across Categories & List browse views (all 8 categories including `antidepressant`).
    var browseSubstances: [Substance] { index.browse }

    var unreviewedBrowseCount: Int {
        index.browse.count(where: \.isUnreviewed)
    }

    var groups: [String] {
        substancesPack?.groups ?? []
    }

    var visibleGroups: [String] { index.wheelGroups }
    var browseGroups: [String] { index.browseGroups }

    var mushroomStrains: [MushroomStrain] {
        cardsPack?.mushroomStrains ?? []
    }

    var gable: [GableRow] {
        cardsPack?.gable ?? []
    }

    var effectCategoryOrder: [String] {
        effectsPack?.categoryOrder
            ?? meta?.effectCategoryOrder
            ?? ["visual", "cognitive", "physical", "auditory", "tactile", "disconnective", "transpersonal", "multisensory"]
    }

    var commonSubstanceKeys: [String] {
        meta?.commonSubstanceKeys
            ?? combosPack?.columns.filter(\.isCommon).map(\.key)
            ?? []
    }

    var defaultSearchKeys: [String] {
        meta?.defaultSearchKeys ?? commonSubstanceKeys
    }

    var swiftLocale: Locale { Locale(identifier: locale) }

    func groupLabel(_ key: String) -> String {
        substancesPack?.groupLabels[key] ?? key.capitalized
    }

    func substance(key: String) -> Substance? {
        index.substanceByKey[key]
    }

    func substance(slug: String) -> Substance? {
        index.substanceBySlug[slug.lowercased()]
    }

    func card(key: String) -> SubstanceCardData? {
        cardsPack?.cards[key]
    }

    func effect(id: String) -> SubjectiveEffect? {
        effectsPack?.effects[id]
    }

    func illustrationPrimitives(forKey key: String?, category: String) -> [IllustrationPrimitive] {
        illustrationsPack?.primitives(forKey: key, category: category) ?? []
    }

    func setLocale(_ newLocale: String) {
        guard supportedLocales.contains(newLocale), newLocale != locale else { return }
        locale = newLocale
        UserDefaults.standard.set(newLocale, forKey: Self.localeDefaultsKey)
        strings = Self.stringsBundle(for: newLocale)
        Task { await loadCurrentLocale() }
    }

    func loadInitial() async {
        guard !isReady && !isLoading else { return }
        await loadCurrentLocale()
    }

    func loadCurrentLocale() async {
        loadGeneration += 1
        let generation = loadGeneration
        let targetLocale = locale
        let features = features
        let needsShared = illustrationsPack == nil || timezoneCoords.isEmpty
        isLoading = true
        strings = Self.stringsBundle(for: targetLocale)

        do {
            let (bundle, shared) = try await Task.detached(priority: .userInitiated) {
                let decoded = try Self.decodeLocaleBundle(targetLocale, features: features)
                let sharedAssets = needsShared ? try Self.decodeSharedAssets() : nil
                return (decoded, sharedAssets)
            }.value

            guard generation == loadGeneration else { return }
            install(bundle)
            if let shared {
                illustrationsPack = shared.illustrations
                timezoneCoords = shared.timezones
            }
            loadError = nil
            isLoading = false
        } catch {
            guard generation == loadGeneration else { return }
            loadError = error.localizedDescription
            isLoading = false
        }
    }

    /// Reloads both the current locale pack and shared illustrations/timezones
    /// (used after installing or resetting an OTA DataPack update).
    func reloadAll() async {
        illustrationsPack = nil
        timezoneCoords = [:]
        await loadCurrentLocale()
    }

    private func install(_ bundle: DecodedLocaleBundle) {
        index = bundle.index
        substancesPack = bundle.substances
        combosPack = bundle.combos
        cardsPack = bundle.cards
        meta = bundle.meta
        effectsPack = bundle.effects
        uiStrings = bundle.uiStrings
    }

    /// Synchronous helper for Swift Testing unit tests.
    func loadSynchronously() {
        strings = Self.stringsBundle(for: locale)
        do {
            let bundle = try Self.decodeLocaleBundle(locale, features: features)
            let shared = try Self.decodeSharedAssets()
            install(bundle)
            illustrationsPack = shared.illustrations
            timezoneCoords = shared.timezones
            loadError = nil
        } catch {
            loadError = error.localizedDescription
        }
    }

    /// UI string from the shared i18n JSON (`ui.json` overlay first so OTA
    /// updates apply immediately, falling back to `Localizable.strings`),
    /// with named `{placeholders}` so translations may reorder arguments.
    func t(_ key: String, _ vars: [String: String] = [:]) -> String {
        _ = locale // Observation: re-render string readers on locale change.
        var text: String
        if let override = uiStrings[key] {
            text = override
        } else {
            text = strings.localizedString(forKey: key, value: nil, table: nil)
            if text == key, strings !== Bundle.main {
                text = Bundle.main.localizedString(forKey: key, value: key, table: nil)
            }
        }
        for (name, value) in vars {
            text = text.replacingOccurrences(of: "{\(name)}", with: value)
        }
        return text
    }

    /// Locale-aware number formatting (web `Intl.NumberFormat`).
    func number(_ value: Double, digits: Int = 0) -> String {
        value.formatted(
            .number
                .precision(.fractionLength(digits))
                .locale(swiftLocale)
        )
    }

    func interaction(a: String, b: String) -> ComboCellSummary? {
        guard let matrix = combosPack?.matrix else { return nil }
        if let cell = matrix[a]?[b] ?? matrix[b]?[a] { return cell }
        let keyA = canonicalKey(a)
        let keyB = canonicalKey(b)
        return matrix[keyA]?[keyB] ?? matrix[keyB]?[keyA]
    }

    func pair(a: String, b: String) -> ComboPair? {
        index.pairByKeys[PackIndex.pairKey(a, b)]
            ?? index.pairByKeys[PackIndex.pairKey(canonicalKey(a), canonicalKey(b))]
    }

    func pair(slugA: String, slugB: String) -> ComboPair? {
        guard let subA = substance(slug: slugA), let subB = substance(slug: slugB) else {
            return pair(a: slugA, b: slugB)
        }
        return pair(a: subA.key, b: subB.key)
    }

    private func canonicalKey(_ keyOrSlug: String) -> String {
        if let match = substance(slug: keyOrSlug) {
            return match.key
        }
        return keyOrSlug
    }

    func comboGroups(for key: String) -> [ComboStatusGroup] {
        ComboGrouping.groups(
            for: key,
            substances: substances,
            matrix: combosPack?.matrix ?? [:],
            pairs: combosPack?.pairs ?? []
        )
    }

    func search(_ query: String) -> [Substance] {
        let trimmed = query.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard !trimmed.isEmpty else { return substances }
        return allSubstances.filter { substance in
            substance.searchTerms.contains { $0.lowercased().contains(trimmed) }
                || substance.key.lowercased().contains(trimmed)
                || substance.slug.lowercased().contains(trimmed)
        }
    }

    private static func stringsBundle(for locale: String) -> Bundle {
        Bundle.main.path(forResource: locale, ofType: "lproj").flatMap(Bundle.init(path:)) ?? .main
    }

    nonisolated static func validateLocaleDirectory(_ directory: URL, locale: String, features: FeatureFlags) throws -> Bool {
        _ = try decodeLocaleBundle(locale, features: features, explicitDirectory: directory)
        return true
    }

    private nonisolated static func decodeLocaleBundle(
        _ locale: String,
        features: FeatureFlags,
        explicitDirectory: URL? = nil
    ) throws -> DecodedLocaleBundle {
        let overlay = explicitDirectory ?? DataPackUpdater.activeOverlayDirectory()
        let allowFallback = explicitDirectory == nil
        var substances: SubstancesPack = try decode("substances", locale: locale, overlay: overlay, allowBundleFallback: allowFallback)
        var combos: CombosPack = try decode("combos", locale: locale, overlay: overlay, allowBundleFallback: allowFallback)
        var cards: CardsPack = try decode("cards", locale: locale, overlay: overlay, allowBundleFallback: allowFallback)
        var effects: EffectsPack = try decode("effects", locale: locale, overlay: overlay, allowBundleFallback: allowFallback)
        let uiMap: [String: String] = (try? decode("ui", locale: locale, overlay: overlay, allowBundleFallback: allowFallback)) ?? [:]
        features.strip(&substances)
        let matrixKeys = Set(substances.substances.map(\.key))
        let allCardKeys = matrixKeys.union((substances.specialSubstances ?? []).map(\.key))
        features.strip(&combos, keys: matrixKeys)
        features.strip(&cards, keys: allCardKeys)
        features.strip(&effects, keys: matrixKeys)
        return DecodedLocaleBundle(
            substances: substances,
            combos: combos,
            cards: cards,
            meta: try decode("meta", locale: locale, overlay: overlay, allowBundleFallback: allowFallback),
            effects: effects,
            uiStrings: uiMap,
            index: PackIndex(
                substances: substances.substances,
                specialSubstances: substances.specialSubstances ?? [],
                pairs: combos.pairs
            )
        )
    }

    private nonisolated static func decodeSharedAssets() throws -> DecodedSharedAssets {
        let overlay = DataPackUpdater.activeOverlayDirectory()
        let illustrations: EffectIllustrationsPack = try decodeRoot("effect-illustrations", overlay: overlay)
        let timezones: [String: [Double]] = try decodeRoot("timezone-coords", overlay: overlay)
        return DecodedSharedAssets(illustrations: illustrations, timezones: timezones)
    }

    private nonisolated static func decode<T: Decodable>(
        _ name: String,
        locale: String,
        overlay: URL? = nil,
        allowBundleFallback: Bool = true
    ) throws -> T {
        if let overlay {
            let overlayFile = overlay.appendingPathComponent("\(locale)/\(name).json")
            if FileManager.default.fileExists(atPath: overlayFile.path) {
                if allowBundleFallback {
                    if let data = try? Data(contentsOf: overlayFile),
                       let decoded = try? JSONDecoder().decode(T.self, from: data) {
                        return decoded
                    }
                } else {
                    let data = try Data(contentsOf: overlayFile)
                    return try JSONDecoder().decode(T.self, from: data)
                }
            } else if !allowBundleFallback {
                throw DataPackError.missingFile("\(locale)/\(name).json")
            }
        }
        let candidates = [
            Bundle.main.bundleURL.appendingPathComponent("DataPack/\(locale)/\(name).json"),
            Bundle.main.url(forResource: name, withExtension: "json", subdirectory: "DataPack/\(locale)"),
            Bundle.main.url(forResource: name, withExtension: "json", subdirectory: "Resources/DataPack/\(locale)"),
        ]
        guard let url = candidates.compactMap({ $0 }).first(where: { FileManager.default.fileExists(atPath: $0.path) }) else {
            throw DataPackError.missingFile("\(locale)/\(name).json")
        }
        let data = try Data(contentsOf: url)
        return try JSONDecoder().decode(T.self, from: data)
    }

    private nonisolated static func decodeRoot<T: Decodable>(_ name: String, overlay: URL? = nil) throws -> T {
        if let overlay {
            let overlayFile = overlay.appendingPathComponent("\(name).json")
            if FileManager.default.fileExists(atPath: overlayFile.path),
               let data = try? Data(contentsOf: overlayFile),
               let decoded = try? JSONDecoder().decode(T.self, from: data) {
                return decoded
            }
        }
        let candidates = [
            Bundle.main.bundleURL.appendingPathComponent("DataPack/\(name).json"),
            Bundle.main.url(forResource: name, withExtension: "json", subdirectory: "DataPack"),
            Bundle.main.url(forResource: name, withExtension: "json", subdirectory: "Resources/DataPack"),
        ]
        guard let url = candidates.compactMap({ $0 }).first(where: { FileManager.default.fileExists(atPath: $0.path) }) else {
            throw DataPackError.missingFile("\(name).json")
        }
        let data = try Data(contentsOf: url)
        return try JSONDecoder().decode(T.self, from: data)
    }
}

enum DataPackError: LocalizedError {
    case missingFile(String)

    var errorDescription: String? {
        switch self {
        case .missingFile(let name):
            "Missing data pack file: \(name)"
        }
    }
}
