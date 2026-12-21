package cards.psy.app.ui.card

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Canvas
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.drawscope.CanvasDrawScope
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cards.psy.app.ui.theme.PsyColors
import kotlin.math.abs
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin

/**
 * Draw-phase-only angle source for holographic diffraction shimmer.
 * Reading `flipAngleDeg()` strictly inside `onDrawBehind` avoids any
 * recomposition during 3D flips, drags, or idle viewing.
 */
@Stable
fun interface HologramAngleProvider {
    fun flipAngleDeg(): Float

    companion object {
        val Rest = HologramAngleProvider { 0f }
    }
}

/**
 * 5-column top-right hologram stamp slot on `CardFront` (web `.psy-holo-slot` + `.psy-holo-box` +
 * out-of-flow `.psy-head__group` category pill).
 */
@Composable
fun HologramStampSlot(
    hologramRes: Int?,
    groupLabel: String,
    hue: Color,
    unreviewed: Boolean,
    angleProvider: HologramAngleProvider = HologramAngleProvider.Rest,
    modifier: Modifier = Modifier,
) {
    Box(
        modifier
            .fillMaxWidth()
            .clearAndSetSemantics {},
    ) {
        if (hologramRes != null) {
            HologramStampArt(
                hologramRes = hologramRes,
                hue = hue,
                unreviewed = unreviewed,
                angleProvider = angleProvider,
                modifier = Modifier
                    .padding(top = 12.dp, start = 4.dp, end = 2.dp)
                    .fillMaxWidth()
                    .aspectRatio(1f),
            )
        }
        // Category pill pinned out-of-flow in the top-right corner so it never adds flow height.
        Text(
            groupLabel.uppercase(),
            fontSize = 8.5.sp,
            lineHeight = 10.sp,
            fontWeight = FontWeight.Black,
            letterSpacing = 0.85.sp,
            color = if (unreviewed) PsyColors.fg else PsyColors.ink,
            maxLines = 1,
            modifier = Modifier
                .align(Alignment.TopEnd)
                .shadow(3.dp, CircleShape)
                .background(hue, CircleShape)
                .padding(horizontal = 7.dp, vertical = 2.5.dp),
        )
    }
}

@Composable
private fun HologramStampArt(
    hologramRes: Int,
    hue: Color,
    unreviewed: Boolean,
    angleProvider: HologramAngleProvider,
    modifier: Modifier = Modifier,
) {
    val painter = painterResource(hologramRes)
    val c0 = remember(hue) { lerp(Color(0xFF22D3EE), hue, 0.28f) }
    val cEnd = remember(hue) { lerp(Color(0xFFF472B6), hue, 0.28f) }

    Box(
        modifier.drawWithCache {
            val bw = size.width.roundToInt().coerceIn(2, 420)
            val bh = size.height.roundToInt().coerceIn(2, 420)
            val w = bw.toFloat()
            val h = bh.toFloat()
            val bitmap = ImageBitmap(bw, bh)
            val composeCanvas = Canvas(bitmap)
            val scope = CanvasDrawScope()

            scope.draw(
                density = Density(density),
                layoutDirection = layoutDirection,
                canvas = composeCanvas,
                size = Size(w, h),
            ) {
                with(painter) {
                    draw(size = Size(w, h), alpha = 1f)
                }
                val baseFoil = Brush.linearGradient(
                    0.00f to c0,
                    0.12f to Color(0xFF38BDF8),
                    0.24f to Color(0xFFA855F7),
                    0.36f to Color(0xFFEC4899),
                    0.46f to Color(0xFFFB7185),
                    0.57f to Color(0xFFFACC15),
                    0.69f to Color(0xFF34D399),
                    0.80f to Color(0xFF22D3EE),
                    0.91f to Color(0xFF818CF8),
                    1.00f to cEnd,
                    start = Offset(-w * 0.08f, -h * 0.06f),
                    end = Offset(w * 1.08f, h * 1.06f),
                )
                drawRect(brush = baseFoil, blendMode = BlendMode.SrcIn)

                val sweepFoil = Brush.sweepGradient(
                    0.00f to Color(0xFF22D3EE).copy(alpha = 0.36f),
                    0.17f to Color(0xFFC084FC).copy(alpha = 0.36f),
                    0.33f to Color(0xFFF472B6).copy(alpha = 0.36f),
                    0.50f to Color(0xFFFACC15).copy(alpha = 0.36f),
                    0.67f to Color(0xFF34D399).copy(alpha = 0.36f),
                    0.83f to Color(0xFF38BDF8).copy(alpha = 0.36f),
                    1.00f to Color(0xFF22D3EE).copy(alpha = 0.36f),
                    center = Offset(w * 0.54f, h * 0.44f),
                )
                drawRect(brush = sweepFoil, blendMode = BlendMode.SrcAtop)

                val hotspot = Brush.radialGradient(
                    0.0f to Color.White.copy(alpha = 0.28f),
                    0.5f to Color(0xFFE0F2FE).copy(alpha = 0.10f),
                    1.0f to Color.Transparent,
                    center = Offset(w * 0.62f, h * 0.32f),
                    radius = w * 0.56f,
                )
                drawRect(brush = hotspot, blendMode = BlendMode.SrcAtop)
            }

            val baseAlpha = if (unreviewed) 0.76f else 0.88f
            onDrawBehind {
                val dstW = size.width.roundToInt()
                val dstH = size.height.roundToInt()
                if (dstW <= 1 || dstH <= 1) return@onDrawBehind
                val turnShimmer = abs(sin(Math.toRadians(angleProvider.flipAngleDeg().toDouble()))).toFloat()
                val alpha = (baseAlpha + turnShimmer * 0.12f).coerceIn(0f, 1f)
                drawImage(
                    image = bitmap,
                    dstSize = IntSize(dstW, dstH),
                    alpha = alpha,
                )
            }
        },
    )
}

/**
 * Pre-cached full-sheet holographic security-foil watermark (web `.psy-face__sheet > .psy-holo`):
 * - Front face: iridescent rainbow security-foil watermark.
 * - Back face: monochrome brushed-silver / platinum security-foil watermark.
 * Cached once at 0.5x resolution per card face so 3D flip frames draw in a single GPU texture blit.
 */
@Composable
fun HologramSheetOverlay(
    hologramRes: Int?,
    front: Boolean,
    hue: Color,
    angleProvider: HologramAngleProvider = HologramAngleProvider.Rest,
    modifier: Modifier = Modifier,
    receded: Boolean = false,
) {
    if (hologramRes == null) return
    val painter = painterResource(hologramRes)
    val c0 = remember(hue) { lerp(Color(0xFF22D3EE), hue, 0.30f) }
    val cEnd = remember(hue) { lerp(Color(0xFFFACC15), hue, 0.30f) }

    Box(
        modifier
            .fillMaxSize()
            .clearAndSetSemantics {}
            .drawWithCache {
                val bw = (size.width * 0.5f).roundToInt().coerceIn(2, 320)
                val bh = (size.height * 0.5f).roundToInt().coerceIn(2, 460)
                val w = bw.toFloat()
                val h = bh.toFloat()
                val bitmap = ImageBitmap(bw, bh)
                val composeCanvas = Canvas(bitmap)
                val scope = CanvasDrawScope()
                val artSide = min(w * 1.03f, h * 0.78f)
                val artLeft = (w - artSide) * 0.5f
                val artTop = (h - artSide) * (if (front) 0.56f else 0.52f)

                scope.draw(
                    density = Density(density),
                    layoutDirection = layoutDirection,
                    canvas = composeCanvas,
                    size = Size(w, h),
                ) {
                    translate(left = artLeft, top = artTop) {
                        with(painter) {
                            draw(size = Size(artSide, artSide), alpha = 1f)
                        }
                    }

                    val foilBrush = if (front) {
                        Brush.linearGradient(
                            0.00f to c0,
                            0.14f to Color(0xFF38BDF8),
                            0.28f to Color(0xFFA855F7),
                            0.42f to Color(0xFFEC4899),
                            0.56f to Color(0xFFEAB308),
                            0.70f to Color(0xFF10B981),
                            0.85f to Color(0xFF06B6D4),
                            1.00f to cEnd,
                            start = Offset.Zero,
                            end = Offset(w, h),
                        )
                    } else {
                        Brush.linearGradient(
                            0.00f to Color(0xFFA1A1AA),
                            0.25f to Color(0xFFF4F4F5),
                            0.48f to Color(0xFF71717A),
                            0.68f to Color(0xFFFFFFFF),
                            1.00f to Color(0xFFE4E4E7),
                            start = Offset.Zero,
                            end = Offset(w, h),
                        )
                    }
                    drawRect(brush = foilBrush, blendMode = BlendMode.SrcIn)
                }

                val restAlpha = if (front) 0.082f else 0.075f
                onDrawBehind {
                    val dstW = size.width.roundToInt()
                    val dstH = size.height.roundToInt()
                    if (dstW <= 1 || dstH <= 1) return@onDrawBehind
                    val turnShimmer = if (receded) 0f else abs(sin(Math.toRadians(angleProvider.flipAngleDeg().toDouble()))).toFloat()
                    val alpha = if (receded) restAlpha * 0.7f else (restAlpha + turnShimmer * 0.075f).coerceIn(0f, 0.17f)
                    drawImage(
                        image = bitmap,
                        dstSize = IntSize(dstW, dstH),
                        alpha = alpha,
                    )
                }
            },
    )
}
