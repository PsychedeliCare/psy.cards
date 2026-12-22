import SwiftUI

enum AppTab: Hashable {
    case substances
    case combos
    case about
}

struct AppShell: View {
    @Environment(DataPackStore.self) private var store
    @Environment(AppPreferencesStore.self) private var prefs
    @Environment(\.features) private var features
    @Environment(\.horizontalSizeClass) private var horizontalSizeClass

    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    @State private var selectedTab: AppTab = .substances
    @State private var splashMinimumElapsed = ProcessInfo.processInfo.environment["XCTestConfigurationFilePath"] != nil
    @State private var showSplashOverlay = ProcessInfo.processInfo.environment["XCTestConfigurationFilePath"] == nil
    @State private var selectedSubstanceKey: String?
    @State private var splitInitialPresentation: CardDetailPresentation?
    @State private var splitInitialSide: CardSide = .front
    @State private var splitOrderedKeys: [String] = []
    @State private var floatingRequest: FloatingCardRequest?
    @State private var deepLinkedPair: ComboPair?
    @State private var showsWheel = false
    @State private var showsSearch = false
    @State private var pendingURL: URL?
    @State private var deepLinkTask: Task<Void, Never>?
    @Namespace private var cardZoom

    var body: some View {
        ZStack {
            Group {
                if let error = store.loadError {
                    ContentUnavailableView(
                        "Data pack missing",
                        systemImage: "exclamationmark.triangle",
                        description: Text(error)
                    )
                } else if !store.isReady {
                    Color.clear
                } else {
                    TabView(selection: $selectedTab) {
                        Tab(store.t("landing.navList"), systemImage: "rectangle.portrait.on.rectangle.portrait.angled.fill", value: AppTab.substances) {
                            substancesTab
                        }
                        Tab(store.t("landing.navCombos"), systemImage: "square.grid.3x3.fill", value: AppTab.combos) {
                            NavigationStack {
                                CombosMatrixView(onOpenSearch: { showsSearch = true })
                            }
                        }
                        Tab(store.t("categoryNav.settings"), systemImage: "gearshape.fill", value: AppTab.about) {
                            NavigationStack {
                                AboutView()
                            }
                        }
                    }
                }
            }

            if !showSplashOverlay && store.isReady && prefs.isShowingTour && pendingURL == nil {
                GuidedTourView {
                    withAnimation(reduceMotion ? nil : .smooth(duration: 0.30)) {
                        prefs.completeTour()
                    }
                }
                .transition(.opacity)
                .zIndex(9)
            }

            if showSplashOverlay && store.loadError == nil {
                SplashScreenView(
                    tagline: store.isReady ? store.t("tour.splashTagline") : "Harm reduction, on two sides of a card"
                )
                .transition(.opacity.combined(with: .scale(scale: 1.03)))
                .zIndex(10)
            }
        }
        .task {
            guard !splashMinimumElapsed else { return }
            let holdMs = reduceMotion ? 350 : 1480
            try? await Task.sleep(for: .milliseconds(holdMs))
            splashMinimumElapsed = true
            if store.isReady {
                withAnimation(.smooth(duration: 0.36)) {
                    showSplashOverlay = false
                }
            }
        }
        .tabBarMinimizeBehavior(.onScrollDown)
        .background(PsyCardsColors.ink.ignoresSafeArea())
        .tint(PsyCardsColors.fg)
        .background {
            // Hidden ⌘F trigger for iPad & hardware keyboards.
            Button("") { showsSearch = true }
                .keyboardShortcut("f", modifiers: .command)
                .opacity(0)
                .accessibilityHidden(true)
        }
        .sheet(isPresented: $showsSearch) {
            UniversalSearchSheet(
                onSelectSubstance: { substance in
                    openSubstance(substance, detail: nil, effectId: nil)
                },
                onSelectCombo: { pair in
                    deepLinkedPair = pair
                }
            )
            .psyCardsSheetPresentation(detents: [.large])
        }
        .sheet(item: $deepLinkedPair) { pair in
            ComboPairSheet(pair: pair) { targetKey in
                deepLinkedPair = nil
                if let sub = store.substance(key: targetKey) {
                    openSubstance(sub, detail: nil, effectId: nil)
                }
            }
            .psyCardsSheetPresentation(detents: [.medium, .large])
        }
        .onOpenURL { url in
            // Never block an incoming QR / card deep link with the first-launch tour.
            if prefs.isShowingTour {
                prefs.completeTour()
            }
            if store.isReady {
                open(url)
            } else {
                pendingURL = url
            }
        }
        .onChange(of: store.isReady) { _, ready in
            guard ready else { return }
            selectDefaultSubstanceIfNeeded()
            if splashMinimumElapsed && showSplashOverlay {
                withAnimation(.smooth(duration: 0.36)) {
                    showSplashOverlay = false
                }
            }
            if let url = pendingURL {
                pendingURL = nil
                open(url)
            }
        }
        .onChange(of: prefs.showUnreviewed) { _, shown in
            guard !shown, let key = selectedSubstanceKey,
                  let current = store.substance(key: key), current.isUnreviewed else { return }
            selectedSubstanceKey = store.visibleSubstances.first { !$0.isUnreviewed }?.key
        }
        .onDisappear {
            deepLinkTask?.cancel()
            deepLinkTask = nil
        }
    }

    private var usesSplitList: Bool {
        horizontalSizeClass == .regular
    }

    private var substancesTab: some View {
        substancesList
            .fullScreenCover(isPresented: $showsWheel) {
                WheelOverlay(selectedKey: $selectedSubstanceKey, isPresented: $showsWheel)
                    .presentationBackground(.clear)
            }
            .sensoryFeedback(.impact(weight: .medium), trigger: showsWheel) { _, shown in shown }
    }

    private func showWheel() {
        var transaction = Transaction()
        transaction.disablesAnimations = true
        withTransaction(transaction) { showsWheel = true }
    }

    @ViewBuilder
    private var substancesList: some View {
        if usesSplitList {
            NavigationSplitView {
                SubstanceListView(
                    selectedKey: $selectedSubstanceKey,
                    onChoose: { key in
                        selectedSubstanceKey = key
                        splitInitialPresentation = nil
                        splitInitialSide = .front
                    },
                    onChooseWithContext: { key, keys, wrap in
                        selectedSubstanceKey = key
                        splitInitialPresentation = nil
                        splitInitialSide = .front
                        splitOrderedKeys = keys
                        _ = wrap
                    },
                    onLongPress: showWheel,
                    onOpenSearch: { showsSearch = true }
                )
                .navigationSplitViewColumnWidth(min: 320, ideal: 400, max: 520)
            } detail: {
                if let key = selectedSubstanceKey, let substance = store.substance(key: key) {
                    NavigationStack {
                        SubstanceDetailView(
                            substance: substance,
                            initialPresentation: splitInitialPresentation,
                            initialSide: splitInitialSide,
                            orderedKeys: splitOrderedKeys.isEmpty ? store.browseSubstances.filter { prefs.showUnreviewed || !$0.isUnreviewed }.map(\.key) : splitOrderedKeys,
                            wrapPaging: prefs.browseMode == .wheel,
                            onSelectSubstance: { targetKey in
                                selectedSubstanceKey = targetKey
                                splitInitialPresentation = nil
                                splitInitialSide = .front
                            },
                            onPageToSubstance: { nextKey, landingSide in
                                selectedSubstanceKey = nextKey
                                splitInitialPresentation = nil
                                splitInitialSide = landingSide
                            },
                            onOpenSearch: { showsSearch = true }
                        )
                    }
                    .id(substance.key)
                } else {
                    ContentUnavailableView(
                        store.t("landing.navList"),
                        systemImage: "rectangle.portrait.on.rectangle.portrait.angled",
                        description: Text(store.t("search.substanceCard"))
                    )
                }
            }
            .navigationSplitViewStyle(.balanced)
            .onAppear(perform: selectDefaultSubstanceIfNeeded)
        } else {
            NavigationStack {
                SubstanceListView(
                    selectedKey: $selectedSubstanceKey,
                    zoomNamespace: cardZoom,
                    onChoose: { key in
                        guard !showsWheel else { return }
                        if let substance = store.substance(key: key) {
                            let keys = (prefs.browseMode == .wheel ? store.visibleSubstances : store.browseSubstances)
                                .filter { prefs.showUnreviewed || !$0.isUnreviewed }
                                .map(\.key)
                            floatingRequest = FloatingCardRequest(
                                substance: substance,
                                orderedKeys: keys,
                                wrapPaging: prefs.browseMode == .wheel
                            )
                        }
                    },
                    onChooseWithContext: { key, keys, wrap in
                        guard !showsWheel else { return }
                        if let substance = store.substance(key: key) {
                            floatingRequest = FloatingCardRequest(
                                substance: substance,
                                orderedKeys: keys,
                                wrapPaging: wrap
                            )
                        }
                    },
                    onLongPress: showWheel,
                    onOpenSearch: { showsSearch = true }
                )
            }
            .floatingCard(request: $floatingRequest, zoomNamespace: cardZoom)
        }
    }

    private func openSubstance(_ substance: Substance, side: CardSide = .front, detail: CardDetailRoute?, effectId: String?) {
        selectedTab = .substances
        selectedSubstanceKey = substance.key
        let available = detail.flatMap { $0.isAvailable(features) ? $0 : nil }
        let presentation = available.map { CardDetailPresentation(detail: $0, initialEffectId: effectId) }
        let keys = store.browseSubstances.filter { prefs.showUnreviewed || !$0.isUnreviewed }.map(\.key)
        if usesSplitList {
            splitInitialPresentation = presentation
            splitInitialSide = side
            splitOrderedKeys = keys
        } else {
            floatingRequest = FloatingCardRequest(
                substance: substance,
                initialPresentation: presentation,
                orderedKeys: keys,
                initialSide: side
            )
        }
    }

    /// Deep link handler supporting nested routes and sequential deep links while
    /// covers/sheets are already presented:
    /// `psycards://[locale/][card/]<slug>[/<detail>[/<effectId>]]`,
    /// `psycards://combos`, `psycards://wheel`, and `psycards://<slugA>~<slugB>`.
    private func open(_ url: URL) {
        guard let parsed = AppDeepLink.parse(url) else { return }
        deepLinkTask?.cancel()
        deepLinkTask = nil

        if let locale = parsed.locale {
            store.setLocale(locale)
        }

        let hadBlockingCover = floatingRequest != nil || showsWheel
        showsWheel = false
        showsSearch = false

        switch parsed.target {
        case .combos:
            floatingRequest = nil
            deepLinkedPair = nil
            selectedTab = .combos

        case .wheel:
            floatingRequest = nil
            deepLinkedPair = nil
            selectedTab = .substances
            prefs.browseMode = .wheel

        case let .comboPair(slugA, slugB):
            guard let pair = store.pair(slugA: slugA, slugB: slugB) else { return }
            floatingRequest = nil
            selectedTab = .combos
            if hadBlockingCover {
                // Allow fullScreenCover dismissal to complete before presenting sheet.
                deepLinkedPair = nil
                deepLinkTask = Task { @MainActor in
                    try? await Task.sleep(for: .milliseconds(380))
                    guard !Task.isCancelled else { return }
                    deepLinkedPair = pair
                }
            } else {
                deepLinkedPair = pair
            }

        case let .substance(slug, side, detail, effectId):
            guard let substance = store.substance(slug: slug) else { return }
            let hadSheet = deepLinkedPair != nil
            deepLinkedPair = nil
            if hadSheet {
                deepLinkTask = Task { @MainActor in
                    try? await Task.sleep(for: .milliseconds(320))
                    guard !Task.isCancelled else { return }
                    openSubstance(substance, side: side, detail: detail, effectId: effectId)
                }
            } else {
                openSubstance(substance, side: side, detail: detail, effectId: effectId)
            }
        }
    }

    private func selectDefaultSubstanceIfNeeded() {
        guard selectedSubstanceKey == nil else { return }
        selectedSubstanceKey = store.browseSubstances.first?.key ?? store.substances.first?.key
    }
}
