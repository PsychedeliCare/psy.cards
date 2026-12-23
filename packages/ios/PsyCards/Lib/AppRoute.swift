import Foundation

/// The 13 Level-1 detail cards for a substance, matching web `lib/card-routes.ts`.
enum CardDetailRoute: String, Hashable, Identifiable, CaseIterable, Sendable {
    case about
    case body
    case doses
    case ld50
    case spacing
    case timeline
    case effects
    case prepare
    case combinations
    case dependence
    case help
    case emergency
    case legal

    var id: String { rawValue }
}

/// Active detail presentation state for a substance card (optional Level-2 effect).
struct CardDetailPresentation: Identifiable, Hashable, Sendable {
    var detail: CardDetailRoute
    var initialEffectId: String? = nil

    var id: String {
        if let initialEffectId {
            return "\(detail.rawValue):\(initialEffectId)"
        }
        return detail.rawValue
    }
}

/// Parsed deep link mirroring `packages/web/src/lib/card-routes.ts` and
/// `psycards://[locale/][card/]<route>`.
enum AppDeepLink: Equatable, Sendable {
    case combos
    case wheel
    case comboPair(slugA: String, slugB: String)
    case substance(slug: String, side: CardSide = .front, detail: CardDetailRoute?, effectId: String?)

    struct Parsed: Equatable, Sendable {
        var locale: String?
        var target: AppDeepLink
    }

    private static let supportedLocales: Set<String> = ["en", "fr", "de", "it", "es", "pt", "pl", "ga"]
    private static let reservedSegments: Set<String> = [
        "_astro", "about", "admin", "assets", "cache", "combo-data",
        "data", "fontshare", "guides", "improvements", "logo",
        "preview", "print", "print-cards", "sources",
    ]

    static func parse(_ url: URL) -> Parsed? {
        var segments: [String] = []
        if let scheme = url.scheme?.lowercased(), scheme == "psycards" {
            if let host = url.host(), !host.isEmpty {
                segments.append(host)
            }
        }
        segments.append(contentsOf: url.pathComponents.filter { $0 != "/" && !$0.isEmpty })
        guard !segments.isEmpty else { return nil }

        var idx = 0
        var locale: String? = nil
        if supportedLocales.contains(segments[idx].lowercased()) {
            locale = segments[idx].lowercased()
            idx += 1
        }
        if idx < segments.count, segments[idx].lowercased() == "card" {
            idx += 1
        }

        let rest = Array(segments[idx...])
        guard let first = rest.first?.lowercased(), !first.isEmpty else { return nil }

        if first == "combos" {
            return Parsed(locale: locale, target: .combos)
        }
        if first == "wheel" {
            return Parsed(locale: locale, target: .wheel)
        }
        if reservedSegments.contains(first) {
            return nil
        }

        // Combo pair slug: `<slugA>~<slugB>`
        if first.contains("~") {
            let parts = first.split(separator: "~", maxSplits: 1).map(String.init)
            if parts.count == 2, !parts[0].isEmpty, !parts[1].isEmpty {
                return Parsed(locale: locale, target: .comboPair(slugA: parts[0], slugB: parts[1]))
            }
            return nil
        }

        guard rest.count <= 3 else { return nil }
        if rest.count == 1 {
            return Parsed(locale: locale, target: .substance(slug: first, detail: nil, effectId: nil))
        }

        let subSegment = rest[1].lowercased()
        if subSegment == "safety" || subSegment == "back" {
            return Parsed(locale: locale, target: .substance(slug: first, side: .back, detail: nil, effectId: nil))
        }

        guard let detail = CardDetailRoute(rawValue: subSegment) else {
            return Parsed(locale: locale, target: .substance(slug: first, detail: nil, effectId: nil))
        }

        if rest.count == 2 {
            return Parsed(locale: locale, target: .substance(slug: first, detail: detail, effectId: nil))
        }

        guard detail == .effects else {
            return Parsed(locale: locale, target: .substance(slug: first, detail: detail, effectId: nil))
        }
        let effectId = rest[2].lowercased()
        return Parsed(locale: locale, target: .substance(slug: first, detail: .effects, effectId: effectId))
    }
}
