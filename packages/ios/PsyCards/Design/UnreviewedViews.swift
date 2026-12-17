import SwiftUI

/// Non-interactive dashed amber pill indicating an extension entry awaiting
/// peer review (web `.review-badge`).
struct UnreviewedBadge: View {
    @Environment(DataPackStore.self) private var store
    var compact: Bool = false

    var body: some View {
        HStack(spacing: 4) {
            PhIcon("flask-fill", size: compact ? 10 : 11)
            Text(store.t("review.badgeShort"))
                .font(.caption2.weight(.bold))
                .lineLimit(1)
        }
        .foregroundStyle(PsyCardsColors.unreviewedBadgeFg)
        .padding(.horizontal, compact ? 6 : 8)
        .padding(.vertical, compact ? 2 : 3)
        .background(PsyCardsColors.unreviewedBadgeBg, in: .capsule)
        .overlay {
            Capsule()
                .strokeBorder(
                    PsyCardsColors.unreviewedBadgeBorder,
                    style: StrokeStyle(lineWidth: 1, dash: [3, 2])
                )
        }
        .fixedSize(horizontal: true, vertical: false)
        .accessibilityElement(children: .combine)
        .accessibilityLabel(store.t("review.badgeShort"))
    }
}

/// Review notice banner (web `UnreviewedBanner.astro`) with 3 variants:
/// - `card`: front of an unreviewed substance card
/// - `compact`: compact header pill on the back face
/// - `combo`: combo card banner for unreviewed interactions
struct UnreviewedBanner: View {
    enum Variant {
        case card
        case compact
        case combo
    }

    @Environment(DataPackStore.self) private var store
    let variant: Variant
    var verificationStatus: String? = nil
    var lastUpdated: String? = nil

    private var metaText: String? {
        var parts: [String] = []
        if verificationStatus == "in-review" {
            parts.append(store.t("review.statusInReview"))
        }
        if let lastUpdated, !lastUpdated.isEmpty {
            parts.append(lastUpdated)
        }
        return parts.isEmpty ? nil : parts.joined(separator: " · ")
    }

    var body: some View {
        if variant == .compact {
            UnreviewedBadge(compact: true)
        } else {
            VStack(alignment: .leading, spacing: 5) {
                HStack(spacing: 6) {
                    PhIcon("flask-fill", size: 13)
                        .foregroundStyle(PsyCardsColors.unreviewedBadgeFg)
                    Text(store.t("review.bannerTitle"))
                        .font(.caption.weight(.heavy))
                        .foregroundStyle(PsyCardsColors.unreviewedBadgeFg)
                    Spacer(minLength: 4)
                    if let metaText {
                        Text(metaText)
                            .font(.caption2.monospacedDigit())
                            .foregroundStyle(PsyCardsColors.unreviewedBadgeFg.opacity(0.8))
                    }
                }
                Text(store.t(variant == .combo ? "review.comboBannerBody" : "review.bannerBody"))
                    .font(.caption)
                    .foregroundStyle(PsyCardsColors.inkSoft)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 9)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(
                RoundedRectangle(cornerRadius: 12, style: .continuous)
                    .fill(PsyCardsColors.unreviewedBadgeBg)
            )
            .overlay {
                RoundedRectangle(cornerRadius: 12, style: .continuous)
                    .strokeBorder(
                        PsyCardsColors.unreviewedBadgeBorder,
                        style: StrokeStyle(lineWidth: 1, dash: [4, 3])
                    )
            }
            .accessibilityElement(children: .combine)
        }
    }
}

/// 7th legend row explaining the desaturated/dashed/hatched visual treatment
/// for entries awaiting peer review (web `Legend.astro`).
struct UnreviewedLegendRow: View {
    @Environment(DataPackStore.self) private var store

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            ZStack {
                RoundedRectangle(cornerRadius: 8, style: .continuous)
                    .fill(PsyCardsColors.unreviewedBadgeBg)
                HatchPattern(color: PsyCardsColors.caution.opacity(0.24), spacing: 6, lineWidth: 1, reverse: true)
                    .clipShape(.rect(cornerRadius: 8, style: .continuous))
                PhIcon("flask-fill", size: 14)
                    .foregroundStyle(PsyCardsColors.unreviewedBadgeFg)
            }
            .frame(width: 28, height: 28)
            .overlay {
                RoundedRectangle(cornerRadius: 8, style: .continuous)
                    .strokeBorder(
                        PsyCardsColors.unreviewedBadgeBorder,
                        style: StrokeStyle(lineWidth: 1, dash: [3, 2])
                    )
            }
            VStack(alignment: .leading, spacing: 3) {
                Text(store.t("review.legendLabel"))
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(PsyCardsColors.fg)
                Text(store.t("review.legendDefinition"))
                    .font(.footnote)
                    .foregroundStyle(PsyCardsColors.fgMute)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .accessibilityElement(children: .combine)
    }
}
