package cards.psy.app.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableDoubleStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cards.psy.app.ui.theme.PsyColors
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin

/**
 * Animated Liquid Glass lotus splash screen: the centre Dissociative card with
 * the bold symmetrical Ψ appears first, followed by the six side category
 * petals blooming outward pair-by-pair and the PSY.CARDS wordmark rising below.
 */
@Composable
fun PsySplashScreen(reduceMotion: Boolean = false) {
    var elapsed by remember { mutableDoubleStateOf(if (reduceMotion) 1.5 else 0.0) }

    LaunchedEffect(reduceMotion) {
        if (reduceMotion) {
            elapsed = 1.5
            return@LaunchedEffect
        }
        var startNanos = 0L
        while (elapsed < 1.65) {
            withFrameNanos { now ->
                if (startNanos == 0L) startNanos = now
                elapsed = (now - startNanos) / 1_000_000_000.0
            }
        }
    }

    val aura = easeOutCubic(progress(elapsed, 0.35, 0.90)).toFloat()
    val wordP = easeOutCubic(progress(elapsed, 0.68, 0.55)).toFloat()

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.verticalGradient(
                    listOf(Color(0xFF131A26), PsyColors.ink),
                ),
            )
            .drawBehind {
                if (aura > 0.005f) {
                    drawCircle(
                        brush = Brush.radialGradient(
                            colors = listOf(
                                PsyColors.group("dissociative").copy(alpha = 0.18f * aura),
                                PsyColors.group("opioid").copy(alpha = 0.07f * aura),
                                Color.Transparent,
                            ),
                            center = Offset(size.width * 0.5f, size.height * 0.44f),
                            radius = min(size.width, size.height) * 0.55f,
                        ),
                        radius = min(size.width, size.height) * 0.55f,
                        center = Offset(size.width * 0.5f, size.height * 0.44f),
                    )
                }
            }
            .semantics { contentDescription = "psy.cards" },
        contentAlignment = Alignment.Center,
    ) {
        Column(
            modifier = Modifier.offset(y = (-8).dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(20.dp),
        ) {
            Canvas(Modifier.size(width = 224.dp, height = 172.dp)) {
                drawLiquidGlassLotus(elapsed)
            }

            Text(
                text = buildAnnotatedString {
                    append("PSY")
                    withStyle(SpanStyle(color = PsyColors.group("dissociative"))) { append(".") }
                    append("CARDS")
                },
                color = PsyColors.fg,
                fontSize = 24.sp,
                fontWeight = FontWeight.Black,
                letterSpacing = 1.6.sp,
                modifier = Modifier.graphicsLayer {
                    alpha = wordP
                    translationY = (1f - wordP) * 10.dp.toPx()
                },
            )
        }
    }
}

private data class TierPose(
    val roll: Double,
    val arc: Double,
    val pivot: Double,
    val x: Double,
    val y: Double,
    val scale: Double,
)

private data class GlassShades(val hi: Color, val mid: Color, val lo: Color)

private val LotusTiers = listOf(
    TierPose(roll = 0.00, arc = 0.00, pivot = 0.42, x = 0.00, y = 0.455, scale = 1.03),
    TierPose(roll = 0.50, arc = 0.14, pivot = 0.10, x = 0.05, y = 0.365, scale = 0.86),
    TierPose(roll = 0.96, arc = 0.24, pivot = 0.11, x = 0.17, y = 0.365, scale = 0.84),
    TierPose(roll = 1.38, arc = 0.32, pivot = 0.07, x = 0.39, y = 0.375, scale = 0.78),
)

private val GlassPalette = listOf(
    GlassShades(Color(0xFFFFA26B), Color(0xFFF47A42), Color(0xFFD85E2B)),
    GlassShades(Color(0xFFFFD26A), Color(0xFFF9BA3F), Color(0xFFDF9E24)),
    GlassShades(Color(0xFFB8E07A), Color(0xFF99C659), Color(0xFF7CAA3E)),
    GlassShades(Color(0xFF8CCBFF), Color(0xFF63ADDD), Color(0xFF458FC0)),
    GlassShades(Color(0xFFAAB0EA), Color(0xFF898CC8), Color(0xFF6E71AE)),
    GlassShades(Color(0xFFD8A2DA), Color(0xFFB881B9), Color(0xFF9A649B)),
    GlassShades(Color(0xFFFA7BB0), Color(0xFFDD568C), Color(0xFFBE3B70)),
)

private val DrawOrder = intArrayOf(-3, 3, -2, 2, -1, 1, 0)

private fun clamp01(v: Double): Double = min(1.0, max(0.0, v))
private fun progress(t: Double, start: Double, dur: Double): Double = clamp01((t - start) / dur)
private fun easeOutCubic(p: Double): Double = 1.0 - (1.0 - p).pow(3.0)
private fun spring(p: Double, damping: Double = 5.8, freq: Double = 6.5): Double {
    if (p <= 0.0) return 0.0
    if (p >= 1.0) return 1.0
    return 1.0 - exp(-damping * p) * cos(freq * p) * (1.0 - p).pow(0.2)
}

private fun DrawScope.drawLiquidGlassLotus(elapsed: Double) {
    val sc = min(size.width / 256f, size.height / 180f).toDouble()
    val cx = size.width / 2.0
    val baseY = size.height * 0.86

    val heroP = progress(elapsed, 0.04, 0.44)
    val heroAlpha = easeOutCubic(heroP).toFloat()
    val heroLift = ((1.0 - heroAlpha) * 12.0 * sc).toFloat()
    val heroScale = (0.88 + 0.12 * spring(heroP, 6.4, 5.2)).toFloat()

    val psiP = progress(elapsed, 0.16, 0.40)
    val psiAlpha = easeOutCubic(psiP).toFloat()
    val psiScale = 0.78 + 0.22 * spring(psiP, 6.2, 5.5)

    for (index in DrawOrder) {
        val tier = abs(index)
        val shades = GlassPalette[index + 3]

        if (tier == 0) {
            if (heroAlpha <= 0.002f) continue
            val anchorY = (baseY - 52.0 * sc).toFloat()
            withTransform({
                translate(left = 0f, top = heroLift)
                scale(heroScale, heroScale, pivot = Offset(cx.toFloat(), anchorY))
            }) {
                val pose = poseForCard(0, 1.0)
                val (cardPath, bounds) = buildCurvedCardPath(pose, 0.0, cx, baseY, 62.5 * sc)
                val (bevelPath, _) = buildCurvedCardPath(pose, 0.055, cx, baseY, 62.5 * sc)
                drawGlassPetal(cardPath, bounds, shades, 0.78f * heroAlpha, heroAlpha, (2.4 * sc).toFloat())
                drawPath(
                    path = bevelPath,
                    color = Color.White.copy(alpha = 0.24f * heroAlpha),
                    style = Stroke(width = (1.1 * sc).toFloat(), join = StrokeJoin.Round),
                )
                if (psiAlpha > 0.002f) {
                    val psi = buildPsiPath(cx, baseY - 62.5 * sc, 1.03 * sc * psiScale)
                    drawPath(psi, color = Color.White.copy(alpha = psiAlpha * heroAlpha))
                }
            }
        } else {
            val start = 0.46 + (tier - 1) * 0.17
            val p = progress(elapsed, start, 0.78)
            if (p <= 0.002) continue
            val open = spring(p)
            val vis = easeOutCubic(clamp01(p * 3.2)).toFloat()
            val pose = poseForCard(index, open)
            val (cardPath, bounds) = buildCurvedCardPath(pose, 0.0, cx, baseY, 62.5 * sc)
            drawGlassPetal(cardPath, bounds, shades, 0.72f * vis, vis, (1.95 * sc).toFloat())
        }
    }
}

private fun DrawScope.drawGlassPetal(
    path: Path,
    bounds: Rect,
    shades: GlassShades,
    bodyAlpha: Float,
    rimAlpha: Float,
    strokeWidth: Float,
) {
    drawPath(
        path = path,
        brush = Brush.linearGradient(
            colorStops = arrayOf(
                0.00f to shades.hi.copy(alpha = bodyAlpha),
                0.48f to shades.mid.copy(alpha = bodyAlpha),
                1.00f to shades.lo.copy(alpha = bodyAlpha),
            ),
            start = Offset(bounds.right, bounds.top),
            end = Offset(bounds.left, bounds.bottom),
        ),
    )
    drawPath(
        path = path,
        brush = Brush.linearGradient(
            colorStops = arrayOf(
                0.00f to Color.White.copy(alpha = 0.30f * rimAlpha),
                0.36f to Color.White.copy(alpha = 0.05f * rimAlpha),
                0.76f to Color.Transparent,
                1.00f to Color.White.copy(alpha = 0.14f * rimAlpha),
            ),
            start = Offset(bounds.center.x, bounds.top),
            end = Offset(bounds.center.x, bounds.bottom),
        ),
    )
    drawPath(
        path = path,
        brush = Brush.linearGradient(
            colorStops = arrayOf(
                0.00f to Color.White.copy(alpha = 0.95f * rimAlpha),
                0.48f to Color.White.copy(alpha = 0.50f * rimAlpha),
                1.00f to Color.White.copy(alpha = 0.88f * rimAlpha),
            ),
            start = Offset(bounds.left, bounds.top),
            end = Offset(bounds.right, bounds.bottom),
        ),
        style = Stroke(width = strokeWidth, join = StrokeJoin.Round),
    )
}

private fun poseForCard(index: Int, open: Double): TierPose {
    val tier = abs(index)
    val side = if (index < 0) 1.0 else -1.0
    val target = LotusTiers[tier]
    val centre = LotusTiers[0]
    fun lerp(a: Double, b: Double, t: Double) = a + (b - a) * t
    return TierPose(
        roll = side * target.roll * open,
        arc = side * target.arc * open,
        pivot = lerp(centre.pivot, target.pivot, open),
        x = lerp(centre.x, target.x * -side, open),
        y = lerp(centre.y, target.y, open),
        scale = lerp(centre.scale * 0.90, target.scale, open),
    )
}

private fun buildCurvedCardPath(
    pose: TierPose,
    inset: Double,
    cx: Double,
    baseY: Double,
    unitScale: Double,
): Pair<Path, Rect> {
    val w = 1.0 - inset * 2.0
    val h = 1.72 - inset * 2.0
    val r = max(0.04, 0.135 - inset * 0.85)
    val cornerSegs = 6
    val sideSegs = 12

    val local = ArrayList<Pair<Double, Double>>((cornerSegs + 1) * 4 + (sideSegs - 1) * 2)
    for (i in 0..cornerSegs) {
        val a = PI + (i.toDouble() / cornerSegs) * (PI / 2.0)
        local.add(-w / 2.0 + r + r * cos(a) to inset + r + r * sin(a))
    }
    for (i in 0..cornerSegs) {
        val a = -PI / 2.0 + (i.toDouble() / cornerSegs) * (PI / 2.0)
        local.add(w / 2.0 - r + r * cos(a) to inset + r + r * sin(a))
    }
    for (i in 1 until sideSegs) {
        local.add(w / 2.0 to inset + r + ((h - 2.0 * r) * i) / sideSegs)
    }
    for (i in 0..cornerSegs) {
        val a = (i.toDouble() / cornerSegs) * (PI / 2.0)
        local.add(w / 2.0 - r + r * cos(a) to inset + h - r + r * sin(a))
    }
    for (i in 0..cornerSegs) {
        val a = PI / 2.0 + (i.toDouble() / cornerSegs) * (PI / 2.0)
        local.add(-w / 2.0 + r + r * cos(a) to inset + h - r + r * sin(a))
    }
    for (i in sideSegs - 1 downTo 1) {
        local.add(-w / 2.0 to inset + r + ((h - 2.0 * r) * i) / sideSegs)
    }

    val cr = cos(pose.roll)
    val sr = sin(pose.roll)
    val path = Path()
    var minX = Float.POSITIVE_INFINITY
    var maxX = Float.NEGATIVE_INFINITY
    var minY = Float.POSITIVE_INFINITY
    var maxY = Float.NEGATIVE_INFINITY

    local.forEachIndexed { idx, (u0, v0) ->
        var x = u0
        var y = v0 - pose.pivot
        if (abs(pose.arc) > 1e-5) {
            val rad = 1.0 / pose.arc
            val ang = y * pose.arc
            val rho = rad - x
            x = rad - rho * cos(ang)
            y = rho * sin(ang)
        }
        val rx = x * cr - y * sr
        val ry = x * sr + y * cr
        val px = (cx + (rx * pose.scale + pose.x) * unitScale).toFloat()
        val py = (baseY - (ry * pose.scale + pose.y) * unitScale).toFloat()
        if (px < minX) minX = px
        if (px > maxX) maxX = px
        if (py < minY) minY = py
        if (py > maxY) maxY = py
        if (idx == 0) path.moveTo(px, py) else path.lineTo(px, py)
    }
    path.close()
    return path to Rect(minX, minY, maxX, maxY)
}

private fun buildPsiPath(cx: Double, cy: Double, scale: Double): Path {
    fun tx(dx: Double) = (cx + dx * scale).toFloat()
    fun ty(dy: Double) = (cy + dy * scale).toFloat()
    return Path().apply {
        moveTo(tx(-3.3), ty(-22.5))
        cubicTo(tx(-3.3), ty(-24.6), tx(-1.85), ty(-26.0), tx(0.0), ty(-26.0))
        cubicTo(tx(1.85), ty(-26.0), tx(3.3), ty(-24.6), tx(3.3), ty(-22.5))
        lineTo(tx(3.3), ty(5.4))
        cubicTo(tx(9.2), ty(4.5), tx(13.0), ty(-0.1), tx(13.3), ty(-8.0))
        cubicTo(tx(13.5), ty(-12.6), tx(15.0), ty(-16.5), tx(18.0), ty(-19.2))
        cubicTo(tx(19.4), ty(-20.5), tx(21.6), ty(-20.1), tx(22.4), ty(-18.5))
        cubicTo(tx(23.1), ty(-17.1), tx(22.7), ty(-15.4), tx(21.5), ty(-13.9))
        cubicTo(tx(20.0), ty(-12.0), tx(19.4), ty(-9.4), tx(19.2), ty(-6.0))
        cubicTo(tx(18.7), ty(5.5), tx(11.8), ty(11.8), tx(3.3), ty(12.6))
        lineTo(tx(3.3), ty(22.5))
        cubicTo(tx(3.3), ty(24.6), tx(1.85), ty(26.0), tx(0.0), ty(26.0))
        cubicTo(tx(-1.85), ty(26.0), tx(-3.3), ty(24.6), tx(-3.3), ty(22.5))
        lineTo(tx(-3.3), ty(12.6))
        cubicTo(tx(-11.8), ty(11.8), tx(-18.7), ty(5.5), tx(-19.2), ty(-6.0))
        cubicTo(tx(-19.4), ty(-9.4), tx(-20.0), ty(-12.0), tx(-21.5), ty(-13.9))
        cubicTo(tx(-22.7), ty(-15.4), tx(-23.1), ty(-17.1), tx(-22.4), ty(-18.5))
        cubicTo(tx(-21.6), ty(-20.1), tx(-19.4), ty(-20.5), tx(-18.0), ty(-19.2))
        cubicTo(tx(-15.0), ty(-16.5), tx(-13.5), ty(-12.6), tx(-13.3), ty(-8.0))
        cubicTo(tx(-13.0), ty(-0.1), tx(-9.2), ty(4.5), tx(-3.3), ty(5.4))
        close()
    }
}
