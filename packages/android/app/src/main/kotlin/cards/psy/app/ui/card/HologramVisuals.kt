package cards.psy.app.ui.card

import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Canvas
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.drawscope.CanvasDrawScope
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.LayoutDirection
import cards.psy.app.ui.components.rememberArt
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

private enum class Foil { Stamp, Front, Back }

private data class FoilVariant(val foil: Foil, val hue: Color)

/** Recolours the white hologram artwork with its foil; runs once per artwork, off the main thread. */
private fun applyFoil(art: ImageBitmap, variant: FoilVariant): ImageBitmap {
    val w = art.width.toFloat()
    val h = art.height.toFloat()
    val out = ImageBitmap(art.width, art.height)
    CanvasDrawScope().draw(Density(1f), LayoutDirection.Ltr, Canvas(out), Size(w, h)) {
        drawImage(art)
        when (variant.foil) {
            Foil.Stamp -> stampFoil(variant.hue)
            Foil.Front -> drawRect(
                Brush.linearGradient(
                    0.00f to lerp(Color(0xFF22D3EE), variant.hue, 0.30f),
                    0.14f to Color(0xFF38BDF8),
                    0.28f to Color(0xFFA855F7),
                    0.42f to Color(0xFFEC4899),
                    0.56f to Color(0xFFEAB308),
                    0.70f to Color(0xFF10B981),
                    0.85f to Color(0xFF06B6D4),
                    1.00f to lerp(Color(0xFFFACC15), variant.hue, 0.30f),
                ),
                blendMode = BlendMode.SrcIn,
            )
            Foil.Back -> drawRect(
                Brush.linearGradient(
                    0.00f to Color(0xFFA1A1AA),
                    0.25f to Color(0xFFF4F4F5),
                    0.48f to Color(0xFF71717A),
                    0.68f to Color(0xFFFFFFFF),
                    1.00f to Color(0xFFE4E4E7),
                ),
                blendMode = BlendMode.SrcIn,
            )
        }
    }
    return out
}

private fun DrawScope.stampFoil(hue: Color) {
    val w = size.width
    val h = size.height
    drawRect(
        Brush.linearGradient(
            0.00f to lerp(Color(0xFF22D3EE), hue, 0.28f),
            0.12f to Color(0xFF38BDF8),
            0.24f to Color(0xFFA855F7),
            0.36f to Color(0xFFEC4899),
            0.46f to Color(0xFFFB7185),
            0.57f to Color(0xFFFACC15),
            0.69f to Color(0xFF34D399),
            0.80f to Color(0xFF22D3EE),
            0.91f to Color(0xFF818CF8),
            1.00f to lerp(Color(0xFFF472B6), hue, 0.28f),
            start = Offset(-w * 0.08f, -h * 0.06f),
            end = Offset(w * 1.08f, h * 1.06f),
        ),
        blendMode = BlendMode.SrcIn,
    )
    drawRect(
        Brush.sweepGradient(
            0.00f to Color(0xFF22D3EE).copy(alpha = 0.36f),
            0.17f to Color(0xFFC084FC).copy(alpha = 0.36f),
            0.33f to Color(0xFFF472B6).copy(alpha = 0.36f),
            0.50f to Color(0xFFFACC15).copy(alpha = 0.36f),
            0.67f to Color(0xFF34D399).copy(alpha = 0.36f),
            0.83f to Color(0xFF38BDF8).copy(alpha = 0.36f),
            1.00f to Color(0xFF22D3EE).copy(alpha = 0.36f),
            center = Offset(w * 0.54f, h * 0.44f),
        ),
        blendMode = BlendMode.SrcAtop,
    )
    drawRect(
        Brush.radialGradient(
            0.0f to Color.White.copy(alpha = 0.28f),
            0.5f to Color(0xFFE0F2FE).copy(alpha = 0.10f),
            1.0f to Color.Transparent,
            center = Offset(w * 0.62f, h * 0.32f),
            radius = w * 0.56f,
        ),
        blendMode = BlendMode.SrcAtop,
    )
}

@Composable
private fun rememberFoil(hologramRes: Int, sizePx: Int, foil: Foil, hue: Color): ImageBitmap? {
    val variant = FoilVariant(foil, hue)
    return rememberArt(hologramRes, sizePx, variant) { applyFoil(it, variant) }
}

private fun shimmer(angleProvider: HologramAngleProvider) =
    abs(sin(Math.toRadians(angleProvider.flipAngleDeg().toDouble()))).toFloat()

/** The small iridescent stamp beside the takeaway (web `.psy-holo-slot`). */
@Composable
fun HologramStamp(
    hologramRes: Int,
    hue: Color,
    unreviewed: Boolean,
    size: Dp,
    modifier: Modifier = Modifier,
    angleProvider: HologramAngleProvider = HologramAngleProvider.Rest,
) {
    val px = with(LocalDensity.current) { size.roundToPx() }
    val art = rememberFoil(hologramRes, px, Foil.Stamp, hue)
    val baseAlpha = if (unreviewed) 0.76f else 0.88f
    Spacer(
        modifier.size(size).clearAndSetSemantics {}.drawBehind {
            if (art == null) return@drawBehind
            drawImage(
                art,
                dstSize = IntSize(this.size.width.roundToInt(), this.size.height.roundToInt()),
                alpha = (baseAlpha + shimmer(angleProvider) * 0.12f).coerceIn(0f, 1f),
            )
        },
    )
}

/**
 * Full-sheet security-foil watermark (web `.psy-face__sheet > .psy-holo`):
 * rainbow on the front, brushed silver on the back.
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
    // Barely visible at 8% opacity, so a small copy is enough. The back is the same for every hue.
    val art = rememberFoil(hologramRes, SHEET_ART_PX, if (front) Foil.Front else Foil.Back, if (front) hue else Color.Unspecified)
    val restAlpha = if (front) 0.082f else 0.075f
    Spacer(
        modifier.fillMaxSize().clearAndSetSemantics {}.drawBehind {
            if (art == null) return@drawBehind
            val side = min(size.width * 1.03f, size.height * 0.78f)
            drawImage(
                art,
                dstOffset = IntOffset(
                    ((size.width - side) * 0.5f).roundToInt(),
                    ((size.height - side) * (if (front) 0.56f else 0.52f)).roundToInt(),
                ),
                dstSize = IntSize(side.roundToInt(), side.roundToInt()),
                alpha = if (receded) restAlpha * 0.7f else (restAlpha + shimmer(angleProvider) * 0.075f).coerceIn(0f, 0.17f),
            )
        },
    )
}

private const val SHEET_ART_PX = 512
