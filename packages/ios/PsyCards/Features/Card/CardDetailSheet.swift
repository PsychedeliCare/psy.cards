import SwiftUI

/// Presents any of the 12 Level-1 substance detail modals (and, for `.effects`,
/// pushes Level-2 `SubjectiveExperienceView` on a `NavigationStack`) inside a
/// native iOS 26 Liquid Glass sheet.
struct CardDetailSheet: View {
    @Environment(DataPackStore.self) private var store
    @Environment(BodyProfileStore.self) private var profile
    @Environment(LocalInfoStore.self) private var localInfo
    @Environment(\.dismiss) private var dismiss

    let substance: Substance
    let card: SubstanceCardData
    let presentation: CardDetailPresentation
    let onSelectCombo: (String) -> Void
    let onNavigateToSubstance: (String) -> Void

    @State private var effectPath: [String] = []
    @State private var didApplyInitialEffect = false

    private var hue: Color { PsyCardsColors.group(card.group) }
    private var displayName: String { PsyCardsColors.formattedDisplayName(card.displayName) }

    var body: some View {
        NavigationStack(path: $effectPath) {
            detailContent
                .navigationTitle(navigationTitle)
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .topBarTrailing) {
                        Button(role: .close) { dismiss() }
                            .accessibilityLabel(store.t("layout.close"))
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
        case .combinations: "\(displayName) · \(store.t("substanceCard.combos"))"
        case .dependence: "\(displayName) · \(store.t("card.dependence"))"
        case .help: "\(displayName) · \(store.t("card.help"))"
        case .emergency: "\(displayName) · \(store.t("card.emergency"))"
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

                if !card.details.links.isEmpty {
                    detailSection(store.t("substanceCard.more")) {
                        FlowLayout(spacing: 10, lineSpacing: 8) {
                            if let url = card.details.links.experiences.flatMap(URL.init(string:)) {
                                externalPillLink(store.t("substanceCard.tripReports"), url: url)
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
                if let note = card.doseNote ?? card.details.doseNote {
                    Text(note)
                        .font(.footnote)
                        .foregroundStyle(PsyCardsColors.fgMute)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            .padding(20)
        }
    }

    // MARK: 4. LD50 / Toxicity margin

    private var ld50Detail: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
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
                    }
                    if let note = card.content.marginNote {
                        Text(note)
                            .font(.footnote)
                            .foregroundStyle(PsyCardsColors.inkSoft)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }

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

    // MARK: 8. Combinations

    private var combinationsDetail: some View {
        let groups = store.comboGroups(for: card.key)
        return ScrollView {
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
        let orgs = localInfo.organisations(for: card.key)
        return ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                ForEach(orgs) { org in
                    CardTile {
                        OrganisationRow(organisation: org, hue: hue)
                    }
                }
            }
            .padding(20)
        }
    }

    // MARK: 11. Emergency ("Will police come?")

    private var emergencyDetail: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                if let calling = localInfo.current?.callingForHelp {
                    CardTile(
                        tint: PsyCardsColors.emergency.opacity(0.1),
                        edge: PsyCardsColors.emergency.opacity(0.35)
                    ) {
                        TileHeading(
                            icon: "siren-fill",
                            title: store.t("card.policeQuestion"),
                            iconColor: PsyCardsColors.emergencyIcon,
                            textColor: PsyCardsColors.emergencyInk
                        )
                        Text(calling)
                            .font(.body)
                            .foregroundStyle(PsyCardsColors.fg)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
                Text(store.t("card.legalDisclaimer"))
                    .font(.caption)
                    .foregroundStyle(PsyCardsColors.fgMute)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .padding(20)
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

                // Country selector row
                if !localInfo.countries.isEmpty {
                    CardTile {
                        HStack {
                            Label(store.t("country.title"), systemImage: "globe.europe.africa.fill")
                                .font(.subheadline.weight(.bold))
                                .foregroundStyle(PsyCardsColors.fg)
                            Spacer()
                            CountryMenu()
                        }
                        Text(store.t("country.hint"))
                            .font(.caption)
                            .foregroundStyle(PsyCardsColors.fgMute)
                            .fixedSize(horizontal: false, vertical: true)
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
