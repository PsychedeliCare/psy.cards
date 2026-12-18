import SwiftUI

enum CardSide: Hashable {
    case front
    case back
}

/// Two-sided substance card (web `.psy-deck`). Narrow: one card that flips
/// in 3D — from the side picker, the flip buttons, or a horizontal swipe
/// that the card follows. Wide: both sides side by side.
struct SubstanceCardDeck: View {
    @Environment(DataPackStore.self) private var store
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    let card: SubstanceCardData
    let moleculeAsset: String?
    let onOpenDetail: (CardDetailRoute) -> Void
    let onSelectCombo: (String) -> Void

    /// Cumulative flip angle, so each turn follows the gesture direction.
    @State private var angle: Double = 0
    @State private var dragAngle: Double = 0
    @Namespace private var pickerNamespace

    private static let flipAnimation = Animation.timingCurve(0.45, 0.05, 0.2, 1, duration: 0.62)
    private static let spreadMinWidth: CGFloat = 760
    /// A single card stays card-sized on wide screens (web: 30rem).
    private static let maxCardWidth: CGFloat = 540

    private var side: CardSide {
        let normalized = (angle.truncatingRemainder(dividingBy: 360) + 360).truncatingRemainder(dividingBy: 360)
        return abs(normalized - 180) < 90 ? .back : .front
    }

    /// Available width; both sides are shown once there is room for two cards.
    @State private var availableWidth: CGFloat = 0
    @State private var cardWidth: CGFloat = 360

    var body: some View {
        Group {
            if availableWidth >= Self.spreadMinWidth {
                spread
                    .frame(maxWidth: Self.maxCardWidth * 2 + 20)
            } else {
                single
                    .frame(maxWidth: Self.maxCardWidth)
            }
        }
        .frame(maxWidth: .infinity)
        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { availableWidth = $0 }
        .onChange(of: card.key) { _, _ in
            angle = 0
            dragAngle = 0
        }
    }

    // MARK: Wide

    private var spread: some View {
        HStack(alignment: .top, spacing: 20) {
            CardSurface(card: card, side: .front) { front }
            CardSurface(card: card, side: .back) { back }
        }
        .fixedSize(horizontal: false, vertical: true)
    }

    // MARK: Narrow

    private var single: some View {
        VStack(spacing: 12) {
            sidePicker
            GeometryReader { geo in
                Color.clear.preference(key: CardWidthKey.self, value: geo.size.width)
            }
            .frame(height: 0)
            StackedFaces(visible: side == .front ? 0 : 1) {
                CardSurface(card: card, side: .front, showsShadow: false) { front }
                    .modifier(FlipFace(
                        angle: angle + dragAngle,
                        isBack: false,
                        accentHue: edgeHue,
                        reduceMotion: reduceMotion
                    ))
                CardSurface(card: card, side: .back, showsShadow: false) { back }
                    .modifier(FlipFace(
                        angle: angle + dragAngle,
                        isBack: true,
                        accentHue: edgeHue,
                        reduceMotion: reduceMotion
                    ))
            }
            .accessibilityIdentifier("card-deck")
            .gesture(swipeGesture)
            .sensoryFeedback(.impact(weight: .light), trigger: side)
            .accessibilityAction(named: Text(side == .front ? store.t("card.flipToSafety") : store.t("card.flipToDose"))) {
                flip(direction: side == .front ? -1 : 1)
            }
        }
        .onPreferenceChange(CardWidthKey.self) { cardWidth = $0 }
    }

    private var edgeHue: Color {
        let base = PsyCardsColors.group(card.group)
        return card.isUnreviewed ? PsyCardsColors.ink3.mix(with: base, by: 0.38, in: .perceptual) : base
    }

    private var front: some View {
        CardFrontView(
            card: card,
            moleculeAsset: moleculeAsset,
            onFlip: { flip(direction: -1) },
            onOpenDetail: onOpenDetail
        )
    }

    private var back: some View {
        CardBackView(
            card: card,
            onFlip: { flip(direction: 1) },
            onOpenDetail: onOpenDetail,
            onSelectCombo: onSelectCombo
        )
    }

    private var sidePicker: some View {
        HStack(spacing: 2) {
            sideButton(.front, title: store.t("card.faceDose"), icon: "scales-fill")
            sideButton(.back, title: store.t("card.faceSafety"), icon: "shield-warning-fill")
        }
        .padding(3)
        .glassEffect(.regular.interactive(), in: .capsule)
        .accessibilityElement(children: .contain)
        .accessibilityLabel(store.t("card.sides"))
    }

    private func sideButton(_ target: CardSide, title: String, icon: String) -> some View {
        let selected = side == target
        return Button {
            guard side != target else { return }
            flip(direction: target == .back ? -1 : 1)
        } label: {
            HStack(spacing: 6) {
                PhIcon(icon, size: 15)
                Text(title)
                    .font(.subheadline.weight(.bold))
                    .lineLimit(1)
            }
            .foregroundStyle(selected ? PsyCardsColors.ink : PsyCardsColors.fgMute)
            .padding(.horizontal, 16)
            .padding(.vertical, 8)
            .frame(minHeight: 40)
            .background {
                if selected {
                    Capsule()
                        .fill(PsyCardsColors.fg)
                        .matchedGeometryEffect(id: "side", in: pickerNamespace)
                }
            }
            .contentShape(.capsule)
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? [.isSelected] : [])
        .accessibilityIdentifier(target == .front ? "side-dose" : "side-safety")
    }

    // MARK: Flip

    private func flip(direction: Double) {
        let animation = reduceMotion ? Animation.easeInOut(duration: 0.2) : Self.flipAnimation
        withAnimation(animation) {
            angle += direction * 180
            dragAngle = 0
        }
    }

    /// The card follows a horizontal swipe, then completes or springs back.
    private var swipeGesture: HorizontalSwipeGesture {
        HorizontalSwipeGesture { dx in
            guard !reduceMotion else { return }
            dragAngle = max(-170, min(170, dx / max(cardWidth, 1) * 200))
        } onEnded: { dx, velocity in
            let projected = dx + velocity * 0.2
            if abs(dx) >= 48 || abs(projected) >= cardWidth * 0.45 {
                flip(direction: (abs(dx) >= 48 ? dx : projected) < 0 ? -1 : 1)
            } else {
                withAnimation(reduceMotion ? nil : .spring(response: 0.35, dampingFraction: 0.8)) {
                    dragAngle = 0
                }
            }
        }
    }
}

private struct CardWidthKey: PreferenceKey {
    static let defaultValue: CGFloat = 360
    static func reduce(value: inout CGFloat, nextValue: () -> CGFloat) { value = nextValue() }
}

/// Shows one face of the card depending on the (animated) flip angle, with
/// subtle laminated cardstock thickness (~3pt) that emerges as the card turns
/// edge-on near 90° and vanishes cleanly when flat at 0° / 180°.
private struct FlipFace: ViewModifier, Animatable {
    var angle: Double
    let isBack: Bool
    let accentHue: Color
    let reduceMotion: Bool

    private static let thickness: CGFloat = 3.0
    private static let sliceCount = 6
    private static let perspective: CGFloat = 0.28

    nonisolated var animatableData: Double {
        get { angle }
        set { angle = newValue }
    }

    private var faceAngle: Double { angle + (isBack ? 180 : 0) }
    private var faceRad: Double { faceAngle * .pi / 180 }
    private var isVisible: Bool {
        let c = cos(faceRad)
        return isBack ? c > 0 : c >= 0
    }

    func body(content: Content) -> some View {
        let sinAngle = reduceMotion ? 0 : sin(faceRad)
        let absSin = abs(sinAngle)
        let halfT = Self.thickness / 2
        let edgeOpacity = reduceMotion ? 0 : min(1, absSin * 6)
        let showEdge = isVisible && edgeOpacity > 0.01

        content
            .rotation3DEffect(
                .degrees(reduceMotion ? 0 : faceAngle),
                axis: (x: 0, y: 1, z: 0),
                perspective: Self.perspective
            )
            .offset(x: showEdge ? halfT * sinAngle : 0)
            .background {
                if showEdge {
                    cardstockEdge(sinAngle: sinAngle, absSin: absSin, edgeOpacity: edgeOpacity)
                }
            }
            .shadow(color: .black.opacity(0.5), radius: 22, y: 16)
            .shadow(color: .black.opacity(0.3), radius: 5, y: 3)
            .opacity(isVisible ? 1 : 0)
            .allowsHitTesting(isVisible)
            .accessibilityHidden(!isVisible)
    }

    private func cardstockEdge(sinAngle: Double, absSin: Double, edgeOpacity: Double) -> some View {
        let shape = RoundedRectangle(cornerRadius: CardSurface<EmptyView>.cornerRadius, style: .continuous)
        let halfT = Self.thickness / 2
        let step = Self.thickness / CGFloat(Self.sliceCount)

        return ZStack {
            // Paint back-to-front (from farthest rim slice to just behind the visible face).
            ForEach((1...Self.sliceCount).reversed(), id: \.self) { index in
                let depth = CGFloat(index) * step
                let t = CGFloat(index) / CGFloat(Self.sliceCount)
                let sliceColor = sliceFill(progress: t, edgeAngleAmount: absSin)
                let rimStroke = sliceStroke(progress: t, edgeAngleAmount: absSin)

                shape
                    .fill(sliceColor)
                    .overlay {
                        shape.strokeBorder(rimStroke, lineWidth: 1.35)
                    }
                    .rotation3DEffect(
                        .degrees(faceAngle),
                        axis: (x: 0, y: 1, z: 0),
                        perspective: Self.perspective
                    )
                    .offset(x: (halfT - depth) * sinAngle)
            }
        }
        .opacity(edgeOpacity)
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }

    /// Subtle laminated black-core cardstock shading with soft category-hue rim tint.
    private func sliceFill(progress t: CGFloat, edgeAngleAmount: Double) -> LinearGradient {
        let sheen = 0.06 * edgeAngleAmount
        let isCore = abs(t - 0.5) < 0.22
        let baseTop = isCore
            ? Color(hex: 0x3A3A42).mix(with: accentHue, by: 0.14, in: .perceptual)
            : Color(hex: 0x26262C).mix(with: accentHue, by: t > 0.8 ? 0.34 : 0.22, in: .perceptual)
        let baseMid = isCore
            ? Color(hex: 0x222227)
            : Color(hex: 0x19191E).mix(with: accentHue, by: 0.12, in: .perceptual)
        let baseBottom = Color(hex: 0x141418).mix(with: accentHue, by: 0.08, in: .perceptual)

        return LinearGradient(
            colors: [
                baseTop.mix(with: .white, by: sheen, in: .perceptual),
                baseMid,
                baseBottom,
            ],
            startPoint: .top,
            endPoint: .bottom
        )
    }

    private func sliceStroke(progress t: CGFloat, edgeAngleAmount: Double) -> LinearGradient {
        let rimLight = 0.18 + 0.26 * edgeAngleAmount
        let topTint: Color = (t > 0.8 || t < 0.25)
            ? accentHue.mix(with: .white, by: 0.25, in: .perceptual).opacity(rimLight)
            : Color.white.opacity(0.14 + 0.16 * edgeAngleAmount)
        let midTint = accentHue.opacity(0.18 + 0.16 * edgeAngleAmount)
        let bottomTint = Color.white.opacity(0.08)
        return LinearGradient(
            colors: [topTint, midTint, bottomTint],
            startPoint: .top,
            endPoint: .bottom
        )
    }
}

/// Both faces on top of each other. The card takes the height of the side
/// that shows so the shorter side has no empty space at the bottom.
private struct StackedFaces: Layout {
    var visible: Int

    private func height(of subview: LayoutSubview, width: CGFloat) -> CGFloat {
        max(subview.sizeThatFits(ProposedViewSize(width: width, height: nil)).height, width * 1.32)
    }

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let width = proposal.width ?? 380
        guard !subviews.isEmpty else { return CGSize(width: width, height: 0) }
        let shown = subviews[min(visible, subviews.count - 1)]
        return CGSize(width: width, height: height(of: shown, width: width))
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        for subview in subviews {
            subview.place(
                at: bounds.origin,
                proposal: ProposedViewSize(width: bounds.width, height: height(of: subview, width: bounds.width))
            )
        }
    }
}

/// The physical card: hue-washed face, accent along the top edge, soft
/// radial light and (on the back) fine diagonal hatching. Unreviewed cards
/// use desaturated accent tones and a dashed amber-tinted edge.
struct CardSurface<Content: View>: View {
    let card: SubstanceCardData
    let side: CardSide
    var showsShadow: Bool = true
    @ViewBuilder var content: Content

    static var cornerRadius: CGFloat { 26 }

    var body: some View {
        let rawHue = PsyCardsColors.group(card.group)
        let hue = card.isUnreviewed ? PsyCardsColors.ink3.mix(with: rawHue, by: 0.38, in: .perceptual) : rawHue
        let shape = RoundedRectangle(cornerRadius: Self.cornerRadius, style: .continuous)
        content
            .background {
                ZStack {
                    PsyCardsColors.face(card.group, unreviewed: card.isUnreviewed)
                    if side == .front {
                        EllipticalGradient(
                            colors: [hue.opacity(0.18), .clear],
                            center: .topTrailing,
                            startRadiusFraction: 0,
                            endRadiusFraction: 0.75
                        )
                        EllipticalGradient(
                            colors: [hue.opacity(0.07), .clear],
                            center: .bottomLeading,
                            startRadiusFraction: 0,
                            endRadiusFraction: 0.6
                        )
                    } else {
                        HatchPattern(color: PsyCardsColors.fg.opacity(0.022), spacing: 11, lineWidth: 1)
                        EllipticalGradient(
                            colors: [hue.opacity(0.12), .clear],
                            center: .topLeading,
                            startRadiusFraction: 0,
                            endRadiusFraction: 0.65
                        )
                    }
                }
            }
            .overlay(alignment: .top) {
                LinearGradient(
                    colors: [hue.mix(with: .black, by: 0.1), hue, hue.mix(with: .white, by: 0.18)],
                    startPoint: .leading,
                    endPoint: .trailing
                )
                .frame(height: 5)
                .accessibilityHidden(true)
            }
            .clipShape(shape)
            .overlay {
                if card.isUnreviewed {
                    shape.strokeBorder(
                        PsyCardsColors.unreviewedBadgeBorder,
                        style: StrokeStyle(lineWidth: 1.25, dash: [6, 4])
                    )
                } else {
                    shape.strokeBorder(PsyCardsColors.faceEdge, lineWidth: 1)
                }
            }
            .overlay(alignment: .top) {
                shape
                    .strokeBorder(
                        LinearGradient(colors: [.white.opacity(0.12), .clear], startPoint: .top, endPoint: .center),
                        lineWidth: 1
                    )
                    .allowsHitTesting(false)
            }
            .shadow(color: showsShadow ? .black.opacity(0.5) : .clear, radius: showsShadow ? 22 : 0, y: showsShadow ? 16 : 0)
            .shadow(color: showsShadow ? .black.opacity(0.3) : .clear, radius: showsShadow ? 5 : 0, y: showsShadow ? 3 : 0)
            .accessibilityElement(children: .contain)
    }
}
