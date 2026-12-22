import SwiftUI
import UIKit

/// Places every street name that fits between the substance's name and its
/// molecule (web `CardFront.astro` `buildHeaderWordCloud`). Street names are
/// how people recognise a substance, so the words shrink, and gain a fifth
/// row, before any is dropped.
enum HeaderCloudLayout {
    struct Word: Equatable, Sendable {
        var text: String
        /// Centre, in fractions of the cloud's box.
        var x: Double
        var y: Double
        var sizeEm: Double
        /// Position in the alias list, which decides weight and opacity.
        var order: Int
    }

    private struct Item {
        var text: String
        var sizeEm: Double
        var width: Double
        var order: Int
    }

    private static let gap = 0.55

    /// - Parameters:
    ///   - available: width of the box, in em.
    ///   - measure: width of a text at a size, both in em.
    static func place(_ words: [String], available: Double, measure: (String, Double) -> Double) -> [Word] {
        guard available >= 2.2, !words.isEmpty else { return [] }

        func layout(_ scale: Double) -> (lanes: [[Item]], used: [Double], placed: Int) {
            var lanes = [[Item]](repeating: [], count: scale < 0.6 ? 5 : 4)
            var used = [Double](repeating: 0, count: lanes.count)
            var placed = 0
            for (order, text) in words.enumerated() {
                let size = scale * [1.08, 0.96, 1][order % 3]
                let width = measure(text, size) + 0.12
                // The middle lanes first, then whichever has the most room left.
                let fitting = [1, 2, 0, 3, 4].filter {
                    $0 < lanes.count && used[$0] + (lanes[$0].isEmpty ? 0 : gap) + width <= available
                }
                guard var lane = fitting.first else { continue }
                for candidate in fitting where used[candidate] < used[lane] { lane = candidate }
                used[lane] += (lanes[lane].isEmpty ? 0 : gap) + width
                lanes[lane].append(Item(text: text, sizeEm: size, width: width, order: order))
                placed += 1
            }
            return (lanes, used, placed)
        }

        var best = layout(0.72)
        for scale in [0.67, 0.62, 0.58, 0.54] where best.placed < words.count {
            let next = layout(scale)
            if next.placed > best.placed { best = next }
        }

        let active = zip(best.lanes, best.used).filter { !$0.0.isEmpty }
        let step = min(0.27, 1 / Double(max(active.count, 1)))
        return active.enumerated().flatMap { row, lane in
            let (items, used) = lane
            let slack = available - used
            // Alternate left and right so the words float instead of forming columns.
            let lead = slack * (items.count == 1 ? (row % 2 == 1 ? 0.72 : 0.24) : (row % 2 == 1 ? 0.34 : 0.1))
            let spacing = gap + (items.count > 1 ? slack * 0.56 / Double(items.count - 1) : 0)
            var cursor = lead
            return items.map { item in
                defer { cursor += item.width + spacing }
                return Word(
                    text: item.text,
                    x: (cursor + item.width / 2) / available,
                    y: 0.5 + (Double(row) - Double(active.count - 1) / 2) * step,
                    sizeEm: item.sizeEm,
                    order: item.order
                )
            }
        }
    }
}

/// Everything the front header needs that takes text measuring, once per card.
@MainActor
struct CardHeaderMetrics {
    let titleSize: CGFloat
    let wraps: Bool
    let nameWidth: CGFloat
    let words: [HeaderCloudLayout.Word]

    /// Header width inside its margins, on the reference card.
    static let innerWidth: CGFloat = CardScale.referenceWidth - 2 * CardMetrics.framePad - 20
    static let moleculeSpace: CGFloat = 8 * CardScale.em
    static let infoSpace: CGFloat = 1.9 * CardScale.em

    private static var cache: [String: CardHeaderMetrics] = [:]

    static func of(_ card: SubstanceCardData, name: String, hasMolecule: Bool) -> CardHeaderMetrics {
        let id = "\(card.key)|\(card.groupLabel)|\(name)|\(hasMolecule)|\(card.aliases.count)"
        if let cached = cache[id] { return cached }
        let metrics = CardHeaderMetrics(card, name: name, hasMolecule: hasMolecule)
        cache[id] = metrics
        return metrics
    }

    private init(_ card: SubstanceCardData, name: String, hasMolecule: Bool) {
        let em = CardScale.em
        wraps = name.count > 15 && name.contains(" ")
        titleSize = em * (wraps ? 1.32 : name.count > 14 ? 1.34 : name.count > 11 ? 1.54 : 1.88)
        let titleFont = UIFont.systemFont(ofSize: titleSize, weight: .heavy)
        let titleWidth: CGFloat
        if wraps {
            titleWidth = name.split(separator: " ").map { LabelLayout.textWidth(String($0), font: titleFont) }.max() ?? 0
        } else {
            titleWidth = LabelLayout.textWidth(name, font: titleFont)
        }
        let badgeWidth = LabelLayout.textWidth(card.groupLabel, font: .systemFont(ofSize: 10, weight: .heavy)) + 14
        // A little air: SwiftUI may otherwise round the title down and wrap it.
        nameWidth = min(ceil(max(titleWidth, badgeWidth)) + 3, wraps ? 170 : 215)

        let taken = nameWidth + 0.7 * em + (hasMolecule ? Self.moleculeSpace : Self.infoSpace)
        let title = name.lowercased()
        var seen: Set<String> = []
        let aliases = card.aliases
            .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
            .filter { !$0.isEmpty && $0.lowercased() != title && seen.insert($0).inserted }
        words = HeaderCloudLayout.place(aliases, available: Double((Self.innerWidth - taken) / em)) { text, size in
            let font = UIFont.systemFont(ofSize: CGFloat(size) * em, weight: .bold)
            return Double(LabelLayout.textWidth(text, font: font) / em)
        }
    }
}

/// The cloud in one canvas: a dozen words, no view per word.
struct HeaderCloudView: View {
    @Environment(\.cardWidthScale) private var scale
    let words: [HeaderCloudLayout.Word]

    private static let weights: [Font.Weight] = [.bold, .semibold, .bold, .medium]
    private static let opacities = [0.96, 0.8, 0.88, 0.76]

    var body: some View {
        Canvas { context, size in
            for word in words {
                let text = Text(word.text)
                    .font(.system(
                        size: CGFloat(word.sizeEm) * CardScale.em * scale,
                        weight: Self.weights[word.order % 4]
                    ))
                    .foregroundStyle(.white.opacity(Self.opacities[word.order % 4]))
                context.draw(text, at: CGPoint(x: word.x * size.width, y: word.y * size.height))
            }
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

/// Front header: category badge in the corner, name, street names, molecule.
struct CardFrontHeader: View {
    @Environment(DataPackStore.self) private var store
    @Environment(\.cardWidthScale) private var scale
    let card: SubstanceCardData
    let moleculeAsset: String?
    var preview = false
    let onOpen: () -> Void

    var body: some View {
        let name = PsyCardsColors.formattedDisplayName(card.displayName)
        let metrics = CardHeaderMetrics.of(card, name: name, hasMolecule: moleculeAsset != nil)

        Button(action: onOpen) {
            HStack(spacing: 0.7 * CardScale.em * scale) {
                Text(name)
                    .font(.system(size: metrics.titleSize * scale, weight: .heavy))
                    .tracking(-0.4)
                    .foregroundStyle(.white)
                    .shadow(color: .black.opacity(0.2), radius: 2, y: 1)
                    .lineLimit(metrics.wraps ? 2 : 1)
                    .minimumScaleFactor(0.7)
                    .multilineTextAlignment(.leading)
                    .frame(width: metrics.nameWidth * scale, alignment: .leading)
                    .padding(.top, 15 * scale)
                HeaderCloudView(words: metrics.words)
                    .padding(.vertical, 2)
                Color.clear
                    .frame(width: (moleculeAsset != nil ? CardHeaderMetrics.moleculeSpace : CardHeaderMetrics.infoSpace) * scale - 0.7 * CardScale.em * scale)
            }
            .padding(.horizontal, 10)
            .frame(maxWidth: .infinity)
            .frame(height: 76 * scale)
            .background(alignment: .trailing) { molecule }
            .overlay(alignment: .topLeading) { badge }
            .overlay(alignment: .topTrailing) { if !preview { infoIcon } }
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(name), \(card.groupLabel)")
        .accessibilityAddTraits(preview ? [.isHeader] : [.isHeader, .isButton])
        .accessibilityHint(store.t("card.details", ["name": name]))
        .accessibilityIdentifier("card-header-about")
    }

    @ViewBuilder
    private var molecule: some View {
        if let moleculeAsset {
            Image(moleculeAsset)
                .renderingMode(.template)
                .resizable()
                .scaledToFit()
                .foregroundStyle(.white)
                .frame(width: 88 * scale, height: 72 * scale)
                .opacity(card.isUnreviewed ? 0.72 : 0.9)
                .shadow(color: .white.opacity(0.5), radius: 4 * scale)
                .padding(.trailing, 27 * scale)
        }
    }

    private var badge: some View {
        Text(card.groupLabel)
            .font(.system(size: 10 * scale, weight: .heavy))
            .foregroundStyle(.white)
            .lineLimit(1)
            .padding(.leading, 11 * scale)
            .padding(.trailing, 9 * scale)
            .padding(.vertical, 3 * scale)
            .background(
                .black.opacity(0.28),
                in: UnevenRoundedRectangle(
                    topLeadingRadius: CardMetrics.cornerRadius - 4,
                    bottomLeadingRadius: 4,
                    bottomTrailingRadius: 14,
                    topTrailingRadius: 4,
                    style: .continuous
                )
            )
            .padding([.top, .leading], 2)
    }

    private var infoIcon: some View {
        PhIcon("info-bold", size: 13)
            .foregroundStyle(.white)
            .frame(width: 26 * scale, height: 26 * scale)
            .background(.black.opacity(0.22), in: .circle)
            .padding(5)
    }
}
