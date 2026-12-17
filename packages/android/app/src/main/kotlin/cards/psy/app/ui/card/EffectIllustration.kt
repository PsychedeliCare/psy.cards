package cards.psy.app.ui.card

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.unit.dp
import cards.psy.app.data.IllustrationPrimitive
import cards.psy.app.ui.LocalPack
import cards.psy.app.ui.theme.PsyColors
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.acos
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.math.tan

/**
 * Renders any of the 48 minimalist `280 × 112` panoramic subjective-effect
 * illustrations from `effect-illustrations.json` natively in Compose Canvas.
 */
@Composable
fun EffectIllustrationCanvas(
    illustrationKey: String?,
    category: String,
    accent: Color,
    modifier: Modifier = Modifier,
) {
    val pack = LocalPack.current
    val primitives = remember(pack, illustrationKey, category) {
        pack.illustrationPrimitives(illustrationKey, category)
    }
    val viewW = pack.illustrationsPack.viewBox.getOrElse(0) { 280f }.coerceAtLeast(1f)
    val viewH = pack.illustrationsPack.viewBox.getOrElse(1) { 112f }.coerceAtLeast(1f)
    val parsedPaths = remember(primitives) {
        primitives.map { prim ->
            if (prim.type == "path" && !prim.d.isNullOrBlank()) SvgPathParser.parse(prim.d) else null
        }
    }
    val shape = RoundedCornerShape(14.dp)

    Canvas(
        modifier = modifier
            .fillMaxWidth()
            .aspectRatio(viewW / viewH)
            .clip(shape)
            .background(
                Brush.radialGradient(
                    colors = listOf(accent.copy(alpha = 0.12f), PsyColors.fg.copy(alpha = 0.03f)),
                ),
            )
            .border(1.dp, PsyColors.tileEdge, shape),
    ) {
        val sx = size.width / viewW
        val sy = size.height / viewH
        val s = minOf(sx, sy)
        val dx = (size.width - viewW * s) / 2f
        val dy = (size.height - viewH * s) / 2f

        withTransform({
            translate(dx, dy)
            scale(s, s, Offset.Zero)
        }) {
            primitives.forEachIndexed { index, prim ->
                drawPrimitive(prim, parsedPaths[index], accent)
            }
        }
    }
}

private fun DrawScope.drawPrimitive(
    prim: IllustrationPrimitive,
    parsedPath: Path?,
    accent: Color,
) {
    val drawBody: DrawScope.() -> Unit = {
        val isDot = prim.role == "dot"
        val color = when (prim.role) {
            "accent" -> accent
            "ghost" -> PsyColors.fg.copy(alpha = 0.24f)
            "dot" -> accent
            else -> PsyColors.fg.copy(alpha = 0.86f)
        }
        val strokeWidth = when (prim.role) {
            "accent" -> 1.9f
            "ghost" -> 1.15f
            else -> 1.55f
        }
        val dashArray = prim.dash?.takeIf { it.isNotEmpty() }?.toFloatArray()
            ?: if (prim.role == "ghost") floatArrayOf(2.5f, 3.5f) else null
        val stroke = Stroke(
            width = strokeWidth,
            cap = StrokeCap.Round,
            join = StrokeJoin.Round,
            pathEffect = dashArray?.let { PathEffect.dashPathEffect(it) },
        )

        when (prim.type) {
            "circle" -> {
                val cx = prim.cx ?: 0f
                val cy = prim.cy ?: 0f
                val r = prim.r ?: 0f
                if (isDot) drawCircle(color, r, Offset(cx, cy))
                else drawCircle(color, r, Offset(cx, cy), style = stroke)
            }
            "ellipse" -> {
                val cx = prim.cx ?: 0f
                val cy = prim.cy ?: 0f
                val rx = prim.rx ?: 0f
                val ry = prim.ry ?: 0f
                val topLeft = Offset(cx - rx, cy - ry)
                val sz = Size(rx * 2f, ry * 2f)
                if (isDot) drawOval(color, topLeft, sz)
                else drawOval(color, topLeft, sz, style = stroke)
            }
            "rect" -> {
                val x = prim.x ?: 0f
                val y = prim.y ?: 0f
                val w = prim.width ?: 0f
                val h = prim.height ?: 0f
                val rx = prim.rx ?: 0f
                val ry = prim.ry ?: rx
                val cr = CornerRadius(rx, ry)
                if (isDot) drawRoundRect(color, Offset(x, y), Size(w, h), cr)
                else drawRoundRect(color, Offset(x, y), Size(w, h), cr, style = stroke)
            }
            "line" -> {
                drawLine(
                    color = color,
                    start = Offset(prim.x1 ?: 0f, prim.y1 ?: 0f),
                    end = Offset(prim.x2 ?: 0f, prim.y2 ?: 0f),
                    strokeWidth = strokeWidth,
                    cap = StrokeCap.Round,
                    pathEffect = dashArray?.let { PathEffect.dashPathEffect(it) },
                )
            }
            "polygon", "polyline" -> {
                if (prim.points.isNotEmpty()) {
                    val path = Path().apply {
                        prim.points.forEachIndexed { i, pt ->
                            val px = pt.getOrElse(0) { 0f }
                            val py = pt.getOrElse(1) { 0f }
                            if (i == 0) moveTo(px, py) else lineTo(px, py)
                        }
                        if (prim.type == "polygon") close()
                    }
                    if (isDot) drawPath(path, color) else drawPath(path, color, style = stroke)
                }
            }
            "path" -> {
                if (parsedPath != null) {
                    if (isDot) drawPath(parsedPath, color) else drawPath(parsedPath, color, style = stroke)
                }
            }
        }
    }

    val rot = prim.rotate
    if (rot != null) {
        withTransform({ rotate(rot.angle, Offset(rot.cx, rot.cy)) }) {
            drawBody()
        }
    } else {
        drawBody()
    }
}

/** Pure-Kotlin SVG path operation so path parsing is 100% JVM unit-testable. */
sealed interface SvgPathOp {
    data class MoveTo(val x: Float, val y: Float) : SvgPathOp
    data class LineTo(val x: Float, val y: Float) : SvgPathOp
    data class CubicTo(val x1: Float, val y1: Float, val x2: Float, val y2: Float, val x: Float, val y: Float) : SvgPathOp
    data class QuadTo(val x1: Float, val y1: Float, val x: Float, val y: Float) : SvgPathOp
    data object Close : SvgPathOp
}

/**
 * Complete SVG path `d` parser supporting `M,m,L,l,H,h,V,v,C,c,S,s,Q,q,T,t,A,a,Z,z`
 * (including compact SVG flags without separators and W3C arc-to-cubic conversion).
 */
object SvgPathParser {
    fun parse(d: String): Path = toComposePath(parseOps(d))

    fun toComposePath(ops: List<SvgPathOp>): Path = Path().apply {
        for (op in ops) {
            when (op) {
                is SvgPathOp.MoveTo -> moveTo(op.x, op.y)
                is SvgPathOp.LineTo -> lineTo(op.x, op.y)
                is SvgPathOp.CubicTo -> cubicTo(op.x1, op.y1, op.x2, op.y2, op.x, op.y)
                is SvgPathOp.QuadTo -> quadraticTo(op.x1, op.y1, op.x, op.y)
                SvgPathOp.Close -> close()
            }
        }
    }

    fun parseOps(d: String): List<SvgPathOp> {
        val ops = mutableListOf<SvgPathOp>()
        val len = d.length
        var i = 0

        fun skipSeparators() {
            while (i < len && (d[i] == ' ' || d[i] == ',' || d[i] == '\n' || d[i] == '\r' || d[i] == '\t')) i++
        }

        fun hasNumber(): Boolean {
            skipSeparators()
            if (i >= len) return false
            val c = d[i]
            return c in '0'..'9' || c == '+' || c == '-' || c == '.'
        }

        fun readNumber(): Float {
            skipSeparators()
            val start = i
            if (i < len && (d[i] == '+' || d[i] == '-')) i++
            while (i < len && d[i] in '0'..'9') i++
            if (i < len && d[i] == '.') {
                i++
                while (i < len && d[i] in '0'..'9') i++
            }
            if (i < len && (d[i] == 'e' || d[i] == 'E')) {
                i++
                if (i < len && (d[i] == '+' || d[i] == '-')) i++
                while (i < len && d[i] in '0'..'9') i++
            }
            return d.substring(start, i).toFloatOrNull() ?: 0f
        }

        fun readFlag(): Boolean {
            skipSeparators()
            if (i >= len) return false
            val c = d[i]
            if (c == '0' || c == '1') {
                i++
                return c == '1'
            }
            return readNumber() != 0f
        }

        var cx = 0f
        var cy = 0f
        var startX = 0f
        var startY = 0f
        var lastCtrlX = 0f
        var lastCtrlY = 0f
        var lastCmd = ' '

        while (i < len) {
            skipSeparators()
            if (i >= len) break
            var cmd = d[i]
            if (cmd in 'A'..'Z' || cmd in 'a'..'z') {
                i++
            } else {
                cmd = when (lastCmd) {
                    'M' -> 'L'
                    'm' -> 'l'
                    else -> lastCmd
                }
            }

            when (cmd) {
                'M', 'm' -> {
                    var first = true
                    while (hasNumber()) {
                        val x = readNumber() + if (cmd == 'm') cx else 0f
                        val y = readNumber() + if (cmd == 'm') cy else 0f
                        if (first) {
                            ops += SvgPathOp.MoveTo(x, y)
                            startX = x
                            startY = y
                            first = false
                        } else {
                            ops += SvgPathOp.LineTo(x, y)
                        }
                        cx = x
                        cy = y
                    }
                }
                'L', 'l' -> {
                    while (hasNumber()) {
                        val x = readNumber() + if (cmd == 'l') cx else 0f
                        val y = readNumber() + if (cmd == 'l') cy else 0f
                        ops += SvgPathOp.LineTo(x, y)
                        cx = x
                        cy = y
                    }
                }
                'H', 'h' -> {
                    while (hasNumber()) {
                        val x = readNumber() + if (cmd == 'h') cx else 0f
                        ops += SvgPathOp.LineTo(x, cy)
                        cx = x
                    }
                }
                'V', 'v' -> {
                    while (hasNumber()) {
                        val y = readNumber() + if (cmd == 'v') cy else 0f
                        ops += SvgPathOp.LineTo(cx, y)
                        cy = y
                    }
                }
                'C', 'c' -> {
                    while (hasNumber()) {
                        val rel = cmd == 'c'
                        val x1 = readNumber() + if (rel) cx else 0f
                        val y1 = readNumber() + if (rel) cy else 0f
                        val x2 = readNumber() + if (rel) cx else 0f
                        val y2 = readNumber() + if (rel) cy else 0f
                        val x = readNumber() + if (rel) cx else 0f
                        val y = readNumber() + if (rel) cy else 0f
                        ops += SvgPathOp.CubicTo(x1, y1, x2, y2, x, y)
                        lastCtrlX = x2
                        lastCtrlY = y2
                        cx = x
                        cy = y
                    }
                }
                'S', 's' -> {
                    while (hasNumber()) {
                        val rel = cmd == 's'
                        val hasPrevCubic = lastCmd in charArrayOf('C', 'c', 'S', 's')
                        val x1 = if (hasPrevCubic) 2f * cx - lastCtrlX else cx
                        val y1 = if (hasPrevCubic) 2f * cy - lastCtrlY else cy
                        val x2 = readNumber() + if (rel) cx else 0f
                        val y2 = readNumber() + if (rel) cy else 0f
                        val x = readNumber() + if (rel) cx else 0f
                        val y = readNumber() + if (rel) cy else 0f
                        ops += SvgPathOp.CubicTo(x1, y1, x2, y2, x, y)
                        lastCtrlX = x2
                        lastCtrlY = y2
                        cx = x
                        cy = y
                        lastCmd = cmd
                    }
                }
                'Q', 'q' -> {
                    while (hasNumber()) {
                        val rel = cmd == 'q'
                        val x1 = readNumber() + if (rel) cx else 0f
                        val y1 = readNumber() + if (rel) cy else 0f
                        val x = readNumber() + if (rel) cx else 0f
                        val y = readNumber() + if (rel) cy else 0f
                        ops += SvgPathOp.QuadTo(x1, y1, x, y)
                        lastCtrlX = x1
                        lastCtrlY = y1
                        cx = x
                        cy = y
                    }
                }
                'T', 't' -> {
                    while (hasNumber()) {
                        val rel = cmd == 't'
                        val hasPrevQuad = lastCmd in charArrayOf('Q', 'q', 'T', 't')
                        val x1 = if (hasPrevQuad) 2f * cx - lastCtrlX else cx
                        val y1 = if (hasPrevQuad) 2f * cy - lastCtrlY else cy
                        val x = readNumber() + if (rel) cx else 0f
                        val y = readNumber() + if (rel) cy else 0f
                        ops += SvgPathOp.QuadTo(x1, y1, x, y)
                        lastCtrlX = x1
                        lastCtrlY = y1
                        cx = x
                        cy = y
                        lastCmd = cmd
                    }
                }
                'A', 'a' -> {
                    while (hasNumber()) {
                        val rel = cmd == 'a'
                        val rx = readNumber()
                        val ry = readNumber()
                        val xAxisRotation = readNumber()
                        val largeArc = readFlag()
                        val sweep = readFlag()
                        val x = readNumber() + if (rel) cx else 0f
                        val y = readNumber() + if (rel) cy else 0f
                        arcToCubic(ops, cx.toDouble(), cy.toDouble(), rx.toDouble(), ry.toDouble(), xAxisRotation.toDouble(), largeArc, sweep, x.toDouble(), y.toDouble())
                        cx = x
                        cy = y
                    }
                }
                'Z', 'z' -> {
                    ops += SvgPathOp.Close
                    cx = startX
                    cy = startY
                }
            }
            lastCmd = cmd
        }
        return ops
    }

    /** W3C SVG 1.1 Appendix F.6.5–F.6.6 endpoint-to-center arc converted to cubic Beziers. */
    private fun arcToCubic(
        ops: MutableList<SvgPathOp>,
        x1: Double,
        y1: Double,
        rxIn: Double,
        ryIn: Double,
        angleDeg: Double,
        largeArc: Boolean,
        sweep: Boolean,
        x2: Double,
        y2: Double,
    ) {
        if (abs(x1 - x2) < 1e-6 && abs(y1 - y2) < 1e-6) return
        var rx = abs(rxIn)
        var ry = abs(ryIn)
        if (rx < 1e-6 || ry < 1e-6) {
            ops += SvgPathOp.LineTo(x2.toFloat(), y2.toFloat())
            return
        }
        val phi = angleDeg * PI / 180.0
        val cosPhi = cos(phi)
        val sinPhi = sin(phi)

        val dx2 = (x1 - x2) / 2.0
        val dy2 = (y1 - y2) / 2.0
        val x1p = cosPhi * dx2 + sinPhi * dy2
        val y1p = -sinPhi * dx2 + cosPhi * dy2

        val lambda = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry)
        if (lambda > 1.0) {
            val scale = sqrt(lambda)
            rx *= scale
            ry *= scale
        }

        val rxSq = rx * rx
        val rySq = ry * ry
        val x1pSq = x1p * x1p
        val y1pSq = y1p * y1p
        val num = maxOf(0.0, rxSq * rySq - rxSq * y1pSq - rySq * x1pSq)
        val den = rxSq * y1pSq + rySq * x1pSq
        val factor = (if (largeArc == sweep) -1.0 else 1.0) * sqrt(if (den > 0.0) num / den else 0.0)

        val cxp = factor * (rx * y1p / ry)
        val cyp = factor * (-ry * x1p / rx)
        val cx = cosPhi * cxp - sinPhi * cyp + (x1 + x2) / 2.0
        val cy = sinPhi * cxp + cosPhi * cyp + (y1 + y2) / 2.0

        fun vecAngle(ux: Double, uy: Double, vx: Double, vy: Double): Double {
            val dot = ux * vx + uy * vy
            val mag = sqrt((ux * ux + uy * uy) * (vx * vx + vy * vy))
            val ratio = (dot / mag.coerceAtLeast(1e-12)).coerceIn(-1.0, 1.0)
            val sign = if (ux * vy - uy * vx < 0.0) -1.0 else 1.0
            return sign * acos(ratio)
        }

        val ux = (x1p - cxp) / rx
        val uy = (y1p - cyp) / ry
        val vx = (-x1p - cxp) / rx
        val vy = (-y1p - cyp) / ry
        val theta1 = vecAngle(1.0, 0.0, ux, uy)
        var dTheta = vecAngle(ux, uy, vx, vy)
        if (!sweep && dTheta > 0) dTheta -= 2.0 * PI
        if (sweep && dTheta < 0) dTheta += 2.0 * PI

        val segments = maxOf(1, ceil(abs(dTheta) / (PI / 2.0)).toInt())
        val delta = dTheta / segments
        val alpha = 4.0 / 3.0 * tan(delta / 4.0)

        for (seg in 0 until segments) {
            val t1 = theta1 + seg * delta
            val t2 = t1 + delta
            val cosT1 = cos(t1)
            val sinT1 = sin(t1)
            val cosT2 = cos(t2)
            val sinT2 = sin(t2)

            val p1x = cosT1 - alpha * sinT1
            val p1y = sinT1 + alpha * cosT1
            val p2x = cosT2 + alpha * sinT2
            val p2y = sinT2 - alpha * cosT2

            fun mapX(px: Double, py: Double) = (cosPhi * rx * px - sinPhi * ry * py + cx).toFloat()
            fun mapY(px: Double, py: Double) = (sinPhi * rx * px + cosPhi * ry * py + cy).toFloat()

            ops += SvgPathOp.CubicTo(
                mapX(p1x, p1y),
                mapY(p1x, p1y),
                mapX(p2x, p2y),
                mapY(p2x, p2y),
                mapX(cosT2, sinT2),
                mapY(cosT2, sinT2),
            )
        }
    }
}
