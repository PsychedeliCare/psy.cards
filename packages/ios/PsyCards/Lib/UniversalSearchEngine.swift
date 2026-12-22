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
        let trimmed = query.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else {
            return defaultResults(substances: substances, defaultKeys: defaultKeys)
        }
        let needle = normalize(trimmed)
        let tokens = needle.split(separator: " ").map(String.init)
        let byKey = Dictionary(uniqueKeysWithValues: substances.map { ($0.key, $0) })

        var scored: [(score: Double, result: UniversalSearchResult)] = []

        // 1. Substances
        for sub in substances {
            if let match = scoreSubstance(sub, needle: needle, tokens: tokens) {
                scored.append((match.score, substanceResult(sub, matchedHint: match.hint)))
            }
        }

        // 2. Combos & Wikipedia slang
        for pair in pairs {
            guard let subA = byKey[pair.a], let subB = byKey[pair.b] else { continue }
            if let match = scorePair(pair, subA: subA, subB: subB, needle: needle, tokens: tokens) {
                let title = "\(subA.label) + \(subB.label)"
                let result = UniversalSearchResult(
                    id: "combo-\(pair.id)",
                    title: title,
                    subtitle: match.slangTitle ?? pair.label,
                    matchedHint: match.hint,
                    isUnreviewed: pair.isUnreviewed || subA.isUnreviewed || subB.isUnreviewed,
                    isSlangMatch: match.isSlangMatch,
                    kind: .combo(
                        aKey: subA.key,
                        bKey: subB.key,
                        aGroup: subA.group,
                        bGroup: subB.group,
                        statusKey: pair.statusKey,
                        icon: pair.icon
                    )
                )
                scored.append((match.score, result))
            }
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
        _ sub: Substance,
        needle: String,
        tokens: [String]
    ) -> (score: Double, hint: String?)? {
        let titleNorm = normalize(sub.prettyName)
        let labelNorm = normalize(sub.label)
        let keyNorm = normalize(sub.key)

        if titleNorm == needle || labelNorm == needle || keyNorm == needle {
            return (1000, nil)
        }
        for alias in sub.aliases where normalize(alias) == needle {
            return (950, alias)
        }
        if titleNorm.hasPrefix(needle) || labelNorm.hasPrefix(needle) {
            return (820, nil)
        }
        for alias in sub.aliases where normalize(alias).hasPrefix(needle) {
            return (760, alias)
        }
        if titleNorm.contains(needle) || labelNorm.contains(needle) {
            return (680, nil)
        }
        for alias in sub.aliases where normalize(alias).contains(needle) {
            return (640, alias)
        }
        for term in sub.searchTerms {
            let norm = normalize(term)
            if norm == needle { return (620, term) }
            if norm.contains(needle) { return (520, term) }
        }
        if tokens.count > 1 {
            let haystack = ([titleNorm, labelNorm, keyNorm] + sub.searchTerms.map(normalize)).joined(separator: " ")
            if tokens.allSatisfy({ haystack.contains($0) }) {
                return (480, nil)
            }
        }
        // Lightweight fuzzy fallback on title and aliases for typos.
        if needle.count >= 3 {
            if isSubsequenceOrClose(needle, in: titleNorm) {
                return (360, nil)
            }
            for alias in sub.aliases where isSubsequenceOrClose(needle, in: normalize(alias)) {
                return (320, alias)
            }
        }
        return nil
    }

    private static func scorePair(
        _ pair: ComboPair,
        subA: Substance,
        subB: Substance,
        needle: String,
        tokens: [String]
    ) -> (score: Double, hint: String?, slangTitle: String?, isSlangMatch: Bool)? {
        let slangTerms = pair.slang ?? []
        let primary = pair.primarySlang

        // Exact or prefix match on Wikipedia combo slang (e.g., "Candy flip", "Speedball").
        for term in slangTerms {
            let norm = normalize(term)
            if norm == needle {
                return (980, term, term, true)
            }
            if norm.hasPrefix(needle) {
                return (840, term, term, true)
            }
            if norm.contains(needle) {
                return (700, term, term, true)
            }
        }

        // Combined pair query like "lsd mdma" or "lsd + mdma" or "ketamine alcohol".
        let aTerms = ([subA.prettyName, subA.label, subA.key] + subA.aliases).map(normalize)
        let bTerms = ([subB.prettyName, subB.label, subB.key] + subB.aliases).map(normalize)
        let cleanTokens = tokens.filter { $0 != "+" && $0 != "&" && $0 != "and" }
        if cleanTokens.count >= 2 {
            let aMatched = cleanTokens.contains { tok in aTerms.contains { $0.contains(tok) } }
            let bMatched = cleanTokens.contains { tok in bTerms.contains { $0.contains(tok) } }
            if aMatched && bMatched {
                // Ensure both sides matched distinct tokens when possible.
                let firstMatchesA = aTerms.contains { $0.contains(cleanTokens[0]) }
                let secondMatchesB = bTerms.contains { $0.contains(cleanTokens[1]) }
                let firstMatchesB = bTerms.contains { $0.contains(cleanTokens[0]) }
                let secondMatchesA = aTerms.contains { $0.contains(cleanTokens[1]) }
                if (firstMatchesA && secondMatchesB) || (firstMatchesB && secondMatchesA) {
                    return (860, primary, primary, false)
                }
            }
        }

        // Extra pair searchTerms (combination keys & source terms).
        for term in pair.searchTerms ?? [] {
            let norm = normalize(term)
            if norm == needle {
                return (720, term, primary, slangTerms.contains(term))
            }
            if needle.count >= 4 && norm.contains(needle) {
                return (500, term, primary, slangTerms.contains(term))
            }
        }

        // Fuzzy slang match for 4+ char queries (e.g., "candyflip" matching "Candy flip").
        if needle.count >= 4 {
            let compactNeedle = needle.replacingOccurrences(of: " ", with: "")
            for term in slangTerms {
                let compactTerm = normalize(term).replacingOccurrences(of: " ", with: "")
                if compactTerm == compactNeedle {
                    return (940, term, term, true)
                }
                if compactTerm.contains(compactNeedle) {
                    return (660, term, term, true)
                }
            }
        }
        return nil
    }

    private static func normalize(_ text: String) -> String {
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
