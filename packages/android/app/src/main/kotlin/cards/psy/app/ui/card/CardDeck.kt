package cards.psy.app.ui.card

import android.provider.Settings
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.Orientation
import androidx.compose.foundation.gestures.draggable
import androidx.compose.foundation.gestures.rememberDraggableState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.zIndex
import androidx.compose.foundation.layout.padding
import kotlinx.coroutines.delay
import cards.psy.app.data.BookletPaging
import cards.psy.app.data.BookletState
import cards.psy.app.data.CardSide
import cards.psy.app.data.PageStep
import cards.psy.app.data.SubstanceCard
import cards.psy.app.ui.CardDetail
import cards.psy.app.ui.LocalPack
import cards.psy.app.ui.components.HatchPattern
import cards.psy.app.ui.components.PhIcon
import cards.psy.app.ui.components.dashedBorder
import cards.psy.app.ui.theme.PsyColors
import cards.psy.app.ui.theme.desaturate
import kotlinx.coroutines.launch
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin

private val FlipEasing = CubicBezierEasing(0.45f, 0.05f, 0.2f, 1f)
private val SpinEasing = CubicBezierEasing(0.3f, 0f, 0.15f, 1f)
private val SpreadRevealEasing = CubicBezierEasing(0.22f, 1f, 0.36f, 1f)
private val SpreadMinWidth = 760.dp
private val MaxCardWidth = 540.dp
private val CardCornerRadius = 26.dp
private val CardFramePad = 4.dp
private val CardInnerRadius = CardCornerRadius - CardFramePad
private val CardThickness = 3.dp
private const val EdgeSliceCount = 6

/**
 * Pure 3D geometry for the laminated cardstock slab during a Y-axis flip.
 * Centering the front/back faces at `±thickness/2` along the card normal keeps
 * the slab centered at `x = 0` with zero jump across the ±90° handoff and
 * zero offset when resting flat at 0° or 180°.
 */
internal object CardFlipGeometry {
    fun isBack(totalAngle: Float): Boolean = abs(((totalAngle % 360f) + 360f) % 360f - 180f) < 90f

    fun visibleFaceAngle(totalAngle: Float): Float = totalAngle + if (isBack(totalAngle)) 180f else 0f

    /** `0f` when flat (0° / 180°), peaking at `1f` when edge-on (±90°). */
    fun edgeReveal(faceAngleDeg: Float): Float = abs(sin(Math.toRadians(faceAngleDeg.toDouble()))).toFloat()

    /** Symmetric shift of the currently visible face (`+sin(θ) * thickness/2`). */
    fun faceShiftPx(faceAngleDeg: Float, thicknessPx: Float, reduceMotion: Boolean): Float {
        if (reduceMotion) return 0f
        val s = sin(Math.toRadians(faceAngleDeg.toDouble())).toFloat()
        return if (abs(s) < 0.015f) 0f else s * (thicknessPx * 0.5f)
    }

    /**
     * Slice offsets from back-most (`t = 1`) to just behind the visible face
     * (`t = 1/count`), spanning `[-thickness/2, +thickness/2]` smoothly.
     */
    fun sliceShiftsPx(faceAngleDeg: Float, thicknessPx: Float, count: Int = EdgeSliceCount, reduceMotion: Boolean = false): List<Float> {
        if (reduceMotion) return emptyList()
        val s = sin(Math.toRadians(faceAngleDeg.toDouble())).toFloat()
        if (abs(s) < 0.015f) return emptyList()
        return (count downTo 1).map { i ->
            val t = i.toFloat() / count
            s * thicknessPx * (0.5f - t)
        }
    }

    /** Edge-on spine opacity that bridges the ~86°–94° crossing cleanly. */
    fun spineAlpha(faceAngleDeg: Float, reduceMotion: Boolean): Float {
        if (reduceMotion) return 0f
        val c = abs(cos(Math.toRadians(faceAngleDeg.toDouble()))).toFloat()
        return ((0.16f - c) / 0.12f).coerceIn(0f, 1f)
    }
}

/**
 * Two-sided substance card (web `.psy-deck`). Narrow: one card that flips
 * in 3D or pages like a booklet across `orderedKeys`. Wide: both sides side
 * by side with a spread reveal animation.
 */
@Composable
fun SubstanceCardDeck(
    card: SubstanceCard,
    moleculeAsset: String?,
    onOpenDetail: (CardDetail) -> Unit,
    onSelectCombo: (String) -> Unit,
    onPickCountry: () -> Unit,
    modifier: Modifier = Modifier,
    initialBack: Boolean = false,
    overlayDepth: Int = 0,
    orderedKeys: List<String> = emptyList(),
    wrapPaging: Boolean = false,
    onPageToSubstance: ((String, Boolean) -> Unit)? = null,
) {
    val context = LocalContext.current
    val density = LocalDensity.current
    val scope = rememberCoroutineScope()
    val haptics = LocalHapticFeedback.current
    val pack = LocalPack.current
    val reduceMotion = Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f
    val effectiveKeys = if (onPageToSubstance == null) emptyList() else orderedKeys

    val recededScale by animateFloatAsState(
        targetValue = when (overlayDepth) {
            0 -> 1f
            1 -> 0.96f
            else -> 0.925f
        },
        animationSpec = spring(dampingRatio = 0.85f, stiffness = Spring.StiffnessMediumLow),
        label = "recede-scale",
    )
    val recededAlpha by animateFloatAsState(
        targetValue = when (overlayDepth) {
            0 -> 1f
            1 -> 0.72f
            else -> 0.52f
        },
        label = "recede-alpha",
    )

    BoxWithConstraints(
        modifier
            .fillMaxWidth()
            .graphicsLayer {
                scaleX = recededScale
                scaleY = recededScale
                alpha = recededAlpha
            },
        contentAlignment = Alignment.TopCenter,
    ) {
        if (maxWidth >= SpreadMinWidth) {
            val reveal = remember(card.key) { Animatable(if (reduceMotion) 1f else 0f) }
            LaunchedEffect(card.key, reduceMotion) {
                if (reduceMotion) reveal.snapTo(1f)
                else {
                    reveal.snapTo(0f)
                    delay(30)
                    reveal.animateTo(1f, tween(480, easing = SpreadRevealEasing))
                }
            }
            var spreadDragX by remember(card.key) { mutableFloatStateOf(0f) }
            val containerWidthPx = with(density) { maxWidth.toPx() }.coerceAtLeast(1f)
            val halfShiftPx = with(density) { (minOf(MaxCardWidth, (maxWidth - 20.dp) / 2f) / 2f + 10.dp).toPx() }
            val (prevKey, nextKey) = BookletPaging.neighbours(effectiveKeys, card.key, wrapPaging)

            Row(
                Modifier
                    .widthIn(max = MaxCardWidth * 2 + 20.dp)
                    .graphicsLayer {
                        translationX = spreadDragX
                        rotationZ = (spreadDragX / containerWidthPx) * 2.5f
                    }
                    .draggable(
                        orientation = Orientation.Horizontal,
                        enabled = effectiveKeys.size >= 2,
                        state = rememberDraggableState { delta ->
                            val candidate = spreadDragX + delta
                            val step = BookletPaging.step(
                                BookletState(effectiveKeys, card.key, CardSide.Front, spread = true, wrap = wrapPaging),
                                BookletPaging.direction(candidate),
                            )
                            spreadDragX = BookletPaging.dragOffset(candidate, step, containerWidthPx)
                        },
                        onDragStopped = { velocity ->
                            val projected = spreadDragX + velocity * 0.2f
                            val commitPx = with(density) { BookletPaging.SWIPE_COMMIT_DP.dp.toPx() }
                            val effectiveDx = if (BookletPaging.commits(spreadDragX, commitPx)) spreadDragX else projected
                            val step = BookletPaging.step(
                                BookletState(effectiveKeys, card.key, CardSide.Front, spread = true, wrap = wrapPaging),
                                BookletPaging.direction(effectiveDx),
                            )
                            if ((BookletPaging.commits(spreadDragX, commitPx) || abs(projected) >= containerWidthPx * 0.35f) && step is PageStep.Page) {
                                haptics.performHapticFeedback(HapticFeedbackType.SegmentFrequentTick)
                                spreadDragX = 0f
                                onPageToSubstance?.invoke(step.key, false)
                            } else {
                                scope.launch {
                                    val start = spreadDragX
                                    Animatable(start).animateTo(0f, spring(Spring.DampingRatioMediumBouncy, Spring.StiffnessMediumLow)) {
                                        spreadDragX = value
                                    }
                                }
                            }
                        },
                    )
                    .semantics {
                        val actions = buildList {
                            if (prevKey != null) {
                                add(CustomAccessibilityAction(pack.t("dial.previous")) {
                                    onPageToSubstance?.invoke(prevKey, false)
                                    true
                                })
                            }
                            if (nextKey != null) {
                                add(CustomAccessibilityAction(pack.t("dial.next")) {
                                    onPageToSubstance?.invoke(nextKey, false)
                                    true
                                })
                            }
                        }
                        if (actions.isNotEmpty()) customActions = actions
                    },
                horizontalArrangement = Arrangement.spacedBy(20.dp),
            ) {
                var height by remember(card.key) { mutableIntStateOf(0) }
                val minHeight = with(density) { height.toDp() }
                val p = reveal.value
                val measureFront = Modifier
                    .weight(1f)
                    .zIndex(2f)
                    .graphicsLayer { translationX = halfShiftPx * (1f - p) }
                    .onSizeChanged { if (it.height > height) height = it.height }
                val measureBack = Modifier
                    .weight(1f)
                    .zIndex(1f)
                    .graphicsLayer {
                        translationX = -halfShiftPx * (1f - p)
                        translationY = with(density) { 8.dp.toPx() } * (1f - p)
                        val s = 0.955f + 0.045f * p
                        scaleX = s
                        scaleY = s
                        rotationY = -14f * (1f - p)
                        cameraDistance = 14f * density.density
                        alpha = p
                    }
                    .onSizeChanged { if (it.height > height) height = it.height }
                CardFront(
                    card = card,
                    moleculeAsset = moleculeAsset,
                    showFlipButton = false,
                    onFlip = {},
                    onOpenDetail = onOpenDetail,
                    modifier = measureFront,
                    minHeight = minHeight,
                )
                CardBack(
                    card = card,
                    showFlipButton = false,
                    onFlip = {},
                    onOpenDetail = onOpenDetail,
                    onSelectCombo = onSelectCombo,
                    onPickCountry = onPickCountry,
                    modifier = measureBack,
                    minHeight = minHeight,
                )
            }
        } else {
            SingleCard(
                card = card,
                moleculeAsset = moleculeAsset,
                initialBack = initialBack,
                orderedKeys = effectiveKeys,
                wrapPaging = wrapPaging,
                onOpenDetail = onOpenDetail,
                onSelectCombo = onSelectCombo,
                onPickCountry = onPickCountry,
                onPageToSubstance = onPageToSubstance,
                modifier = Modifier.widthIn(max = MaxCardWidth),
            )
        }
    }
}

@Composable
private fun SingleCard(
    card: SubstanceCard,
    moleculeAsset: String?,
    initialBack: Boolean,
    orderedKeys: List<String>,
    wrapPaging: Boolean,
    onOpenDetail: (CardDetail) -> Unit,
    onSelectCombo: (String) -> Unit,
    onPickCountry: () -> Unit,
    onPageToSubstance: ((String, Boolean) -> Unit)?,
    modifier: Modifier,
) {
    val pack = LocalPack.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val haptics = LocalHapticFeedback.current
    val density = LocalDensity.current
    val angle = remember(card.key, initialBack) { Animatable(if (initialBack) 180f else 0f) }
    var dragAngle by remember(card.key) { mutableFloatStateOf(0f) }
    var dragOffsetX by remember(card.key) { mutableFloatStateOf(0f) }
    var rawDragDx by remember(card.key) { mutableFloatStateOf(0f) }
    var widthPx by remember { mutableFloatStateOf(1f) }
    var frontHeight by remember(card.key) { mutableIntStateOf(0) }
    var backHeight by remember(card.key) { mutableIntStateOf(0) }
    val total = angle.value + dragAngle
    val showingBack = CardFlipGeometry.isBack(total)
    val settledBack = CardFlipGeometry.isBack(angle.targetValue + dragAngle)
    val currentSide = if (showingBack) CardSide.Back else CardSide.Front
    val deckHeight = remember(card.key) { Animatable(0f) }
    val targetHeight = if (settledBack) backHeight else frontHeight
    val reduceMotion = Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f
    val thicknessPx = with(density) { CardThickness.toPx() }
    val (prevKey, nextKey) = BookletPaging.neighbours(orderedKeys, card.key, wrapPaging)

    LaunchedEffect(targetHeight) {
        if (targetHeight == 0) return@LaunchedEffect
        if (deckHeight.value == 0f || reduceMotion) deckHeight.snapTo(targetHeight.toFloat())
        else deckHeight.animateTo(targetHeight.toFloat(), spring(dampingRatio = 0.9f, stiffness = Spring.StiffnessMediumLow))
    }

    fun flip(direction: Int) {
        scope.launch {
            val start = angle.value + dragAngle
            dragAngle = 0f
            dragOffsetX = 0f
            rawDragDx = 0f
            angle.snapTo(start)
            val target = ((start / 180).roundToInt() + direction) * 180f
            if (reduceMotion) {
                angle.snapTo(target)
            } else {
                angle.animateTo(target, tween(620, easing = FlipEasing))
            }
        }
        haptics.performHapticFeedback(HapticFeedbackType.SegmentFrequentTick)
    }

    fun spin() {
        if (reduceMotion) return
        haptics.performHapticFeedback(HapticFeedbackType.LongPress)
        scope.launch {
            val start = angle.value + dragAngle
            dragAngle = 0f
            angle.snapTo(start)
            angle.animateTo(start + 360f, tween(1150, easing = SpinEasing))
        }
    }

    fun springBack() {
        val startAngle = dragAngle
        val startOffset = dragOffsetX
        rawDragDx = 0f
        if (startAngle != 0f) {
            scope.launch {
                Animatable(startAngle).animateTo(0f, spring(Spring.DampingRatioMediumBouncy, Spring.StiffnessMediumLow)) {
                    dragAngle = value
                }
            }
        }
        if (startOffset != 0f) {
            scope.launch {
                Animatable(startOffset).animateTo(0f, spring(Spring.DampingRatioMediumBouncy, Spring.StiffnessMediumLow)) {
                    dragOffsetX = value
                }
            }
        }
    }

    Column(modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        SingleChoiceSegmentedButtonRow(Modifier.testTag("side-picker")) {
            listOf(false to ("card.faceDose" to "scales-fill"), true to ("card.faceSafety" to "shield-warning-fill")).forEachIndexed { index, (back, label) ->
                SegmentedButton(
                    selected = showingBack == back,
                    onClick = { if (showingBack != back) flip(if (back) -1 else 1) },
                    shape = SegmentedButtonDefaults.itemShape(index, 2),
                    icon = { PhIcon(label.second, size = 15.dp) },
                    colors = SegmentedButtonDefaults.colors(
                        activeContainerColor = PsyColors.fg,
                        activeContentColor = PsyColors.ink,
                        inactiveContainerColor = PsyColors.fg.copy(alpha = 0.05f),
                        inactiveContentColor = PsyColors.fgMute,
                        activeBorderColor = PsyColors.fg.copy(alpha = 0.12f),
                        inactiveBorderColor = PsyColors.fg.copy(alpha = 0.12f),
                    ),
                    modifier = Modifier.testTag(if (back) "side-safety" else "side-dose"),
                ) { Text(pack.t(label.first), fontWeight = FontWeight.Bold, fontSize = 14.sp) }
            }
        }

        Box(
            Modifier
                .fillMaxWidth()
                .onSizeChanged { widthPx = it.width.toFloat().coerceAtLeast(1f) }
                .testTag("card-deck")
                .graphicsLayer {
                    translationX = dragOffsetX
                    rotationZ = (dragOffsetX / widthPx) * 4f
                    alpha = (1f - (abs(dragOffsetX) / widthPx) * 0.45f).coerceIn(0.55f, 1f)
                }
                .draggable(
                    orientation = Orientation.Horizontal,
                    state = rememberDraggableState { delta ->
                        rawDragDx += delta
                        val dir = BookletPaging.direction(rawDragDx)
                        val step = BookletPaging.step(
                            BookletState(orderedKeys, card.key, currentSide, spread = false, wrap = wrapPaging),
                            dir,
                        )
                        when (step) {
                            is PageStep.Flip -> {
                                dragOffsetX = 0f
                                dragAngle = (rawDragDx / widthPx * 200f).coerceIn(-170f, 170f)
                            }
                            is PageStep.Page, PageStep.None -> {
                                dragAngle = 0f
                                dragOffsetX = BookletPaging.dragOffset(rawDragDx, step, widthPx)
                            }
                        }
                    },
                    onDragStopped = { velocity ->
                        val dxPx = rawDragDx
                        val projected = dxPx + velocity * 0.2f
                        val commitPx = with(density) { BookletPaging.SWIPE_COMMIT_DP.dp.toPx() }
                        val effectiveDx = if (BookletPaging.commits(dxPx, commitPx)) dxPx else projected
                        val dir = BookletPaging.direction(effectiveDx)
                        val step = BookletPaging.step(
                            BookletState(orderedKeys, card.key, currentSide, spread = false, wrap = wrapPaging),
                            dir,
                        )
                        if (BookletPaging.commits(dxPx, commitPx) || abs(projected) >= widthPx * 0.45f) {
                            when (step) {
                                is PageStep.Flip -> flip(dir.delta)
                                is PageStep.Page -> {
                                    haptics.performHapticFeedback(HapticFeedbackType.SegmentFrequentTick)
                                    rawDragDx = 0f
                                    dragOffsetX = 0f
                                    dragAngle = 0f
                                    onPageToSubstance?.invoke(step.key, step.side == CardSide.Back)
                                }
                                PageStep.None -> springBack()
                            }
                        } else {
                            springBack()
                        }
                    },
                )
                .semantics {
                    customActions = buildList {
                        add(CustomAccessibilityAction(pack.t(if (showingBack) "card.flipToDose" else "card.flipToSafety")) {
                            flip(if (showingBack) 1 else -1)
                            true
                        })
                        if (prevKey != null) {
                            add(CustomAccessibilityAction(pack.t("dial.previous")) {
                                onPageToSubstance?.invoke(prevKey, true)
                                true
                            })
                        }
                        if (nextKey != null) {
                            add(CustomAccessibilityAction(pack.t("dial.next")) {
                                onPageToSubstance?.invoke(nextKey, false)
                                true
                            })
                        }
                    }
                },
        ) {
            val minHeight = with(density) { (widthPx * 1.38f).toDp() }
            StackedFaces(
                visible = if (settledBack) 1 else 0,
                height = { deckHeight.value },
                edgeOverlay = {
                    CardEdgeThickness(
                        card = card,
                        totalAngle = total,
                        thicknessPx = thicknessPx,
                        reduceMotion = reduceMotion,
                    )
                },
            ) {
                Face(total, back = false, thicknessPx = thicknessPx, reduceMotion = reduceMotion) {
                    CardFront(
                        card = card,
                        moleculeAsset = moleculeAsset,
                        showFlipButton = true,
                        onFlip = { flip(-1) },
                        onOpenDetail = onOpenDetail,
                        onSpin = ::spin,
                        modifier = Modifier.onSizeChanged { frontHeight = it.height },
                        minHeight = minHeight,
                    )
                }
                Face(total, back = true, thicknessPx = thicknessPx, reduceMotion = reduceMotion) {
                    CardBack(
                        card = card,
                        showFlipButton = true,
                        onFlip = { flip(1) },
                        onOpenDetail = onOpenDetail,
                        onSelectCombo = onSelectCombo,
                        onPickCountry = onPickCountry,
                        onSpin = ::spin,
                        modifier = Modifier.onSizeChanged { backHeight = it.height },
                        minHeight = minHeight,
                    )
                }
            }
        }
    }
}

/**
 * Measures front & back faces at their natural heights and pins the physical
 * cardstock edge layer to the exact animated deck height so its rounded
 * corners track the visible card pixel-for-pixel.
 */
@Composable
private fun StackedFaces(
    visible: Int,
    height: () -> Float,
    edgeOverlay: @Composable () -> Unit,
    content: @Composable () -> Unit,
) {
    Layout(
        content = {
            content()
            edgeOverlay()
        },
        modifier = Modifier.fillMaxWidth(),
    ) { measurables, constraints ->
        val faceMeasurables = measurables.dropLast(1)
        val edgeMeasurable = measurables.last()
        val facePlaceables = faceMeasurables.map { it.measure(constraints.copy(minHeight = 0, maxHeight = Constraints.Infinity)) }
        val natural = facePlaceables.getOrNull(visible)?.height ?: 0
        val animated = height().roundToInt()
        val layoutHeight = if (animated > 0) animated else natural
        val edgePlaceable = edgeMeasurable.measure(Constraints.fixed(constraints.maxWidth, layoutHeight.coerceAtLeast(0)))
        layout(constraints.maxWidth, layoutHeight) {
            edgePlaceable.place(0, 0)
            facePlaceables.forEach { it.place(0, 0) }
        }
    }
}

/**
 * Laminated cardstock thickness (~3dp) rendered cleanly behind the turning face:
 * - 6 rounded-corner slices (`RoundedCornerShape(26.dp)`) with matching
 *   `rotationY` and `cameraDistance`, smoothly extruded from `+T/2` to `-T/2`
 *   with dark cardstock shading + subtle category-hue rim highlight.
 * - Centered vertical laminated spine bridging the ~86°–94° edge-on moment.
 * - Completely skipped at 0° / 180° and when reduce-motion is active.
 */
@Composable
private fun CardEdgeThickness(
    card: SubstanceCard,
    totalAngle: Float,
    thicknessPx: Float,
    reduceMotion: Boolean,
) {
    val faceAngle = CardFlipGeometry.visibleFaceAngle(totalAngle)
    val shifts = CardFlipGeometry.sliceShiftsPx(faceAngle, thicknessPx, EdgeSliceCount, reduceMotion)
    val spineAlpha = CardFlipGeometry.spineAlpha(faceAngle, reduceMotion)
    if (shifts.isEmpty() && spineAlpha <= 0f) return

    val density = LocalDensity.current.density
    val reveal = CardFlipGeometry.edgeReveal(faceAngle)
    val rawHue = PsyColors.group(card.group)
    val hue = if (card.isUnreviewed) desaturate(rawHue, 0.36f) else rawHue
    val rimHue = if (card.isUnreviewed) PsyColors.unreviewedFg else lerp(hue, Color.White, 0.24f)
    val shape = RoundedCornerShape(CardCornerRadius)

    Box(
        Modifier
            .fillMaxSize()
            .zIndex(0.5f)
            .clearAndSetSemantics {},
        contentAlignment = Alignment.Center,
    ) {
        // Curved laminated cardstock slices matching the exact rounded corners & perspective.
        val count = shifts.size
        shifts.forEachIndexed { idx, shiftX ->
            // idx 0 = deepest back slice, idx = count - 1 = slice right behind visible face.
            val depthFrac = if (count > 1) idx.toFloat() / (count - 1) else 1f
            val coreColor = lerp(
                lerp(PsyColors.ink, hue, 0.08f),
                lerp(Color(0xFF28282F), hue, 0.20f),
                0.35f + 0.65f * depthFrac,
            )
            val rimAlpha = (0.18f + 0.26f * depthFrac) * reveal
            Box(
                Modifier
                    .fillMaxSize()
                    .graphicsLayer {
                        rotationY = faceAngle
                        cameraDistance = 14f * density
                        translationX = shiftX
                    }
                    .clip(shape)
                    .background(coreColor)
                    .border(1.dp, rimHue.copy(alpha = rimAlpha), shape),
            )
        }

        // Edge-on laminated spine bridging the ~86°–94° crossing so the card stays solid at 90°.
        if (spineAlpha > 0f) {
            val spineWidth = (CardThickness.value * reveal).coerceAtLeast(1.5f).dp
            val spineShape = RoundedCornerShape(spineWidth)
            Box(
                Modifier
                    .width(spineWidth)
                    .fillMaxHeight()
                    .graphicsLayer { alpha = spineAlpha }
                    .clip(spineShape)
                    .background(
                        Brush.verticalGradient(
                            0f to lerp(hue, Color.White, 0.12f),
                            0.04f to lerp(Color(0xFF2C2C34), hue, 0.24f),
                            0.5f to lerp(Color(0xFF222228), hue, 0.14f),
                            1f to lerp(Color(0xFF1A1A20), hue, 0.10f),
                        ),
                    )
                    .border(0.5.dp, rimHue.copy(alpha = 0.35f), spineShape),
            )
        }
    }
}

@Composable
private fun Face(
    total: Float,
    back: Boolean,
    thicknessPx: Float,
    reduceMotion: Boolean,
    content: @Composable () -> Unit,
) {
    val faceAngle = total + if (back) 180f else 0f
    val visible = cos(Math.toRadians(faceAngle.toDouble())) > 0
    val density = LocalDensity.current.density
    val shiftX = if (visible) CardFlipGeometry.faceShiftPx(faceAngle, thicknessPx, reduceMotion) else 0f
    Box(
        Modifier
            .zIndex(if (visible) 1f else 0f)
            .graphicsLayer {
                rotationY = if (reduceMotion) 0f else faceAngle
                cameraDistance = 14f * density
                translationX = shiftX
                alpha = if (visible) 1f else 0f
            }
            .then(if (visible) Modifier else Modifier.clearAndSetSemantics {}),
    ) {
        content()
    }
}

/**
 * Physical framed card (web `.psy-face` + `.psy-face__sheet`): all-around
 * coloured outer frame holding the header, wrapping a concentric rounded dark
 * inner sheet with soft radial light (and fine diagonal hatching on the back).
 */
@Composable
fun CardSurface(
    card: SubstanceCard,
    front: Boolean,
    header: @Composable () -> Unit,
    modifier: Modifier = Modifier,
    showsShadow: Boolean = true,
    content: @Composable () -> Unit,
) {
    val unreviewed = card.isUnreviewed
    val rawHue = PsyColors.group(card.group)
    val hue = if (unreviewed) desaturate(rawHue, 0.36f) else rawHue
    val frameColor = if (front) PsyColors.frameHue(card.group, unreviewed) else PsyColors.backFrameHue(card.group, unreviewed)
    val faceColor = if (front) PsyColors.face(card.group, unreviewed) else PsyColors.backFace(card.group, unreviewed)
    val outerShape = RoundedCornerShape(CardCornerRadius)
    val innerShape = RoundedCornerShape(CardInnerRadius)
    val borderMod = if (unreviewed) {
        Modifier.dashedBorder(PsyColors.unreviewedBorder, cornerRadius = CardCornerRadius, strokeWidth = 1.5.dp, dashLength = 7.dp, gapLength = 5.dp)
    } else {
        Modifier.border(1.dp, lerp(frameColor, Color.White, if (front) 0.18f else 0.14f), outerShape)
    }
    Column(
        modifier
            .fillMaxWidth()
            .then(if (showsShadow) Modifier.shadow(22.dp, outerShape, ambientColor = Color.Black, spotColor = Color.Black) else Modifier)
            .clip(outerShape)
            .background(PsyColors.frameBrush(card.group, front = front, unreviewed = unreviewed))
            .then(borderMod)
            .padding(start = CardFramePad, end = CardFramePad, bottom = CardFramePad),
    ) {
        header()
        Box(
            Modifier
                .fillMaxWidth()
                .clip(innerShape)
                .background(faceColor)
                .drawBehind {
                    if (front) {
                        drawRect(Brush.radialGradient(listOf(hue.copy(alpha = if (unreviewed) 0.08f else 0.14f), Color.Transparent), center = Offset(size.width, 0f), radius = size.width * 1.1f))
                    } else {
                        drawRect(Brush.radialGradient(listOf(hue.copy(alpha = if (unreviewed) 0.05f else 0.09f), Color.Transparent), center = Offset.Zero, radius = size.width * 0.9f))
                    }
                }
                .border(1.dp, Color.Black.copy(alpha = 0.28f), innerShape),
        ) {
            if (!front) HatchPattern(PsyColors.fg.copy(alpha = 0.022f), Modifier.matchParentSize(), spacing = 11.dp)
            content()
        }
    }
}
