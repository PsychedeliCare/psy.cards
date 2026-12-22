import SwiftUI
import UIKit

private let defaultCardVersionDate = "2026-12-21"

// MARK: - Front: dose & timing (A6 105:148 bento parity with latest web CardFront.astro)

struct CardFrontView: View {
    @Environment(DataPackStore.self) private var store
    @Environment(BodyProfileStore.self) private var profile
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    let card: SubstanceCardData
    let moleculeAsset: String?
    var showsShadow: Bool = true
    var showFlipButton: Bool = true
    var preview: Bool = false
    let onFlip: () -> Void
    let onOpenDetail: (CardDetailRoute) -> Void
    var onSpin: (() -> Void)? = nil

    private var content: CardContent { card.content }
    private var face: Color { PsyCardsColors.cardFace(card.group, side: .front, unreviewed: card.isUnreviewed) }
    private var hue: Color {
        let base = PsyCardsColors.group(card.group)
        return card.isUnreviewed ? PsyCardsColors.ink3.mix(with: base, by: 0.48, in: .perceptual) : base
    }
    private var formattedName: String { PsyCardsColors.formattedDisplayName(card.displayName) }
    private var hasHologram: Bool { HologramImageCache.hasHologram(forSlug: card.slug) }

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
            ViewThatFits(in: .vertical) {
                sheetBody(compact: false)
                sheetBody(compact: true)
            }
        }
    }

    private func sheetBody(compact: Bool) -> some View {
        VStack(alignment: .leading, spacing: compact ? 4.5 : 5.5) {
            if card.isUnreviewed {
                UnreviewedBanner(
                    variant: .compact,
                    verificationStatus: card.verificationStatus,
                    lastUpdated: card.lastUpdated
                )
            }

            // Top 7/5 bento row: Dose tile (7) + Iridescent Hologram stamp & category pill (5)
            if hasHologram {
                TileRow(weights: [7, 5], spacing: 6) {
                    doseTile(narrow: true, compact: compact)
                    HologramStampSlot(
                        slug: card.slug,
                        group: card.group,
                        groupLabel: card.groupLabel,
                        hue: hue,
                        unreviewed: card.isUnreviewed
                    )
                }
            } else {
                HStack {
                    Spacer(minLength: 0)
                    Text(card.groupLabel)
                        .font(.system(size: 8.5, weight: .black))
                        .tracking(0.85)
                        .textCase(.uppercase)
                        .foregroundStyle(card.isUnreviewed ? PsyCardsColors.fg : PsyCardsColors.ink)
                        .padding(.horizontal, 7.5)
                        .padding(.vertical, 2.5)
                        .background(hue, in: .capsule)
                }
                doseTile(narrow: false, compact: compact)
            }

            // Paired 7/5 row: Personal ("For you" / "Start low") + Spacing
            if showPersonalTile && content.spacing != nil {
                TileRow(weights: [7, 5], spacing: 6) {
                    personalTile(compact: compact, grows: true)
                    if let spacing = content.spacing {
                        SpacingTile(card: card, spacing: spacing, hue: hue, compact: compact, grows: true) {
                            onOpenDetail(.spacing)
                        }
                    }
                }
                .fixedSize(horizontal: false, vertical: true)
            } else if showPersonalTile {
                personalTile(compact: compact, grows: false)
            } else if let spacing = content.spacing {
                SpacingTile(card: card, spacing: spacing, hue: hue, compact: compact, grows: false) {
                    onOpenDetail(.spacing)
                }
            }

            // Paired 7/5 row: Effects over time + Effects
            if showTimelineTile && !effects.isEmpty {
                TileRow(weights: [7, 5], spacing: 6) {
                    effectsOverTimeTile(compact: compact, grows: true)
                    effectsTile(compact: compact, grows: true)
                }
                .fixedSize(horizontal: false, vertical: true)
            } else if showTimelineTile {
                effectsOverTimeTile(compact: compact, grows: false)
            } else if !effects.isEmpty {
                effectsTile(compact: compact, grows: false)
            }

            // Test & prepare with inline colorimetric reagent preview dots
            if let prepare = content.prepare {
                prepareTile(prepare, compact: compact)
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
                    alignFlipTrailing: true,
                    onFlip: onFlip,
                    onSpin: onSpin
                )
            }
        }
        .padding(.horizontal, compact ? 8.5 : 9.5)
        .padding(.top, compact ? 6.5 : 8)
        .padding(.bottom, compact ? 6 : 7.5)
    }

    // MARK: Header (title + 2D floating synonym word cloud + glowing white molecule + info button)

    private var header: some View {
        let isWrappedMultiWord = formattedName.count > 14 && formattedName.contains(" ")
        let maxTitleWidth: CGFloat = moleculeAsset != nil ? (isWrappedMultiWord ? 150 : 168) : 225
        let titleFontSize: CGFloat = if isWrappedMultiWord {
            17.5
        } else if formattedName.count > 13 {
            19.5
        } else if formattedName.count > 10 {
            22
        } else {
            26
        }

        return Button {
            if !preview { onOpenDetail(.about) }
        } label: {
            HStack(alignment: .center, spacing: 6) {
                Text(formattedName)
                    .font(.system(size: titleFontSize, weight: .black))
                    .tracking(isWrappedMultiWord ? -0.5 : -0.8)
                    .foregroundStyle(.white)
                    .shadow(color: .black.opacity(0.2), radius: 2, y: 1)
                    .lineLimit(isWrappedMultiWord ? 2 : 1)
                    .minimumScaleFactor(0.66)
                    .multilineTextAlignment(.leading)
                    .frame(maxWidth: maxTitleWidth, alignment: .leading)
                    .fixedSize(horizontal: true, vertical: false)

                HeaderWordCloud(
                    key: card.key,
                    displayName: formattedName,
                    aliases: card.aliases
                )
                .frame(maxWidth: .infinity)
                .frame(height: 34)

                if let moleculeAsset {
                    ZStack {
                        Circle()
                            .fill(
                                RadialGradient(
                                    colors: [.white.opacity(0.24), .white.opacity(0.08), .clear],
                                    center: .center,
                                    startRadius: 0,
                                    endRadius: 21
                                )
                            )
                            .frame(width: 42, height: 42)
                        Image(moleculeAsset)
                            .renderingMode(.template)
                            .resizable()
                            .scaledToFit()
                            .foregroundStyle(.white)
                            .frame(width: 36, height: 36)
                            .opacity(card.isUnreviewed ? 0.74 : 0.94)
                            .shadow(color: .white.opacity(0.55), radius: 2.5)
                    }
                    .allowsHitTesting(false)
                    .accessibilityHidden(true)
                }

                if !preview {
                    PhIcon("info-bold", size: 12.5)
                        .foregroundStyle(.white.opacity(0.94))
                        .frame(width: 26, height: 26)
                        .background(.white.opacity(0.18), in: .circle)
                        .overlay(Circle().strokeBorder(.white.opacity(0.32), lineWidth: 1))
                }
            }
            .padding(.horizontal, 10)
            .padding(.vertical, 5)
            .frame(minHeight: 40, alignment: .leading)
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

    private func doseTile(narrow: Bool, compact: Bool) -> some View {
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
        return CardTile(compact: narrow || compact) {
            HStack(spacing: 4) {
                TileHeading(icon: doseIcon, title: store.t(doseTitleKey), iconColor: hue)
                if !narrow, let reference = card.referenceName, card.primary?.chartable == true {
                    Text(reference)
                        .font(.system(size: 9.5, weight: .bold))
                        .foregroundStyle(PsyCardsColors.fg)
                        .padding(.horizontal, 6)
                        .padding(.vertical, 1.5)
                        .background(hue.opacity(0.22), in: .capsule)
                        .lineLimit(1)
                }
                Spacer(minLength: 2)
                if !preview {
                    doseHeaderControls
                }
            }

            if narrow && (card.primary != nil || card.referenceName != nullReferenceCheck) {
                FlowLayout(spacing: 5, lineSpacing: 2) {
                    if let primary = card.primary {
                        RouteLabel(
                            chart: primary,
                            unitOverride: perKgWeight.map { "mg · \(store.number($0)) kg" }
                        )
                    }
                    if let reference = card.referenceName, card.primary?.chartable == true {
                        Text(reference)
                            .font(.system(size: 9.5, weight: .bold))
                            .foregroundStyle(PsyCardsColors.fg)
                            .padding(.horizontal, 5.5)
                            .padding(.vertical, 1.5)
                            .background(hue.opacity(0.22), in: .capsule)
                            .lineLimit(1)
                    }
                }
            } else if let primary = card.primary {
                RouteLabel(
                    chart: primary,
                    unitOverride: perKgWeight.map { "mg · \(store.number($0)) kg" }
                )
            }

            if let primary = card.primary, primary.chartable {
                DoseScaleView(chart: primary, face: face, weightKg: perKgWeight, markerValue: markerValue)
                    .padding(.horizontal, 1)
            } else if let primary = card.primary, let rows = primary.rows {
                DoseListView(rows: rows)
            } else if let breakdown = content.breakdown, !breakdown.isEmpty {
                VStack(alignment: .leading, spacing: 3.5) {
                    ForEach(breakdown) { row in
                        HStack(alignment: .firstTextBaseline, spacing: 6) {
                            Text(row.label)
                                .font(.system(size: 10.5, weight: .heavy))
                                .foregroundStyle(hue)
                            Text(row.value)
                                .font(.system(size: 10.5, weight: .semibold))
                                .foregroundStyle(PsyCardsColors.inkSoft)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.horizontal, 6)
                        .padding(.vertical, 3.5)
                        .background(PsyCardsColors.fg.opacity(0.045), in: .rect(cornerRadius: 6, style: .continuous))
                    }
                    if let dose = content.dose {
                        Text(dose)
                            .font(.system(size: 11))
                            .foregroundStyle(PsyCardsColors.fg)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
            } else if let dose = content.dose {
                Text(dose)
                    .font(.system(size: 11.5))
                    .foregroundStyle(PsyCardsColors.fg)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
    }

    private var nullReferenceCheck: String? { nil }

    private var doseHeaderControls: some View {
        HStack(spacing: 3) {
            Button {
                onOpenDetail(.ld50)
            } label: {
                HStack(spacing: 2.5) {
                    PhIcon(card.marginDanger ? "warning-fill" : "skull-fill", size: 10)
                    Text("LD₅₀")
                        .font(.system(size: 9.5, weight: .black))
                        .lineLimit(1)
                }
                .fixedSize()
                .foregroundStyle(card.marginDanger ? PsyCardsColors.emergencyInk : PsyCardsColors.fgMute)
                .padding(.horizontal, 5.5)
                .frame(minHeight: 22)
                .background(
                    Capsule().fill(card.marginDanger ? PsyCardsColors.emergency.opacity(0.22) : PsyCardsColors.fg.opacity(0.08))
                )
                .overlay(
                    Capsule().strokeBorder(card.marginDanger ? PsyCardsColors.emergency.opacity(0.55) : PsyCardsColors.tileEdge, lineWidth: 1)
                )
                .contentShape(.capsule)
            }
            .buttonStyle(.plain)
            .accessibilityLabel(store.t("card.margin"))
            .accessibilityIdentifier("margin-compare")

            Button {
                onOpenDetail(.body)
            } label: {
                ZStack(alignment: .topTrailing) {
                    PhIcon("user-fill", size: 11)
                        .foregroundStyle(profile.isEmpty ? PsyCardsColors.fgMute : hue)
                        .frame(width: 22, height: 22)
                        .background(
                            Circle().fill(profile.isEmpty ? PsyCardsColors.fg.opacity(0.08) : hue.opacity(0.22))
                        )
                        .overlay(
                            Circle().strokeBorder(profile.isEmpty ? PsyCardsColors.tileEdge : hue.opacity(0.55), lineWidth: 1)
                        )
                    if !profile.isEmpty {
                        Circle()
                            .fill(hue)
                            .frame(width: 6, height: 6)
                            .overlay(Circle().strokeBorder(face, lineWidth: 1))
                            .offset(x: 0.5, y: -0.5)
                    }
                }
                .contentShape(.circle)
            }
            .buttonStyle(.plain)
            .accessibilityLabel(store.t("body.title"))
            .accessibilityValue(bodyProfileSummary)
            .accessibilityIdentifier("dose-body-button")

            if hasDoseDetail {
                Button {
                    onOpenDetail(.doses)
                } label: {
                    HStack(spacing: 2) {
                        if !card.otherRoutes.isEmpty {
                            Text(store.t("card.otherRoutesCount", ["count": "\(card.otherRoutes.count)"]))
                                .font(.system(size: 9.5, weight: .bold))
                                .lineLimit(1)
                            PhIcon("caret-down-bold", size: 8)
                        } else {
                            PhIcon("info-bold", size: 10.5)
                        }
                    }
                    .fixedSize()
                    .foregroundStyle(PsyCardsColors.fg)
                    .padding(.horizontal, card.otherRoutes.isEmpty ? 0 : 5.5)
                    .frame(minWidth: 22, minHeight: 22)
                    .background(Capsule().fill(PsyCardsColors.fg.opacity(0.08)))
                    .overlay(Capsule().strokeBorder(PsyCardsColors.tileEdge, lineWidth: 1))
                    .contentShape(.capsule)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(card.otherRoutes.isEmpty ? store.t("substanceCard.doses") : "\(store.t("card.otherRoutes")) (\(card.otherRoutes.count))")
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
    private func personalTile(compact: Bool, grows: Bool) -> some View {
        if let personal = card.personal, !preview {
            TappableCardTile(compact: compact, grows: grows, action: { onOpenDetail(.body) }) {
                HStack(spacing: 4) {
                    TileHeading(icon: "user-fill", title: store.t("card.forYou"), iconColor: hue)
                    Spacer(minLength: 2)
                    PhIcon("sliders-horizontal-bold", size: 11.5)
                        .foregroundStyle(PsyCardsColors.fgMute)
                }
                personalBody(personal)
            }
            .accessibilityElement(children: .combine)
            .accessibilityHint(store.t("body.hint"))
            .accessibilityIdentifier("tile-personal")
        } else if let personal = card.personal {
            CardTile(compact: compact, grows: grows) {
                TileHeading(icon: "user-fill", title: store.t("card.forYou"), iconColor: hue)
                personalBody(personal)
            }
        } else {
            CardTile(compact: compact, grows: grows) {
                TileHeading(icon: "sparkle-fill", title: store.t("card.startLow"), iconColor: hue)
                if let dose = content.dose {
                    tileText(dose, compact: compact)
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
                .font(.system(size: 11))
                .foregroundStyle(PsyCardsColors.inkSoft)
                .fixedSize(horizontal: false, vertical: true)
        } else if let result = PersonalResult.make(personal, profile: profile.snapshot, store: store) {
            VStack(alignment: .leading, spacing: 1.5) {
                Text(result.value)
                    .font(.system(size: result.value.count > 9 ? 16 : 19, weight: .black).monospacedDigit())
                    .tracking(-0.5)
                    .foregroundStyle(PsyCardsColors.fg)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
                    .contentTransition(.numericText())
                Text(result.label)
                    .font(.system(size: 11, weight: .bold))
                    .foregroundStyle(PsyCardsColors.fg)
                Text(result.formula)
                    .font(.system(size: 9.5).monospacedDigit())
                    .foregroundStyle(PsyCardsColors.fgMute)
                    .contentTransition(.numericText())
            }
            .animation(.snappy, value: result)
        } else {
            switch personal {
            case .bac: tileText(store.t("card.setBody"), compact: true)
            case .caffeine: tileText(store.t("card.setWeight"), compact: true)
            default: if let dose = content.dose { tileText(dose, compact: true) }
            }
        }
    }

    private func lighterText(_ pct: Int?) -> String? {
        guard let pct else { return nil }
        return pct >= 5 ? store.t("card.lighter", ["pct": "\(pct)"]) : store.t("card.notLighter")
    }

    // MARK: Effects over time (compact 26+6 bar curve -> opens .timeline)

    private func effectsOverTimeTile(compact: Bool, grows: Bool) -> some View {
        let onsetText = card.timing.onset.map { EffectCurveMath.formatTimingRange($0, locale: store.swiftLocale) }
        let totalText = card.timing.duration.map { EffectCurveMath.formatTimingRange($0, locale: store.swiftLocale) }
        let peakHours = EffectCurveMath.buildEffectTimeline(card.timing).map { $0.peakEnd - $0.peakStart }
        let peakText = peakHours.map { EffectCurveMath.formatApproxHours($0, locale: store.swiftLocale) }

        return TappableCardTile(compact: compact, grows: grows, action: { onOpenDetail(.timeline) }) {
            HStack(spacing: 4) {
                TileHeading(icon: "clock-fill", title: store.t("card.effectsOverTime"), iconColor: hue)
                Spacer(minLength: 2)
                if !preview {
                    PhIcon("arrows-out-simple-bold", size: 11.5)
                        .foregroundStyle(PsyCardsColors.fgMute)
                }
            }
            if let curve = effectCurve {
                EffectMiniCurveView(curve: curve, hue: hue, isLSD: card.key == "lsd", preview: preview)
                    .frame(height: compact ? 28 : 34)
            }
            HStack(alignment: .top, spacing: 6) {
                if let onsetText {
                    timingStat(label: store.t("card.phaseOnset"), value: onsetText.value, unit: onsetText.unit, isTotal: false)
                }
                if let peakText {
                    timingStat(label: "≈ \(store.t("card.phasePeak"))", value: peakText.value, unit: peakText.unit, isTotal: false)
                }
                if let totalText {
                    timingStat(label: store.t("timeline.total"), value: totalText.value, unit: totalText.unit, isTotal: true)
                }
            }
        }
        .allowsHitTesting(!preview)
        .accessibilityElement(children: .combine)
        .accessibilityHint(store.t("timeline.open"))
        .accessibilityIdentifier("tile-timeline")
    }

    private func timingStat(label: String, value: String, unit: String, isTotal: Bool) -> some View {
        VStack(alignment: .leading, spacing: 0.5) {
            Text(label)
                .font(.system(size: 9.5, weight: .bold))
                .foregroundStyle(isTotal ? PsyCardsColors.fgMute : hue)
                .lineLimit(1)
            Text("\(value) \(unit)")
                .font(.system(size: 10.5, weight: .black).monospacedDigit())
                .foregroundStyle(PsyCardsColors.fg)
                .lineLimit(1)
                .minimumScaleFactor(0.75)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    // MARK: Effects (-> opens .effects when pwEffects exist)

    @ViewBuilder
    private func effectsTile(compact: Bool, grows: Bool) -> some View {
        let pwCount = card.details.pwEffects.count
        if pwCount > 0 && !preview {
            TappableCardTile(compact: compact, grows: grows, action: { onOpenDetail(.effects) }) {
                effectsTileBody(pwCount: pwCount, compact: compact)
            }
            .accessibilityElement(children: .combine)
            .accessibilityHint(store.t("effects.tapToExplore"))
            .accessibilityIdentifier("tile-effects")
        } else {
            CardTile(compact: compact, grows: grows) {
                effectsTileBody(pwCount: preview ? 0 : pwCount, compact: compact)
            }
            .accessibilityElement(children: .combine)
        }
    }

    @ViewBuilder
    private func effectsTileBody(pwCount: Int, compact: Bool) -> some View {
        HStack(spacing: 4) {
            TileHeading(icon: "sparkle-fill", title: store.t("substanceCard.effects"), iconColor: hue)
            Spacer(minLength: 2)
            if pwCount > 0 {
                HStack(spacing: 2) {
                    Text("+\(pwCount)")
                        .font(.system(size: 9.5, weight: .black).monospacedDigit())
                        .foregroundStyle(PsyCardsColors.fg)
                    PhIcon("caret-right-bold", size: 8)
                        .foregroundStyle(PsyCardsColors.fgMute)
                }
                .padding(.horizontal, 5.5)
                .padding(.vertical, 1.5)
                .background(PsyCardsColors.fg.opacity(0.08), in: .capsule)
                .overlay(Capsule().strokeBorder(PsyCardsColors.tileEdge))
            }
        }
        VStack(alignment: .leading, spacing: compact ? 2.5 : 3.5) {
            ForEach(effects) { effect in
                HStack(spacing: 5) {
                    PhIcon(effect.icon, size: 12)
                        .foregroundStyle(hue)
                        .frame(width: 14)
                    Text(effect.label)
                        .font(.system(size: compact ? 10.5 : 11, weight: .semibold))
                        .foregroundStyle(PsyCardsColors.fg)
                        .lineLimit(2)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
        }
    }

    // MARK: Prepare (with colorimetric reagent dots -> opens .prepare)

    @ViewBuilder
    private func prepareTile(_ prepare: String, compact: Bool) -> some View {
        let reactions = card.reagents?.reactions ?? []
        if preview {
            CardTile(compact: compact) {
                prepareTileBody(prepare, reactions: reactions, compact: compact)
            }
        } else {
            TappableCardTile(compact: compact, action: { onOpenDetail(.prepare) }) {
                prepareTileBody(prepare, reactions: reactions, compact: compact)
            }
            .accessibilityElement(children: .combine)
            .accessibilityIdentifier("tile-prepare")
        }
    }

    @ViewBuilder
    private func prepareTileBody(_ prepare: String, reactions: [ReagentReaction], compact: Bool) -> some View {
        HStack(spacing: 6) {
            TileHeading(icon: "test-tube-fill", title: store.t("card.prepare"), iconColor: hue)
            Spacer(minLength: 4)
            if !reactions.isEmpty {
                ReagentDotsPreview(reactions: Array(reactions.prefix(5)))
            }
            if !preview {
                PhIcon("info-bold", size: 11.5)
                    .foregroundStyle(PsyCardsColors.fgMute)
            }
        }
        tileText(prepare, compact: compact, lineLimit: compact ? 2 : 3)
        if let dose = content.dose, isBacOrCaffeine {
            tileText(dose, color: PsyCardsColors.fgMute, compact: compact, lineLimit: 2)
                .padding(.top, 4)
                .overlay(alignment: .top) {
                    Line()
                        .stroke(PsyCardsColors.tileEdge, style: StrokeStyle(lineWidth: 1, dash: [3, 3]))
                        .frame(height: 1)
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

// MARK: - 2D Floating Header Synonym Word Cloud (web CardFront.astro buildHeaderWordCloud)

private struct HeaderWordCloud: View {
    let key: String
    let displayName: String
    let aliases: [String]

    private struct Candidate: Identifiable {
        let id: Int
        let text: String
        let fontSize: CGFloat
        let weight: UIFont.Weight
        let swiftWeight: Font.Weight
        let opacity: Double
    }

    private var candidates: [Candidate] {
        let normTitle = displayName.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        let sizes: [CGFloat] = [9.0, 8.2, 8.8, 8.0, 8.5, 8.0]
        let uiWeights: [UIFont.Weight] = [.bold, .semibold, .bold, .medium, .semibold, .medium]
        let swWeights: [Font.Weight] = [.bold, .semibold, .bold, .medium, .semibold, .medium]
        let opacities: [Double] = [0.84, 0.64, 0.76, 0.58, 0.72, 0.58]

        var list: [Candidate] = []
        for raw in aliases {
            let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !trimmed.isEmpty, trimmed.lowercased() != normTitle, trimmed.count <= 16 else { continue }
            let i = list.count
            list.append(Candidate(
                id: i,
                text: trimmed,
                fontSize: sizes[i % sizes.count],
                weight: uiWeights[i % uiWeights.count],
                swiftWeight: swWeights[i % swWeights.count],
                opacity: opacities[i % opacities.count]
            ))
            if list.count == 6 { break }
        }
        return list
    }

    private var seed: Int {
        var acc = 0
        for scalar in key.unicodeScalars {
            acc = (acc &* 31 &+ Int(scalar.value)) & 0x7FFFFFFF
        }
        return acc
    }

    var body: some View {
        let items = candidates
        if items.isEmpty {
            Color.clear
                .accessibilityHidden(true)
        } else {
            HeaderWordCloudLayout(seed: seed) {
                ForEach(items) { item in
                    Text(item.text)
                        .font(.system(size: item.fontSize, weight: item.swiftWeight))
                        .foregroundStyle(.white.opacity(item.opacity))
                        .lineLimit(1)
                        .fixedSize()
                }
            }
            .allowsHitTesting(false)
            .accessibilityHidden(true)
        }
    }
}

private struct HeaderWordCloudLayout: Layout {
    let seed: Int

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        CGSize(width: proposal.width ?? 80, height: proposal.height ?? 34)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        let availW = bounds.width
        let availH = bounds.height
        guard availW >= 42, availH > 0, !subviews.isEmpty else {
            for s in subviews { s.place(at: CGPoint(x: -9999, y: -9999), proposal: .zero) }
            return
        }

        let gap: CGFloat = 9
        let pad: CGFloat = 4
        let sizes = subviews.map { $0.sizeThatFits(.unspecified) }
        var lanes: [[Int]] = [[], []]
        var laneWidths: [CGFloat] = [0, 0]
        var placedSet = Set<Int>()

        for (idx, sz) in sizes.enumerated() {
            guard sz.width <= availW - pad * 2 else { continue }
            let eligible = (0..<2).filter { lane in
                lanes[lane].count < 2 &&
                    laneWidths[lane] + (lanes[lane].isEmpty ? 0 : gap) + sz.width <= availW - pad * 2
            }
            guard !eligible.isEmpty else { continue }
            let chosen = eligible.sorted { a, b in
                if lanes[a].count != lanes[b].count { return lanes[a].count < lanes[b].count }
                let remDiff = (availW - laneWidths[b]) - (availW - laneWidths[a])
                if abs(remDiff) > 6 { return remDiff < 0 }
                return ((a + seed) % 2) < ((b + seed) % 2)
            }.first!
            laneWidths[chosen] += (lanes[chosen].isEmpty ? 0 : gap) + sz.width
            lanes[chosen].append(idx)
            placedSet.insert(idx)
        }

        for idx in subviews.indices where !placedSet.contains(idx) {
            subviews[idx].place(at: CGPoint(x: -9999, y: -9999), proposal: .zero)
        }

        let activeLanes = (0..<2).filter { !lanes[$0].isEmpty }
        guard !activeLanes.isEmpty else { return }

        if placedSet.count == 1, let only = placedSet.first {
            let sz = sizes[only]
            subviews[only].place(
                at: CGPoint(x: bounds.midX - sz.width / 2, y: bounds.midY - sz.height / 2),
                proposal: ProposedViewSize(sz)
            )
            return
        }

        let flip = (seed % 2 == 1) ? -1 : 1
        let baseYs: [CGFloat] = activeLanes.count == 1 ? [0.50] : [0.27, 0.75]
        let pairTemplates: [[Double]] = flip > 0
            ? [[22.0, 74.0], [34.0, 84.0]]
            : [[34.0, 84.0], [22.0, 74.0]]
        let gapPct = Double(gap / max(availW, 1)) * 100.0

        for (laneIdx, laneId) in activeLanes.enumerated() {
            let indices = lanes[laneId]
            let targets: [Double] = indices.count == 1
                ? [((laneIdx + flip) % 2 == 0) ? 34.0 : 68.0]
                : pairTemplates[laneIdx % 2]
            let placed = LabelLayout.spread(
                indices.enumerated().map { j, idx in
                    LabelLayout.Box(
                        pos: targets[j],
                        width: Double(sizes[idx].width / availW) * 100.0,
                        priority: 10 - idx
                    )
                },
                gap: gapPct
            )
            let centerY = bounds.minY + availH * baseYs[laneIdx]
            var renderedIndices = Set<Int>()
            for item in placed {
                let subIdx = indices[item.index]
                renderedIndices.insert(subIdx)
                let sz = sizes[subIdx]
                let cx = bounds.minX + CGFloat(item.x / 100.0) * availW
                let x = min(max(cx - sz.width / 2, bounds.minX + pad), max(bounds.minX + pad, bounds.maxX - sz.width - pad))
                let y = min(max(centerY - sz.height / 2, bounds.minY), max(bounds.minY, bounds.maxY - sz.height))
                subviews[subIdx].place(at: CGPoint(x: x, y: y), proposal: ProposedViewSize(sz))
            }
            for subIdx in indices where !renderedIndices.contains(subIdx) {
                subviews[subIdx].place(at: CGPoint(x: -9999, y: -9999), proposal: .zero)
            }
        }
    }
}

// MARK: - Inline Reagent Colour Dots Preview (web .psy-reagent-dots)

struct ReagentDotsPreview: View {
    let reactions: [ReagentReaction]

    var body: some View {
        HStack(spacing: 3.5) {
            ForEach(reactions) { reaction in
                ReagentDot(reaction: reaction)
                    .frame(width: 9.5, height: 9.5)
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

// MARK: - Back: risks & safety (A6 105:148 bento parity with latest web CardBack.astro)

struct CardBackView: View {
    @Environment(DataPackStore.self) private var store
    @Environment(LocalInfoStore.self) private var localInfo
    let card: SubstanceCardData
    var showsShadow: Bool = true
    var showFlipButton: Bool = true
    let onFlip: () -> Void
    let onOpenDetail: (CardDetailRoute) -> Void
    let onSelectCombo: (String) -> Void
    var onSpin: (() -> Void)? = nil

    private var content: CardContent { card.content }
    private var hue: Color {
        let base = PsyCardsColors.group(card.group)
        return card.isUnreviewed ? PsyCardsColors.ink3.mix(with: base, by: 0.48, in: .perceptual) : base
    }

    var body: some View {
        CardSurface(card: card, side: .back, showsShadow: showsShadow) {
            header
        } sheet: {
            ViewThatFits(in: .vertical) {
                sheetBody(compact: false)
                sheetBody(compact: true)
            }
        }
    }

    private func sheetBody(compact: Bool) -> some View {
        let organisations = localInfo.organisations(for: card.key)
        return VStack(alignment: .leading, spacing: compact ? 3.5 : 4.5) {
            if card.isUnreviewed {
                UnreviewedBanner(variant: .compact)
            }

            if let risks = content.risks, !risks.isEmpty {
                risksTile(risks, compact: compact)
            }

            avoidAndCautionTile(compact: compact)

            if let overdose = content.overdose {
                emergencyTile(overdose, compact: compact)
            }

            TileRow(weights: [7, 5], spacing: 6) {
                legalTile(compact: compact)
                dependenceTile(compact: compact)
            }
            .fixedSize(horizontal: false, vertical: true)

            if !organisations.isEmpty {
                helpStripTile(organisations, compact: compact)
            }

            Spacer(minLength: 0)

            CardFooter(
                card: card,
                showFlipButton: showFlipButton,
                sourcesAction: { onOpenDetail(.about) },
                flipTitle: store.t("card.faceDose"),
                flipIcon: "arrows-counter-clockwise-bold",
                prominent: false,
                alignFlipTrailing: false,
                onFlip: onFlip,
                onSpin: onSpin
            )
        }
        .padding(.horizontal, compact ? 8.5 : 9)
        .padding(.top, compact ? 5.5 : 7)
        .padding(.bottom, compact ? 5.5 : 6.5)
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(PsyCardsColors.formattedDisplayName(card.displayName))
                .font(.system(size: 9.5, weight: .black))
                .tracking(1.1)
                .textCase(.uppercase)
                .foregroundStyle(.white.opacity(0.84))
            Text(store.t("card.flipToSafety"))
                .font(.system(size: 18, weight: .black))
                .tracking(-0.5)
                .foregroundStyle(.white)
                .accessibilityAddTraits(.isHeader)
        }
        .padding(.horizontal, 10)
        .padding(.vertical, 5.5)
        .frame(minHeight: 40, alignment: .leading)
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    // MARK: Risks

    private func risksTile(_ risks: [RiskItem], compact: Bool) -> some View {
        CardTile(compact: true) {
            TileHeading(icon: "warning-fill", title: store.t("card.risks"), iconColor: hue)
            VStack(alignment: .leading, spacing: compact ? 3.5 : 4.5) {
                ForEach(risks) { risk in
                    HStack(alignment: .top, spacing: 7) {
                        PhIcon(risk.icon, size: 13)
                            .foregroundStyle(PsyCardsColors.riskIcon)
                            .frame(width: 22, height: 22)
                            .background(PsyCardsColors.riskIconWell, in: .rect(cornerRadius: 6, style: .continuous))
                        Text("\(Text("\(risk.title).").fontWeight(.bold).foregroundStyle(PsyCardsColors.fg)) \(risk.text)")
                            .font(.system(size: compact ? 10.5 : 11))
                            .foregroundStyle(PsyCardsColors.inkSoft)
                            .lineLimit(compact ? 2 : 3)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    .accessibilityElement(children: .combine)
                }
            }
        }
    }

    // MARK: Avoid + inline Caution

    private func avoidAndCautionTile(compact: Bool) -> some View {
        let maxAvoid = compact ? 4 : 5
        let maxCaution = compact ? 4 : 5
        let shownAvoid = card.avoid.count > maxAvoid + 1 ? Array(card.avoid.prefix(maxAvoid)) : card.avoid
        let hiddenAvoid = card.avoid.count - shownAvoid.count
        let caution = card.cautionList
        let shownCaution = caution.count > maxCaution + 1 ? Array(caution.prefix(maxCaution)) : caution
        let hiddenCaution = caution.count - shownCaution.count
        let contraindications = card.isExcludedFromMatrix ? content.contraindications : nil
        let avoidTitleKey = card.isExcludedFromMatrix
            ? (card.resolvedCardKind == "mixture" ? "cardKinds.mixtureAvoidTitle" : "cardKinds.contraindicationsTitle")
            : "card.avoid"
        let avoidBtnKey = card.isExcludedFromMatrix ? "cardKinds.contraindicationsBtn" : "substanceCard.combos"

        return CardTile(compact: true) {
            HStack(spacing: 6) {
                TileHeading(icon: "prohibit-fill", title: store.t(avoidTitleKey), iconColor: hue)
                Spacer(minLength: 4)
                Button {
                    onOpenDetail(.combinations)
                } label: {
                    HStack(spacing: 2.5) {
                        Text(store.t(avoidBtnKey))
                        PhIcon("caret-right-bold", size: 8.5)
                    }
                    .font(.system(size: 10, weight: .bold))
                    .foregroundStyle(PsyCardsColors.fg)
                    .padding(.horizontal, 7.5)
                    .padding(.vertical, 3)
                    .background(PsyCardsColors.fg.opacity(0.08), in: .capsule)
                    .overlay(Capsule().strokeBorder(PsyCardsColors.tileEdge))
                }
                .buttonStyle(.plain)
                .accessibilityIdentifier("all-combinations")
            }

            if let contraindications {
                FlowLayout(spacing: 4, lineSpacing: 4) {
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
                                    .font(.system(size: 10.5, weight: .black))
                            }
                            .foregroundStyle(PsyCardsColors.ink(onStatus: statusKey))
                            .padding(.leading, 6)
                            .padding(.trailing, 8)
                            .frame(minHeight: 23)
                            .background(PsyCardsColors.status(statusKey), in: .capsule)
                            .contentShape(.capsule)
                        }
                        .buttonStyle(.plain)
                    }
                }
                if let extraCaution = contraindications.caution, !extraCaution.isEmpty {
                    Text("\(Text("\(store.t("card.caution")):").fontWeight(.black).foregroundStyle(PsyCardsColors.caution)) \(extraCaution.joined(separator: ", "))")
                        .font(.system(size: 10.5, weight: .semibold))
                        .foregroundStyle(PsyCardsColors.inkSoft)
                        .fixedSize(horizontal: false, vertical: true)
                }
            } else if card.avoid.isEmpty {
                tileText(store.t("card.avoidNone"), compact: compact)
            } else {
                FlowLayout(spacing: 4, lineSpacing: 4) {
                    ForEach(shownAvoid) { combo in
                        Button {
                            onSelectCombo(combo.key)
                        } label: {
                            let baseColor = PsyCardsColors.status(combo.statusKey)
                            let fill = combo.isUnreviewed
                                ? PsyCardsColors.ink3.mix(with: baseColor, by: 0.45, in: .perceptual)
                                : baseColor
                            HStack(spacing: 3.5) {
                                StatusIcon(name: combo.icon, size: 12)
                                Text(combo.label)
                                    .font(.system(size: 10.5, weight: .black))
                            }
                            .foregroundStyle(combo.isUnreviewed ? PsyCardsColors.fg : PsyCardsColors.ink(onStatus: combo.statusKey))
                            .padding(.leading, 6)
                            .padding(.trailing, 8)
                            .frame(minHeight: 23)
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
                                .font(.system(size: 10, weight: .bold))
                                .foregroundStyle(PsyCardsColors.fg)
                                .padding(.horizontal, 7.5)
                                .frame(minHeight: 23)
                                .background(PsyCardsColors.fg.opacity(0.09), in: .capsule)
                                .overlay(Capsule().strokeBorder(PsyCardsColors.tileEdge))
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel(store.t("substanceCard.combos"))
                    }
                }
            }

            if !card.isExcludedFromMatrix && !shownCaution.isEmpty {
                FlowLayout(spacing: 3.5, lineSpacing: 2) {
                    Text("\(store.t("card.caution")):")
                        .font(.system(size: 10.5, weight: .black))
                        .foregroundStyle(PsyCardsColors.caution)

                    ForEach(Array(shownCaution.enumerated()), id: \.element.id) { index, item in
                        Button {
                            onSelectCombo(item.key)
                        } label: {
                            let comma = index < shownCaution.count - 1 ? "," : ""
                            Text(item.label + comma)
                                .font(.system(size: 10.5, weight: .semibold))
                                .foregroundStyle(item.isUnreviewed ? PsyCardsColors.unreviewedBadgeFg : PsyCardsColors.inkSoft)
                                .underline(true, pattern: item.isUnreviewed ? .dot : .solid, color: item.isUnreviewed ? PsyCardsColors.unreviewedBadgeBorder : PsyCardsColors.fg.opacity(0.3))
                        }
                        .buttonStyle(.plain)
                    }
                    if hiddenCaution > 0 {
                        Button {
                            onOpenDetail(.combinations)
                        } label: {
                            Text(store.t("card.otherRoutesCount", ["count": "\(hiddenCaution)"]))
                                .font(.system(size: 10, weight: .bold))
                                .foregroundStyle(PsyCardsColors.fgMute)
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
        }
    }

    // MARK: Emergency

    private func emergencyTile(_ overdose: Overdose, compact: Bool) -> some View {
        let number = localInfo.emergencyNumber
        let country = localInfo.current
        return CardTile(
            tint: PsyCardsColors.emergency.opacity(0.11),
            edge: PsyCardsColors.emergency.opacity(0.45),
            compact: true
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
                        HStack(spacing: 4) {
                            PhIcon("phone-call-fill", size: 12.5)
                            Text(store.t("card.call", ["number": number]))
                                .font(.system(size: 11, weight: .black))
                        }
                        .foregroundStyle(.white)
                        .padding(.horizontal, 9.5)
                        .frame(minHeight: 25)
                        .background(PsyCardsColors.emergencyStrong, in: .capsule)
                        .shadow(color: PsyCardsColors.emergencyStrong.opacity(0.45), radius: 4, y: 2)
                    }
                }
            }

            Text("\(Text("\(store.t("card.signs")):").fontWeight(.bold).foregroundStyle(PsyCardsColors.emergencyInk)) \(overdose.signs.joined(separator: " · "))")
                .font(.system(size: compact ? 10.5 : 11))
                .foregroundStyle(PsyCardsColors.inkSoft)
                .lineLimit(compact ? 2 : 3)
                .fixedSize(horizontal: false, vertical: true)

            VStack(alignment: .leading, spacing: 2) {
                ForEach(Array(overdose.actions.enumerated()), id: \.offset) { index, action in
                    let localizedAction = action.replacingOccurrences(of: "112", with: number)
                    HStack(alignment: .firstTextBaseline, spacing: 5) {
                        Text("\(index + 1).")
                            .fontWeight(.heavy)
                            .foregroundStyle(PsyCardsColors.emergencyMarker)
                            .monospacedDigit()
                        Text(localizedAction)
                            .foregroundStyle(PsyCardsColors.fg)
                            .lineLimit(compact ? 1 : 2)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    .font(.system(size: compact ? 10.5 : 11))
                    .accessibilityElement(children: .combine)
                    .accessibilityLabel("\(index + 1). \(localizedAction)")
                }
            }

            if let country, country.emergency.poison != nil || country.callingForHelp != nil || (!compact && country.emergency.poisonNote != nil) {
                VStack(alignment: .leading, spacing: 3) {
                    FlowLayout(spacing: 6, lineSpacing: 4) {
                        if let poison = country.emergency.poison, let url = LocalInfoStore.telURL(poison.phone) {
                            Link(destination: url) {
                                HStack(spacing: 4) {
                                    PhIcon("first-aid-kit-fill", size: 11)
                                    Text(store.t("card.poisonCentre", ["number": poison.phone]))
                                        .font(.system(size: 10, weight: .black))
                                }
                                .foregroundStyle(PsyCardsColors.emergencyInk)
                                .padding(.horizontal, 7.5)
                                .frame(minHeight: 23)
                                .background(PsyCardsColors.emergency.opacity(0.16), in: .capsule)
                                .overlay(Capsule().strokeBorder(PsyCardsColors.emergency.opacity(0.35)))
                            }
                            .accessibilityHint(poison.name)
                        }
                        if country.callingForHelp != nil {
                            Button {
                                onOpenDetail(.emergency)
                            } label: {
                                HStack(spacing: 3) {
                                    Text(store.t("card.policeQuestion"))
                                    PhIcon("caret-right-bold", size: 8.5)
                                }
                                .font(.system(size: 10, weight: .bold))
                                .foregroundStyle(PsyCardsColors.emergencyInk)
                                .padding(.horizontal, 7.5)
                                .frame(minHeight: 23)
                                .background(PsyCardsColors.fg.opacity(0.08), in: .capsule)
                                .overlay(Capsule().strokeBorder(PsyCardsColors.emergency.opacity(0.35)))
                            }
                            .buttonStyle(.plain)
                            .accessibilityIdentifier("police-question")
                        }
                    }
                    if !compact, let poisonNote = country.emergency.poisonNote, !poisonNote.isEmpty {
                        Text(poisonNote)
                            .font(.system(size: 10))
                            .foregroundStyle(PsyCardsColors.emergencyInk.opacity(0.8))
                            .lineLimit(2)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
                .padding(.top, 3)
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
                endRadius: 220
            )
            .clipShape(.rect(cornerRadius: 12, style: .continuous))
        }
    }

    // MARK: Legal status (paired 7/5 with Dependence)

    private func legalTile(compact: Bool) -> some View {
        let country = localInfo.current
        let entry = country?.substances[card.key]
        return CardTile(compact: true, grows: true) {
            HStack(spacing: 4) {
                TileHeading(icon: "gavel-fill", title: store.t("card.legal"), iconColor: hue)
                    .layoutPriority(1)
                Spacer(minLength: 2)
                CountryMenu()
            }
            if country != nil, let entry {
                Button {
                    onOpenDetail(.legal)
                } label: {
                    VStack(alignment: .leading, spacing: 3.5) {
                        LegalStatusPill(status: entry.status)
                        if let note = entry.note {
                            Text(note)
                                .font(.system(size: 10))
                                .foregroundStyle(PsyCardsColors.inkSoft)
                                .lineLimit(compact ? 1 : 2)
                                .multilineTextAlignment(.leading)
                        }
                        Spacer(minLength: 0)
                        HStack(spacing: 2.5) {
                            Text(store.t("card.legalDetails"))
                            PhIcon("caret-right-bold", size: 8.5)
                        }
                        .font(.system(size: 10, weight: .heavy))
                        .foregroundStyle(PsyCardsColors.fg)
                    }
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
                    .contentShape(.rect)
                }
                .buttonStyle(.plain)
                .accessibilityIdentifier("legal-details")
            } else if let code = localInfo.code, country != nil {
                let countryName = localInfo.name(of: code, locale: store.swiftLocale)
                tileText(store.t("country.noSubstanceData", ["country": countryName]), compact: true, lineLimit: 2)
            } else {
                tileText(store.t(localInfo.code == nil ? "country.prompt" : "country.noData"), compact: true, lineLimit: 2)
            }
        }
    }

    // MARK: Dependence (paired 5/7 with Legal status)

    private func dependenceTile(compact: Bool) -> some View {
        let level = card.dependence.clampedLevel
        let label = store.t("card.dependenceLevels.\(level)")
        return TappableCardTile(compact: true, grows: true, action: { onOpenDetail(.dependence) }) {
            HStack(spacing: 4) {
                TileHeading(icon: "link-break-fill", title: store.t("card.dependence"), iconColor: hue)
                Spacer(minLength: 0)
                PhIcon("info-bold", size: 11)
                    .foregroundStyle(PsyCardsColors.fgMute)
            }
            DependenceMeter(level: level, height: 6)
                .accessibilityHidden(true)
            Text(label)
                .font(.system(size: 13, weight: .black))
                .foregroundStyle(PsyCardsColors.fg)
                .lineLimit(1)
            if let text = content.dependence {
                Text(text)
                    .font(.system(size: 10))
                    .foregroundStyle(PsyCardsColors.fgMute)
                    .lineLimit(compact ? 1 : 2)
                    .multilineTextAlignment(.leading)
            }
        }
        .accessibilityElement(children: .combine)
        .accessibilityLabel("\(store.t("card.dependence")): \(label)")
        .accessibilityHint(store.t("card.info"))
        .accessibilityIdentifier("tile-dependence")
    }

    // MARK: Compact Help & support strip

    private func helpStripTile(_ organisations: [Organisation], compact: Bool) -> some View {
        TappableCardTile(compact: true, action: { onOpenDetail(.help) }) {
            if compact {
                HStack(spacing: 6) {
                    TileHeading(icon: "hand-heart-fill", title: store.t("card.help"), iconColor: hue)
                    Text(organisations.prefix(2).map(\.name).joined(separator: " · "))
                        .font(.system(size: 10, weight: .bold))
                        .foregroundStyle(PsyCardsColors.fg)
                        .lineLimit(1)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    PhIcon("caret-right-bold", size: 8.5)
                        .foregroundStyle(PsyCardsColors.fgMute)
                }
            } else {
                HStack(spacing: 6) {
                    TileHeading(icon: "hand-heart-fill", title: store.t("card.help"), iconColor: hue)
                    Spacer(minLength: 4)
                    HStack(spacing: 2.5) {
                        Text(store.t("card.helpAll"))
                        PhIcon("caret-right-bold", size: 8.5)
                    }
                    .font(.system(size: 10, weight: .heavy))
                    .foregroundStyle(PsyCardsColors.fgMute)
                }
                FlowLayout(spacing: 7, lineSpacing: 3) {
                    ForEach(organisations.prefix(3)) { org in
                        HStack(spacing: 4) {
                            Circle()
                                .fill(hue.opacity(0.75))
                                .frame(width: 4.5, height: 4.5)
                            Text(org.name)
                                .font(.system(size: 10.5, weight: .bold))
                                .foregroundStyle(PsyCardsColors.fg)
                                .lineLimit(1)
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
    var compact: Bool = false
    var grows: Bool = true
    let onTap: () -> Void

    var body: some View {
        TappableCardTile(compact: compact, grows: grows, action: onTap) {
            HStack(spacing: 4) {
                TileHeading(icon: "calendar-dots-fill", title: store.t("card.spacing"), iconColor: hue)
                Spacer(minLength: 2)
                PhIcon("info-bold", size: 11.5)
                    .foregroundStyle(PsyCardsColors.fgMute)
            }
            VStack(alignment: .leading, spacing: 1.5) {
                Text(spacing.value)
                    .font(.system(size: 17.5, weight: .black))
                    .tracking(-0.5)
                    .foregroundStyle(PsyCardsColors.fg)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
                Text(spacing.label)
                    .font(.system(size: 10.5, weight: .bold))
                    .foregroundStyle(hue)
                    .lineLimit(2)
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
            VStack(alignment: .leading, spacing: 2.5) {
                HStack(spacing: 3) {
                    ForEach(Array(cells.enumerated()), id: \.offset) { _, used in
                        Circle()
                            .fill(used ? hue : PsyCardsColors.fg.opacity(0.14))
                            .frame(width: 6, height: 6)
                            .shadow(color: used ? hue.opacity(0.6) : .clear, radius: 2.5)
                    }
                }
                Text(store.t("card.spacingSpan", [
                    "count": "\(cells.count)",
                    "unit": store.t("card.units.\(spacing.unit ?? "week")"),
                ]))
                .font(.system(size: 9.5))
                .foregroundStyle(PsyCardsColors.fgMute)
            }
            .accessibilityHidden(true)
        }
    }
}

// MARK: - Compact two-row card footer (web .psy-foot)

struct CardFooter: View {
    @Environment(DataPackStore.self) private var store
    let card: SubstanceCardData
    var showFlipButton: Bool = true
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
            if showFlipButton {
                HStack {
                    if alignFlipTrailing { Spacer(minLength: 0) }
                    FlipButton(title: flipTitle, icon: flipIcon, prominent: prominent, action: onFlip)
                    if !alignFlipTrailing { Spacer(minLength: 0) }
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
                        .font(.system(size: 10, weight: .bold))
                        .foregroundStyle(PsyCardsColors.fgMute)
                        .lineLimit(1)
                }
                .frame(maxWidth: .infinity, alignment: .leading)

                Button(action: sourcesAction) {
                    HStack(spacing: 3) {
                        Text(sourcesLabel)
                            .font(.system(size: 10.5, weight: .bold))
                            .foregroundStyle(PsyCardsColors.fgMute)
                            .lineLimit(1)
                        PhIcon("caret-right-bold", size: 8.5)
                            .foregroundStyle(PsyCardsColors.fgMute.opacity(0.8))
                    }
                    .padding(.horizontal, 6)
                    .padding(.vertical, 2.5)
                    .contentShape(.capsule)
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
                    .font(.system(size: 10.5))
                if let code = localInfo.code {
                    ViewThatFits(in: .horizontal) {
                        Text(localInfo.name(of: code, locale: store.swiftLocale))
                            .font(.system(size: 10, weight: .bold))
                            .lineLimit(1)
                            .fixedSize()
                        Text(code.uppercased())
                            .font(.system(size: 10, weight: .bold))
                            .lineLimit(1)
                            .fixedSize()
                    }
                } else {
                    Text(store.t("country.choose"))
                        .font(.system(size: 10, weight: .bold))
                        .lineLimit(1)
                }
                PhIcon("caret-down-bold", size: 8)
                    .opacity(0.6)
            }
            .foregroundStyle(PsyCardsColors.fg)
            .padding(.horizontal, 7)
            .frame(minHeight: 22)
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
            .font(.system(size: 10, weight: .black))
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

private func tileText(_ text: String, color: Color = PsyCardsColors.inkSoft, compact: Bool = false, lineLimit: Int? = nil) -> some View {
    Text(text)
        .font(.system(size: compact ? 10.5 : 11))
        .foregroundStyle(color)
        .lineLimit(lineLimit)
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
                    .font(.system(size: 11.5, weight: .black))
                    .lineLimit(1)
                if prominent { PhIcon(icon, size: 12.5) }
            }
            .foregroundStyle(prominent ? PsyCardsColors.ink : PsyCardsColors.fg)
            .padding(.horizontal, 12)
            .frame(minHeight: 30)
            .background(prominent ? PsyCardsColors.fg : PsyCardsColors.fg.opacity(0.1), in: .capsule)
            .shadow(color: prominent ? .black.opacity(0.35) : .clear, radius: 5, y: 2.5)
            .contentShape(.capsule)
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
