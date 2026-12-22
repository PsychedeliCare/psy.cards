import SwiftUI

enum SubstanceFilter: Hashable {
    case all
    case unreviewed
    case group(String)
}

struct SubstanceListView: View {
    @Environment(DataPackStore.self) private var store
    @Environment(AppPreferencesStore.self) private var prefs
    @Environment(\.horizontalSizeClass) private var horizontalSizeClass
    @Binding var selectedKey: String?
    /// Rows become zoom sources for the floating card when given.
    var zoomNamespace: Namespace.ID? = nil
    var onChoose: ((String) -> Void)? = nil
    var onChooseWithContext: ((String, [String], Bool) -> Void)? = nil
    var onLongPress: (() -> Void)? = nil
    var onOpenSearch: (() -> Void)? = nil

    @State private var query = ""
    @State private var activeFilter: SubstanceFilter = .all
    @FocusState private var searchFocused: Bool
    @Namespace private var filterGlassNS

    private var visibleBase: [Substance] {
        let base = store.browseSubstances
        return prefs.showUnreviewed ? base : base.filter { !$0.isUnreviewed }
    }

    private var filteredItems: [Substance] {
        let trimmed = query.trimmingCharacters(in: .whitespacesAndNewlines)
        let matching = trimmed.isEmpty ? nil : store.index.search.substanceKeys(matching: trimmed)
        return store.index.alphabetical.filter { substance in
            guard prefs.showUnreviewed || !substance.isUnreviewed else { return false }
            if let matching, !matching.contains(substance.key) { return false }
            switch activeFilter {
            case .all: return true
            case .unreviewed: return substance.isUnreviewed
            case let .group(group): return substance.group == group
            }
        }
    }

    private var accentColor: Color {
        switch activeFilter {
        case let .group(group): PsyCardsColors.group(group)
        case .unreviewed: PsyCardsColors.caution
        case .all: PsyCardsColors.dissociative
        }
    }

    var body: some View {
        Group {
            switch prefs.browseMode {
            case .categories:
                CategoryStacksView(
                    substances: visibleBase,
                    selectedKey: $selectedKey,
                    zoomNamespace: zoomNamespace,
                    onChoose: { key, groupKeys in
                        selectedKey = key
                        if let onChooseWithContext {
                            onChooseWithContext(key, groupKeys, false)
                        } else {
                            onChoose?(key)
                        }
                    },
                    onOpenSearch: onOpenSearch
                )
            case .wheel:
                WheelBrowserView(
                    selectedKey: $selectedKey,
                    onChoose: { key in
                        let wheelKeys = store.visibleSubstances
                            .filter { prefs.showUnreviewed || !$0.isUnreviewed }
                            .map(\.key)
                        if let onChooseWithContext {
                            onChooseWithContext(key, wheelKeys, true)
                        } else {
                            onChoose?(key)
                        }
                    }
                )
            case .list:
                listContent
            }
        }
        .background {
            PsyCardsBackground(accent: accentColor)
                .animation(.smooth, value: activeFilter)
        }
        .navigationTitle("psy.cards")
        .toolbar(.hidden, for: .navigationBar)
        .safeAreaBar(edge: .top, spacing: 0) {
            VStack(alignment: .leading, spacing: 10) {
                topChromeRow
                    .padding(.horizontal, PsyCardsSpacing.m)
                if prefs.browseMode == .list {
                    searchBar
                        .padding(.horizontal, PsyCardsSpacing.m)
                    filterChips
                }
            }
            .padding(.top, 8)
            .padding(.bottom, 6)
        }
        .scrollEdgeEffectStyle(.soft, for: .top)
        .onChange(of: prefs.showUnreviewed) { _, shown in
            if !shown && activeFilter == .unreviewed {
                withAnimation(.smooth) { activeFilter = .all }
            }
        }
    }

    // MARK: List

    private var listContent: some View {
        let items = filteredItems
        return ScrollView {
            VStack(alignment: .leading, spacing: PsyCardsSpacing.m) {
                header
                LazyVStack(alignment: .leading, spacing: 10) {
                    ForEach(items) { substance in
                        Button {
                            selectedKey = substance.key
                            if let onChooseWithContext {
                                onChooseWithContext(substance.key, items.map(\.key), false)
                            } else {
                                onChoose?(substance.key)
                            }
                        } label: {
                            SubstanceRow(substance: substance, isSelected: selectedKey == substance.key)
                                .zoomSource(id: substance.key, in: zoomNamespace)
                        }
                        .buttonStyle(RowPressStyle())
                        .accessibilityIdentifier("row-\(substance.slug)")
                    }
                }
                if items.isEmpty {
                    ContentUnavailableView.search(text: query)
                        .padding(.top, 40)
                }
            }
            .padding(.horizontal, PsyCardsSpacing.m)
            .padding(.bottom, 100)
        }
        .scrollDismissesKeyboard(.immediately)
        .simultaneousGesture(
            LongPressGesture(minimumDuration: 0.45)
                .onEnded { _ in onLongPress?() },
            isEnabled: onLongPress != nil
        )
        .accessibilityAction(named: Text(store.t("dial.ariaLabel"))) { onLongPress?() }
    }

    // MARK: Top Chrome (Brand + List/Wheel Switcher + Unreviewed Eye Toggle)

    private var topChromeRow: some View {
        HStack(spacing: 6) {
            brandBar
            Spacer(minLength: 4)
            GlassEffectContainer(spacing: 6) {
                HStack(spacing: 6) {
                    browseModeToggle
                    if store.unreviewedBrowseCount > 0 {
                        unreviewedEyeToggle
                    }
                }
            }
            .fixedSize(horizontal: true, vertical: false)
        }
    }

    private var brandBar: some View {
        HStack(spacing: 7) {
            Image("Logo")
                .resizable()
                .scaledToFit()
                .frame(width: 26, height: 26)
                .clipShape(.rect(cornerRadius: 6, style: .continuous))
                .shadow(color: .black.opacity(0.35), radius: 5, y: 2)
                .accessibilityHidden(true)
            Text("psy.cards")
                .font(.headline.weight(.heavy))
                .foregroundStyle(PsyCardsColors.fg)
                .lineLimit(1)
                .minimumScaleFactor(0.75)
        }
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isHeader)
    }

    private var browseModeToggle: some View {
        HStack(spacing: 2) {
            modeButton(.categories, title: store.t("landing.viewCategories"), icon: "square.grid.2x2.fill")
            modeButton(.list, title: store.t("landing.viewList"), icon: "list.bullet")
            modeButton(.wheel, title: store.t("landing.viewWheel"), icon: "circle.hexagongrid")
        }
        .padding(3)
        .glassEffect(.regular.interactive(), in: .capsule)
        .accessibilityElement(children: .contain)
        .accessibilityLabel(store.t("landing.browseSwitchAria"))
    }

    private func modeButton(_ mode: BrowseMode, title: String, icon: String) -> some View {
        let selected = prefs.browseMode == mode
        let compact = horizontalSizeClass == .compact
        return Button {
            withAnimation(.spring(response: 0.32, dampingFraction: 0.85)) {
                prefs.browseMode = mode
            }
        } label: {
            HStack(spacing: 4) {
                Image(systemName: icon)
                    .font(.caption.weight(.bold))
                if !compact || selected {
                    Text(title)
                        .font(.caption.weight(.bold))
                        .lineLimit(1)
                }
            }
            .fixedSize(horizontal: true, vertical: false)
            .foregroundStyle(selected ? PsyCardsColors.ink : PsyCardsColors.fg)
            .padding(.horizontal, compact && !selected ? 8 : 9)
            .frame(minHeight: 34)
            .background(selected ? PsyCardsColors.fg : .clear, in: .capsule)
            .contentShape(.capsule)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(title)
        .accessibilityAddTraits(selected ? [.isSelected] : [])
        .accessibilityIdentifier("browse-mode-\(mode.rawValue)")
    }

    private var unreviewedEyeToggle: some View {
        let on = prefs.showUnreviewed
        return Button {
            withAnimation(.spring(response: 0.32, dampingFraction: 0.85)) {
                prefs.showUnreviewed.toggle()
            }
        } label: {
            HStack(spacing: 4) {
                PhIcon(on ? "eye-bold" : "eye-slash-bold", size: 14)
                Text("\(store.unreviewedBrowseCount)")
                    .font(.caption.weight(.heavy).monospacedDigit())
                    .lineLimit(1)
            }
            .fixedSize(horizontal: true, vertical: false)
            .foregroundStyle(on ? PsyCardsColors.unreviewedBadgeFg : PsyCardsColors.fgMute)
            .padding(.horizontal, 9)
            .frame(minWidth: 44, minHeight: 40)
            .contentShape(.capsule)
        }
        .buttonStyle(.plain)
        .glassEffect(
            on ? .regular.tint(PsyCardsColors.caution.opacity(0.25)).interactive() : .regular.interactive(),
            in: .capsule
        )
        .accessibilityLabel(store.t("landing.unreviewedToggleAria"))
        .accessibilityValue(on ? "On, \(store.unreviewedBrowseCount)" : "Off")
        .accessibilityAddTraits(.isToggle)
        .accessibilityIdentifier("toggle-unreviewed")
    }

    // MARK: Search Bar (inline filter + universal search trigger for combos/slang)

    private var searchBar: some View {
        HStack(spacing: 8) {
            HStack(spacing: 8) {
                Image(systemName: "magnifyingglass")
                    .font(.body.weight(.semibold))
                    .foregroundStyle(PsyCardsColors.fgMute)
                TextField(store.t("search.placeholder"), text: $query)
                    .focused($searchFocused)
                    .textFieldStyle(.plain)
                    .submitLabel(.search)
                    .autocorrectionDisabled()
                    .textInputAutocapitalization(.never)
                    .writingToolsBehavior(.disabled)
                    .foregroundStyle(PsyCardsColors.fg)
                    .accessibilityIdentifier("search")
                if !query.isEmpty {
                    Button {
                        query = ""
                    } label: {
                        Image(systemName: "xmark.circle.fill")
                            .foregroundStyle(PsyCardsColors.fgMute)
                            .frame(width: 32, height: 32)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(store.t("layout.close"))
                    .accessibilityIdentifier("search-clear")
                }
            }
            .padding(.horizontal, 14)
            .frame(minHeight: 44)
            .contentShape(.capsule)
            .onTapGesture { searchFocused = true }
            .glassEffect(.regular.interactive(), in: .capsule)

            if let onOpenSearch {
                Button(action: onOpenSearch) {
                    Image(systemName: "sparkle.magnifyingglass")
                        .font(.body.weight(.semibold))
                        .foregroundStyle(PsyCardsColors.fg)
                        .frame(width: 44, height: 44)
                        .contentShape(.circle)
                }
                .buttonStyle(.plain)
                .glassEffect(.regular.interactive(), in: .circle)
                .accessibilityLabel(store.t("comboTable.searchAriaLabel"))
                .accessibilityIdentifier("universal-search-trigger")
            }
        }
    }

    // MARK: Filter Chips (`All` + animated `Unreviewed (5)` + 7 visible categories)

    private var filterChips: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            GlassEffectContainer(spacing: 6) {
                HStack(spacing: 6) {
                    chip(title: store.t("landing.tabAll"), filter: .all, accent: nil, isDashed: false)
                        .glassEffectID("filter-all", in: filterGlassNS)

                    if prefs.showUnreviewed && store.unreviewedBrowseCount > 0 {
                        chip(
                            title: "\(store.t("landing.tabUnreviewed")) (\(store.unreviewedBrowseCount))",
                            filter: .unreviewed,
                            accent: PsyCardsColors.caution,
                            isDashed: true
                        )
                        .glassEffectID("filter-unreviewed", in: filterGlassNS)
                        .glassEffectTransition(.matchedGeometry)
                    }

                    ForEach(store.browseGroups, id: \.self) { group in
                        chip(
                            title: store.groupLabel(group),
                            filter: .group(group),
                            accent: PsyCardsColors.group(group),
                            isDashed: false
                        )
                        .glassEffectID("filter-\(group)", in: filterGlassNS)
                    }
                }
                .padding(.horizontal, PsyCardsSpacing.m)
                .padding(.vertical, 4)
            }
        }
        .accessibilityLabel(store.t("landing.categoriesAria"))
    }

    private func chip(title: String, filter: SubstanceFilter, accent: Color?, isDashed: Bool) -> some View {
        let selected = activeFilter == filter
        return Button {
            withAnimation(.spring(response: 0.35, dampingFraction: 0.85)) {
                activeFilter = filter
            }
        } label: {
            VStack(spacing: 3) {
                Text(title)
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(selected ? PsyCardsColors.ink : (isDashed ? PsyCardsColors.unreviewedBadgeFg : PsyCardsColors.fg))
                if let accent {
                    Capsule()
                        .fill(selected ? PsyCardsColors.ink.opacity(0.5) : accent)
                        .frame(height: 3)
                }
            }
            .fixedSize()
            .padding(.horizontal, 14)
            .padding(.vertical, 8)
            .frame(minHeight: 40)
        }
        .buttonStyle(.plain)
        .glassEffect(
            selected
                ? .regular.tint(accent ?? PsyCardsColors.fg).interactive()
                : (isDashed ? .regular.tint(PsyCardsColors.caution.opacity(0.16)).interactive() : .regular.interactive()),
            in: .capsule
        )
        .overlay {
            if isDashed && !selected {
                Capsule().strokeBorder(
                    PsyCardsColors.unreviewedBadgeBorder,
                    style: StrokeStyle(lineWidth: 1, dash: [4, 3])
                )
                .allowsHitTesting(false)
            }
        }
        .accessibilityAddTraits(selected ? [.isSelected] : [])
        .accessibilityIdentifier("chip-\(title.lowercased())")
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: PsyCardsSpacing.xs) {
            Text(store.t("landing.title"))
                .font(.title.bold())
                .foregroundStyle(PsyCardsColors.fg)
            Text(store.t("landing.lede"))
                .font(.subheadline)
                .foregroundStyle(PsyCardsColors.fgMute)
        }
        .padding(.top, 4)
    }
}

private extension View {
    @ViewBuilder
    func zoomSource(id: String, in namespace: Namespace.ID?) -> some View {
        if let namespace {
            matchedTransitionSource(id: id, in: namespace) { $0.clipShape(.rect(cornerRadius: 18, style: .continuous)) }
        } else {
            self
        }
    }
}

private struct RowPressStyle: ButtonStyle {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed && !reduceMotion ? 0.98 : 1)
            .animation(reduceMotion ? nil : .spring(response: 0.25, dampingFraction: 0.7), value: configuration.isPressed)
    }
}

/// Row colours, mixed once per category rather than for every row and scroll.
@MainActor
private struct RowPalette {
    let hue: Color
    let tile: LinearGradient
    let selected: Color
    let frame: AnyShapeStyle
    let edge: Color

    private static var cache: [String: RowPalette] = [:]

    static func of(_ group: String, unreviewed: Bool) -> RowPalette {
        let id = "\(group)|\(unreviewed)"
        if let cached = cache[id] { return cached }
        let palette = RowPalette(group: group, unreviewed: unreviewed)
        cache[id] = palette
        return palette
    }

    private init(group: String, unreviewed: Bool) {
        func resolved(_ color: Color) -> Color { Color(color.resolve(in: EnvironmentValues())) }
        let raw = PsyCardsColors.group(group)
        let hue = unreviewed ? resolved(PsyCardsColors.ink3.mix(with: raw, by: 0.36, in: .perceptual)) : raw
        let tileHue = hue.mix(with: .black, by: 0.18, in: .perceptual)
        self.hue = hue
        tile = LinearGradient(
            colors: [
                resolved(tileHue.mix(with: .white, by: 0.08, in: .perceptual)),
                resolved(tileHue.mix(with: .black, by: 0.14, in: .perceptual)),
            ],
            startPoint: .topLeading,
            endPoint: .bottomTrailing
        )
        selected = resolved(hue.mix(with: PsyCardsColors.ink2, by: 0.9, in: .perceptual))
        frame = AnyShapeStyle(PsyCardsColors.narrowFrameGradient(raw, unreviewed: unreviewed))
        edge = resolved(PsyCardsColors.frameHue(group).mix(with: .white, by: 0.18, in: .perceptual))
    }
}

/// List card (web `SubstanceListCard.astro` + `.list-card-shell`): narrow
/// coloured outer frame wrapping a concentric dark rounded inner sheet, with a
/// 60×60 deepened-hue gradient category tile and crisp white molecule artwork.
struct SubstanceRow: View {
    @Environment(DataPackStore.self) private var store
    let substance: Substance
    var isSelected: Bool = false

    private static let aliasLimit = 6
    private static let outerRadius: CGFloat = 16
    private static let innerRadius: CGFloat = 14.5

    var body: some View {
        let palette = RowPalette.of(substance.group, unreviewed: substance.isUnreviewed)
        let hue = palette.hue
        let shownAliases = Array(substance.listAliases.prefix(Self.aliasLimit))
        let extraAliases = max(0, substance.aliases.count - shownAliases.count)
        let outerShape = RoundedRectangle(cornerRadius: Self.outerRadius, style: .continuous)
        let innerShape = RoundedRectangle(cornerRadius: Self.innerRadius, style: .continuous)

        HStack(alignment: .center, spacing: 12) {
            // 60×60 deepened-hue gradient tile with white molecule artwork
            ZStack {
                RoundedRectangle(cornerRadius: 11, style: .continuous)
                    .fill(palette.tile)
                if let info = substance.molecule {
                    Image(info.assetName)
                        .renderingMode(.template)
                        .resizable()
                        .scaledToFit()
                        .foregroundStyle(.white.opacity(substance.isUnreviewed ? 0.72 : 0.96))
                        .padding(6)
                } else {
                    Image(systemName: PsyCardsColors.groupSymbol(substance.group))
                        .font(.title3.weight(.semibold))
                        .foregroundStyle(.white.opacity(0.9))
                }
            }
            .frame(width: 60, height: 60)
            .overlay {
                if substance.isUnreviewed {
                    RoundedRectangle(cornerRadius: 11, style: .continuous)
                        .strokeBorder(PsyCardsColors.unreviewedBadgeBorder, style: StrokeStyle(lineWidth: 1, dash: [3, 2]))
                } else {
                    RoundedRectangle(cornerRadius: 11, style: .continuous)
                        .strokeBorder(.white.opacity(0.14), lineWidth: 1)
                }
            }
            .accessibilityHidden(true)

            VStack(alignment: .leading, spacing: 5) {
                HStack(spacing: 6) {
                    Text(PsyCardsColors.formattedDisplayName(substance.prettyName))
                        .font(.headline.weight(.heavy))
                        .foregroundStyle(PsyCardsColors.fg)
                        .lineLimit(1)
                    if substance.isUnreviewed {
                        UnreviewedBadge(compact: true)
                    }
                }
                if !shownAliases.isEmpty {
                    FlowLayout(spacing: 4, lineSpacing: 4) {
                        ForEach(shownAliases, id: \.self) { alias in
                            Text(alias)
                                .font(.caption.weight(.medium))
                                .foregroundStyle(PsyCardsColors.inkSoft)
                                .lineLimit(1)
                                .padding(.horizontal, 6)
                                .padding(.vertical, 2)
                                .background(PsyCardsColors.fg.opacity(0.06), in: .rect(cornerRadius: 5, style: .continuous))
                        }
                        if extraAliases > 0 {
                            Text("+\(extraAliases)")
                                .font(.caption2.weight(.bold))
                                .foregroundStyle(PsyCardsColors.fgMute)
                                .padding(.horizontal, 4)
                                .padding(.vertical, 2)
                        }
                    }
                }
                if !substance.listMeta.isEmpty {
                    FlowLayout(spacing: 12, lineSpacing: 3) { metaItems }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .padding(.horizontal, 9)
        .padding(.vertical, 8)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(isSelected ? palette.selected : PsyCardsColors.ink2)
        .clipShape(innerShape)
        .padding(.top, 5)
        .padding(.horizontal, 1.5)
        .padding(.bottom, 1.5)
        .background(palette.frame)
        .clipShape(outerShape)
        .overlay {
            if substance.isUnreviewed {
                outerShape.strokeBorder(
                    isSelected ? hue.opacity(0.85) : PsyCardsColors.unreviewedBadgeBorder,
                    style: StrokeStyle(lineWidth: 1, dash: [5, 3])
                )
            } else {
                outerShape.strokeBorder(
                    isSelected ? hue.opacity(0.7) : palette.edge,
                    lineWidth: 1
                )
            }
        }
        .opacity(substance.isUnreviewed && !isSelected ? 0.78 : 1)
        .contentShape(outerShape)
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(isSelected ? [.isSelected, .isButton] : .isButton)
    }

    @ViewBuilder
    private var metaItems: some View {
        if let onset = substance.listMeta.onset {
            meta(icon: "timer", text: onset, label: store.t("substanceCard.onset"))
        }
        if let duration = substance.listMeta.duration {
            meta(icon: "hourglass-medium", text: duration, label: store.t("substanceCard.duration"))
        }
        if let dose = substance.listMeta.commonDose {
            meta(icon: "pill", text: dose, label: store.t("doseChart.common"))
        }
    }

    private func meta(icon: String, text: String, label: String) -> some View {
        HStack(spacing: 4) {
            PhIcon(icon, size: 13)
                .foregroundStyle(PsyCardsColors.fgMute)
            Text(text)
                .font(.caption.weight(.bold))
                .foregroundStyle(PsyCardsColors.fg)
                .lineLimit(1)
        }
        .fixedSize()
        .accessibilityElement(children: .combine)
        .accessibilityLabel("\(label): \(text)")
    }
}

// MARK: - 8-Category Swipeable Card Stacks (web /substances default view)

enum CategoryStackOrder {
    private static let priority: [String: [String]] = [
        "stimulant": ["amphetamines", "cocaine", "caffeine"],
        "empathogen": ["mdma"],
        "psychedelic": ["lsd", "mushrooms", "2c-x", "dmt", "mescaline"],
        "dissociative": ["ketamine", "nitrous", "dxm", "mxe"],
        "depressant": ["alcohol", "benzodiazepines", "ghb/gbl", "poppers"],
        "opioid": ["opioids", "tramadol"],
        "cannabinoid": ["cannabis"],
        "antidepressant": ["ssris", "maois"],
    ]

    private static let commonKeys: Set<String> = [
        "amphetamines", "cocaine", "mdma", "lsd", "mushrooms",
        "ketamine", "alcohol", "ghb/gbl", "benzodiazepines", "cannabis",
    ]

    static func sort(_ substances: [Substance], group: String) -> [Substance] {
        let ranks = Dictionary(uniqueKeysWithValues: (priority[group] ?? []).enumerated().map { ($0.element, $0.offset) })
        return substances.sorted { a, b in
            if a.isUnreviewed != b.isUnreviewed {
                return !a.isUnreviewed
            }
            let rankA = ranks[a.key] ?? Int.max
            let rankB = ranks[b.key] ?? Int.max
            if rankA != rankB {
                return rankA < rankB
            }
            let commonA = commonKeys.contains(a.key)
            let commonB = commonKeys.contains(b.key)
            if commonA != commonB {
                return commonA
            }
            return a.prettyName.localizedStandardCompare(b.prettyName) == .orderedAscending
        }
    }
}

struct CategoryStacksView: View {
    @Environment(DataPackStore.self) private var store
    @Environment(\.horizontalSizeClass) private var horizontalSizeClass
    let substances: [Substance]
    @Binding var selectedKey: String?
    var zoomNamespace: Namespace.ID? = nil
    let onChoose: (String, [String]) -> Void
    var onOpenSearch: (() -> Void)? = nil

    private var decks: [(group: String, items: [Substance])] {
        store.browseGroups.compactMap { group in
            let items = CategoryStackOrder.sort(
                substances.filter { $0.group == group },
                group: group
            )
            return items.isEmpty ? nil : (group, items)
        }
    }

    var body: some View {
        let columnCount = horizontalSizeClass == .regular ? 4 : 2
        let columns = Array(repeating: GridItem(.flexible(), spacing: horizontalSizeClass == .regular ? 20 : 14, alignment: .top), count: columnCount)

        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                if let onOpenSearch {
                    Button(action: onOpenSearch) {
                        HStack(spacing: 8) {
                            Image(systemName: "magnifyingglass")
                                .font(.subheadline.weight(.semibold))
                                .foregroundStyle(PsyCardsColors.fgMute)
                            Text(store.t("search.placeholder"))
                                .font(.subheadline)
                                .foregroundStyle(PsyCardsColors.fgMute)
                            Spacer(minLength: 0)
                        }
                        .padding(.horizontal, 14)
                        .frame(minHeight: 44)
                        .contentShape(.capsule)
                    }
                    .buttonStyle(.plain)
                    .glassEffect(.regular.interactive(), in: .capsule)
                    .accessibilityLabel(store.t("comboTable.searchAriaLabel"))
                    .accessibilityIdentifier("stacks-search-trigger")
                }

                LazyVGrid(columns: columns, alignment: .leading, spacing: horizontalSizeClass == .regular ? 32 : 24) {
                    ForEach(decks, id: \.group) { deck in
                        CategoryStackColumn(
                            group: deck.group,
                            items: deck.items,
                            zoomNamespace: zoomNamespace,
                            onOpen: { key in
                                onChoose(key, deck.items.map(\.key))
                            }
                        )
                    }
                }
            }
            .padding(.horizontal, PsyCardsSpacing.m)
            .padding(.top, 6)
            .padding(.bottom, 100)
        }
    }
}

private struct CategoryStackColumn: View {
    @Environment(DataPackStore.self) private var store
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    let group: String
    let items: [Substance]
    var zoomNamespace: Namespace.ID? = nil
    let onOpen: (String) -> Void

    @State private var topIndex = 0
    @State private var dragX: CGFloat = 0
    @State private var cycleTick = 0

    private var hue: Color { PsyCardsColors.group(group) }
    private var safeTop: Int { items.isEmpty ? 0 : (topIndex % items.count + items.count) % items.count }

    var body: some View {
        let summaryKey = "groupSummaries.\(group)"
        let summary = store.t(summaryKey)

        VStack(alignment: .leading, spacing: 10) {
            // Header
            VStack(alignment: .leading, spacing: 4) {
                HStack(spacing: 6) {
                    Circle()
                        .fill(hue)
                        .frame(width: 9, height: 9)
                        .shadow(color: hue.opacity(0.6), radius: 4)
                    Text(store.groupLabel(group))
                        .font(.subheadline.weight(.heavy))
                        .foregroundStyle(PsyCardsColors.fg)
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
                    if group == "antidepressant" {
                        Text(store.t("categoryNav.medication"))
                            .font(.system(size: 8.5, weight: .heavy))
                            .tracking(0.4)
                            .textCase(.uppercase)
                            .foregroundStyle(PsyCardsColors.fg)
                            .padding(.horizontal, 5)
                            .padding(.vertical, 2)
                            .background(hue.opacity(0.18), in: .capsule)
                            .overlay(Capsule().strokeBorder(hue.opacity(0.45), lineWidth: 1))
                            .lineLimit(1)
                    }
                    Spacer(minLength: 2)
                    Text("\(items.count)")
                        .font(.caption2.weight(.heavy).monospacedDigit())
                        .foregroundStyle(PsyCardsColors.fgMute)
                        .padding(.horizontal, 6)
                        .padding(.vertical, 2)
                        .background(PsyCardsColors.fg.opacity(0.08), in: .capsule)
                }

                if summary != summaryKey {
                    Text(summary)
                        .font(.caption)
                        .foregroundStyle(PsyCardsColors.fgMute)
                        .lineLimit(3, reservesSpace: true)
                }
            }

            // Swipeable A6 card stack (renders top 3 depths only)
            ZStack {
                ForEach((0..<min(3, items.count)).reversed(), id: \.self) { depth in
                    let idx = (safeTop + depth) % items.count
                    let substance = items[idx]
                    stackCard(substance: substance, depth: depth)
                }
            }
            .aspectRatio(105.0 / 148.0, contentMode: .fit)
            .padding(.bottom, 12)
            .gesture(
                DragGesture(minimumDistance: 12)
                    .onChanged { value in
                        guard items.count > 1, abs(value.translation.width) > abs(value.translation.height) else { return }
                        dragX = value.translation.width
                    }
                    .onEnded { value in
                        guard items.count > 1 else {
                            dragX = 0
                            return
                        }
                        let dx = value.translation.width
                        if abs(dx) >= 36 {
                            step(by: dx < 0 ? 1 : -1)
                        }
                        withAnimation(reduceMotion ? nil : .spring(response: 0.3, dampingFraction: 0.8)) {
                            dragX = 0
                        }
                    }
            )
            .sensoryFeedback(.impact(weight: .light), trigger: cycleTick)

            // Prev / index / Next controls
            if items.count > 1 {
                HStack(spacing: 8) {
                    Spacer(minLength: 0)
                    Button {
                        step(by: -1)
                    } label: {
                        PhIcon("caret-left-bold", size: 12)
                            .foregroundStyle(PsyCardsColors.fg)
                            .frame(width: 28, height: 28)
                            .background(PsyCardsColors.ink2, in: .circle)
                            .overlay(Circle().strokeBorder(PsyCardsColors.fg.opacity(0.14), lineWidth: 1))
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(store.t("dial.previous"))

                    Text("\(safeTop + 1) / \(items.count)")
                        .font(.caption2.weight(.bold).monospacedDigit())
                        .foregroundStyle(PsyCardsColors.fgMute)
                        .frame(minWidth: 36)

                    Button {
                        step(by: 1)
                    } label: {
                        PhIcon("caret-right-bold", size: 12)
                            .foregroundStyle(PsyCardsColors.fg)
                            .frame(width: 28, height: 28)
                            .background(PsyCardsColors.ink2, in: .circle)
                            .overlay(Circle().strokeBorder(PsyCardsColors.fg.opacity(0.14), lineWidth: 1))
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(store.t("dial.next"))
                    Spacer(minLength: 0)
                }
            }
        }
    }

    private func step(by delta: Int) {
        guard items.count > 1 else { return }
        cycleTick += 1
        withAnimation(reduceMotion ? nil : .timingCurve(0.22, 1, 0.36, 1, duration: 0.3)) {
            topIndex = (topIndex + delta + items.count) % items.count
        }
    }

    @ViewBuilder
    private func stackCard(substance: Substance, depth: Int) -> some View {
        let yOffset: CGFloat = depth == 0 ? 0 : (depth == 1 ? 7 : 13)
        let scale: CGFloat = depth == 0 ? 1 : (depth == 1 ? 0.955 : 0.91)
        let rotation: Double = depth == 0 ? 0 : (depth == 1 ? -1.2 : 1.3)
        let opacity: Double = depth == 0 ? 1 : (depth == 1 ? 0.9 : 0.68)
        let activeDragX: CGFloat = depth == 0 ? dragX : 0
        let activeDragRot: Double = depth == 0 ? Double(dragX) * 0.04 : 0

        GeometryReader { geo in
            let refWidth = CardScale.referenceWidth
            let refHeight: CGFloat = refWidth * 148.0 / 105.0
            let factor = geo.size.width / refWidth

            ZStack(alignment: .topLeading) {
                // Only the edges of the cards underneath show, until the top one is dragged away.
                if depth == 2 || (depth == 1 && dragX == 0) {
                    let palette = CardPalette.of(substance.group, unreviewed: substance.isUnreviewed)
                    RoundedRectangle(cornerRadius: CardMetrics.innerRadius, style: .continuous)
                        .fill(palette.face)
                        .padding(CardMetrics.framePad)
                        .background(palette.frame, in: .rect(cornerRadius: CardMetrics.cornerRadius, style: .continuous))
                        .frame(width: refWidth, height: refHeight)
                        .scaleEffect(factor, anchor: .topLeading)
                } else if let card = store.card(key: substance.key) {
                    CardFrontView(
                        card: card,
                        moleculeAsset: card.details.hasStructure ? substance.molecule?.assetName : nil,
                        showsShadow: depth == 0,
                        showFlipButton: false,
                        preview: true,
                        onFlip: {},
                        onOpenDetail: { _ in }
                    )
                    .cardSizing(width: refWidth)
                    // A thumbnail: text size settings apply to the opened card.
                    .dynamicTypeSize(.large)
                    .frame(width: refWidth, height: refHeight, alignment: .top)
                    .clipShape(.rect(cornerRadius: CardMetrics.cornerRadius, style: .continuous))
                    .scaleEffect(factor, anchor: .topLeading)
                    .allowsHitTesting(false)
                }
            }
            .frame(width: geo.size.width, height: geo.size.height, alignment: .topLeading)
            .contentShape(.rect)
            .onTapGesture {
                if depth == 0 {
                    onOpen(substance.key)
                }
            }
            .zoomSource(id: substance.key, in: depth == 0 ? zoomNamespace : nil)
        }
        .zIndex(Double(4 - depth))
        .opacity(opacity)
        .scaleEffect(scale)
        .rotationEffect(.degrees(rotation + activeDragRot), anchor: .bottom)
        .offset(x: activeDragX, y: yOffset)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(PsyCardsColors.formattedDisplayName(substance.prettyName))
        .accessibilityAddTraits(depth == 0 ? [.isButton] : [])
        .accessibilityHidden(depth != 0)
    }
}
