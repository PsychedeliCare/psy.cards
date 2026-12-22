import SwiftUI

/// Universal search across all 30 substances, 435 combo pairs, and Wikipedia
/// combo slang (web `search-palette.ts` parity). Empty state shows the 11
/// default common substances.
struct UniversalSearchSheet: View {
    @Environment(DataPackStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    let onSelectSubstance: (Substance) -> Void
    let onSelectCombo: (ComboPair) -> Void

    @State private var query = ""
    @FocusState private var isFocused: Bool

    private var results: [UniversalSearchResult] {
        UniversalSearchEngine.search(
            query: query,
            substances: store.allSubstances,
            pairs: store.combosPack?.pairs ?? [],
            defaultKeys: store.defaultSearchKeys
        )
    }

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                searchField
                    .padding(.horizontal, 16)
                    .padding(.top, 8)
                    .padding(.bottom, 12)

                if results.isEmpty {
                    ContentUnavailableView.search(text: query)
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                } else {
                    ScrollView {
                        LazyVStack(alignment: .leading, spacing: 8) {
                            ForEach(results) { item in
                                Button {
                                    handleSelection(item)
                                } label: {
                                    SearchResultRow(item: item)
                                }
                                .buttonStyle(.plain)
                                .accessibilityIdentifier("search-result-\(item.id)")
                            }
                        }
                        .padding(.horizontal, 16)
                        .padding(.bottom, 24)
                    }
                    .scrollDismissesKeyboard(.immediately)
                }
            }
            .navigationTitle(store.t("comboTable.search"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button(role: .close) { dismiss() }
                        .accessibilityLabel(store.t("layout.close"))
                }
            }
        }
        .onAppear { isFocused = true }
    }

    private var searchField: some View {
        HStack(spacing: 8) {
            Image(systemName: "magnifyingglass")
                .font(.body.weight(.semibold))
                .foregroundStyle(PsyCardsColors.fgMute)
            TextField(store.t("search.placeholder"), text: $query)
                .focused($isFocused)
                .textFieldStyle(.plain)
                .submitLabel(.search)
                .autocorrectionDisabled()
                .textInputAutocapitalization(.never)
                .writingToolsBehavior(.disabled)
                .foregroundStyle(PsyCardsColors.fg)
                .accessibilityIdentifier("universal-search-input")
            if !query.isEmpty {
                Button {
                    query = ""
                } label: {
                    Image(systemName: "xmark.circle.fill")
                        .foregroundStyle(PsyCardsColors.fgMute)
                        .frame(width: 36, height: 36)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(store.t("layout.close"))
            }
        }
        .padding(.horizontal, 14)
        .frame(minHeight: 46)
        .glassEffect(.regular.interactive(), in: .capsule)
    }

    private func handleSelection(_ item: UniversalSearchResult) {
        switch item.kind {
        case let .substance(key, _):
            if let sub = store.substance(key: key) {
                dismiss()
                onSelectSubstance(sub)
            }
        case let .combo(aKey, bKey, _, _, _, _):
            if let pair = store.pair(a: aKey, b: bKey) {
                dismiss()
                onSelectCombo(pair)
            }
        }
    }
}

private struct SearchResultRow: View {
    @Environment(DataPackStore.self) private var store
    let item: UniversalSearchResult

    var body: some View {
        HStack(spacing: 12) {
            stripe
            VStack(alignment: .leading, spacing: 3) {
                HStack(spacing: 6) {
                    Text(item.title)
                        .font(.subheadline.weight(.bold))
                        .foregroundStyle(PsyCardsColors.fg)
                        .lineLimit(1)
                    if item.isUnreviewed {
                        UnreviewedBadge(compact: true)
                    }
                }
                if let sub = subtitleText, !sub.isEmpty {
                    Text(sub)
                        .font(.caption)
                        .foregroundStyle(PsyCardsColors.fgMute)
                        .lineLimit(1)
                }
            }
            Spacer(minLength: 6)
            trailingBadge
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 10)
        .frame(maxWidth: .infinity, minHeight: 52, alignment: .leading)
        .background(PsyCardsColors.tile, in: .rect(cornerRadius: 14, style: .continuous))
        .overlay {
            if item.isUnreviewed {
                RoundedRectangle(cornerRadius: 14, style: .continuous)
                    .strokeBorder(PsyCardsColors.unreviewedBadgeBorder, style: StrokeStyle(lineWidth: 1, dash: [4, 3]))
            } else {
                RoundedRectangle(cornerRadius: 14, style: .continuous)
                    .strokeBorder(PsyCardsColors.tileEdge, lineWidth: 1)
            }
        }
        .contentShape(.rect(cornerRadius: 14))
        .accessibilityElement(children: .combine)
    }

    private var subtitleText: String? {
        if let hint = item.matchedHint, !hint.isEmpty {
            if let sub = item.subtitle, !sub.isEmpty, sub.lowercased() != hint.lowercased() {
                return "\(hint) · \(sub)"
            }
            return hint
        }
        return item.subtitle
    }

    @ViewBuilder
    private var stripe: some View {
        switch item.kind {
        case let .substance(_, group):
            Capsule()
                .fill(PsyCardsColors.group(group))
                .frame(width: 4, height: 32)
        case let .combo(_, _, aGroup, bGroup, _, _):
            VStack(spacing: 2) {
                Capsule()
                    .fill(PsyCardsColors.group(aGroup))
                    .frame(width: 4, height: 15)
                Capsule()
                    .fill(PsyCardsColors.group(bGroup))
                    .frame(width: 4, height: 15)
            }
        }
    }

    @ViewBuilder
    private var trailingBadge: some View {
        switch item.kind {
        case let .substance(_, group):
            if item.cardKind != "substance" {
                let badgeHue = PsyCardsColors.group(group)
                Text(store.t("cardKinds.\(item.cardKind)"))
                    .font(.caption2.weight(.heavy))
                    .foregroundStyle(PsyCardsColors.fg)
                    .padding(.horizontal, 7.5)
                    .padding(.vertical, 2.5)
                    .background(badgeHue.opacity(0.16), in: .capsule)
                    .overlay(Capsule().strokeBorder(badgeHue.opacity(0.48), lineWidth: 1))
            } else {
                Text(store.t("search.substance"))
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(PsyCardsColors.fgMute)
            }
        case let .combo(_, _, _, _, statusKey, icon):
            HStack(spacing: 4) {
                if item.isSlangMatch {
                    Text(store.t("search.comboName"))
                        .font(.caption2.weight(.semibold))
                        .foregroundStyle(PsyCardsColors.fgMute)
                }
                StatusIcon(name: icon, size: 14)
                    .foregroundStyle(PsyCardsColors.ink(onStatus: statusKey))
                    .frame(width: 24, height: 24)
                    .background(PsyCardsColors.status(statusKey), in: .rect(cornerRadius: 6, style: .continuous))
            }
        }
    }
}
