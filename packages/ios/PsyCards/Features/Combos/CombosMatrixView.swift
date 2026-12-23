import SwiftUI

/// Full-screen interaction grid. Defaults to the 10 `Most common` substances
/// (persisted via `AppPreferencesStore`), with `+` custom substance picker,
/// per-header hide (`×`), `Medication`/`Unreviewed`/category filters, search,
/// pinch-to-zoom, sticky overlapping `StackCard` headers, and 7-item legend.
struct CombosMatrixView: View {
    @Environment(DataPackStore.self) private var store
    @Environment(AppPreferencesStore.self) private var prefs
    @Environment(\.features) private var features
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    var onOpenSearch: (() -> Void)? = nil

    @Namespace private var deckZoom
    @State private var selectedPair: ComboPair?
    @State private var selectedSubstance: Substance?
    /// Header card currently lifted off its deck ("row-<key>" / "col-<key>").
    @State private var pulledID: String?
    @State private var presentedSourceID: String?
    @State private var pullTask: Task<Void, Never>?
    @State private var showPicker = false
    @State private var showFilters = false
    @State private var scale: CGFloat = 1
    @State private var pinchBase: CGFloat?
    @State private var viewportWidth: CGFloat = 0

    // Wider than tall, so longer substance names fit the column headers.
    private let baseCellSize = CGSize(width: 64, height: 50)
    private let rowHeaderWidth: CGFloat = 96
    private let columnHeaderHeight: CGFloat = 52
    private let legendGap: CGFloat = 20

    private var cellSize: CGSize {
        CGSize(width: (baseCellSize.width * scale).rounded(), height: (baseCellSize.height * scale).rounded())
    }
    private var allColumns: [ComboColumn] { store.combosPack?.columns ?? [] }
    private var columns: [ComboColumn] { prefs.visibleComboColumns(from: allColumns) }
    private var gridSize: CGSize {
        CGSize(width: CGFloat(columns.count) * cellSize.width, height: CGFloat(columns.count) * cellSize.height)
    }
    private var addTailSize: CGFloat { 46 }
    private var legendWidth: CGFloat { max(viewportWidth - 2 * PsyCardsSpacing.m, 0) }

    var body: some View {
        HStack(spacing: 0) {
            ScrollView([.horizontal, .vertical]) {
                VStack(alignment: .leading, spacing: legendGap) {
                    if columns.isEmpty {
                        emptyMatrixState
                            .frame(width: max(legendWidth, 300))
                            .padding(.top, 40)
                            .padding(.horizontal, PsyCardsSpacing.m)
                    } else {
                        ZStack(alignment: .topLeading) {
                            ComboGrid(columns: columns, cellSize: cellSize) { row, col in
                                selectedPair = store.pair(a: row.key, b: col.key)
                            }
                            .equatable()
                            .frame(width: gridSize.width, height: gridSize.height, alignment: .topLeading)
                            .offset(x: rowHeaderWidth, y: columnHeaderHeight)

                            rowHeaders
                                .pinnedToScrollView(.horizontal)
                                .offset(y: columnHeaderHeight)
                                .zIndex(1)
                            columnHeaders
                                .pinnedToScrollView(.vertical)
                                .offset(x: rowHeaderWidth)
                                .zIndex(2)
                            cornerSearchCell
                                .frame(width: rowHeaderWidth, height: columnHeaderHeight)
                                .pinnedToScrollView([.horizontal, .vertical])
                                .zIndex(3)
                        }
                        .frame(
                            width: rowHeaderWidth + gridSize.width + addTailSize + 12,
                            height: columnHeaderHeight + gridSize.height + addTailSize + 12,
                            alignment: .topLeading
                        )
                    }
                }
            }
            // A small grid would otherwise float in the middle of the screen.
            .defaultScrollAnchor(.topLeading, for: .alignment)
            .contentMargins(.bottom, PsyCardsSpacing.xl, for: .scrollContent)
            .scrollIndicators(.hidden)
            .scrollEdgeEffectHidden(true, for: .top)
            .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { viewportWidth = $0 }
            .simultaneousGesture(
                MagnifyGesture()
                    .onChanged { value in
                        let base = pinchBase ?? scale
                        pinchBase = base
                        scale = min(1.8, max(0.6, base * value.magnification))
                    }
                    .onEnded { _ in pinchBase = nil }
            )

            if let legend = store.combosPack?.legend {
                LegendRail(legend: legend)
            }
        }
        .background(PsyCardsColors.ink.ignoresSafeArea())
        .safeAreaBar(edge: .top, spacing: 0) {
            controlBar
                .padding(.horizontal, 12)
                .padding(.vertical, 6)
                .background(PsyCardsColors.ink.opacity(0.92))
        }
        .toolbar(.hidden, for: .navigationBar)
        .sheet(item: $selectedPair) { pair in
            ComboPairSheet(pair: pair) { targetKey in
                selectedPair = nil
                if let sub = store.substance(key: targetKey) {
                    selectedSubstance = sub
                }
            }
            .psyCardsSheetPresentation(detents: [.medium, .large])
        }
        .sheet(isPresented: $showPicker) {
            ComboSubstancePickerSheet(
                allColumns: allColumns,
                initialSelected: Set(columns.map(\.key))
            ) { selectedKeys in
                prefs.applyComboSelection(selectedKeys, allColumns: allColumns)
            }
            .psyCardsSheetPresentation(detents: [.large])
        }
        .sheet(isPresented: $showFilters) {
            ComboFiltersSheet()
                .psyCardsSheetPresentation(detents: [.medium, .large])
        }
        .floatingCard(item: $selectedSubstance, zoomNamespace: deckZoom, sourceID: presentedSourceID, orderedKeys: columns.map(\.key))
        .onChange(of: selectedSubstance) { _, substance in
            guard substance == nil, pulledID != nil else { return }
            pullTask?.cancel()
            pullTask = Task { @MainActor in
                try? await Task.sleep(for: .milliseconds(reduceMotion ? 0 : 340))
                guard !Task.isCancelled else { return }
                withAnimation(reduceMotion ? nil : .spring(response: 0.34, dampingFraction: 0.58)) {
                    pulledID = nil
                }
            }
        }
        .onDisappear {
            pullTask?.cancel()
            pullTask = nil
        }
        .sensoryFeedback(.impact(flexibility: .soft, intensity: 0.75), trigger: pulledID) { _, new in new != nil }
        .sensoryFeedback(.impact(flexibility: .rigid, intensity: 0.4), trigger: pulledID) { old, new in old != nil && new == nil }
    }

    // MARK: Top Liquid Glass Control Bar

    private var controlBar: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            GlassEffectContainer(spacing: 8) {
                HStack(spacing: 8) {
                    // Most common / All segmented pill
                    HStack(spacing: 2) {
                        viewModeButton(title: store.t("categoryNav.mostCommon"), selected: prefs.comboMode == .mostCommon) {
                            withAnimation(.snappy) { prefs.selectMostCommon() }
                        }
                        viewModeButton(title: store.t("categoryNav.all"), selected: prefs.comboMode == .all) {
                            withAnimation(.snappy) { prefs.selectAllCombos() }
                        }
                    }
                    .padding(3)
                    .glassEffect(.regular.interactive(), in: .capsule)

                    // + Add substances picker
                    Button {
                        showPicker = true
                    } label: {
                        HStack(spacing: 5) {
                            PhIcon("plus-bold", size: 13)
                            Text("\(columns.count)/\(allColumns.count)")
                                .font(.caption.weight(.heavy).monospacedDigit())
                        }
                        .foregroundStyle(PsyCardsColors.fg)
                        .padding(.horizontal, 12)
                        .frame(minHeight: 38)
                        .contentShape(.capsule)
                    }
                    .buttonStyle(.plain)
                    .glassEffect(.regular.interactive(), in: .capsule)
                    .accessibilityLabel(store.t("comboTable.addSubstances"))
                    .accessibilityIdentifier("combos-add-substances")

                    // Filter / Settings sheet (Medication, Unreviewed, 7 categories)
                    Button {
                        showFilters = true
                    } label: {
                        HStack(spacing: 5) {
                            PhIcon("sliders-horizontal-bold", size: 13)
                            Text(store.t("categoryNav.ariaLabel"))
                                .font(.caption.weight(.bold))
                                .lineLimit(1)
                        }
                        .foregroundStyle(hasActiveFilterOverrides ? PsyCardsColors.unreviewedBadgeFg : PsyCardsColors.fg)
                        .padding(.horizontal, 12)
                        .frame(minHeight: 38)
                        .contentShape(.capsule)
                    }
                    .buttonStyle(.plain)
                    .glassEffect(
                        hasActiveFilterOverrides ? .regular.tint(PsyCardsColors.caution.opacity(0.22)).interactive() : .regular.interactive(),
                        in: .capsule
                    )
                    .accessibilityIdentifier("combos-filters")

                    if let onOpenSearch {
                        Button(action: onOpenSearch) {
                            Image(systemName: "magnifyingglass")
                                .font(.subheadline.weight(.bold))
                                .foregroundStyle(PsyCardsColors.fg)
                                .frame(width: 38, height: 38)
                                .contentShape(.circle)
                        }
                        .buttonStyle(.plain)
                        .glassEffect(.regular.interactive(), in: .circle)
                        .accessibilityLabel(store.t("comboTable.searchAriaLabel"))
                        .accessibilityIdentifier("combos-search")
                    }
                }
            }
        }
    }

    private var hasActiveFilterOverrides: Bool {
        prefs.showMedication || (features.isEnabled(.unreviewedContent) && !prefs.showUnreviewed) || !prefs.hiddenComboGroups.isEmpty
    }

    private func viewModeButton(title: String, selected: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title)
                .font(.caption.weight(.bold))
                .foregroundStyle(selected ? PsyCardsColors.ink : PsyCardsColors.fg)
                .padding(.horizontal, 11)
                .frame(minHeight: 32)
                .background(selected ? PsyCardsColors.fg : .clear, in: .capsule)
                .contentShape(.capsule)
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? [.isSelected] : [])
    }

    private var emptyMatrixState: some View {
        ContentUnavailableView {
            Label(store.t("comboTable.ariaLabel"), systemImage: "square.grid.3x3")
        } description: {
            Text(store.t("comboTable.addSubstances"))
        } actions: {
            Button(store.t("categoryNav.mostCommon")) {
                prefs.selectMostCommon()
            }
            .buttonStyle(.glassProminent)
            Button(store.t("comboTable.addSubstances")) {
                showPicker = true
            }
            .buttonStyle(.glass)
        }
    }

    // MARK: Headers

    private var headerBackground: some View {
        Rectangle().fill(PsyCardsColors.ink)
    }

    private var cornerSearchCell: some View {
        ZStack {
            headerBackground
            if let onOpenSearch {
                Button(action: onOpenSearch) {
                    VStack(spacing: 2) {
                        Image(systemName: "magnifyingglass")
                            .font(.caption.weight(.bold))
                        Text(store.t("comboTable.search"))
                            .font(.system(size: 10, weight: .bold))
                            .lineLimit(1)
                            .minimumScaleFactor(0.8)
                    }
                    .foregroundStyle(PsyCardsColors.fgMute)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .padding(.horizontal, 8)
                    .background(PsyCardsColors.ink2, in: .rect(cornerRadius: 8, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: 8, style: .continuous).strokeBorder(PsyCardsColors.tileEdge))
                    .padding(4)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(store.t("comboTable.searchAriaLabel"))
            }
        }
    }

    private var columnHeaders: some View {
        HStack(spacing: 0) {
            ForEach(columns) { column in
                headerButton(column, axis: .column, slot: CGSize(width: cellSize.width, height: columnHeaderHeight)) {
                    let isOneWord = !column.label.contains(where: { $0 == " " || $0 == "-" || $0 == "/" })
                    Text(column.label)
                        .font(.system(size: 10, weight: .heavy))
                        .lineLimit(isOneWord ? 1 : 2)
                        .minimumScaleFactor(isOneWord ? 0.6 : 0.8)
                        .allowsTightening(true)
                        .multilineTextAlignment(.center)
                        .padding(.horizontal, 3)
                }
            }
            addTailButton(width: addTailSize, height: columnHeaderHeight)
        }
        .background(headerBackground)
    }

    private var rowHeaders: some View {
        VStack(spacing: 0) {
            ForEach(columns) { row in
                headerButton(row, axis: .row, slot: CGSize(width: rowHeaderWidth, height: cellSize.height)) {
                    // Hiding a substance is in the header's context menu.
                    Text(row.label)
                        .font(.caption.weight(.heavy))
                        // A single word shrinks rather than being hyphenated.
                        .lineLimit(row.label.contains(" ") ? 2 : 1)
                        .minimumScaleFactor(0.7)
                        .multilineTextAlignment(.leading)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.leading, 7)
                        .padding(.trailing, 5)
                }
            }
            addTailButton(width: rowHeaderWidth, height: addTailSize)
        }
        .background(headerBackground)
    }

    private func addTailButton(width: CGFloat, height: CGFloat) -> some View {
        Button {
            showPicker = true
        } label: {
            PhIcon("plus-bold", size: 15)
                .foregroundStyle(PsyCardsColors.fgMute)
                .frame(width: width - 6, height: height - 6)
                .background(PsyCardsColors.ink2, in: .rect(cornerRadius: 8, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: 8, style: .continuous)
                        .strokeBorder(PsyCardsColors.tileEdge, style: StrokeStyle(lineWidth: 1, dash: [4, 3]))
                )
        }
        .buttonStyle(.plain)
        .frame(width: width, height: height)
        .accessibilityLabel(store.t("comboTable.addSubstances"))
    }

    private func headerButton<HeaderLabel: View>(
        _ column: ComboColumn,
        axis: StackAxis,
        slot: CGSize,
        @ViewBuilder label: () -> HeaderLabel
    ) -> some View {
        let id = "\(axis == .row ? "row" : "col")-\(column.key)"
        let moleculeAsset = store.substance(key: column.key)?.molecule?.assetName
        return Button {
            pull(column, id: id)
        } label: {
            StackCard(
                axis: axis,
                group: column.group,
                moleculeAsset: moleculeAsset,
                isUnreviewed: column.isUnreviewed,
                slot: slot,
                extends: column.key != columns.last?.key,
                pulled: pulledID == id,
                zoomID: id,
                zoomNamespace: deckZoom,
                label: label
            )
        }
        .buttonStyle(StackPressStyle())
        .contextMenu {
            Button {
                pull(column, id: id)
            } label: {
                Label(store.t("search.substanceCard"), systemImage: "rectangle.portrait")
            }
            if columns.count > 2 {
                Button(role: .destructive) {
                    withAnimation(.snappy) {
                        prefs.hideComboSubstance(column.key, allColumns: allColumns)
                    }
                } label: {
                    Label(store.t("comboTable.hideSubstance", ["label": column.label]), systemImage: "eye.slash")
                }
            }
        }
        .zIndex(pulledID == id ? 1 : 0)
        .accessibilityLabel(column.isUnreviewed ? "\(column.label), \(store.t("review.badgeShort"))" : column.label)
        .accessibilityHint(store.t("search.substanceCard"))
    }

    private func pull(_ column: ComboColumn, id: String) {
        guard selectedSubstance == nil, let substance = store.substance(key: column.key) else { return }
        presentedSourceID = id
        withAnimation(reduceMotion ? nil : .spring(response: 0.22, dampingFraction: 0.72)) {
            pulledID = id
        }
        pullTask?.cancel()
        pullTask = Task { @MainActor in
            try? await Task.sleep(for: .milliseconds(reduceMotion ? 0 : 140))
            guard !Task.isCancelled else { return }
            selectedSubstance = substance
        }
    }

    // MARK: Trailing Vertical Legend Rail (web legend-rail.css)

    private struct LegendRail: View {
        @Environment(DataPackStore.self) private var store
        @Environment(\.features) private var features
        let legend: [StatusDefinition]
        @State private var activeItem: StatusDefinition?
        @State private var showUnreviewed = false

        var body: some View {
            VStack(spacing: 6) {
                Spacer(minLength: 0)
                ForEach(legend) { item in
                    let color = PsyCardsColors.status(item.statusKey)
                    Button {
                        activeItem = item
                    } label: {
                        StatusIcon(name: item.icon, size: 20)
                            .foregroundStyle(color)
                            .frame(width: 34, height: 34)
                            .background(
                                activeItem?.id == item.id ? color.opacity(0.18) : .clear,
                                in: .rect(cornerRadius: 8, style: .continuous)
                            )
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(item.label)
                    .popover(
                        isPresented: Binding(
                            get: { activeItem?.id == item.id },
                            set: { if !$0 && activeItem?.id == item.id { activeItem = nil } }
                        ),
                        arrowEdge: .trailing
                    ) {
                        VStack(alignment: .leading, spacing: 6) {
                            HStack(spacing: 8) {
                                StatusIcon(name: item.icon, size: 18)
                                    .foregroundStyle(color)
                                Text(item.label)
                                    .font(.subheadline.weight(.heavy))
                                    .foregroundStyle(PsyCardsColors.fg)
                            }
                            Text(item.definition)
                                .font(.caption)
                                .foregroundStyle(PsyCardsColors.inkSoft)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                        .padding(14)
                        .frame(width: 240, alignment: .leading)
                        .presentationCompactAdaptation(.popover)
                    }
                }

                // 7th Legend item: Not yet peer-reviewed
                if features.isEnabled(.unreviewedContent) {
                    Button {
                        showUnreviewed = true
                    } label: {
                        ZStack {
                            RoundedRectangle(cornerRadius: 5, style: .continuous)
                                .fill(PsyCardsColors.unreviewedBadgeBg)
                            HatchPattern(color: PsyCardsColors.unreviewedBadgeFg.opacity(0.14), spacing: 5, lineWidth: 1, reverse: true)
                                .clipShape(.rect(cornerRadius: 5, style: .continuous))
                            PhIcon("flask-fill", size: 12)
                                .foregroundStyle(PsyCardsColors.unreviewedBadgeFg)
                        }
                        .frame(width: 24, height: 24)
                        .overlay(
                            RoundedRectangle(cornerRadius: 5, style: .continuous)
                                .strokeBorder(PsyCardsColors.unreviewedBadgeBorder, style: StrokeStyle(lineWidth: 1.5, dash: [3, 2]))
                        )
                        .frame(width: 34, height: 34)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(store.t("review.legendLabel"))
                    .popover(isPresented: $showUnreviewed, arrowEdge: .trailing) {
                        VStack(alignment: .leading, spacing: 6) {
                            HStack(spacing: 6) {
                                PhIcon("flask-fill", size: 14)
                                    .foregroundStyle(PsyCardsColors.unreviewedBadgeFg)
                                Text(store.t("review.legendLabel"))
                                    .font(.subheadline.weight(.heavy))
                                    .foregroundStyle(PsyCardsColors.unreviewedBadgeFg)
                            }
                            Text(store.t("review.legendDefinition"))
                                .font(.caption)
                                .foregroundStyle(PsyCardsColors.inkSoft)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                        .padding(14)
                        .frame(width: 240, alignment: .leading)
                        .presentationCompactAdaptation(.popover)
                    }
                }
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 5)
            .frame(width: 44)
            .background(PsyCardsColors.ink)
            .overlay(alignment: .leading) {
                Rectangle()
                    .fill(PsyCardsColors.fg.opacity(0.1))
                    .frame(width: 1)
            }
        }
    }
}

// MARK: - Overlapping Framed Skeleton Header Card (web ComboTable.astro)

private extension View {
    /// Keeps a header in place while the grid scrolls. Done by the renderer:
    /// storing the offset in state would rebuild the whole screen each frame.
    func pinnedToScrollView(_ axes: Axis.Set) -> some View {
        visualEffect { content, proxy in
            let visible = proxy.bounds(of: .scrollView) ?? .zero
            return content.offset(
                x: axes.contains(.horizontal) ? visible.minX : 0,
                y: axes.contains(.vertical) ? visible.minY : 0
            )
        }
    }
}

private enum StackAxis { case row, column }

private struct StackCard<Label: View>: View {
    let axis: StackAxis
    let group: String
    let moleculeAsset: String?
    let isUnreviewed: Bool
    let slot: CGSize
    let extends: Bool
    let pulled: Bool
    let zoomID: String
    let zoomNamespace: Namespace.ID
    @ViewBuilder let label: Label

    private let radius: CGFloat = 9
    private let framePad: CGFloat = 2
    private let columnHeadroom: CGFloat = 5
    /// Between a header card and the first cells.
    private let tableGap: CGFloat = 2
    /// How far cards run on behind the table: more than they ever lift, so
    /// their far corners never show.
    private let tuck: CGFloat = 14

    private var overlap: CGFloat {
        guard extends else { return 0 }
        return axis == .row ? (slot.height * 0.45).rounded() : (slot.width * 0.36).rounded()
    }

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: radius, style: .continuous)
        // Rows run behind the table's left edge, columns behind its top edge. The
        // last card of each also runs behind the edge at the far end of the table.
        let behindRight = axis == .row || !extends
        let behindBottom = axis == .column || !extends
        let innerRadius = radius - framePad
        let innerShape = UnevenRoundedRectangle(
            topLeadingRadius: innerRadius,
            bottomLeadingRadius: behindBottom ? 0 : innerRadius,
            bottomTrailingRadius: behindRight || behindBottom ? 0 : innerRadius,
            topTrailingRadius: behindRight ? 0 : innerRadius,
            style: .continuous
        )
        let visible = CGSize(
            width: slot.width - (behindRight ? tableGap : 0),
            height: slot.height - (axis == .column ? columnHeadroom : 0) - (behindBottom ? tableGap : 0)
        )
        let hiddenRight = behindRight ? tuck : 0
        let hiddenBottom = behindBottom ? tuck : 0
        let bandHeight = max(24, (visible.height * 0.56).rounded())

        VStack(spacing: 0) {
            ZStack(alignment: .trailing) {
                if let moleculeAsset {
                    Image(moleculeAsset)
                        .renderingMode(.template)
                        .resizable()
                        .scaledToFit()
                        .foregroundStyle(.white.opacity(0.24))
                        .frame(width: 22, height: 22)
                        .shadow(color: .white.opacity(0.5), radius: 2)
                        .padding(.trailing, axis == .column ? 4 : 6)
                        .allowsHitTesting(false)
                }
                label
                    .foregroundStyle(.white)
                    .shadow(color: .black.opacity(0.24), radius: 1.5, y: 1)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
            .frame(height: bandHeight)
            .padding(.trailing, hiddenRight)

            // Monochrome collapsed card skeleton sheet
            VStack(alignment: .leading, spacing: 3) {
                HStack(spacing: 3) {
                    Capsule()
                        .fill(PsyCardsColors.fg.opacity(0.14))
                        .frame(width: 14, height: 3.5)
                    Capsule()
                        .fill(PsyCardsColors.fg.opacity(0.08))
                        .frame(maxWidth: .infinity)
                        .frame(height: 3)
                }
                HStack(spacing: 3) {
                    RoundedRectangle(cornerRadius: 2, style: .continuous)
                        .fill(PsyCardsColors.fg.opacity(0.07))
                    RoundedRectangle(cornerRadius: 2, style: .continuous)
                        .fill(PsyCardsColors.fg.opacity(0.05))
                        .frame(width: visible.width * 0.32)
                }
                .frame(maxHeight: .infinity)
            }
            .padding(.leading, 5)
            .padding(.trailing, 5 + hiddenRight)
            .padding(.top, 4)
            .padding(.bottom, 4 + hiddenBottom)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(PsyCardsColors.ink2)
            .clipShape(innerShape)
            .padding(.leading, framePad)
            .padding(.trailing, behindRight ? 0 : framePad)
            .padding(.bottom, behindBottom ? 0 : framePad)
        }
        .frame(width: visible.width + hiddenRight, height: visible.height + hiddenBottom)
        .padding(.bottom, behindBottom ? 0 : overlap)
        .padding(.trailing, axis == .column ? overlap : 0)
        .background(PsyCardsColors.frameGradient(group, side: .front, unreviewed: isUnreviewed))
        .overlay {
            if isUnreviewed {
                shape.strokeBorder(
                    PsyCardsColors.unreviewedBadgeBorder,
                    style: StrokeStyle(lineWidth: 1, dash: [3, 2])
                )
            } else {
                shape.strokeBorder(
                    PsyCardsColors.frameHue(group).mix(with: .white, by: 0.18, in: .perceptual),
                    lineWidth: 1
                )
            }
        }
        .clipShape(shape)
        .matchedTransitionSource(id: zoomID, in: zoomNamespace) { source in
            source.clipShape(shape)
        }
        .shadow(
            color: .black.opacity(pulled ? 0.6 : 0.45),
            radius: pulled ? 8 : 3,
            x: axis == .column ? -2 : 0,
            y: axis == .row ? -2 : (pulled ? 5 : 0)
        )
        .offset(
            x: (axis == .column && pulled) ? -4 : 0,
            y: (axis == .column ? columnHeadroom : 0) + (pulled ? -7 : 0)
        )
        .frame(width: slot.width, height: slot.height, alignment: .topLeading)
        // The table's edge shades the card that runs behind it.
        .overlay(alignment: .trailing) {
            if behindRight {
                edgeShade(from: .leading, to: .trailing)
                    .frame(width: 8)
                    .padding(.trailing, tableGap)
            }
        }
        .overlay(alignment: .bottom) {
            if behindBottom {
                edgeShade(from: .top, to: .bottom)
                    .frame(height: 8)
                    .padding(.bottom, tableGap)
            }
        }
        .clipShape(TableEdge(right: behindRight ? tableGap : nil, bottom: behindBottom ? tableGap : nil))
        .contentShape(.rect)
    }

    private func edgeShade(from start: UnitPoint, to end: UnitPoint) -> some View {
        LinearGradient(colors: [.clear, .black.opacity(0.38)], startPoint: start, endPoint: end)
            .allowsHitTesting(false)
    }
}

/// Cuts a header card off where the table starts, `right` or `bottom` points
/// inside its slot, leaving its other sides free to lift and overlap.
private struct TableEdge: Shape {
    let right: CGFloat?
    let bottom: CGFloat?

    func path(in rect: CGRect) -> Path {
        let free: CGFloat = 200
        let minX = rect.minX - free
        let minY = rect.minY - free
        let maxX = right.map { rect.maxX - $0 } ?? rect.maxX + free
        let maxY = bottom.map { rect.maxY - $0 } ?? rect.maxY + free
        return Path(CGRect(x: minX, y: minY, width: maxX - minX, height: maxY - minY))
    }
}

private struct StackPressStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .offset(y: configuration.isPressed ? -4 : 0)
            .animation(.spring(response: 0.2, dampingFraction: 0.7), value: configuration.isPressed)
    }
}

// MARK: - Matrix Grid Cells

private struct ComboGrid: View, Equatable {
    @Environment(DataPackStore.self) private var store
    let columns: [ComboColumn]
    let cellSize: CGSize
    let onSelect: (ComboColumn, ComboColumn) -> Void

    nonisolated static func == (lhs: ComboGrid, rhs: ComboGrid) -> Bool {
        lhs.columns == rhs.columns && lhs.cellSize == rhs.cellSize
    }

    var body: some View {
        LazyVStack(alignment: .leading, spacing: 0) {
            ForEach(columns) { row in
                HStack(spacing: 0) {
                    ForEach(columns) { col in
                        cellView(row: row, col: col)
                    }
                }
            }
        }
        .frame(alignment: .topLeading)
    }

    @ViewBuilder
    private func cellView(row: ComboColumn, col: ComboColumn) -> some View {
        let inner = CGSize(width: cellSize.width - 4, height: cellSize.height - 4)
        let shape = RoundedRectangle(cornerRadius: 7, style: .continuous)
        if row.key == col.key {
            ZStack {
                shape.fill(PsyCardsColors.fg.opacity(0.04))
                if let asset = store.substance(key: row.key)?.molecule?.assetName {
                    Image(asset)
                        .renderingMode(.template)
                        .resizable()
                        .scaledToFit()
                        .foregroundStyle(PsyCardsColors.fg.opacity(0.28))
                        .padding(inner.height * 0.12)
                }
            }
            .frame(width: inner.width, height: inner.height)
            .padding(2)
            .accessibilityHidden(true)
        } else if let cell = store.interaction(a: row.key, b: col.key) {
            let unreviewed = cell.isUnreviewed || row.isUnreviewed || col.isUnreviewed
            let color = PsyCardsColors.status(cell.statusKey)
            Button {
                onSelect(row, col)
            } label: {
                // Dark cells with a coloured outline and icon (web `.combo-cell`):
                // the icon carries the meaning, so it gets the contrast.
                ZStack {
                    shape.fill(PsyCardsColors.ink2)
                    shape.fill(color.opacity(0.12))
                    if unreviewed {
                        HatchPattern(color: color.opacity(0.14), spacing: 6, lineWidth: 1, reverse: true)
                            .clipShape(shape)
                    }
                    StatusIcon(name: cell.icon, size: min(26, inner.height * 0.52))
                        .foregroundStyle(color)
                }
                .frame(width: inner.width, height: inner.height)
                .overlay {
                    shape.strokeBorder(
                        color.opacity(unreviewed ? 0.7 : 0.6),
                        style: StrokeStyle(lineWidth: 1, dash: unreviewed ? [3, 2] : [])
                    )
                }
                .opacity(unreviewed ? PsyCardsColors.unreviewedCellOpacity : 1)
                .padding(2)
                .contentShape(.rect)
            }
            .buttonStyle(.plain)
            .accessibilityLabel(unreviewed ? "\(row.label) + \(col.label): \(cell.label), \(store.t("review.badgeShort"))" : "\(row.label) + \(col.label): \(cell.label)")
        } else {
            shape
                .stroke(PsyCardsColors.ink3, lineWidth: 1)
                .frame(width: inner.width, height: inner.height)
                .padding(2)
        }
    }
}

// MARK: - `+` Custom Substance Picker Sheet (web `combo-picker.ts`)

struct ComboSubstancePickerSheet: View {
    @Environment(DataPackStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    let allColumns: [ComboColumn]
    let onApply: (Set<String>) -> Void

    @State private var selected: Set<String>
    @State private var query = ""

    init(allColumns: [ComboColumn], initialSelected: Set<String>, onApply: @escaping (Set<String>) -> Void) {
        self.allColumns = allColumns
        self.onApply = onApply
        _selected = State(initialValue: initialSelected)
    }

    private var filteredColumns: [ComboColumn] {
        let trimmed = query.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        let matches: [ComboColumn]
        if trimmed.isEmpty {
            matches = allColumns
        } else {
            matches = allColumns.filter { col in
                if col.label.lowercased().contains(trimmed) || col.key.lowercased().contains(trimmed) {
                    return true
                }
                if let sub = store.substance(key: col.key) {
                    return sub.aliases.contains { $0.lowercased().contains(trimmed) }
                }
                return false
            }
        }
        // Unchecked substances sorted first (matches web `combo-picker.ts`).
        return matches.sorted { lhs, rhs in
            let lChecked = selected.contains(lhs.key)
            let rChecked = selected.contains(rhs.key)
            if lChecked != rChecked { return !lChecked }
            return lhs.label.localizedStandardCompare(rhs.label) == .orderedAscending
        }
    }

    var body: some View {
        NavigationStack {
            List {
                Section {
                    Toggle(isOn: Binding(
                        get: { selected.count == allColumns.count },
                        set: { all in
                            selected = all ? Set(allColumns.map(\.key)) : Set(allColumns.filter(\.isCommon).map(\.key))
                        }
                    )) {
                        HStack {
                            Text(store.t("comboTable.pickerAll"))
                                .font(.subheadline.weight(.bold))
                            Spacer()
                            Text("\(selected.count) / \(allColumns.count)")
                                .font(.caption.monospacedDigit())
                                .foregroundStyle(PsyCardsColors.fgMute)
                        }
                    }
                }

                Section {
                    ForEach(filteredColumns) { col in
                        let isOn = selected.contains(col.key)
                        Button {
                            if isOn {
                                selected.remove(col.key)
                            } else {
                                selected.insert(col.key)
                            }
                        } label: {
                            HStack(spacing: 10) {
                                Circle()
                                    .fill(PsyCardsColors.group(col.group))
                                    .frame(width: 10, height: 10)
                                Text(col.label)
                                    .font(.subheadline.weight(.semibold))
                                    .foregroundStyle(PsyCardsColors.fg)
                                if col.isUnreviewed {
                                    UnreviewedBadge(compact: true)
                                }
                                Spacer()
                                Image(systemName: isOn ? "checkmark.circle.fill" : "circle")
                                    .foregroundStyle(isOn ? PsyCardsColors.fg : PsyCardsColors.fgMute)
                            }
                            .frame(minHeight: 36)
                            .contentShape(.rect)
                        }
                        .buttonStyle(.plain)
                        .accessibilityAddTraits(isOn ? [.isSelected] : [])
                    }
                }
            }
            .scrollContentBackground(.hidden)
            .searchable(text: $query, prompt: store.t("comboTable.pickerPlaceholder"))
            .navigationTitle(store.t("comboTable.addSubstances"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button(store.t("comboTable.pickerDone")) {
                        onApply(selected)
                        dismiss()
                    }
                    .fontWeight(.bold)
                }
            }
        }
    }
}

// MARK: - Combos Filters Sheet (`CategoryNav.astro` parity)

private struct ComboFiltersSheet: View {
    @Environment(DataPackStore.self) private var store
    @Environment(AppPreferencesStore.self) private var prefs
    @Environment(\.features) private var features
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            List {
                Section(store.t("categoryNav.view")) {
                    Toggle(isOn: Binding(get: { prefs.showMedication }, set: { prefs.showMedication = $0 })) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(store.t("categoryNav.medication"))
                                .font(.subheadline.weight(.semibold))
                            Text(store.t("categoryNav.medicationTitle"))
                                .font(.caption)
                                .foregroundStyle(PsyCardsColors.fgMute)
                        }
                    }

                    if features.isEnabled(.unreviewedContent) {
                        Toggle(isOn: Binding(get: { prefs.showUnreviewed }, set: { prefs.showUnreviewed = $0 })) {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(store.t("categoryNav.unreviewed"))
                                    .font(.subheadline.weight(.semibold))
                                Text(store.t("categoryNav.unreviewedTitle"))
                                    .font(.caption)
                                    .foregroundStyle(PsyCardsColors.fgMute)
                            }
                        }
                    }
                }

                Section(store.t("categoryNav.ariaLabel")) {
                    ForEach(store.visibleGroups, id: \.self) { group in
                        let visible = !prefs.hiddenComboGroups.contains(group)
                        let summaryKey = "groupSummaries.\(group)"
                        let summary = store.t(summaryKey)
                        Button {
                            prefs.toggleComboGroup(group)
                        } label: {
                            HStack(alignment: .top, spacing: 10) {
                                Capsule()
                                    .fill(PsyCardsColors.group(group))
                                    .frame(width: 4, height: 34)
                                VStack(alignment: .leading, spacing: 3) {
                                    Text(store.groupLabel(group))
                                        .font(.subheadline.weight(.bold))
                                        .foregroundStyle(visible ? PsyCardsColors.fg : PsyCardsColors.fgMute)
                                    if summary != summaryKey {
                                        Text(summary)
                                            .font(.caption)
                                            .foregroundStyle(PsyCardsColors.fgMute)
                                            .lineLimit(2)
                                    }
                                }
                                Spacer(minLength: 8)
                                PhIcon(visible ? "eye-bold" : "eye-slash-bold", size: 16)
                                    .foregroundStyle(visible ? PsyCardsColors.fg : PsyCardsColors.fgMute)
                            }
                            .frame(minHeight: 44)
                            .contentShape(.rect)
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel(store.t("categoryNav.toggleGroup", ["group": store.groupLabel(group)]))
                        .accessibilityValue(visible ? "On" : "Off")
                    }
                }
            }
            .scrollContentBackground(.hidden)
            .navigationTitle(store.t("categoryNav.ariaLabel"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button(role: .close) { dismiss() }
                }
            }
        }
    }
}

// MARK: - Combo Pair Detail Sheet (web `ComboCard.astro` parity)

struct ComboPairSheet: View {
    @Environment(DataPackStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    let pair: ComboPair
    var onSelectSubstance: ((String) -> Void)? = nil

    private var subA: Substance? { store.substance(key: pair.a) }
    private var subB: Substance? { store.substance(key: pair.b) }
    private var isUnreviewed: Bool {
        pair.isUnreviewed || (subA?.isUnreviewed ?? false) || (subB?.isUnreviewed ?? false)
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: PsyCardsSpacing.l) {
                    // Partner chips
                    FlowLayout(spacing: 8, lineSpacing: 8) {
                        substanceChip(key: pair.a, substance: subA)
                        Image(systemName: "plus")
                            .font(.subheadline.weight(.bold))
                            .foregroundStyle(PsyCardsColors.fgMute)
                            .frame(height: 36)
                        substanceChip(key: pair.b, substance: subB)
                    }

                    // Status banner
                    HStack(spacing: 10) {
                        StatusIcon(name: pair.icon, size: 24)
                        Text(pair.label)
                            .font(.title3.bold())
                    }
                    .foregroundStyle(PsyCardsColors.status(pair.statusKey))
                    .padding(.horizontal, 14)
                    .padding(.vertical, 10)
                    .background(
                        LinearGradient(
                            colors: [
                                PsyCardsColors.status(pair.statusKey).opacity(0.24),
                                PsyCardsColors.status(pair.statusKey).opacity(0.08),
                            ],
                            startPoint: .topLeading,
                            endPoint: .bottomTrailing
                        ),
                        in: .rect(cornerRadius: PsyCardsRadius.m)
                    )

                    // Wikipedia combo slang pills if present
                    if let slang = pair.slang, !slang.isEmpty {
                        FlowLayout(spacing: 6, lineSpacing: 6) {
                            ForEach(slang, id: \.self) { term in
                                Text(term)
                                    .font(.caption.weight(.bold))
                                    .foregroundStyle(PsyCardsColors.fg)
                                    .padding(.horizontal, 10)
                                    .padding(.vertical, 5)
                                    .background(PsyCardsColors.fg.opacity(0.08), in: .capsule)
                                    .overlay(Capsule().strokeBorder(PsyCardsColors.tileEdge))
                            }
                        }
                    }

                    // Unreviewed banner
                    if isUnreviewed {
                        UnreviewedBanner(
                            variant: .combo,
                            verificationStatus: pair.verificationStatus,
                            lastUpdated: pair.lastUpdated
                        )
                    }

                    Text(pair.definition)
                        .font(.body)
                        .foregroundStyle(PsyCardsColors.fg)
                        .fixedSize(horizontal: false, vertical: true)

                    if let note = pair.note, !note.isEmpty {
                        CardTile {
                            Text(store.t("comboCard.noteOnPair"))
                                .font(.caption.weight(.heavy))
                                .tracking(1.0)
                                .textCase(.uppercase)
                                .foregroundStyle(PsyCardsColors.fgMute)
                            Text(note)
                                .font(.subheadline)
                                .foregroundStyle(PsyCardsColors.inkSoft)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                    }

                    if !pair.sources.isEmpty {
                        VStack(alignment: .leading, spacing: 8) {
                            Text(store.t("comboCard.sources"))
                                .font(.caption.weight(.heavy))
                                .tracking(1.0)
                                .textCase(.uppercase)
                                .foregroundStyle(PsyCardsColors.fgMute)
                            ForEach(Array(pair.sources.enumerated()), id: \.offset) { _, source in
                                Link(destination: URL(string: source.url) ?? URL(string: "https://tripsit.me")!) {
                                    VStack(alignment: .leading, spacing: 2) {
                                        HStack(spacing: 4) {
                                            Text(source.title)
                                                .font(.subheadline.weight(.semibold))
                                                .multilineTextAlignment(.leading)
                                            PhIcon("arrow-up-right-bold", size: 10)
                                                .opacity(0.6)
                                        }
                                        Text(source.author)
                                            .font(.caption)
                                            .foregroundStyle(PsyCardsColors.fgMute)
                                    }
                                }
                            }
                        }
                    }

                    // About A / About B quick links
                    if subA != nil || subB != nil {
                        FlowLayout(spacing: 8, lineSpacing: 8) {
                            if let subA {
                                aboutButton(subA)
                            }
                            if let subB {
                                aboutButton(subB)
                            }
                        }
                    }

                    ContributeFooter(isExtension: pair.isExtension || isUnreviewed)
                }
                .padding(18)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(PsyCardsColors.ink2)
                .clipShape(.rect(cornerRadius: 19, style: .continuous))
                .padding(.top, 6)
                .padding(.horizontal, 1.5)
                .padding(.bottom, 1.5)
                .background(PsyCardsColors.narrowFrameGradient(PsyCardsColors.status(pair.statusKey), unreviewed: isUnreviewed))
                .clipShape(.rect(cornerRadius: 20, style: .continuous))
                .overlay {
                    if isUnreviewed {
                        RoundedRectangle(cornerRadius: 20, style: .continuous)
                            .strokeBorder(PsyCardsColors.unreviewedBadgeBorder, style: StrokeStyle(lineWidth: 1.25, dash: [6, 4]))
                    } else {
                        RoundedRectangle(cornerRadius: 20, style: .continuous)
                            .strokeBorder(PsyCardsColors.status(pair.statusKey).mix(with: .white, by: 0.14, in: .perceptual).opacity(0.55), lineWidth: 1)
                    }
                }
                .padding(12)
            }
            .background(alignment: .topTrailing) {
                dualMoleculeWatermark
            }
            .navigationTitle(store.t("landing.navCombos"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button(role: .close) { dismiss() }
                        .accessibilityLabel(store.t("layout.close"))
                }
            }
        }
    }

    private var dualMoleculeWatermark: some View {
        HStack(spacing: -24) {
            if let assetA = subA?.molecule?.assetName {
                Image(assetA)
                    .renderingMode(.template)
                    .resizable()
                    .scaledToFit()
                    .foregroundStyle(PsyCardsColors.fg.opacity(0.06))
                    .frame(width: 110, height: 110)
            }
            if let assetB = subB?.molecule?.assetName {
                Image(assetB)
                    .renderingMode(.template)
                    .resizable()
                    .scaledToFit()
                    .foregroundStyle(PsyCardsColors.fg.opacity(0.06))
                    .frame(width: 110, height: 110)
            }
        }
        .padding(.trailing, 8)
        .padding(.top, 8)
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }

    @ViewBuilder
    private func aboutButton(_ substance: Substance) -> some View {
        if let onSelectSubstance {
            Button {
                onSelectSubstance(substance.key)
            } label: {
                Text(store.t("comboCard.about", ["label": substance.label]))
                    .font(.footnote.weight(.bold))
                    .padding(.horizontal, 12)
                    .frame(minHeight: 38)
            }
            .buttonStyle(.glass)
        } else {
            NavigationLink {
                SubstanceDetailView(substance: substance)
            } label: {
                Text(store.t("comboCard.about", ["label": substance.label]))
                    .font(.footnote.weight(.bold))
                    .padding(.horizontal, 12)
                    .frame(minHeight: 38)
            }
            .buttonStyle(.glass)
        }
    }

    @ViewBuilder
    private func substanceChip(key: String, substance: Substance?) -> some View {
        if let substance {
            if let onSelectSubstance {
                Button {
                    onSelectSubstance(substance.key)
                } label: {
                    chipLabel(
                        substance.prettyName,
                        color: PsyCardsColors.group(substance.group),
                        symbol: PsyCardsColors.groupSymbol(substance.group),
                        isLink: true,
                        isUnreviewed: substance.isUnreviewed
                    )
                }
                .buttonStyle(.plain)
            } else {
                NavigationLink {
                    SubstanceDetailView(substance: substance)
                } label: {
                    chipLabel(
                        substance.prettyName,
                        color: PsyCardsColors.group(substance.group),
                        symbol: PsyCardsColors.groupSymbol(substance.group),
                        isLink: true,
                        isUnreviewed: substance.isUnreviewed
                    )
                }
                .buttonStyle(.plain)
            }
        } else {
            chipLabel(key, color: PsyCardsColors.fgMute, symbol: nil, isLink: false, isUnreviewed: false)
        }
    }

    private func chipLabel(_ title: String, color: Color, symbol: String?, isLink: Bool, isUnreviewed: Bool) -> some View {
        HStack(spacing: 6) {
            if let symbol {
                Image(systemName: symbol)
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(color)
            }
            Text(title)
                .font(.subheadline.weight(.bold))
                .foregroundStyle(PsyCardsColors.fg)
            if isLink {
                Image(systemName: "chevron.right")
                    .font(.caption2.weight(.bold))
                    .foregroundStyle(PsyCardsColors.fgMute)
            }
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 8)
        .frame(minHeight: 38)
        .glassEffect(
            isLink ? .regular.tint(color.opacity(isUnreviewed ? 0.1 : 0.2)).interactive() : .regular,
            in: .capsule
        )
        .overlay {
            if isUnreviewed {
                Capsule().strokeBorder(
                    PsyCardsColors.unreviewedBadgeBorder,
                    style: StrokeStyle(lineWidth: 1, dash: [4, 3])
                )
            }
        }
    }
}
