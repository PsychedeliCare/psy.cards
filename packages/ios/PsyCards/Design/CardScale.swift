import SwiftUI

/// The card is laid out like the web's: every size is a fraction of the card
/// width, so an iPhone SE, an iPad and a category stack show the same card.
/// `cardScale` adds the person's text size on top; the card grows to fit.
enum CardScale {
    /// Card width that sizes are written for (iPhone, 16 pt margins).
    static let referenceWidth: CGFloat = 361
    /// The web's `1em` on that card (24.5em wide).
    static let em: CGFloat = 14.7

    static func width(_ cardWidth: CGFloat) -> CGFloat {
        min(1.25, max(0.8, cardWidth / referenceWidth))
    }

    static func text(_ size: DynamicTypeSize) -> CGFloat {
        switch size {
        case .xSmall, .small, .medium, .large: 1
        case .xLarge: 1.07
        case .xxLarge: 1.15
        case .xxxLarge: 1.25
        case .accessibility1: 1.4
        default: 1.6
        }
    }

    /// From here on, paired tiles stack instead of squeezing two columns.
    static func stacksTiles(_ size: DynamicTypeSize) -> Bool { size >= .xxxLarge }
}

extension EnvironmentValues {
    /// Scale of text and icons inside a card. 1 outside of cards.
    @Entry var cardScale: CGFloat = 1
    /// Scale of the card header, which follows the width only.
    @Entry var cardWidthScale: CGFloat = 1
    @Entry var cardStacksTiles = false
}

private struct CardFont: ViewModifier {
    @Environment(\.cardScale) private var scale
    let size: CGFloat
    let weight: Font.Weight
    let digits: Bool

    func body(content: Content) -> some View {
        let font = Font.system(size: size * scale, weight: weight)
        content.font(digits ? font.monospacedDigit() : font)
    }
}

private struct CardSizing: ViewModifier {
    @Environment(\.dynamicTypeSize) private var typeSize
    let width: CGFloat

    func body(content: Content) -> some View {
        let widthScale = CardScale.width(width)
        content
            .environment(\.cardWidthScale, widthScale)
            .environment(\.cardScale, widthScale * CardScale.text(typeSize))
            .environment(\.cardStacksTiles, CardScale.stacksTiles(typeSize))
            // Text sizes come from `cardScale` from here on.
            .dynamicTypeSize(.large)
    }
}

extension View {
    /// Card text: a size on the reference card, scaled to the actual one.
    func cardFont(_ size: CGFloat, _ weight: Font.Weight = .regular, digits: Bool = false) -> some View {
        modifier(CardFont(size: size, weight: weight, digits: digits))
    }

    /// Sizes the cards inside for a card of `width` points.
    func cardSizing(width: CGFloat) -> some View {
        modifier(CardSizing(width: width))
    }

    /// Extends a small control's touch area without moving its neighbours.
    func tapArea(_ outset: CGFloat = 8) -> some View {
        contentShape(Rectangle().inset(by: -outset))
    }
}

/// Two tiles side by side (7/5), or stacked at large text sizes.
struct CardTilePair<Content: View>: View {
    @Environment(\.cardStacksTiles) private var stacks
    var spacing: CGFloat = 6
    @ViewBuilder var content: Content

    var body: some View {
        if stacks {
            VStack(alignment: .leading, spacing: spacing) { content }
        } else {
            TileRow(weights: [7, 5], spacing: spacing) { content }
                .fixedSize(horizontal: false, vertical: true)
        }
    }
}

/// A printed A6 card at least, taller when its text needs the room
/// (the web card grows the same way).
struct CardFrameLayout: Layout {
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let width = proposal.width.flatMap { $0.isFinite ? $0 : nil } ?? CardScale.referenceWidth
        let content = subviews
            .map { $0.sizeThatFits(ProposedViewSize(width: width, height: nil)).height }
            .max() ?? 0
        var height = max(content, width / CardMetrics.a6Aspect)
        if let offered = proposal.height, offered.isFinite { height = max(height, offered) }
        return CGSize(width: width, height: height)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        for subview in subviews {
            subview.place(at: bounds.origin, proposal: ProposedViewSize(bounds.size))
        }
    }
}

/// Both faces on top of each other, each at its own height: a longer back must
/// not leave the front half empty. The deck takes the height of the side that
/// shows, and moves from one to the other as the card turns.
struct CardFlipLayout: Layout {
    /// Degrees; 0 shows the front, 180 the back.
    var angle: Double

    var animatableData: Double {
        get { angle }
        set { angle = newValue }
    }

    private var backShare: CGFloat { CGFloat((1 - cos(angle * .pi / 180)) / 2) }

    private func heights(_ subviews: Subviews, width: CGFloat) -> [CGFloat] {
        subviews.map { $0.sizeThatFits(ProposedViewSize(width: width, height: nil)).height }
    }

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let width = proposal.width.flatMap { $0.isFinite ? $0 : nil } ?? CardScale.referenceWidth
        let heights = heights(subviews, width: width)
        guard heights.count == 2 else { return CGSize(width: width, height: heights.max() ?? 0) }
        return CGSize(width: width, height: heights[0] + (heights[1] - heights[0]) * backShare)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        for (subview, height) in zip(subviews, heights(subviews, width: bounds.width)) {
            subview.place(at: bounds.origin, proposal: ProposedViewSize(width: bounds.width, height: height))
        }
    }
}

/// The colours of one card side. Mixing is perceptual and each card needs a
/// dozen, so they are resolved once per category instead of on every body.
@MainActor
struct CardPalette {
    let hue: Color
    /// The hue for small text: unreviewed cards mute it too far to read.
    let hueText: Color
    let face: Color
    let glow: Color
    let frame: LinearGradient
    let edge: Color
    let keyFill: Color
    let keyEdge: Color
    let onset: Color
    let comedown: Color

    private static var cache: [String: CardPalette] = [:]

    static func of(_ group: String, side: CardSide = .front, unreviewed: Bool = false) -> CardPalette {
        let id = "\(group)|\(side)|\(unreviewed)"
        if let cached = cache[id] { return cached }
        let palette = CardPalette(group: group, side: side, unreviewed: unreviewed)
        cache[id] = palette
        return palette
    }

    static func of(_ card: SubstanceCardData, side: CardSide) -> CardPalette {
        of(card.group, side: side, unreviewed: card.isUnreviewed)
    }

    private init(group: String, side: CardSide, unreviewed: Bool) {
        func resolved(_ color: Color) -> Color { Color(color.resolve(in: EnvironmentValues())) }
        let base = PsyCardsColors.group(group)
        let hue = unreviewed ? resolved(PsyCardsColors.ink3.mix(with: base, by: 0.48, in: .perceptual)) : base
        let face = resolved(PsyCardsColors.cardFace(group, side: side, unreviewed: unreviewed))
        let frameHue = resolved(side == .back
            ? PsyCardsColors.backFrameHue(group, unreviewed: unreviewed)
            : PsyCardsColors.frameHue(group, unreviewed: unreviewed))
        self.hue = hue
        hueText = resolved(hue.mix(with: PsyCardsColors.fg, by: unreviewed ? 0.5 : 0.12, in: .perceptual))
        self.face = face
        glow = hue.opacity(side == .front ? (unreviewed ? 0.08 : 0.14) : (unreviewed ? 0.05 : 0.09))
        frame = LinearGradient(
            stops: [
                .init(color: resolved(frameHue.mix(with: .black, by: side == .back ? 0.08 : 0.05, in: .perceptual)), location: 0),
                .init(color: frameHue, location: 0.44),
                .init(color: resolved(frameHue.mix(with: .black, by: side == .back ? 0.18 : 0.14, in: .perceptual)), location: 1),
            ],
            startPoint: .topLeading,
            endPoint: .bottomTrailing
        )
        edge = resolved(frameHue.mix(with: .white, by: side == .back ? 0.14 : 0.18, in: .perceptual))
        keyFill = resolved(face.mix(with: hue, by: 0.13, in: .perceptual))
        keyEdge = hue.opacity(0.46)
        onset = resolved(PsyCardsColors.fg.mix(with: hue, by: 0.7, in: .perceptual)).opacity(0.8)
        comedown = resolved(PsyCardsColors.ink3.mix(with: hue, by: 0.55, in: .perceptual))
    }
}
