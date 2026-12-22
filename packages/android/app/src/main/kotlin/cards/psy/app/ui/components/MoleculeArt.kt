package cards.psy.app.ui.components

import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.Spacer
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntSize
import cards.psy.app.generated.GeneratedMolecules
import kotlin.math.roundToInt

/** A substance's structure in white, optionally over a soft glow (web `MoleculeFigure`). */
@Composable
fun MoleculeArt(assetName: String?, size: Dp, modifier: Modifier = Modifier, alpha: Float = 0.9f, glow: Boolean = false) {
    val px = with(LocalDensity.current) { size.roundToPx() }
    val art = rememberArt(assetName?.let { GeneratedMolecules.byAsset[it] }, px)
    Spacer(
        modifier.size(size).drawBehind {
            if (art == null) return@drawBehind
            if (glow) {
                drawRect(
                    Brush.radialGradient(
                        listOf(Color.White.copy(alpha = 0.22f), Color.White.copy(alpha = 0.07f), Color.Transparent),
                        radius = this.size.minDimension * 0.5f,
                    ),
                )
            }
            // Scaled down, the bonds are thinner than a pixel; a second pass keeps them solid.
            repeat(2) {
                drawImage(
                    art,
                    dstSize = IntSize(this.size.width.roundToInt(), this.size.height.roundToInt()),
                    alpha = alpha,
                    colorFilter = ColorFilter.tint(Color.White),
                    filterQuality = FilterQuality.Medium,
                )
            }
        },
    )
}
