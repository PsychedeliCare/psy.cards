import Foundation
import Observation
import SwiftUI

private struct DecodedLocaleBundle: Sendable {
    var substances: SubstancesPack
    var combos: CombosPack
    var cards: CardsPack
    var meta: MetaPack
    var effects: EffectsPack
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
    private(set) var isLoading = false
    private(set) var loadError: String?

    /// The selected locale's `.lproj`, so UI strings follow the in-app
    /// language picker rather than only the system language.
    private var strings: Bundle = .main
    private var loadGeneration = 0

    let supportedLocales = ["en", "fr", "de", "it"]

    /// Visible categories on the Drug Wheel (excludes `antidepressant`).
    static let visibleGroupOrder = [
        "stimulant", "empathogen", "psychedelic", "dissociative",
        "depressant", "opioid", "cannabinoid",
    ]

    /// All 8 browse categories (7 Drug Wheel + `antidepressant` medications).
    static let allBrowseGroupOrder = visibleGroupOrder + ["antidepressant"]

    init(locale: String? = nil, preloadSynchronously: Bool = false) {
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
    var visibleSubstances: [Substance] {
        substances.filter { $0.group != "antidepressant" }
    }

    /// Substances shown across Categories & List browse views (all 8 categories including `antidepressant`).
    var browseSubstances: [Substance] {
        let allowed = Set(Self.allBrowseGroupOrder)
        return substances.filter { allowed.contains($0.group) }
    }

    var unreviewedVisibleCount: Int {
        visibleSubstances.count(where: \.isUnreviewed)
    }

    var unreviewedBrowseCount: Int {
        browseSubstances.count(where: \.isUnreviewed)
    }

    var groups: [String] {
        substancesPack?.groups ?? []
    }

    var visibleGroups: [String] {
        let available = Set(visibleSubstances.map(\.group))
        return Self.visibleGroupOrder.filter { available.contains($0) }
    }

    var browseGroups: [String] {
        let available = Set(browseSubstances.map(\.group))
        return Self.allBrowseGroupOrder.filter { available.contains($0) }
    }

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
        allSubstances.first { $0.key == key }
    }

    func substance(slug: String) -> Substance? {
        let lower = slug.lowercased()
        return allSubstances.first { $0.slug.lowercased() == lower || $0.key.lowercased() == lower }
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
        let needsShared = illustrationsPack == nil || timezoneCoords.isEmpty
        isLoading = true
        strings = Self.stringsBundle(for: targetLocale)

        do {
            let (bundle, shared) = try await Task.detached(priority: .userInitiated) {
                let decoded = try Self.decodeLocaleBundle(targetLocale)
                let sharedAssets = needsShared ? try Self.decodeSharedAssets() : nil
                return (decoded, sharedAssets)
            }.value

            guard generation == loadGeneration else { return }
            substancesPack = bundle.substances
            combosPack = bundle.combos
            cardsPack = bundle.cards
            meta = bundle.meta
            effectsPack = bundle.effects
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

    /// Synchronous helper for Swift Testing unit tests.
    func loadSynchronously() {
        strings = Self.stringsBundle(for: locale)
        do {
            let bundle = try Self.decodeLocaleBundle(locale)
            let shared = try Self.decodeSharedAssets()
            substancesPack = bundle.substances
            combosPack = bundle.combos
            cardsPack = bundle.cards
            meta = bundle.meta
            effectsPack = bundle.effects
            illustrationsPack = shared.illustrations
            timezoneCoords = shared.timezones
            loadError = nil
        } catch {
            loadError = error.localizedDescription
        }
    }

    /// UI string from the shared i18n JSON (generated into `Localizable.strings`),
    /// with named `{placeholders}` so translations may reorder arguments.
    func t(_ key: String, _ vars: [String: String] = [:]) -> String {
        _ = locale // Observation: re-render string readers on locale change.
        var text = strings.localizedString(forKey: key, value: nil, table: nil)
        if text == key, strings !== Bundle.main {
            text = Bundle.main.localizedString(forKey: key, value: key, table: nil)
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
        let keyA = canonicalKey(a)
        let keyB = canonicalKey(b)
        return combosPack?.matrix[keyA]?[keyB] ?? combosPack?.matrix[keyB]?[keyA]
    }

    func pair(a: String, b: String) -> ComboPair? {
        let keyA = canonicalKey(a)
        let keyB = canonicalKey(b)
        return combosPack?.pairs.first { pair in
            (pair.a == keyA && pair.b == keyB) || (pair.a == keyB && pair.b == keyA)
        }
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

    private nonisolated static func decodeLocaleBundle(_ locale: String) throws -> DecodedLocaleBundle {
        try DecodedLocaleBundle(
            substances: decode("substances", locale: locale),
            combos: decode("combos", locale: locale),
            cards: decode("cards", locale: locale),
            meta: decode("meta", locale: locale),
            effects: decode("effects", locale: locale)
        )
    }

    private nonisolated static func decodeSharedAssets() throws -> DecodedSharedAssets {
        let illustrations: EffectIllustrationsPack = try decodeRoot("effect-illustrations")
        let timezones: [String: [Double]] = try decodeRoot("timezone-coords")
        return DecodedSharedAssets(illustrations: illustrations, timezones: timezones)
    }

    private nonisolated static func decode<T: Decodable>(_ name: String, locale: String) throws -> T {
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

    private nonisolated static func decodeRoot<T: Decodable>(_ name: String) throws -> T {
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
