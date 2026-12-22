import SwiftUI

/// A module that can be left out of a build, because App Review might object
/// to it. Emergency actions, risks, dangerous combinations, emergency numbers
/// and help services are deliberately not listed: they always ship.
///
/// The guideline numbers are where to start reading, not legal advice:
/// https://developer.apple.com/app-store/review/guidelines/
enum AppFeature: String, CaseIterable, Sendable {
    /// Dose charts, amounts and dose advice (1.4.2, 1.4.3).
    case doseAmounts
    /// Doses and blood alcohol computed from sex and weight, and the body
    /// profile behind them (1.4.2 dosage calculators, 5.1.3 health data).
    case personalDose
    /// Lethal-to-usual dose ratios and their comparison chart (1.4.1).
    case lethalDose
    /// The "cart": street prices and purity per country (1.4.3).
    case streetPrices
    /// Links to trip reports, and to dose.wiki, which hosts them (1.4.3).
    case tripReports
    /// Links to PiHKAL and TiHKAL, which describe syntheses (1.4.3).
    case synthesisBooks
    /// The illustrated catalogue of subjective effects (1.4.3).
    case subjectiveEffects
    /// Reagent colour reactions and test strips (1.4.1).
    case reagentTests
    /// Nicknames of combinations, such as "candy flip" (1.4.3).
    case comboNicknames
    /// Substances and combinations awaiting peer review (1.4.1).
    case unreviewedContent

    /// Modules that make no sense without another one.
    var requires: AppFeature? {
        self == .personalDose ? .doseAmounts : nil
    }
}

/// Which modules this build contains. Decided at build time by the
/// `PSY_DISABLED_FEATURES` build setting (see `project.yml`), never remotely
/// and never by a hidden switch: guideline 2.5.19 forbids dormant features
/// that App Review can't see.
struct FeatureFlags: Equatable, Sendable {
    static let infoKey = "PsyDisabledFeatures"
    static let debugKey = "psy.cards:disabledFeatures"

    private let disabled: Set<AppFeature>

    init(disabled: Set<AppFeature> = []) {
        self.disabled = disabled
    }

    /// Feature names separated by spaces or commas. `unknown` collects typos,
    /// which would otherwise silently ship the module.
    init(list: String, unknown: ((String) -> Void)? = nil) {
        var disabled: Set<AppFeature> = []
        for name in list.split(whereSeparator: { $0 == " " || $0 == "," || $0.isNewline }) {
            if let feature = AppFeature(rawValue: String(name)) {
                disabled.insert(feature)
            } else {
                unknown?(String(name))
            }
        }
        self.disabled = disabled
    }

    func isEnabled(_ feature: AppFeature) -> Bool {
        guard !disabled.contains(feature) else { return false }
        return feature.requires.map(isEnabled) ?? true
    }

    static let current: FeatureFlags = {
        var list = Bundle.main.object(forInfoDictionaryKey: infoKey) as? String ?? ""
        #if DEBUG
        // `-psy.cards:disabledFeatures "streetPrices personalDose"` as a launch argument.
        if let override = UserDefaults.standard.string(forKey: debugKey) { list = override }
        #endif
        return FeatureFlags(list: list) { name in
            assertionFailure("Unknown feature in PSY_DISABLED_FEATURES: \(name)")
        }
    }()
}

extension EnvironmentValues {
    @Entry var features: FeatureFlags = .current
}

extension CardDetailRoute {
    /// Detail cards of a disabled module can't be reached, deep links included.
    func isAvailable(_ features: FeatureFlags) -> Bool {
        switch self {
        case .body: features.isEnabled(.personalDose)
        case .doses: features.isEnabled(.doseAmounts)
        case .ld50: features.isEnabled(.lethalDose)
        default: true
        }
    }
}

// MARK: - Removing disabled modules from the data pack

/// Disabled content is dropped once, when the pack is decoded, so no list,
/// card, search result or deep link can show it by accident.
extension FeatureFlags {
    func strip(_ pack: inout SubstancesPack) {
        if !isEnabled(.unreviewedContent) {
            pack.substances.removeAll(where: \.isUnreviewed)
            pack.specialSubstances?.removeAll(where: \.isUnreviewed)
        }
        if !isEnabled(.doseAmounts) {
            for index in pack.substances.indices {
                pack.substances[index].dose = nil
                pack.substances[index].doseNote = nil
                pack.substances[index].listMeta.commonDose = nil
            }
            if var special = pack.specialSubstances {
                for index in special.indices {
                    special[index].dose = nil
                    special[index].doseNote = nil
                    special[index].listMeta.commonDose = nil
                }
                pack.specialSubstances = special
            }
        }
    }

    /// `keys`: the substances left after `strip(_: SubstancesPack)`.
    func strip(_ pack: inout CombosPack, keys: Set<String>) {
        if !isEnabled(.unreviewedContent) {
            pack.columns.removeAll { !keys.contains($0.key) }
            pack.pairs.removeAll { !keys.contains($0.a) || !keys.contains($0.b) || $0.isUnreviewed }
            pack.matrix = pack.matrix
                .filter { keys.contains($0.key) }
                .mapValues { row in row.filter { keys.contains($0.key) && !$0.value.isUnreviewed } }
        }
        if !isEnabled(.comboNicknames) {
            for index in pack.pairs.indices {
                let nicknames = Set((pack.pairs[index].slang ?? []) + [pack.pairs[index].primarySlang].compactMap { $0 })
                pack.pairs[index].searchTerms?.removeAll { nicknames.contains($0) }
                pack.pairs[index].primarySlang = nil
                pack.pairs[index].slang = nil
            }
        }
    }

    func strip(_ pack: inout CardsPack, keys: Set<String>) {
        if !isEnabled(.unreviewedContent) {
            pack.cards = pack.cards.filter { keys.contains($0.key) }
        }
        if !isEnabled(.doseAmounts) { pack.mushroomStrains = nil }
        if !isEnabled(.lethalDose) { pack.gable = [] }
        pack.cards = pack.cards.mapValues { stripped($0, keys: keys) }
    }

    func strip(_ pack: inout EffectsPack, keys: Set<String>) {
        if !isEnabled(.subjectiveEffects) {
            pack.effects = [:]
            return
        }
        for id in pack.effects.keys {
            if !isEnabled(.unreviewedContent) {
                pack.effects[id]?.substances.removeAll { !keys.contains($0.key) }
            }
            if !isEnabled(.tripReports) { pack.effects[id]?.dosewikiUrl = nil }
        }
    }

    func strip(_ countries: inout [String: CountryInfo]) {
        guard !isEnabled(.streetPrices) else { return }
        for code in countries.keys { countries[code]?.market = nil }
    }

    private func stripped(_ source: SubstanceCardData, keys: Set<String>) -> SubstanceCardData {
        var card = source
        if !isEnabled(.unreviewedContent) {
            card.avoid.removeAll { !keys.contains($0.key) }
            card.caution?.removeAll { !keys.contains($0.key) }
        }
        if !isEnabled(.doseAmounts) {
            card.primary = nil
            card.otherRoutes = []
            card.referenceName = nil
            card.doseNote = nil
            card.content.dose = nil
            card.details.doseCharts = []
            card.details.doseNote = nil
        }
        if !isEnabled(.personalDose) { card.personal = nil }
        if !isEnabled(.lethalDose) {
            card.margin = nil
            card.marginDanger = false
            card.content.marginNote = nil
        }
        if !isEnabled(.tripReports) {
            card.details.links.experiences = nil
            card.details.dosewikiUrl = nil
            card.details.dosewikiArticleUrl = nil
            card.details.dosewikiReagentsUrl = nil
            card.details.dosewikiEffectsUrl = nil
        }
        if !isEnabled(.synthesisBooks) {
            card.details.links.pihkal = nil
            card.details.links.tihkal = nil
        }
        if !isEnabled(.subjectiveEffects) {
            card.details.pwEffects = []
            card.details.dosewikiEffectsUrl = nil
        }
        if !isEnabled(.reagentTests) {
            card.reagents = nil
            card.details.dosewikiReagentsUrl = nil
        }
        return card
    }
}
