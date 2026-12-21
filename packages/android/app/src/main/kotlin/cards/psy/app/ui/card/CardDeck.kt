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
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.drawscope.Stroke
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
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.zIndex
import cards.psy.app.data.BookletPaging
import cards.psy.app.data.BookletState
import cards.psy.app.data.CardSide
import cards.psy.app.data.PageStep
import cards.psy.app.data.SubstanceCard
import cards.psy.app.generated.GeneratedHolograms
import cards.psy.app.ui.CardDetail
import cards.psy.app.ui.LocalPack
import cards.psy.app.ui.components.HatchPattern
import cards.psy.app.ui.components.PhIcon
import cards.psy.app.ui.components.dashedBorder
import cards.psy.app.ui.theme.PsyColors
import cards.psy.app.ui.theme.desaturate
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin

/** Hard A6 printed card aspect ratio (105 × 148 mm). */
internal const val A6CardAspect = 105f / 148f
private const val CanonicalCardWidthDp = 420f

private val SpinEasing = CubicBezierEasing(0.22f, 0.85f, 0.2f, 1f)
private val SpreadRevealEasing = CubicBezierEasing(0.22f, 1f, 0.36f, 1f)
private val SpreadMinWidth = 760.dp
private val MaxCardWidth = 432.dp
private val CardCornerRadius = 22.dp
private val CardFramePad = 3.5.dp
private val CardInnerRadius = CardCornerRadius - CardFramePad
private val CardThickness = 3.dp
private const val EdgeSliceCount = 3

/**
 * Pure 3D geometry for the laminated cardstock slab during a Y-axis flip.
 */
internal object CardFlipGeometry {
    fun isBack(totalAngle: Float): Boolean = abs(((totalAngle % 360f) + 360f) % 360f - 180f) < 90f

    fun normalizedFaceAngle(totalAngle: Float, back: Boolean): Float {
        val raw = totalAngle + if (back) 180f else 0f
        val norm = (((raw % 360f) + 540f) % 360f) - 180f
        return if (abs(norm) < 0.05f) 0f else norm
    }

    fun visibleFaceAngle(totalAngle: Float): Float = totalAngle + if (isBack(totalAngle)) 180f else 0f

    fun edgeReveal(faceAngleDeg: Float): Float = abs(sin(Math.toRadians(faceAngleDeg.toDouble()))).toFloat()

    fun faceShiftPx(faceAngleDeg: Float, thicknessPx: Float, reduceMotion: Boolean): Float {
        if (reduceMotion) return 0f
        val s = sin(Math.toRadians(faceAngleDeg.toDouble())).toFloat()
        return if (abs(s) < 0.015f) 0f else s * (thicknessPx * 0.5f)
    }

    fun sliceShiftsPx(faceAngleDeg: Float, thicknessPx: Float, count: Int = EdgeSliceCount, reduceMotion: Boolean = false): List<Float> {
        if (reduceMotion) return emptyList()
        val s = sin(Math.toRadians(faceAngleDeg.toDouble())).toFloat()
        if (abs(s) < 0.02f) return emptyList()
        return (count downTo 1).map { i ->
            val t = i.toFloat() / count
            s * thicknessPx * (0.5f - t)
        }
    }

    fun spineAlpha(faceAngleDeg: Float, reduceMotion: Boolean): Float {
        if (reduceMotion) return 0f
        val c = abs(cos(Math.toRadians(faceAngleDeg.toDouble()))).toFloat()
        return ((0.16f - c) / 0.12f).coerceIn(0f, 1f)
    }
}

/**
 * Two-sided substance card (web `.psy-deck`) locked to strict A6 (`105 : 148`) geometry.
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
    leadingTopBarAction: (@Composable () -> Unit)? = null,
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
                    delay(20)
                    reveal.animateTo(1f, tween(380, easing = SpreadRevealEasing))
                }
            }
            var spreadDragX by remember(card.key) { mutableFloatStateOf(0f) }
            val containerWidthPx = with(density) { maxWidth.toPx() }.coerceAtLeast(1f)
            val halfShiftPx = with(density) { (minOf(MaxCardWidth, (maxWidth - 20.dp) / 2f) / 2f + 10.dp).toPx() }
            val (prevKey, nextKey) = BookletPaging.neighbours(effectiveKeys, card.key, wrapPaging)

            Column(
                Modifier.widthIn(max = MaxCardWidth * 2 + 20.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                if (leadingTopBarAction != null) {
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        leadingTopBarAction()
                    }
                }
                Row(
                    Modifier
                        .fillMaxWidth()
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
                                val projected = spreadDragX + velocity * 0.22f
                                val commitPx = with(density) { 34.dp.toPx() }
                                val effectiveDx = if (abs(spreadDragX) >= commitPx) spreadDragX else projected
                                val step = BookletPaging.step(
                                    BookletState(effectiveKeys, card.key, CardSide.Front, spread = true, wrap = wrapPaging),
                                    BookletPaging.direction(effectiveDx),
                                )
                                if ((abs(spreadDragX) >= commitPx || abs(projected) >= containerWidthPx * 0.28f) && step is PageStep.Page) {
                                    haptics.performHapticFeedback(HapticFeedbackType.SegmentFrequentTick)
                                    spreadDragX = 0f
                                    onPageToSubstance?.invoke(step.key, false)
                                } else {
                                    scope.launch {
                                        val start = spreadDragX
                                        Animatable(start).animateTo(0f, spring(0.84f, Spring.StiffnessMedium)) {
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
                    horizontalArrangement = Arrangement.spacedBy(16.dp),
                ) {
                    val frontMod = Modifier
                        .weight(1f)
                        .zIndex(2f)
                        .graphicsLayer {
                            val p = reveal.value
                            translationX = halfShiftPx * (1f - p)
                        }
                    val backMod = Modifier
                        .weight(1f)
                        .zIndex(1f)
                        .graphicsLayer {
                            val p = reveal.value
                            translationX = -halfShiftPx * (1f - p)
                            translationY = 8.dp.toPx() * (1f - p)
                            val s = 0.955f + 0.045f * p
                            scaleX = s
                            scaleY = s
                            rotationY = -14f * (1f - p)
                            cameraDistance = 14f * density.density
                            alpha = p
                        }
                    CardFront(
                        card = card,
                        moleculeAsset = moleculeAsset,
                        showFlipButton = false,
                        onFlip = {},
                        onOpenDetail = onOpenDetail,
                        modifier = frontMod,
                        receded = overlayDepth > 0,
                    )
                    CardBack(
                        card = card,
                        showFlipButton = false,
                        onFlip = {},
                        onOpenDetail = onOpenDetail,
                        onSelectCombo = onSelectCombo,
                        onPickCountry = onPickCountry,
                        modifier = backMod,
                        receded = overlayDepth > 0,
                    )
                }
            }
        } else {
            SingleCard(
                card = card,
                moleculeAsset = moleculeAsset,
                initialBack = initialBack,
                orderedKeys = effectiveKeys,
                wrapPaging = wrapPaging,
                overlayDepth = overlayDepth,
                onOpenDetail = onOpenDetail,
                onSelectCombo = onSelectCombo,
                onPickCountry = onPickCountry,
                onPageToSubstance = onPageToSubstance,
                leadingTopBarAction = leadingTopBarAction,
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
    overlayDepth: Int,
    onOpenDetail: (CardDetail) -> Unit,
    onSelectCombo: (String) -> Unit,
    onPickCountry: () -> Unit,
    onPageToSubstance: ((String, Boolean) -> Unit)?,
    leadingTopBarAction: (@Composable () -> Unit)?,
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
    var gestureStartSide by remember(card.key) { mutableStateOf(if (initialBack) CardSide.Back else CardSide.Front) }
    var widthPx by remember { mutableFloatStateOf(1f) }

    // Derived boolean: SingleCard only recomposes ONCE at the 90° crossing, never on every animation frame.
    val showingBack by remember(angle) {
        derivedStateOf { CardFlipGeometry.isBack(angle.value + dragAngle) }
    }
    val totalAngleProvider: () -> Float = remember(angle) { { angle.value + dragAngle } }
    val holoAngleProvider = remember(angle) { HologramAngleProvider { angle.value + dragAngle } }

    val reduceMotion = Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f
    val thicknessPx = with(density) { CardThickness.toPx() }
    val (prevKey, nextKey) = BookletPaging.neighbours(orderedKeys, card.key, wrapPaging)

    /**
     * Snappy, velocity-aware 180° turn anchored to `angle.targetValue` so swipes
     * past 90° or rapid mid-flight taps always land on the intended face immediately.
     */
    fun flip(direction: Int, initialVelocityDeg: Float = 0f) {
        val baseStep = (angle.targetValue / 180f).roundToInt()
        val target = (baseStep + direction) * 180f
        val start = angle.value + dragAngle
        dragAngle = 0f
        dragOffsetX = 0f
        rawDragDx = 0f
        scope.launch {
            angle.snapTo(start)
            if (reduceMotion) {
                angle.snapTo(target)
            } else {
                angle.animateTo(
                    targetValue = target,
                    animationSpec = spring(
                        dampingRatio = 0.88f,
                        stiffness = 520f,
                    ),
                    initialVelocity = initialVelocityDeg,
                )
            }
        }
        haptics.performHapticFeedback(HapticFeedbackType.SegmentFrequentTick)
    }

    fun flipToSide(wantBack: Boolean) {
        val targetIsBack = CardFlipGeometry.isBack(angle.targetValue)
        if (targetIsBack == wantBack) return
        flip(direction = if (wantBack) -1 else 1)
    }

    fun spin() {
        if (reduceMotion) return
        haptics.performHapticFeedback(HapticFeedbackType.LongPress)
        val start = angle.value + dragAngle
        val baseTarget = (angle.targetValue / 180f).roundToInt() * 180f
        dragAngle = 0f
        scope.launch {
            angle.snapTo(start)
            angle.animateTo(baseTarget + 360f, tween(850, easing = SpinEasing))
        }
    }

    fun springBack() {
        val startAngle = dragAngle
        val startOffset = dragOffsetX
        rawDragDx = 0f
        if (startAngle != 0f) {
            scope.launch {
                Animatable(startAngle).animateTo(0f, spring(0.84f, Spring.StiffnessMedium)) {
                    dragAngle = value
                }
            }
        }
        if (startOffset != 0f) {
            scope.launch {
                Animatable(startOffset).animateTo(0f, spring(0.84f, Spring.StiffnessMedium)) {
                    dragOffsetX = value
                }
            }
        }
    }

    Column(
        modifier.fillMaxWidth(),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Row(
            Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            if (leadingTopBarAction != null) {
                leadingTopBarAction()
                Spacer(Modifier.weight(1f))
            } else {
                Spacer(Modifier.weight(1f))
            }

            // Sleek web-accurate `.psy-deck__tabs` capsule (`[ ⚖ Dose | 🛡 Safety ]`)
            Row(
                Modifier
                    .background(PsyColors.fg.copy(alpha = 0.05f), CircleShape)
                    .border(1.dp, PsyColors.fg.copy(alpha = 0.12f), CircleShape)
                    .padding(3.dp)
                    .testTag("side-picker"),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(2.dp),
            ) {
                listOf(
                    false to ("card.faceDose" to "scales-fill"),
                    true to ("card.faceSafety" to "shield-warning-fill"),
                ).forEach { (back, label) ->
                    val selected = showingBack == back
                    Surface(
                        onClick = { flipToSide(wantBack = back) },
                        shape = CircleShape,
                        color = if (selected) PsyColors.fg else Color.Transparent,
                        contentColor = if (selected) PsyColors.ink else PsyColors.fgMute,
                        modifier = Modifier
                            .defaultMinSize(minHeight = 30.dp)
                            .testTag(if (back) "side-safety" else "side-dose"),
                    ) {
                        Row(
                            Modifier.padding(horizontal = 12.dp, vertical = 5.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(5.dp),
                        ) {
                            PhIcon(label.second, size = 14.dp, tint = if (selected) PsyColors.ink else PsyColors.fgMute)
                            Text(pack.t(label.first), fontWeight = FontWeight.Bold, fontSize = 13.sp, maxLines = 1)
                        }
                    }
                }
            }

            Spacer(Modifier.weight(1f))
            if (leadingTopBarAction != null) {
                Spacer(Modifier.size(36.dp))
            }
        }

        // Strict A6 (105:148) 3D card stage: both faces share identical geometry, zero height-jump layout thrash.
        Box(
            Modifier
                .fillMaxWidth()
                .aspectRatio(A6CardAspect)
                .onSizeChanged { widthPx = it.width.toFloat().coerceAtLeast(1f) }
                .testTag("card-deck")
                .graphicsLayer {
                    val ox = dragOffsetX
                    translationX = ox
                    rotationZ = (ox / widthPx) * 3.5f
                    alpha = (1f - (abs(ox) / widthPx) * 0.42f).coerceIn(0.58f, 1f)
                }
                .draggable(
                    orientation = Orientation.Horizontal,
                    onDragStarted = {
                        rawDragDx = 0f
                        gestureStartSide = if (CardFlipGeometry.isBack(angle.targetValue)) CardSide.Back else CardSide.Front
                    },
                    state = rememberDraggableState { delta ->
                        rawDragDx += delta
                        val dir = BookletPaging.direction(rawDragDx)
                        val step = BookletPaging.step(
                            BookletState(orderedKeys, card.key, gestureStartSide, spread = false, wrap = wrapPaging),
                            dir,
                        )
                        when (step) {
                            is PageStep.Flip -> {
                                dragOffsetX = 0f
                                dragAngle = (rawDragDx / widthPx * 195f).coerceIn(-172f, 172f)
                            }
                            is PageStep.Page, PageStep.None -> {
                                dragAngle = 0f
                                dragOffsetX = BookletPaging.dragOffset(rawDragDx, step, widthPx)
                            }
                        }
                    },
                    onDragStopped = { velocity ->
                        val dxPx = rawDragDx
                        val projected = dxPx + velocity * 0.24f
                        val commitPx = with(density) { 32.dp.toPx() }
                        val effectiveDx = if (abs(dxPx) >= commitPx) dxPx else projected
                        val dir = BookletPaging.direction(effectiveDx)
                        val step = BookletPaging.step(
                            BookletState(orderedKeys, card.key, gestureStartSide, spread = false, wrap = wrapPaging),
                            dir,
                        )
                        if (abs(dxPx) >= commitPx || abs(projected) >= widthPx * 0.28f) {
                            when (step) {
                                is PageStep.Flip -> {
                                    val angularVelocity = (velocity / widthPx * 195f).coerceIn(-1800f, 1800f)
                                    flip(dir.delta, initialVelocityDeg = angularVelocity)
                                }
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
                            flipToSide(wantBack = !showingBack)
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
            CardEdgeSpine(
                card = card,
                totalAngleProvider = totalAngleProvider,
                thicknessPx = thicknessPx,
                reduceMotion = reduceMotion,
            )
            Face(
                totalAngleProvider = totalAngleProvider,
                back = false,
                isInteractive = !showingBack,
                thicknessPx = thicknessPx,
                reduceMotion = reduceMotion,
            ) {
                CardFront(
                    card = card,
                    moleculeAsset = moleculeAsset,
                    showFlipButton = true,
                    onFlip = { flipToSide(wantBack = true) },
                    onOpenDetail = onOpenDetail,
                    onSpin = ::spin,
                    angleProvider = holoAngleProvider,
                    receded = overlayDepth > 0,
                )
            }
            Face(
                totalAngleProvider = totalAngleProvider,
                back = true,
                isInteractive = showingBack,
                thicknessPx = thicknessPx,
                reduceMotion = reduceMotion,
            ) {
                CardBack(
                    card = card,
                    showFlipButton = true,
                    onFlip = { flipToSide(wantBack = false) },
                    onOpenDetail = onOpenDetail,
                    onSelectCombo = onSelectCombo,
                    onPickCountry = onPickCountry,
                    onSpin = ::spin,
                    angleProvider = holoAngleProvider,
                    receded = overlayDepth > 0,
                )
            }
        }
    }
}

/**
 * Single draw-phase cardstock spine bridging the ~85°–95° edge-on moment with zero Composable allocations.
 */
@Composable
private fun CardEdgeSpine(
    card: SubstanceCard,
    totalAngleProvider: () -> Float,
    thicknessPx: Float,
    reduceMotion: Boolean,
) {
    if (reduceMotion) return
    val rawHue = PsyColors.group(card.group)
    val hue = if (card.isUnreviewed) desaturate(rawHue, 0.36f) else rawHue
    val rimColor = remember(hue, card.isUnreviewed) {
        if (card.isUnreviewed) PsyColors.unreviewedFg else lerp(hue, Color.White, 0.22f)
    }
    val coreColor = remember(hue) { lerp(Color(0xFF222228), hue, 0.16f) }

    Spacer(
        Modifier
            .fillMaxSize()
            .clearAndSetSemantics {}
            .drawBehind {
                val faceAngle = CardFlipGeometry.visibleFaceAngle(totalAngleProvider())
                val spineAlpha = CardFlipGeometry.spineAlpha(faceAngle, reduceMotion = false)
                if (spineAlpha <= 0.01f) return@drawBehind
                val reveal = CardFlipGeometry.edgeReveal(faceAngle)
                val w = (thicknessPx * (0.65f + 0.5f * reveal)).coerceAtLeast(2f)
                val left = (size.width - w) * 0.5f
                val corner = CornerRadius(w * 0.5f, w * 0.5f)
                drawRoundRect(
                    color = coreColor.copy(alpha = spineAlpha),
                    topLeft = Offset(left, 0f),
                    size = Size(w, size.height),
                    cornerRadius = corner,
                )
                drawRoundRect(
                    color = rimColor.copy(alpha = spineAlpha * 0.45f),
                    topLeft = Offset(left, 0f),
                    size = Size(w, size.height),
                    cornerRadius = corner,
                    style = Stroke(width = 1.dp.toPx()),
                )
            },
    )
}

@Composable
private fun Face(
    totalAngleProvider: () -> Float,
    back: Boolean,
    isInteractive: Boolean,
    thicknessPx: Float,
    reduceMotion: Boolean,
    content: @Composable () -> Unit,
) {
    val density = LocalDensity.current.density
    Box(
        Modifier
            .fillMaxSize()
            .zIndex(if (isInteractive) 1f else 0f)
            .graphicsLayer {
                val effectiveAngle = CardFlipGeometry.normalizedFaceAngle(totalAngleProvider(), back)
                val visible = cos(Math.toRadians(effectiveAngle.toDouble())) > 0.0
                rotationY = if (reduceMotion || !visible) 0f else effectiveAngle
                cameraDistance = 15f * density
                translationX = if (visible) CardFlipGeometry.faceShiftPx(effectiveAngle, thicknessPx, reduceMotion) else 0f
                alpha = if (visible) 1f else 0f
            }
            .drawWithContent {
                val effectiveAngle = CardFlipGeometry.normalizedFaceAngle(totalAngleProvider(), back)
                if (cos(Math.toRadians(effectiveAngle.toDouble())) > 0.0) {
                    drawContent()
                }
            }
            .then(if (isInteractive) Modifier else Modifier.clearAndSetSemantics {}),
    ) {
        content()
    }
}

/**
 * Physical framed A6 card (`105 : 148`, web `.psy-face` + `.psy-face__sheet`):
 * - Always maintains the exact `105 : 148` A6 aspect ratio.
 * - Normalizes internal card `LocalDensity` to a canonical `420dp` A6 coordinate system
 *   (like web `--card-em`) so typography, dose-scale labels, and bento rows hold their
 *   exact proportions across every phone, tablet, and stack preview without stretching.
 * - Includes a single-pass overflow safety fit on the inner sheet so extra-dense localized
 *   cards never clip their footer.
 */
@Composable
fun CardSurface(
    card: SubstanceCard,
    front: Boolean,
    header: @Composable () -> Unit,
    modifier: Modifier = Modifier,
    showsShadow: Boolean = true,
    angleProvider: HologramAngleProvider = HologramAngleProvider.Rest,
    receded: Boolean = false,
    content: @Composable () -> Unit,
) {
    val unreviewed = card.isUnreviewed
    val rawHue = PsyColors.group(card.group)
    val hue = if (unreviewed) desaturate(rawHue, 0.36f) else rawHue
    val frameColor = if (front) PsyColors.frameHue(card.group, unreviewed) else PsyColors.backFrameHue(card.group, unreviewed)
    val faceColor = if (front) PsyColors.face(card.group, unreviewed) else PsyColors.backFace(card.group, unreviewed)
    val hologramRes = GeneratedHolograms.bySlug[card.slug]

    BoxWithConstraints(
        modifier
            .fillMaxWidth()
            .aspectRatio(A6CardAspect),
    ) {
        val widthPx = constraints.maxWidth.toFloat().coerceAtLeast(1f)
        val canonicalDensity = remember(widthPx) {
            Density(
                density = (widthPx / CanonicalCardWidthDp).coerceAtLeast(0.25f),
                fontScale = 1f,
            )
        }

        CompositionLocalProvider(LocalDensity provides canonicalDensity) {
            val outerShape = RoundedCornerShape(CardCornerRadius)
            val innerShape = RoundedCornerShape(CardInnerRadius)
            val borderMod = if (unreviewed) {
                Modifier.dashedBorder(PsyColors.unreviewedBorder, cornerRadius = CardCornerRadius, strokeWidth = 1.5.dp, dashLength = 7.dp, gapLength = 5.dp)
            } else {
                Modifier.border(1.dp, lerp(frameColor, Color.White, if (front) 0.18f else 0.14f), outerShape)
            }

            Column(
                Modifier
                    .fillMaxSize()
                    .then(if (showsShadow) Modifier.shadow(16.dp, outerShape, ambientColor = Color.Black, spotColor = Color.Black) else Modifier)
                    .clip(outerShape)
                    .background(PsyColors.frameBrush(card.group, front = front, unreviewed = unreviewed))
                    .then(borderMod)
                    .padding(start = CardFramePad, end = CardFramePad, bottom = CardFramePad),
            ) {
                header()
                Box(
                    Modifier
                        .fillMaxWidth()
                        .weight(1f)
                        .clip(innerShape)
                        .background(faceColor)
                        .drawBehind {
                            if (front) {
                                drawRect(
                                    Brush.radialGradient(
                                        listOf(hue.copy(alpha = if (unreviewed) 0.08f else 0.14f), Color.Transparent),
                                        center = Offset(size.width, 0f),
                                        radius = size.width * 1.1f,
                                    ),
                                )
                            } else {
                                drawRect(
                                    Brush.radialGradient(
                                        listOf(hue.copy(alpha = if (unreviewed) 0.05f else 0.09f), Color.Transparent),
                                        center = Offset.Zero,
                                        radius = size.width * 0.9f,
                                    ),
                                )
                            }
                        }
                        .border(1.dp, Color.Black.copy(alpha = 0.28f), innerShape),
                ) {
                    if (!front) HatchPattern(PsyColors.fg.copy(alpha = 0.022f), Modifier.matchParentSize(), spacing = 11.dp)
                    FittedA6SheetContent(content)
                    HologramSheetOverlay(
                        hologramRes = hologramRes,
                        front = front,
                        hue = hue,
                        angleProvider = angleProvider,
                        receded = receded,
                        modifier = Modifier.matchParentSize(),
                    )
                }
            }
        }
    }
}

/**
 * Measures the sheet column once at `(sheetWidth, minHeight = sheetHeight, maxHeight = Infinity)`.
 * Standard faces fill `sheetHeight` natively (`scale = 1f`); ultra-dense localized faces
 * scale uniformly inside the sheet so nothing ever clips or stretches the A6 card frame.
 */
@Composable
private fun FittedA6SheetContent(content: @Composable () -> Unit) {
    Layout(content = content, modifier = Modifier.fillMaxSize()) { measurables, constraints ->
        val m = measurables.firstOrNull()
            ?: return@Layout layout(constraints.maxWidth, constraints.maxHeight) {}
        val w = constraints.maxWidth
        val h = constraints.maxHeight
        val placeable = m.measure(
            Constraints(
                minWidth = w,
                maxWidth = w,
                minHeight = h,
                maxHeight = Constraints.Infinity,
            ),
        )
        layout(w, h) {
            if (placeable.height <= h + 2 || h <= 0) {
                placeable.placeRelative(0, 0)
            } else {
                val fit = h.toFloat() / placeable.height.toFloat()
                placeable.placeRelativeWithLayer(0, 0) {
                    scaleX = fit
                    scaleY = fit
                    transformOrigin = TransformOrigin(0.5f, 0f)
                }
            }
        }
    }
}
