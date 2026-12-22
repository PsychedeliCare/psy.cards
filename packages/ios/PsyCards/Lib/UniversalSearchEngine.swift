import Foundation

/// Universal search across substances, 435 combinations, and Wikipedia combo
/// slang names (web `search-palette.ts` parity).
enum UniversalSearchResultKind: Hashable, Sendable {
    case substance(key: String, group: String)
    case combo(aKey: String, bKey: String, aGroup: String, bGroup: String, statusKey: String, icon: String)
}

struct UniversalSearchResult: Identifiable, Hashable, Sendable {
    var id: String
    var title: String
    var subtitle: String?
    var matchedHint: String?
    var isUnreviewed: Bool
    var isSlangMatch: Bool
    var cardKind: String = "substance"
    var kind: UniversalSearchResultKind
}

enum UniversalSearchEngine {
    static let maxResults = 12

    /// Every searchable term, normalised once per locale instead of on each keystroke.
    struct Index: Sendable {
        struct Term: Sendable {
            var text: String
            var norm: String

            init(_ text: String) {
                self.text = text
                norm = UniversalSearchEngine.normalize(text)
            }
        }

        struct SubstanceEntry: Sendable {
            var substance: Substance
            var title: String
            var label: String
            var key: String
            var aliases: [Term]
            var terms: [Term]
            /// Names and aliases, for "lsd + mdma" queries.
            var names: [String]
            var haystack: String
        }

        struct PairEntry: Sendable {
            var pair: ComboPair
            var a: Int
            var b: Int
            var slang: [Term]
            var terms: [Term]
        }

        var substances: [SubstanceEntry] = []
        var pairs: [PairEntry] = []

        init() {}

        init(substances source: [Substance], pairs sourcePairs: [ComboPair]) {
            substances = source.map { sub in
                let title = UniversalSearchEngine.normalize(sub.prettyName)
                let label = UniversalSearchEngine.normalize(sub.label)
                let key = UniversalSearchEngine.normalize(sub.key)
                let aliases = sub.aliases.map(Term.init)
                let terms = sub.searchTerms.map(Term.init)
                return SubstanceEntry(
                    substance: sub, title: title, label: label, key: key, aliases: aliases, terms: terms,
                    names: [title, label, key] + aliases.map(\.norm),
                    haystack: ([title, label, key] + terms.map(\.norm)).joined(separator: " ")
                )
            }
            let position = Dictionary(source.enumerated().map { ($0.element.key, $0.offset) }, uniquingKeysWith: { first, _ in first })
            pairs = sourcePairs.compactMap { pair in
                guard let a = position[pair.a], let b = position[pair.b] else { return nil }
                return PairEntry(
                    pair: pair, a: a, b: b,
                    slang: (pair.slang ?? []).map(Term.init),
                    terms: (pair.searchTerms ?? []).map(Term.init)
                )
            }
        }

        /// Keys of the substances a list filter keeps for `query`.
        func substanceKeys(matching query: String) -> Set<String> {
            let needle = UniversalSearchEngine.normalize(query)
            return Set(substances.lazy.filter { $0.haystack.contains(needle) }.map(\.substance.key))
        }
    }

    static func defaultResults(
        substances: [Substance],
        defaultKeys: [String]
    ) -> [UniversalSearchResult] {
        let byKey = Dictionary(uniqueKeysWithValues: substances.map { ($0.key, $0) })
        let ordered: [Substance] = defaultKeys.compactMap { byKey[$0] }
        let items = ordered.isEmpty ? Array(substances.prefix(11)) : ordered
        return items.map { substanceResult($0, matchedHint: nil) }
    }

    static func search(
        query: String,
        substances: [Substance],
        pairs: [ComboPair],
        defaultKeys: [String]
    ) -> [UniversalSearchResult] {
        search(query: query, index: Index(substances: substances, pairs: pairs), defaultKeys: defaultKeys)
    }

    static func search(query: String, index: Index, defaultKeys: [String]) -> [UniversalSearchResult] {
        let needle = normalize(query)
        guard !needle.isEmpty else {
            return defaultResults(substances: index.substances.map(\.substance), defaultKeys: defaultKeys)
        }
        let tokens = needle.split(separator: " ").map(String.init)
        var scored: [(score: Double, result: UniversalSearchResult)] = []

        // 1. Substances
        for entry in index.substances {
            if let match = scoreSubstance(entry, needle: needle, tokens: tokens) {
                scored.append((match.score, substanceResult(entry.substance, matchedHint: match.hint)))
            }
        }

        // 2. Combos & Wikipedia slang
        for entry in index.pairs {
            let a = index.substances[entry.a], b = index.substances[entry.b]
            guard let match = scorePair(entry, a: a, b: b, needle: needle, tokens: tokens) else { continue }
            let pair = entry.pair
            scored.append((match.score, UniversalSearchResult(
                id: "combo-\(pair.id)",
                title: "\(a.substance.label) + \(b.substance.label)",
                subtitle: match.slangTitle ?? pair.label,
                matchedHint: match.hint,
                isUnreviewed: pair.isUnreviewed || a.substance.isUnreviewed || b.substance.isUnreviewed,
                isSlangMatch: match.isSlangMatch,
                kind: .combo(
                    aKey: a.substance.key,
                    bKey: b.substance.key,
                    aGroup: a.substance.group,
                    bGroup: b.substance.group,
                    statusKey: pair.statusKey,
                    icon: pair.icon
                )
            )))
        }

        scored.sort { lhs, rhs in
            if lhs.score != rhs.score { return lhs.score > rhs.score }
            return lhs.result.title.localizedCaseInsensitiveCompare(rhs.result.title) == .orderedAscending
        }

        var seen = Set<String>()
        var output: [UniversalSearchResult] = []
        for entry in scored where seen.insert(entry.result.id).inserted {
            output.append(entry.result)
            if output.count == maxResults { break }
        }
        return output
    }

    private static func substanceResult(_ sub: Substance, matchedHint: String?) -> UniversalSearchResult {
        UniversalSearchResult(
            id: "sub-\(sub.key)",
            title: sub.prettyName,
            subtitle: sub.listAliases.prefix(3).joined(separator: " · "),
            matchedHint: matchedHint,
            isUnreviewed: sub.isUnreviewed,
            isSlangMatch: false,
            cardKind: sub.resolvedCardKind,
            kind: .substance(key: sub.key, group: sub.group)
        )
    }

    private static func scoreSubstance(
        _ entry: Index.SubstanceEntry,
        needle: String,
        tokens: [String]
    ) -> (score: Double, hint: String?)? {
        let title = entry.title, label = entry.label
        if title == needle || label == needle || entry.key == needle { return (1000, nil) }
        if let alias = entry.aliases.first(where: { $0.norm == needle }) { return (950, alias.text) }
        if title.hasPrefix(needle) || label.hasPrefix(needle) { return (820, nil) }
        if let alias = entry.aliases.first(where: { $0.norm.hasPrefix(needle) }) { return (760, alias.text) }
        if title.contains(needle) || label.contains(needle) { return (680, nil) }
        if let alias = entry.aliases.first(where: { $0.norm.contains(needle) }) { return (640, alias.text) }
        if let term = entry.terms.first(where: { $0.norm.contains(needle) }) {
            return (term.norm == needle ? 620 : 520, term.text)
        }
        if tokens.count > 1, tokens.allSatisfy({ entry.haystack.contains($0) }) { return (480, nil) }
        // Lightweight fuzzy fallback on title and aliases for typos.
        if needle.count >= 3 {
            if isSubsequenceOrClose(needle, in: title) { return (360, nil) }
            if let alias = entry.aliases.first(where: { isSubsequenceOrClose(needle, in: $0.norm) }) {
                return (320, alias.text)
            }
        }
        return nil
    }

    private static func scorePair(
        _ entry: Index.PairEntry,
        a: Index.SubstanceEntry,
        b: Index.SubstanceEntry,
        needle: String,
        tokens: [String]
    ) -> (score: Double, hint: String?, slangTitle: String?, isSlangMatch: Bool)? {
        let primary = entry.pair.primarySlang

        // Exact or prefix match on Wikipedia combo slang (e.g., "Candy flip", "Speedball").
        for term in entry.slang {
            if term.norm == needle { return (980, term.text, term.text, true) }
            if term.norm.hasPrefix(needle) { return (840, term.text, term.text, true) }
            if term.norm.contains(needle) { return (700, term.text, term.text, true) }
        }

        // Combined pair query like "lsd mdma" or "lsd + mdma" or "ketamine alcohol".
        let words = tokens.filter { $0 != "+" && $0 != "&" && $0 != "and" }
        if words.count >= 2 {
            func matches(_ side: Index.SubstanceEntry, _ word: String) -> Bool {
                side.names.contains { $0.contains(word) }
            }
            if (matches(a, words[0]) && matches(b, words[1])) || (matches(b, words[0]) && matches(a, words[1])) {
                return (860, primary, primary, false)
            }
        }

        // Extra pair searchTerms (combination keys & source terms).
        for term in entry.terms {
            let isSlang = entry.slang.contains { $0.text == term.text }
            if term.norm == needle { return (720, term.text, primary, isSlang) }
            if needle.count >= 4 && term.norm.contains(needle) { return (500, term.text, primary, isSlang) }
        }

        // Fuzzy slang match for 4+ char queries (e.g., "candyflip" matching "Candy flip").
        if needle.count >= 4 {
            let compactNeedle = needle.replacingOccurrences(of: " ", with: "")
            for term in entry.slang {
                let compact = term.norm.replacingOccurrences(of: " ", with: "")
                if compact == compactNeedle { return (940, term.text, term.text, true) }
                if compact.contains(compactNeedle) { return (660, term.text, term.text, true) }
            }
        }
        return nil
    }

    fileprivate static func normalize(_ text: String) -> String {
        text.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: .current)
            .replacingOccurrences(of: "-", with: " ")
            .replacingOccurrences(of: "/", with: " ")
            .trimmingCharacters(in: .whitespacesAndNewlines)
    }

    private static func isSubsequenceOrClose(_ needle: String, in candidate: String) -> Bool {
        guard abs(needle.count - candidate.count) <= 3 || candidate.count > needle.count else { return false }
        var idx = needle.startIndex
        for ch in candidate where idx < needle.endIndex {
            if ch == needle[idx] {
                idx = needle.index(after: idx)
            }
        }
        return idx == needle.endIndex && Double(needle.count) / Double(max(candidate.count, 1)) >= 0.55
    }
}
