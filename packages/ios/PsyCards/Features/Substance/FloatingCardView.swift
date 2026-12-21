import SwiftUI

/// Wrapper for presenting a floating card with an optional nested detail route.
struct FloatingCardRequest: Identifiable, Equatable {
    var substance: Substance
    var initialPresentation: CardDetailPresentation? = nil
    var orderedKeys: [String] = []
    var wrapPaging: Bool = false
    var initialSide: CardSide = .front
    var token: UUID = UUID()

    var id: String {
        if let initialPresentation {
            return "\(substance.key):\(initialPresentation.id):\(token.uuidString)"
        }
        return "\(substance.key):\(token.uuidString)"
    }
}

/// Zoomed-in floating card: the two-sided substance card floats over the
/// blurred, darkened context it was opened from; tapping any tile or header
/// control opens the corresponding Level-1 Liquid Glass detail sheet (and
/// Level-2 Subjective Experience card inside `.effects`).
struct FloatingCardView: View {
    @Environment(DataPackStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    let request: FloatingCardRequest

    @State private var currentSubstance: Substance
    @State private var currentSide: CardSide
    @State private var activeDetail: CardDetailPresentation?
    @State private var selectedPair: ComboPair?
    @State private var didApplyInitialPresentation = false

    init(request: FloatingCardRequest) {
        self.request = request
        _currentSubstance = State(initialValue: request.substance)
        _currentSide = State(initialValue: request.initialSide)
    }

    init(substance: Substance, initialPresentation: CardDetailPresentation? = nil, orderedKeys: [String] = [], wrapPaging: Bool = false, initialSide: CardSide = .front) {
        let req = FloatingCardRequest(substance: substance, initialPresentation: initialPresentation, orderedKeys: orderedKeys, wrapPaging: wrapPaging, initialSide: initialSide)
        self.request = req
        _currentSubstance = State(initialValue: substance)
        _currentSide = State(initialValue: initialSide)
    }

    var body: some View {
        ZStack(alignment: .topTrailing) {
            if let card = store.card(key: currentSubstance.key) {
                GeometryReader { geo in
                    ScrollView {
                        SubstanceCardDeck(
                            card: card,
                            moleculeAsset: card.details.hasStructure ? currentSubstance.molecule?.assetName : nil,
                            initialSide: currentSide,
                            orderedKeys: request.orderedKeys,
                            wrapPaging: request.wrapPaging,
                            onOpenDetail: { detail in
                                activeDetail = CardDetailPresentation(detail: detail)
                            },
                            onSelectCombo: { partnerKey in
                                selectedPair = store.pair(a: currentSubstance.key, b: partnerKey)
                            },
                            onPageToSubstance: { nextKey, landingSide in
                                if let next = store.substance(key: nextKey) {
                                    withAnimation(.spring(response: 0.28, dampingFraction: 0.88)) {
                                        currentSide = landingSide
                                        currentSubstance = next
                                    }
                                }
                            }
                        )
                        .frame(maxWidth: 1040)
                        .padding(.horizontal, 16)
                        .padding(.top, 12)
                        .padding(.bottom, 20)
                        .frame(maxWidth: .infinity, minHeight: geo.size.height, alignment: .top)
                        .background {
                            Color.clear
                                .contentShape(.rect)
                                .onTapGesture { dismiss() }
                                .accessibilityHidden(true)
                        }
                    }
                    .scrollBounceBehavior(.basedOnSize)
                    .scrollIndicators(.hidden)
                }
            } else {
                ContentUnavailableView(currentSubstance.prettyName, systemImage: "rectangle.on.rectangle.slash")
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
            }

            closeButton
        }
        .accessibilityAddTraits(.isModal)
        .accessibilityAction(.escape) { dismiss() }
        .onAppear {
            if !didApplyInitialPresentation, let initial = request.initialPresentation {
                didApplyInitialPresentation = true
                activeDetail = initial
            }
        }
        .onChange(of: request) { _, next in
            currentSubstance = next.substance
            currentSide = next.initialSide
            selectedPair = nil
            activeDetail = next.initialPresentation
        }
        .sheet(item: $activeDetail) { presentation in
            if let card = store.card(key: currentSubstance.key) {
                CardDetailSheet(
                    substance: currentSubstance,
                    card: card,
                    presentation: presentation,
                    onSelectCombo: { partnerKey in
                        selectedPair = store.pair(a: currentSubstance.key, b: partnerKey)
                    },
                    onNavigateToSubstance: { targetKey in
                        if let next = store.substance(key: targetKey) {
                            withAnimation(.smooth) {
                                currentSubstance = next
                            }
                        }
                    }
                )
                .id("\(currentSubstance.key)-\(presentation.id)")
                .psyCardsSheetPresentation(detents: presentation.detail == .body ? [.medium, .large] : [.large])
            }
        }
        .sheet(item: $selectedPair) { pair in
            ComboPairSheet(pair: pair) { targetKey in
                selectedPair = nil
                if let next = store.substance(key: targetKey) {
                    withAnimation(.smooth) {
                        currentSubstance = next
                    }
                }
            }
            .psyCardsSheetPresentation(detents: [.medium, .large])
        }
    }

    private var closeButton: some View {
        Button {
            dismiss()
        } label: {
            Image(systemName: "xmark")
                .font(.subheadline.weight(.bold))
                .frame(width: 34, height: 34)
        }
        .buttonStyle(.glass)
        .buttonBorderShape(.circle)
        .padding(.trailing, 16)
        .padding(.top, 10)
        .accessibilityLabel(store.t("layout.close"))
        .accessibilityIdentifier("card-close")
    }
}

/// Blurred, darkened copy of whatever the card was opened from.
private struct FloatingCardBackdrop: View {
    @Environment(\.accessibilityReduceTransparency) private var reduceTransparency

    var body: some View {
        if reduceTransparency {
            PsyCardsColors.ink.opacity(0.96).ignoresSafeArea()
        } else {
            Rectangle()
                .fill(.ultraThinMaterial)
                .overlay(Color.black.opacity(0.45))
                .ignoresSafeArea()
        }
    }
}

extension View {
    /// Presents `item` as a floating card over this view, zooming out of the
    /// `matchedTransitionSource` with `sourceID` (default: the substance key)
    /// as id when a namespace is given.
    func floatingCard(
        item: Binding<Substance?>,
        zoomNamespace: Namespace.ID? = nil,
        sourceID: String? = nil,
        orderedKeys: [String] = [],
        wrapPaging: Bool = false
    ) -> some View {
        fullScreenCover(item: item) { substance in
            FloatingCardView(substance: substance, orderedKeys: orderedKeys, wrapPaging: wrapPaging)
                .presentationBackground { FloatingCardBackdrop() }
                .modifier(ZoomTransition(sourceID: sourceID ?? substance.key, namespace: zoomNamespace))
        }
    }

    func floatingCard(
        request: Binding<FloatingCardRequest?>,
        zoomNamespace: Namespace.ID? = nil,
        sourceID: String? = nil
    ) -> some View {
        fullScreenCover(
            isPresented: Binding(
                get: { request.wrappedValue != nil },
                set: { presented in if !presented { request.wrappedValue = nil } }
            )
        ) {
            if let req = request.wrappedValue {
                FloatingCardView(request: req)
                    .presentationBackground { FloatingCardBackdrop() }
                    .modifier(ZoomTransition(sourceID: sourceID ?? req.substance.key, namespace: zoomNamespace))
            }
        }
    }
}

private struct ZoomTransition: ViewModifier {
    let sourceID: String
    let namespace: Namespace.ID?

    func body(content: Content) -> some View {
        if let namespace {
            content.navigationTransition(.zoom(sourceID: sourceID, in: namespace))
        } else {
            content
        }
    }
}
