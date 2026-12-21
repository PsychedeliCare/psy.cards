import SwiftUI

enum CardSide: Hashable, Sendable {
    case front
    case back
}

enum CardMetrics {
    static let cornerRadius: CGFloat = 26
    static let framePad: CGFloat = 4
    static let innerRadius: CGFloat = cornerRadius - framePad
}

// MARK: - Booklet paging (mirrors packages/web/src/lib/card-paging.ts)

enum BookletPaging {
    /// -1 travels forward (swipe left); 1 travels back (swipe right).
    enum Direction: Int, Sendable {
        case forward = -1
        case backward = 1
    }

    enum Step: Equatable, Sendable {
        case flip(CardSide)
        case page(key: String, index: Int, side: CardSide)
        case none
    }

    struct State: Equatable, Sendable {
        var keys: [String]
        var key: String
        var side: CardSide
        var spread: Bool = false
        var wrap: Bool = false
    }

    static let swipeCommitPoints: CGFloat = 48

    private static func neighbour(state: State, direction: Direction, side: CardSide) -> Step {
        let count = state.keys.count
        guard let index = state.keys.firstIndex(of: state.key), count >= 2 else { return .none }
        var next = index - direction.rawValue
        if state.wrap {
            next = (next % count + count) % count
        }
        guard state.keys.indices.contains(next) else { return .none }
        return .page(key: state.keys[next], index: next, side: side)
    }

    static func step(state: State, direction: Direction) -> Step {
        if state.spread {
            return neighbour(state: state, direction: direction, side: .front)
        }
        switch direction {
        case .forward:
            return state.side == .front
                ? .flip(.back)
                : neighbour(state: state, direction: direction, side: .front)
        case .backward:
            return state.side == .back
                ? .flip(.front)
                : neighbour(state: state, direction: direction, side: .back)
        }
    }

    static func neighbours(keys: [String], key: String, wrap: Bool = false) -> (previous: String?, next: String?) {
        let base = State(keys: keys, key: key, side: .front, spread: false, wrap: wrap)
        let prevStep = neighbour(state: base, direction: .backward, side: .back)
        let nextStep = neighbour(state: base, direction: .forward, side: .front)
        let prevKey: String? = if case let .page(k, _, _) = prevStep { k } else { nil }
        let nextKey: String? = if case let .page(k, _, _) = nextStep { k } else { nil }
        return (prevKey, nextKey)
    }

    static func dragOffset(dx: CGFloat, step: Step, width: CGFloat) -> CGFloat {
        guard dx.isFinite else { return 0 }
        switch step {
        case .flip:
            return 0
        case .page:
            return dx
        case .none:
            let limit = max(0, width) / 6
            guard limit > 0 else { return 0 }
            let sign: CGFloat = dx < 0 ? -1 : 1
            return sign * limit * (1 - 1 / (abs(dx) / limit + 1))
        }
    }

    static func commits(dx: CGFloat) -> Bool {
        abs(dx) >= swipeCommitPoints
    }

    static func direction(dx: CGFloat) -> Direction {
        dx < 0 ? .forward : .backward
    }
}

/// Two-sided substance card (web `.psy-deck`). Narrow: one card that flips
/// in 3D or pages like a booklet across `orderedKeys`. Wide: both sides
/// side by side with a spread reveal animation.
struct SubstanceCardDeck: View {
    @Environment(DataPackStore.self) private var store
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    let card: SubstanceCardData
    let moleculeAsset: String?
    var initialSide: CardSide = .front
    var orderedKeys: [String] = []
    var wrapPaging: Bool = false
    let onOpenDetail: (CardDetailRoute) -> Void
    let onSelectCombo: (String) -> Void
    var onPageToSubstance: ((String, CardSide) -> Void)? = nil

    /// Cumulative flip angle, so each turn follows the gesture direction.
    @State private var angle: Double = 0
    @State private var dragAngle: Double = 0
    @State private var dragOffsetX: CGFloat = 0
    @State private var spinCount = 0
    @State private var spreadRevealed = false
    @Namespace private var pickerNamespace

    private static let flipAnimation = Animation.timingCurve(0.45, 0.05, 0.2, 1, duration: 0.62)
    private static let spinAnimation = Animation.timingCurve(0.3, 0, 0.15, 1, duration: 1.15)
    private static let spreadMinWidth: CGFloat = 760
    /// A single card stays card-sized on wide screens (web: 29rem).
    private static let maxCardWidth: CGFloat = 540

    private var side: CardSide {
        let normalized = (angle.truncatingRemainder(dividingBy: 360) + 360).truncatingRemainder(dividingBy: 360)
        return abs(normalized - 180) < 90 ? .back : .front
    }

    private var effectiveKeys: [String] {
        onPageToSubstance == nil ? [] : orderedKeys
    }

    private var pagingNeighbours: (previous: String?, next: String?) {
        BookletPaging.neighbours(keys: effectiveKeys, key: card.key, wrap: wrapPaging)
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
        .onAppear {
            angle = initialSide == .back ? 180 : 0
            dragAngle = 0
            dragOffsetX = 0
            triggerSpreadReveal()
        }
        .onChange(of: card.key) { _, _ in
            angle = initialSide == .back ? 180 : 0
            dragAngle = 0
            dragOffsetX = 0
            triggerSpreadReveal()
        }
        .onChange(of: availableWidth >= Self.spreadMinWidth) { _, isSpread in
            if isSpread {
                triggerSpreadReveal()
            }
        }
        .sensoryFeedback(.impact(weight: .medium), trigger: spinCount)
    }

    private func triggerSpreadReveal() {
        if reduceMotion {
            spreadRevealed = true
            return
        }
        spreadRevealed = false
        withAnimation(.timingCurve(0.22, 1, 0.36, 1, duration: 0.48).delay(0.03)) {
            spreadRevealed = true
        }
    }

    // MARK: Wide

    private var spread: some View {
        let halfShift = min(Self.maxCardWidth, (availableWidth - 20) / 2) / 2 + 10
        let revealed = reduceMotion || spreadRevealed
        return HStack(alignment: .top, spacing: 20) {
            front
                .zIndex(2)
                .offset(x: revealed ? 0 : halfShift)
            back
                .zIndex(1)
                .offset(x: revealed ? 0 : -halfShift)
                .offset(y: revealed ? 0 : 8)
                .scaleEffect(revealed ? 1 : 0.955)
                .rotation3DEffect(.degrees(revealed ? 0 : -14), axis: (x: 0, y: 1, z: 0), perspective: 0.25)
                .opacity(revealed ? 1 : 0)
        }
        .fixedSize(horizontal: false, vertical: true)
        .offset(x: dragOffsetX)
        .rotationEffect(.degrees(Double(dragOffsetX / max(availableWidth, 1)) * 2.5))
        .gesture(spreadSwipeGesture)
        .accessibilityAction(named: Text(store.t("dial.previous"))) {
            if let prev = pagingNeighbours.previous {
                onPageToSubstance?(prev, .front)
            }
        }
        .accessibilityAction(named: Text(store.t("dial.next"))) {
            if let next = pagingNeighbours.next {
                onPageToSubstance?(next, .front)
            }
        }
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
                frontFace
                    .modifier(FlipFace(
                        angle: angle + dragAngle,
                        isBack: false,
                        accentHue: edgeHue,
                        reduceMotion: reduceMotion
                    ))
                backFace
                    .modifier(FlipFace(
                        angle: angle + dragAngle,
                        isBack: true,
                        accentHue: edgeHue,
                        reduceMotion: reduceMotion
                    ))
            }
            .offset(x: dragOffsetX)
            .rotationEffect(.degrees(Double(dragOffsetX / max(cardWidth, 1)) * 4))
            .opacity(Double(max(0.55, 1 - abs(dragOffsetX) / max(cardWidth, 1) * 0.45)))
            .accessibilityIdentifier("card-deck")
            .gesture(bookletSwipeGesture)
            .sensoryFeedback(.impact(weight: .light), trigger: side)
            .accessibilityAction(named: Text(side == .front ? store.t("card.flipToSafety") : store.t("card.flipToDose"))) {
                flip(direction: side == .front ? -1 : 1)
            }
            .accessibilityAction(named: Text(store.t("dial.previous"))) {
                if let prev = pagingNeighbours.previous {
                    onPageToSubstance?(prev, .back)
                }
            }
            .accessibilityAction(named: Text(store.t("dial.next"))) {
                if let next = pagingNeighbours.next {
                    onPageToSubstance?(next, .front)
                }
            }
        }
        .onPreferenceChange(CardWidthKey.self) { cardWidth = $0 }
    }

    private var edgeHue: Color {
        PsyCardsColors.frameHue(card.group, unreviewed: card.isUnreviewed)
    }

    private var front: some View {
        CardFrontView(
            card: card,
            moleculeAsset: moleculeAsset,
            showsShadow: true,
            onFlip: { flip(direction: -1) },
            onOpenDetail: onOpenDetail,
            onSpin: spin
        )
    }

    private var back: some View {
        CardBackView(
            card: card,
            showsShadow: true,
            onFlip: { flip(direction: 1) },
            onOpenDetail: onOpenDetail,
            onSelectCombo: onSelectCombo,
            onSpin: spin
        )
    }

    private var frontFace: some View {
        CardFrontView(
            card: card,
            moleculeAsset: moleculeAsset,
            showsShadow: false,
            onFlip: { flip(direction: -1) },
            onOpenDetail: onOpenDetail,
            onSpin: spin
        )
    }

    private var backFace: some View {
        CardBackView(
            card: card,
            showsShadow: false,
            onFlip: { flip(direction: 1) },
            onOpenDetail: onOpenDetail,
            onSelectCombo: onSelectCombo,
            onSpin: spin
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

    // MARK: Flip, Spin & Booklet Swipe

    private func flip(direction: Double) {
        let animation = reduceMotion ? Animation.easeInOut(duration: 0.2) : Self.flipAnimation
        withAnimation(animation) {
            angle += direction * 180
            dragAngle = 0
            dragOffsetX = 0
        }
    }

    private func spin() {
        guard !reduceMotion else { return }
        spinCount += 1
        withAnimation(Self.spinAnimation) {
            angle += 360
            dragAngle = 0
        }
    }

    /// Booklet gesture: turns the card between front/back, or slides/pages to the
    /// neighbouring substance with rubber-band resistance at the ends.
    private var bookletSwipeGesture: HorizontalSwipeGesture {
        HorizontalSwipeGesture { dx in
            guard !reduceMotion else { return }
            let dir = BookletPaging.direction(dx: dx)
            let state = BookletPaging.State(keys: effectiveKeys, key: card.key, side: side, spread: false, wrap: wrapPaging)
            let step = BookletPaging.step(state: state, direction: dir)
            switch step {
            case .flip:
                dragOffsetX = 0
                dragAngle = max(-170, min(170, dx / max(cardWidth, 1) * 200))
            case .page, .none:
                dragAngle = 0
                dragOffsetX = BookletPaging.dragOffset(dx: dx, step: step, width: cardWidth)
            }
        } onEnded: { dx, velocity in
            let projected = dx + velocity * 0.2
            let effectiveDx = BookletPaging.commits(dx: dx) ? dx : projected
            let dir = BookletPaging.direction(dx: effectiveDx)
            let state = BookletPaging.State(keys: effectiveKeys, key: card.key, side: side, spread: false, wrap: wrapPaging)
            let step = BookletPaging.step(state: state, direction: dir)
            let shouldCommit = BookletPaging.commits(dx: dx) || abs(projected) >= cardWidth * 0.45

            if shouldCommit {
                switch step {
                case .flip:
                    flip(direction: Double(dir.rawValue))
                case let .page(nextKey, _, nextSide):
                    withAnimation(reduceMotion ? nil : .spring(response: 0.26, dampingFraction: 0.86)) {
                        dragOffsetX = 0
                        dragAngle = 0
                    }
                    onPageToSubstance?(nextKey, nextSide)
                case .none:
                    springBack()
                }
            } else {
                springBack()
            }
        }
    }

    private var spreadSwipeGesture: HorizontalSwipeGesture {
        HorizontalSwipeGesture { dx in
            guard !reduceMotion, !effectiveKeys.isEmpty else { return }
            let dir = BookletPaging.direction(dx: dx)
            let state = BookletPaging.State(keys: effectiveKeys, key: card.key, side: .front, spread: true, wrap: wrapPaging)
            let step = BookletPaging.step(state: state, direction: dir)
            dragOffsetX = BookletPaging.dragOffset(dx: dx, step: step, width: availableWidth)
        } onEnded: { dx, velocity in
            guard !effectiveKeys.isEmpty else { return }
            let projected = dx + velocity * 0.2
            let effectiveDx = BookletPaging.commits(dx: dx) ? dx : projected
            let dir = BookletPaging.direction(dx: effectiveDx)
            let state = BookletPaging.State(keys: effectiveKeys, key: card.key, side: .front, spread: true, wrap: wrapPaging)
            let step = BookletPaging.step(state: state, direction: dir)
            if (BookletPaging.commits(dx: dx) || abs(projected) >= availableWidth * 0.35),
               case let .page(nextKey, _, nextSide) = step {
                dragOffsetX = 0
                onPageToSubstance?(nextKey, nextSide)
            } else {
                springBack()
            }
        }
    }

    private func springBack() {
        withAnimation(reduceMotion ? nil : .spring(response: 0.35, dampingFraction: 0.8)) {
            dragAngle = 0
            dragOffsetX = 0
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
        let shape = RoundedRectangle(cornerRadius: CardMetrics.cornerRadius, style: .continuous)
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

/// Physical framed card (web `.psy-face` + `.psy-face__sheet`): all-around
/// coloured outer frame holding the header, wrapping a concentric rounded dark
/// inner sheet with soft radial light (and fine diagonal hatching on the back).
struct CardSurface<Header: View, Sheet: View>: View {
    let card: SubstanceCardData
    let side: CardSide
    var showsShadow: Bool = true
    @ViewBuilder var header: Header
    @ViewBuilder var sheet: Sheet

    static var cornerRadius: CGFloat { CardMetrics.cornerRadius }

    var body: some View {
        let rawHue = PsyCardsColors.group(card.group)
        let hue = card.isUnreviewed ? PsyCardsColors.ink3.mix(with: rawHue, by: 0.38, in: .perceptual) : rawHue
        let frameColor = side == .back
            ? PsyCardsColors.backFrameHue(card.group, unreviewed: card.isUnreviewed)
            : PsyCardsColors.frameHue(card.group, unreviewed: card.isUnreviewed)
        let outerShape = RoundedRectangle(cornerRadius: CardMetrics.cornerRadius, style: .continuous)
        let innerShape = RoundedRectangle(cornerRadius: CardMetrics.innerRadius, style: .continuous)

        VStack(spacing: 0) {
            header
                .frame(maxWidth: .infinity, alignment: .leading)

            sheet
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
                .background {
                    ZStack {
                        PsyCardsColors.cardFace(card.group, side: side, unreviewed: card.isUnreviewed)
                        if side == .front {
                            EllipticalGradient(
                                colors: [hue.opacity(card.isUnreviewed ? 0.08 : 0.14), .clear],
                                center: .topTrailing,
                                startRadiusFraction: 0,
                                endRadiusFraction: 0.72
                            )
                        } else {
                            HatchPattern(color: PsyCardsColors.fg.opacity(0.022), spacing: 11, lineWidth: 1)
                            EllipticalGradient(
                                colors: [hue.opacity(card.isUnreviewed ? 0.05 : 0.09), .clear],
                                center: .topLeading,
                                startRadiusFraction: 0,
                                endRadiusFraction: 0.65
                            )
                        }
                    }
                }
                .clipShape(innerShape)
                .overlay {
                    innerShape.strokeBorder(Color.black.opacity(0.28), lineWidth: 1)
                }
        }
        .padding(.horizontal, CardMetrics.framePad)
        .padding(.bottom, CardMetrics.framePad)
        .background(PsyCardsColors.frameGradient(card.group, side: side, unreviewed: card.isUnreviewed))
        .clipShape(outerShape)
        .overlay {
            if card.isUnreviewed {
                outerShape.strokeBorder(
                    PsyCardsColors.unreviewedBadgeBorder,
                    style: StrokeStyle(lineWidth: 1.25, dash: [6, 4])
                )
            } else {
                outerShape.strokeBorder(
                    frameColor.mix(with: .white, by: side == .back ? 0.14 : 0.18, in: .perceptual),
                    lineWidth: 1
                )
            }
        }
        .shadow(color: showsShadow ? .black.opacity(0.5) : .clear, radius: showsShadow ? 22 : 0, y: showsShadow ? 16 : 0)
        .shadow(color: showsShadow ? .black.opacity(0.3) : .clear, radius: showsShadow ? 5 : 0, y: showsShadow ? 3 : 0)
        .accessibilityElement(children: .contain)
    }
}
