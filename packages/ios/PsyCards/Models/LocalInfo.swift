import Foundation
import Observation

/// Country-specific card data (`DataPack/local.json`, web
/// `data/local-info.ts`): legal status per substance, emergency numbers and
/// harm reduction organisations.
struct LocalInfoPack: Decodable, Sendable {
    var countries: [String: CountryInfo]
}

struct CountryInfo: Decodable, Hashable, Sendable, Identifiable {
    var country: String
    var name: String
    var asOf: String
    var summary: String?
    var emergency: Emergency
    var callingForHelp: String?
    var drugChecking: String?
    var substances: [String: LegalEntry]
    var organisations: [Organisation]
    var market: LocalMarket?
    var advocacy: [AdvocacyOrganisation]?

    var id: String { country }

    struct Emergency: Decodable, Hashable, Sendable {
        /// The number to call for an overdose (ambulance, else general).
        var number: String
        var general: String?
        var poison: Poison?
        var poisonNote: String?
    }

    struct Poison: Decodable, Hashable, Sendable {
        var name: String
        var phone: String
    }
}

enum LegalStatus: String, Decodable, Sendable, CaseIterable {
    case legal, medical, decriminalised, grey, illegal, unknown

    init(from decoder: Decoder) throws {
        let raw = try decoder.singleValueContainer().decode(String.self)
        self = LegalStatus(rawValue: raw) ?? .unknown
    }
}

struct LegalEntry: Decodable, Hashable, Sendable {
    var status: LegalStatus
    var note: String?
    var confidence: String?
    var sources: [LegalSource]
}

struct LegalSource: Decodable, Hashable, Sendable, Identifiable {
    var title: String
    var url: String?

    var id: String { title + (url ?? "") }
    var link: URL? { url.flatMap(URL.init(string:)) }
}

struct Organisation: Decodable, Hashable, Sendable, Identifiable {
    var id: String
    var name: String
    var city: String?
    var scope: String
    var services: [String]
    var url: String?
    var phone: String?
    var substances: [String]
    var featured: Bool
    var description: [String: String]
    var knowdrugs: [String: String]? = nil

    var link: URL? { url.flatMap(URL.init(string:)) }

    /// Priority score matching web `local-info.ts`: featured*4 + (national?2:online?1:0).
    var rankScore: Int {
        (featured ? 4 : 0) + (scope == "national" ? 2 : scope == "online" ? 1 : 0)
    }

    func description(locale: String) -> String? {
        description[locale] ?? description["en"]
    }

    func knowdrugsLink(locale: String) -> URL? {
        (knowdrugs?[locale] ?? knowdrugs?["en"]).flatMap(URL.init(string:))
    }
}

struct LocalMarket: Decodable, Hashable, Sendable {
    var currency: String
    var items: [LocalPriceItem]
}

struct LocalPriceItem: Decodable, Hashable, Sendable, Identifiable {
    var substance: String
    var product: String
    var productKey: String
    var unit: String
    var price: MarketStats?
    var purity: PurityStats?
    var year: Int
    var sourceTitle: String
    var sourceUrl: String

    var id: String { "\(substance)-\(productKey)-\(year)-\(sourceTitle)" }
}

struct MarketStats: Decodable, Hashable, Sendable {
    var min: Double?
    var max: Double?
    var mean: Double?
    var median: Double?
    var mode: Double?
    var typical: Double?
    var iqrLow: Double?
    var iqrHigh: Double?
}

struct PurityStats: Decodable, Hashable, Sendable {
    var min: Double?
    var max: Double?
    var mean: Double?
    var median: Double?
    var mode: Double?
    var typical: Double?
    var iqrLow: Double?
    var iqrHigh: Double?
    var unit: String
    var n: Int?
    var expressedAs: String?
}

struct AdvocacyOrganisation: Decodable, Hashable, Sendable, Identifiable {
    var id: String
    var name: String
    var country: String
    var url: String
    var focus: [String]
    var description: [String: String]

    var link: URL? { URL(string: url) }

    func description(locale: String) -> String? {
        description[locale] ?? description["en"]
    }
}

/// The person's country (web `scripts/local-info.ts`): chosen in Settings
/// or from a card, otherwise the device region. Stays on the device.
@Observable
@MainActor
final class LocalInfoStore {
    private(set) var countries: [String: CountryInfo] = [:]
    private(set) var code: String?
    /// Whether the person picked the country (vs. the device region).
    private(set) var isChosen = false
    private(set) var isLoaded = false

    private let defaults: UserDefaults
    private let features: FeatureFlags
    private static let storageKey = "psy.cards:country"
    private static let maxOrganisations = 3

    init(defaults: UserDefaults = .standard, countries: [String: CountryInfo]? = nil, features: FeatureFlags = .current) {
        self.defaults = defaults
        self.features = features
        if let countries {
            applyLoadedCountries(countries)
        }
    }

    func loadIfNeeded() async {
        guard !isLoaded else { return }
        await reload()
    }

    func reload() async {
        let decoded = await Task.detached(priority: .userInitiated) {
            (try? Self.decodeFromBundle())?.countries ?? [:]
        }.value
        applyLoadedCountries(decoded)
    }

    /// Synchronous helper for unit tests.
    func loadSynchronously() {
        let decoded = (try? Self.decodeFromBundle())?.countries ?? [:]
        applyLoadedCountries(decoded)
    }

    private func applyLoadedCountries(_ loaded: [String: CountryInfo]) {
        var loaded = loaded
        features.strip(&loaded)
        countries = loaded
        isLoaded = true
        if let saved = defaults.string(forKey: Self.storageKey), countries[saved] != nil {
            code = saved
            isChosen = true
        } else if let region = Locale.current.region?.identifier, countries[region] != nil {
            code = region
            isChosen = false
        } else {
            code = nil
            isChosen = false
        }
    }

    var current: CountryInfo? { code.flatMap { countries[$0] } }

    /// Overdose number: the country's ambulance number, else 112.
    var emergencyNumber: String { current?.emergency.number ?? "112" }

    /// Card texts are written with 112: shows the number that works here.
    func withLocalNumber(_ text: String) -> String {
        emergencyNumber == "112" ? text : text.replacingOccurrences(of: "112", with: emergencyNumber)
    }

    func setCountry(_ newCode: String?) {
        code = newCode.flatMap { countries[$0] == nil ? nil : $0 }
        isChosen = code != nil
        if let code {
            defaults.set(code, forKey: Self.storageKey)
        } else {
            defaults.removeObject(forKey: Self.storageKey)
        }
    }

    func name(of code: String, locale: Locale) -> String {
        locale.localizedString(forRegionCode: code).flatMap { $0 == code ? nil : $0 }
            ?? countries[code]?.name
            ?? code
    }

    func sortedCodes(locale: Locale) -> [String] {
        countries.keys.sorted {
            name(of: $0, locale: locale).compare(name(of: $1, locale: locale), locale: locale) == .orderedAscending
        }
    }

    /// All matching services (excluding poison centres), ranked with
    /// substance-specific entries first (web `orderedOrganisations`).
    func allOrganisations(for key: String) -> [Organisation] {
        guard let current else { return [] }
        let shown = current.organisations.filter { !$0.services.contains("poison-centre") }
        let specific = Self.rank(shown.filter { $0.substances.contains(key) })
        let general = Self.rank(shown.filter { $0.substances.contains("all") })
        var picked: [Organisation] = []
        for org in specific + general where !picked.contains(org) {
            picked.append(org)
        }
        return picked
    }

    /// Substance-specific services first, then general ones (not poison
    /// centres, which the emergency tile already shows), ranked by
    /// `featured*4 + (national?2:online?1:0)` matching web `local-info.ts`.
    func organisations(for key: String, limit: Int? = nil) -> [Organisation] {
        let cap = limit ?? Self.maxOrganisations
        return Array(allOrganisations(for: key).prefix(cap))
    }

    static func rank(_ orgs: [Organisation]) -> [Organisation] {
        orgs.enumerated()
            .sorted { lhs, rhs in
                if lhs.element.rankScore != rhs.element.rankScore {
                    return lhs.element.rankScore > rhs.element.rankScore
                }
                return lhs.offset < rhs.offset
            }
            .map(\.element)
    }

    static func flag(_ code: String) -> String {
        code.uppercased().unicodeScalars
            .compactMap { UnicodeScalar(0x1F1E6 + $0.value - 65) }
            .map { String($0) }
            .joined()
    }

    static func telURL(_ number: String) -> URL? {
        URL(string: "tel:\(number.filter { $0.isNumber || $0 == "+" })")
    }

    private nonisolated static func decodeFromBundle() throws -> LocalInfoPack {
        if let overlay = DataPackUpdater.activeOverlayDirectory() {
            let overlayFile = overlay.appendingPathComponent("local.json")
            if FileManager.default.fileExists(atPath: overlayFile.path),
               let data = try? Data(contentsOf: overlayFile),
               let decoded = try? JSONDecoder().decode(LocalInfoPack.self, from: data) {
                return decoded
            }
        }
        let candidates = [
            Bundle.main.bundleURL.appendingPathComponent("DataPack/local.json"),
            Bundle.main.url(forResource: "local", withExtension: "json", subdirectory: "DataPack"),
            Bundle.main.url(forResource: "local", withExtension: "json", subdirectory: "Resources/DataPack"),
        ]
        guard let url = candidates.compactMap({ $0 }).first(where: { FileManager.default.fileExists(atPath: $0.path) }) else {
            throw DataPackError.missingFile("local.json")
        }
        return try JSONDecoder().decode(LocalInfoPack.self, from: Data(contentsOf: url))
    }
}
