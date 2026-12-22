package cards.psy.app.ui.card

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.platform.LocalContext
import java.util.Calendar
import kotlin.math.PI
import kotlin.math.atan2
import kotlin.math.floor
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlin.math.roundToInt
import cards.psy.app.data.DoseChart
import cards.psy.app.data.DoseRow
import cards.psy.app.data.EffectCurveData
import cards.psy.app.data.EffectPhase
import cards.psy.app.data.GableRow
import cards.psy.app.data.PersonalDoseMath
import cards.psy.app.ui.LocalPack
import cards.psy.app.ui.components.LabelLayout
import cards.psy.app.ui.components.PhIcon
import cards.psy.app.ui.theme.PsyColors
import cards.psy.app.ui.theme.hexColor
import cards.psy.app.ui.theme.hsl
import kotlin.math.log10
import kotlin.math.max
import kotlin.math.min

private val ScaleLabelStyle = TextStyle(fontSize = 11.5.sp, fontWeight = FontWeight.ExtraBold)
private val ScaleTickStyle = TextStyle(fontSize = 12.sp, fontWeight = FontWeight.SemiBold, fontFeatureSettings = "tnum")

/**
 * Linear dose chart (web `card/DoseScale.astro`): coloured ranges sitting on
 * a continuous line with a dotted bracket under each range, level names
 * above and boundary amounts below, placed without collisions against the
 * real text widths.
 */
@Composable
fun DoseScale(
    chart: DoseChart,
    modifier: Modifier = Modifier,
    face: Color = PsyColors.ink2,
    weightKg: Double? = null,
    markerValue: Double? = null,
) {
    val pack = LocalPack.current
    val description = remember(chart) {
        chart.labels.zip(chart.segments).joinToString(", ") { (label, segment) -> "${label.text}: ${segment.amount}" }
    }
    val markerFraction by animateFloatAsState(
        targetValue = markerValue?.let { min(1.0, it / chart.scaleMax).toFloat() } ?: -1f,
        label = "marker",
    )

    Column(modifier.fillMaxWidth().semantics { contentDescription = description }) {
        SpreadRow(chart.labels.map { it.pos }, chart.labels.map { it.priority }, gap = 6.dp) {
            chart.labels.forEach { label ->
                Text(label.text.lowercase(), style = ScaleLabelStyle, color = hexColor(label.color), maxLines = 1, softWrap = false)
            }
        }
        DoseTrack(
            chart,
            face,
            markerFraction = { markerFraction },
            Modifier.padding(top = 4.dp, bottom = 2.dp).fillMaxWidth().height(TrackHeight + BracketGap + BracketHeight),
        )
        SpreadRow(chart.ticks.map { it.pos }, chart.ticks.map { it.priority }, gap = 7.dp) {
            chart.ticks.forEach { tick ->
                val text = if (chart.perKg && weightKg != null) "${pack.number(PersonalDoseMath.perKgToMg(tick.value, weightKg))}${tick.suffix}" else tick.text
                Text(text, style = ScaleTickStyle, color = PsyColors.inkSoft, maxLines = 1, softWrap = false)
            }
        }
    }
}

private val TrackHeight = 9.dp
private val BracketHeight = 4.dp
private val BracketGap = 2.dp

/** Positions each child centred at x% of the row (web `left: var(--x)` + translateX(-50%)). */
@Composable
fun PlacedRow(xs: List<Double>, content: @Composable () -> Unit) {
    Layout(content, Modifier.fillMaxWidth()) { measurables, constraints ->
        val placeables = measurables.map { it.measure(constraints.copy(minWidth = 0)) }
        layout(constraints.maxWidth, placeables.maxOfOrNull { it.height } ?: 0) {
            placeables.forEachIndexed { index, placeable ->
                val center = (xs.getOrElse(index) { 0.0 } / 100 * constraints.maxWidth).toInt()
                placeable.placeRelative(center - placeable.width / 2, 0)
            }
        }
    }
}

/**
 * Centres each child at its position (0–100) and nudges neighbours apart so
 * they never touch, from their measured widths. When even that cannot fit, the
 * lowest priorities are left out.
 */
@Composable
private fun SpreadRow(positions: List<Double>, priorities: List<Int>, gap: Dp, content: @Composable () -> Unit) {
    Layout(content, Modifier.fillMaxWidth()) { measurables, constraints ->
        val placeables = measurables.map { it.measure(constraints.copy(minWidth = 0)) }
        val width = constraints.maxWidth
        fun pct(px: Int) = px * 100.0 / width.coerceAtLeast(1)
        layout(width, placeables.maxOfOrNull { it.height } ?: 0) {
            LabelLayout.spread(
                placeables.mapIndexed { i, placeable -> LabelLayout.Box(positions[i], pct(placeable.width), priorities[i]) },
                gap = pct(gap.roundToPx()),
            ).forEach { placed ->
                val placeable = placeables[placed.index]
                placeable.placeRelative((placed.x / 100 * width).roundToInt() - placeable.width / 2, 0)
            }
        }
    }
}

@Composable
private fun DoseTrack(chart: DoseChart, face: Color, markerFraction: () -> Float, modifier: Modifier) {
    Canvas(modifier) {
        val h = TrackHeight.toPx()
        val lineH = h * 0.45f
        drawRoundRect(
            PsyColors.fg.copy(alpha = 0.11f),
            topLeft = Offset(-3.dp.toPx(), (h - lineH) / 2),
            size = Size(size.width + 6.dp.toPx(), lineH),
            cornerRadius = CornerRadius(lineH / 2),
        )
        val half = 0.5.dp.toPx()
        val dots = PathEffect.dashPathEffect(floatArrayOf(1.5.dp.toPx(), 1.8.dp.toPx()))
        for (segment in chart.segments) {
            if (segment.isPoint) continue
            val x0 = size.width * (segment.left / 100).toFloat()
            val x1 = x0 + max(size.width * (segment.width / 100).toFloat(), h)
            val top = h + BracketGap.toPx()
            val bottom = top + BracketHeight.toPx()
            val bracket = Path().apply {
                moveTo(x0 + half, top)
                lineTo(x0 + half, bottom)
                lineTo(if (segment.openEnd) x1 - h else x1 - half, bottom)
                if (!segment.openEnd) lineTo(x1 - half, top)
            }
            drawPath(bracket, hexColor(segment.color).copy(alpha = 0.6f), style = Stroke(1.dp.toPx(), pathEffect = dots))
        }
        val ring = max(1.5.dp.toPx(), h * 0.2f)
        for (segment in chart.segments) {
            val color = hexColor(segment.color)
            val x = size.width * (segment.left / 100).toFloat()
            if (segment.isPoint) {
                val r = h * 0.62f
                drawCircle(face, r + ring, Offset(x, h / 2))
                drawCircle(color, r, Offset(x, h / 2))
                continue
            }
            val w = max(size.width * (segment.width / 100).toFloat(), h)
            if (segment.openEnd) {
                val shape = Path().apply {
                    addRoundRect(
                        RoundRect(
                            left = x, top = 0f, right = x + w, bottom = h,
                            topLeftCornerRadius = CornerRadius(h / 2), bottomLeftCornerRadius = CornerRadius(h / 2),
                        ),
                    )
                }
                clipPath(shape) {
                    var dash = x
                    val period = h * 0.95f
                    while (dash < x + w) {
                        drawRect(color, Offset(dash, 0f), Size(period * 0.55f, h))
                        dash += period
                    }
                    drawRect(
                        Brush.horizontalGradient(0f to color, 0.45f to color, 1f to color.copy(alpha = 0f), startX = x, endX = x + w),
                        Offset(x, 0f),
                        Size(w, h),
                    )
                }
            } else {
                drawRoundRect(face, Offset(x - ring, -ring), Size(w + ring * 2, h + ring * 2), CornerRadius(h / 2 + ring))
                drawRoundRect(color, Offset(x, 0f), Size(w, h), CornerRadius(h / 2))
            }
        }
        val marker = markerFraction()
        if (marker >= 0f) {
            val center = Offset(size.width * marker, h / 2)
            drawCircle(face, h * 0.95f, center)
            drawCircle(PsyColors.fg, h * 0.72f, center, style = Stroke(3.dp.toPx()))
        }
    }
}

/** Compact 26+6 bar sparkline on the card front's "Effects over time" tile, with Bicycle Day (19 April) Easter egg on LSD. */
@Composable
fun EffectCurveSparkline(
    curve: EffectCurveData,
    hue: Color,
    modifier: Modifier = Modifier,
    isLsd: Boolean = false,
    preview: Boolean = false,
) {
    val context = LocalContext.current
    val isBicycleDay = remember {
        val cal = Calendar.getInstance()
        cal.get(Calendar.MONTH) == Calendar.APRIL && cal.get(Calendar.DAY_OF_MONTH) == 19
    }
    val reduceMotion = android.provider.Settings.Global.getFloat(
        context.contentResolver,
        android.provider.Settings.Global.ANIMATOR_DURATION_SCALE,
        1f,
    ) == 0f
    val showBike = isLsd && !preview && !reduceMotion && isBicycleDay
    val bikeProgress = remember { Animatable(0f) }
    LaunchedEffect(showBike) {
        if (showBike) {
            kotlinx.coroutines.delay(400)
            bikeProgress.animateTo(1f, tween(5600, easing = LinearEasing))
        }
    }

    Canvas(modifier.fillMaxWidth()) {
        val count = curve.bars.size
        if (count == 0) return@Canvas
        val gap = 1.6.dp.toPx()
        // A pause before the after-effects sets the tail apart from the main effects.
        val tailStart = curve.bars.indexOfFirst { it.phase == EffectPhase.after }
        val tailGap = if (tailStart > 0) 7.dp.toPx() else 0f
        val barW = ((size.width - tailGap - gap * (count - 1)) / count).coerceAtLeast(1.5.dp.toPx())
        val radius = CornerRadius(barW / 2f)
        curve.bars.forEachIndexed { i, bar ->
            val h = (size.height * bar.height).coerceAtLeast(3.dp.toPx())
            val x = i * (barW + gap) + if (tailStart in 1..i) tailGap else 0f
            drawRoundRect(
                color = PsyColors.phaseColor(bar.phase, hue),
                topLeft = Offset(x, size.height - h),
                size = Size(barW, h),
                cornerRadius = radius,
            )
        }

        if (showBike && count >= 2 && bikeProgress.value > 0f && bikeProgress.value < 1f) {
            val t = bikeProgress.value
            val fIndex = t * (count - 1)
            val i0 = floor(fIndex).toInt().coerceIn(0, count - 1)
            val i1 = (i0 + 1).coerceIn(0, count - 1)
            val frac = fIndex - i0
            val h0 = curve.bars[i0].height
            val h1 = curve.bars[i1].height
            val y = size.height - (size.height * (h0 + (h1 - h0) * frac)).coerceAtLeast(3.dp.toPx())
            val x = size.width * t
            val dx = (size.width / (count - 1)).coerceAtLeast(1f)
            val dy = -(h1 - h0) * size.height
            val slope = (atan2(dy, dx) * 180.0 / PI).toFloat().coerceIn(-32f, 32f)
            val alpha = minOf(1f, t / 0.08f) * minOf(1f, (1f - t) / 0.08f)
            val bikeW = 16.dp.toPx()
            val bikeH = 11.dp.toPx()
            val sx = bikeW / 24f
            val sy = bikeH / 16f

            translate(left = x - bikeW / 2f, top = (y - bikeH).coerceAtLeast(0f)) {
                rotate(degrees = slope, pivot = Offset(bikeW / 2f, bikeH)) {
                    val stroke = Stroke(width = 1.3.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round)
                    val color = PsyColors.fg.copy(alpha = alpha)
                    drawCircle(color, 3.9f * sx, Offset(5f * sx, 11f * sy), style = stroke)
                    drawCircle(color, 3.9f * sx, Offset(19f * sx, 11f * sy), style = stroke)
                    val frame = Path().apply {
                        moveTo(5f * sx, 11f * sy)
                        lineTo(9f * sx, 4.5f * sy)
                        lineTo(16f * sx, 4.5f * sy)
                        lineTo(19f * sx, 11f * sy)
                        moveTo(9f * sx, 4.5f * sy)
                        lineTo(11.6f * sx, 11f * sy)
                        lineTo(5f * sx, 11f * sy)
                        moveTo(11.6f * sx, 11f * sy)
                        lineTo(16f * sx, 4.5f * sy)
                        moveTo(7.6f * sx, 3.6f * sy)
                        lineTo(10.6f * sx, 3.6f * sy)
                        moveTo(15.4f * sx, 2.8f * sy)
                        lineTo(17.8f * sx, 2.8f * sy)
                    }
                    drawPath(frame, color, style = stroke)
                }
            }
        }
    }
}

/** Structured level/amount pills for each route in the `doses` detail modal. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun DoseSegmentGrid(chart: DoseChart, modifier: Modifier = Modifier) {
    val pack = LocalPack.current
    FlowRow(
        modifier = modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        chart.segments.forEach { seg ->
            val color = hexColor(seg.color)
            Column(
                Modifier
                    .background(PsyColors.fg.copy(alpha = 0.05f), RoundedCornerShape(10.dp))
                    .border(1.dp, PsyColors.tileEdge, RoundedCornerShape(10.dp))
                    .padding(horizontal = 10.dp, vertical = 6.dp),
                verticalArrangement = Arrangement.spacedBy(2.dp),
            ) {
                Text(pack.t("doseChart.${seg.level}").lowercase(), fontSize = 11.sp, fontWeight = FontWeight.ExtraBold, color = color)
                Text(seg.amount, fontSize = 12.sp, fontWeight = FontWeight.Bold, color = PsyColors.fg)
            }
        }
    }
}

/** Unchartable doses as a compact two-column list (web `.psy-dose-list`). */
@Composable
fun DoseList(rows: List<DoseRow>, modifier: Modifier = Modifier) {
    Column(modifier, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        rows.chunked(2).forEach { pair ->
            Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                pair.forEach { row ->
                    Row(Modifier.weight(1f)) {
                        Text(row.level.lowercase(), color = PsyColors.cardMute, fontSize = 13.sp)
                        Spacer(Modifier.weight(1f))
                        Text(row.amount, color = PsyColors.fg, fontSize = 13.sp, fontWeight = FontWeight.Bold)
                    }
                }
                if (pair.size == 1) Spacer(Modifier.weight(1f))
            }
        }
    }
}

/** Route name with its icon and the unit chip (web `.psy-route`). */
@Composable
fun RouteLabel(chart: DoseChart, unitOverride: String? = null) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(3.5.dp)) {
        PhIcon(chart.routeIcon, size = 14.dp, tint = PsyColors.cardMute)
        Text(
            chart.routeLabel.replaceFirstChar { it.uppercase() },
            fontSize = 13.sp,
            fontWeight = FontWeight.Bold,
            color = PsyColors.fg,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
        val unit = unitOverride ?: chart.unit
        if (chart.chartable && unit != null) {
            Text(
                unit,
                fontSize = 11.5.sp,
                fontWeight = FontWeight.SemiBold,
                color = PsyColors.cardMute,
                maxLines = 1,
                modifier = Modifier
                    .background(PsyColors.fg.copy(alpha = 0.08f), RoundedCornerShape(5.dp))
                    .padding(horizontal = 4.5.dp, vertical = 1.dp),
            )
        }
    }
}

/**
 * Gable (2004) safety ratios — lethal dose ÷ usual dose — on a log scale
 * (web `card/MarginChart.astro`). Extrapolated values are dashed.
 */
@Composable
fun GableChart(rows: List<GableRow>, current: String) {
    val pack = LocalPack.current
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        rows.sortedBy { it.ratio }.forEach { row ->
            val isCurrent = row.key == current
            Row(
                Modifier
                    .fillMaxWidth()
                    .background(if (isCurrent) PsyColors.fg.copy(alpha = 0.1f) else Color.Transparent, RoundedCornerShape(8.dp))
                    .padding(horizontal = 6.dp, vertical = 3.dp)
                    .semantics(mergeDescendants = true) {},
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Text(
                    row.label,
                    fontSize = 13.sp,
                    fontWeight = if (isCurrent) FontWeight.Black else FontWeight.Medium,
                    color = if (isCurrent) PsyColors.fg else PsyColors.inkSoft,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.width(118.dp),
                )
                BoxWithConstraints(Modifier.weight(1f).height(22.dp)) {
                    val fraction = max(0.06f, (log10(row.ratio) / 3).toFloat())
                    val hue = PsyColors.marginHue(row.ratio)
                    val shape = RoundedCornerShape(5.dp)
                    val barModifier = Modifier.width(max(maxWidth.value * fraction, 46f).dp).height(22.dp)
                    val text = "${if (row.atLeast) ">" else ""}${pack.number(row.ratio)}×"
                    Box(
                        if (row.extrapolated) {
                            barModifier
                                .background(hsl(hue, 0.72f, 0.5f, 0.35f), shape)
                                .drawWithContent {
                                    drawContent()
                                    drawRoundRect(
                                        hsl(hue, 0.72f, 0.58f),
                                        cornerRadius = CornerRadius(5.dp.toPx()),
                                        style = Stroke(1.5.dp.toPx(), pathEffect = PathEffect.dashPathEffect(floatArrayOf(8f, 6f))),
                                    )
                                }
                        } else {
                            barModifier.background(hsl(hue, 0.72f, 0.5f), shape)
                        },
                        contentAlignment = Alignment.CenterEnd,
                    ) {
                        Text(
                            text,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Black,
                            color = if (row.extrapolated) PsyColors.fg else PsyColors.ink,
                            modifier = Modifier.padding(horizontal = 6.dp),
                        )
                    }
                }
            }
        }
    }
}
