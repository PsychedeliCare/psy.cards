import SwiftUI

/// A substance's full page (used in iPad `NavigationSplitView` detail column and
/// pushed from `ComboPairSheet`): centers the two-sided `SubstanceCardDeck` and
/// opens all 12 detail cards + Level-2 Subjective Experience cards via native
/// iOS 26 Liquid Glass sheets.
struct SubstanceDetailView: View {
    @Environment(DataPackStore.self) private var store
    @Environment(BodyProfileStore.self) private var profile
    @Environment(\.features) private var features

    let substance: Substance
    var initialPresentation: CardDetailPresentation? = nil
    var initialSide: CardSide = .front
    var orderedKeys: [String] = []
    var wrapPaging: Bool = false
    var onSelectSubstance: ((String) -> Void)? = nil
    var onPageToSubstance: ((String, CardSide) -> Void)? = nil
    var onOpenSearch: (() -> Void)? = nil

    @State private var activeDetail: CardDetailPresentation?
    @State private var selectedPair: ComboPair?
    @State private var pushedSubstance: Substance?

    var body: some View {
        ScrollView {
            if let card = store.card(key: substance.key) {
                SubstanceCardDeck(
                    card: card,
                    moleculeAsset: card.details.hasStructure ? substance.molecule?.assetName : nil,
                    initialSide: initialSide,
                    orderedKeys: orderedKeys,
                    wrapPaging: wrapPaging,
                    onOpenDetail: { detail in
                        activeDetail = CardDetailPresentation(detail: detail)
                    },
                    onSelectCombo: { partnerKey in
                        selectedPair = store.pair(a: substance.key, b: partnerKey)
                    },
                    onPageToSubstance: { nextKey, landingSide in
                        if let onPageToSubstance {
                            onPageToSubstance(nextKey, landingSide)
                        } else if let onSelectSubstance {
                            onSelectSubstance(nextKey)
                        } else if let next = store.substance(key: nextKey) {
                            pushedSubstance = next
                        }
                    }
                )
                .frame(maxWidth: 1100)
                .padding(.horizontal, 16)
                .padding(.top, 12)
                .padding(.bottom, 32)
                .frame(maxWidth: .infinity)
            } else {
                ContentUnavailableView(substance.prettyName, systemImage: "rectangle.on.rectangle.slash")
                    .padding(.top, 60)
            }
        }
        .background {
            PsyCardsBackground(accent: PsyCardsColors.group(substance.group))
        }
        .navigationTitle("")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItemGroup(placement: .topBarTrailing) {
                if let onOpenSearch {
                    Button(action: onOpenSearch) {
                        Image(systemName: "magnifyingglass")
                    }
                    .accessibilityLabel(store.t("comboTable.search"))
                }
                if features.isEnabled(.personalDose) {
                    Button {
                        activeDetail = CardDetailPresentation(detail: .body)
                    } label: {
                        Image(systemName: profile.isEmpty ? "person" : "person.fill")
                    }
                    .accessibilityLabel(store.t("body.title"))
                }
            }
        }
        .onAppear {
            if let initialPresentation {
                activeDetail = initialPresentation
            }
        }
        .onChange(of: initialPresentation) { _, newValue in
            if let newValue {
                activeDetail = newValue
            }
        }
        .navigationDestination(item: $pushedSubstance) { target in
            SubstanceDetailView(substance: target, onSelectSubstance: onSelectSubstance, onOpenSearch: onOpenSearch)
        }
        .sheet(item: $activeDetail) { presentation in
            if let card = store.card(key: substance.key) {
                CardDetailSheet(
                    substance: substance,
                    card: card,
                    presentation: presentation,
                    onSelectCombo: { partnerKey in
                        selectedPair = store.pair(a: substance.key, b: partnerKey)
                    },
                    onNavigateToSubstance: { targetKey in
                        navigateTo(targetKey)
                    }
                )
                .psyCardsSheetPresentation(detents: presentation.detail == .body ? [.medium, .large] : [.large])
            }
        }
        .sheet(item: $selectedPair) { pair in
            ComboPairSheet(pair: pair) { targetKey in
                selectedPair = nil
                navigateTo(targetKey)
            }
            .psyCardsSheetPresentation(detents: [.medium, .large])
        }
    }

    private func navigateTo(_ targetKey: String) {
        if let onSelectSubstance {
            onSelectSubstance(targetKey)
        } else if let next = store.substance(key: targetKey) {
            pushedSubstance = next
        }
    }
}
