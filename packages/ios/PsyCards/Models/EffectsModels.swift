import Foundation

/// `{locale}/effects.json`: localized Subjective Experience catalog (147 effects)
/// with cross-referenced substances and illustration keys.
struct EffectsPack: Codable, Sendable {
    var locale: String
    var categoryOrder: [String]
    var effects: [String: SubjectiveEffect]
}

struct SubjectiveEffect: Codable, Hashable, Sendable, Identifiable {
    var id: String
    var pwKey: String
    var name: String
    var description: String
    var category: String
    var url: String
    var dosewikiUrl: String?
    var illustrationKey: String
    var substances: [EffectSubstanceRef]

    var link: URL? { URL(string: url) }
    var dosewikiLink: URL? { dosewikiUrl.flatMap(URL.init(string:)) }

    /// Multi-paragraph description split on blank lines.
    var paragraphs: [String] {
        description
            .components(separatedBy: "\n\n")
            .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
            .filter { !$0.isEmpty }
    }
}

struct EffectSubstanceRef: Codable, Hashable, Sendable, Identifiable {
    var key: String
    var slug: String
    var label: String
    var group: String

    var id: String { key }
}

// MARK: - Effect illustrations (`effect-illustrations.json`)

struct EffectIllustrationsPack: Codable, Sendable {
    var viewBox: [Double]
    var categoryFallback: [String: String]
    var illustrations: [String: [IllustrationPrimitive]]

    var width: Double { viewBox.count >= 1 ? viewBox[0] : 280 }
    var height: Double { viewBox.count >= 2 ? viewBox[1] : 112 }

    func primitives(forKey key: String?, category: String) -> [IllustrationPrimitive] {
        if let key, let match = illustrations[key] {
            return match
        }
        if let fallbackKey = categoryFallback[category], let fallback = illustrations[fallbackKey] {
            return fallback
        }
        return illustrations["geometry"] ?? []
    }
}

enum IllustrationRole: String, Codable, Hashable, Sendable {
    case line
    case accent
    case ghost
    case dot
}

struct IllustrationRotation: Codable, Hashable, Sendable {
    var angle: Double
    var cx: Double
    var cy: Double
}

struct IllustrationPrimitive: Codable, Hashable, Sendable {
    var type: String
    var role: IllustrationRole
    var cx: Double?
    var cy: Double?
    var r: Double?
    var rx: Double?
    var ry: Double?
    var x: Double?
    var y: Double?
    var width: Double?
    var height: Double?
    var x1: Double?
    var y1: Double?
    var x2: Double?
    var y2: Double?
    var points: [[Double]]?
    var d: String?
    var rotate: IllustrationRotation?
    var dash: [Double]?
}
