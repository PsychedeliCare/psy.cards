package cards.psy.app.ui.combos

import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.calculateZoom
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.wrapContentSize
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.TextAutoSize
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.IconButton
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.draw.dropShadow
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.Outline
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.painter.Painter
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.zIndex
import cards.psy.app.data.ComboCell
import cards.psy.app.data.ComboColumn
import cards.psy.app.data.ComboPair
import cards.psy.app.data.ComboViewMode
import cards.psy.app.data.StatusDefinition
import cards.psy.app.generated.GeneratedIcons
import cards.psy.app.ui.LocalPack
import cards.psy.app.ui.LocalPrefs
import cards.psy.app.ui.card.DetailSheetFrame
import cards.psy.app.ui.components.CappedFontScale
import cards.psy.app.ui.components.CardTile
import cards.psy.app.ui.components.ContributeFooter
import cards.psy.app.ui.components.HatchPattern
import cards.psy.app.ui.components.MoleculeArt
import cards.psy.app.ui.components.MoleculeWatermark
import cards.psy.app.ui.components.PhIcon
import cards.psy.app.ui.components.StatusIcon
import cards.psy.app.ui.components.UnreviewedBadge
import cards.psy.app.ui.components.UnreviewedBanner
import cards.psy.app.ui.components.UnreviewedBannerVariant
import cards.psy.app.ui.components.dashedBorder
import cards.psy.app.ui.components.linkLine
import cards.psy.app.ui.theme.PsyColors
import cards.psy.app.ui.theme.desaturate
import cards.psy.app.ui.theme.formatSubstanceTitle
import kotlin.math.roundToInt
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

// Wider than tall, so longer substance names fit the column headers.
private const val BaseCellWidth = 64f
private const val BaseCellHeight = 50f
private val RowHeaderWidth = 92.dp
private val ColumnHeaderHeight = 52.dp

/**
 * The combination matrix (web `/combos`):
 * - Opens by default in `Most common` (10 substances), persisted
 * - Compact edge-to-edge control bar (`Most common` | `All`, Search, `+` picker, Filter sheet)
 * - Overlapping stacked row & column headers with a `+` tail card (hiding is in the picker, or a TalkBack action)
 * - Dark cells with coloured outline and icon; desaturated/dashed styling for unreviewed cells & headers + 7th Legend item
 * - Pinch-to-zoom (`0.6x..1.8x`) and synchronized 2D scrolling
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CombosScreen(
    onOpenSubstance: (key: String, orderedKeys: List<String>) -> Unit,
    onOpenCombo: (String, String) -> Unit,
    onOpenSearch: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val pack = LocalPack.current
    val prefs = LocalPrefs.current
    val allColumns = pack.combosPack.columns
    val visibleColumns = remember(
        allColumns,
        prefs.comboViewMode,
        prefs.customComboKeys,
        prefs.showMedication,
        prefs.showUnreviewed,
        prefs.hiddenComboGroups,
    ) {
        prefs.visibleComboColumns(allColumns)
    }
    val cellLookup = remember(pack, visibleColumns) {
        buildMap<Pair<String, String>, MatrixEntry> {
            for (r in visibleColumns) {
                for (c in visibleColumns) {
                    if (r.key != c.key) {
                        pack.interaction(r.key, c.key)?.let {
                            val pair = pack.pair(r.key, c.key)
                            put(r.key to c.key, MatrixEntry(it, pair?.note != null, pair?.sources.orEmpty().isNotEmpty()))
                        }
                    }
                }
            }
        }
    }

    val haptics = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()
    var pulled by rememberSaveable { mutableStateOf<String?>(null) }
    var scale by rememberSaveable { mutableFloatStateOf(1f) }
    var showPicker by remember { mutableStateOf(false) }
    var showFilters by remember { mutableStateOf(false) }
    var activeLegendKey by remember { mutableStateOf<String?>(null) }
    val horizontal = rememberScrollState()
    val statusPainters = buildMap {
        pack.combosPack.legend.map { it.icon }.plus("question").distinct().forEach { icon ->
            GeneratedIcons.byName["status:$icon"]?.let { put(icon, painterResource(it)) }
        }
    }
    val noteGlyph = painterResource(GeneratedIcons.byName.getValue("ph:chat-circle-dots-fill"))
    val sourceGlyph = painterResource(GeneratedIcons.byName.getValue("ph:book-open-text-fill"))
    val cellWidth = (BaseCellWidth * scale).roundToInt().dp
    val cellHeight = (BaseCellHeight * scale).roundToInt().dp

    LaunchedEffect(Unit) {
        if (pulled != null) {
            delay(360)
            pulled = null
            haptics.performHapticFeedback(HapticFeedbackType.SegmentTick)
        }
    }

    fun pull(column: ComboColumn, id: String) {
        if (pulled != null) return
        pulled = id
        haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
        val keys = visibleColumns.map { it.key }
        scope.launch {
            delay(130)
            onOpenSubstance(column.key, keys)
        }
    }

    Column(modifier.fillMaxSize().background(PsyColors.ink)) {
        // Compact top control bar
        CappedFontScale(1.1f) {
            CombosControlBar(
                shownCount = visibleColumns.size,
                totalCount = allColumns.size,
                onOpenSearch = onOpenSearch,
                onOpenPicker = { showPicker = true },
                onOpenFilters = { showFilters = true },
            )
        }

        Row(Modifier.weight(1f).fillMaxWidth()) {
            Box(
                Modifier
                    .weight(1f)
                    .fillMaxSize()
                    .pointerInput(Unit) {
                        awaitEachGesture {
                            awaitFirstDown(requireUnconsumed = false, pass = PointerEventPass.Initial)
                            do {
                                val event = awaitPointerEvent(PointerEventPass.Initial)
                                if (event.changes.count { it.pressed } >= 2) {
                                    val zoom = event.calculateZoom()
                                    if (zoom != 1f) scale = (scale * zoom).coerceIn(0.6f, 1.8f)
                                    event.changes.forEach { it.consume() }
                                }
                            } while (event.changes.any { it.pressed })
                        }
                    },
            ) {
                LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(top = ColumnHeaderHeight)) {
                    itemsIndexed(visibleColumns, key = { _, row -> row.key }, contentType = { _, _ -> "row" }) { index, row ->
                        val id = "row-${row.key}"
                        Row(Modifier.zIndex(if (pulled == id) 1f else 0f)) {
                            // Row header: stays put while its cells scroll sideways
                            StackCard(
                                column = row,
                                moleculeAsset = pack.substance(row.key)?.molecule?.assetName,
                                axis = StackAxis.Row,
                                slotWidth = RowHeaderWidth,
                                slotHeight = cellHeight,
                                extends = index < visibleColumns.lastIndex,
                                pulled = pulled == id,
                                canHide = visibleColumns.size > 2,
                                onHide = { prefs.hideComboSubstance(row.key, allColumns) },
                                onClick = { pull(row, id) },
                                modifier = Modifier.testTag("combo-row-${row.slug}"),
                            ) {
                                val oneWord = row.label.none { it == ' ' || it == '-' || it == '/' }
                                BasicText(
                                    row.label,
                                    style = TextStyle(
                                        fontSize = 12.5.sp,
                                        fontWeight = FontWeight.Black,
                                        color = Color.White,
                                        lineHeight = 13.sp,
                                    ),
                                    maxLines = if (oneWord) 1 else 2,
                                    autoSize = TextAutoSize.StepBased(minFontSize = 8.5.sp, maxFontSize = 12.5.sp, stepSize = 0.5.sp),
                                    modifier = Modifier.fillMaxWidth().padding(horizontal = 7.dp),
                                )
                            }
                            Row(Modifier.horizontalScroll(horizontal)) {
                                visibleColumns.forEach { column ->
                                    MatrixCell(row, column, cellLookup[row.key to column.key], cellWidth, cellHeight, statusPainters, noteGlyph, sourceGlyph) {
                                        onOpenCombo(row.key, column.key)
                                    }
                                }
                                // As wide as the "+" card that ends the column headers, so both scroll equally far.
                                Spacer(Modifier.width(cellWidth))
                            }
                        }
                    }
                    item(key = "add", contentType = "add") {
                        AddAxisCard(
                            width = RowHeaderWidth - 4.dp,
                            height = cellHeight,
                            onClick = { showPicker = true },
                            tag = "combo-add-row",
                        )
                    }
                    item(key = "note", contentType = "note") {
                        CombosFooterNote(Modifier.padding(horizontal = 16.dp).padding(top = 18.dp, bottom = 32.dp))
                    }
                }

                // Column headers: pinned vertically, scroll with cells
                Row(Modifier.fillMaxWidth().height(ColumnHeaderHeight).background(PsyColors.ink)) {
                    // Top-left corner Search button
                    Box(
                        Modifier
                            .width(RowHeaderWidth)
                            .height(ColumnHeaderHeight)
                            .padding(start = 6.dp, end = 8.dp, top = 6.dp, bottom = 4.dp)
                            .clip(RoundedCornerShape(10.dp))
                            .background(PsyColors.ink3)
                            .border(1.dp, PsyColors.tileEdge, RoundedCornerShape(10.dp))
                            .clickable(role = Role.Button, onClick = onOpenSearch)
                            .testTag("combos-corner-search"),
                        contentAlignment = Alignment.Center,
                    ) {
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            PhIcon("magnifying-glass-bold", size = 14.dp, tint = PsyColors.fgMute)
                            CappedFontScale(1f) {
                                Text(pack.t("comboTable.search"), fontSize = 10.sp, lineHeight = 12.sp, fontWeight = FontWeight.Bold, color = PsyColors.fgMute, maxLines = 1)
                            }
                        }
                    }
                    Row(Modifier.horizontalScroll(horizontal)) {
                        visibleColumns.forEachIndexed { index, column ->
                            val id = "col-${column.key}"
                            val oneWord = column.label.none { it == ' ' || it == '-' || it == '/' }
                            val molAsset = pack.substance(column.key)?.molecule?.assetName
                            StackCard(
                                column = column,
                                moleculeAsset = molAsset,
                                axis = StackAxis.Column,
                                slotWidth = cellWidth,
                                slotHeight = ColumnHeaderHeight,
                                extends = index < visibleColumns.lastIndex,
                                pulled = pulled == id,
                                canHide = visibleColumns.size > 2,
                                onHide = { prefs.hideComboSubstance(column.key, allColumns) },
                                onClick = { pull(column, id) },
                                modifier = Modifier.testTag("combo-col-${column.slug}"),
                            ) {
                                BasicText(
                                    column.label,
                                    style = TextStyle(
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.Black,
                                        color = Color.White,
                                        lineHeight = 11.sp,
                                        textAlign = TextAlign.Center,
                                    ),
                                    maxLines = if (oneWord) 1 else 2,
                                    overflow = TextOverflow.Ellipsis,
                                    autoSize = TextAutoSize.StepBased(minFontSize = if (oneWord) 6.5.sp else 8.sp, maxFontSize = 11.sp, stepSize = 0.5.sp),
                                    modifier = Modifier.fillMaxWidth().padding(horizontal = 2.dp),
                                )
                            }
                        }
                        AddAxisCard(
                            width = cellWidth,
                            height = ColumnHeaderHeight - ColumnHeadroom,
                            onClick = { showPicker = true },
                            tag = "combo-add-col",
                            modifier = Modifier.padding(top = ColumnHeadroom),
                        )
                    }
                }

                // Dismiss backdrop when a LegendRail tooltip is open
                if (activeLegendKey != null) {
                    Box(
                        Modifier
                            .fillMaxSize()
                            .clickable(
                                interactionSource = remember { MutableInteractionSource() },
                                indication = null,
                            ) { activeLegendKey = null },
                    )
                    LegendTooltipCard(
                        legend = pack.combosPack.legend,
                        activeKey = activeLegendKey!!,
                        onDismiss = { activeLegendKey = null },
                        modifier = Modifier
                            .align(Alignment.TopEnd)
                            .padding(top = 12.dp, end = 8.dp),
                    )
                }
            }

            // Pinned trailing 44dp vertical LegendRail
            LegendRail(
                legend = pack.combosPack.legend,
                activeKey = activeLegendKey,
                onToggle = { key ->
                    activeLegendKey = if (activeLegendKey == key) null else key
                },
            )
        }
    }

    if (showPicker) {
        ModalBottomSheet(
            onDismissRequest = { showPicker = false },
            sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
            containerColor = PsyColors.ink2,
            contentColor = PsyColors.fg,
            dragHandle = null,
        ) {
            ComboSubstancePickerContent(
                allColumns = allColumns,
                visibleKeys = visibleColumns.map { it.key }.toSet(),
                onClose = { showPicker = false },
            )
        }
    }

    if (showFilters) {
        ModalBottomSheet(
            onDismissRequest = { showFilters = false },
            sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
            containerColor = PsyColors.ink2,
            contentColor = PsyColors.fg,
            dragHandle = null,
        ) {
            CombosFilterSheetContent(onClose = { showFilters = false })
        }
    }
}

@Composable
private fun CombosControlBar(
    shownCount: Int,
    totalCount: Int,
    onOpenSearch: () -> Unit,
    onOpenPicker: () -> Unit,
    onOpenFilters: () -> Unit,
) {
    val pack = LocalPack.current
    val prefs = LocalPrefs.current
    val activeFilterCount = (if (prefs.showMedication) 1 else 0) +
        (if (!prefs.showUnreviewed) 1 else 0) +
        prefs.hiddenComboGroups.size

    Row(
        Modifier
            .fillMaxWidth()
            .padding(horizontal = 12.dp, vertical = 5.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        val isCommon = prefs.comboViewMode == ComboViewMode.common
        val isAll = prefs.comboViewMode == ComboViewMode.all
        Row(
            Modifier
                .background(PsyColors.ink2, CircleShape)
                .border(1.dp, PsyColors.tileEdge, CircleShape)
                .padding(3.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(2.dp),
        ) {
            listOf(
                Triple(isCommon, pack.t("categoryNav.mostCommon"), "combos-mode-common") to { prefs.setComboModeCommon() },
                Triple(isAll, pack.t("categoryNav.all"), "combos-mode-all") to { prefs.setComboModeAll() },
            ).forEach { (meta, action) ->
                val (selected, label, tag) = meta
                Surface(
                    onClick = action,
                    shape = CircleShape,
                    color = if (selected) PsyColors.fg else Color.Transparent,
                    contentColor = if (selected) PsyColors.ink else PsyColors.fgMute,
                    modifier = Modifier.defaultMinSize(minHeight = 28.dp).testTag(tag),
                ) {
                    Box(Modifier.padding(horizontal = 12.dp, vertical = 4.dp), contentAlignment = Alignment.Center) {
                        Text(label, fontSize = 12.sp, fontWeight = FontWeight.Bold, maxLines = 1)
                    }
                }
            }
        }

        Spacer(Modifier.weight(1f))

        Surface(
            onClick = onOpenPicker,
            shape = CircleShape,
            color = PsyColors.ink3,
            contentColor = PsyColors.fg,
            border = BorderStroke(1.dp, PsyColors.tileEdge),
            modifier = Modifier.defaultMinSize(minHeight = 34.dp).testTag("combos-picker-btn"),
        ) {
            Row(Modifier.padding(horizontal = 10.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                PhIcon("plus-bold", size = 12.dp, tint = PsyColors.fg)
                Text("$shownCount/$totalCount", fontSize = 11.5.sp, fontWeight = FontWeight.Black)
            }
        }

        Surface(
            onClick = onOpenFilters,
            shape = CircleShape,
            color = if (activeFilterCount > 0) PsyColors.safe.copy(alpha = 0.2f) else PsyColors.ink3,
            contentColor = PsyColors.fg,
            border = BorderStroke(1.dp, if (activeFilterCount > 0) PsyColors.safe.copy(alpha = 0.5f) else PsyColors.tileEdge),
            modifier = Modifier.defaultMinSize(minHeight = 34.dp).testTag("combos-filters-btn").semantics {
                contentDescription = pack.t("categoryNav.settings")
            },
        ) {
            Row(Modifier.padding(horizontal = 9.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                PhIcon("sliders-horizontal-bold", size = 13.5.dp, tint = PsyColors.fg)
                if (activeFilterCount > 0) {
                    Text("$activeFilterCount", fontSize = 11.5.sp, fontWeight = FontWeight.Black)
                }
            }
        }
    }
}

@Composable
private fun AddAxisCard(width: Dp, height: Dp, onClick: () -> Unit, tag: String, modifier: Modifier = Modifier) {
    val pack = LocalPack.current
    Box(
        modifier
            .size(width, height)
            .padding(2.dp)
            .clip(StackShape)
            .background(PsyColors.fg.copy(alpha = 0.05f))
            .dashedBorder(PsyColors.fg.copy(alpha = 0.25f), cornerRadius = 8.dp, strokeWidth = 1.dp, dashLength = 4.dp, gapLength = 3.dp)
            .clickable(role = Role.Button, onClickLabel = pack.t("comboTable.addSubstances"), onClick = onClick)
            .testTag(tag),
        contentAlignment = Alignment.Center,
    ) {
        PhIcon("plus-bold", size = 15.dp, tint = PsyColors.fgMute)
    }
}

private enum class StackAxis { Row, Column }

private val ColumnHeadroom = 5.dp
private val StackShape = RoundedCornerShape(8.dp)
/** Between a header card and the first cells. */
private val TableGap = 2.dp
/** How far cards run on behind the table: more than they ever lift, so their far corners never show. */
private val StackTuck = 14.dp

/** Cuts a header card off where the table starts, leaving its other sides free to lift and overlap. */
private class TableEdge(private val right: Boolean, private val bottom: Boolean) : Shape {
    override fun createOutline(size: Size, layoutDirection: LayoutDirection, density: Density): Outline {
        val gap = with(density) { TableGap.toPx() }
        val free = with(density) { 200.dp.toPx() }
        return Outline.Rectangle(
            Rect(
                left = -free,
                top = -free,
                right = if (right) size.width - gap else size.width + free,
                bottom = if (bottom) size.height - gap else size.height + free,
            ),
        )
    }
}

@Composable
private fun StackCard(
    column: ComboColumn,
    moleculeAsset: String?,
    axis: StackAxis,
    slotWidth: Dp,
    slotHeight: Dp,
    extends: Boolean,
    pulled: Boolean,
    canHide: Boolean,
    onHide: () -> Unit,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    label: @Composable () -> Unit,
) {
    val pack = LocalPack.current
    val unreviewed = column.isUnreviewed
    val isRow = axis == StackAxis.Row
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val lift by animateDpAsState(
        when {
            pulled -> (-7).dp
            pressed -> (-4).dp
            else -> 0.dp
        },
        if (pulled || pressed) spring(dampingRatio = 0.72f, stiffness = 815f) else spring(dampingRatio = 0.58f, stiffness = 340f),
        label = "lift",
    )
    val pullX by animateDpAsState(
        if (!isRow && (pulled || pressed)) (-4).dp else 0.dp,
        spring(dampingRatio = 0.72f, stiffness = 815f),
        label = "pullX",
    )
    val lifted = (lift / (-7).dp).coerceIn(0f, 1f)
    val overlap = when {
        !extends -> 0.dp
        isRow -> slotHeight * 0.45f
        else -> slotWidth * 0.35f
    }
    // Rows run behind the table's left edge, columns behind its top edge. The last card of
    // each also runs behind the edge at the far end of the table.
    val behindRight = isRow || !extends
    val behindBottom = !isRow || !extends
    val visibleWidth = if (behindRight) slotWidth - TableGap else slotWidth
    val visibleHeight = slotHeight -
        (if (isRow) 0.dp else ColumnHeadroom) -
        (if (behindBottom) TableGap else 0.dp)
    val hiddenRight = if (behindRight) StackTuck else 0.dp
    val hiddenBottom = if (behindBottom) StackTuck else 0.dp
    val outerBrush = PsyColors.frameBrush(column.group, front = true, unreviewed = unreviewed)
    val innerFace = PsyColors.face(column.group, unreviewed = unreviewed)
    val borderMod = if (unreviewed) {
        Modifier.dashedBorder(PsyColors.unreviewedBorder, cornerRadius = 8.dp, strokeWidth = 1.dp, dashLength = 4.dp, gapLength = 3.dp)
    } else {
        Modifier.border(BorderStroke(0.75.dp, Color.White.copy(alpha = 0.24f)), StackShape)
    }

    Box(
        modifier
            .size(slotWidth, slotHeight)
            .zIndex(if (pulled) 1f else 0f)
            // The table's edge shades the card that runs behind it.
            .drawWithContent {
                drawContent()
                val fade = 8.dp.toPx()
                val shade = listOf(Color.Transparent, Color.Black.copy(alpha = 0.38f))
                if (behindRight) {
                    val edge = size.width - TableGap.toPx()
                    drawRect(
                        Brush.horizontalGradient(shade, startX = edge - fade, endX = edge),
                        topLeft = Offset(edge - fade, 0f),
                        size = Size(fade, size.height),
                    )
                }
                if (behindBottom) {
                    val edge = size.height - TableGap.toPx()
                    drawRect(
                        Brush.verticalGradient(shade, startY = edge - fade, endY = edge),
                        topLeft = Offset(0f, edge - fade),
                        size = Size(size.width, fade),
                    )
                }
            }
            .graphicsLayer {
                clip = true
                shape = TableEdge(right = behindRight, bottom = behindBottom)
            }
            .semantics(mergeDescendants = true) {
                contentDescription = if (unreviewed) "${column.label} (${pack.t("review.badgeShort")})" else column.label
                if (canHide) {
                    customActions = listOf(
                        CustomAccessibilityAction(pack.t("comboTable.hideSubstance", "label" to column.label)) {
                            onHide()
                            true
                        },
                    )
                }
            },
    ) {
        Column(
            Modifier
                .offset {
                    IntOffset(
                        pullX.roundToPx(),
                        ((if (isRow) 0.dp else ColumnHeadroom) + lift).roundToPx(),
                    )
                }
                .wrapContentSize(Alignment.TopStart, unbounded = true)
                .requiredSize(
                    width = visibleWidth + if (behindRight) hiddenRight else overlap,
                    height = visibleHeight + if (behindBottom) hiddenBottom else overlap,
                )
                .dropShadow(StackShape) {
                    radius = (3 + 5 * lifted).dp.toPx()
                    color = Color.Black
                    alpha = 0.5f + 0.1f * lifted
                    offset = if (isRow) Offset(0f, (-2).dp.toPx()) else Offset((-2).dp.toPx(), (5 * lifted).dp.toPx())
                }
                .clip(StackShape)
                .background(outerBrush)
                .then(borderMod)
                .clickable(interactionSource = interaction, indication = null, role = Role.Button, onClickLabel = pack.t("search.substanceCard"), onClick = onClick)
                .padding(bottom = if (behindBottom) 0.dp else overlap, end = if (behindRight) 0.dp else overlap),
        ) {
            // Taller coloured header band (~56%) with white label + subtle white molecule silhouette
            Box(
                Modifier
                    .fillMaxWidth()
                    .height(visibleHeight * 0.56f)
                    .padding(end = hiddenRight),
                contentAlignment = if (isRow) Alignment.CenterStart else Alignment.Center,
            ) {
                MoleculeArt(
                    moleculeAsset,
                    size = if (isRow) 26.dp else 22.dp,
                    modifier = Modifier.align(Alignment.CenterEnd).padding(end = 3.dp),
                    alpha = 0.24f,
                )
                CappedFontScale(1f) { label() }
            }

            // Concentric dark skeleton inner sheet below
            Box(
                Modifier
                    .fillMaxWidth()
                    .weight(1f)
                    .padding(start = 2.dp, end = if (behindRight) 0.dp else 2.dp, bottom = if (behindBottom) 0.dp else 2.dp)
                    .clip(
                        RoundedCornerShape(
                            topStart = 4.dp,
                            topEnd = if (behindRight) 0.dp else 4.dp,
                            bottomEnd = if (behindRight || behindBottom) 0.dp else 6.dp,
                            bottomStart = if (behindBottom) 0.dp else 6.dp,
                        ),
                    )
                    .background(innerFace)
                    .padding(start = 5.dp, end = 5.dp + hiddenRight, top = 3.dp, bottom = 3.dp + hiddenBottom),
            ) {
                Column(
                    Modifier.fillMaxSize(),
                    verticalArrangement = Arrangement.spacedBy(2.5.dp, Alignment.CenterVertically),
                ) {
                    Box(
                        Modifier
                            .fillMaxWidth(0.74f)
                            .height(2.5.dp)
                            .background(Color.White.copy(alpha = 0.14f), CircleShape),
                    )
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(3.dp)) {
                        Box(
                            Modifier
                                .weight(0.6f)
                                .height(2.dp)
                                .background(Color.White.copy(alpha = 0.08f), CircleShape),
                        )
                        Box(
                            Modifier
                                .weight(0.4f)
                                .height(2.dp)
                                .background(Color.White.copy(alpha = 0.06f), CircleShape),
                        )
                    }
                }
            }
        }
    }
}

private class MatrixEntry(val cell: ComboCell, val hasNote: Boolean, val hasSources: Boolean)

private val CellShape = RoundedCornerShape(8.dp)

/**
 * A dark cell with its status as outline and icon (web `.combo-cell`); small
 * glyphs mark pairs with a note or sources. Drawn in one node because the full
 * matrix has nearly a thousand of them.
 */
@Composable
private fun MatrixCell(
    row: ComboColumn,
    column: ComboColumn,
    entry: MatrixEntry?,
    width: Dp,
    height: Dp,
    statusPainters: Map<String, Painter>,
    noteGlyph: Painter,
    sourceGlyph: Painter,
    onClick: () -> Unit,
) {
    val pack = LocalPack.current
    val modifier = Modifier.padding(2.dp).size(width - 4.dp, height - 4.dp)
    if (row.key == column.key) {
        Box(modifier.background(PsyColors.fg.copy(alpha = 0.03f), CellShape), contentAlignment = Alignment.Center) {
            MoleculeArt(pack.substance(row.key)?.molecule?.assetName, size = height * 0.75f, alpha = 0.42f)
        }
        return
    }
    if (entry == null) {
        Box(modifier.border(1.dp, PsyColors.ink3, CellShape))
        return
    }
    val cell = entry.cell
    val unreviewed = cell.isUnreviewed || row.isUnreviewed || column.isUnreviewed
    val status = PsyColors.statusOnDark(cell.statusKey)
    val color = remember(status, unreviewed) { if (unreviewed) desaturate(status, 0.5f) else status }
    val icon = statusPainters[cell.icon] ?: statusPainters.getValue("question")

    Spacer(
        modifier
            .clip(CellShape)
            .clickable(role = Role.Button, onClick = onClick)
            .semantics {
                contentDescription = buildString {
                    append("${row.label} + ${column.label}: ${cell.label}")
                    if (unreviewed) append(" (${pack.t("review.badgeShort")})")
                }
            }
            .drawBehind {
                drawRect(color.copy(alpha = 0.13f))
                val stroke = 1.25.dp.toPx()
                drawRoundRect(
                    color.copy(alpha = if (unreviewed) 0.55f else 0.72f),
                    topLeft = Offset(stroke / 2, stroke / 2),
                    size = Size(this.size.width - stroke, this.size.height - stroke),
                    cornerRadius = CornerRadius(8.dp.toPx() - stroke / 2),
                    style = Stroke(stroke, pathEffect = if (unreviewed) PathEffect.dashPathEffect(floatArrayOf(3.dp.toPx(), 2.5.dp.toPx())) else null),
                )
                val side = minOf(24.dp.toPx(), this.size.minDimension * 0.5f)
                translate((this.size.width - side) / 2, (this.size.height - side) / 2) {
                    with(icon) { draw(Size(side, side), alpha = if (unreviewed) 0.75f else 1f, colorFilter = ColorFilter.tint(color)) }
                }
                val glyph = 8.5.dp.toPx()
                var right = this.size.width - 4.dp.toPx()
                val glyphTint = ColorFilter.tint(PsyColors.fg)
                for ((shown, painter) in listOf(entry.hasSources to sourceGlyph, entry.hasNote to noteGlyph)) {
                    if (!shown) continue
                    translate(right - glyph, this.size.height - glyph - 3.5.dp.toPx()) {
                        with(painter) { draw(Size(glyph, glyph), alpha = 0.5f, colorFilter = glyphTint) }
                    }
                    right -= glyph + 2.dp.toPx()
                }
            },
    )
}

// -------------------------------------------------- Picker & Filter Sheets

@Composable
private fun ComboSubstancePickerContent(
    allColumns: List<ComboColumn>,
    visibleKeys: Set<String>,
    onClose: () -> Unit,
) {
    val pack = LocalPack.current
    val prefs = LocalPrefs.current
    var query by rememberSaveable { mutableStateOf("") }
    val filtered = remember(allColumns, visibleKeys, query) {
        val q = query.trim().lowercase(pack.javaLocale)
        allColumns
            .filter { col ->
                if (q.isEmpty()) true
                else {
                    val sub = pack.substance(col.key)
                    col.label.lowercase(pack.javaLocale).contains(q) ||
                        col.key.contains(q) ||
                        (sub?.aliases?.any { it.lowercase(pack.javaLocale).contains(q) } == true)
                }
            }
            // Unchecked substances sorted first (matches web combo-picker.ts)
            .sortedWith(compareBy<ComboColumn> { it.key in visibleKeys }.thenBy { it.label.lowercase(pack.javaLocale) })
    }
    val allSelected = visibleKeys.size == allColumns.size

    Column(
        Modifier
            .fillMaxWidth()
            .heightIn(min = 380.dp, max = 660.dp)
            .imePadding()
            .navigationBarsPadding(),
    ) {
        Row(
            Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Column(Modifier.weight(1f)) {
                Text(pack.t("comboTable.addSubstances"), fontSize = 18.sp, fontWeight = FontWeight.Black, color = PsyColors.fg)
                Text("${visibleKeys.size} / ${allColumns.size}", fontSize = 12.sp, color = PsyColors.fgMute)
            }
            TextButton(onClick = onClose, modifier = Modifier.defaultMinSize(minHeight = 48.dp)) {
                Text(pack.t("comboTable.pickerDone"), fontWeight = FontWeight.Bold, color = PsyColors.safe)
            }
        }

        // Search input
        Row(
            Modifier
                .padding(horizontal = 16.dp)
                .fillMaxWidth()
                .defaultMinSize(minHeight = 46.dp)
                .background(PsyColors.ink3, CircleShape)
                .border(1.dp, PsyColors.tileEdge, CircleShape)
                .padding(horizontal = 14.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            PhIcon("magnifying-glass-bold", size = 16.dp, tint = PsyColors.fgMute)
            Box(Modifier.weight(1f)) {
                if (query.isEmpty()) Text(pack.t("comboTable.pickerPlaceholder"), color = PsyColors.fgMute, fontSize = 14.sp)
                BasicTextField(
                    value = query,
                    onValueChange = { query = it },
                    singleLine = true,
                    textStyle = TextStyle(color = PsyColors.fg, fontSize = 14.sp),
                    cursorBrush = SolidColor(PsyColors.safe),
                    modifier = Modifier.fillMaxWidth(),
                )
            }
            if (query.isNotEmpty()) {
                IconButton(
                    onClick = { query = "" },
                    modifier = Modifier.size(48.dp).semantics { contentDescription = pack.t("body.clear") },
                ) {
                    PhIcon("x-bold", size = 14.dp, tint = PsyColors.fgMute)
                }
            }
        }

        Spacer(Modifier.height(8.dp))
        HorizontalDivider(color = PsyColors.fg.copy(alpha = 0.08f))

        LazyColumn(contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp)) {
            if (query.isBlank()) {
                item(key = "all-toggle") {
                    Row(
                        Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .clickable {
                                if (allSelected) prefs.setComboModeCommon() else prefs.selectAllComboSubstances(allColumns)
                            }
                            .defaultMinSize(minHeight = 48.dp)
                            .padding(horizontal = 8.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Checkbox(
                            checked = allSelected,
                            onCheckedChange = null,
                            colors = CheckboxDefaults.colors(checkedColor = PsyColors.fg, checkmarkColor = PsyColors.ink),
                        )
                        Text(pack.t("comboTable.pickerAll"), fontSize = 14.5.sp, fontWeight = FontWeight.Black, color = PsyColors.fg)
                    }
                    HorizontalDivider(color = PsyColors.fg.copy(alpha = 0.06f))
                }
            }
            items(filtered, key = { it.key }) { col ->
                val checked = col.key in visibleKeys
                Row(
                    Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .clickable { prefs.toggleComboSubstance(col, allColumns) }
                        .defaultMinSize(minHeight = 48.dp)
                        .padding(horizontal = 8.dp, vertical = 6.dp)
                        .testTag("picker-${col.slug}"),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Checkbox(
                        checked = checked,
                        onCheckedChange = null,
                        colors = CheckboxDefaults.colors(checkedColor = PsyColors.group(col.group), checkmarkColor = PsyColors.ink),
                    )
                    Box(Modifier.size(8.dp).background(PsyColors.group(col.group), CircleShape))
                    Text(
                        col.label,
                        fontSize = 14.5.sp,
                        fontWeight = if (checked) FontWeight.Bold else FontWeight.Medium,
                        color = PsyColors.fg,
                        modifier = Modifier.weight(1f, fill = false),
                    )
                    if (col.isUnreviewed) UnreviewedBadge()
                }
            }
        }
    }
}

@Composable
private fun CombosFilterSheetContent(onClose: () -> Unit) {
    val pack = LocalPack.current
    val prefs = LocalPrefs.current
    DetailSheetFrame(
        kicker = pack.t("landing.navCombos"),
        title = pack.t("categoryNav.settings"),
        onClose = onClose,
    ) {
        // Medication & Unreviewed toggles
        CardTile {
            Row(Modifier.fillMaxWidth().defaultMinSize(minHeight = 48.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(pack.t("categoryNav.medication"), fontSize = 14.5.sp, fontWeight = FontWeight.Bold, color = PsyColors.fg)
                    Text(pack.t("categoryNav.medicationTitle"), fontSize = 12.sp, color = PsyColors.fgMute)
                }
                Switch(
                    checked = prefs.showMedication,
                    onCheckedChange = { prefs.setShowMedication(it) },
                    colors = SwitchDefaults.colors(checkedTrackColor = PsyColors.group("antidepressant")),
                )
            }
            HorizontalDivider(color = PsyColors.fg.copy(alpha = 0.08f))
            Row(Modifier.fillMaxWidth().defaultMinSize(minHeight = 48.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(pack.t("categoryNav.unreviewed"), fontSize = 14.5.sp, fontWeight = FontWeight.Bold, color = PsyColors.fg)
                    Text(pack.t("categoryNav.unreviewedTitle"), fontSize = 12.sp, color = PsyColors.fgMute)
                }
                Switch(
                    checked = prefs.showUnreviewed,
                    onCheckedChange = { prefs.setShowUnreviewed(it) },
                    colors = SwitchDefaults.colors(checkedTrackColor = PsyColors.unreviewedAccent, checkedThumbColor = PsyColors.ink),
                )
            }
        }

        // 7 category eye toggles with groupSummaries
        Text(
            pack.t("categoryNav.ariaLabel").uppercase(),
            fontSize = 11.5.sp,
            fontWeight = FontWeight.Black,
            letterSpacing = 1.sp,
            color = PsyColors.fgMute,
            modifier = Modifier.semantics { heading() },
        )
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            pack.visibleGroups.forEach { group ->
                val hidden = group in prefs.hiddenComboGroups
                val hue = PsyColors.group(group)
                val summaryKey = "groupSummaries.$group"
                val summary = pack.t(summaryKey).takeIf { it != summaryKey }
                CardTile(
                    onClick = { prefs.toggleComboGroup(group) },
                    onClickLabel = pack.t("categoryNav.toggleGroup", "group" to pack.groupLabel(group)),
                    tint = if (hidden) PsyColors.fg.copy(alpha = 0.02f) else hue.copy(alpha = 0.09f),
                    edge = if (hidden) PsyColors.tileEdge else hue.copy(alpha = 0.35f),
                ) {
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Box(Modifier.size(10.dp).background(if (hidden) PsyColors.fgMute else hue, CircleShape))
                        Text(
                            pack.groupLabel(group),
                            fontSize = 14.5.sp,
                            fontWeight = FontWeight.Black,
                            color = if (hidden) PsyColors.fgMute else PsyColors.fg,
                            modifier = Modifier.weight(1f),
                        )
                        PhIcon(if (hidden) "eye-slash-bold" else "eye-bold", size = 18.dp, tint = if (hidden) PsyColors.fgMute else hue)
                    }
                    if (summary != null) {
                        Text(summary, fontSize = 12.sp, lineHeight = 16.sp, color = PsyColors.fgMute, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    }
                }
            }
        }
    }
}

// -------------------------------------------------- Legend & Combo Card

private const val LEGEND_UNREVIEWED_KEY = "__unreviewed__"

/** Pinned trailing 44dp vertical icon rail replacing the bottom legend block. */
@Composable
private fun LegendRail(
    legend: List<StatusDefinition>,
    activeKey: String?,
    onToggle: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val pack = LocalPack.current
    Column(
        modifier
            .width(44.dp)
            .fillMaxSize()
            .background(PsyColors.ink2)
            .border(width = 0.5.dp, color = PsyColors.fg.copy(alpha = 0.08f))
            .verticalScroll(rememberScrollState())
            .padding(vertical = 8.dp)
            .testTag("legend-rail"),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        legend.forEach { item ->
            val selected = activeKey == item.statusKey
            val color = PsyColors.statusOnDark(item.statusKey)
            Box(
                Modifier
                    .size(32.dp)
                    .clip(RoundedCornerShape(9.dp))
                    .background(color.copy(alpha = if (selected) 0.34f else 0.13f))
                    .border(if (selected) 2.dp else 1.25.dp, color.copy(alpha = if (selected) 1f else 0.72f), RoundedCornerShape(9.dp))
                    .clickable(role = Role.Button) { onToggle(item.statusKey) }
                    .semantics { contentDescription = item.label }
                    .testTag("legend-item-${item.statusKey}"),
                contentAlignment = Alignment.Center,
            ) {
                StatusIcon(item.icon, size = 18.dp, tint = color)
            }
        }

        // 7th item: Not yet peer-reviewed
        val selected = activeKey == LEGEND_UNREVIEWED_KEY
        Box(
            Modifier
                .size(32.dp)
                .clip(RoundedCornerShape(9.dp))
                .background(PsyColors.unreviewedBg)
                .dashedBorder(
                    if (selected) PsyColors.unreviewedAccent else PsyColors.unreviewedBorder,
                    9.dp,
                    if (selected) 1.5.dp else 1.dp,
                    4.dp,
                    3.dp,
                )
                .clickable(role = Role.Button) { onToggle(LEGEND_UNREVIEWED_KEY) }
                .semantics { contentDescription = pack.t("review.legendLabel") }
                .testTag("legend-item-unreviewed"),
            contentAlignment = Alignment.Center,
        ) {
            HatchPattern(PsyColors.unreviewedAccent.copy(alpha = 0.16f), Modifier.matchParentSize(), spacing = 5.dp)
            PhIcon("flask-fill", size = 15.dp, tint = PsyColors.unreviewedFg)
        }
    }
}

@Composable
private fun LegendTooltipCard(
    legend: List<StatusDefinition>,
    activeKey: String,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val pack = LocalPack.current
    val isUnreviewed = activeKey == LEGEND_UNREVIEWED_KEY
    val item = if (isUnreviewed) null else legend.firstOrNull { it.statusKey == activeKey }
    val title = if (isUnreviewed) pack.t("review.legendLabel") else item?.label ?: return
    val definition = if (isUnreviewed) pack.t("review.legendDefinition") else item?.definition ?: ""
    val accent = if (isUnreviewed) PsyColors.unreviewedAccent else PsyColors.status(activeKey)

    Surface(
        onClick = onDismiss,
        shape = RoundedCornerShape(14.dp),
        color = PsyColors.ink3,
        contentColor = PsyColors.fg,
        border = BorderStroke(1.dp, accent.copy(alpha = 0.65f)),
        shadowElevation = 10.dp,
        modifier = modifier
            .width(240.dp)
            .testTag("legend-tooltip"),
    ) {
        Column(
            Modifier.padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(5.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                if (isUnreviewed) {
                    PhIcon("flask-fill", size = 15.dp, tint = PsyColors.unreviewedFg)
                } else if (item != null) {
                    StatusIcon(item.icon, size = 15.dp, tint = accent)
                }
                Text(
                    title,
                    fontSize = 13.5.sp,
                    fontWeight = FontWeight.Black,
                    color = if (isUnreviewed) PsyColors.unreviewedFg else PsyColors.fg,
                    modifier = Modifier.weight(1f),
                )
            }
            if (definition.isNotBlank()) {
                Text(
                    definition,
                    fontSize = 12.sp,
                    lineHeight = 17.sp,
                    color = PsyColors.inkSoft,
                )
            }
        }
    }
}

@Composable
private fun CombosFooterNote(modifier: Modifier = Modifier) {
    val pack = LocalPack.current
    Column(modifier, verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(pack.meta.disclaimer.ifBlank { pack.t("landing.disclaimer") }, fontSize = 12.sp, lineHeight = 16.sp, color = PsyColors.fgMute)
        Text(
            linkLine(
                pack.t("acknowledgements.drugsWheelCredit", "link" to "").trimEnd('.', ' ') + " ",
                pack.t("acknowledgements.drugsWheel"),
                "https://www.thedrugswheel.com/",
            ),
            fontSize = 12.sp,
            color = PsyColors.fgMute,
        )
    }
}

/**
 * Upgraded Combo Card sheet (`ComboPairRoute` / web `ComboCard.astro`):
 * Dual molecule watermark, status accent, unreviewed chips & banner, Wikipedia
 * slang pills, definition, note, clickable sources, About A/B links, origin-aware contribute footer.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ComboPairSheetContent(
    pair: ComboPair,
    onOpenSubstance: (String) -> Unit,
    onDismiss: () -> Unit,
) {
    val pack = LocalPack.current
    val uri = LocalUriHandler.current
    val subA = pack.substance(pair.a)
    val subB = pack.substance(pair.b)
    val color = PsyColors.status(pair.statusKey)
    val effectiveColor = if (pair.isUnreviewed) desaturate(color, 0.36f) else color
    val title = "${formatSubstanceTitle(subA?.prettyName ?: pair.a)} + ${formatSubstanceTitle(subB?.prettyName ?: pair.b)}"

    DetailSheetFrame(
        kicker = pack.t("landing.navCombos"),
        title = title,
        accent = effectiveColor,
        unreviewed = pair.isUnreviewed,
        footerMeta = pair.label,
        onClose = onDismiss,
    ) {
        // Dual molecule backdrop + status hero
        Box(
            Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(16.dp))
                .background(Brush.linearGradient(listOf(effectiveColor.copy(alpha = 0.22f), effectiveColor.copy(alpha = 0.06f))))
                .then(
                    if (pair.isUnreviewed) Modifier.dashedBorder(PsyColors.unreviewedBorder, 16.dp, 1.2.dp, 5.dp, 4.dp)
                    else Modifier.border(1.dp, effectiveColor.copy(alpha = 0.35f), RoundedCornerShape(16.dp)),
                ),
        ) {
            Row(
                Modifier.matchParentSize().padding(horizontal = 8.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                MoleculeWatermark(subA?.molecule?.assetName, Modifier.size(72.dp), alpha = 0.14f)
                MoleculeWatermark(subB?.molecule?.assetName, Modifier.size(72.dp), alpha = 0.14f)
            }
            Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                    itemVerticalAlignment = Alignment.CenterVertically,
                ) {
                    SubstanceChip(pair.a, onOpenSubstance)
                    Text("+", color = PsyColors.fgMute, fontSize = 18.sp, fontWeight = FontWeight.Black)
                    SubstanceChip(pair.b, onOpenSubstance)
                }
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    StatusIcon(pair.icon, size = 24.dp, tint = effectiveColor)
                    Text(pair.label, fontSize = 20.sp, fontWeight = FontWeight.Black, color = effectiveColor)
                }
            }
        }

        if (pair.isUnreviewed) {
            UnreviewedBanner(
                variant = UnreviewedBannerVariant.Combo,
                verificationStatus = pair.verificationStatus,
                lastUpdated = pair.lastUpdated,
            )
        }

        if (pair.slang.isNotEmpty()) {
            CardTile {
                Text(
                    pack.t("substanceCard.alsoKnownAs").uppercase(),
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Black,
                    letterSpacing = 1.sp,
                    color = PsyColors.fgMute,
                )
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    pair.slang.forEach { name ->
                        Text(
                            name,
                            fontSize = 12.5.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = PsyColors.fg,
                            modifier = Modifier
                                .background(PsyColors.fg.copy(alpha = 0.08f), CircleShape)
                                .border(1.dp, PsyColors.tileEdge, CircleShape)
                                .padding(horizontal = 10.dp, vertical = 4.dp),
                        )
                    }
                }
            }
        }

        Text(pair.definition, fontSize = 15.sp, lineHeight = 22.sp, color = PsyColors.fg)

        pair.note?.takeIf { it.isNotBlank() }?.let { note ->
            CardTile {
                Text(
                    pack.t("comboCard.noteOnPair").uppercase(),
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Black,
                    letterSpacing = 1.sp,
                    color = PsyColors.fgMute,
                )
                Text(note, fontSize = 14.sp, lineHeight = 20.sp, color = PsyColors.inkSoft)
            }
        }

        if (pair.sources.isNotEmpty()) {
            CardTile {
                Text(
                    pack.t("comboCard.sources").uppercase(),
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Black,
                    letterSpacing = 1.sp,
                    color = PsyColors.fgMute,
                )
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    pair.sources.forEach { source ->
                        val hasUrl = source.url.isNotBlank()
                        Column(
                            Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(8.dp))
                                .then(if (hasUrl) Modifier.clickable(role = Role.Button) { uri.openUri(source.url) } else Modifier)
                                .padding(vertical = 2.dp),
                        ) {
                            Text(source.title, fontSize = 13.5.sp, fontWeight = FontWeight.SemiBold, color = if (hasUrl) PsyColors.safe else PsyColors.fg)
                            if (source.author.isNotBlank()) Text(source.author, fontSize = 12.sp, color = PsyColors.fgMute)
                        }
                    }
                }
            }
        }

        // About A / About B quick navigation
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (subA != null) {
                Surface(
                    onClick = { onOpenSubstance(subA.key) },
                    shape = CircleShape,
                    color = PsyColors.fg.copy(alpha = 0.08f),
                    contentColor = PsyColors.fg,
                    border = BorderStroke(1.dp, PsyColors.tileEdge),
                ) {
                    Row(Modifier.defaultMinSize(minHeight = 40.dp).padding(horizontal = 14.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                        Text(pack.t("comboCard.about", "label" to subA.label), fontSize = 13.sp, fontWeight = FontWeight.Bold)
                        PhIcon("caret-right-bold", size = 11.dp, tint = PsyColors.fgMute)
                    }
                }
            }
            if (subB != null) {
                Surface(
                    onClick = { onOpenSubstance(subB.key) },
                    shape = CircleShape,
                    color = PsyColors.fg.copy(alpha = 0.08f),
                    contentColor = PsyColors.fg,
                    border = BorderStroke(1.dp, PsyColors.tileEdge),
                ) {
                    Row(Modifier.defaultMinSize(minHeight = 40.dp).padding(horizontal = 14.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                        Text(pack.t("comboCard.about", "label" to subB.label), fontSize = 13.sp, fontWeight = FontWeight.Bold)
                        PhIcon("caret-right-bold", size = 11.dp, tint = PsyColors.fgMute)
                    }
                }
            }
        }

        ContributeFooter(origin = pair.origin)
    }
}

@Composable
private fun SubstanceChip(key: String, onOpen: (String) -> Unit) {
    val pack = LocalPack.current
    val substance = pack.substance(key)
    val unreviewed = substance?.isUnreviewed == true
    val rawColor = PsyColors.group(substance?.group ?: "")
    val color = if (unreviewed) desaturate(rawColor, 0.36f) else rawColor
    Surface(
        onClick = { if (substance != null) onOpen(key) },
        shape = CircleShape,
        color = color.copy(alpha = 0.22f),
        contentColor = PsyColors.fg,
        modifier = if (unreviewed) Modifier.dashedBorder(PsyColors.unreviewedBorder, 999.dp, 1.dp, 4.dp, 3.dp) else Modifier,
    ) {
        Text(
            formatSubstanceTitle(substance?.prettyName ?: key),
            fontSize = 14.sp,
            fontWeight = FontWeight.Bold,
            modifier = Modifier.defaultMinSize(minHeight = 40.dp).padding(horizontal = 14.dp, vertical = 9.dp),
        )
    }
}
