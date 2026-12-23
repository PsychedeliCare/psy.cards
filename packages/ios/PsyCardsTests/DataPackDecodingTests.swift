import Foundation
import Testing
@testable import PsyCards

struct DataPackDecodingTests {
    @Test func substancesPackDecodes() throws {
        let pack = try decodePack(SubstancesPack.self, "substances")
        #expect(pack.substances.count == 37)
        let mdma = try #require(pack.substances.first { $0.key == "mdma" })
        #expect((1...6).contains(mdma.listAliases.count))
        #expect(mdma.listMeta.commonDose != nil)
        #expect(!mdma.isUnreviewed)

        let xmmc = try #require(pack.substances.first { $0.key == "x-mmc" })
        #expect(xmmc.isUnreviewed)
        #expect(xmmc.lastUpdated != nil)
    }

    @Test func combosPackDecodesWithCommonAndSlang() throws {
        let pack = try decodePack(CombosPack.self, "combos")
        #expect(pack.columns.count == 37)
        #expect(pack.columns.count(where: \.isCommon) == 10)
        #expect(!pack.legend.isEmpty)
        #expect(pack.pairs.count == 666)

        let candyFlip = try #require(pack.pairs.first {
            ($0.a == "mdma" && $0.b == "lsd") || ($0.a == "lsd" && $0.b == "mdma")
        })
        #expect(candyFlip.primarySlang?.lowercased() == "candy flip")
        #expect(candyFlip.slang?.isEmpty == false)

        let speedball = try #require(pack.pairs.first {
            ($0.a == "cocaine" && $0.b == "opioids") || ($0.a == "opioids" && $0.b == "cocaine")
        })
        #expect(speedball.slang?.contains(where: { $0.lowercased().contains("speedball") }) == true)
    }

    /// Column keys that differ from the dataset's (dxm → dextromethorphan)
    /// must still resolve, like the web's getInteraction.
    @Test func comboMatrixResolvesAliasedKeys() throws {
        let pack = try decodePack(CombosPack.self, "combos")
        #expect(pack.matrix["mdma"]?["dxm"]?.statusKey == "dangerous")
        let unknownTripsit = pack.matrix.values
            .flatMap(\.values)
            .filter { $0.statusKey == "unknown" && ($0.origin ?? "tripsit") == "tripsit" }
        #expect(unknownTripsit.isEmpty)
    }

    @Test func cardsPackDecodesEveryCardWithCautionAndPlasticity() throws {
        let substances = try decodePack(SubstancesPack.self, "substances")
        let pack = try decodePack(CardsPack.self, "cards")
        let expectedCards = substances.substances.count + (substances.specialSubstances?.count ?? 0)
        #expect(pack.cards.count == expectedCards)
        #expect(substances.substances.count == 37)
        #expect(substances.specialSubstances?.count == 2)
        #expect(pack.cards.count == 39)
        #expect(!pack.gable.isEmpty)

        let mdma = try #require(pack.cards["mdma"])
        #expect(mdma.primary?.chartable == true)
        #expect(mdma.primary?.unit == "mg")
        let coreAvoid = mdma.avoid.filter { ($0.origin ?? "tripsit") == "tripsit" }.map(\.key)
        #expect(coreAvoid == ["tramadol", "maois", "dxm"])
        #expect(mdma.cautionList.isEmpty == false)
        #expect(mdma.plasticity != nil)
        #expect(mdma.plasticity?.window?.openDays == 14)
        #expect(mdma.plasticity?.findings.isEmpty == false)
        #expect(mdma.personal == .mgPerKg(male: 1.5, female: 1.3))
        #expect(mdma.content.overdose?.actions.isEmpty == false)
        #expect(mdma.reagents?.reactions.isEmpty == false)
        #expect((mdma.aftercare?.count ?? 0) >= 3)
        #expect(mdma.sources.contains { $0.id == "silins2007" })

        let ketamine = try #require(pack.cards["ketamine"])
        #expect((ketamine.aftercare?.count ?? 0) >= 2)
        #expect(ketamine.sources.contains { $0.id == "jang2015" })

        let lsd = try #require(pack.cards["lsd"])
        #expect(lsd.details.pwEffects.isEmpty == false)
        #expect(lsd.details.pwEffects.allSatisfy { !$0.id.isEmpty && !$0.category.isEmpty && $0.illustrationKey != nil })

        guard case let .perKgChart(min, max) = pack.cards["dxm"]?.personal else {
            Issue.record("DXM should use a per-kg chart")
            return
        }
        #expect(min == 2.5 && max == 7.5)
    }

    @Test func everyLocaleHasCardsAndEffects() throws {
        let enSubs = try decodePack(SubstancesPack.self, "substances")
        let baseCount = enSubs.substances.count + (enSubs.specialSubstances?.count ?? 0)
        for locale in ["en", "fr", "de", "it", "es", "pt", "pl", "ga"] {
            let cards = try decodePack(CardsPack.self, "cards", locale: locale)
            #expect(cards.cards.count == baseCount, "\(locale)")
            #expect(cards.cards["tusi"]?.resolvedCardKind == "mixture", "\(locale)")
            #expect(cards.cards["tusi"]?.isExcludedFromMatrix == true, "\(locale)")
            #expect(cards.cards["tusi"]?.content.contraindications?.avoid.isEmpty == false, "\(locale)")
            #expect(cards.cards["kambo"]?.resolvedCardKind == "non-psychoactive", "\(locale)")
            #expect(cards.cards["kambo"]?.isExcludedFromMatrix == true, "\(locale)")
            #expect(cards.cards["kambo"]?.content.contraindications?.avoid.isEmpty == false, "\(locale)")
            #expect(cards.cards.values.allSatisfy { $0.content.overdose != nil || $0.content.risks != nil }, "\(locale)")

            let effects = try decodePack(EffectsPack.self, "effects", locale: locale)
            #expect(effects.effects.count == 147, "\(locale)")
            #expect(effects.categoryOrder.count == 8, "\(locale)")
            let acuity = try #require(effects.effects["acuity-enhancement"])
            #expect(!acuity.name.isEmpty && !acuity.description.isEmpty && !acuity.substances.isEmpty)
        }
    }

    @Test func sharedIllustrationsAndTimezonesDecode() throws {
        let illustrations = try decodeRoot(EffectIllustrationsPack.self, "effect-illustrations")
        #expect(illustrations.width == 280)
        #expect(illustrations.height == 112)
        #expect(illustrations.illustrations.count == 48)
        #expect(illustrations.categoryFallback.count == 8)

        // Verify SVG path parser handles every single path primitive in all 48 illustrations without crashing.
        var pathCount = 0
        for (_, primitives) in illustrations.illustrations {
            for p in primitives where p.type == "path" {
                let d = try #require(p.d)
                let parsed = SVGPathParser.parse(d)
                #expect(!parsed.isEmpty)
                pathCount += 1
            }
        }
        #expect(pathCount > 20)

        let timezones = try decodeRoot([String: [Double]].self, "timezone-coords")
        #expect(timezones.count == 518)
        let zurich = try #require(timezones["Europe/Zurich"])
        #expect(zurich.count == 2)
    }

    @Test func comboGroupsFollowWebRiskOrder() throws {
        let substances = try decodePack(SubstancesPack.self, "substances")
        let combos = try decodePack(CombosPack.self, "combos")
        let groups = ComboGrouping.groups(for: "lsd", substances: substances.substances, matrix: combos.matrix, pairs: combos.pairs)
        #expect(!groups.isEmpty)

        let indexes = groups.compactMap { ComboGrouping.riskOrder.firstIndex(of: $0.statusKey) }
        #expect(indexes == indexes.sorted())
        #expect(groups.reduce(0) { $0 + $1.partners.count } == substances.substances.count - 1)
    }

    @Test func metaPackDecodesKeys() throws {
        let pack = try decodePack(MetaPack.self, "meta")
        #expect(pack.locale == "en")
        #expect(!pack.siteTitle.isEmpty)
        #expect(pack.commonSubstanceKeys?.count == 10)
        #expect(pack.defaultSearchKeys?.count == 11)
        #expect(pack.effectCategoryOrder?.count == 8)
    }

    @Test func manifestContainsSha256ChecksumsMatchingBundledFiles() throws {
        let manifest = try decodeRoot(DataPackManifest.self, "manifest")
        #expect(manifest.version == DataPackUpdater.supportedSchemaVersion)
        #expect(manifest.contentHash?.count == 64)
        #expect(manifest.countryCount == 50)
        let files = try #require(manifest.files)
        #expect(files.count == 51)

        for (logicalPath, meta) in files {
            let clean = logicalPath.replacingOccurrences(of: ".json", with: "")
            let fileURL = try #require(fixtureURL(clean), "Missing bundled file \(logicalPath)")
            let raw = try Data(contentsOf: fileURL)
            #expect(DataPackUpdater.sha256Hex(of: raw) == meta.sha256)
            #expect(raw.count == meta.size)
        }
    }

    private func decodePack<T: Decodable>(_ type: T.Type, _ name: String, locale: String = "en") throws -> T {
        let url = try #require(fixtureURL("\(locale)/\(name)"))
        return try JSONDecoder().decode(T.self, from: Data(contentsOf: url))
    }

    private func decodeRoot<T: Decodable>(_ type: T.Type, _ name: String) throws -> T {
        let url = try #require(fixtureURL(name))
        return try JSONDecoder().decode(T.self, from: Data(contentsOf: url))
    }

    private func fixtureURL(_ relative: String) -> URL? {
        let parts = relative.split(separator: "/").map(String.init)
        let name = parts.last ?? relative
        let subdir = parts.count > 1 ? "DataPack/\(parts.dropLast().joined(separator: "/"))" : "DataPack"
        let candidates = [
            Bundle.main.url(forResource: name, withExtension: "json", subdirectory: subdir),
            Bundle(for: BundleToken.self).url(forResource: name, withExtension: "json", subdirectory: subdir),
        ]
        if let found = candidates.compactMap({ $0 }).first {
            return found
        }
        let source = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent()
            .deletingLastPathComponent()
            .appendingPathComponent("PsyCards/Resources/DataPack/\(relative).json")
        return FileManager.default.fileExists(atPath: source.path) ? source : nil
    }
}

/// Pure maths, mirrored from packages/web/src/lib/personal-dose.ts.
struct PersonalDoseTests {
    @Test func mdmaUpperLimit() {
        #expect(PersonalDoseMath.upperLimitMg(weightKg: 70, mgPerKg: 1.5) == 105)
        #expect(PersonalDoseMath.upperLimitMg(weightKg: 60, mgPerKg: 1.3) == 78)
    }

    @Test func perKgConversionRounds() {
        #expect(PersonalDoseMath.perKgToMg(2.5, weightKg: 70) == 175)
        #expect(PersonalDoseMath.perKgToMg(1.5, weightKg: 50) == 75)
    }

    @Test func widmarkUnits() {
        let perUnit = PersonalDoseMath.bacPerUnit(gramsPerUnit: 8, weightKg: 70, r: 0.68)
        #expect(abs(perUnit - 0.168) < 0.001)
        #expect(PersonalDoseMath.unitsToLimit(limitPermille: 0.5, perUnit: perUnit) == 2.5)
    }

    @Test func caffeineCap() {
        #expect(PersonalDoseMath.caffeineSingleDoseMg(weightKg: 70, mgPerKg: 3, maxMg: 200) == 200)
        #expect(PersonalDoseMath.caffeineSingleDoseMg(weightKg: 50, mgPerKg: 3, maxMg: 200) == 150)
    }

    @Test func lighterPercentage() {
        #expect(PersonalDoseMath.lighterThanPct(referenceKg: 68, weightKg: 55) == 19)
        #expect(PersonalDoseMath.lighterThanPct(referenceKg: 68, weightKg: 90) == 0)
    }
}

struct EffectCurveAndDaylightTests {
    @Test func compactCurveHas26Plus6Bars() throws {
        let timing = CardTiming(
            onset: CardTimingValue(value: "30-60", unit: "minutes"),
            duration: CardTimingValue(value: "4-6", unit: "hours"),
            after: CardTimingValue(value: "12-48", unit: "hours")
        )
        let curve = try #require(EffectCurveMath.buildEffectCurve(timing))
        #expect(curve.bars.count == 32)
        #expect(curve.phases.map(\.phase).contains(.after))

        let timeline = try #require(EffectCurveMath.buildEffectTimeline(timing))
        #expect(timeline.bars.count == 64)
        #expect(timeline.continues == true)
        #expect(timeline.peakEnd > timeline.peakStart)
    }

    @Test func formatTimingPromotesWholeHalfHours() {
        let range = EffectCurveMath.formatTimingRange(CardTimingValue(value: "60-90", unit: "minutes"), locale: Locale(identifier: "en"))
        #expect(range.value == "1–1.5")
        #expect(range.unit == "h")

        let approx = EffectCurveMath.formatApproxHours(2.3, locale: Locale(identifier: "en"))
        #expect(approx.value == "2.5")
        #expect(approx.unit == "h")
    }

    @Test func solarAltitudeAndSunEventsWorkForZurich() {
        let zurich = GeoCoordinate(latitude: 47.37, longitude: 8.54)
        // June 21 solstice noon UTC in Zurich should have high positive altitude (> 60°).
        let noon = Date(timeIntervalSince1970: 1_782_043_200) // 2026-06-21T12:00:00Z
        let midnight = Date(timeIntervalSince1970: 1_782_000_000) // 2026-06-21T00:00:00Z
        #expect(DaylightMath.solarAltitude(at: noon, coordinate: zurich) > 55)
        #expect(DaylightMath.solarAltitude(at: midnight, coordinate: zurich) < -10)

        let events = DaylightMath.sunEvents(
            start: midnight,
            end: midnight.addingTimeInterval(24 * 3600),
            coordinate: zurich
        )
        #expect(events.count == 2)
        #expect(events.contains { $0.kind == .sunrise })
        #expect(events.contains { $0.kind == .sunset })

        let ticks = DaylightMath.clockTicks(start: midnight, end: midnight.addingTimeInterval(8 * 3600), maxCount: 5)
        #expect((2...6).contains(ticks.count))
    }

    @Test func timelineFormattingHandlesCrossDayAndLocalizedUnits() {
        let en = Locale(identifier: "en")
        let fr = Locale(identifier: "fr")
        let utc = TimeZone(secondsFromGMT: 0)!
        let intake = Date(timeIntervalSince1970: 1_782_061_200) // 2026-06-21T17:00:00Z (Sun)
        let sameDay = intake.addingTimeInterval(2 * 3600)
        let nextDay = intake.addingTimeInterval(14 * 3600)

        let sameDayClock = TimelineFormatting.clockWithDayIfDifferent(sameDay, comparedTo: intake, locale: en, timeZone: utc)
        let nextDayClock = TimelineFormatting.clockWithDayIfDifferent(nextDay, comparedTo: intake, locale: en, timeZone: utc)
        #expect(!sameDayClock.contains("Sun"))
        #expect(nextDayClock.contains("Mon"))

        #expect(TimelineFormatting.plasticityDuration(days: 7, locale: en) == "1 week")
        #expect(TimelineFormatting.plasticityDuration(days: 14, locale: en) == "2 weeks")
        #expect(TimelineFormatting.plasticityDuration(days: 2, locale: en) == "48 hours")
        #expect(TimelineFormatting.plasticityDuration(days: 7, locale: fr).contains("1"))
        #expect(!TimelineFormatting.relativeOffset(minutes: -120, locale: fr).isEmpty)
    }
}

struct UniversalSearchAndRoutingTests {
    @Test func deepLinksParseNestedRoutesAndCombos() throws {
        let effectLink = try #require(AppDeepLink.parse(URL(string: "psycards://fr/lsd/effects/acuity-enhancement")!))
        #expect(effectLink.locale == "fr")
        #expect(effectLink.target == .substance(slug: "lsd", detail: .effects, effectId: "acuity-enhancement"))

        let detailLink = try #require(AppDeepLink.parse(URL(string: "psycards://ghb-gbl/ld50")!))
        #expect(detailLink.locale == nil)
        #expect(detailLink.target == .substance(slug: "ghb-gbl", detail: .ld50, effectId: nil))

        let comboLink = try #require(AppDeepLink.parse(URL(string: "psycards://de/ghb-gbl~alcohol")!))
        #expect(comboLink.locale == "de")
        #expect(comboLink.target == .comboPair(slugA: "ghb-gbl", slugB: "alcohol"))

        let wheelLink = try #require(AppDeepLink.parse(URL(string: "psycards://wheel")!))
        #expect(wheelLink.target == .wheel)

        let prepareLink = try #require(AppDeepLink.parse(URL(string: "psycards://mdma/prepare")!))
        #expect(prepareLink.target == .substance(slug: "mdma", detail: .prepare, effectId: nil))
    }

    @Test func searchReturns11DefaultsAndMatchesWikipediaSlang() throws {
        let root = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent()
            .deletingLastPathComponent()
            .appendingPathComponent("PsyCards/Resources/DataPack/en")
        let subs = try JSONDecoder().decode(SubstancesPack.self, from: Data(contentsOf: root.appendingPathComponent("substances.json")))
        let combos = try JSONDecoder().decode(CombosPack.self, from: Data(contentsOf: root.appendingPathComponent("combos.json")))
        let meta = try JSONDecoder().decode(MetaPack.self, from: Data(contentsOf: root.appendingPathComponent("meta.json")))

        let defaults = UniversalSearchEngine.search(
            query: "",
            substances: subs.substances,
            pairs: combos.pairs,
            defaultKeys: meta.defaultSearchKeys ?? []
        )
        #expect(defaults.count == 11)

        let candy = UniversalSearchEngine.search(
            query: "candy flip",
            substances: subs.substances,
            pairs: combos.pairs,
            defaultKeys: meta.defaultSearchKeys ?? []
        )
        let first = try #require(candy.first)
        #expect(first.isSlangMatch == true)
        if case let .combo(aKey, bKey, _, _, _, _) = first.kind {
            #expect(Set([aKey, bKey]) == Set(["lsd", "mdma"]))
        } else {
            Issue.record("Expected combo result for 'candy flip'")
        }

        let allSearchable = subs.substances + (subs.specialSubstances ?? [])
        let pink = UniversalSearchEngine.search(
            query: "pink cocaine",
            substances: allSearchable,
            pairs: combos.pairs,
            defaultKeys: meta.defaultSearchKeys ?? []
        )
        let tusiHit = try #require(pink.first)
        #expect(tusiHit.cardKind == "mixture")
        #expect(tusiHit.id == "sub-tusi")

        let sapo = UniversalSearchEngine.search(
            query: "sapo",
            substances: allSearchable,
            pairs: combos.pairs,
            defaultKeys: meta.defaultSearchKeys ?? []
        )
        let kamboHit = try #require(sapo.first)
        #expect(kamboHit.cardKind == "non-psychoactive")
        #expect(kamboHit.id == "sub-kambo")
    }
}

struct LabelLayoutTests {
    @Test func labelsNeverOverlap() {
        let placed = LabelLayout.spread([
            .init(pos: 20, width: 18, priority: 1),
            .init(pos: 25, width: 18, priority: 3),
            .init(pos: 30, width: 18, priority: 1),
        ], gap: 2)
        let sorted = placed.sorted { $0.x < $1.x }
        for (a, b) in zip(sorted, sorted.dropFirst()) {
            #expect(b.x - a.x >= 18 + 2 - 0.05)
        }
        #expect(sorted.allSatisfy { $0.x >= 9 && $0.x <= 91 })
    }

    @Test func lowestPriorityDroppedWhenCrowded() {
        let placed = LabelLayout.spread([
            .init(pos: 20, width: 45, priority: 0),
            .init(pos: 50, width: 45, priority: 3),
            .init(pos: 80, width: 45, priority: 1),
        ], gap: 2)
        #expect(placed.count == 2)
        #expect(!placed.contains { $0.index == 0 })
    }
}

@MainActor
struct LocalInfoAndPreferencesTests {
    @Test func organisationsRankByFeaturedAndScope() {
        let orgs = [
            Organisation(id: "reg", name: "Regional", city: "Bern", scope: "regional", services: ["counselling"], url: nil, phone: nil, substances: ["all"], featured: false, description: [:]),
            Organisation(id: "nat", name: "National", city: nil, scope: "national", services: ["counselling"], url: nil, phone: nil, substances: ["all"], featured: false, description: [:]),
            Organisation(id: "feat", name: "Featured", city: "Zurich", scope: "regional", services: ["drug-checking"], url: nil, phone: nil, substances: ["all"], featured: true, description: [:]),
        ]
        let ranked = LocalInfoStore.rank(orgs)
        #expect(ranked.map(\.id) == ["feat", "nat", "reg"])
    }

    @Test func preferencesDefaultToMostCommonAndUnblockOnCustomPick() {
        let name = "psy.cards.prefs.\(UUID().uuidString)"
        let defaults = UserDefaults(suiteName: name)!
        defaults.removePersistentDomain(forName: name)
        let prefs = AppPreferencesStore(defaults: defaults)

        #expect(prefs.showUnreviewed == true)
        #expect(prefs.comboMode == .mostCommon)

        let cols = [
            ComboColumn(key: "mdma", slug: "mdma", label: "MDMA", group: "empathogen", common: true, origin: "tripsit", verificationStatus: "peer-reviewed", peerReviewed: true, lastUpdated: nil),
            ComboColumn(key: "maois", slug: "maois", label: "MAOIs", group: "antidepressant", common: false, origin: "tripsit", verificationStatus: "peer-reviewed", peerReviewed: true, lastUpdated: nil),
            ComboColumn(key: "kratom", slug: "kratom", label: "Kratom", group: "opioid", common: false, origin: "extension", verificationStatus: "unreviewed", peerReviewed: false, lastUpdated: "2026-12-17"),
        ]
        #expect(prefs.visibleComboColumns(from: cols).map(\.key) == ["mdma"])

        prefs.showUnreviewed = false
        prefs.applyComboSelection(["mdma", "maois", "kratom"], allColumns: cols)
        #expect(prefs.showUnreviewed == true)
        #expect(prefs.showMedication == true)
        #expect(prefs.visibleComboColumns(from: cols).count == 3)
    }

    @Test func browseModeDefaultsToCategories() {
        let name = "psy.cards.prefs.browse.\(UUID().uuidString)"
        let defaults = UserDefaults(suiteName: name)!
        defaults.removePersistentDomain(forName: name)
        let prefs = AppPreferencesStore(defaults: defaults)
        #expect(prefs.browseMode == .categories)
    }

    @Test func guidedTourCompletionAndReplayPersistCleanly() {
        let name = "psy.cards.prefs.tour.\(UUID().uuidString)"
        let defaults = UserDefaults(suiteName: name)!
        defaults.removePersistentDomain(forName: name)
        defaults.set(true, forKey: "psy.cards:showTour")

        let prefs = AppPreferencesStore(defaults: defaults)
        #expect(prefs.hasCompletedTour == false)
        #expect(prefs.isShowingTour == true)

        prefs.completeTour()
        #expect(prefs.hasCompletedTour == true)
        #expect(prefs.isShowingTour == false)

        prefs.replayTour()
        #expect(prefs.isShowingTour == true)
    }

    @Test func localPackIncludesMarketAdvocacyKnowdrugsAndPoisonNotes() throws {
        let url = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent()
            .deletingLastPathComponent()
            .appendingPathComponent("PsyCards/Resources/DataPack/local.json")
        let data = try Data(contentsOf: url)
        let pack = try JSONDecoder().decode(LocalInfoPack.self, from: data)
        #expect(pack.countries.count >= 40)

        let nl = try #require(pack.countries["NL"])
        #expect(nl.market?.items.isEmpty == false)
        #expect(nl.advocacy?.isEmpty == false)
        #expect(pack.countries.values.contains { $0.organisations.contains { $0.knowdrugs?.isEmpty == false } })

        for code in ["BY", "MD", "NL", "SI", "UA"] {
            let country = try #require(pack.countries[code], "Missing country \(code)")
            #expect(country.emergency.poisonNote?.isEmpty == false, "Expected poisonNote on \(code)")
        }

        let synthetic = CountryInfo(
            country: "XX",
            name: "Testland",
            asOf: "2026",
            summary: nil,
            emergency: CountryInfo.Emergency(number: "112", general: nil, poison: nil, poisonNote: nil),
            callingForHelp: nil,
            drugChecking: nil,
            substances: [:],
            organisations: [
                Organisation(id: "o1", name: "O1", city: nil, scope: "national", services: [], url: nil, phone: nil, substances: ["all"], featured: true, description: [:]),
                Organisation(id: "o2", name: "O2", city: nil, scope: "national", services: [], url: nil, phone: nil, substances: ["all"], featured: false, description: [:]),
                Organisation(id: "o3", name: "O3", city: nil, scope: "online", services: [], url: nil, phone: nil, substances: ["all"], featured: false, description: [:]),
                Organisation(id: "o4", name: "O4", city: "City", scope: "regional", services: [], url: nil, phone: nil, substances: ["all"], featured: false, description: [:]),
            ],
            market: nil,
            advocacy: nil
        )
        let defaults = UserDefaults(suiteName: "psy.cards.local.\(UUID().uuidString)")!
        let localStore = LocalInfoStore(defaults: defaults, countries: ["XX": synthetic])
        localStore.setCountry("XX")
        #expect(localStore.organisations(for: "mdma").count == 3)
        #expect(localStore.allOrganisations(for: "mdma").count == 4)
    }

    @Test func cardsPackIncludesKnowdrugsDosewikiAndMushroomStrains() throws {
        let base = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent()
            .deletingLastPathComponent()
            .appendingPathComponent("PsyCards/Resources/DataPack/en")
        let pack = try JSONDecoder().decode(CardsPack.self, from: Data(contentsOf: base.appendingPathComponent("cards.json")))
        #expect(pack.cards["mdma"]?.details.knowdrugsUrl != nil)
        #expect(pack.cards["mdma"]?.details.dosewikiUrl == "https://dose.wiki/mdma")
        #expect(pack.cards["dmt"]?.details.dosewikiArticleUrl == "https://dose.wiki/articles/dmt")
        #expect(pack.cards["opioids"]?.details.dosewikiUrl == "https://dose.wiki/category/opioid")
        #expect((pack.mushroomStrains?.isEmpty ?? true) == false)

        let effects = try JSONDecoder().decode(EffectsPack.self, from: Data(contentsOf: base.appendingPathComponent("effects.json")))
        #expect(effects.effects["geometry"]?.dosewikiUrl == "https://dose.wiki/effects/geometry")
        #expect(effects.effects["acuity-enhancement"]?.dosewikiUrl == "https://dose.wiki/effects/visual-acuity-enhancement")
    }

    @Test func browseGroupsContainAllEightCategories() {
        #expect(DataPackStore.allBrowseGroupOrder.count == 8)
        #expect(DataPackStore.allBrowseGroupOrder.contains("antidepressant"))
    }

    @Test func categoryStacksLeadWithCommonSubstances() throws {
        for locale in ["en", "fr", "de", "it", "es", "pt", "pl", "ga"] {
            let url = URL(fileURLWithPath: #filePath)
                .deletingLastPathComponent()
                .deletingLastPathComponent()
                .appendingPathComponent("PsyCards/Resources/DataPack/\(locale)/substances.json")
            let pack = try JSONDecoder().decode(SubstancesPack.self, from: Data(contentsOf: url))
            func stack(_ group: String) -> [String] {
                CategoryStackOrder.sort(pack.substances.filter { $0.group == group }, group: group).map(\.key)
            }
            #expect(Array(stack("psychedelic").prefix(3)) == ["lsd", "mushrooms", "2c-x"])
            #expect(stack("dissociative").first == "ketamine")
            #expect(stack("stimulant").first == "amphetamines")
            #expect(stack("empathogen").first == "mdma")
            #expect(stack("depressant").first == "alcohol")
            #expect(stack("opioid").first == "opioids")
            #expect(stack("cannabinoid").first == "cannabis")
            #expect(stack("antidepressant").first == "ssris")
        }
    }
}

struct BookletPagingTests {
    private let keys = ["lsd", "mdma", "ketamine"]

    @Test func flipsBeforePagingInSingleCardMode() {
        let front = BookletPaging.State(keys: keys, key: "mdma", side: .front)
        #expect(BookletPaging.step(state: front, direction: .forward) == .flip(.back))
        #expect(BookletPaging.step(state: front, direction: .backward) == .page(key: "lsd", index: 0, side: .back))

        let back = BookletPaging.State(keys: keys, key: "mdma", side: .back)
        #expect(BookletPaging.step(state: back, direction: .backward) == .flip(.front))
        #expect(BookletPaging.step(state: back, direction: .forward) == .page(key: "ketamine", index: 2, side: .front))
    }

    @Test func spreadModePagesDirectlyBetweenSubstances() {
        let spread = BookletPaging.State(keys: keys, key: "mdma", side: .front, spread: true)
        #expect(BookletPaging.step(state: spread, direction: .forward) == .page(key: "ketamine", index: 2, side: .front))
        #expect(BookletPaging.step(state: spread, direction: .backward) == .page(key: "lsd", index: 0, side: .front))
    }

    @Test func wrapVsEdgeRubberBandAndCommitThreshold() {
        let end = BookletPaging.State(keys: keys, key: "ketamine", side: .back, wrap: false)
        #expect(BookletPaging.step(state: end, direction: .forward) == .none)

        let wrapped = BookletPaging.State(keys: keys, key: "ketamine", side: .back, wrap: true)
        #expect(BookletPaging.step(state: wrapped, direction: .forward) == .page(key: "lsd", index: 0, side: .front))

        let rubber = BookletPaging.dragOffset(dx: -120, step: .none, width: 360)
        #expect(rubber < 0 && abs(rubber) < 60)
        #expect(BookletPaging.dragOffset(dx: -120, step: .flip(.back), width: 360) == 0)
        #expect(BookletPaging.dragOffset(dx: -120, step: .page(key: "lsd", index: 0, side: .front), width: 360) == -120)

        #expect(BookletPaging.commits(dx: 47) == false)
        #expect(BookletPaging.commits(dx: 48) == true)
        #expect(BookletPaging.commits(dx: -50) == true)
    }
}

@MainActor
struct BodyProfileTests {
    private func makeDefaults() -> UserDefaults {
        let name = "psy.cards.tests.\(UUID().uuidString)"
        let defaults = UserDefaults(suiteName: name)!
        defaults.removePersistentDomain(forName: name)
        return defaults
    }

    @Test func remembersOnlyWhenSaveIsOn() {
        let defaults = makeDefaults()
        let profile = BodyProfileStore(defaults: defaults)
        profile.setSex(.female)
        profile.setDisplayWeight(62)
        #expect(BodyProfileStore(defaults: defaults).weightKg == 62)

        profile.setRemember(false)
        #expect(BodyProfileStore(defaults: defaults).weightKg == nil)
        #expect(profile.weightKg == 62)
    }

    @Test func rejectsOutOfRangeWeightsAndConvertsPounds() {
        let profile = BodyProfileStore(defaults: makeDefaults())
        #expect(profile.setDisplayWeight(12) == false)
        #expect(profile.weightKg == nil)
        profile.setUnit(.lb)
        profile.setDisplayWeight(154)
        #expect(abs((profile.weightKg ?? 0) - 69.9) < 0.05)
        #expect(profile.displayWeight == 154)
    }

    @Test func steppingStartsFromTypicalAdult() {
        let profile = BodyProfileStore(defaults: makeDefaults())
        profile.stepWeight(by: 1)
        #expect(profile.weightKg == 70)
        profile.stepWeight(by: 1)
        #expect(profile.weightKg == 71)
    }

    @Test func tappingSelectedSexClearsIt() {
        let profile = BodyProfileStore(defaults: makeDefaults())
        profile.toggleSex(.male)
        #expect(profile.sex == .male)
        profile.toggleSex(.male)
        #expect(profile.sex == nil)
    }
}

private final class BundleToken {}
