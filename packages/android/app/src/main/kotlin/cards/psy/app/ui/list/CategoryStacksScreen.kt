package cards.psy.app.ui.list

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.Orientation
import androidx.compose.foundation.gestures.draggable
import androidx.compose.foundation.gestures.rememberDraggableState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.constrainWidth
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.offset
import androidx.compose.ui.unit.sp
import androidx.compose.ui.zIndex
import cards.psy.app.data.Substance
import cards.psy.app.ui.LocalPack
import cards.psy.app.ui.LocalPrefs
import cards.psy.app.ui.card.A6CardAspect
import cards.psy.app.ui.card.CardDensity
import cards.psy.app.ui.card.CardFront
import cards.psy.app.ui.card.CardSurface
import cards.psy.app.ui.components.PhIcon
import cards.psy.app.ui.theme.PsyColors
import cards.psy.app.ui.theme.formatSubstanceTitle
import kotlinx.coroutines.launch
import kotlin.math.abs
import kotlin.math.roundToInt

private val StackCycleEasing = CubicBezierEasing(0.22f, 1f, 0.36f, 1f)

private val CategoryStackPriority: Map<String, List<String>> = mapOf(
    "stimulant" to listOf("amphetamines", "cocaine", "caffeine"),
    "empathogen" to listOf("mdma"),
    "psychedelic" to listOf("lsd", "mushrooms", "2c-x", "dmt", "mescaline"),
    "dissociative" to listOf("ketamine", "nitrous", "dxm", "mxe"),
    "depressant" to listOf("alcohol", "benzodiazepines", "ghb/gbl", "poppers"),
    "opioid" to listOf("opioids", "tramadol"),
    "cannabinoid" to listOf("cannabis"),
    "antidepressant" to listOf("ssris", "maois"),
)

private val CategoryCommonKeys: Set<String> = setOf(
    "amphetamines", "cocaine", "mdma", "lsd", "mushrooms",
    "ketamine", "alcohol", "ghb/gbl", "benzodiazepines", "cannabis",
)

internal fun sortCategoryStack(
    substances: List<Substance>,
    group: String,
    locale: java.util.Locale = java.util.Locale.ENGLISH,
): List<Substance> {
    val priority = CategoryStackPriority[group].orEmpty()
    val collator = java.text.Collator.getInstance(locale)
    return substances.sortedWith(
        Comparator { a, b ->
            if (a.isUnreviewed != b.isUnreviewed) {
                return@Comparator if (a.isUnreviewed) 1 else -1
            }
            val rankA = priority.indexOf(a.key).let { if (it == -1) Int.MAX_VALUE else it }
            val rankB = priority.indexOf(b.key).let { if (it == -1) Int.MAX_VALUE else it }
            if (rankA != rankB) return@Comparator rankA.compareTo(rankB)

            val commonA = a.key in CategoryCommonKeys
            val commonB = b.key in CategoryCommonKeys
            if (commonA != commonB) return@Comparator if (commonA) -1 else 1

            collator.compare(a.prettyName, b.prettyName)
        },
    )
}

/**
 * 8-category swipeable A6 card stacks (web `/substances` default view & iOS `CategoryStacksView`).
 * Displays all 7 Drug Wheel categories plus `antidepressant` (marked with a Medication pill).
 */
@Composable
fun CategoryStacksScreen(
    onOpen: (key: String, orderedKeys: List<String>) -> Unit,
    onOpenSearch: () -> Unit,
    header: @Composable () -> Unit,
    contentPadding: PaddingValues,
    modifier: Modifier = Modifier,
) {
    val pack = LocalPack.current
    val prefs = LocalPrefs.current
    val substances = remember(pack, prefs.showUnreviewed) {
        pack.browseSubstances(prefs.showUnreviewed)
    }
    val decks = remember(pack, substances) {
        pack.browseGroups.mapNotNull { group ->
            val items = sortCategoryStack(
                substances = substances.filter { it.group == group },
                group = group,
                locale = pack.javaLocale,
            )
            if (items.isEmpty()) null else group to items
        }
    }

    BoxWithConstraints(
        modifier
            .fillMaxSize()
            .background(
                Brush.radialGradient(
                    listOf(PsyColors.group("dissociative").copy(alpha = 0.14f), PsyColors.ink),
                    center = Offset(0f, 0f),
                    radius = 1400f,
                ),
            ),
    ) {
        val wide = maxWidth >= 840.dp
        val columnCount = if (wide) 4 else 2
        val gap = if (wide) 20.dp else 14.dp

        LazyVerticalGrid(
            columns = GridCells.Fixed(columnCount),
            contentPadding = PaddingValues(
                start = 16.dp,
                end = 16.dp,
                top = contentPadding.calculateTopPadding(),
                bottom = contentPadding.calculateBottomPadding() + 24.dp,
            ),
            horizontalArrangement = Arrangement.spacedBy(gap),
            verticalArrangement = Arrangement.spacedBy(if (wide) 22.dp else 16.dp),
            modifier = Modifier.fillMaxSize(),
        ) {
            item(key = "header", span = { GridItemSpan(maxLineSpan) }) {
                Box(
                    Modifier.layout { measurable, constraints ->
                        val bleed = 16.dp.roundToPx()
                        val placeable = measurable.measure(constraints.offset(horizontal = bleed * 2))
                        val width = constraints.constrainWidth((placeable.width - bleed * 2).coerceAtLeast(0))
                        layout(width, placeable.height) {
                            placeable.placeRelative(-bleed, 0)
                        }
                    },
                ) { header() }
            }

            item(key = "search-bar", span = { GridItemSpan(maxLineSpan) }) {
                Row(
                    Modifier
                        .fillMaxWidth()
                        .defaultMinSize(minHeight = 40.dp)
                        .clip(CircleShape)
                        .background(PsyColors.ink3, CircleShape)
                        .border(1.dp, PsyColors.fg.copy(alpha = 0.09f), CircleShape)
                        .clickable(role = Role.Button, onClick = onOpenSearch)
                        .padding(horizontal = 14.dp, vertical = 8.dp)
                        .testTag("stacks-search-trigger"),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(9.dp),
                ) {
                    PhIcon("magnifying-glass-bold", size = 16.dp, tint = PsyColors.fgMute)
                    Text(
                        pack.t("search.placeholder"),
                        color = PsyColors.fgMute,
                        fontSize = 14.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }

            item(key = "hero", span = { GridItemSpan(maxLineSpan) }) {
                Column(Modifier.padding(vertical = 1.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                    Text(pack.t("landing.title"), fontSize = 22.sp, lineHeight = 25.sp, fontWeight = FontWeight.Black, color = PsyColors.fg)
                    Text(pack.t("landing.lede"), fontSize = 13.sp, lineHeight = 17.5.sp, color = PsyColors.fgMute)
                }
            }

            items(decks, key = { it.first }, contentType = { "deck" }) { (group, items) ->
                CategoryStackColumn(
                    group = group,
                    items = items,
                    onOpen = { key -> onOpen(key, items.map { it.key }) },
                )
            }
        }
    }
}

@Composable
private fun CategoryStackColumn(
    group: String,
    items: List<Substance>,
    onOpen: (String) -> Unit,
) {
    val pack = LocalPack.current
    val haptics = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()
    val hue = PsyColors.group(group)
    var topIndex by remember(group, items.size) { mutableIntStateOf(0) }
    var dragX by remember(group) { mutableFloatStateOf(0f) }
    val safeTop = if (items.isEmpty()) 0 else ((topIndex % items.size) + items.size) % items.size

    fun step(delta: Int) {
        if (items.size <= 1) return
        haptics.performHapticFeedback(HapticFeedbackType.SegmentTick)
        topIndex = (topIndex + delta + items.size) % items.size
    }

    val summaryKey = "groupSummaries.$group"
    val summary = pack.t(summaryKey).takeIf { it != summaryKey }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        // Group header
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Row(
                Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Box(
                    Modifier
                        .size(9.dp)
                        .shadow(4.dp, CircleShape, ambientColor = hue, spotColor = hue)
                        .background(hue, CircleShape),
                )
                Text(
                    pack.groupLabel(group),
                    fontSize = 16.sp,
                    fontWeight = FontWeight.Black,
                    color = PsyColors.fg,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f),
                )
                if (group == "antidepressant") {
                    Text(
                        pack.t("categoryNav.medication").uppercase(),
                        fontSize = 8.5.sp,
                        fontWeight = FontWeight.Black,
                        letterSpacing = 0.4.sp,
                        color = PsyColors.fg,
                        maxLines = 1,
                        modifier = Modifier
                            .background(hue.copy(alpha = 0.18f), CircleShape)
                            .border(1.dp, hue.copy(alpha = 0.45f), CircleShape)
                            .padding(horizontal = 5.dp, vertical = 2.dp),
                    )
                }
                Text(
                    "${items.size}",
                    fontSize = 10.5.sp,
                    fontWeight = FontWeight.Black,
                    color = PsyColors.fgMute,
                    modifier = Modifier
                        .background(PsyColors.fg.copy(alpha = 0.08f), CircleShape)
                        .padding(horizontal = 6.dp, vertical = 2.dp),
                )
            }
            if (summary != null) {
                Text(
                    summary,
                    fontSize = 12.5.sp,
                    lineHeight = 16.sp,
                    color = PsyColors.fgMute,
                    minLines = 3,
                    maxLines = 3,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }

        // Swipeable 3-deep stack of scaled A6 CardFront previews
        val depthCount = minOf(3, items.size)
        Box(
            Modifier
                .fillMaxWidth()
                .padding(bottom = 12.dp)
                .aspectRatio(A6CardAspect)
                .draggable(
                    orientation = Orientation.Horizontal,
                    enabled = items.size > 1,
                    state = rememberDraggableState { delta ->
                        dragX = (dragX + delta).coerceIn(-120f, 120f)
                    },
                    onDragStopped = {
                        if (abs(dragX) >= 36f) {
                            step(if (dragX < 0f) 1 else -1)
                        }
                        val start = dragX
                        scope.launch {
                            Animatable(start).animateTo(0f, spring(dampingRatio = 0.8f, stiffness = Spring.StiffnessMedium)) {
                                dragX = value
                            }
                        }
                    },
                ),
        ) {
            for (depth in (depthCount - 1) downTo 0) {
                val idx = (safeTop + depth) % items.size
                val substance = items[idx]
                StackPreviewCard(
                    substance = substance,
                    depth = depth,
                    dragX = if (depth == 0) ({ dragX }) else ({ 0f }),
                    onClick = if (depth == 0) ({ onOpen(substance.key) }) else null,
                    modifier = Modifier
                        .fillMaxSize()
                        .zIndex((4 - depth).toFloat()),
                )
            }
        }

        // < 1 / N > controls
        if (items.size > 1) {
            Row(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                StackStepButton("caret-left-bold", pack.t("dial.previous")) { step(-1) }
                Text(
                    "${safeTop + 1} / ${items.size}",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    color = PsyColors.fgMute,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.widthIn(min = 36.dp),
                )
                StackStepButton("caret-right-bold", pack.t("dial.next")) { step(1) }
            }
        }
    }
}

@Composable
private fun StackPreviewCard(
    substance: Substance,
    depth: Int,
    dragX: () -> Float,
    onClick: (() -> Unit)?,
    modifier: Modifier = Modifier,
) {
    val pack = LocalPack.current
    val card = pack.card(substance.key) ?: return
    val yOffset = when (depth) {
        0 -> 0.dp
        1 -> 7.dp
        else -> 13.dp
    }
    val scale = when (depth) {
        0 -> 1f
        1 -> 0.955f
        else -> 0.91f
    }
    val baseRotation = when (depth) {
        0 -> 0f
        1 -> -1.2f
        else -> 1.3f
    }
    val alpha = when (depth) {
        0 -> 1f
        1 -> 0.9f
        else -> 0.68f
    }
    val previewShape = RoundedCornerShape(10.dp)

    BoxWithConstraints(
        modifier
            .offset { IntOffset(dragX().roundToInt(), yOffset.roundToPx()) }
            .graphicsLayer {
                scaleX = scale
                scaleY = scale
                rotationZ = baseRotation + dragX() * 0.04f
                transformOrigin = TransformOrigin(0.5f, 1f)
            }
            .alpha(alpha)
            .clip(previewShape)
            .then(
                if (onClick != null) {
                    Modifier
                        .clickable(
                            role = Role.Button,
                            onClickLabel = formatSubstanceTitle(substance.prettyName),
                            onClick = onClick,
                        )
                        .testTag("stack-card-${substance.slug}")
                } else Modifier,
            )
            .semantics {
                if (depth == 0) contentDescription = formatSubstanceTitle(substance.prettyName)
            },
    ) {
        CardDensity(maxWidth, preview = true) {
            if (depth == 0) {
                CardFront(
                    card = card,
                    moleculeAsset = if (card.details.hasStructure) substance.molecule?.assetName else null,
                    showFlipButton = false,
                    onFlip = {},
                    onOpenDetail = {},
                    preview = true,
                )
            } else {
                // Only a sliver of these shows, so they are plain card backs until they reach the top.
                CardSurface(
                    card = card,
                    front = true,
                    preview = true,
                    header = {
                        Text(
                            formatSubstanceTitle(card.displayName),
                            fontSize = 30.sp,
                            fontWeight = FontWeight.Black,
                            color = PsyColors.fg,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 24.dp),
                        )
                    },
                ) {}
            }
        }
    }
}

@Composable
private fun StackStepButton(icon: String, label: String, onClick: () -> Unit) {
    Box(
        Modifier
            .size(32.dp)
            .clip(CircleShape)
            .background(PsyColors.ink2)
            .border(1.dp, PsyColors.fg.copy(alpha = 0.14f), CircleShape)
            .clickable(role = Role.Button, onClick = onClick)
            .semantics { contentDescription = label },
        contentAlignment = Alignment.Center,
    ) {
        PhIcon(icon, size = 12.dp, tint = PsyColors.fg)
    }
}
