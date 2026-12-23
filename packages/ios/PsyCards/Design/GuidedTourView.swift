import SwiftUI

/// Compact 4-step interactive guided tour shown on initial app start (and replayable
/// anytime from Settings). Built in the app's two-sided A6 card visual language with
/// iOS 26 Liquid Glass controls, live language & country pickers, and full accessibility
/// (VoiceOver `.isModal` + `.escape`, Dynamic Type, Reduce Motion, Reduce Transparency).
struct GuidedTourView: View {
    let onFinish: () -> Void

    @Environment(DataPackStore.self) private var store
    @Environment(LocalInfoStore.self) private var localInfo
    @Environment(\.features) private var features
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.accessibilityReduceTransparency) private var reduceTransparency

    @State private var step = 0
    @State private var demoCardFlipped = false
    @State private var showsCountrySheet = false

    private let totalSteps = 4

    private var stepAccent: Color {
        switch step {
        case 0: PsyCardsColors.psychedelic
        case 1: PsyCardsColors.dissociative
        case 2: PsyCardsColors.empathogen
        default: PsyCardsColors.safe
        }
    }

    var body: some View {
        ZStack {
            backdrop

            VStack(spacing: 0) {
                topBar
                    .padding(.horizontal, 20)
                    .padding(.top, 12)

                ScrollView(.vertical, showsIndicators: false) {
                    VStack(spacing: 22) {
                        visualStage
                            .padding(.top, 14)

                        copyBlock
                    }
                    .padding(.horizontal, 22)
                    .padding(.bottom, 24)
                    .frame(maxWidth: 520)
                    .frame(maxWidth: .infinity)
                }

                bottomBar
                    .padding(.horizontal, 20)
                    .padding(.top, 10)
                    .padding(.bottom, 16)
                    .frame(maxWidth: 520)
            }
        }
        .accessibilityAddTraits(.isModal)
        .accessibilityAction(.escape) {
            onFinish()
        }
        .sheet(isPresented: $showsCountrySheet) {
            TourCountryPickerSheet()
                .psyCardsSheetPresentation(detents: [.medium, .large])
        }
    }

    private var backdrop: some View {
        ZStack {
            if reduceTransparency {
                PsyCardsColors.ink.ignoresSafeArea()
            } else {
                Rectangle()
                    .fill(.ultraThinMaterial)
                    .overlay(PsyCardsColors.ink.opacity(0.82))
                    .ignoresSafeArea()
            }

            RadialGradient(
                colors: [stepAccent.opacity(0.20), .clear],
                center: .init(x: 0.5, y: 0.22),
                startRadius: 10,
                endRadius: 380
            )
            .ignoresSafeArea()
            .animation(reduceMotion ? nil : .smooth(duration: 0.4), value: step)
        }
    }

    // MARK: - Top Bar

    private var topBar: some View {
        HStack(spacing: 12) {
            PsyCardsBrandLabel(size: 24)

            Spacer()

            HStack(spacing: 6) {
                ForEach(0..<totalSteps, id: \.self) { index in
                    Capsule(style: .continuous)
                        .fill(index == step ? stepAccent : PsyCardsColors.fg.opacity(0.20))
                        .frame(width: index == step ? 22 : 7, height: 7)
                }
            }
            .animation(reduceMotion ? nil : .snappy(duration: 0.28), value: step)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(
                store.t("tour.stepProgress", ["current": "\(step + 1)", "total": "\(totalSteps)"])
            )

            Spacer()

            Button {
                onFinish()
            } label: {
                Text(store.t("tour.skip"))
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(PsyCardsColors.fgMute)
                    .padding(.horizontal, 12)
                    .frame(minWidth: 44, minHeight: 44)
                    .contentShape(.rect)
            }
            .buttonStyle(.plain)
            .accessibilityIdentifier("tour-skip")
        }
        .frame(maxWidth: 520)
    }

    // MARK: - Visual Stage

    @ViewBuilder
    private var visualStage: some View {
        switch step {
        case 0:
            interactiveMiniCardStage
        case 1:
            browseAndMatrixStage
        case 2:
            localeAndCountryStage
        default:
            offlineAndPrivacyStage
        }
    }

    private var interactiveMiniCardStage: some View {
        let group = "psychedelic"
        let side: CardSide = demoCardFlipped ? .back : .front

        return VStack(spacing: 12) {
            // Front / Back selector pill
            HStack(spacing: 4) {
                miniSideTab(title: store.t("card.faceDose"), icon: "scalemass.fill", active: !demoCardFlipped) {
                    flipDemo(to: false)
                }
                miniSideTab(title: store.t("card.faceSafety"), icon: "exclamationmark.shield.fill", active: demoCardFlipped) {
                    flipDemo(to: true)
                }
            }
            .padding(3)
            .background(PsyCardsColors.ink2, in: .capsule)
            .overlay(Capsule().strokeBorder(PsyCardsColors.tileEdge, lineWidth: 1))

            Button {
                flipDemo(to: !demoCardFlipped)
            } label: {
                ZStack {
                    if !demoCardFlipped {
                        miniCardFront(group: group)
                    } else {
                        miniCardBack(group: group)
                    }
                }
                .padding(14)
                .frame(maxWidth: 320, minHeight: 214)
                .background(PsyCardsColors.cardFace(group, side: side), in: .rect(cornerRadius: 19, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: 19, style: .continuous)
                        .strokeBorder(PsyCardsColors.faceEdge, lineWidth: 1)
                )
                .padding(3.5)
                .background(
                    PsyCardsColors.frameGradient(group, side: side),
                    in: .rect(cornerRadius: 22, style: .continuous)
                )
                .shadow(color: .black.opacity(0.45), radius: 22, y: 12)
                .rotation3DEffect(
                    .degrees(reduceMotion ? 0 : (demoCardFlipped ? 180 : 0)),
                    axis: (x: 0, y: 1, z: 0),
                    perspective: 0.7
                )
            }
            .buttonStyle(.plain)
            .accessibilityIdentifier("tour-demo-card")
            .accessibilityHint(store.t("tour.flipDemoHint"))

            Label(store.t("tour.flipDemoHint"), systemImage: "hand.tap.fill")
                .font(.caption.weight(.semibold))
                .foregroundStyle(PsyCardsColors.fgMute)
        }
    }

    private func miniCardFront(group: String) -> some View {
        VStack(alignment: .leading, spacing: 11) {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text(store.groupLabel(group).uppercased())
                        .font(.system(size: 10, weight: .black))
                        .tracking(1.0)
                        .foregroundStyle(PsyCardsColors.group(group))
                    Text("LSD")
                        .font(.title3.weight(.black))
                        .foregroundStyle(PsyCardsColors.fg)
                }
                Spacer()
                Text(store.t("home.cardFrontSide"))
                    .font(.caption2.weight(.bold))
                    .padding(.horizontal, 9)
                    .padding(.vertical, 4)
                    .background(PsyCardsColors.group(group).opacity(0.18), in: .capsule)
                    .foregroundStyle(PsyCardsColors.group(group))
            }

            if features.isEnabled(.doseAmounts) {
                VStack(alignment: .leading, spacing: 5) {
                    HStack {
                        Label(store.t("doseRoutes.oral"), systemImage: "pills.fill")
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(PsyCardsColors.fg)
                        Spacer()
                        Text("50 – 150 µg")
                            .font(.caption.monospacedDigit().weight(.bold))
                            .foregroundStyle(PsyCardsColors.doseCommon)
                    }
                    GeometryReader { geo in
                        HStack(spacing: 2) {
                            RoundedRectangle(cornerRadius: 3).fill(PsyCardsColors.doseThreshold).frame(width: geo.size.width * 0.14)
                            RoundedRectangle(cornerRadius: 3).fill(PsyCardsColors.doseLight).frame(width: geo.size.width * 0.22)
                            RoundedRectangle(cornerRadius: 3).fill(PsyCardsColors.doseCommon).frame(width: geo.size.width * 0.28)
                            RoundedRectangle(cornerRadius: 3).fill(PsyCardsColors.doseStrong).frame(width: geo.size.width * 0.20)
                            RoundedRectangle(cornerRadius: 3).fill(PsyCardsColors.doseHeavy)
                        }
                    }
                    .frame(height: 8)
                }
                .padding(10)
                .background(PsyCardsColors.tile, in: .rect(cornerRadius: 12, style: .continuous))
            }

            HStack(spacing: 8) {
                miniMetricTile(title: store.t("card.onset"), value: "30–60 min", color: PsyCardsColors.dissociative)
                miniMetricTile(title: store.t("card.duration"), value: "8–12 h", color: PsyCardsColors.psychedelic)
                if features.isEnabled(.lethalDose) {
                    miniMetricTile(title: store.t("card.marginShort"), value: "1000×", color: PsyCardsColors.doseLight)
                }
            }
        }
    }

    private func miniCardBack(group: String) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Label(store.t("card.risks"), systemImage: "exclamationmark.triangle.fill")
                    .font(.caption.weight(.black))
                    .foregroundStyle(PsyCardsColors.riskIcon)
                Spacer()
                Text(store.t("home.cardBackSide"))
                    .font(.caption2.weight(.bold))
                    .padding(.horizontal, 9)
                    .padding(.vertical, 4)
                    .background(PsyCardsColors.emergency.opacity(0.20), in: .capsule)
                    .foregroundStyle(PsyCardsColors.emergencyInk)
            }

            VStack(alignment: .leading, spacing: 6) {
                Text(store.t("card.avoid").uppercased())
                    .font(.system(size: 9.5, weight: .black))
                    .tracking(0.8)
                    .foregroundStyle(PsyCardsColors.fgMute)
                HStack(spacing: 6) {
                    miniAvoidChip("Lithium", color: PsyCardsColors.dangerous, icon: "xmark.octagon.fill")
                    miniAvoidChip("Tramadol", color: PsyCardsColors.unsafe, icon: "exclamationmark.triangle.fill")
                }
            }
            .padding(9)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(PsyCardsColors.tile, in: .rect(cornerRadius: 12, style: .continuous))

            HStack(spacing: 8) {
                Image(systemName: "phone.fill")
                    .font(.caption.weight(.bold))
                    .foregroundStyle(.white)
                    .frame(width: 26, height: 26)
                    .background(PsyCardsColors.emergencyStrong, in: .circle)
                Text(store.t("card.call", ["number": localInfo.emergencyNumber]))
                    .font(.caption.weight(.black))
                    .foregroundStyle(PsyCardsColors.emergencyInk)
                Spacer()
                Text(store.t("card.stayWithThem"))
                    .font(.caption2)
                    .foregroundStyle(PsyCardsColors.fgMute)
                    .lineLimit(1)
            }
            .padding(9)
            .background(PsyCardsColors.emergency.opacity(0.14), in: .rect(cornerRadius: 12, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: 12, style: .continuous)
                    .strokeBorder(PsyCardsColors.emergency.opacity(0.35), lineWidth: 1)
            )
        }
        .rotation3DEffect(.degrees(reduceMotion ? 0 : 180), axis: (x: 0, y: 1, z: 0))
    }

    private var browseAndMatrixStage: some View {
        VStack(spacing: 14) {
            HStack(spacing: 6) {
                browseBadge(store.t("landing.viewCategories"), icon: "square.grid.2x2.fill", active: true)
                browseBadge(store.t("landing.viewList"), icon: "list.bullet", active: false)
                browseBadge(store.t("landing.viewWheel"), icon: "dial.medium.fill", active: false)
            }

            VStack(spacing: 8) {
                matrixPreviewRow(
                    a: "mdma",
                    b: "maois",
                    statusKey: "serotoninsyndrome",
                    icon: "bolt.heart.fill"
                )
                matrixPreviewRow(
                    a: "alcohol",
                    b: "ghb/gbl",
                    statusKey: "dangerous",
                    icon: "xmark.octagon.fill"
                )
                matrixPreviewRow(
                    a: "lsd",
                    b: "cannabis",
                    statusKey: "caution",
                    icon: "exclamationmark.triangle.fill"
                )
                matrixPreviewRow(
                    a: "lsd",
                    b: "mdma",
                    statusKey: "synergy",
                    icon: "arrow.up.circle.fill"
                )
            }
            .padding(14)
            .frame(maxWidth: 340)
            .background(PsyCardsColors.ink2, in: .rect(cornerRadius: 20, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: 20, style: .continuous)
                    .strokeBorder(PsyCardsColors.faceEdge, lineWidth: 1)
            )
        }
    }

    private var localeAndCountryStage: some View {
        VStack(spacing: 12) {
            // Live Language Quick Switcher
            VStack(alignment: .leading, spacing: 8) {
                Label(store.t("layout.language"), systemImage: "character.bubble.fill")
                    .font(.caption.weight(.bold))
                    .foregroundStyle(PsyCardsColors.fgMute)

                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 6), count: 4), spacing: 6) {
                    ForEach(store.supportedLocales, id: \.self) { code in
                        let selected = store.locale == code
                        Button {
                            store.setLocale(code)
                        } label: {
                            Text("\(DataPackStore.localeFlag(code)) \(code.uppercased())")
                                .font(.subheadline.weight(.bold))
                                .frame(maxWidth: .infinity, minHeight: 40)
                                .background(
                                    selected ? PsyCardsColors.fg : PsyCardsColors.tile,
                                    in: .rect(cornerRadius: 11, style: .continuous)
                                )
                                .foregroundStyle(selected ? PsyCardsColors.ink : PsyCardsColors.fg)
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel(DataPackStore.localeName(code))
                        .accessibilityAddTraits(selected ? .isSelected : [])
                    }
                }
            }
            .padding(14)
            .frame(maxWidth: 340)
            .background(PsyCardsColors.ink2, in: .rect(cornerRadius: 18, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).strokeBorder(PsyCardsColors.tileEdge, lineWidth: 1))

            // Live Country & Local Emergency Preview Button
            Button {
                showsCountrySheet = true
            } label: {
                HStack(spacing: 12) {
                    Text(localInfo.code.map(LocalInfoStore.flag) ?? "🌍")
                        .font(.title2)
                        .accessibilityHidden(true)

                    VStack(alignment: .leading, spacing: 3) {
                        Text(store.t("country.title"))
                            .font(.caption.weight(.bold))
                            .foregroundStyle(PsyCardsColors.fgMute)
                        Text(
                            localInfo.code.map { localInfo.name(of: $0, locale: store.swiftLocale) }
                                ?? store.t("country.choose")
                        )
                        .font(.subheadline.weight(.bold))
                        .foregroundStyle(PsyCardsColors.fg)
                    }

                    Spacer()

                    HStack(spacing: 5) {
                        Image(systemName: "phone.fill")
                            .font(.caption2.weight(.bold))
                        Text(localInfo.emergencyNumber)
                            .font(.footnote.monospacedDigit().weight(.black))
                    }
                    .padding(.horizontal, 10)
                    .padding(.vertical, 6)
                    .background(PsyCardsColors.emergency.opacity(0.18), in: .capsule)
                    .foregroundStyle(PsyCardsColors.emergencyInk)

                    Image(systemName: "chevron.right")
                        .font(.caption.weight(.bold))
                        .foregroundStyle(PsyCardsColors.fgMute)
                }
                .padding(14)
                .frame(maxWidth: 340, minHeight: 58)
                .background(PsyCardsColors.ink2, in: .rect(cornerRadius: 18, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).strokeBorder(PsyCardsColors.empathogen.opacity(0.42), lineWidth: 1))
            }
            .buttonStyle(.plain)
            .accessibilityIdentifier("tour-country-button")
        }
    }

    private var offlineAndPrivacyStage: some View {
        VStack(alignment: .leading, spacing: 10) {
            offlineFeatureRow(
                icon: "checkmark.shield.fill",
                tint: PsyCardsColors.psychedelic,
                title: store.t("datapack.offlineReadyTitle"),
                subtitle: store.t("home.eyebrow")
            )
            offlineFeatureRow(
                icon: "arrow.triangle.2.circlepath.icloud.fill",
                tint: PsyCardsColors.safe,
                title: store.t("datapack.sectionTitle"),
                subtitle: store.t("datapack.autoCheckSubtitle")
            )
            HStack(alignment: .top, spacing: 10) {
                Image(systemName: "info.circle.fill")
                    .foregroundStyle(PsyCardsColors.caution)
                    .padding(.top, 2)
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 3) {
                    Text(store.t("tour.disclaimerBadge"))
                        .font(.caption.weight(.black))
                        .foregroundStyle(PsyCardsColors.unreviewedBadgeFg)
                    Text(store.meta?.disclaimer ?? store.t("landing.disclaimer"))
                        .font(.caption)
                        .foregroundStyle(PsyCardsColors.fgMute)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            .padding(12)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(PsyCardsColors.unreviewedBadgeBg, in: .rect(cornerRadius: 14, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: 14, style: .continuous)
                    .strokeBorder(PsyCardsColors.unreviewedBadgeBorder, style: StrokeStyle(lineWidth: 1, dash: [4, 3]))
            )
        }
        .padding(14)
        .frame(maxWidth: 350)
        .background(PsyCardsColors.ink2, in: .rect(cornerRadius: 20, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous).strokeBorder(PsyCardsColors.faceEdge, lineWidth: 1))
    }

    // MARK: - Copy Block

    private var copyBlock: some View {
        let (eyebrowKey, titleKey, bodyKey): (String, String, String) = switch step {
        case 0: ("tour.step1Eyebrow", "tour.step1Title", "tour.step1Body")
        case 1: ("tour.step2Eyebrow", "tour.step2Title", "tour.step2Body")
        case 2: ("tour.step3Eyebrow", "tour.step3Title", "tour.step3Body")
        default: ("tour.step4Eyebrow", "tour.step4Title", "tour.step4Body")
        }

        return VStack(spacing: 10) {
            Text(store.t(eyebrowKey).uppercased())
                .font(.caption.weight(.black))
                .tracking(1.3)
                .foregroundStyle(stepAccent)

            Text(store.t(titleKey))
                .font(.title2.weight(.black))
                .foregroundStyle(PsyCardsColors.fg)
                .multilineTextAlignment(.center)
                .fixedSize(horizontal: false, vertical: true)

            Text(store.t(bodyKey))
                .font(.subheadline)
                .foregroundStyle(PsyCardsColors.fgMute)
                .multilineTextAlignment(.center)
                .lineSpacing(3)
                .fixedSize(horizontal: false, vertical: true)
        }
    }

    // MARK: - Bottom Navigation Controls (iOS 26 Liquid Glass)

    private var bottomBar: some View {
        GlassEffectContainer(spacing: 14) {
            HStack(spacing: 12) {
                if step > 0 {
                    Button {
                        advance(to: step - 1)
                    } label: {
                        Label(store.t("tour.back"), systemImage: "chevron.left")
                            .font(.subheadline.weight(.semibold))
                            .frame(minHeight: 44)
                            .padding(.horizontal, 10)
                    }
                    .buttonStyle(.glass)
                    .accessibilityIdentifier("tour-back")
                }

                Button {
                    if step < totalSteps - 1 {
                        advance(to: step + 1)
                    } else {
                        onFinish()
                    }
                } label: {
                    HStack(spacing: 8) {
                        Text(step < totalSteps - 1 ? store.t("tour.next") : store.t("tour.finish"))
                            .font(.headline.weight(.bold))
                        Image(systemName: step < totalSteps - 1 ? "arrow.right" : "checkmark")
                            .font(.subheadline.weight(.bold))
                    }
                    .frame(maxWidth: .infinity, minHeight: 46)
                }
                .buttonStyle(.glassProminent)
                .tint(stepAccent)
                .accessibilityIdentifier(step < totalSteps - 1 ? "tour-next" : "tour-finish")
            }
        }
    }

    // MARK: - Helpers

    private func flipDemo(to back: Bool) {
        withAnimation(reduceMotion ? nil : .spring(duration: 0.48, bounce: 0.14)) {
            demoCardFlipped = back
        }
    }

    private func advance(to nextStep: Int) {
        withAnimation(reduceMotion ? nil : .snappy(duration: 0.30)) {
            step = max(0, min(totalSteps - 1, nextStep))
        }
    }

    private func miniSideTab(title: String, icon: String, active: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 5) {
                Image(systemName: icon)
                    .font(.caption2.weight(.bold))
                Text(title)
                    .font(.caption.weight(.bold))
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 6)
            .background(active ? PsyCardsColors.fg : .clear, in: .capsule)
            .foregroundStyle(active ? PsyCardsColors.ink : PsyCardsColors.fgMute)
        }
        .buttonStyle(.plain)
    }

    private func miniMetricTile(title: String, value: String, color: Color) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title)
                .font(.system(size: 10, weight: .semibold))
                .foregroundStyle(PsyCardsColors.fgMute)
            Text(value)
                .font(.caption.monospacedDigit().weight(.bold))
                .foregroundStyle(color)
        }
        .padding(.horizontal, 9)
        .padding(.vertical, 7)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(PsyCardsColors.tile, in: .rect(cornerRadius: 10, style: .continuous))
    }

    private func miniAvoidChip(_ name: String, color: Color, icon: String) -> some View {
        HStack(spacing: 4) {
            Image(systemName: icon)
                .font(.system(size: 10, weight: .bold))
            Text(name)
                .font(.caption2.weight(.bold))
        }
        .padding(.horizontal, 8)
        .padding(.vertical, 4)
        .background(color.opacity(0.22), in: .capsule)
        .foregroundStyle(PsyCardsColors.fg)
        .overlay(Capsule().strokeBorder(color.opacity(0.55), lineWidth: 1))
    }

    private func browseBadge(_ label: String, icon: String, active: Bool) -> some View {
        HStack(spacing: 5) {
            Image(systemName: icon)
                .font(.caption2.weight(.bold))
            Text(label)
                .font(.caption.weight(.bold))
        }
        .padding(.horizontal, 11)
        .padding(.vertical, 6)
        .background(active ? PsyCardsColors.fg : PsyCardsColors.ink2, in: .capsule)
        .foregroundStyle(active ? PsyCardsColors.ink : PsyCardsColors.fgMute)
        .overlay(Capsule().strokeBorder(PsyCardsColors.tileEdge, lineWidth: active ? 0 : 1))
    }

    /// Names and rating come from the data pack, so they follow the chosen language.
    private func matrixPreviewRow(a: String, b: String, statusKey: String, icon: String) -> some View {
        let pair = [a, b].map { store.substance(key: $0)?.label ?? $0 }.joined(separator: " + ")
        let label = store.interaction(a: a, b: b)?.label ?? ""
        let hue = PsyCardsColors.status(statusKey)
        return HStack(spacing: 10) {
            Image(systemName: icon)
                .font(.caption.weight(.bold))
                .foregroundStyle(PsyCardsColors.ink(onStatus: statusKey))
                .frame(width: 26, height: 26)
                .background(hue, in: .rect(cornerRadius: 7, style: .continuous))

            Text(pair)
                .font(.footnote.weight(.bold))
                .foregroundStyle(PsyCardsColors.fg)

            Spacer()

            Text(label)
                .font(.caption2.weight(.bold))
                .foregroundStyle(hue)
        }
        .padding(.horizontal, 10)
        .padding(.vertical, 7)
        .background(PsyCardsColors.tile, in: .rect(cornerRadius: 11, style: .continuous))
    }

    private func offlineFeatureRow(icon: String, tint: Color, title: String, subtitle: String) -> some View {
        HStack(alignment: .top, spacing: 10) {
            Image(systemName: icon)
                .font(.body.weight(.semibold))
                .foregroundStyle(tint)
                .frame(width: 24)
                .padding(.top, 1)
                .accessibilityHidden(true)

            VStack(alignment: .leading, spacing: 2) {
                Text(title)
                    .font(.footnote.weight(.bold))
                    .foregroundStyle(PsyCardsColors.fg)
                Text(subtitle)
                    .font(.caption)
                    .foregroundStyle(PsyCardsColors.fgMute)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .padding(10)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(PsyCardsColors.tile, in: .rect(cornerRadius: 12, style: .continuous))
    }
}

private struct TourCountryPickerSheet: View {
    @Environment(DataPackStore.self) private var store
    @Environment(LocalInfoStore.self) private var localInfo
    @Environment(\.dismiss) private var dismiss
    @State private var search = ""

    private var filteredCodes: [String] {
        let all = localInfo.sortedCodes(locale: store.swiftLocale)
        let q = search.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !q.isEmpty else { return all }
        return all.filter { code in
            localInfo.name(of: code, locale: store.swiftLocale).localizedStandardContains(q)
                || code.localizedStandardContains(q)
        }
    }

    var body: some View {
        NavigationStack {
            List {
                ForEach(filteredCodes, id: \.self) { code in
                    Button {
                        localInfo.setCountry(code)
                        dismiss()
                    } label: {
                        HStack(spacing: 12) {
                            Text(LocalInfoStore.flag(code))
                                .font(.title3)
                            Text(localInfo.name(of: code, locale: store.swiftLocale))
                                .foregroundStyle(PsyCardsColors.fg)
                            Spacer()
                            if let emergency = localInfo.countries[code]?.emergency.number {
                                Text(emergency)
                                    .font(.caption.monospacedDigit().weight(.bold))
                                    .foregroundStyle(PsyCardsColors.fgMute)
                            }
                            if localInfo.code == code {
                                Image(systemName: "checkmark")
                                    .font(.subheadline.weight(.bold))
                                    .foregroundStyle(PsyCardsColors.safe)
                            }
                        }
                    }
                }
            }
            .searchable(text: $search)
            .navigationTitle(store.t("country.title"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button(store.t("layout.close")) { dismiss() }
                }
            }
        }
    }
}
