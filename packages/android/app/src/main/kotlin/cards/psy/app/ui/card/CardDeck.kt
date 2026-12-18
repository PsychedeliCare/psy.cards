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
private val SpreadMinWidth = 760.dp
private val MaxCardWidth = 540.dp
private val CardCornerRadius = 26.dp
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
 * in 3D from the side picker, flip buttons, or horizontal swipe, revealing a
 * subtle laminated cardstock edge as it turns. Wide: both sides side by side.
 * Recedes subtly when detail modals stack above it.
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
) {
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
            Row(
                Modifier.widthIn(max = MaxCardWidth * 2 + 20.dp),
                horizontalArrangement = Arrangement.spacedBy(20.dp),
            ) {
                var height by remember(card.key) { mutableIntStateOf(0) }
                val minHeight = with(LocalDensity.current) { height.toDp() }
                val measure = Modifier.weight(1f).onSizeChanged { if (it.height > height) height = it.height }
                CardSurface(card, front = true, modifier = measure) {
                    CardFront(
                        card = card,
                        moleculeAsset = moleculeAsset,
                        showFlipButton = false,
                        onFlip = {},
                        onOpenDetail = onOpenDetail,
                        minHeight = minHeight,
                    )
                }
                CardSurface(card, front = false, modifier = measure) {
                    CardBack(
                        card = card,
                        showFlipButton = false,
                        onFlip = {},
                        onOpenDetail = onOpenDetail,
                        onSelectCombo = onSelectCombo,
                        onPickCountry = onPickCountry,
                        minHeight = minHeight,
                    )
                }
            }
        } else {
            SingleCard(
                card = card,
                moleculeAsset = moleculeAsset,
                initialBack = initialBack,
                onOpenDetail = onOpenDetail,
                onSelectCombo = onSelectCombo,
                onPickCountry = onPickCountry,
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
    onOpenDetail: (CardDetail) -> Unit,
    onSelectCombo: (String) -> Unit,
    onPickCountry: () -> Unit,
    modifier: Modifier,
) {
    val pack = LocalPack.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val haptics = LocalHapticFeedback.current
    val density = LocalDensity.current
    val angle = remember(card.key, initialBack) { Animatable(if (initialBack) 180f else 0f) }
    var drag by remember(card.key) { mutableFloatStateOf(0f) }
    var widthPx by remember { mutableFloatStateOf(1f) }
    var frontHeight by remember(card.key) { mutableIntStateOf(0) }
    var backHeight by remember(card.key) { mutableIntStateOf(0) }
    val total = angle.value + drag
    val showingBack = CardFlipGeometry.isBack(total)
    val settledBack = CardFlipGeometry.isBack(angle.targetValue + drag)
    val deckHeight = remember(card.key) { Animatable(0f) }
    val targetHeight = if (settledBack) backHeight else frontHeight
    val reduceMotion = Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f
    val thicknessPx = with(density) { CardThickness.toPx() }

    LaunchedEffect(targetHeight) {
        if (targetHeight == 0) return@LaunchedEffect
        if (deckHeight.value == 0f || reduceMotion) deckHeight.snapTo(targetHeight.toFloat())
        else deckHeight.animateTo(targetHeight.toFloat(), spring(dampingRatio = 0.9f, stiffness = Spring.StiffnessMediumLow))
    }

    fun flip(direction: Int) {
        scope.launch {
            val start = angle.value + drag
            drag = 0f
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
                .draggable(
                    orientation = Orientation.Horizontal,
                    state = rememberDraggableState { delta ->
                        drag = (drag + delta / widthPx * 200).coerceIn(-170f, 170f)
                    },
                    onDragStopped = { velocity ->
                        val dxPx = drag / 200 * widthPx
                        val projected = dxPx + velocity * 0.2f
                        val minSwipe = with(density) { 48.dp.toPx() }
                        if (abs(dxPx) >= minSwipe || abs(projected) >= widthPx * 0.45f) {
                            flip(if ((if (abs(dxPx) >= minSwipe) dxPx else projected) < 0) -1 else 1)
                        } else {
                            val start = drag
                            Animatable(start).animateTo(0f, spring(Spring.DampingRatioMediumBouncy, Spring.StiffnessMediumLow)) { drag = value }
                        }
                    },
                )
                .semantics {
                    customActions = listOf(
                        CustomAccessibilityAction(pack.t(if (showingBack) "card.flipToDose" else "card.flipToSafety")) {
                            flip(if (showingBack) 1 else -1)
                            true
                        },
                    )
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
                    CardSurface(card, front = true, modifier = Modifier.onSizeChanged { frontHeight = it.height }) {
                        CardFront(
                            card = card,
                            moleculeAsset = moleculeAsset,
                            showFlipButton = true,
                            onFlip = { flip(-1) },
                            onOpenDetail = onOpenDetail,
                            minHeight = minHeight,
                        )
                    }
                }
                Face(total, back = true, thicknessPx = thicknessPx, reduceMotion = reduceMotion) {
                    CardSurface(card, front = false, modifier = Modifier.onSizeChanged { backHeight = it.height }) {
                        CardBack(
                            card = card,
                            showFlipButton = true,
                            onFlip = { flip(1) },
                            onOpenDetail = onOpenDetail,
                            onSelectCombo = onSelectCombo,
                            onPickCountry = onPickCountry,
                            minHeight = minHeight,
                        )
                    }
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
 * The physical card: hue-washed face, accent band along the top edge, soft
 * radial light and (on the back) fine diagonal hatching. Unreviewed extension
 * cards receive desaturated accent & dashed amber-tinted edge.
 */
@Composable
fun CardSurface(card: SubstanceCard, front: Boolean, modifier: Modifier = Modifier, content: @Composable () -> Unit) {
    val unreviewed = card.isUnreviewed
    val rawHue = PsyColors.group(card.group)
    val hue = if (unreviewed) desaturate(rawHue, 0.36f) else rawHue
    val faceColor = PsyColors.face(card.group, unreviewed)
    val shape = RoundedCornerShape(CardCornerRadius)
    val borderMod = if (unreviewed) {
        Modifier.dashedBorder(PsyColors.unreviewedBorder, cornerRadius = CardCornerRadius, strokeWidth = 1.5.dp, dashLength = 7.dp, gapLength = 5.dp)
    } else {
        Modifier.border(1.dp, PsyColors.faceEdge, shape)
    }
    Box(
        modifier
            .fillMaxWidth()
            .shadow(22.dp, shape, ambientColor = Color.Black, spotColor = Color.Black)
            .clip(shape)
            .background(faceColor)
            .drawBehind {
                if (front) {
                    drawRect(Brush.radialGradient(listOf(hue.copy(alpha = if (unreviewed) 0.12f else 0.2f), Color.Transparent), center = Offset(size.width, 0f), radius = size.width * 1.1f))
                    drawRect(Brush.radialGradient(listOf(hue.copy(alpha = if (unreviewed) 0.05f else 0.08f), Color.Transparent), center = Offset(0f, size.height), radius = size.width * 0.8f))
                } else {
                    drawRect(Brush.radialGradient(listOf(hue.copy(alpha = if (unreviewed) 0.08f else 0.13f), Color.Transparent), center = Offset.Zero, radius = size.width * 0.9f))
                }
            }
            .then(borderMod),
    ) {
        if (!front) HatchPattern(PsyColors.fg.copy(alpha = 0.022f), Modifier.matchParentSize(), spacing = 11.dp)
        Box(
            Modifier
                .fillMaxWidth()
                .background(
                    Brush.horizontalGradient(listOf(lerp(hue, Color.Black, 0.1f), hue, lerp(hue, Color.White, 0.18f))),
                )
                .heightIn(min = 5.dp, max = 5.dp),
        )
        content()
    }
}
