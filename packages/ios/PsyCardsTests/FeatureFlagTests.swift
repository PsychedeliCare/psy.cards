import Foundation
import Testing
@testable import PsyCards

/// What App Review must not see has to be gone from the data, not just hidden.
@MainActor
struct FeatureFlagTests {
    private func store(without features: AppFeature...) -> DataPackStore {
        let store = DataPackStore(locale: "en", features: FeatureFlags(disabled: Set(features)))
        store.loadSynchronously()
        return store
    }

    @Test func listsParseAndReportTypos() {
        var unknown: [String] = []
        let flags = FeatureFlags(list: "streetPrices, tripReport\nlethalDose") { unknown.append($0) }
        #expect(!flags.isEnabled(.streetPrices))
        #expect(!flags.isEnabled(.lethalDose))
        #expect(flags.isEnabled(.tripReports))
        #expect(unknown == ["tripReport"])
        #expect(AppFeature.allCases.allSatisfy(FeatureFlags(list: "").isEnabled))
    }

    /// A misspelt name would silently ship the module it was meant to remove.
    @Test func projectListsOnlyKnownFeatures() throws {
        let project = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("project.yml")
        let lists = try String(contentsOf: project, encoding: .utf8)
            .matches(of: /PSY_DISABLED_FEATURES: "([^"]*)"/)
            .map { String($0.1) }
        #expect(lists.count == 2)
        #expect(lists.contains { !$0.isEmpty })
        for list in lists {
            _ = FeatureFlags(list: list) { Issue.record("Unknown feature \($0)") }
        }
    }

    @Test func personalDoseNeedsDoses() {
        let flags = FeatureFlags(disabled: [.doseAmounts])
        #expect(!flags.isEnabled(.personalDose))
        #expect(!CardDetailRoute.body.isAvailable(flags))
        #expect(!CardDetailRoute.doses.isAvailable(flags))
        #expect(CardDetailRoute.emergency.isAvailable(flags))
    }

    @Test func dosesLeaveNoTrace() throws {
        let store = store(without: .doseAmounts, .lethalDose)
        for substance in store.substances {
            #expect(substance.dose == nil)
            #expect(substance.listMeta.commonDose == nil)
        }
        for card in try #require(store.cardsPack).cards.values {
            #expect(card.primary == nil && card.otherRoutes.isEmpty && card.allDoseCharts.isEmpty)
            #expect(card.content.dose == nil && card.personal == nil)
            #expect(card.margin == nil && !card.marginDanger)
        }
        #expect(store.gable.isEmpty)
        #expect(store.mushroomStrains.isEmpty)
    }

    @Test func unreviewedContentIsGoneEverywhere() throws {
        let reviewed = self.store().substances.filter { !$0.isUnreviewed }.count
        let store = store(without: .unreviewedContent)
        #expect(store.substances.count == reviewed && reviewed > 0)
        #expect(store.substance(slug: "kratom") == nil)
        #expect(store.card(key: "kratom") == nil)
        #expect(store.pair(a: "kratom", b: "opioids") == nil)
        let keys = Set(store.substances.map(\.key))
        let combos = try #require(store.combosPack)
        #expect(combos.columns.count == reviewed)
        #expect(combos.pairs.allSatisfy { keys.contains($0.a) && keys.contains($0.b) && !$0.isUnreviewed })
        for card in try #require(store.cardsPack).cards.values {
            #expect((card.avoid + card.cautionList).allSatisfy { keys.contains($0.key) })
        }
        for effect in try #require(store.effectsPack).effects.values {
            #expect(effect.substances.allSatisfy { keys.contains($0.key) })
        }
        let hits = UniversalSearchEngine.search(query: "kratom", index: store.index.search, defaultKeys: [])
        #expect(!hits.contains { $0.title.lowercased().contains("kratom") })
    }

    @Test func linksReagentsAndNicknamesCanGo() throws {
        let store = store(without: .tripReports, .synthesisBooks, .reagentTests, .subjectiveEffects, .comboNicknames)
        for card in try #require(store.cardsPack).cards.values {
            #expect(card.details.links.isEmpty)
            #expect(card.reagents == nil && card.details.pwEffects.isEmpty)
        }
        #expect(store.effectsPack?.effects.isEmpty == true)
        let hits = UniversalSearchEngine.search(query: "candy flip", index: store.index.search, defaultKeys: [])
        #expect(!hits.contains { $0.isSlangMatch })
    }

    @Test func tripReportLinksIncludeDoseWiki() throws {
        let store = store(without: .tripReports)
        for card in try #require(store.cardsPack).cards.values {
            let details = card.details
            #expect(details.links.experiences == nil)
            #expect([details.dosewikiUrl, details.dosewikiArticleUrl, details.dosewikiReagentsUrl, details.dosewikiEffectsUrl]
                .allSatisfy { $0 == nil })
        }
        #expect(try #require(store.effectsPack).effects.values.allSatisfy { $0.dosewikiUrl == nil })
    }

    @Test func streetPricesAreDropped() throws {
        let info = LocalInfoStore(
            defaults: try #require(UserDefaults(suiteName: UUID().uuidString)),
            features: FeatureFlags(disabled: [.streetPrices])
        )
        info.loadSynchronously()
        #expect(!info.countries.isEmpty)
        #expect(info.countries.values.allSatisfy { $0.market == nil })
    }

    @Test func bodyProfileIsNotReadBack() throws {
        let defaults = try #require(UserDefaults(suiteName: UUID().uuidString))
        let before = BodyProfileStore(defaults: defaults)
        before.setRemember(true)
        before.setSex(.female)
        before.setDisplayWeight(60)
        #expect(!BodyProfileStore(defaults: defaults).isEmpty)
        #expect(BodyProfileStore(defaults: defaults, features: FeatureFlags(disabled: [.personalDose])).isEmpty)
    }

    /// Whatever is switched off, the safety side stays complete.
    @Test func safetyContentCannotBeSwitchedOff() throws {
        let full = store()
        let bare = DataPackStore(locale: "en", features: FeatureFlags(disabled: Set(AppFeature.allCases)))
        bare.loadSynchronously()
        for substance in bare.substances {
            let a = try #require(full.card(key: substance.key)), b = try #require(bare.card(key: substance.key))
            #expect(b.content.key != nil && b.content.key == a.content.key)
            #expect(b.content.overdose == a.content.overdose)
            #expect(b.content.risks == a.content.risks)
            #expect(b.dependence == a.dependence)
        }
        let deadly = try #require(bare.pair(a: "maois", b: "mdma"))
        #expect(deadly.statusKey == full.pair(a: "maois", b: "mdma")?.statusKey)
    }
}

@MainActor
struct CardHeaderTests {
    @Test func streetNamesStayInsideAndApart() {
        let words = ["molly", "mandy", "ecstasy", "E", "XTC", "pills", "X", "MD", "beans", "adam", "pingers"]
        func width(_ text: String, _ size: Double) -> Double { Double(text.count) * size * 0.55 }
        let placed = HeaderCloudLayout.place(words, available: 9, measure: width)
        #expect(placed.count == words.count)
        for row in Dictionary(grouping: placed, by: \.y).values {
            let spans = row.sorted { $0.x < $1.x }.map { word in
                let half = width(word.text, word.sizeEm) / 2
                return (word.x * 9 - half, word.x * 9 + half)
            }
            #expect(spans.allSatisfy { $0.0 >= 0 && $0.1 <= 9 })
            for (left, right) in zip(spans, spans.dropFirst()) { #expect(left.1 < right.0) }
        }
        #expect(HeaderCloudLayout.place(words, available: 2, measure: width).isEmpty)
    }

    @Test func everyCardHasRoomForAStreetName() throws {
        let store = DataPackStore(locale: "en")
        store.loadSynchronously()
        for card in try #require(store.cardsPack).cards.values
            // "Dextromethorphan" fills the header alone, on the web too.
            where !card.aliases.isEmpty && card.key != "dxm" {
            let metrics = CardHeaderMetrics.of(
                card, name: PsyCardsColors.formattedDisplayName(card.displayName), hasMolecule: card.details.hasStructure
            )
            #expect(!metrics.words.isEmpty, "\(card.key)")
        }
    }
}
