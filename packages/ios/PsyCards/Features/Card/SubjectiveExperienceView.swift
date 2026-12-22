import SwiftUI

/// Level-2 Subjective Experience card pushed inside the `effects` detail sheet's
/// `NavigationStack`: panoramic 280×112 native vector illustration, localized
/// multi-paragraph description, navigable "Also reported with" substance chips,
/// and PsychonautWiki external link.
struct SubjectiveExperienceView: View {
    @Environment(DataPackStore.self) private var store
    let effect: SubjectiveEffect
    let currentSubstanceKey: String
    let parentTitle: String
    let onSelectSubstance: (String) -> Void
    let onCloseAll: () -> Void

    private var accent: Color { PsyCardsColors.effectCategory(effect.category) }
    private var categoryLabel: String { store.t("effects.categories.\(effect.category)") }

    var body: some View {
        let primitives = store.illustrationPrimitives(forKey: effect.illustrationKey, category: effect.category)
        let viewBoxW = store.illustrationsPack?.width ?? 280
        let viewBoxH = store.illustrationsPack?.height ?? 112

        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                VStack(alignment: .leading, spacing: 4) {
                    Text("\(categoryLabel) · \(store.t("effects.subjectiveExperience"))")
                        .font(.caption.weight(.heavy))
                        .tracking(1.0)
                        .textCase(.uppercase)
                        .foregroundStyle(accent)
                    Text(effect.name)
                        .font(.title2.weight(.heavy))
                        .foregroundStyle(PsyCardsColors.fg)
                        .fixedSize(horizontal: false, vertical: true)
                        .accessibilityAddTraits(.isHeader)
                }

                if !primitives.isEmpty {
                    EffectIllustrationView(
                        primitives: primitives,
                        accent: accent,
                        illustrationKey: effect.illustrationKey.isEmpty ? effect.id : effect.illustrationKey,
                        viewBoxWidth: viewBoxW,
                        viewBoxHeight: viewBoxH
                    )
                }

                VStack(alignment: .leading, spacing: 12) {
                    ForEach(Array(effect.paragraphs.enumerated()), id: \.offset) { index, paragraph in
                        Text(paragraph)
                            .font(index == 0 ? .body.weight(.medium) : .subheadline)
                            .foregroundStyle(index == 0 ? PsyCardsColors.fg : PsyCardsColors.inkSoft)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }

                if !effect.substances.isEmpty {
                    VStack(alignment: .leading, spacing: 10) {
                        Text(store.t("effects.reportedWith"))
                            .font(.caption.weight(.heavy))
                            .tracking(1.0)
                            .textCase(.uppercase)
                            .foregroundStyle(PsyCardsColors.fgMute)
                            .accessibilityAddTraits(.isHeader)

                        FlowLayout(spacing: 8, lineSpacing: 8) {
                            ForEach(effect.substances) { sub in
                                substanceChip(sub)
                            }
                        }
                    }
                    .padding(.top, 4)
                }

                if effect.link != nil || effect.dosewikiLink != nil {
                    FlowLayout(spacing: 8, lineSpacing: 8) {
                        if let url = effect.link {
                            Link(destination: url) {
                                HStack(spacing: 6) {
                                    Text(store.t("effects.readOnPw"))
                                        .font(.subheadline.weight(.semibold))
                                    PhIcon("arrow-up-right-bold", size: 13)
                                }
                                .foregroundStyle(PsyCardsColors.fg)
                                .padding(.horizontal, 14)
                                .frame(minHeight: 44)
                            }
                            .buttonStyle(.glass)
                        }
                        if let dwURL = effect.dosewikiLink {
                            Link(destination: dwURL) {
                                HStack(spacing: 6) {
                                    Text(store.t("effects.readOnDosewiki"))
                                        .font(.subheadline.weight(.semibold))
                                    PhIcon("arrow-up-right-bold", size: 13)
                                }
                                .foregroundStyle(PsyCardsColors.fg)
                                .padding(.horizontal, 14)
                                .frame(minHeight: 44)
                            }
                            .buttonStyle(.glass)
                        }
                    }
                    .padding(.top, 4)
                }
            }
            .padding(20)
        }
        .navigationTitle(effect.name)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button(role: .close, action: onCloseAll)
                    .accessibilityLabel(store.t("layout.close"))
            }
        }
    }

    @ViewBuilder
    private func substanceChip(_ sub: EffectSubstanceRef) -> some View {
        let isCurrent = sub.key == currentSubstanceKey
        let hue = PsyCardsColors.group(sub.group)
        let label = HStack(spacing: 6) {
            Circle()
                .fill(hue)
                .frame(width: 8, height: 8)
            Text(sub.label)
                .font(.footnote.weight(isCurrent ? .heavy : .semibold))
                .foregroundStyle(isCurrent ? PsyCardsColors.ink : PsyCardsColors.fg)
        }
        .padding(.horizontal, 11)
        .padding(.vertical, 7)
        .frame(minHeight: 36)
        .background(
            Capsule().fill(isCurrent ? PsyCardsColors.fg : PsyCardsColors.fg.opacity(0.08))
        )
        .overlay(
            Capsule().strokeBorder(isCurrent ? .clear : PsyCardsColors.tileEdge, lineWidth: 1)
        )

        if isCurrent {
            label
                .accessibilityLabel("\(sub.label) (\(store.t("search.substanceCard")))")
                .accessibilityAddTraits(.isSelected)
        } else {
            Button {
                onSelectSubstance(sub.key)
            } label: {
                label
            }
            .buttonStyle(.plain)
            .accessibilityLabel(sub.label)
            .accessibilityHint(store.t("search.substanceCard"))
        }
    }
}
