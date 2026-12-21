import SwiftUI

// MARK: - Front: dose & timing (A6 bento parity with web CardFront.astro)

struct CardFrontView: View {
    @Environment(DataPackStore.self) private var store
    @Environment(BodyProfileStore.self) private var profile
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    let card: SubstanceCardData
    let moleculeAsset: String?
    var showsShadow: Bool = true
    var preview: Bool = false
    let onFlip: () -> Void
    let onOpenDetail: (CardDetailRoute) -> Void
    var onSpin: (() -> Void)? = nil

    @State private var chipsSettled = false
    @ScaledMetric(relativeTo: .largeTitle) private var displayTitleLarge: CGFloat = 32
    @ScaledMetric(relativeTo: .title) private var displayTitleCompact: CGFloat = 25
    @ScaledMetric(relativeTo: .title2) private var personalValueLarge: CGFloat = 22
    @ScaledMetric(relativeTo: .title3) private var personalValueCompact: CGFloat = 18

    private var content: CardContent { card.content }
    private var face: Color { PsyCardsColors.cardFace(card.group, side: .front, unreviewed: card.isUnreviewed) }
    private var hue: Color {
        let base = PsyCardsColors.group(card.group)
        return card.isUnreviewed ? PsyCardsColors.ink3.mix(with: base, by: 0.48, in: .perceptual) : base
    }
    private var formattedName: String { PsyCardsColors.formattedDisplayName(card.displayName) }

    private var isPerKgChart: Bool {
        if case .perKgChart = card.personal { true } else { false }
    }

    private var showDoseTip: Bool {
        card.primary?.chartable == true && content.dose != nil && !isPerKgChart
    }

    private var showPersonalTile: Bool { card.personal != nil || showDoseTip }
    private var effects: [CardEffect] { content.effects ?? [] }
    private var effectCurve: EffectCurve? { EffectCurveMath.buildEffectCurve(card.timing) }
    private var showTimelineTile: Bool { effectCurve != nil || card.hasTiming }

    var body: some View {
        CardSurface(card: card, side: .front, showsShadow: showsShadow) {
            header
        } sheet: {
            sheetContent
        }
        .onAppear {
            guard !preview, !reduceMotion, !chipsSettled else {
                chipsSettled = true
                return
            }
            chipsSettled = true
        }
    }

    private var sheetContent: some View {
        VStack(alignment: .leading, spacing: 7) {
            metaRow

            if card.isUnreviewed {
                UnreviewedBanner(
                    variant: .card,
                    verificationStatus: card.verificationStatus,
                    lastUpdated: card.lastUpdated
                )
            }

            doseTile

            if showPersonalTile && content.spacing != nil {
                AdaptiveTilePair(weights: [7, 5]) {
                    personalTile
                    if let spacing = content.spacing {
                        SpacingTile(card: card, spacing: spacing, hue: hue) {
                            onOpenDetail(.spacing)
                        }
                    }
                }
            } else if showPersonalTile {
                personalTile
            } else if let spacing = content.spacing {
                SpacingTile(card: card, spacing: spacing, hue: hue) {
                    onOpenDetail(.spacing)
                }
            }

            if showTimelineTile && !effects.isEmpty {
                AdaptiveTilePair(weights: [7, 5]) {
                    effectsOverTimeTile
                    effectsTile
                }
            } else if showTimelineTile {
                effectsOverTimeTile
            } else if !effects.isEmpty {
                effectsTile
            }

            if let prepare = content.prepare {
                prepareTile(prepare)
            }

            Spacer(minLength: 0)
            if !preview {
                CardFooter(
                    sourcesAction: { onOpenDetail(.about) },
                    flipTitle: store.t("card.flipToSafety"),
                    flipIcon: "arrows-clockwise-bold",
                    prominent: true,
                    onFlip: onFlip,
                    onSpin: onSpin
                )
            }
        }
        .padding(.horizontal, 12)
        .padding(.top, 11)
        .padding(.bottom, 10)
    }

    // MARK: Header (glowing white molecule & white title inside the coloured outer frame)

    private var header: some View {
        Button {
            if !preview { onOpenDetail(.about) }
        } label: {
            ZStack(alignment: .trailing) {
                if let moleculeAsset {
                    ZStack {
                        Circle()
                            .fill(
                                RadialGradient(
                                    colors: [.white.opacity(0.24), .white.opacity(0.08), .clear],
                                    center: .center,
                                    startRadius: 0,
                                    endRadius: 42
                                )
                            )
                            .frame(width: 84, height: 84)
                        Image(moleculeAsset)
                            .renderingMode(.template)
                            .resizable()
                            .scaledToFit()
                            .foregroundStyle(.white)
                            .frame(width: 68, height: 68)
                            .opacity(card.isUnreviewed ? 0.72 : 0.92)
                            .shadow(color: .white.opacity(0.72), radius: 2.5)
                            .shadow(color: .white.opacity(0.4), radius: 8)
                    }
                    .padding(.trailing, 34)
                    .allowsHitTesting(false)
                    .accessibilityHidden(true)
                }

                HStack(alignment: .center, spacing: 8) {
                    Text(formattedName)
                        .font(.system(size: formattedName.count > 11 ? displayTitleCompact : displayTitleLarge, weight: .heavy))
                        .tracking(formattedName.count > 11 ? -0.6 : -1.1)
                        .foregroundStyle(.white)
                        .shadow(color: .black.opacity(0.2), radius: 2, y: 1)
                        .lineLimit(2)
                        .minimumScaleFactor(0.72)
                        .multilineTextAlignment(.leading)
                    Spacer(minLength: 4)
                    if !preview {
                        PhIcon("info-bold", size: 13)
                            .foregroundStyle(.white.opacity(0.94))
                            .frame(width: 30, height: 30)
                            .background(.white.opacity(0.18), in: .circle)
                            .overlay(Circle().strokeBorder(.white.opacity(0.32), lineWidth: 1))
                    }
                }
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 8)
            .frame(minHeight: 54, alignment: .leading)
            .frame(maxWidth: .infinity, alignment: .leading)
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .allowsHitTesting(!preview)
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(preview ? [.isHeader] : [.isHeader, .isButton])
        .accessibilityHint(store.t("card.details", ["name": formattedName]))
        .accessibilityIdentifier("card-header-about")
    }

    private var metaRow: some View {
        let shownAliases = Array(card.aliases.prefix(4))
        let extraAliases = max(0, card.aliases.count - shownAliases.count)
        return FlowLayout(spacing: 6, lineSpacing: 4) {
            Text(card.groupLabel)
                .font(.caption2.weight(.heavy))
                .tracking(1.0)
                .textCase(.uppercase)
                .foregroundStyle(card.isUnreviewed ? PsyCardsColors.fg : PsyCardsColors.ink)
                .padding(.horizontal, 8)
                .padding(.vertical, 3)
                .background(hue, in: .capsule)
            if !shownAliases.isEmpty {
                let suffix = extraAliases > 0 ? " · +\(extraAliases)" : ""
                Text(shownAliases.joined(separator: " · ") + suffix)
                    .font(.footnote)
                    .foregroundStyle(PsyCardsColors.fgMute)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .padding(.bottom, 1)
    }

    // MARK: Dose (with LD50, Body & Routes header controls)

    private var markerValue: Double? {
        guard case let .mgPerKg(male, female) = card.personal,
              let sex = profile.sex, let weight = profile.weightKg else { return nil }
        return PersonalDoseMath.upperLimitMg(weightKg: weight, mgPerKg: sex == .male ? male : female)
    }

    private var perKgWeight: Double? {
        card.primary?.isPerKg == true ? profile.weightKg : nil
    }

    private var hasDoseDetail: Bool {
        !card.otherRoutes.isEmpty || card.doseNote != nil || card.primary != nil
    }

    private var doseTile: some View {
        CardTile {
            ViewThatFits(in: .horizontal) {
                HStack(spacing: 6) {
                    doseHeadingGroup
                    Spacer(minLength: 4)
                    doseHeaderControls
                }
                VStack(alignment: .leading, spacing: 6) {
                    doseHeadingGroup
                    HStack {
                        doseHeaderControls
                        Spacer(minLength: 0)
                    }
                }
            }
            if let primary = card.primary {
                RouteLabel(
                    chart: primary,
                    unitOverride: perKgWeight.map { "mg · \(store.number($0)) kg" }
                )
            }
            if let primary = card.primary, primary.chartable {
                DoseScaleView(chart: primary, face: face, weightKg: perKgWeight, markerValue: markerValue)
                    .padding(.horizontal, 2)
            } else if let primary = card.primary, let rows = primary.rows {
                DoseListView(rows: rows)
            } else if let dose = content.dose {
                Text(dose)
                    .font(.subheadline)
                    .foregroundStyle(PsyCardsColors.fg)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
    }

    private var doseHeadingGroup: some View {
        HStack(spacing: 6) {
            TileHeading(icon: "scales-fill", title: store.t("card.dose"), iconColor: hue)
                .layoutPriority(1)
            if let reference = card.referenceName, card.primary?.chartable == true {
                Text(reference)
                    .font(.caption2.weight(.bold))
                    .foregroundStyle(PsyCardsColors.fg)
                    .padding(.horizontal, 7)
                    .padding(.vertical, 2)
                    .background(hue.opacity(0.22), in: .capsule)
                    .lineLimit(1)
                    .accessibilityLabel(store.t("card.reference", ["name": reference]))
            }
        }
    }

    private var doseHeaderControls: some View {
        HStack(spacing: 4) {
            // 1. LD50 / Toxicity Margin button
            Button {
                onOpenDetail(.ld50)
            } label: {
                HStack(spacing: 3) {
                    PhIcon(card.marginDanger ? "warning-fill" : "skull-fill", size: 12)
                    Text("LD₅₀")
                        .font(.caption2.weight(.heavy))
                        .lineLimit(1)
                }
                .fixedSize()
                .foregroundStyle(card.marginDanger ? PsyCardsColors.emergencyInk : PsyCardsColors.fg)
                .padding(.horizontal, 8)
                .frame(minHeight: 28)
                .background(
                    Capsule().fill(card.marginDanger ? PsyCardsColors.emergency.opacity(0.22) : PsyCardsColors.fg.opacity(0.08))
                )
                .overlay(
                    Capsule().strokeBorder(card.marginDanger ? PsyCardsColors.emergency.opacity(0.55) : PsyCardsColors.tileEdge, lineWidth: 1)
                )
                .frame(minWidth: 44, minHeight: 44)
                .contentShape(.rect)
            }
            .buttonStyle(.plain)
            .accessibilityLabel(store.t("card.margin"))
            .accessibilityInputLabels(["LD50", "Toxicity", store.t("card.margin")])
            .accessibilityIdentifier("margin-compare")

            // 2. Body configurator button (shows configured dot when sex or weight is set)
            Button {
                onOpenDetail(.body)
            } label: {
                ZStack(alignment: .topTrailing) {
                    PhIcon("user-fill", size: 13)
                        .foregroundStyle(profile.isEmpty ? PsyCardsColors.fg : hue)
                        .frame(width: 30, height: 28)
                        .background(
                            Capsule().fill(profile.isEmpty ? PsyCardsColors.fg.opacity(0.08) : hue.opacity(0.2))
                        )
                        .overlay(
                            Capsule().strokeBorder(profile.isEmpty ? PsyCardsColors.tileEdge : hue.opacity(0.5), lineWidth: 1)
                        )
                    if !profile.isEmpty {
                        Circle()
                            .fill(hue)
                            .frame(width: 7, height: 7)
                            .overlay(Circle().strokeBorder(face, lineWidth: 1.5))
                            .offset(x: 1, y: -1)
                    }
                }
                .frame(minWidth: 44, minHeight: 44)
                .contentShape(.rect)
            }
            .buttonStyle(.plain)
            .accessibilityLabel(store.t("body.title"))
            .accessibilityValue(bodyProfileSummary)
            .accessibilityInputLabels([store.t("body.title"), "Body", "Personalise"])
            .accessibilityIdentifier("dose-body-button")

            // 3. Routes / Dose details button
            if hasDoseDetail {
                Button {
                    onOpenDetail(.doses)
                } label: {
                    HStack(spacing: 3) {
                        if !card.otherRoutes.isEmpty {
                            Text(store.t("card.otherRoutesCount", ["count": "\(card.otherRoutes.count)"]))
                                .font(.caption2.weight(.heavy))
                            PhIcon("caret-down-bold", size: 10)
                        } else {
                            PhIcon("info-bold", size: 12)
                        }
                    }
                    .foregroundStyle(PsyCardsColors.fg)
                    .padding(.horizontal, card.otherRoutes.isEmpty ? 0 : 8)
                    .frame(minWidth: 28, minHeight: 28)
                    .background(Capsule().fill(PsyCardsColors.fg.opacity(0.08)))
                    .overlay(Capsule().strokeBorder(PsyCardsColors.tileEdge, lineWidth: 1))
                    .frame(minWidth: 44, minHeight: 44)
                    .contentShape(.rect)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(card.otherRoutes.isEmpty ? store.t("substanceCard.doses") : "\(store.t("card.otherRoutes")) (\(card.otherRoutes.count))")
                .accessibilityInputLabels([store.t("card.otherRoutes"), "Routes", store.t("substanceCard.doses")])
                .accessibilityIdentifier("other-routes")
            }
        }
    }

    private var bodyProfileSummary: String {
        var parts: [String] = []
        if let sex = profile.sex {
            parts.append(store.t(sex == .male ? "body.male" : "body.female"))
        }
        if let weight = profile.displayWeight {
            parts.append("\(store.number(weight)) \(profile.unit.rawValue)")
        }
        return parts.joined(separator: ", ")
    }

    // MARK: Personal ("For you" / "Start low")

    @ViewBuilder
    private var personalTile: some View {
        if let personal = card.personal {
            TappableCardTile(grows: true, action: { onOpenDetail(.body) }) {
                HStack(spacing: 4) {
                    TileHeading(icon: "user-fill", title: store.t("card.forYou"), iconColor: hue)
                    Spacer(minLength: 4)
                    PhIcon("sliders-horizontal-bold", size: 13)
                        .foregroundStyle(PsyCardsColors.fgMute)
                }
                personalBody(personal)
            }
            .accessibilityElement(children: .combine)
            .accessibilityHint(store.t("body.hint"))
            .accessibilityIdentifier("tile-personal")
        } else {
            CardTile(grows: true) {
                TileHeading(icon: "sparkle-fill", title: store.t("card.startLow"), iconColor: hue)
                if let dose = content.dose {
                    tileText(dose)
                }
            }
            .accessibilityElement(children: .combine)
        }
    }

    @ViewBuilder
    private func personalBody(_ personal: PersonalDose) -> some View {
        if case let .referenceWeight(reference) = personal {
            let lighter = profile.weightKg.map { PersonalDoseMath.lighterThanPct(referenceKg: reference, weightKg: $0) }
            let lighterLine = Text(lighterText(lighter).map { " " + $0 } ?? "").foregroundStyle(PsyCardsColors.fg).bold()
            Text("\(store.t("card.refWeight", ["weight": store.number(reference)]))\(lighterLine)")
                .font(.footnote)
                .foregroundStyle(PsyCardsColors.inkSoft)
                .fixedSize(horizontal: false, vertical: true)
        } else if let result = PersonalResult.make(personal, profile: profile.snapshot, store: store) {
            VStack(alignment: .leading, spacing: 2) {
                Text(result.value)
                    .font(.system(size: result.value.count > 9 ? personalValueCompact : personalValueLarge, weight: .heavy).monospacedDigit())
                    .tracking(-0.5)
                    .foregroundStyle(PsyCardsColors.fg)
                    .lineLimit(1)
                    .minimumScaleFactor(0.65)
                    .contentTransition(.numericText())
                Text(result.label)
                    .font(.caption.weight(.bold))
                    .foregroundStyle(PsyCardsColors.fg)
                Text(result.formula)
                    .font(.caption2.monospacedDigit())
                    .foregroundStyle(PsyCardsColors.fgMute)
                    .padding(.top, 2)
                    .contentTransition(.numericText())
            }
            .animation(.snappy, value: result)
        } else {
            switch personal {
            case .bac: tileText(store.t("card.setBody"))
            case .caffeine: tileText(store.t("card.setWeight"))
            default: if let dose = content.dose { tileText(dose) }
            }
        }
    }

    private func lighterText(_ pct: Int?) -> String? {
        guard let pct else { return nil }
        return pct >= 5 ? store.t("card.lighter", ["pct": "\(pct)"]) : store.t("card.notLighter")
    }

    // MARK: Effects over time (compact 26+6 bar curve -> opens .timeline)

    private var effectsOverTimeTile: some View {
        let onsetText = card.timing.onset.map { EffectCurveMath.formatTimingRange($0, locale: store.swiftLocale) }
        let totalText = card.timing.duration.map { EffectCurveMath.formatTimingRange($0, locale: store.swiftLocale) }
        let peakHours = EffectCurveMath.buildEffectTimeline(card.timing).map { $0.peakEnd - $0.peakStart }
        let peakText = peakHours.map { EffectCurveMath.formatApproxHours($0, locale: store.swiftLocale) }

        return TappableCardTile(grows: true, action: { onOpenDetail(.timeline) }) {
            HStack(spacing: 4) {
                TileHeading(icon: "clock-fill", title: store.t("card.effectsOverTime"), iconColor: hue)
                Spacer(minLength: 4)
                PhIcon("arrows-out-simple-bold", size: 12)
                    .foregroundStyle(PsyCardsColors.fgMute)
            }
            if let curve = effectCurve {
                EffectMiniCurveView(curve: curve, hue: hue, isLSD: card.key == "lsd", preview: preview)
                    .frame(height: 36)
            }
            HStack(alignment: .top, spacing: 8) {
                if let onsetText {
                    timingStat(label: store.t("card.phaseOnset"), value: onsetText.value, unit: onsetText.unit)
                }
                if let peakText {
                    timingStat(label: store.t("card.phasePeak"), value: "≈ \(peakText.value)", unit: peakText.unit)
                }
                if let totalText {
                    timingStat(label: store.t("timeline.total"), value: totalText.value, unit: totalText.unit)
                }
            }
        }
        .accessibilityElement(children: .combine)
        .accessibilityHint(store.t("timeline.open"))
        .accessibilityInputLabels(["Timeline", store.t("card.effectsOverTime")])
        .accessibilityIdentifier("tile-timeline")
    }

    private func timingStat(label: String, value: String, unit: String) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(label)
                .font(.caption2.weight(.semibold))
                .foregroundStyle(PsyCardsColors.fgMute)
                .lineLimit(1)
            let unitPart = Text(" \(unit)").font(.caption2.weight(.semibold)).foregroundStyle(PsyCardsColors.fgMute)
            Text("\(Text(value).font(.caption.weight(.heavy).monospacedDigit()))\(unitPart)")
                .foregroundStyle(PsyCardsColors.fg)
                .lineLimit(1)
                .minimumScaleFactor(0.75)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    // MARK: Effects (-> opens .effects when pwEffects exist)

    @ViewBuilder
    private var effectsTile: some View {
        let pwCount = card.details.pwEffects.count
        if pwCount > 0 {
            TappableCardTile(grows: true, action: { onOpenDetail(.effects) }) {
                effectsTileBody(pwCount: pwCount)
            }
            .accessibilityElement(children: .combine)
            .accessibilityHint(store.t("effects.tapToExplore"))
            .accessibilityIdentifier("tile-effects")
        } else {
            CardTile(grows: true) {
                effectsTileBody(pwCount: 0)
            }
            .accessibilityElement(children: .combine)
        }
    }

    @ViewBuilder
    private func effectsTileBody(pwCount: Int) -> some View {
        HStack(spacing: 4) {
            TileHeading(icon: "sparkle-fill", title: store.t("substanceCard.effects"), iconColor: hue)
            Spacer(minLength: 4)
            if pwCount > 0 {
                Text("+\(pwCount)")
                    .font(.caption2.weight(.heavy).monospacedDigit())
                    .foregroundStyle(PsyCardsColors.fg)
                    .padding(.horizontal, 6)
                    .padding(.vertical, 2)
                    .background(PsyCardsColors.fg.opacity(0.08), in: .capsule)
                    .overlay(Capsule().strokeBorder(PsyCardsColors.tileEdge))
            }
        }
        VStack(alignment: .leading, spacing: 5) {
            ForEach(Array(effects.enumerated()), id: \.element.id) { index, effect in
                let settled = preview || reduceMotion || chipsSettled
                HStack(spacing: 6) {
                    PhIcon(effect.icon, size: 13)
                        .foregroundStyle(hue)
                        .frame(width: 15)
                    Text(effect.label)
                        .font(.footnote.weight(.semibold))
                        .foregroundStyle(PsyCardsColors.fg)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .opacity(settled ? 1 : 0.72)
                .offset(y: settled ? 0 : 5)
                .scaleEffect(settled ? 1 : 0.985)
                .animation(
                    preview || reduceMotion
                        ? nil
                        : .timingCurve(0.22, 1, 0.36, 1, duration: 0.52).delay(Double(min(index, 7)) * 0.055),
                    value: chipsSettled
                )
            }
        }
    }

    // MARK: Prepare

    private func prepareTile(_ prepare: String) -> some View {
        CardTile {
            TileHeading(icon: "test-tube-fill", title: store.t("card.prepare"), iconColor: hue)
            tileText(prepare)
            if let dose = content.dose, isBacOrCaffeine {
                tileText(dose, color: PsyCardsColors.fgMute)
                    .padding(.top, 6)
                    .overlay(alignment: .top) {
                        Line()
                            .stroke(PsyCardsColors.tileEdge, style: StrokeStyle(lineWidth: 1, dash: [3, 3]))
                            .frame(height: 1)
                    }
            }
        }
    }

    private var isBacOrCaffeine: Bool {
        switch card.personal {
        case .bac, .caffeine: true
        default: false
        }
    }
}

// MARK: - Compact Effects-Over-Time Mini Curve (26 + 6 bars) + Bicycle Day (19 April)

struct EffectMiniCurveView: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    let curve: EffectCurve
    let hue: Color
    var isLSD: Bool = false
    var preview: Bool = false

    @State private var bikeProgress: CGFloat = 0
    @State private var didRideBike = false

    private static var isBicycleDay: Bool {
        let components = Calendar.current.dateComponents([.month, .day], from: Date())
        return components.month == 4 && components.day == 19
    }

    var body: some View {
        let showBike = isLSD && !preview && !reduceMotion && Self.isBicycleDay
        GeometryReader { geo in
            let size = geo.size
            ZStack(alignment: .topLeading) {
                Canvas { context, sz in
                    let count = curve.bars.count
                    guard count > 0 else { return }
                    let gap: CGFloat = 2
                    let barWidth = max(2, (sz.width - gap * CGFloat(count - 1)) / CGFloat(count))

                    for (index, bar) in curve.bars.enumerated() {
                        let x = CGFloat(index) * (barWidth + gap)
                        let h = max(3, sz.height * CGFloat(bar.height))
                        let rect = CGRect(x: x, y: sz.height - h, width: barWidth, height: h)
                        let opacity: Double = switch bar.phase {
                        case .onset: 0.62
                        case .peak: 1.0
                        case .comedown: 0.52
                        case .after: 0.28
                        }
                        context.fill(
                            Path(roundedRect: rect, cornerRadius: barWidth / 2),
                            with: .color(hue.opacity(opacity))
                        )
                    }
                }

                if showBike && curve.bars.count >= 2 && size.width > 0 {
                    let count = curve.bars.count
                    let t = Double(bikeProgress)
                    let fIndex = t * Double(count - 1)
                    let i0 = min(count - 1, max(0, Int(floor(fIndex))))
                    let i1 = min(count - 1, i0 + 1)
                    let frac = fIndex - Double(i0)
                    let h0 = CGFloat(curve.bars[i0].height)
                    let h1 = CGFloat(curve.bars[i1].height)
                    let y = size.height - max(3, size.height * (h0 + (h1 - h0) * CGFloat(frac)))
                    let x = size.width * CGFloat(t)
                    let dx = max(1, size.width / CGFloat(count - 1))
                    let dy = -(h1 - h0) * size.height
                    let slope = min(32, max(-32, atan2(dy, dx) * 180 / .pi))
                    let fadeIn = min(1.0, t / 0.08)
                    let fadeOut = min(1.0, (1.0 - t) / 0.08)

                    BicycleSilhouette()
                        .stroke(PsyCardsColors.fg, style: StrokeStyle(lineWidth: 1.3, lineCap: .round, lineJoin: .round))
                        .frame(width: 18, height: 12)
                        .shadow(color: .black.opacity(0.7), radius: 1.5)
                        .rotationEffect(.degrees(Double(slope)), anchor: .bottom)
                        .position(x: x, y: max(6, y - 6))
                        .opacity(fadeIn * fadeOut)
                        .allowsHitTesting(false)
                }
            }
        }
        .accessibilityHidden(true)
        .onAppear {
            guard showBike && !didRideBike else { return }
            didRideBike = true
            bikeProgress = 0
            withAnimation(.linear(duration: 5.6).delay(0.4)) {
                bikeProgress = 1
            }
        }
    }
}

private struct BicycleSilhouette: Shape {
    func path(in rect: CGRect) -> Path {
        let sx = rect.width / 24
        let sy = rect.height / 16
        var p = Path()
        p.addEllipse(in: CGRect(x: 1.1 * sx, y: 7.1 * sy, width: 7.8 * sx, height: 7.8 * sy))
        p.addEllipse(in: CGRect(x: 15.1 * sx, y: 7.1 * sy, width: 7.8 * sx, height: 7.8 * sy))
        p.move(to: CGPoint(x: 5 * sx, y: 11 * sy))
        p.addLine(to: CGPoint(x: 9 * sx, y: 4.5 * sy))
        p.addLine(to: CGPoint(x: 16 * sx, y: 4.5 * sy))
        p.addLine(to: CGPoint(x: 19 * sx, y: 11 * sy))
        p.move(to: CGPoint(x: 9 * sx, y: 4.5 * sy))
        p.addLine(to: CGPoint(x: 11.6 * sx, y: 11 * sy))
        p.addLine(to: CGPoint(x: 5 * sx, y: 11 * sy))
        p.move(to: CGPoint(x: 11.6 * sx, y: 11 * sy))
        p.addLine(to: CGPoint(x: 16 * sx, y: 4.5 * sy))
        p.move(to: CGPoint(x: 7.6 * sx, y: 3.6 * sy))
        p.addLine(to: CGPoint(x: 10.6 * sx, y: 3.6 * sy))
        p.move(to: CGPoint(x: 15.4 * sx, y: 2.8 * sy))
        p.addLine(to: CGPoint(x: 17.8 * sx, y: 2.8 * sy))
        return p
    }
}

// MARK: - Back: risks & safety (A6 bento parity with web CardBack.astro)

struct CardBackView: View {
    @Environment(DataPackStore.self) private var store
    @Environment(LocalInfoStore.self) private var localInfo
    let card: SubstanceCardData
    var showsShadow: Bool = true
    let onFlip: () -> Void
    let onOpenDetail: (CardDetailRoute) -> Void
    let onSelectCombo: (String) -> Void
    var onSpin: (() -> Void)? = nil

    @ScaledMetric(relativeTo: .title2) private var backHeaderSize: CGFloat = 22

    private var content: CardContent { card.content }
    private var hue: Color {
        let base = PsyCardsColors.group(card.group)
        return card.isUnreviewed ? PsyCardsColors.ink3.mix(with: base, by: 0.48, in: .perceptual) : base
    }
    private static let maxAvoid = 7
    private static let maxCaution = 6

    var body: some View {
        CardSurface(card: card, side: .back, showsShadow: showsShadow) {
            header
        } sheet: {
            sheetContent
        }
    }

    private var sheetContent: some View {
        let organisations = localInfo.organisations(for: card.key)
        return VStack(alignment: .leading, spacing: 7) {
            if card.isUnreviewed {
                UnreviewedBanner(variant: .compact)
            }

            if let risks = content.risks, !risks.isEmpty {
                risksTile(risks)
            }

            avoidAndCautionTile

            if let overdose = content.overdose {
                emergencyTile(overdose)
            }

            AdaptiveTilePair(weights: [7, 5]) {
                legalTile
                dependenceTile
            }

            if !organisations.isEmpty {
                helpStripTile(organisations)
            }

            Spacer(minLength: 0)
            CardFooter(
                sourcesAction: { onOpenDetail(.about) },
                flipTitle: store.t("card.faceDose"),
                flipIcon: "arrows-counter-clockwise-bold",
                prominent: false,
                onFlip: onFlip,
                onSpin: onSpin
            )
        }
        .padding(.horizontal, 12)
        .padding(.top, 11)
        .padding(.bottom, 10)
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(PsyCardsColors.formattedDisplayName(card.displayName))
                .font(.caption.weight(.heavy))
                .tracking(1.2)
                .textCase(.uppercase)
                .foregroundStyle(.white.opacity(0.84))
                .shadow(color: .black.opacity(0.14), radius: 1, y: 1)
            Text(store.t("card.flipToSafety"))
                .font(.system(size: backHeaderSize, weight: .heavy))
                .tracking(-0.6)
                .foregroundStyle(.white)
                .shadow(color: .black.opacity(0.18), radius: 2, y: 1)
                .accessibilityAddTraits(.isHeader)
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 8)
        .frame(minHeight: 54, alignment: .leading)
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    // MARK: Risks

    private func risksTile(_ risks: [RiskItem]) -> some View {
        CardTile {
            TileHeading(icon: "warning-fill", title: store.t("card.risks"), iconColor: hue)
            VStack(alignment: .leading, spacing: 8) {
                ForEach(risks) { risk in
                    HStack(alignment: .top, spacing: 9) {
                        PhIcon(risk.icon, size: 15)
                            .foregroundStyle(PsyCardsColors.riskIcon)
                            .frame(width: 28, height: 28)
                            .background(PsyCardsColors.riskIconWell, in: .rect(cornerRadius: 8, style: .continuous))
                        Text("\(Text("\(risk.title).").fontWeight(.bold).foregroundStyle(PsyCardsColors.fg)) \(risk.text)")
                            .font(.footnote)
                            .foregroundStyle(PsyCardsColors.inkSoft)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    .accessibilityElement(children: .combine)
                }
            }
        }
    }

    // MARK: Avoid + inline Caution

    private var avoidAndCautionTile: some View {
        let shownAvoid = card.avoid.count > Self.maxAvoid + 1 ? Array(card.avoid.prefix(Self.maxAvoid)) : card.avoid
        let hiddenAvoid = card.avoid.count - shownAvoid.count
        let caution = card.cautionList
        let shownCaution = caution.count > Self.maxCaution + 1 ? Array(caution.prefix(Self.maxCaution)) : caution
        let hiddenCaution = caution.count - shownCaution.count

        return CardTile {
            HStack(spacing: 6) {
                TileHeading(icon: "prohibit-fill", title: store.t("card.avoid"), iconColor: hue)
                Spacer(minLength: 4)
                Button {
                    onOpenDetail(.combinations)
                } label: {
                    HStack(spacing: 3) {
                        Text(store.t("substanceCard.combos"))
                        PhIcon("caret-right-bold", size: 9)
                    }
                    .font(.caption2.weight(.heavy))
                    .foregroundStyle(PsyCardsColors.fgMute)
                    .frame(minHeight: 32)
                    .contentShape(.rect)
                }
                .buttonStyle(.plain)
                .accessibilityIdentifier("all-combinations")
            }

            if card.avoid.isEmpty {
                tileText(store.t("card.avoidNone"))
            } else {
                FlowLayout(spacing: 5, lineSpacing: 5) {
                    ForEach(shownAvoid) { combo in
                        Button {
                            onSelectCombo(combo.key)
                        } label: {
                            let baseColor = PsyCardsColors.status(combo.statusKey)
                            let fill = combo.isUnreviewed
                                ? PsyCardsColors.ink3.mix(with: baseColor, by: 0.45, in: .perceptual)
                                : baseColor
                            HStack(spacing: 4) {
                                StatusIcon(name: combo.icon, size: 13)
                                Text(combo.label)
                                    .font(.caption.weight(.heavy))
                            }
                            .foregroundStyle(combo.isUnreviewed ? PsyCardsColors.fg : PsyCardsColors.ink(onStatus: combo.statusKey))
                            .padding(.leading, 7)
                            .padding(.trailing, 10)
                            .frame(minHeight: 30)
                            .background(fill, in: .capsule)
                            .overlay {
                                if combo.isUnreviewed {
                                    Capsule().strokeBorder(
                                        PsyCardsColors.unreviewedBadgeBorder,
                                        style: StrokeStyle(lineWidth: 1, dash: [3, 2])
                                    )
                                }
                            }
                            .opacity(combo.isUnreviewed ? PsyCardsColors.unreviewedCardOpacity : 1)
                            .contentShape(.capsule)
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel(combo.isUnreviewed ? "\(combo.label), \(combo.statusLabel), \(store.t("review.badgeShort"))" : "\(combo.label), \(combo.statusLabel)")
                    }
                    if hiddenAvoid > 0 {
                        Button {
                            onOpenDetail(.combinations)
                        } label: {
                            Text(store.t("card.otherRoutesCount", ["count": "\(hiddenAvoid)"]))
                                .font(.caption.weight(.heavy))
                                .foregroundStyle(PsyCardsColors.fg)
                                .padding(.horizontal, 10)
                                .frame(minHeight: 30)
                                .background(PsyCardsColors.fg.opacity(0.1), in: .capsule)
                                .overlay(Capsule().strokeBorder(PsyCardsColors.tileEdge))
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel(store.t("substanceCard.combos"))
                    }
                }
            }

            if !shownCaution.isEmpty {
                VStack(alignment: .leading, spacing: 4) {
                    FlowLayout(spacing: 4, lineSpacing: 4) {
                        HStack(spacing: 3) {
                            StatusIcon(name: "warning", size: 12)
                                .foregroundStyle(PsyCardsColors.caution)
                            Text("\(store.t("card.caution")):")
                                .font(.caption.weight(.heavy))
                                .foregroundStyle(PsyCardsColors.fgMute)
                        }
                        .padding(.trailing, 2)

                        ForEach(Array(shownCaution.enumerated()), id: \.element.id) { index, item in
                            Button {
                                onSelectCombo(item.key)
                            } label: {
                                let comma = index < shownCaution.count - 1 ? "," : ""
                                Text(item.label + comma)
                                    .font(.caption.weight(.semibold))
                                    .foregroundStyle(item.isUnreviewed ? PsyCardsColors.fgMute : PsyCardsColors.inkSoft)
                                    .underline(true, pattern: item.isUnreviewed ? .dot : .solid, color: item.isUnreviewed ? PsyCardsColors.unreviewedBadgeBorder : PsyCardsColors.fg.opacity(0.3))
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel(item.isUnreviewed ? "\(item.label), \(item.statusLabel), \(store.t("review.badgeShort"))" : "\(item.label), \(item.statusLabel)")
                        }
                        if hiddenCaution > 0 {
                            Button {
                                onOpenDetail(.combinations)
                            } label: {
                                Text(store.t("card.otherRoutesCount", ["count": "\(hiddenCaution)"]))
                                    .font(.caption2.weight(.heavy))
                                    .foregroundStyle(PsyCardsColors.fgMute)
                                    .padding(.horizontal, 6)
                                    .padding(.vertical, 2)
                                    .background(PsyCardsColors.fg.opacity(0.08), in: .capsule)
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
                .padding(.top, 5)
                .overlay(alignment: .top) {
                    Line()
                        .stroke(PsyCardsColors.tileEdge, style: StrokeStyle(lineWidth: 1, dash: [3, 3]))
                        .frame(height: 1)
                }
            }
        }
    }

    // MARK: Emergency (CRITICAL VoiceOver fix: every numbered step is read!)

    private func emergencyTile(_ overdose: Overdose) -> some View {
        let number = localInfo.emergencyNumber
        let country = localInfo.current
        return CardTile(
            tint: PsyCardsColors.emergency.opacity(0.11),
            edge: PsyCardsColors.emergency.opacity(0.45)
        ) {
            HStack {
                TileHeading(
                    icon: "siren-fill",
                    title: store.t("card.emergency"),
                    iconColor: PsyCardsColors.emergencyIcon,
                    textColor: PsyCardsColors.emergencyInk
                )
                Spacer(minLength: 4)
                if let url = LocalInfoStore.telURL(number) {
                    Link(destination: url) {
                        HStack(spacing: 5) {
                            PhIcon("phone-call-fill", size: 15)
                            Text(store.t("card.call", ["number": number]))
                                .font(.footnote.weight(.heavy))
                        }
                        .foregroundStyle(.white)
                        .padding(.horizontal, 12)
                        .frame(minHeight: 36)
                        .background(PsyCardsColors.emergencyStrong, in: .capsule)
                        .shadow(color: PsyCardsColors.emergencyStrong.opacity(0.6), radius: 8, y: 3)
                        .frame(minHeight: 44)
                        .contentShape(.rect)
                    }
                }
            }

            Text("\(Text("\(store.t("card.signs")):").fontWeight(.bold).foregroundStyle(PsyCardsColors.emergencyInk)) \(overdose.signs.joined(separator: " · "))")
                .font(.footnote)
                .foregroundStyle(PsyCardsColors.inkSoft)
                .fixedSize(horizontal: false, vertical: true)

            VStack(alignment: .leading, spacing: 4) {
                ForEach(Array(overdose.actions.enumerated()), id: \.offset) { index, action in
                    let localizedAction = action.replacingOccurrences(of: "112", with: number)
                    HStack(alignment: .firstTextBaseline, spacing: 6) {
                        Text("\(index + 1).")
                            .fontWeight(.heavy)
                            .foregroundStyle(PsyCardsColors.emergencyMarker)
                            .monospacedDigit()
                        Text(localizedAction)
                            .foregroundStyle(PsyCardsColors.fg)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    .font(.footnote)
                    .accessibilityElement(children: .combine)
                    .accessibilityLabel("\(index + 1). \(localizedAction)")
                }
            }

            if let country, country.emergency.poison != nil || country.emergency.poisonNote != nil || country.callingForHelp != nil {
                VStack(alignment: .leading, spacing: 4) {
                    FlowLayout(spacing: 12, lineSpacing: 6) {
                        if let poison = country.emergency.poison, let url = LocalInfoStore.telURL(poison.phone) {
                            Link(destination: url) {
                                HStack(spacing: 5) {
                                    PhIcon("first-aid-kit-fill", size: 13)
                                    Text(store.t("card.poisonCentre", ["number": poison.phone]))
                                        .font(.caption.weight(.heavy))
                                }
                                .foregroundStyle(PsyCardsColors.emergencyInk)
                                .frame(minHeight: 36)
                            }
                            .accessibilityHint(poison.name)
                        }
                        if country.callingForHelp != nil {
                            Button {
                                onOpenDetail(.emergency)
                            } label: {
                                HStack(spacing: 4) {
                                    Text(store.t("card.policeQuestion"))
                                    PhIcon("caret-right-bold", size: 9)
                                }
                                .font(.caption.weight(.heavy))
                                .foregroundStyle(PsyCardsColors.emergencyInk)
                                .frame(minHeight: 36)
                            }
                            .buttonStyle(.plain)
                            .accessibilityIdentifier("police-question")
                        }
                    }
                    if let poisonNote = country.emergency.poisonNote, !poisonNote.isEmpty {
                        Text(poisonNote)
                            .font(.caption2)
                            .foregroundStyle(PsyCardsColors.emergencyInk.opacity(0.8))
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
                .padding(.top, 4)
                .overlay(alignment: .top) {
                    Line()
                        .stroke(PsyCardsColors.emergency.opacity(0.35), style: StrokeStyle(lineWidth: 1, dash: [3, 3]))
                        .frame(height: 1)
                }
            }
        }
        .background {
            RadialGradient(
                colors: [PsyCardsColors.emergency.opacity(0.24), .clear],
                center: .topTrailing,
                startRadius: 0,
                endRadius: 260
            )
            .clipShape(.rect(cornerRadius: 14, style: .continuous))
        }
    }

    // MARK: Legal status (paired 7/5 with Dependence)

    private var legalTile: some View {
        let country = localInfo.current
        let entry = country?.substances[card.key]
        return CardTile(grows: true) {
            HStack(spacing: 4) {
                TileHeading(icon: "gavel-fill", title: store.t("card.legal"), iconColor: hue)
                    .layoutPriority(1)
                Spacer(minLength: 4)
                CountryMenu()
            }
            if country != nil, let entry {
                Button {
                    onOpenDetail(.legal)
                } label: {
                    VStack(alignment: .leading, spacing: 6) {
                        LegalStatusPill(status: entry.status)
                        if let note = entry.note {
                            Text(note)
                                .font(.caption)
                                .foregroundStyle(PsyCardsColors.inkSoft)
                                .lineLimit(2)
                                .multilineTextAlignment(.leading)
                        }
                        Spacer(minLength: 0)
                        HStack(spacing: 3) {
                            Text(store.t("card.legalDetails"))
                            PhIcon("caret-right-bold", size: 9)
                        }
                        .font(.caption2.weight(.heavy))
                        .foregroundStyle(PsyCardsColors.fg)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .contentShape(.rect)
                }
                .buttonStyle(.plain)
                .accessibilityIdentifier("legal-details")
            } else if let code = localInfo.code, country != nil {
                let countryName = localInfo.name(of: code, locale: store.swiftLocale)
                tileText(store.t("country.noSubstanceData", ["country": countryName]))
            } else {
                tileText(store.t(localInfo.code == nil ? "country.prompt" : "country.noData"))
            }
        }
    }

    // MARK: Dependence (paired 5/7 with Legal status)

    private var dependenceTile: some View {
        let level = card.dependence.clampedLevel
        let label = store.t("card.dependenceLevels.\(level)")
        return TappableCardTile(grows: true, action: { onOpenDetail(.dependence) }) {
            HStack(spacing: 4) {
                TileHeading(icon: "link-break-fill", title: store.t("card.dependence"), iconColor: hue)
                Spacer(minLength: 0)
                PhIcon("info-bold", size: 12)
                    .foregroundStyle(PsyCardsColors.fgMute)
            }
            DependenceMeter(level: level)
                .accessibilityHidden(true)
            Text(label)
                .font(.subheadline.weight(.heavy))
                .foregroundStyle(PsyCardsColors.fg)
            if let text = content.dependence {
                Text(text)
                    .font(.caption)
                    .foregroundStyle(PsyCardsColors.fgMute)
                    .lineLimit(2)
                    .multilineTextAlignment(.leading)
            }
        }
        .accessibilityElement(children: .combine)
        .accessibilityLabel("\(store.t("card.dependence")): \(label)")
        .accessibilityHint(store.t("card.info"))
        .accessibilityIdentifier("tile-dependence")
    }

    // MARK: Compact Help & support strip

    private func helpStripTile(_ organisations: [Organisation]) -> some View {
        TappableCardTile(action: { onOpenDetail(.help) }) {
            HStack(spacing: 6) {
                TileHeading(icon: "hand-heart-fill", title: store.t("card.help"), iconColor: hue)
                Spacer(minLength: 4)
                HStack(spacing: 3) {
                    Text(store.t("card.helpAll"))
                    PhIcon("caret-right-bold", size: 9)
                }
                .font(.caption2.weight(.heavy))
                .foregroundStyle(PsyCardsColors.fgMute)
            }
            FlowLayout(spacing: 8, lineSpacing: 5) {
                ForEach(organisations) { org in
                    HStack(spacing: 4) {
                        Circle()
                            .fill(hue.opacity(0.75))
                            .frame(width: 5, height: 5)
                        Text(org.name)
                            .font(.caption.weight(.bold))
                            .foregroundStyle(PsyCardsColors.fg)
                        if org.scope == "regional", let city = org.city {
                            Text("· \(city)")
                                .font(.caption2)
                                .foregroundStyle(PsyCardsColors.fgMute)
                        }
                    }
                }
            }
        }
        .accessibilityElement(children: .combine)
        .accessibilityHint(store.t("card.helpAll"))
        .accessibilityIdentifier("tile-help")
    }
}

// MARK: - Front: spacing (compact tile, rationale opens .spacing modal)

private struct SpacingTile: View {
    @Environment(DataPackStore.self) private var store
    let card: SubstanceCardData
    let spacing: SpacingText
    let hue: Color
    let onTap: () -> Void

    @ScaledMetric(relativeTo: .title3) private var spacingValueSize: CGFloat = 20

    var body: some View {
        TappableCardTile(grows: true, action: onTap) {
            HStack(spacing: 4) {
                TileHeading(icon: "calendar-dots-fill", title: store.t("card.spacing"), iconColor: hue)
                Spacer(minLength: 4)
                Text(store.t("card.why"))
                    .font(.caption2.weight(.bold))
                    .foregroundStyle(PsyCardsColors.fgMute)
            }
            VStack(alignment: .leading, spacing: 2) {
                Text(spacing.value)
                    .font(.system(size: spacingValueSize, weight: .heavy))
                    .tracking(-0.5)
                    .foregroundStyle(PsyCardsColors.fg)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
                Text(spacing.label)
                    .font(.caption.weight(.heavy))
                    .foregroundStyle(hue)
                    .lineLimit(1)
            }
            SpacingCalendarView(spacing: card.spacing, hue: hue)
        }
        .accessibilityElement(children: .combine)
        .accessibilityHint(store.t("card.why"))
        .accessibilityIdentifier("tile-spacing")
    }
}

struct SpacingCalendarView: View {
    @Environment(DataPackStore.self) private var store
    let spacing: SpacingPattern
    let hue: Color

    var body: some View {
        let cells = spacing.cells
        if !cells.isEmpty {
            VStack(alignment: .leading, spacing: 3) {
                HStack(spacing: 3.5) {
                    ForEach(Array(cells.enumerated()), id: \.offset) { _, used in
                        Circle()
                            .fill(used ? hue : PsyCardsColors.fg.opacity(0.14))
                            .frame(width: 7, height: 7)
                            .shadow(color: used ? hue.opacity(0.65) : .clear, radius: 3)
                    }
                }
                Text(store.t("card.spacingSpan", [
                    "count": "\(cells.count)",
                    "unit": store.t("card.units.\(spacing.unit ?? "week")"),
                ]))
                .font(.caption2)
                .foregroundStyle(PsyCardsColors.fgMute)
            }
            .accessibilityHidden(true)
        }
    }
}

// MARK: - Shared card footer & helpers

struct CardFooter: View {
    @Environment(DataPackStore.self) private var store
    let sourcesAction: () -> Void
    let flipTitle: String
    let flipIcon: String
    let prominent: Bool
    let onFlip: () -> Void
    var onSpin: (() -> Void)? = nil

    var body: some View {
        HStack(spacing: 8) {
            Button(action: sourcesAction) {
                HStack(spacing: 5) {
                    Image("Logo")
                        .resizable()
                        .scaledToFit()
                        .frame(width: 16, height: 16)
                        .clipShape(.rect(cornerRadius: 4, style: .continuous))
                    Text("\(store.t("card.brand")) · \(store.t("card.sources"))")
                        .font(.caption2.weight(.bold))
                        .foregroundStyle(PsyCardsColors.fgMute)
                        .lineLimit(1)
                    PhIcon("caret-right-bold", size: 9)
                        .foregroundStyle(PsyCardsColors.fgMute.opacity(0.7))
                }
                .frame(minHeight: 44)
                .contentShape(.rect)
            }
            .buttonStyle(.plain)
            .simultaneousGesture(
                LongPressGesture(minimumDuration: 0.45)
                    .onEnded { _ in onSpin?() },
                isEnabled: onSpin != nil
            )
            Spacer(minLength: 4)
            FlipButton(title: flipTitle, icon: flipIcon, prominent: prominent, action: onFlip)
        }
        .padding(.top, 2)
    }
}

/// Country chip on the card: picks the country for every card (44pt hit height).
struct CountryMenu: View {
    @Environment(DataPackStore.self) private var store
    @Environment(LocalInfoStore.self) private var localInfo

    var body: some View {
        Menu {
            Picker(store.t("country.title"), selection: Binding(get: { localInfo.code }, set: { localInfo.setCountry($0) })) {
                ForEach(localInfo.sortedCodes(locale: store.swiftLocale), id: \.self) { code in
                    Text("\(LocalInfoStore.flag(code))  \(localInfo.name(of: code, locale: store.swiftLocale))")
                        .tag(String?.some(code))
                }
            }
        } label: {
            HStack(spacing: 4) {
                Text(localInfo.code.map(LocalInfoStore.flag) ?? "🌍")
                Text(localInfo.code.map { localInfo.name(of: $0, locale: store.swiftLocale) } ?? store.t("country.choose"))
                    .lineLimit(1)
                PhIcon("caret-down-bold", size: 9)
                    .opacity(0.6)
            }
            .font(.caption2.weight(.bold))
            .foregroundStyle(PsyCardsColors.fg)
            .padding(.horizontal, 9)
            .frame(minHeight: 28)
            .background(PsyCardsColors.fg.opacity(0.07), in: .capsule)
            .overlay(Capsule().strokeBorder(PsyCardsColors.tileEdge))
            .frame(minHeight: 44)
            .contentShape(.rect)
        }
        .accessibilityLabel(store.t("country.title"))
        .accessibilityIdentifier("card-country")
    }
}

struct LegalStatusPill: View {
    @Environment(DataPackStore.self) private var store
    let status: LegalStatus

    var body: some View {
        Text(store.t("card.legalStatus.\(status.rawValue)"))
            .font(.caption2.weight(.heavy))
            .foregroundStyle(PsyCardsColors.ink)
            .padding(.horizontal, 8)
            .padding(.vertical, 3)
            .background(status.color, in: .capsule)
            .fixedSize()
    }
}

extension LegalStatus {
    var color: Color {
        switch self {
        case .legal: Color(hex: 0x4ADE80)
        case .medical: Color(hex: 0x60A5FA)
        case .decriminalised: Color(hex: 0xFACC15)
        case .grey: Color(hex: 0xCBD5E1)
        case .illegal: Color(hex: 0xF87171)
        case .unknown: Color(hex: 0xA1A1AA)
        }
    }
}

/// One harm reduction service (web `.psy-help__item`).
struct OrganisationRow: View {
    @Environment(DataPackStore.self) private var store
    let organisation: Organisation
    let hue: Color

    var body: some View {
        HStack(alignment: .top, spacing: 9) {
            Capsule()
                .fill(hue.opacity(0.7))
                .frame(width: 3)
            VStack(alignment: .leading, spacing: 4) {
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    if let link = organisation.link {
                        Link(destination: link) {
                            HStack(alignment: .firstTextBaseline, spacing: 3) {
                                Text(organisation.name)
                                PhIcon("arrow-up-right-bold", size: 10)
                                    .opacity(0.65)
                            }
                        }
                    } else {
                        Text(organisation.name)
                    }
                    if organisation.scope == "regional", let city = organisation.city {
                        Text(city)
                            .font(.caption2.weight(.semibold))
                            .foregroundStyle(PsyCardsColors.fgMute)
                    }
                }
                .font(.subheadline.weight(.heavy))
                .foregroundStyle(PsyCardsColors.fg)
                if let text = organisation.description(locale: store.locale) {
                    Text(text)
                        .font(.footnote)
                        .foregroundStyle(PsyCardsColors.inkSoft)
                        .fixedSize(horizontal: false, vertical: true)
                }
                FlowLayout(spacing: 5, lineSpacing: 5) {
                    ForEach(organisation.services.prefix(3), id: \.self) { service in
                        Text(store.t("card.services.\(service)"))
                            .font(.caption2.weight(.bold))
                            .foregroundStyle(PsyCardsColors.fg)
                            .padding(.horizontal, 7)
                            .padding(.vertical, 3)
                            .background(PsyCardsColors.fg.opacity(0.08), in: .capsule)
                    }
                    if let phone = organisation.phone, let url = LocalInfoStore.telURL(phone) {
                        Link(destination: url) {
                            HStack(spacing: 3) {
                                PhIcon("phone-fill", size: 10)
                                Text(phone)
                                    .monospacedDigit()
                            }
                            .font(.caption2.weight(.heavy))
                            .foregroundStyle(PsyCardsColors.fg)
                            .padding(.horizontal, 8)
                            .padding(.vertical, 3)
                            .overlay(Capsule().strokeBorder(PsyCardsColors.tileEdge))
                        }
                    }
                    if let kdURL = organisation.knowdrugsLink(locale: store.locale) {
                        Link(destination: kdURL) {
                            HStack(spacing: 3) {
                                PhIcon("arrow-square-out-bold", size: 10)
                                Text(store.t("card.knowdrugs"))
                            }
                            .font(.caption2.weight(.heavy))
                            .foregroundStyle(PsyCardsColors.fg)
                            .padding(.horizontal, 8)
                            .padding(.vertical, 3)
                            .background(PsyCardsColors.fg.opacity(0.06), in: .capsule)
                            .overlay(Capsule().strokeBorder(PsyCardsColors.tileEdge))
                        }
                    }
                }
            }
        }
        .accessibilityElement(children: .contain)
    }
}

private func tileText(_ text: String, color: Color = PsyCardsColors.inkSoft) -> some View {
    Text(text)
        .font(.footnote)
        .foregroundStyle(color)
        .fixedSize(horizontal: false, vertical: true)
}

private struct Line: Shape {
    func path(in rect: CGRect) -> Path {
        var path = Path()
        path.move(to: CGPoint(x: rect.minX, y: rect.midY))
        path.addLine(to: CGPoint(x: rect.maxX, y: rect.midY))
        return path
    }
}

/// "Risks & safety ⟳" / "⟲ Dose" (web `.psy-flip`), ≥ 44pt accessible hit height.
struct FlipButton: View {
    let title: String
    let icon: String
    let prominent: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 6) {
                if !prominent { PhIcon(icon, size: 14) }
                Text(title)
                    .font(.footnote.weight(.heavy))
                if prominent { PhIcon(icon, size: 14) }
            }
            .foregroundStyle(prominent ? PsyCardsColors.ink : PsyCardsColors.fg)
            .padding(.horizontal, 14)
            .frame(minHeight: 38)
            .background(prominent ? PsyCardsColors.fg : PsyCardsColors.fg.opacity(0.1), in: .capsule)
            .shadow(color: prominent ? .black.opacity(0.45) : .clear, radius: 8, y: 4)
            .frame(minHeight: 44)
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
    }
}

struct DependenceMeter: View {
    let level: Int
    var height: CGFloat = 8

    var body: some View {
        HStack(spacing: 3) {
            ForEach(1...5, id: \.self) { step in
                Capsule()
                    .fill(step <= level ? PsyCardsColors.dependence(level) : PsyCardsColors.fg.opacity(0.12))
                    .frame(height: height)
            }
        }
    }
}
