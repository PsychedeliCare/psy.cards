import SwiftUI
import UIKit

/// Shown when a card carries no review date (web `DEFAULT_CARD_VERSION`).
private let defaultCardVersionDate = "2026-12-21"

// MARK: - Front: dose & timing (web CardFront.astro)

struct CardFrontView: View {
    @Environment(DataPackStore.self) private var store
    @Environment(BodyProfileStore.self) private var profile
    @Environment(LocalInfoStore.self) private var localInfo
    @Environment(\.cardScale) private var scale
    let card: SubstanceCardData
    let moleculeAsset: String?
    var showsShadow: Bool = true
    var showFlipButton: Bool = true
    var preview: Bool = false
    let onFlip: () -> Void
    let onOpenDetail: (CardDetailRoute) -> Void
    var onSpin: (() -> Void)? = nil

    private var content: CardContent { card.content }
    private var palette: CardPalette { CardPalette.of(card, side: .front) }
    private var hue: Color { palette.hue }
    private var hueText: Color { palette.hueText }
    private var effects: [CardEffect] { content.effects ?? [] }

    var body: some View {
        CardSurface(card: card, side: .front, showsShadow: showsShadow) {
            CardFrontHeader(card: card, moleculeAsset: moleculeAsset, preview: preview) {
                onOpenDetail(.about)
            }
            .allowsHitTesting(!preview)
        } sheet: {
            sheetBody
        }
    }

    private var sheetBody: some View {
        VStack(alignment: .leading, spacing: 6) {
            if card.isUnreviewed {
                UnreviewedBanner(
                    variant: .compact,
                    verificationStatus: card.verificationStatus,
                    lastUpdated: card.lastUpdated
                )
            }

            leadRow

            if card.primary != nil || content.dose != nil || !(content.breakdown ?? []).isEmpty {
                doseTile
            }

            // Bento pairs, 7/5. A tile takes the whole row when its partner is missing.
            let curve = EffectCurveMath.buildEffectCurve(card.timing)
            let hasTimeline = curve != nil || card.hasTiming
            if hasTimeline && !effects.isEmpty {
                CardTilePair {
                    effectsOverTimeTile(curve)
                    effectsTile
                }
            } else if hasTimeline {
                effectsOverTimeTile(curve)
            } else if !effects.isEmpty {
                effectsTile
            }

            if let personal = card.personal {
                if let spacing = content.spacing {
                    CardTilePair {
                        personalTile(personal)
                        spacingTile(spacing)
                    }
                } else {
                    personalTile(personal)
                }
                if let prepare = content.prepare {
                    prepareTile(prepare, grows: false)
                }
            } else if let prepare = content.prepare, let spacing = content.spacing {
                CardTilePair {
                    prepareTile(prepare, grows: true)
                    spacingTile(spacing)
                }
            } else if let prepare = content.prepare {
                prepareTile(prepare, grows: false)
            } else if let spacing = content.spacing {
                spacingTile(spacing)
            }

            Spacer(minLength: 0)

            if !preview {
                CardFooter(
                    card: card,
                    showFlipButton: showFlipButton,
                    sourcesAction: { onOpenDetail(.about) },
                    flipTitle: store.t("card.flipToSafety"),
                    flipIcon: "arrows-clockwise-bold",
                    prominent: true,
                    onFlip: onFlip,
                    onSpin: onSpin
                )
            }
        }
        .padding(.horizontal, 9)
        .padding(.top, 9)
        .padding(.bottom, 7)
    }

    // MARK: Lead: hologram + the one thing to remember

    private var hasHologram: Bool { HologramImageCache.hasHologram(forSlug: card.slug) }

    @ViewBuilder
    private var leadRow: some View {
        if let key = content.key {
            HStack(spacing: 8) {
                if hasHologram {
                    HologramStamp(slug: card.slug, group: card.group, unreviewed: card.isUnreviewed)
                        .frame(width: 66 * scale, height: 66 * scale)
                }
                Text(localInfo.withLocalNumber(key))
                    .cardFont(15, .bold)
                    .foregroundStyle(PsyCardsColors.fg)
                    .multilineTextAlignment(.leading)
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.horizontal, 12)
                    .padding(.vertical, 9)
                    .frame(maxWidth: .infinity, minHeight: 66 * scale, alignment: .leading)
                    .background(palette.keyFill, in: .rect(cornerRadius: 12, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).strokeBorder(palette.keyEdge, lineWidth: 1))
            }
            .accessibilityElement(children: .combine)
            .accessibilityLabel("\(store.t("card.keyTitle")): \(localInfo.withLocalNumber(key))")
            .accessibilityIdentifier("tile-key")
        }
    }

    // MARK: Dose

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
                    doseHeading
                    Spacer(minLength: 4)
                    routeLabel
                    doseActions
                }
                VStack(alignment: .leading, spacing: 5) {
                    HStack(spacing: 6) {
                        doseHeading
                        Spacer(minLength: 4)
                        doseActions
                    }
                    routeLabel
                }
            }

            if let primary = card.primary, primary.chartable {
                DoseScaleView(chart: primary, face: palette.face, weightKg: perKgWeight, markerValue: markerValue)
                    .padding(.horizontal, 1)
            } else if let rows = card.primary?.rows {
                DoseListView(rows: rows)
            } else if let breakdown = content.breakdown, !breakdown.isEmpty {
                VStack(alignment: .leading, spacing: 4) {
                    ForEach(breakdown) { row in
                        HStack(alignment: .firstTextBaseline, spacing: 6) {
                            Text(row.label)
                                .cardFont(11, .heavy)
                                .foregroundStyle(hueText)
                            Text(row.value)
                                .cardFont(11, .semibold)
                                .foregroundStyle(PsyCardsColors.inkSoft)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.horizontal, 7)
                        .padding(.vertical, 4)
                        .background(PsyCardsColors.fg.opacity(0.045), in: .rect(cornerRadius: 6, style: .continuous))
                    }
                }
            }
            if let dose = content.dose {
                tileText(dose)
            }
        }
    }

    private var doseHeading: some View {
        let doseIcon: String = switch card.resolvedCardKind {
        case "mixture": "flask-fill"
        case "non-psychoactive": "drop-fill"
        default: "scales-fill"
        }
        let doseTitleKey: String = switch card.resolvedCardKind {
        case "mixture": "cardKinds.mixtureDoseTitle"
        case "non-psychoactive": "cardKinds.nonPsychoactiveDoseTitle"
        default: "card.dose"
        }
        return HStack(spacing: 6) {
            TileHeading(icon: doseIcon, title: store.t(doseTitleKey), iconColor: hueText)
                .fixedSize()
            if let reference = card.referenceName, card.primary?.chartable == true {
                Text(reference)
                    .cardFont(11, .bold)
                    .foregroundStyle(PsyCardsColors.fg)
                    .lineLimit(1)
                    .padding(.horizontal, 7)
                    .padding(.vertical, 2)
                    .background(hue.opacity(0.22), in: .capsule)
                    .fixedSize()
                    .accessibilityLabel(store.t("card.reference", ["name": reference]))
            }
        }
    }

    @ViewBuilder
    private var routeLabel: some View {
        if let primary = card.primary {
            RouteLabel(
                chart: primary,
                unitOverride: perKgWeight.map { "mg · \(store.number($0)) kg" }
            )
        }
    }

    @ViewBuilder
    private var doseActions: some View {
        if !preview {
            HStack(spacing: 5) {
                // "16× the usual dose" reads as a safety margin, which it is
                // not: only a danger is flagged here, the ratio is in the details.
                if card.marginDanger {
                    Button { onOpenDetail(.ld50) } label: {
                        TileInfoIcon(icon: "warning-fill", tint: PsyCardsColors.emergency, foreground: PsyCardsColors.emergencyInk)
                            .tapArea()
                    }
                    .accessibilityLabel("\(store.t("card.margin")). \(store.t("card.marginCompare"))")
                    .accessibilityIdentifier("margin-danger")
                }

                if card.personal != nil {
                    Button { onOpenDetail(.body) } label: {
                        TileInfoIcon(
                            icon: "user-fill",
                            tint: profile.isEmpty ? nil : hue,
                            foreground: profile.isEmpty ? PsyCardsColors.fg : hue
                        )
                        .tapArea()
                    }
                    .accessibilityLabel(store.t("body.title"))
                    .accessibilityValue(bodyProfileSummary)
                    .accessibilityIdentifier("dose-body-button")
                }

                if hasDoseDetail {
                    Button { onOpenDetail(.doses) } label: {
                        Group {
                            if card.otherRoutes.isEmpty {
                                TileInfoIcon(icon: "info-bold")
                            } else {
                                TileChip(
                                    title: store.t("card.otherRoutesCount", ["count": "\(card.otherRoutes.count)"]),
                                    icon: "caret-down-bold"
                                )
                            }
                        }
                        .tapArea()
                    }
                    .accessibilityLabel(card.otherRoutes.isEmpty
                        ? store.t("doseChart.title")
                        : "\(store.t("card.otherRoutes")) (\(card.otherRoutes.count))")
                    .accessibilityIdentifier("other-routes")
                }
            }
            .buttonStyle(.plain)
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

    // MARK: Personal ("For you")

    private func personalTile(_ personal: PersonalDose) -> some View {
        tile(.body, id: "tile-personal", hint: store.t("body.hint")) {
            tileHead("user-fill", store.t("card.forYou"), trailing: "sliders-horizontal-bold")
            personalBody(personal)
        }
    }

    @ViewBuilder
    private func personalBody(_ personal: PersonalDose) -> some View {
        if case let .referenceWeight(reference) = personal {
            let lighter = profile.weightKg.map { PersonalDoseMath.lighterThanPct(referenceKg: reference, weightKg: $0) }
            let lighterLine = Text(lighterText(lighter).map { " " + $0 } ?? "").foregroundStyle(PsyCardsColors.fg).bold()
            Text("\(store.t("card.refWeight", ["weight": store.number(reference)]))\(lighterLine)")
                .cardFont(12)
                .foregroundStyle(PsyCardsColors.inkSoft)
                .multilineTextAlignment(.leading)
                .fixedSize(horizontal: false, vertical: true)
        } else if let result = PersonalResult.make(personal, profile: profile.snapshot, store: store) {
            VStack(alignment: .leading, spacing: 2) {
                Text(result.value)
                    .cardFont(21, .black, digits: true)
                    .foregroundStyle(PsyCardsColors.fg)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
                    .contentTransition(.numericText())
                Text(result.label)
                    .cardFont(12, .bold)
                    .foregroundStyle(PsyCardsColors.fg)
                Text(result.formula)
                    .cardFont(11, digits: true)
                    .foregroundStyle(PsyCardsColors.fgMute)
                    .contentTransition(.numericText())
            }
            .animation(.snappy, value: result)
        } else {
            switch personal {
            case .mgPerKg, .bac: tileText(store.t("card.setBody"))
            default: tileText(store.t("card.setWeight"))
            }
        }
    }

    private func lighterText(_ pct: Int?) -> String? {
        guard let pct else { return nil }
        return pct >= 5 ? store.t("card.lighter", ["pct": "\(pct)"]) : store.t("card.notLighter")
    }

    // MARK: Effects over time

    private func effectsOverTimeTile(_ curve: EffectCurve?) -> some View {
        let onset = card.timing.onset.map { EffectCurveMath.formatTimingRange($0, locale: store.swiftLocale) }
        let total = card.timing.duration.map { EffectCurveMath.formatTimingRange($0, locale: store.swiftLocale) }

        return tile(.timeline, id: "tile-timeline", hint: store.t("timeline.open")) {
            tileHead("clock-fill", store.t("card.effectsOverTime"), trailing: "arrows-out-simple-bold")
            if let curve {
                EffectMiniCurveView(curve: curve, palette: palette, isLSD: card.key == "lsd", preview: preview)
                    .frame(height: 40 * scale)
            }
            HStack(alignment: .top, spacing: 8) {
                if let onset {
                    timingStat(label: store.t("card.phaseOnset"), value: onset.value, unit: onset.unit, color: hueText)
                }
                if let total {
                    timingStat(label: store.t("timeline.total"), value: total.value, unit: total.unit, color: PsyCardsColors.fgMute)
                }
            }
        }
    }

    private func timingStat(label: String, value: String, unit: String, color: Color) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(label)
                .cardFont(11, .bold)
                .foregroundStyle(color)
                .lineLimit(1)
            HStack(alignment: .firstTextBaseline, spacing: 3) {
                Text(value)
                    .cardFont(18, .black, digits: true)
                    .foregroundStyle(PsyCardsColors.fg)
                Text(unit)
                    .cardFont(11, .semibold)
                    .foregroundStyle(PsyCardsColors.fgMute)
            }
            .lineLimit(1)
            .minimumScaleFactor(0.6)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    // MARK: Effects

    @ViewBuilder
    private var effectsTile: some View {
        let count = card.details.pwEffects.count
        if count > 0 {
            tile(.effects, id: "tile-effects", hint: store.t("effects.tapToExplore")) {
                HStack(spacing: 4) {
                    TileHeading(icon: "sparkle-fill", title: store.t("substanceCard.effects"), iconColor: hueText)
                    Spacer(minLength: 2)
                    if !preview {
                        Text("+\(count)")
                            .cardFont(11, .bold, digits: true)
                            .foregroundStyle(PsyCardsColors.fgMute)
                            .fixedSize()
                    }
                }
                effectRows
            }
        } else {
            CardTile(grows: true) {
                TileHeading(icon: "sparkle-fill", title: store.t("substanceCard.effects"), iconColor: hueText)
                effectRows
            }
            .accessibilityElement(children: .combine)
        }
    }

    private var effectRows: some View {
        VStack(alignment: .leading, spacing: 5) {
            ForEach(effects) { effect in
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    PhIcon(effect.icon, size: 13)
                        .foregroundStyle(hueText)
                        .alignmentGuide(.firstTextBaseline) { $0[.bottom] - 2 }
                    Text(effect.label)
                        .cardFont(12, .semibold)
                        .foregroundStyle(PsyCardsColors.fg)
                        .multilineTextAlignment(.leading)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
        }
    }

    // MARK: How often

    private func spacingTile(_ spacing: SpacingText) -> some View {
        tile(.spacing, id: "tile-spacing", hint: store.t("card.why")) {
            tileHead("calendar-dots-fill", store.t("card.spacing"), trailing: "info-bold")
            VStack(alignment: .leading, spacing: 1) {
                Text(spacing.value)
                    .cardFont(19, .black)
                    .foregroundStyle(PsyCardsColors.fg)
                    .lineLimit(2)
                    .minimumScaleFactor(0.75)
                Text(spacing.label)
                    .cardFont(12, .bold)
                    .foregroundStyle(hueText)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .multilineTextAlignment(.leading)
            SpacingCalendarView(spacing: card.spacing, hue: hue)
        }
    }

    // MARK: Test & prepare

    private func prepareTile(_ prepare: String, grows: Bool) -> some View {
        let reactions = card.reagents?.reactions ?? []
        return tile(.prepare, id: "tile-prepare", grows: grows) {
            tileHead("test-tube-fill", store.t("card.prepare"), trailing: "info-bold")
            if !reactions.isEmpty {
                ReagentDotsPreview(reactions: Array(reactions.prefix(5)))
            }
            tileText(prepare)
        }
    }

    // MARK: Shared

    private func tileHead(_ icon: String, _ title: String, trailing: String) -> some View {
        HStack(spacing: 4) {
            TileHeading(icon: icon, title: title, iconColor: hueText)
            Spacer(minLength: 2)
            if !preview {
                PhIcon(trailing, size: 12)
                    .foregroundStyle(PsyCardsColors.fgMute)
            }
        }
    }

    /// A tile that opens a detail card, when this build has it.
    private func tile<Content: View>(
        _ route: CardDetailRoute,
        id: String,
        hint: String? = nil,
        grows: Bool = true,
        @ViewBuilder content: () -> Content
    ) -> some View {
        TappableCardTile(grows: grows, action: { onOpenDetail(route) }, content: content)
            .allowsHitTesting(!preview)
            .accessibilityElement(children: .combine)
            .accessibilityHint(hint ?? "")
            .accessibilityIdentifier(id)
    }
}

// MARK: - Inline Reagent Colour Dots Preview (web .psy-reagent-dots)

struct ReagentDotsPreview: View {
    @Environment(\.cardScale) private var scale
    let reactions: [ReagentReaction]

    var body: some View {
        HStack(spacing: 4) {
            ForEach(reactions) { reaction in
                ReagentDot(reaction: reaction)
                    .frame(width: 11 * scale, height: 11 * scale)
            }
        }
        .accessibilityHidden(true)
    }
}

private struct ReagentDot: View {
    let reaction: ReagentReaction

    var body: some View {
        if reaction.none || reaction.colors.isEmpty {
            Circle()
                .strokeBorder(
                    PsyCardsColors.fg.opacity(0.4),
                    style: StrokeStyle(lineWidth: 1, dash: [2, 1.8])
                )
        } else if reaction.colors.count == 1 {
            Circle()
                .fill(Color(hexString: reaction.colors[0]))
                .overlay(Circle().strokeBorder(PsyCardsColors.fg.opacity(0.26), lineWidth: 0.9))
        } else {
            let c0 = Color(hexString: reaction.colors[0])
            let c1 = Color(hexString: reaction.colors[1])
            Circle()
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
                .overlay(Circle().strokeBorder(PsyCardsColors.fg.opacity(0.26), lineWidth: 0.9))
        }
    }
}

// MARK: - Compact Effects-Over-Time Mini Curve (26 + 6 bars) + Bicycle Day (19 April)

struct EffectMiniCurveView: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    let curve: EffectCurve
    let palette: CardPalette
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
                    // The after-effects stand apart from the experience itself.
                    let tail = curve.bars.firstIndex { $0.phase == .after }
                    let tailGap: CGFloat = tail == nil || tail == 0 ? 0 : 5
                    let barWidth = max(2, (sz.width - tailGap - gap * CGFloat(count - 1)) / CGFloat(count))

                    for (index, bar) in curve.bars.enumerated() {
                        let shift = tail.map { index >= $0 } == true ? tailGap : 0
                        let x = CGFloat(index) * (barWidth + gap) + shift
                        let h = max(3, sz.height * CGFloat(bar.height))
                        let rect = CGRect(x: x, y: sz.height - h, width: barWidth, height: h)
                        let color: Color = switch bar.phase {
                        case .onset: palette.onset
                        case .peak: palette.hue
                        case .comedown: palette.comedown
                        case .after: PsyCardsColors.fg.opacity(0.24)
                        }
                        context.fill(Path(roundedRect: rect, cornerRadius: barWidth / 2), with: .color(color))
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

// MARK: - Back: risks & safety (web CardBack.astro)

/// Emergency first, then what never to mix and the key risks. Nothing on this
/// side is cut short: the card grows instead.
struct CardBackView: View {
    @Environment(DataPackStore.self) private var store
    @Environment(LocalInfoStore.self) private var localInfo
    @Environment(\.cardScale) private var scale
    let card: SubstanceCardData
    var showsShadow: Bool = true
    var showFlipButton: Bool = true
    let onFlip: () -> Void
    let onOpenDetail: (CardDetailRoute) -> Void
    let onSelectCombo: (String) -> Void
    var onSpin: (() -> Void)? = nil

    private static let maxAvoid = 7
    private static let maxCaution = 6

    private var content: CardContent { card.content }
    private var hueText: Color { CardPalette.of(card, side: .back).hueText }

    var body: some View {
        CardSurface(card: card, side: .back, showsShadow: showsShadow) {
            header
        } sheet: {
            sheetBody
        }
    }

    private var sheetBody: some View {
        let organisations = localInfo.organisations(for: card.key)
        return VStack(alignment: .leading, spacing: 6) {
            if card.isUnreviewed {
                UnreviewedBanner(variant: .compact)
            }
            if let overdose = content.overdose {
                emergencyTile(overdose)
            }
            avoidTile
            if let risks = content.risks, !risks.isEmpty {
                risksTile(risks)
            }
            CardTilePair {
                legalTile
                dependenceTile
            }
            if !organisations.isEmpty {
                helpTile(organisations)
            }

            Spacer(minLength: 0)

            CardFooter(
                card: card,
                showFlipButton: showFlipButton,
                showCountry: true,
                sourcesAction: { onOpenDetail(.about) },
                flipTitle: store.t("card.faceDose"),
                flipIcon: "arrows-counter-clockwise-bold",
                prominent: false,
                alignFlipTrailing: false,
                onFlip: onFlip,
                onSpin: onSpin
            )
        }
        .padding(.horizontal, 9)
        .padding(.top, 9)
        .padding(.bottom, 7)
    }

    private var header: some View {
        let name = Text(PsyCardsColors.formattedDisplayName(card.displayName)).fontWeight(.black)
        let title = Text(store.t("card.flipToSafety")).fontWeight(.semibold).foregroundStyle(.white.opacity(0.86))
        return Text("\(name)  \(title)")
            .cardFont(17)
            .foregroundStyle(.white)
            .lineLimit(1)
            .minimumScaleFactor(0.7)
            .padding(.horizontal, 11)
            .frame(maxWidth: .infinity, minHeight: 36 * scale, alignment: .leading)
            .accessibilityAddTraits(.isHeader)
    }

    // MARK: Emergency

    private func emergencyTile(_ overdose: Overdose) -> some View {
        let number = localInfo.emergencyNumber
        let country = localInfo.current
        return CardTile(
            tint: PsyCardsColors.emergency.opacity(0.13),
            edge: PsyCardsColors.emergency.opacity(0.45)
        ) {
            HStack(spacing: 6) {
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
                            PhIcon("phone-call-fill", size: 14)
                            Text(number)
                                .cardFont(14, .black, digits: true)
                        }
                        .foregroundStyle(.white)
                        .padding(.horizontal, 12)
                        .frame(minHeight: 30 * scale)
                        .background(PsyCardsColors.emergencyStrong, in: .capsule)
                        .tapArea(7)
                    }
                    .accessibilityLabel(store.t("card.call", ["number": number]))
                    .accessibilityIdentifier("emergency-call")
                }
                Button { onOpenDetail(.emergency) } label: {
                    PhIcon("caret-right-bold", size: 10.5)
                        .foregroundStyle(PsyCardsColors.emergencyInk)
                        .frame(width: 26 * scale, height: 26 * scale)
                        .background(PsyCardsColors.emergency.opacity(0.22), in: .circle)
                        .overlay(Circle().strokeBorder(PsyCardsColors.emergency.opacity(0.45), lineWidth: 1))
                        .tapArea(6)
                }
                .buttonStyle(.plain)
                .accessibilityLabel("\(store.t("card.emergency")): \(store.t("sos.recoveryTitle"))")
                .accessibilityIdentifier("tile-emergency")
            }

            let signs = Text("\(store.t("card.signs")):").fontWeight(.bold).foregroundStyle(PsyCardsColors.emergencyInk)
            Text("\(signs) \(overdose.signs.joined(separator: " · "))")
                .cardFont(12)
                .foregroundStyle(PsyCardsColors.inkSoft)
                .fixedSize(horizontal: false, vertical: true)

            VStack(alignment: .leading, spacing: 4) {
                ForEach(Array(overdose.actions.enumerated()), id: \.offset) { index, action in
                    HStack(alignment: .firstTextBaseline, spacing: 6) {
                        Text("\(index + 1).")
                            .cardFont(12.5, .heavy, digits: true)
                            .foregroundStyle(PsyCardsColors.emergencyMarker)
                        Text(localInfo.withLocalNumber(action))
                            .cardFont(12.5, .medium)
                            .foregroundStyle(PsyCardsColors.fg)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    .accessibilityElement(children: .combine)
                }
            }

            if let poison = country?.emergency.poison, let url = LocalInfoStore.telURL(poison.phone) {
                Line()
                    .stroke(PsyCardsColors.emergency.opacity(0.4), style: StrokeStyle(lineWidth: 1, dash: [3, 3]))
                    .frame(height: 1)
                    .padding(.vertical, 1)
                Link(destination: url) {
                    HStack(spacing: 5) {
                        PhIcon("first-aid-kit-fill", size: 13)
                        Text(store.t("card.poisonCentre", ["number": poison.phone]))
                            .cardFont(12, .bold)
                    }
                    .foregroundStyle(PsyCardsColors.emergencyInk)
                    .tapArea()
                }
                .accessibilityHint(poison.name)
            }
        }
        .contentShape(.rect)
        .onTapGesture { onOpenDetail(.emergency) }
    }

    // MARK: Don't mix with

    private func shown(_ combos: [AvoidCombo], max: Int) -> [AvoidCombo] {
        // A lone "+1" would take the room of the chip it hides.
        combos.count > max + 1 ? Array(combos.prefix(max)) : combos
    }

    private var avoidTile: some View {
        let avoid = shown(card.avoid, max: Self.maxAvoid)
        let caution = shown(card.cautionList, max: Self.maxCaution)
        let hiddenAvoid = card.avoid.count - avoid.count
        let hiddenCaution = card.cautionList.count - caution.count
        let contraindications = card.isExcludedFromMatrix ? content.contraindications : nil
        let avoidTitleKey = card.isExcludedFromMatrix
            ? (card.resolvedCardKind == "mixture" ? "cardKinds.mixtureAvoidTitle" : "cardKinds.contraindicationsTitle")
            : "card.avoid"
        let avoidBtnKey = card.isExcludedFromMatrix ? "cardKinds.contraindicationsBtn" : "substanceCard.combos"

        return CardTile {
            HStack(spacing: 6) {
                TileHeading(icon: "prohibit-fill", title: store.t(avoidTitleKey), iconColor: hueText)
                Spacer(minLength: 4)
                Button { onOpenDetail(.combinations) } label: {
                    TileChip(title: store.t(avoidBtnKey), icon: "caret-right-bold")
                        .tapArea()
                }
                .buttonStyle(.plain)
                .accessibilityIdentifier("all-combinations")
            }

            if let contraindications {
                FlowLayout(spacing: 5, lineSpacing: 5) {
                    ForEach(contraindications.avoid) { item in
                        let statusKey = item.resolvedStatusKey
                        let statusIcon: String = switch statusKey {
                        case "serotoninsyndrome": "flash"
                        case "unsafe": "heartbeat"
                        default: "warning-octagon"
                        }
                        Button {
                            onOpenDetail(.combinations)
                        } label: {
                            HStack(spacing: 3.5) {
                                StatusIcon(name: statusIcon, size: 12)
                                Text(item.label)
                                    .cardFont(11, .black)
                            }
                            .foregroundStyle(PsyCardsColors.ink(onStatus: statusKey))
                            .padding(.leading, 7)
                            .padding(.trailing, 9)
                            .frame(minHeight: 24)
                            .background(PsyCardsColors.status(statusKey), in: .capsule)
                            .contentShape(.capsule)
                        }
                        .buttonStyle(.plain)
                    }
                }
                if let extraCaution = contraindications.caution, !extraCaution.isEmpty {
                    Text("\(Text("\(store.t("card.caution")):").fontWeight(.heavy).foregroundStyle(PsyCardsColors.caution)) \(extraCaution.joined(separator: ", "))")
                        .cardFont(12, .semibold)
                        .foregroundStyle(PsyCardsColors.inkSoft)
                        .fixedSize(horizontal: false, vertical: true)
                }
            } else if avoid.isEmpty {
                tileText(store.t("card.avoidNone"))
            } else {
                FlowLayout(spacing: 5, lineSpacing: 5) {
                    ForEach(avoid) { combo in
                        Button { onSelectCombo(combo.key) } label: { avoidChip(combo) }
                            .buttonStyle(.plain)
                            .accessibilityLabel(combo.isUnreviewed
                                ? "\(combo.label), \(combo.statusLabel), \(store.t("review.badgeShort"))"
                                : "\(combo.label), \(combo.statusLabel)")
                    }
                    if hiddenAvoid > 0 {
                        Button { onOpenDetail(.combinations) } label: {
                            TileChip(title: store.t("card.otherRoutesCount", ["count": "\(hiddenAvoid)"]))
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel("+\(hiddenAvoid), \(store.t("substanceCard.combos"))")
                    }
                }
            }

            if !card.isExcludedFromMatrix && !caution.isEmpty {
                FlowLayout(spacing: 4, lineSpacing: 4) {
                    Text("\(store.t("card.caution")):")
                        .cardFont(12, .heavy)
                        .foregroundStyle(PsyCardsColors.caution)
                    ForEach(Array(caution.enumerated()), id: \.element.id) { index, item in
                        Button { onSelectCombo(item.key) } label: {
                            Text(item.label + (index < caution.count - 1 ? "," : ""))
                                .underline(
                                    pattern: item.isUnreviewed ? .dot : .solid,
                                    color: item.isUnreviewed ? PsyCardsColors.unreviewedBadgeBorder : PsyCardsColors.fg.opacity(0.3)
                                )
                                .cardFont(12, .semibold)
                                .foregroundStyle(item.isUnreviewed ? PsyCardsColors.unreviewedBadgeFg : PsyCardsColors.inkSoft)
                                .tapArea(4)
                        }
                        .buttonStyle(.plain)
                    }
                    if hiddenCaution > 0 {
                        Button { onOpenDetail(.combinations) } label: {
                            Text("+\(hiddenCaution)")
                                .cardFont(12, .bold)
                                .foregroundStyle(PsyCardsColors.fgMute)
                                .tapArea(4)
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel("+\(hiddenCaution), \(store.t("substanceCard.combos"))")
                    }
                }
            }
        }
    }

    private func avoidChip(_ combo: AvoidCombo) -> some View {
        let status = PsyCardsColors.status(combo.statusKey)
        let fill = combo.isUnreviewed ? PsyCardsColors.ink3.mix(with: status, by: 0.45, in: .perceptual) : status
        return HStack(spacing: 4) {
            StatusIcon(name: combo.icon, size: 13)
            Text(combo.label)
                .cardFont(12, .heavy)
                .lineLimit(1)
        }
        .foregroundStyle(combo.isUnreviewed ? PsyCardsColors.fg : PsyCardsColors.ink(onStatus: combo.statusKey))
        .padding(.leading, 7)
        .padding(.trailing, 9)
        .frame(minHeight: 26 * scale)
        .background(fill, in: .capsule)
        .overlay {
            if combo.isUnreviewed {
                Capsule().strokeBorder(PsyCardsColors.unreviewedBadgeBorder, style: StrokeStyle(lineWidth: 1, dash: [3, 2]))
            }
        }
        .opacity(combo.isUnreviewed ? PsyCardsColors.unreviewedCardOpacity : 1)
        .tapArea(2)
    }

    // MARK: Key risks

    private func risksTile(_ risks: [RiskItem]) -> some View {
        CardTile {
            TileHeading(icon: "warning-fill", title: store.t("card.risks"), iconColor: hueText)
            VStack(alignment: .leading, spacing: 7) {
                ForEach(risks) { risk in
                    HStack(alignment: .top, spacing: 8) {
                        PhIcon(risk.icon, size: 14)
                            .foregroundStyle(PsyCardsColors.riskIcon)
                            .frame(width: 25 * scale, height: 25 * scale)
                            .background(PsyCardsColors.riskIconWell, in: .rect(cornerRadius: 7, style: .continuous))
                        let title = Text("\(risk.title).").fontWeight(.bold).foregroundStyle(PsyCardsColors.fg)
                        Text("\(title) \(risk.text)")
                            .cardFont(12)
                            .foregroundStyle(PsyCardsColors.inkSoft)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    .accessibilityElement(children: .combine)
                }
            }
        }
    }

    // MARK: Legal status

    private var legalTile: some View {
        let country = localInfo.current
        let entry = country?.substances[card.key]
        return TappableCardTile(grows: true, action: { onOpenDetail(.legal) }) {
            HStack(spacing: 4) {
                TileHeading(icon: "gavel-fill", title: store.t("card.legal"), iconColor: hueText)
                    .layoutPriority(1)
                Spacer(minLength: 2)
                PhIcon("info-bold", size: 12)
                    .foregroundStyle(PsyCardsColors.fgMute)
            }
            if let entry {
                VStack(alignment: .leading, spacing: 5) {
                    LegalStatusPill(status: entry.status)
                    if let note = entry.note { tileText(note, size: 11.5) }
                    Spacer(minLength: 0)
                    moreLabel(store.t("card.legalDetails"))
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            } else if let code = localInfo.code, country != nil {
                tileText(store.t("country.noSubstanceData", ["country": localInfo.name(of: code, locale: store.swiftLocale)]), size: 11.5)
            } else {
                tileText(store.t(localInfo.code == nil ? "country.prompt" : "country.noData"), size: 11.5)
            }
        }
        .accessibilityElement(children: .combine)
        .accessibilityHint(store.t("card.legalDetails"))
        .accessibilityIdentifier("legal-details")
    }

    private func moreLabel(_ title: String) -> some View {
        HStack(spacing: 3) {
            Text(title)
                .cardFont(11.5, .bold)
                .lineLimit(1)
            PhIcon("caret-right-bold", size: 9)
        }
        .foregroundStyle(PsyCardsColors.fg)
    }

    // MARK: Dependence

    private var dependenceTile: some View {
        let level = card.dependence.clampedLevel
        let label = store.t("card.dependenceLevels.\(level)")
        return TappableCardTile(grows: true, action: { onOpenDetail(.dependence) }) {
            HStack(spacing: 4) {
                TileHeading(icon: "link-break-fill", title: store.t("card.dependence"), iconColor: hueText)
                Spacer(minLength: 0)
                PhIcon("info-bold", size: 12)
                    .foregroundStyle(PsyCardsColors.fgMute)
            }
            DependenceMeter(level: level, height: 7)
                .padding(.top, 3)
                .accessibilityHidden(true)
            Text(label)
                .cardFont(15, .black)
                .foregroundStyle(PsyCardsColors.fg)
                .lineLimit(1)
                .minimumScaleFactor(0.8)
            if let text = content.dependence {
                tileText(text, size: 11.5, color: PsyCardsColors.fgMute)
            }
        }
        .accessibilityElement(children: .combine)
        .accessibilityLabel("\(store.t("card.dependence")): \(label). \(content.dependence ?? "")")
        .accessibilityHint(store.t("card.info"))
        .accessibilityIdentifier("tile-dependence")
    }

    // MARK: Help & support

    private func helpTile(_ organisations: [Organisation]) -> some View {
        TappableCardTile(action: { onOpenDetail(.help) }) {
            HStack(spacing: 6) {
                TileHeading(icon: "hand-heart-fill", title: store.t("card.help"), iconColor: hueText)
                Spacer(minLength: 4)
                moreLabel(store.t("card.helpAll"))
            }
            FlowLayout(spacing: 10, lineSpacing: 4) {
                ForEach(organisations) { org in
                    HStack(alignment: .firstTextBaseline, spacing: 4) {
                        Text(org.name)
                            .cardFont(12, .bold)
                            .foregroundStyle(PsyCardsColors.fg)
                        if org.scope == "regional", let city = org.city {
                            Text(city)
                                .cardFont(11)
                                .foregroundStyle(PsyCardsColors.fgMute)
                        }
                    }
                    .lineLimit(1)
                }
            }
        }
        .accessibilityElement(children: .combine)
        .accessibilityHint(store.t("card.helpAll"))
        .accessibilityIdentifier("tile-help")
    }
}

// MARK: - Shared card parts

struct SpacingCalendarView: View {
    @Environment(DataPackStore.self) private var store
    @Environment(\.cardScale) private var scale
    let spacing: SpacingPattern
    let hue: Color

    var body: some View {
        let cells = spacing.cells
        if !cells.isEmpty {
            VStack(alignment: .leading, spacing: 2.5) {
                HStack(spacing: 3) {
                    ForEach(Array(cells.enumerated()), id: \.offset) { _, used in
                        Circle()
                            .fill(used ? hue : PsyCardsColors.fg.opacity(0.14))
                            .frame(width: 6.5 * scale, height: 6.5 * scale)
                    }
                }
                Text(store.t("card.spacingSpan", [
                    "count": "\(cells.count)",
                    "unit": store.t("card.units.\(spacing.unit ?? "week")"),
                ]))
                .cardFont(11)
                .foregroundStyle(PsyCardsColors.fgMute)
            }
            .accessibilityHidden(true)
        }
    }
}

// MARK: - Card footer (web .psy-foot)

struct CardFooter: View {
    @Environment(DataPackStore.self) private var store
    let card: SubstanceCardData
    var showFlipButton: Bool = true
    var showCountry: Bool = false
    let sourcesAction: () -> Void
    let flipTitle: String
    let flipIcon: String
    let prominent: Bool
    var alignFlipTrailing: Bool = true
    let onFlip: () -> Void
    var onSpin: (() -> Void)? = nil

    private var versionDate: String {
        if let raw = card.lastUpdated,
           raw.range(of: #"^\d{4}-\d{2}-\d{2}$"#, options: .regularExpression) != nil {
            return raw
        }
        return defaultCardVersionDate
    }

    private var shortUrl: String {
        let prefix = store.locale == "en" ? "" : "/\(store.locale)"
        return "\(store.t("card.brand"))\(prefix)/\(card.slug)"
    }

    private var sourcesLabel: String {
        let raw = store.t("comboCard.sources")
        return raw == "comboCard.sources" ? store.t("card.sources") : raw
    }

    var body: some View {
        VStack(spacing: 3.5) {
            if showFlipButton || showCountry {
                HStack(spacing: 6) {
                    if showFlipButton, !alignFlipTrailing {
                        FlipButton(title: flipTitle, icon: flipIcon, prominent: prominent, action: onFlip)
                    }
                    Spacer(minLength: 0)
                    if showCountry {
                        CountryMenu()
                    }
                    if showFlipButton, alignFlipTrailing {
                        FlipButton(title: flipTitle, icon: flipIcon, prominent: prominent, action: onFlip)
                    }
                }
            }

            HStack(spacing: 6) {
                HStack(spacing: 4) {
                    Image("Logo")
                        .resizable()
                        .scaledToFit()
                        .frame(width: 13, height: 13)
                        .clipShape(.rect(cornerRadius: 3, style: .continuous))
                    Text("\(shortUrl) · \(versionDate)")
                        .cardFont(10.5, .semibold)
                        .foregroundStyle(PsyCardsColors.fgMute)
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
                }
                .frame(maxWidth: .infinity, alignment: .leading)

                Button(action: sourcesAction) {
                    HStack(spacing: 3) {
                        Text(sourcesLabel)
                            .cardFont(11, .bold)
                            .foregroundStyle(PsyCardsColors.fgMute)
                            .lineLimit(1)
                        PhIcon("caret-right-bold", size: 8.5)
                            .foregroundStyle(PsyCardsColors.fgMute.opacity(0.8))
                    }
                    .padding(.horizontal, 6)
                    .padding(.vertical, 2.5)
                    .tapArea()
                }
                .buttonStyle(.plain)
                .simultaneousGesture(
                    LongPressGesture(minimumDuration: 0.45)
                        .onEnded { _ in onSpin?() },
                    isEnabled: onSpin != nil
                )
            }
        }
        .padding(.top, 1)
    }
}

/// Compact country chip on the card back.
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
            HStack(spacing: 3) {
                Text(localInfo.code.map(LocalInfoStore.flag) ?? "🌍")
                    .cardFont(12)
                if let code = localInfo.code {
                    ViewThatFits(in: .horizontal) {
                        Text(localInfo.name(of: code, locale: store.swiftLocale))
                            .cardFont(11, .bold)
                            .lineLimit(1)
                            .fixedSize()
                        Text(code.uppercased())
                            .cardFont(11, .bold)
                            .lineLimit(1)
                            .fixedSize()
                    }
                } else {
                    Text(store.t("country.choose"))
                        .cardFont(11, .bold)
                        .lineLimit(1)
                }
                PhIcon("caret-down-bold", size: 8)
                    .opacity(0.6)
            }
            .foregroundStyle(PsyCardsColors.fg)
            .padding(.horizontal, 7)
            .frame(minHeight: 26)
            .background(PsyCardsColors.fg.opacity(0.07), in: .capsule)
            .overlay(Capsule().strokeBorder(PsyCardsColors.tileEdge))
            .contentShape(.capsule)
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
            .cardFont(11, .heavy)
            .foregroundStyle(PsyCardsColors.ink)
            .padding(.horizontal, 7)
            .padding(.vertical, 2)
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

@MainActor
private func tileText(_ text: String, size: CGFloat = 12, color: Color = PsyCardsColors.inkSoft) -> some View {
    Text(text)
        .cardFont(size)
        .foregroundStyle(color)
        .multilineTextAlignment(.leading)
        .fixedSize(horizontal: false, vertical: true)
}

/// Round 26 pt control in a tile's heading.
private struct TileInfoIcon: View {
    @Environment(\.cardScale) private var scale
    let icon: String
    var tint: Color? = nil
    var foreground: Color = PsyCardsColors.fg

    var body: some View {
        PhIcon(icon, size: 12)
            .foregroundStyle(foreground)
            .frame(width: 26 * scale, height: 26 * scale)
            .background((tint ?? PsyCardsColors.fg).opacity(tint == nil ? 0.08 : 0.22), in: .circle)
            .overlay(Circle().strokeBorder(tint?.opacity(0.5) ?? PsyCardsColors.tileEdge, lineWidth: 1))
    }
}

/// Small pill in a tile's heading ("+2 ⌄", "Combinations ›").
private struct TileChip: View {
    @Environment(\.cardScale) private var scale
    let title: String
    var icon: String? = nil

    var body: some View {
        HStack(spacing: 3) {
            Text(title)
                .cardFont(11, .bold)
                .lineLimit(1)
            if let icon { PhIcon(icon, size: 9) }
        }
        .foregroundStyle(PsyCardsColors.fg)
        .padding(.horizontal, 9)
        .frame(minHeight: 26 * scale)
        .background(PsyCardsColors.fg.opacity(0.08), in: .capsule)
        .overlay(Capsule().strokeBorder(PsyCardsColors.tileEdge, lineWidth: 1))
        .fixedSize()
    }
}

private struct Line: Shape {
    func path(in rect: CGRect) -> Path {
        var path = Path()
        path.move(to: CGPoint(x: rect.minX, y: rect.midY))
        path.addLine(to: CGPoint(x: rect.maxX, y: rect.midY))
        return path
    }
}

/// Compact single-line "Risks & safety ↻" / "↺ Dose" pill (web `.psy-flip`).
struct FlipButton: View {
    let title: String
    let icon: String
    let prominent: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 5) {
                if !prominent { PhIcon(icon, size: 12.5) }
                Text(title)
                    .cardFont(13, .heavy)
                    .lineLimit(1)
                if prominent { PhIcon(icon, size: 12.5) }
            }
            .foregroundStyle(prominent ? PsyCardsColors.ink : PsyCardsColors.fg)
            .padding(.horizontal, 12)
            .frame(minHeight: 34)
            .background(prominent ? PsyCardsColors.fg : PsyCardsColors.fg.opacity(0.1), in: .capsule)
            .shadow(color: prominent ? .black.opacity(0.35) : .clear, radius: 5, y: 2.5)
            .tapArea(5)
        }
        .buttonStyle(.plain)
    }
}

struct DependenceMeter: View {
    let level: Int
    var height: CGFloat = 6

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
