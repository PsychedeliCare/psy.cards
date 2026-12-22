import SwiftUI

/// Presents any of the 12 Level-1 substance detail modals (and, for `.effects`,
/// pushes Level-2 `SubjectiveExperienceView` on a `NavigationStack`) inside a
/// native iOS 26 Liquid Glass sheet.
struct CardDetailSheet: View {
    @Environment(DataPackStore.self) private var store
    @Environment(BodyProfileStore.self) private var profile
    @Environment(LocalInfoStore.self) private var localInfo
    @Environment(\.features) private var features
    @Environment(\.dismiss) private var dismiss

    let substance: Substance
    let card: SubstanceCardData
    let presentation: CardDetailPresentation
    let onSelectCombo: (String) -> Void
    let onNavigateToSubstance: (String) -> Void

    @State private var effectPath: [String] = []
    @State private var didApplyInitialEffect = false
    @State private var showMarketCart = false
    @State private var showMarginChart = false

    private var hue: Color { PsyCardsColors.group(card.group) }
    private var displayName: String { PsyCardsColors.formattedDisplayName(card.displayName) }

    var body: some View {
        NavigationStack(path: $effectPath) {
            detailContent
                .navigationTitle(navigationTitle)
                .navigationBarTitleDisplayMode(.inline)
                .toolbarBackground(PsyCardsColors.frameHue(card.group, unreviewed: card.isUnreviewed).opacity(0.32), for: .navigationBar)
                .toolbarBackground(.visible, for: .navigationBar)
                .toolbar {
                    ToolbarItem(placement: .topBarTrailing) {
                        Button(role: .close) { dismiss() }
                            .accessibilityLabel(store.t("layout.close"))
                    }
                }
                .navigationDestination(isPresented: $showMarginChart) {
                    ld50Detail
                        .navigationTitle(store.t("card.marginChartTitle"))
                        .navigationBarTitleDisplayMode(.inline)
                        .toolbar {
                            ToolbarItem(placement: .topBarTrailing) {
                                Button(role: .close) { dismiss() }
                                    .accessibilityLabel(store.t("layout.close"))
                            }
                        }
                }
                .navigationDestination(for: String.self) { effectId in
                    if let effect = store.effect(id: effectId) {
                        SubjectiveExperienceView(
                            effect: effect,
                            currentSubstanceKey: card.key,
                            parentTitle: store.t("effects.subjectiveEffects"),
                            onSelectSubstance: { targetKey in
                                dismiss()
                                onNavigateToSubstance(targetKey)
                            },
                            onCloseAll: { dismiss() }
                        )
                    } else {
                        ContentUnavailableView(
                            store.t("effects.error"),
                            systemImage: "exclamationmark.triangle"
                        )
                    }
                }
        }
        .onAppear {
            if !didApplyInitialEffect,
               presentation.detail == .effects,
               let initialId = presentation.initialEffectId {
                didApplyInitialEffect = true
                effectPath = [initialId]
            }
        }
        .sheet(isPresented: $showMarketCart) {
            MarketCartSheet(card: card)
                .psyCardsSheetPresentation(detents: [.medium, .large])
        }
    }

    private var navigationTitle: String {
        switch presentation.detail {
        case .about: store.t("card.details", ["name": displayName])
        case .doses: "\(displayName) · \(store.t("substanceCard.doses"))"
        case .body: store.t("body.title")
        case .ld50: store.t("card.marginChartTitle")
        case .spacing: "\(displayName) · \(store.t("card.spacing"))"
        case .timeline: "\(displayName) · \(store.t("card.effectsOverTime"))"
        case .effects: "\(displayName) · \(store.t("effects.subjectiveEffects"))"
        case .prepare: "\(displayName) · \(store.t("card.prepare"))"
        case .combinations: "\(displayName) · \(store.t(card.isExcludedFromMatrix ? (card.resolvedCardKind == "mixture" ? "cardKinds.mixtureAvoidTitle" : "cardKinds.contraindicationsTitle") : "substanceCard.combos"))"
        case .dependence: "\(displayName) · \(store.t("card.dependence"))"
        case .help: "\(displayName) · \(localInfo.code.map { localInfo.name(of: $0, locale: store.swiftLocale) } ?? store.t("card.help"))"
        case .emergency: "\(displayName) · \(store.t("sos.title"))"
        case .legal: "\(displayName) · \(localInfo.code.map { localInfo.name(of: $0, locale: store.swiftLocale) } ?? store.t("card.legal"))"
        }
    }

    @ViewBuilder
    private var detailContent: some View {
        switch presentation.detail {
        case .about: aboutDetail
        case .doses: dosesDetail
        case .body: BodyConfigSheetView()
        case .ld50: ld50Detail
        case .spacing: spacingDetail
        case .timeline: TimelineDetailView(card: card)
        case .effects: effectsDetail
        case .prepare: prepareDetail
        case .combinations: combinationsDetail
        case .dependence: dependenceDetail
        case .help: helpDetail
        case .emergency: emergencyDetail
        case .legal: legalDetail
        }
    }

    // MARK: 1. About

    private var aboutDetail: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                if card.isUnreviewed {
                    UnreviewedBanner(
                        variant: .card,
                        verificationStatus: card.verificationStatus,
                        lastUpdated: card.lastUpdated
                    )
                }

                if let summary = card.details.summary {
                    Text(summary)
                        .font(.body)
                        .foregroundStyle(PsyCardsColors.inkSoft)
                        .fixedSize(horizontal: false, vertical: true)
                }

                if card.details.isClassFallback {
                    Text(store.t("substanceCard.classFallback"))
                        .font(.footnote)
                        .foregroundStyle(PsyCardsColors.fgMute)
                        .fixedSize(horizontal: false, vertical: true)
                }

                if !card.aliases.isEmpty {
                    detailSection(store.t("substanceCard.alsoKnownAs")) {
                        FlowLayout(spacing: 6, lineSpacing: 6) {
                            ForEach(card.aliases, id: \.self) { alias in
                                Text(alias)
                                    .font(.footnote.weight(.medium))
                                    .foregroundStyle(PsyCardsColors.fg)
                                    .padding(.horizontal, 10)
                                    .padding(.vertical, 5)
                                    .background(PsyCardsColors.fg.opacity(0.06), in: .capsule)
                                    .overlay(Capsule().strokeBorder(PsyCardsColors.tileEdge))
                            }
                        }
                    }
                }

                let artURL = card.details.dosewikiArticleUrl.flatMap(URL.init(string:))
                if !card.details.links.isEmpty || artURL != nil {
                    detailSection(store.t("substanceCard.more")) {
                        FlowLayout(spacing: 10, lineSpacing: 8) {
                            if let url = card.details.links.experiences.flatMap(URL.init(string:)) {
                                externalPillLink(store.t("substanceCard.tripReports"), url: url)
                            }
                            if let artURL {
                                externalPillLink(store.t("card.dosewikiArticle"), url: artURL)
                            }
                            if let url = card.details.links.pihkal.flatMap(URL.init(string:)) {
                                externalPillLink("PiHKAL", url: url)
                            }
                            if let url = card.details.links.tihkal.flatMap(URL.init(string:)) {
                                externalPillLink("TiHKAL", url: url)
                            }
                        }
                    }
                }

                // Source & review provenance table
                detailSection(store.t("review.provenanceTitle")) {
                    CardTile {
                        provenanceRow(
                            store.t("review.originLabel"),
                            store.t(card.isExtension ? "review.originExtension" : "review.originTripsit")
                        )
                        provenanceRow(
                            store.t("review.statusLabel"),
                            verificationLabel(card.verificationStatus, peerReviewed: card.peerReviewed)
                        )
                        if let updated = card.lastUpdated, !updated.isEmpty {
                            provenanceRow(store.t("review.lastUpdatedLabel"), updated)
                        }
                    }
                }

                if !card.sources.isEmpty {
                    detailSection(store.t("card.sources")) {
                        VStack(alignment: .leading, spacing: 10) {
                            ForEach(card.sources, id: \.title) { source in
                                SourceRow(source: source)
                            }
                        }
                    }
                }

                if let kdRaw = card.details.knowdrugsUrl, let kdURL = URL(string: kdRaw) {
                    CardTile {
                        Link(destination: kdURL) {
                            HStack(spacing: 8) {
                                PhIcon("arrow-square-out-bold", size: 15)
                                    .foregroundStyle(hue)
                                Text("\(displayName): \(store.t("card.knowdrugs"))")
                                    .font(.subheadline.weight(.bold))
                                    .foregroundStyle(PsyCardsColors.fg)
                                Spacer(minLength: 4)
                                PhIcon("arrow-up-right-bold", size: 12)
                                    .foregroundStyle(PsyCardsColors.fgMute)
                            }
                            .frame(minHeight: 36)
                        }
                        Text(store.t("card.knowdrugsNote"))
                            .font(.caption)
                            .foregroundStyle(PsyCardsColors.fgMute)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }

                if let dwRaw = card.details.dosewikiUrl, let dwURL = URL(string: dwRaw) {
                    CardTile {
                        Link(destination: dwURL) {
                            HStack(spacing: 8) {
                                PhIcon("arrow-square-out-bold", size: 15)
                                    .foregroundStyle(hue)
                                Text("\(displayName): \(store.t("card.dosewiki"))")
                                    .font(.subheadline.weight(.bold))
                                    .foregroundStyle(PsyCardsColors.fg)
                                Spacer(minLength: 4)
                                PhIcon("arrow-up-right-bold", size: 12)
                                    .foregroundStyle(PsyCardsColors.fgMute)
                            }
                            .frame(minHeight: 36)
                        }
                        Text(store.t("card.dosewikiNote"))
                            .font(.caption)
                            .foregroundStyle(PsyCardsColors.fgMute)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }

                if card.details.hasStructure {
                    Text(linkLine(store.t("smilesCitation.prefix") + " ", link: store.t("smilesCitation.tool"), url: "https://github.com/reymond-group/smilesDrawer"))
                        .font(.caption)
                        .foregroundStyle(PsyCardsColors.fgMute)
                        .tint(PsyCardsColors.fgMute)
                }

                ContributeFooter(isExtension: card.isExtension)
            }
            .padding(20)
        }
    }

    private func provenanceRow(_ label: String, _ value: String) -> some View {
        HStack {
            Text(label)
                .font(.footnote)
                .foregroundStyle(PsyCardsColors.fgMute)
            Spacer()
            Text(value)
                .font(.footnote.weight(.bold))
                .foregroundStyle(PsyCardsColors.fg)
        }
        .accessibilityElement(children: .combine)
    }

    private func verificationLabel(_ status: String?, peerReviewed: Bool?) -> String {
        switch status {
        case "unreviewed": store.t("review.statusUnreviewed")
        case "in-review": store.t("review.statusInReview")
        case "peer-reviewed": store.t("review.statusPeerReviewed")
        default: store.t(peerReviewed == false ? "review.statusUnreviewed" : "review.statusPeerReviewed")
        }
    }

    private func externalPillLink(_ title: String, url: URL) -> some View {
        Link(destination: url) {
            HStack(spacing: 5) {
                Text(title)
                    .font(.footnote.weight(.semibold))
                PhIcon("arrow-up-right-bold", size: 11)
                    .opacity(0.75)
            }
            .foregroundStyle(PsyCardsColors.fg)
            .padding(.horizontal, 12)
            .frame(minHeight: 38)
        }
        .buttonStyle(.glass)
    }

    // MARK: 2. Doses (all routes + level/amount grid + note)

    private var dosesDetail: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                ForEach(card.allDoseCharts) { chart in
                    CardTile {
                        RouteLabel(
                            chart: chart,
                            unitOverride: chart.isPerKg ? profile.weightKg.map { "mg · \(store.number($0)) kg" } : nil
                        )
                        if chart.chartable {
                            DoseScaleView(chart: chart, weightKg: chart.isPerKg ? profile.weightKg : nil)
                                .padding(.vertical, 2)
                            if let segments = chart.segments, !segments.isEmpty {
                                DoseListView(rows: segments.map {
                                    DoseRow(level: store.t("doseChart.\($0.level)"), amount: $0.amount)
                                })
                                .padding(.top, 4)
                            }
                        } else if let rows = chart.rows {
                            DoseListView(rows: rows)
                        }
                    }
                }
                if card.key == "mushrooms" && !store.mushroomStrains.isEmpty {
                    CardTile {
                        Text(store.t("card.mushroomPotencyTitle"))
                            .font(.caption.weight(.heavy))
                            .tracking(1.0)
                            .textCase(.uppercase)
                            .foregroundStyle(PsyCardsColors.fgMute)
                        Text(store.t("card.mushroomPotencyLead"))
                            .font(.caption)
                            .foregroundStyle(PsyCardsColors.fgMute)
                            .fixedSize(horizontal: false, vertical: true)
                        VStack(alignment: .leading, spacing: 9) {
                            ForEach(store.mushroomStrains) { strain in
                                let lowFrac = min(1.0, max(0.0, strain.multiplier.low / 3.5))
                                let highFrac = min(1.0, max(lowFrac, strain.multiplier.high / 3.5))
                                let multText = strain.multiplier.low == strain.multiplier.high
                                    ? store.t("card.mushroomMultSingle", ["value": store.number(strain.multiplier.low, digits: strain.multiplier.low.truncatingRemainder(dividingBy: 1) == 0 ? 0 : 1)])
                                    : store.t("card.mushroomMultRange", [
                                        "low": store.number(strain.multiplier.low, digits: strain.multiplier.low.truncatingRemainder(dividingBy: 1) == 0 ? 0 : 1),
                                        "high": store.number(strain.multiplier.high, digits: strain.multiplier.high.truncatingRemainder(dividingBy: 1) == 0 ? 0 : 1),
                                    ])
                                HStack(spacing: 8) {
                                    VStack(alignment: .leading, spacing: 1) {
                                        Text(store.t("card.mushroomStrains.\(strain.id)"))
                                            .font(.caption.weight(.bold))
                                            .foregroundStyle(PsyCardsColors.fg)
                                        if strain.kind == "species" {
                                            Text(strain.species)
                                                .font(.caption2.italic())
                                                .foregroundStyle(PsyCardsColors.fgMute)
                                        }
                                    }
                                    .frame(maxWidth: .infinity, alignment: .leading)

                                    GeometryReader { barGeo in
                                        ZStack(alignment: .leading) {
                                            Capsule()
                                                .fill(PsyCardsColors.fg.opacity(0.1))
                                                .frame(height: 6)
                                            Capsule()
                                                .fill(hue)
                                                .frame(width: max(6, barGeo.size.width * CGFloat(highFrac - lowFrac)), height: 6)
                                                .offset(x: barGeo.size.width * CGFloat(lowFrac))
                                        }
                                        .frame(maxHeight: .infinity, alignment: .center)
                                    }
                                    .frame(width: 72, height: 14)

                                    Text(multText)
                                        .font(.caption.weight(.heavy).monospacedDigit())
                                        .foregroundStyle(PsyCardsColors.fg)
                                        .frame(minWidth: 46, alignment: .trailing)
                                }
                            }
                        }
                        .padding(.vertical, 2)
                        Text(store.t("card.mushroomPotencyCaveat"))
                            .font(.caption)
                            .foregroundStyle(PsyCardsColors.fgMute)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
                if let note = card.doseNote ?? card.details.doseNote {
                    Text(note)
                        .font(.footnote)
                        .foregroundStyle(PsyCardsColors.fgMute)
                        .fixedSize(horizontal: false, vertical: true)
                }
                if features.isEnabled(.lethalDose) {
                    marginSummary {
                        Button { showMarginChart = true } label: {
                            HStack(spacing: 4) {
                                Text(store.t("card.marginCompare"))
                                    .font(.footnote.weight(.bold))
                                PhIcon("caret-right-bold", size: 11)
                            }
                            .foregroundStyle(PsyCardsColors.fg)
                            .padding(.horizontal, 12)
                            .frame(minHeight: 38)
                        }
                        .buttonStyle(.glass)
                        .accessibilityIdentifier("margin-compare")
                    }
                    Text(store.t("card.marginCaveat"))
                        .font(.footnote)
                        .foregroundStyle(PsyCardsColors.fgMute)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            .padding(20)
        }
    }

    // MARK: 4. LD50 / Toxicity margin

    private func marginSummary<Action: View>(@ViewBuilder action: () -> Action) -> some View {
        CardTile(
            tint: card.marginDanger ? PsyCardsColors.emergency.opacity(0.14) : nil,
            edge: card.marginDanger ? PsyCardsColors.emergency.opacity(0.45) : nil
        ) {
            HStack(spacing: 8) {
                PhIcon(card.marginDanger ? "warning-fill" : "skull-fill", size: 16)
                    .foregroundStyle(card.marginDanger ? PsyCardsColors.emergencyIcon : hue)
                Text(marginHeadline)
                    .font(.subheadline.weight(.bold))
                    .foregroundStyle(card.marginDanger ? PsyCardsColors.emergencyInk : PsyCardsColors.fg)
                    .fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 4)
                action()
            }
            if let note = card.content.marginNote {
                Text(note)
                    .font(.footnote)
                    .foregroundStyle(PsyCardsColors.inkSoft)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
    }

    private var ld50Detail: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                marginSummary { EmptyView() }

                GableChartView(rows: store.gable, current: card.key)

                Text(store.t("card.marginChartNote"))
                    .font(.footnote)
                    .foregroundStyle(PsyCardsColors.fgMute)
                    .fixedSize(horizontal: false, vertical: true)
                Text(store.t("card.marginCaveat"))
                    .font(.footnote)
                    .foregroundStyle(PsyCardsColors.fgMute)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .padding(20)
        }
    }

    private var marginHeadline: String {
        guard let margin = card.margin else { return store.t("card.marginUnknown") }
        var line = store.t(margin.isLowerBound ? "card.marginAtLeast" : "card.marginLabel", ["ratio": store.number(margin.ratio)])
        if let compound = margin.compound { line += " (\(compound))" }
        if margin.isEstimate { line += ", \(store.t("card.marginExtrapolated"))" }
        return line
    }

    // MARK: 5. Spacing

    private var spacingDetail: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                if let spacing = card.content.spacing {
                    CardTile {
                        HStack(alignment: .firstTextBaseline, spacing: 8) {
                            Text(spacing.value)
                                .font(.title.weight(.heavy))
                                .foregroundStyle(PsyCardsColors.fg)
                            Text(spacing.label)
                                .font(.subheadline.weight(.heavy))
                                .foregroundStyle(hue)
                        }
                        SpacingCalendarView(spacing: card.spacing, hue: hue)
                            .padding(.vertical, 2)
                        Text(spacing.text)
                            .font(.body)
                            .foregroundStyle(PsyCardsColors.inkSoft)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
                if let prepare = card.content.prepare {
                    CardTile {
                        TileHeading(icon: "test-tube-fill", title: store.t("card.prepare"), iconColor: hue)
                        Text(prepare)
                            .font(.footnote)
                            .foregroundStyle(PsyCardsColors.inkSoft)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
            }
            .padding(20)
        }
    }

    // MARK: 7. Effects (grouped by category, tapping pushes Level-2 SubjectiveExperienceView)

    private var effectsDetail: some View {
        let grouped = groupedEffects()
        return ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                if let curated = card.content.effects, !curated.isEmpty {
                    CardTile {
                        TileHeading(icon: "sparkle-fill", title: store.t("substanceCard.effects"), iconColor: hue)
                        FlowLayout(spacing: 8, lineSpacing: 8) {
                            ForEach(curated) { effect in
                                HStack(spacing: 6) {
                                    PhIcon(effect.icon, size: 14)
                                        .foregroundStyle(hue)
                                    Text(effect.label)
                                        .font(.footnote.weight(.semibold))
                                        .foregroundStyle(PsyCardsColors.fg)
                                }
                                .padding(.horizontal, 10)
                                .padding(.vertical, 6)
                                .background(PsyCardsColors.fg.opacity(0.06), in: .capsule)
                                .overlay(Capsule().strokeBorder(PsyCardsColors.tileEdge))
                            }
                        }
                    }
                }

                if !grouped.isEmpty {
                    Text(store.t("effects.tapToExplore"))
                        .font(.footnote)
                        .foregroundStyle(PsyCardsColors.fgMute)

                    ForEach(grouped, id: \.category) { section in
                        let catColor = PsyCardsColors.effectCategory(section.category)
                        VStack(alignment: .leading, spacing: 10) {
                            HStack(spacing: 8) {
                                Circle()
                                    .fill(catColor)
                                    .frame(width: 8, height: 8)
                                Text(store.t("effects.categories.\(section.category)"))
                                    .font(.caption.weight(.heavy))
                                    .tracking(1.0)
                                    .textCase(.uppercase)
                                    .foregroundStyle(catColor)
                                Text("\(section.items.count)")
                                    .font(.caption2.weight(.bold).monospacedDigit())
                                    .foregroundStyle(PsyCardsColors.fgMute)
                                    .padding(.horizontal, 6)
                                    .padding(.vertical, 2)
                                    .background(PsyCardsColors.fg.opacity(0.08), in: .capsule)
                            }
                            .accessibilityElement(children: .combine)
                            .accessibilityAddTraits(.isHeader)

                            FlowLayout(spacing: 7, lineSpacing: 7) {
                                ForEach(section.items) { effect in
                                    NavigationLink(value: effect.id) {
                                        Text(effect.label)
                                            .font(.footnote.weight(.semibold))
                                            .foregroundStyle(PsyCardsColors.fg)
                                            .padding(.horizontal, 11)
                                            .padding(.vertical, 7)
                                            .frame(minHeight: 36)
                                            .background(catColor.opacity(0.12), in: .capsule)
                                            .overlay(Capsule().strokeBorder(catColor.opacity(0.32), lineWidth: 1))
                                    }
                                    .buttonStyle(.plain)
                                    .accessibilityIdentifier("effect-pill-\(effect.id)")
                                }
                            }
                        }
                    }
                }

                if let dwEffectsRaw = card.details.dosewikiEffectsUrl, let dwEffectsURL = URL(string: dwEffectsRaw) {
                    externalPillLink(store.t("effects.replicationsOnDosewiki"), url: dwEffectsURL)
                }
            }
            .padding(20)
        }
    }

    private func groupedEffects() -> [(category: String, items: [PsychonautEffect])] {
        let byCategory = Dictionary(grouping: card.details.pwEffects, by: \.category)
        var order = store.effectCategoryOrder
        for cat in byCategory.keys where !order.contains(cat) {
            order.append(cat)
        }
        return order.compactMap { cat in
            guard let items = byCategory[cat], !items.isEmpty else { return nil }
            let sorted = items.sorted {
                $0.label.localizedStandardCompare($1.label) == .orderedAscending
            }
            return (cat, sorted)
        }
    }

    // MARK: 7b. Test & prepare (reagent reaction chart + test strips + caveats)

    private var prepareDetail: some View {
        let reactions = card.reagents?.reactions ?? []
        let strips = card.reagents?.strips ?? []
        let aftercareItems = card.aftercare ?? []
        let caveatText: String? = card.reagents?.caveatKey.flatMap { key in
            let primary = store.t("reagents.caveats.\(key)")
            if primary != "reagents.caveats.\(key)" { return primary }
            let legacy = store.t("reagents.substanceCaveats.\(key)")
            return legacy == "reagents.substanceCaveats.\(key)" ? nil : legacy
        }

        return ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                if let prepareText = card.content.prepare {
                    CardTile {
                        Text(prepareText)
                            .font(.subheadline)
                            .foregroundStyle(PsyCardsColors.fg)
                            .fixedSize(horizontal: false, vertical: true)
                        if let dose = card.content.dose, isBacOrCaffeineCard {
                            Divider().opacity(0.4)
                            Text(dose)
                                .font(.footnote)
                                .foregroundStyle(PsyCardsColors.fgMute)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                    }
                }

                if !reactions.isEmpty {
                    CardTile {
                        Text(store.t("reagents.title"))
                            .font(.caption.weight(.heavy))
                            .tracking(1.0)
                            .textCase(.uppercase)
                            .foregroundStyle(PsyCardsColors.fgMute)
                        VStack(spacing: 6) {
                            ForEach(reactions) { reaction in
                                ReagentReactionRow(reaction: reaction)
                            }
                        }
                        Text(store.t("reagents.howTo"))
                            .font(.caption)
                            .foregroundStyle(PsyCardsColors.fgMute)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }

                if !strips.isEmpty {
                    CardTile {
                        Text(store.t("reagents.stripTitle"))
                            .font(.caption.weight(.heavy))
                            .tracking(1.0)
                            .textCase(.uppercase)
                            .foregroundStyle(PsyCardsColors.fgMute)
                        FlowLayout(spacing: 6, lineSpacing: 6) {
                            ForEach(strips, id: \.self) { strip in
                                HStack(spacing: 5) {
                                    PhIcon("warning-fill", size: 13)
                                        .foregroundStyle(PsyCardsColors.unsafe)
                                    Text(store.t("reagents.strips.\(strip)"))
                                        .font(.caption.weight(.semibold))
                                        .foregroundStyle(PsyCardsColors.fg)
                                }
                                .padding(.horizontal, 10)
                                .padding(.vertical, 5)
                                .background(PsyCardsColors.unsafe.opacity(0.14), in: .capsule)
                                .overlay(Capsule().strokeBorder(PsyCardsColors.unsafe.opacity(0.35)))
                            }
                        }
                    }
                }

                if caveatText != nil || !reactions.isEmpty {
                    CardTile {
                        if let caveatText {
                            Text(caveatText)
                                .font(.footnote.weight(.medium))
                                .foregroundStyle(PsyCardsColors.fg)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                        if !reactions.isEmpty {
                            Text(store.t("reagents.caveat"))
                                .font(.caption)
                                .foregroundStyle(PsyCardsColors.fgMute)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                    }
                }

                if !aftercareItems.isEmpty {
                    CardTile {
                        TileHeading(icon: "hand-heart-fill", title: store.t("aftercare.title"), iconColor: hue)
                        VStack(alignment: .leading, spacing: 14) {
                            ForEach(Array(aftercareItems.enumerated()), id: \.element.id) { index, item in
                                if index > 0 {
                                    Divider().opacity(0.35)
                                }
                                VStack(alignment: .leading, spacing: 7) {
                                    HStack(alignment: .firstTextBaseline, spacing: 7) {
                                        if let iconName = item.icon {
                                            PhIcon(iconName, size: 14)
                                                .foregroundStyle(hue)
                                        }
                                        Text(item.title)
                                            .font(.subheadline.weight(.bold))
                                            .foregroundStyle(PsyCardsColors.fg)
                                            .fixedSize(horizontal: false, vertical: true)
                                    }
                                    Text(item.text)
                                        .font(.footnote)
                                        .foregroundStyle(PsyCardsColors.inkSoft)
                                        .fixedSize(horizontal: false, vertical: true)
                                    if let note = item.note, !note.isEmpty {
                                        VStack(alignment: .leading, spacing: 4) {
                                            HStack(spacing: 4) {
                                                if item.isCaution {
                                                    PhIcon("warning-fill", size: 12)
                                                        .foregroundStyle(PsyCardsColors.unsafe)
                                                }
                                                Text(store.t(item.isCaution ? "aftercare.cautionBadge" : "aftercare.evidenceBadge"))
                                                    .font(.caption2.weight(.heavy))
                                                    .tracking(0.8)
                                                    .textCase(.uppercase)
                                                    .foregroundStyle(item.isCaution ? PsyCardsColors.unsafe : PsyCardsColors.fgMute)
                                            }
                                            Text(note)
                                                .font(.caption)
                                                .foregroundStyle(item.isCaution ? PsyCardsColors.fg : PsyCardsColors.fgMute)
                                                .fixedSize(horizontal: false, vertical: true)
                                        }
                                        .padding(10)
                                        .frame(maxWidth: .infinity, alignment: .leading)
                                        .background(
                                            (item.isCaution ? PsyCardsColors.unsafe.opacity(0.12) : PsyCardsColors.fg.opacity(0.045)),
                                            in: RoundedRectangle(cornerRadius: 10, style: .continuous)
                                        )
                                        .overlay(
                                            RoundedRectangle(cornerRadius: 10, style: .continuous)
                                                .strokeBorder(item.isCaution ? PsyCardsColors.unsafe.opacity(0.35) : PsyCardsColors.tileEdge)
                                        )
                                    }
                                    if !item.sources.isEmpty {
                                        FlowLayout(spacing: 6, lineSpacing: 6) {
                                            ForEach(item.sources) { src in
                                                if let url = src.link {
                                                    Link(destination: url) {
                                                        HStack(spacing: 5) {
                                                            PhIcon("book-open-text-fill", size: 12)
                                                                .foregroundStyle(hue)
                                                            Text(src.label)
                                                                .font(.caption.weight(.semibold))
                                                                .foregroundStyle(PsyCardsColors.fg)
                                                            PhIcon("arrow-up-right-bold", size: 10)
                                                                .foregroundStyle(PsyCardsColors.fgMute)
                                                        }
                                                        .padding(.horizontal, 9)
                                                        .padding(.vertical, 5)
                                                        .background(PsyCardsColors.fg.opacity(0.06), in: .capsule)
                                                        .overlay(Capsule().strokeBorder(PsyCardsColors.tileEdge))
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                        Text(store.t("aftercare.disclaimer"))
                            .font(.caption)
                            .foregroundStyle(PsyCardsColors.fgMute)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }

                let kdURL = card.details.knowdrugsUrl.flatMap(URL.init(string:))
                let dwReagentsURL = card.details.dosewikiReagentsUrl.flatMap(URL.init(string:))
                if kdURL != nil || dwReagentsURL != nil {
                    FlowLayout(spacing: 8, lineSpacing: 8) {
                        if let kdURL {
                            externalPillLink(store.t("card.knowdrugs"), url: kdURL)
                        }
                        if let dwReagentsURL {
                            externalPillLink(store.t("card.dosewiki"), url: dwReagentsURL)
                        }
                    }
                }
            }
            .padding(20)
        }
    }

    private var isBacOrCaffeineCard: Bool {
        switch card.personal {
        case .bac, .caffeine: true
        default: false
        }
    }

    // MARK: 8. Combinations (or non-matrix Contraindications)

    @ViewBuilder
    private var combinationsDetail: some View {
        if card.isExcludedFromMatrix {
            let contra = card.content.contraindications
            let matrixNote = contra?.note
                ?? store.t(card.resolvedCardKind == "mixture" ? "cardKinds.mixtureMatrixNote" : "cardKinds.nonPsychoactiveMatrixNote")
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    CardTile {
                        Text(matrixNote)
                            .font(.footnote)
                            .foregroundStyle(PsyCardsColors.fgMute)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    if let contra {
                        ForEach(contra.avoid) { item in
                            let statusKey = item.resolvedStatusKey
                            let statusIcon: String = switch statusKey {
                            case "serotoninsyndrome": "flash"
                            case "unsafe": "heartbeat"
                            default: "warning-octagon"
                            }
                            CardTile {
                                HStack(spacing: 5) {
                                    StatusIcon(name: statusIcon, size: 13)
                                    Text(item.label)
                                        .font(.caption.weight(.black))
                                }
                                .foregroundStyle(PsyCardsColors.ink(onStatus: statusKey))
                                .padding(.leading, 8)
                                .padding(.trailing, 10)
                                .padding(.vertical, 4)
                                .background(PsyCardsColors.status(statusKey), in: .capsule)

                                if let note = item.note {
                                    Text(note)
                                        .font(.footnote)
                                        .foregroundStyle(PsyCardsColors.inkSoft)
                                        .fixedSize(horizontal: false, vertical: true)
                                }
                            }
                        }
                        if let cautionList = contra.caution, !cautionList.isEmpty {
                            CardTile {
                                Text(store.t("card.caution"))
                                    .font(.caption.weight(.heavy))
                                    .foregroundStyle(PsyCardsColors.caution)
                                FlowLayout(spacing: 6, lineSpacing: 6) {
                                    ForEach(cautionList, id: \.self) { item in
                                        Text(item)
                                            .font(.caption.weight(.bold))
                                            .foregroundStyle(PsyCardsColors.fg)
                                            .padding(.horizontal, 10)
                                            .padding(.vertical, 4.5)
                                            .background(PsyCardsColors.caution.opacity(0.14), in: .capsule)
                                            .overlay(Capsule().strokeBorder(PsyCardsColors.caution.opacity(0.42)))
                                    }
                                }
                            }
                        }
                    }
                }
                .padding(20)
            }
        } else {
            let groups = store.comboGroups(for: card.key)
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    ForEach(Array(groups.enumerated()), id: \.element.id) { index, group in
                        ComboStatusRow(group: group) { partnerKey in
                            dismiss()
                            onSelectCombo(partnerKey)
                        }
                        .padding(.vertical, 12)
                        .overlay(alignment: .bottom) {
                            if index < groups.count - 1 { Divider().opacity(0.5) }
                        }
                    }
                }
                .padding(20)
            }
        }
    }

    // MARK: 9. Dependence

    private var dependenceDetail: some View {
        let level = card.dependence.clampedLevel
        return ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                CardTile {
                    Text(store.t("card.dependenceLevels.\(level)"))
                        .font(.title2.weight(.heavy))
                        .foregroundStyle(PsyCardsColors.fg)
                    DependenceMeter(level: level, height: 12)
                        .padding(.vertical, 4)
                    if let text = card.content.dependence {
                        Text(text)
                            .font(.body)
                            .foregroundStyle(PsyCardsColors.inkSoft)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
                Text(dependenceSource)
                    .font(.footnote)
                    .foregroundStyle(PsyCardsColors.fgMute)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .padding(20)
        }
    }

    private var dependenceSource: String {
        if let nutt = card.dependence.nutt {
            return store.t("card.nuttScore", [
                "score": store.number(nutt, digits: 2),
                "drug": card.dependence.nuttDrug ?? displayName,
            ])
        }
        return store.t("card.editorial")
    }

    // MARK: 10. Help & support

    private var helpDetail: some View {
        let orgs = localInfo.allOrganisations(for: card.key)
        return ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                if orgs.isEmpty {
                    CardTile {
                        Text(store.t(localInfo.code == nil ? "country.prompt" : "country.noData"))
                            .font(.subheadline)
                            .foregroundStyle(PsyCardsColors.fgMute)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                } else {
                    ForEach(orgs) { org in
                        CardTile {
                            OrganisationRow(organisation: org, hue: hue)
                        }
                    }
                }
            }
            .padding(20)
        }
        .safeAreaInset(edge: .bottom) {
            CountryDetailFooterBar()
        }
    }

    // MARK: 11. Emergency resources & recovery position

    private var emergencyDetail: some View {
        let country = localInfo.current
        let number = localInfo.emergencyNumber
        let columns = [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)]
        return ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                CardTile(
                    tint: PsyCardsColors.emergency.opacity(0.11),
                    edge: PsyCardsColors.emergency.opacity(0.4)
                ) {
                    FlowLayout(spacing: 8, lineSpacing: 8) {
                        if let url = LocalInfoStore.telURL(number) {
                            Link(destination: url) {
                                HStack(spacing: 6) {
                                    PhIcon("phone-call-fill", size: 15)
                                    Text(store.t("card.call", ["number": number]))
                                        .font(.subheadline.weight(.heavy))
                                }
                                .foregroundStyle(.white)
                                .padding(.horizontal, 14)
                                .frame(minHeight: 40)
                                .background(PsyCardsColors.emergencyStrong, in: .capsule)
                            }
                        }
                        if let general = country?.emergency.general, general != number, let url = LocalInfoStore.telURL(general) {
                            Link(destination: url) {
                                Text(general)
                                    .font(.subheadline.weight(.bold).monospacedDigit())
                                    .foregroundStyle(PsyCardsColors.fg)
                                    .padding(.horizontal, 12)
                                    .frame(minHeight: 40)
                                    .background(PsyCardsColors.fg.opacity(0.08), in: .capsule)
                                    .overlay(Capsule().strokeBorder(PsyCardsColors.tileEdge))
                            }
                        }
                    }
                    if let em = country?.emergency, let poison = em.poison, let url = LocalInfoStore.telURL(poison.phone) {
                        Divider().opacity(0.4)
                        Link(destination: url) {
                            HStack(alignment: .top, spacing: 8) {
                                PhIcon("first-aid-kit-fill", size: 16)
                                    .foregroundStyle(PsyCardsColors.emergencyIcon)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text("\(poison.name) · \(poison.phone)")
                                        .font(.subheadline.weight(.bold))
                                        .foregroundStyle(PsyCardsColors.fg)
                                    if let note = em.poisonNote, !note.isEmpty {
                                        Text(note)
                                            .font(.caption)
                                            .foregroundStyle(PsyCardsColors.fgMute)
                                            .fixedSize(horizontal: false, vertical: true)
                                    }
                                }
                                Spacer(minLength: 0)
                            }
                            .frame(minHeight: 44)
                        }
                    } else if let note = country?.emergency.poisonNote, !note.isEmpty {
                        Divider().opacity(0.4)
                        Text(note)
                            .font(.caption)
                            .foregroundStyle(PsyCardsColors.fgMute)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }

                // ERC 4-step illustrated recovery position
                CardTile {
                    TileHeading(
                        icon: "person-simple-bold",
                        title: store.t("sos.recoveryTitle"),
                        iconColor: PsyCardsColors.emergencyIcon,
                        textColor: PsyCardsColors.emergencyInk
                    )
                    Text(store.t("sos.recoveryLead"))
                        .font(.caption)
                        .foregroundStyle(PsyCardsColors.fgMute)
                        .fixedSize(horizontal: false, vertical: true)

                    LazyVGrid(columns: columns, alignment: .leading, spacing: 10) {
                        ForEach(1...4, id: \.self) { step in
                            VStack(alignment: .leading, spacing: 6) {
                                Image("recovery_\(step)")
                                    .renderingMode(.template)
                                    .resizable()
                                    .scaledToFit()
                                    .aspectRatio(16.0 / 10.0, contentMode: .fit)
                                    .foregroundStyle(PsyCardsColors.fg)
                                    .frame(maxWidth: .infinity)
                                    .accessibilityHidden(true)

                                HStack(alignment: .top, spacing: 6) {
                                    Text("\(step)")
                                        .font(.caption2.weight(.heavy).monospacedDigit())
                                        .foregroundStyle(.white)
                                        .frame(width: 18, height: 18)
                                        .background(PsyCardsColors.emergencyStrong, in: .circle)
                                    Text(store.t("sos.recovery.\(step)"))
                                        .font(.caption)
                                        .foregroundStyle(PsyCardsColors.inkSoft)
                                        .fixedSize(horizontal: false, vertical: true)
                                }
                            }
                            .padding(8)
                            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
                            .background(PsyCardsColors.fg.opacity(0.035), in: .rect(cornerRadius: 10, style: .continuous))
                            .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous).strokeBorder(PsyCardsColors.tileEdge))
                        }
                    }
                }

                // While you wait
                CardTile {
                    TileHeading(
                        icon: "first-aid-fill",
                        title: store.t("sos.whileWaiting"),
                        iconColor: PsyCardsColors.emergencyIcon
                    )
                    VStack(alignment: .leading, spacing: 6) {
                        ForEach(1...5, id: \.self) { step in
                            HStack(alignment: .firstTextBaseline, spacing: 7) {
                                Text("\(step).")
                                    .font(.footnote.weight(.heavy).monospacedDigit())
                                    .foregroundStyle(PsyCardsColors.emergencyMarker)
                                Text(localInfo.withLocalNumber(store.t("sos.steps.\(step)")))
                                    .font(.footnote)
                                    .foregroundStyle(PsyCardsColors.inkSoft)
                                    .fixedSize(horizontal: false, vertical: true)
                            }
                        }
                    }
                }

                // What to tell paramedics
                CardTile {
                    TileHeading(
                        icon: "clipboard-text-fill",
                        title: store.t("sos.tellTitle"),
                        iconColor: PsyCardsColors.emergencyIcon
                    )
                    VStack(alignment: .leading, spacing: 5) {
                        ForEach(1...6, id: \.self) { index in
                            HStack(alignment: .firstTextBaseline, spacing: 7) {
                                Text("•")
                                    .font(.footnote.weight(.bold))
                                    .foregroundStyle(PsyCardsColors.emergencyMarker)
                                Text(store.t("sos.tell.\(index)"))
                                    .font(.footnote)
                                    .foregroundStyle(PsyCardsColors.inkSoft)
                                    .fixedSize(horizontal: false, vertical: true)
                            }
                        }
                    }
                    Text(store.t("sos.tellNote"))
                        .font(.caption)
                        .foregroundStyle(PsyCardsColors.fgMute)
                        .fixedSize(horizontal: false, vertical: true)
                }

                if let calling = country?.callingForHelp {
                    CardTile(
                        tint: PsyCardsColors.emergency.opacity(0.08),
                        edge: PsyCardsColors.emergency.opacity(0.3)
                    ) {
                        TileHeading(
                            icon: "scales-fill",
                            title: store.t("card.policeQuestion"),
                            iconColor: PsyCardsColors.emergencyIcon,
                            textColor: PsyCardsColors.emergencyInk
                        )
                        Text(calling)
                            .font(.footnote)
                            .foregroundStyle(PsyCardsColors.fg)
                            .fixedSize(horizontal: false, vertical: true)
                        Text(store.t("card.legalDisclaimer"))
                            .font(.caption)
                            .foregroundStyle(PsyCardsColors.fgMute)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
            }
            .padding(20)
        }
        .safeAreaInset(edge: .bottom) {
            CountryDetailFooterBar()
        }
    }

    // MARK: 12. Legal

    private var legalDetail: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                if let country = localInfo.current, let entry = country.substances[card.key] {
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        LegalStatusPill(status: entry.status)
                        if let note = entry.note {
                            Text(note)
                                .font(.subheadline)
                                .foregroundStyle(PsyCardsColors.fg)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                    }
                    if let summary = country.summary {
                        Text(summary)
                            .font(.footnote)
                            .foregroundStyle(PsyCardsColors.inkSoft)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    if let checking = country.drugChecking {
                        Text("\(Text(store.t("card.services.drug-checking")).bold()): \(checking)")
                            .font(.footnote)
                            .foregroundStyle(PsyCardsColors.inkSoft)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    if let calling = country.callingForHelp {
                        Text("\(Text(store.t("card.emergency")).bold()) \(calling)")
                            .font(.footnote)
                            .foregroundStyle(PsyCardsColors.inkSoft)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    if !entry.sources.isEmpty {
                        detailSection(store.t("card.legalSources")) {
                            VStack(alignment: .leading, spacing: 6) {
                                ForEach(entry.sources) { source in
                                    if let link = source.link {
                                        Link(destination: link) {
                                            HStack(spacing: 4) {
                                                Text(source.title)
                                                    .multilineTextAlignment(.leading)
                                                PhIcon("arrow-up-right-bold", size: 10)
                                                    .opacity(0.65)
                                            }
                                            .font(.footnote.weight(.semibold))
                                        }
                                    } else {
                                        Text(source.title)
                                            .font(.footnote)
                                            .foregroundStyle(PsyCardsColors.inkSoft)
                                    }
                                }
                            }
                        }
                    }
                    if features.isEnabled(.streetPrices) {
                        Button {
                            showMarketCart = true
                        } label: {
                            HStack(spacing: 7) {
                                PhIcon("shopping-cart-simple-fill", size: 15)
                                Text(store.t("card.cart"))
                                    .font(.subheadline.weight(.bold))
                            }
                            .foregroundStyle(PsyCardsColors.fg)
                            .frame(maxWidth: .infinity, minHeight: 44)
                        }
                        .buttonStyle(.glass)
                        .accessibilityIdentifier("legal-market-cart")
                    }

                    Text("\(store.t("card.legalDisclaimer")) (\(country.asOf))")
                        .font(.caption)
                        .foregroundStyle(PsyCardsColors.fgMute)
                        .fixedSize(horizontal: false, vertical: true)
                } else if let code = localInfo.code, localInfo.current != nil {
                    Text(store.t("country.noSubstanceData", ["country": localInfo.name(of: code, locale: store.swiftLocale)]))
                        .font(.subheadline)
                        .foregroundStyle(PsyCardsColors.fgMute)
                } else {
                    Text(store.t(localInfo.code == nil ? "country.prompt" : "country.noData"))
                        .font(.subheadline)
                        .foregroundStyle(PsyCardsColors.fgMute)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(20)
        }
        .safeAreaInset(edge: .bottom) {
            CountryDetailFooterBar()
        }
    }

struct ReagentReactionRow: View {
    @Environment(DataPackStore.self) private var store
    let reaction: ReagentReaction

    var body: some View {
        HStack(spacing: 10) {
            reagentSwatch
                .frame(width: 28, height: 16)

            Text(reaction.label)
                .font(.footnote.weight(.bold))
                .foregroundStyle(PsyCardsColors.fg)

            Spacer(minLength: 4)

            Text(store.t("reagents.colors.\(reaction.colorKey)"))
                .font(reaction.none ? .footnote.italic() : .footnote)
                .foregroundStyle(PsyCardsColors.inkSoft)
                .multilineTextAlignment(.trailing)
        }
        .padding(.horizontal, 10)
        .padding(.vertical, 7)
        .background(PsyCardsColors.fg.opacity(0.045), in: .rect(cornerRadius: 9, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 9, style: .continuous)
                .strokeBorder(PsyCardsColors.fg.opacity(0.08), lineWidth: 1)
        )
    }

    @ViewBuilder
    private var reagentSwatch: some View {
        if reaction.none || reaction.colors.isEmpty {
            ZStack {
                HatchPattern(color: PsyCardsColors.fg.opacity(0.09), spacing: 4, lineWidth: 1)
                Capsule()
                    .strokeBorder(
                        PsyCardsColors.fg.opacity(0.42),
                        style: StrokeStyle(lineWidth: 1, dash: [3, 2.5])
                    )
            }
            .clipShape(.capsule)
        } else if reaction.colors.count == 1 {
            Capsule()
                .fill(Color(hexString: reaction.colors[0]))
                .overlay(Capsule().strokeBorder(PsyCardsColors.fg.opacity(0.24), lineWidth: 1))
        } else {
            let c0 = Color(hexString: reaction.colors[0])
            let c1 = Color(hexString: reaction.colors[1])
            Capsule()
                .fill(
                    LinearGradient(
                        stops: [
                            .init(color: c0, location: 0.0),
                            .init(color: c0, location: 0.38),
                            .init(color: c1, location: 0.62),
                            .init(color: c1, location: 1.0),
                        ],
                        startPoint: .topLeading,
                        endPoint: .bottomTrailing
                    )
                )
                .overlay(Capsule().strokeBorder(PsyCardsColors.fg.opacity(0.24), lineWidth: 1))
        }
    }
}

private func detailSection<Content: View>(_ title: String, @ViewBuilder content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(title)
                .font(.caption.weight(.heavy))
                .tracking(1.1)
                .textCase(.uppercase)
                .foregroundStyle(PsyCardsColors.fgMute)
                .accessibilityAddTraits(.isHeader)
            content()
        }
    }
}

// MARK: - 3. Body Configurator Sheet View (`body` detail modal)

struct BodyConfigSheetView: View {
    @Environment(DataPackStore.self) private var store
    @Environment(BodyProfileStore.self) private var profile
    @Environment(LocalInfoStore.self) private var localInfo

    @State private var weightText: String = ""
    @FocusState private var weightFocused: Bool

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                // Sex selector (tap active again to deselect)
                CardTile {
                    Text(store.t("body.sex"))
                        .font(.caption.weight(.heavy))
                        .tracking(1.0)
                        .textCase(.uppercase)
                        .foregroundStyle(PsyCardsColors.fgMute)
                    HStack(spacing: 8) {
                        sexChip(.male, title: store.t("body.male"))
                        sexChip(.female, title: store.t("body.female"))
                    }
                }

                // Weight numeric input + steppers + kg/lb toggle
                CardTile {
                    HStack {
                        Text(store.t("body.weight"))
                            .font(.caption.weight(.heavy))
                            .tracking(1.0)
                            .textCase(.uppercase)
                            .foregroundStyle(PsyCardsColors.fgMute)
                        Spacer()
                        Picker(store.t("body.weight"), selection: Binding(get: { profile.unit }, set: { newUnit in
                            profile.setUnit(newUnit)
                            syncWeightText()
                        })) {
                            Text("kg").tag(BodyProfileStore.WeightUnit.kg)
                            Text("lb").tag(BodyProfileStore.WeightUnit.lb)
                        }
                        .pickerStyle(.segmented)
                        .frame(width: 112)
                    }

                    HStack(spacing: 10) {
                        Button {
                            weightFocused = false
                            profile.stepWeight(by: -1)
                            syncWeightText()
                        } label: {
                            Image(systemName: "minus")
                                .font(.body.weight(.bold))
                                .frame(width: 44, height: 44)
                        }
                        .buttonStyle(.glass)
                        .buttonBorderShape(.circle)
                        .accessibilityLabel(store.t("body.decrease"))

                        HStack(spacing: 4) {
                            TextField("70", text: $weightText)
                                .focused($weightFocused)
                                .keyboardType(.decimalPad)
                                .multilineTextAlignment(.center)
                                .font(.title2.weight(.heavy).monospacedDigit())
                                .foregroundStyle(PsyCardsColors.fg)
                                .writingToolsBehavior(.disabled)
                                .onChange(of: weightText) { _, newValue in
                                    applyTypedWeight(newValue)
                                }
                                .accessibilityIdentifier("body-weight-input")
                            Text(profile.unit.rawValue)
                                .font(.subheadline.weight(.bold))
                                .foregroundStyle(PsyCardsColors.fgMute)
                        }
                        .padding(.horizontal, 12)
                        .frame(maxWidth: .infinity, minHeight: 44)
                        .background(PsyCardsColors.fg.opacity(0.06), in: .rect(cornerRadius: 12, style: .continuous))
                        .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).strokeBorder(PsyCardsColors.tileEdge))

                        Button {
                            weightFocused = false
                            profile.stepWeight(by: 1)
                            syncWeightText()
                        } label: {
                            Image(systemName: "plus")
                                .font(.body.weight(.bold))
                                .frame(width: 44, height: 44)
                        }
                        .buttonStyle(.glass)
                        .buttonBorderShape(.circle)
                        .accessibilityLabel(store.t("body.increase"))
                    }
                }

                // Remember on this device + Clear
                CardTile {
                    Toggle(store.t("body.saveHint"), isOn: Binding(get: { profile.remember }, set: { profile.setRemember($0) }))
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(PsyCardsColors.fg)
                    if !profile.isEmpty {
                        Button(role: .destructive) {
                            weightFocused = false
                            profile.clear()
                            weightText = ""
                        } label: {
                            Text(store.t("body.clear"))
                                .font(.subheadline.weight(.bold))
                                .frame(maxWidth: .infinity, minHeight: 40)
                        }
                        .buttonStyle(.glass)
                    }
                }

                Text(store.t("body.privacyDevice"))
                    .font(.caption)
                    .foregroundStyle(PsyCardsColors.fgMute)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .padding(20)
        }
        .scrollDismissesKeyboard(.interactively)
        .onAppear(perform: syncWeightText)
    }

    private func sexChip(_ sex: BodyProfileStore.Sex, title: String) -> some View {
        let selected = profile.sex == sex
        return Button {
            profile.toggleSex(sex)
        } label: {
            Text(title)
                .font(.subheadline.weight(.bold))
                .foregroundStyle(selected ? PsyCardsColors.ink : PsyCardsColors.fg)
                .frame(maxWidth: .infinity, minHeight: 44)
                .background(
                    Capsule().fill(selected ? PsyCardsColors.fg : PsyCardsColors.fg.opacity(0.08))
                )
                .overlay(Capsule().strokeBorder(selected ? .clear : PsyCardsColors.tileEdge))
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? [.isSelected] : [])
        .accessibilityIdentifier("body-sex-\(sex.rawValue)")
    }

    private func syncWeightText() {
        if let w = profile.displayWeight {
            weightText = "\(Int(w.rounded()))"
        } else {
            weightText = ""
        }
    }

    private func applyTypedWeight(_ raw: String) {
        let cleaned = raw.trimmingCharacters(in: .whitespacesAndNewlines).replacingOccurrences(of: ",", with: ".")
        if cleaned.isEmpty {
            profile.setDisplayWeight(nil)
            return
        }
        if let val = Double(cleaned) {
            profile.setDisplayWeight(val)
        }
    }
}

// MARK: - Shared Detail Components

/// Bottom country selector bar shown on every detail card with country-specific info.
private struct CountryDetailFooterBar: View {
    @Environment(DataPackStore.self) private var store

    var body: some View {
        VStack(spacing: 0) {
            Divider().opacity(0.35)
            HStack(spacing: 8) {
                Image("Logo")
                    .resizable()
                    .scaledToFit()
                    .frame(width: 15, height: 15)
                    .clipShape(.rect(cornerRadius: 3.5, style: .continuous))
                Text(store.t("card.brand"))
                    .font(.caption.weight(.bold))
                    .foregroundStyle(PsyCardsColors.fgMute)
                Spacer(minLength: 8)
                CountryMenu()
            }
            .padding(.horizontal, 18)
            .padding(.vertical, 10)
            .background(.ultraThinMaterial)
        }
    }
}

struct SourceRow: View {
    let source: CardSource

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            if let url = source.link {
                Link(destination: url) {
                    HStack(alignment: .firstTextBaseline, spacing: 4) {
                        Text(source.title)
                            .font(.subheadline.weight(.semibold))
                            .underline(color: PsyCardsColors.fg.opacity(0.35))
                            .multilineTextAlignment(.leading)
                        PhIcon("arrow-up-right-bold", size: 10)
                            .opacity(0.6)
                    }
                }
                .tint(PsyCardsColors.fg)
            } else {
                Text(source.title)
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(PsyCardsColors.fg)
            }
            Text([source.author, source.publication].compactMap { $0 }.joined(separator: ", "))
                .font(.caption)
                .foregroundStyle(PsyCardsColors.fgMute)
        }
        .accessibilityElement(children: .combine)
    }
}

/// "Contribute on GitHub" (web `CardContribute.astro`, origin-aware).
struct ContributeFooter: View {
    @Environment(DataPackStore.self) private var store
    var isExtension: Bool = false

    private var repoURL: URL {
        isExtension
            ? URL(string: "https://github.com/raphaelsaunier/psy.cards")!
            : URL(string: "https://github.com/TripSit/drugs")!
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Link(destination: repoURL) {
                HStack(spacing: 8) {
                    Text(store.t("footer.contributeOn"))
                    PhIcon("github-logo-fill", size: 18)
                    Text("GitHub").fontWeight(.bold)
                }
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(PsyCardsColors.fg)
                .padding(.horizontal, 16)
                .frame(minHeight: 44)
            }
            .buttonStyle(.glass)
            Text(store.t(isExtension ? "review.extensionContributeNote" : "cardContribute.communityNote"))
                .font(.caption)
                .foregroundStyle(PsyCardsColors.fgMute)
                .fixedSize(horizontal: false, vertical: true)
            if !isExtension {
                Text(linkLine(store.t("cardContribute.chartIssuePrefix"), link: store.t("cardContribute.chartIssueLink"), url: "https://github.com/raphaelsaunier/psy.cards"))
                    .font(.caption)
                    .foregroundStyle(PsyCardsColors.fgMute)
                    .tint(PsyCardsColors.fg)
            }
        }
    }
}

/// Plain text followed by an underlined link.
func linkLine(_ prefix: String, link: String, url: String) -> AttributedString {
    var linked = AttributedString(link)
    linked.link = URL(string: url)
    linked.underlineStyle = .single
    return AttributedString(prefix) + linked
}

// MARK: - Market Cart Sheet ("Your cart is empty, by law", web scripts/market-cart.ts)

struct MarketCartSheet: View {
    @Environment(DataPackStore.self) private var store
    @Environment(LocalInfoStore.self) private var localInfo
    @Environment(\.dismiss) private var dismiss
    let card: SubstanceCardData

    private var displayName: String { PsyCardsColors.formattedDisplayName(card.displayName) }

    var body: some View {
        let country = localInfo.current
        let code = localInfo.code
        let countryName = code.map { localInfo.name(of: $0, locale: store.swiftLocale) }
        let legal = country?.substances[card.key]
        let isLegal = legal?.status == .legal

        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    HStack(alignment: .top, spacing: 12) {
                        PhIcon("shopping-cart-simple-fill", size: 24)
                            .foregroundStyle(PsyCardsColors.fg)
                            .frame(width: 44, height: 44)
                            .background(PsyCardsColors.fg.opacity(0.08), in: .circle)
                        VStack(alignment: .leading, spacing: 4) {
                            Text(displayName)
                                .font(.caption.weight(.heavy))
                                .tracking(1.0)
                                .textCase(.uppercase)
                                .foregroundStyle(PsyCardsColors.fgMute)
                            Text(store.t(isLegal ? "cart.titleLegal" : "cart.title"))
                                .font(.title3.weight(.heavy))
                                .foregroundStyle(PsyCardsColors.fg)
                            Text(store.t(isLegal ? "cart.leadLegal" : "cart.lead"))
                                .font(.footnote)
                                .foregroundStyle(PsyCardsColors.fgMute)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                    }

                    if let country, let countryName {
                        let items = (country.market?.items ?? []).filter { $0.substance == card.key }
                        let currency = country.market?.currency ?? "EUR"
                        let checking = localInfo.allOrganisations(for: card.key)
                            .filter { $0.services.contains("drug-checking") && $0.link != nil }
                            .prefix(4)
                        let reform = (country.advocacy ?? []).prefix(4)

                        // Legal status
                        CardTile {
                            cartHeading(store.t("cart.status", ["country": countryName]))
                            if let legal {
                                HStack(alignment: .top, spacing: 8) {
                                    LegalStatusPill(status: legal.status)
                                    if let note = legal.note, !note.isEmpty {
                                        Text(note)
                                            .font(.footnote)
                                            .foregroundStyle(PsyCardsColors.inkSoft)
                                            .fixedSize(horizontal: false, vertical: true)
                                    }
                                }
                            } else {
                                Text(store.t("cart.statusUnknown", ["country": countryName]))
                                    .font(.footnote)
                                    .foregroundStyle(PsyCardsColors.fgMute)
                            }
                        }

                        // Street price
                        let priceRows = items.compactMap { formatPriceLine($0, currency: currency) }
                        CardTile {
                            cartHeading(store.t("cart.price"))
                            if priceRows.isEmpty {
                                Text(store.t("cart.noPrice", ["country": countryName]))
                                    .font(.footnote)
                                    .foregroundStyle(PsyCardsColors.fgMute)
                            } else {
                                ForEach(Array(priceRows.prefix(3).enumerated()), id: \.offset) { _, row in
                                    VStack(alignment: .leading, spacing: 1) {
                                        Text(row.value)
                                            .font(.subheadline.weight(.bold).monospacedDigit())
                                            .foregroundStyle(PsyCardsColors.fg)
                                        Text(row.meta)
                                            .font(.caption2)
                                            .foregroundStyle(PsyCardsColors.fgMute)
                                    }
                                }
                            }
                        }

                        // Purity
                        let purityRows = items.compactMap { formatPurityLine($0) }
                        if !purityRows.isEmpty {
                            CardTile {
                                cartHeading(store.t("cart.purity"))
                                ForEach(Array(purityRows.prefix(3).enumerated()), id: \.offset) { _, row in
                                    VStack(alignment: .leading, spacing: 1) {
                                        Text(row.value)
                                            .font(.subheadline.weight(.bold).monospacedDigit())
                                            .foregroundStyle(PsyCardsColors.fg)
                                        Text(row.meta)
                                            .font(.caption2)
                                            .foregroundStyle(PsyCardsColors.fgMute)
                                    }
                                }
                            }
                        }

                        // Drug checking
                        CardTile {
                            cartHeading(store.t("cart.checking"))
                            if !checking.isEmpty {
                                ForEach(Array(checking)) { org in
                                    if let link = org.link {
                                        Link(destination: link) {
                                            HStack(spacing: 4) {
                                                Text(org.scope == "regional" && org.city != nil ? "\(org.name), \(org.city!)" : org.name)
                                                    .font(.footnote.weight(.semibold))
                                                PhIcon("arrow-up-right-bold", size: 10).opacity(0.65)
                                            }
                                        }
                                    }
                                }
                            } else {
                                Text(country.drugChecking ?? store.t("cart.noChecking", ["country": countryName]))
                                    .font(.footnote)
                                    .foregroundStyle(PsyCardsColors.fgMute)
                                    .fixedSize(horizontal: false, vertical: true)
                            }
                        }

                        // Reform organisations
                        CardTile {
                            cartHeading(store.t("cart.reform"))
                            if !reform.isEmpty {
                                VStack(alignment: .leading, spacing: 8) {
                                    ForEach(Array(reform)) { org in
                                        VStack(alignment: .leading, spacing: 2) {
                                            if let link = org.link {
                                                Link(destination: link) {
                                                    HStack(spacing: 4) {
                                                        Text(org.name)
                                                            .font(.footnote.weight(.bold))
                                                        PhIcon("arrow-up-right-bold", size: 10).opacity(0.65)
                                                    }
                                                }
                                            } else {
                                                Text(org.name)
                                                    .font(.footnote.weight(.bold))
                                                    .foregroundStyle(PsyCardsColors.fg)
                                            }
                                            if let desc = org.description(locale: store.locale) {
                                                Text(desc)
                                                    .font(.caption)
                                                    .foregroundStyle(PsyCardsColors.fgMute)
                                                    .fixedSize(horizontal: false, vertical: true)
                                            }
                                        }
                                    }
                                }
                            } else {
                                Text(store.t("cart.noReform", ["country": countryName]))
                                    .font(.footnote)
                                    .foregroundStyle(PsyCardsColors.fgMute)
                            }
                        }
                    } else {
                        CardTile {
                            Text(store.t("cart.noCountry"))
                                .font(.subheadline)
                                .foregroundStyle(PsyCardsColors.inkSoft)
                            CountryMenu()
                        }
                    }
                }
                .padding(20)
            }
            .safeAreaInset(edge: .bottom) {
                CountryDetailFooterBar()
            }
            .navigationTitle(store.t("card.cart"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button(role: .close) { dismiss() }
                        .accessibilityLabel(store.t("layout.close"))
                }
            }
        }
    }

    private func cartHeading(_ text: String) -> some View {
        Text(text)
            .font(.caption2.weight(.heavy))
            .tracking(1.0)
            .textCase(.uppercase)
            .foregroundStyle(PsyCardsColors.fgMute)
    }

    private func formatMoney(_ value: Double, currency: String) -> String {
        let formatter = NumberFormatter()
        formatter.numberStyle = .currency
        formatter.currencyCode = currency
        formatter.locale = store.swiftLocale
        formatter.maximumFractionDigits = value.truncatingRemainder(dividingBy: 1) == 0 ? 0 : 2
        return formatter.string(from: NSNumber(value: value)) ?? "\(value) \(currency)"
    }

    private func formatPriceLine(_ item: LocalPriceItem, currency: String) -> (value: String, meta: String)? {
        guard let p = item.price else { return nil }
        let unit = store.t("cart.units.\(item.unit)")
        let perUnit = store.t("cart.per", ["unit": unit])
        let value: String
        let kind: String
        if let v = p.typical ?? p.median ?? p.mean ?? p.mode {
            let kindKey = p.typical != nil ? "typical" : p.median != nil ? "median" : p.mean != nil ? "mean" : "mode"
            let range = (p.min != nil && p.max != nil && p.min != p.max) ? " (\(formatMoney(p.min!, currency: currency))–\(formatMoney(p.max!, currency: currency)))" : ""
            value = "\(formatMoney(v, currency: currency)) \(perUnit)\(range)"
            kind = store.t("cart.stats.\(kindKey)")
        } else if let lo = p.min, let hi = p.max {
            value = "\(formatMoney(lo, currency: currency))–\(formatMoney(hi, currency: currency)) \(perUnit)"
            kind = store.t("cart.stats.range")
        } else if let hi = p.max {
            value = "≤ \(formatMoney(hi, currency: currency)) \(perUnit)"
            kind = store.t("cart.stats.max")
        } else {
            return nil
        }
        let product = store.t("cart.products.\(item.productKey)")
        let sourceLine = store.t("cart.priceSource", ["source": item.sourceTitle, "year": String(item.year)])
        return (value, "\(product) · \(kind) · \(sourceLine)")
    }

    private func formatPurityLine(_ item: LocalPriceItem) -> (value: String, meta: String)? {
        guard let p = item.purity else { return nil }
        func fmt(_ v: Double) -> String {
            let digits = v.truncatingRemainder(dividingBy: 1) == 0 ? 0 : 1
            return p.unit == "%" ? "\(store.number(v, digits: digits))%" : "\(store.number(v, digits: digits)) \(p.unit)"
        }
        let value: String
        let kind: String
        if let v = p.typical ?? p.median ?? p.mean ?? p.mode {
            let kindKey = p.typical != nil ? "typical" : p.median != nil ? "median" : p.mean != nil ? "mean" : "mode"
            let range = (p.min != nil && p.max != nil && p.min != p.max) ? " (\(fmt(p.min!))–\(fmt(p.max!)))" : ""
            value = "\(fmt(v))\(range)"
            kind = store.t("cart.stats.\(kindKey)")
        } else if let lo = p.min, let hi = p.max {
            value = "\(fmt(lo))–\(fmt(hi))"
            kind = store.t("cart.stats.range")
        } else if let hi = p.max {
            value = "≤ \(fmt(hi))"
            kind = store.t("cart.stats.max")
        } else {
            return nil
        }
        let product = store.t("cart.products.\(item.productKey)")
        let sourceLine = store.t("cart.priceSource", ["source": item.sourceTitle, "year": String(item.year)])
        return (value, "\(product) · \(kind) · \(sourceLine)")
    }
}

struct ComboStatusRow: View {
    let group: ComboStatusGroup
    let onSelect: (String) -> Void

    @ScaledMetric(relativeTo: .subheadline) private var labelWidth: CGFloat = 118

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            HStack(alignment: .top, spacing: 8) {
                StatusIcon(name: group.icon, size: 15)
                    .foregroundStyle(PsyCardsColors.ink(onStatus: group.statusKey))
                    .frame(width: 26, height: 26)
                    .background(PsyCardsColors.status(group.statusKey), in: .rect(cornerRadius: 7, style: .continuous))
                Text(group.label)
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(PsyCardsColors.fg)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .frame(width: labelWidth, alignment: .leading)

            FlowLayout(spacing: 4, lineSpacing: 6) {
                ForEach(Array(group.partners.enumerated()), id: \.element.id) { index, partner in
                    Button {
                        onSelect(partner.key)
                    } label: {
                        let separator = index < group.partners.count - 1 ? "," : ""
                        HStack(spacing: 3) {
                            Text(partner.name)
                                .underline(
                                    true,
                                    pattern: partner.isUnreviewed ? .dot : .solid,
                                    color: partner.isUnreviewed ? PsyCardsColors.unreviewedBadgeBorder : PsyCardsColors.fg.opacity(0.35)
                                )
                                .foregroundStyle(partner.isUnreviewed ? PsyCardsColors.fgMute : PsyCardsColors.fg)
                            if let slang = partner.primarySlang {
                                Text("(\(slang))")
                                    .font(.caption)
                                    .foregroundStyle(PsyCardsColors.fgMute)
                            }
                            if !separator.isEmpty {
                                Text(separator)
                                    .foregroundStyle(PsyCardsColors.fgMute)
                            }
                        }
                        .frame(minHeight: 32)
                    }
                    .font(.subheadline)
                    .buttonStyle(.plain)
                    .accessibilityLabel(partner.primarySlang.map { "\(partner.name) (\($0)), \(group.label)" } ?? "\(partner.name), \(group.label)")
                }
            }
            .padding(.top, 1)
        }
        .accessibilityElement(children: .contain)
    }
}
