import SwiftUI

enum CardSide: Hashable, Sendable {
    case front
    case back
}

enum CardMetrics {
    /// Strict printed A6 card aspect ratio (`105 × 148 mm`).
    static let a6Aspect: CGFloat = 105.0 / 148.0
    static let cornerRadius: CGFloat = 22
    static let framePad: CGFloat = 3.5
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

/// Two-sided substance card (web `.psy-deck`) locked to strict A6 (`105 : 148`) geometry.
/// Narrow: one card that flips in 3D or pages like a booklet across `orderedKeys`.
/// Wide: both sides side by side with a spread reveal animation.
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

    /// Cumulative target flip angle (multiples of 180°).
    @State private var angle: Double = 0
    @State private var dragAngle: Double = 0
    @State private var dragOffsetX: CGFloat = 0
    @State private var gestureStartSide: CardSide = .front
    @State private var spinCount = 0
    @State private var spreadRevealed = false
    @Namespace private var pickerNamespace

    private static let tapFlipAnimation = Animation.spring(duration: 0.33, bounce: 0.06, blendDuration: 0.06)
    private static let spinAnimation = Animation.timingCurve(0.22, 0.85, 0.2, 1, duration: 0.85)
    private static let spreadMinWidth: CGFloat = 760
    private static let maxCardWidth: CGFloat = 432

    private static func side(forAngle deg: Double) -> CardSide {
        let normalized = (deg.truncatingRemainder(dividingBy: 360) + 360).truncatingRemainder(dividingBy: 360)
        return abs(normalized - 180) < 90 ? .back : .front
    }

    private var side: CardSide {
        Self.side(forAngle: angle + dragAngle)
    }

    private var settledSide: CardSide {
        Self.side(forAngle: angle)
    }

    private var effectiveKeys: [String] {
        onPageToSubstance == nil ? [] : orderedKeys
    }

    private var pagingNeighbours: (previous: String?, next: String?) {
        BookletPaging.neighbours(keys: effectiveKeys, key: card.key, wrap: wrapPaging)
    }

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
            let startSide = initialSide
            angle = startSide == .back ? 180 : 0
            gestureStartSide = startSide
            dragAngle = 0
            dragOffsetX = 0
            triggerSpreadReveal()
        }
        .onChange(of: card.key) { _, _ in
            let startSide = initialSide
            angle = startSide == .back ? 180 : 0
            gestureStartSide = startSide
            dragAngle = 0
            dragOffsetX = 0
            triggerSpreadReveal()
        }
        .onChange(of: initialSide) { _, nextSide in
            angle = nextSide == .back ? 180 : 0
            gestureStartSide = nextSide
            dragAngle = 0
            dragOffsetX = 0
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
        withAnimation(.timingCurve(0.22, 1, 0.36, 1, duration: 0.38).delay(0.02)) {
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
        let edgeColor = edgeHue
        return VStack(spacing: 10) {
            sidePicker

            StackedFaces {
                frontFace
                    .modifier(FlipFace(
                        angle: angle + dragAngle,
                        isBack: false,
                        accentHue: edgeColor,
                        reduceMotion: reduceMotion
                    ))
                backFace
                    .modifier(FlipFace(
                        angle: angle + dragAngle,
                        isBack: true,
                        accentHue: edgeColor,
                        reduceMotion: reduceMotion
                    ))
            }
            .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { cardWidth = max($0, 1) }
            .offset(x: dragOffsetX)
            .rotationEffect(.degrees(Double(dragOffsetX / max(cardWidth, 1)) * 3.5))
            .opacity(Double(max(0.58, 1 - abs(dragOffsetX) / max(cardWidth, 1) * 0.42)))
            .accessibilityIdentifier("card-deck")
            .gesture(bookletSwipeGesture)
            .sensoryFeedback(.impact(weight: .light), trigger: settledSide)
            .accessibilityAction(named: Text(settledSide == .front ? store.t("card.flipToSafety") : store.t("card.flipToDose"))) {
                flipTo(target: settledSide == .front ? .back : .front)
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
    }

    private var edgeHue: Color {
        PsyCardsColors.frameHue(card.group, unreviewed: card.isUnreviewed)
    }

    private var front: some View {
        CardFrontView(
            card: card,
            moleculeAsset: moleculeAsset,
            showsShadow: true,
            showFlipButton: false,
            onFlip: {},
            onOpenDetail: onOpenDetail,
            onSpin: spin
        )
    }

    private var back: some View {
        CardBackView(
            card: card,
            showsShadow: true,
            showFlipButton: false,
            onFlip: {},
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
            showFlipButton: true,
            onFlip: { flipTo(target: .back) },
            onOpenDetail: onOpenDetail,
            onSpin: spin
        )
    }

    private var backFace: some View {
        CardBackView(
            card: card,
            showsShadow: false,
            showFlipButton: true,
            onFlip: { flipTo(target: .front) },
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
            flipTo(target: target)
        } label: {
            HStack(spacing: 5) {
                PhIcon(icon, size: 14)
                Text(title)
                    .font(.footnote.weight(.bold))
                    .lineLimit(1)
            }
            .foregroundStyle(selected ? PsyCardsColors.ink : PsyCardsColors.fgMute)
            .padding(.horizontal, 14)
            .padding(.vertical, 6)
            .frame(minHeight: 32)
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

    private func flipTo(target: CardSide) {
        guard settledSide != target else { return }
        flip(direction: target == .back ? -1 : 1)
    }

    private func flip(direction: Double, velocityPtPerSec: CGFloat = 0) {
        let animation: Animation
        if reduceMotion {
            animation = .easeOut(duration: 0.16)
        } else if abs(velocityPtPerSec) > 40 {
            let remainingDeg = max(25.0, 180.0 - abs(dragAngle))
            let degPerSec = abs(Double(velocityPtPerSec) / Double(max(cardWidth, 1)) * 195.0)
            let normalizedV = min(8.0, degPerSec / remainingDeg)
            animation = .interpolatingSpring(stiffness: 480, damping: 38, initialVelocity: normalizedV)
        } else {
            animation = Self.tapFlipAnimation
        }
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

    private var bookletSwipeGesture: HorizontalSwipeGesture {
        HorizontalSwipeGesture(
            onBegan: {
                gestureStartSide = settledSide
            },
            onChanged: { dx in
                guard !reduceMotion else { return }
                let dir = BookletPaging.direction(dx: dx)
                let state = BookletPaging.State(keys: effectiveKeys, key: card.key, side: gestureStartSide, spread: false, wrap: wrapPaging)
                let step = BookletPaging.step(state: state, direction: dir)
                var tx = Transaction()
                tx.disablesAnimations = true
                withTransaction(tx) {
                    switch step {
                    case .flip:
                        dragOffsetX = 0
                        dragAngle = max(-172, min(172, Double(dx / max(cardWidth, 1)) * 195))
                    case .page, .none:
                        dragAngle = 0
                        dragOffsetX = BookletPaging.dragOffset(dx: dx, step: step, width: cardWidth)
                    }
                }
            },
            onEnded: { dx, velocity in
                let projected = dx + velocity * 0.24
                let fastCommit = abs(dx) >= 32 || abs(projected) >= cardWidth * 0.28
                let effectiveDx = abs(dx) >= 32 ? dx : projected
                let dir = BookletPaging.direction(dx: effectiveDx)
                let state = BookletPaging.State(keys: effectiveKeys, key: card.key, side: gestureStartSide, spread: false, wrap: wrapPaging)
                let step = BookletPaging.step(state: state, direction: dir)

                if fastCommit {
                    switch step {
                    case .flip:
                        flip(direction: Double(dir.rawValue), velocityPtPerSec: velocity)
                    case let .page(nextKey, _, nextSide):
                        withAnimation(reduceMotion ? nil : .spring(duration: 0.24, bounce: 0.05)) {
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
        )
    }

    private var spreadSwipeGesture: HorizontalSwipeGesture {
        HorizontalSwipeGesture(
            onChanged: { dx in
                guard !reduceMotion, !effectiveKeys.isEmpty else { return }
                let dir = BookletPaging.direction(dx: dx)
                let state = BookletPaging.State(keys: effectiveKeys, key: card.key, side: .front, spread: true, wrap: wrapPaging)
                let step = BookletPaging.step(state: state, direction: dir)
                var tx = Transaction()
                tx.disablesAnimations = true
                withTransaction(tx) {
                    dragOffsetX = BookletPaging.dragOffset(dx: dx, step: step, width: availableWidth)
                }
            },
            onEnded: { dx, velocity in
                guard !effectiveKeys.isEmpty else { return }
                let projected = dx + velocity * 0.24
                let effectiveDx = abs(dx) >= 34 ? dx : projected
                let dir = BookletPaging.direction(dx: effectiveDx)
                let state = BookletPaging.State(keys: effectiveKeys, key: card.key, side: .front, spread: true, wrap: wrapPaging)
                let step = BookletPaging.step(state: state, direction: dir)
                if (abs(dx) >= 34 || abs(projected) >= availableWidth * 0.28),
                   case let .page(nextKey, _, nextSide) = step {
                    dragOffsetX = 0
                    onPageToSubstance?(nextKey, nextSide)
                } else {
                    springBack()
                }
            }
        )
    }

    private func springBack() {
        withAnimation(reduceMotion ? nil : .spring(duration: 0.28, bounce: 0.1)) {
            dragAngle = 0
            dragOffsetX = 0
        }
    }
}

/// Lightweight 3D card turn modifier:
/// - Uses a shape-backed shadow path instead of live-blurring all subviews every frame.
/// - Avoids per-frame multi-slice perceptual color mixes.
private struct FlipFace: ViewModifier, Animatable {
    var angle: Double
    let isBack: Bool
    let accentHue: Color
    let reduceMotion: Bool

    private static let thickness: CGFloat = 3.0
    private static let perspective: CGFloat = 0.26

    nonisolated var animatableData: Double {
        get { angle }
        set { angle = newValue }
    }

    private var faceAngle: Double {
        let raw = angle + (isBack ? 180 : 0)
        let norm = ((raw.truncatingRemainder(dividingBy: 360) + 540).truncatingRemainder(dividingBy: 360)) - 180
        return abs(norm) < 0.05 ? 0 : norm
    }

    private var faceRad: Double { faceAngle * .pi / 180 }

    private var isVisible: Bool {
        let c = cos(faceRad)
        return isBack ? c > 0 : c >= 0
    }

    func body(content: Content) -> some View {
        let sinAngle = reduceMotion ? 0 : sin(faceRad)
        let absSin = abs(sinAngle)
        let showEdge = isVisible && absSin > 0.035
        let shape = RoundedRectangle(cornerRadius: CardMetrics.cornerRadius, style: .continuous)

        content
            .background {
                shape
                    .fill(Color.black)
                    .shadow(color: .black.opacity(0.45), radius: 16, y: 10)
            }
            .rotation3DEffect(
                .degrees(reduceMotion || !isVisible ? 0 : faceAngle),
                axis: (x: 0, y: 1, z: 0),
                perspective: Self.perspective
            )
            .offset(x: showEdge ? (Self.thickness * 0.5) * sinAngle : 0)
            .background {
                if showEdge {
                    shape
                        .fill(Color(hex: 0x1E1E24))
                        .overlay {
                            shape.strokeBorder(accentHue.opacity(0.42), lineWidth: 1.2)
                        }
                        .rotation3DEffect(
                            .degrees(faceAngle),
                            axis: (x: 0, y: 1, z: 0),
                            perspective: Self.perspective
                        )
                        .offset(x: -(Self.thickness * 0.5) * sinAngle)
                        .allowsHitTesting(false)
                        .accessibilityHidden(true)
                }
            }
            .opacity(isVisible ? 1 : 0)
            .allowsHitTesting(isVisible)
            .accessibilityHidden(!isVisible)
    }
}

/// Deterministic O(1) A6 (`105 : 148`) stage placing both faces in the exact same bounds.
private struct StackedFaces: Layout {
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let width = proposal.width ?? 380
        return CGSize(width: width, height: width / CardMetrics.a6Aspect)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        let exact = ProposedViewSize(width: bounds.width, height: bounds.height)
        for subview in subviews {
            subview.place(at: bounds.origin, proposal: exact)
        }
    }
}

/// Physical A6 framed card (`105 : 148`, web `.psy-face` + `.psy-face__sheet`)
/// with concentric dark inner sheet and full-sheet holographic security-foil watermark.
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

            ZStack(alignment: .top) {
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

                sheet
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)

                HologramSheetOverlay(slug: card.slug, group: card.group, side: side)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .clipShape(innerShape)
            .overlay {
                innerShape.strokeBorder(Color.black.opacity(0.28), lineWidth: 1)
            }
        }
        .dynamicTypeSize(.medium)
        .padding(.horizontal, CardMetrics.framePad)
        .padding(.bottom, CardMetrics.framePad)
        .aspectRatio(CardMetrics.a6Aspect, contentMode: .fit)
        .background {
            outerShape
                .fill(PsyCardsColors.frameGradient(card.group, side: side, unreviewed: card.isUnreviewed))
                .shadow(color: showsShadow ? .black.opacity(0.45) : .clear, radius: showsShadow ? 16 : 0, y: showsShadow ? 10 : 0)
        }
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
        .accessibilityElement(children: .contain)
    }
}
