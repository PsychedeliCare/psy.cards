package cards.psy.app.ui.theme

import androidx.compose.material3.LocalMinimumInteractiveComponentSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.sp
import cards.psy.app.data.EffectPhase
import cards.psy.app.data.LegalStatus
import java.util.concurrent.ConcurrentHashMap
import kotlin.math.abs
import kotlin.math.log10

/** Design tokens shared with the web (`styles/global.css`) and iOS. */
object PsyColors {
    val ink = Color(0xFF0B0B0C)
    val ink2 = Color(0xFF141416)
    val ink3 = Color(0xFF1D1D20)
    val fg = Color(0xFFF5F5F5)
    val fgMute = Color(0xFFA6A6AA)

    /** Secondary text on the cards (web `--card-mute`): lighter than [fgMute], which is for app chrome. */
    val cardMute = fg.copy(alpha = 0.76f)

    val safe = Color(0xFF35AFFF)
    private val groups = mapOf(
        "stimulant" to Color(0xFFF47A42),
        "empathogen" to Color(0xFFF9BA3F),
        "psychedelic" to Color(0xFF99C659),
        "dissociative" to Color(0xFF63ADDD),
        "depressant" to Color(0xFF898CC8),
        "opioid" to Color(0xFFB881B9),
        "cannabinoid" to Color(0xFFDD568C),
        "antidepressant" to Color(0xFF7D8BBD),
        "mixture" to Color(0xFFE862C4),
        "non-psychoactive" to Color(0xFF3AC2A0),
    )
    private val statuses = mapOf(
        "safe" to safe,
        "synergy" to Color(0xFF0A89DD),
        "decrease" to Color(0xFF006CB3),
        "caution" to Color(0xFFD5C625),
        "unsafe" to Color(0xFFD98427),
        "dangerous" to Color(0xFFD12128),
        "serotoninsyndrome" to Color(0xFFB11F57),
    )
    val unknown = Color(0xFF6F6F6F)

    /** Status colours as icons and outlines on a dark cell: the deep ones are lifted to stay legible. */
    private val statusesOnDark = statuses.mapValues { (key, color) ->
        when (key) {
            "decrease" -> lerp(color, Color.White, 0.36f)
            "dangerous", "serotoninsyndrome" -> lerp(color, Color.White, 0.24f)
            "synergy" -> lerp(color, Color.White, 0.12f)
            else -> color
        }
    }

    fun group(name: String) = groups[name] ?: fgMute
    fun status(key: String) = statuses[key] ?: unknown
    fun statusOnDark(key: String) = statusesOnDark[key] ?: fgMute

    /** Readable text on top of a status colour (web `--hue-ink`). */
    fun inkOnStatus(key: String) =
        if (key in setOf("decrease", "dangerous", "serotoninsyndrome", "unknown")) Color.White else ink

    /** A group's hue as the cards use it: muted for unreviewed substances. */
    fun hue(group: String, unreviewed: Boolean): Color = if (unreviewed) surfaces(group, true).hue else group(group)

    // Card surfaces (web styles/substance-card.css). The mixes run in Oklab, so
    // they are computed once per group and kept.
    private class Surfaces(group: String, unreviewed: Boolean) {
        private val base = group(group)
        val hue = if (unreviewed) desaturate(base, 0.36f) else base
        val face = lerp(ink2, hue, if (unreviewed) 0.045f else 0.055f)
        val backFace = lerp(Color(0xFF0C0C0E), hue, 0.04f)
        val frame = frameOf(base, unreviewed)
        val backFrame = if (unreviewed) lerp(Color(0xFF26272C), base, 0.18f) else lerp(Color(0xFF18181D), base, 0.42f)
        val frontBrush = if (group == "mixture" && !unreviewed) {
            Brush.linearGradient(
                0f to lerp(frame, group("dissociative"), 0.22f),
                0.48f to frame,
                1f to lerp(frame, group("empathogen"), 0.20f),
            )
        } else {
            brushOf(frame, 0.05f, 0.14f)
        }
        val backBrush = brushOf(backFrame, 0.08f, 0.18f)
    }

    private val surfaceCache = ConcurrentHashMap<Pair<String, Boolean>, Surfaces>()

    private fun surfaces(group: String, unreviewed: Boolean) =
        surfaceCache.getOrPut(group to unreviewed) { Surfaces(group, unreviewed) }

    private fun frameOf(base: Color, unreviewed: Boolean) =
        if (unreviewed) lerp(Color(0xFF4D4E55), base, 0.28f) else lerp(base, Color.Black, 0.28f)

    private fun brushOf(hue: Color, topDark: Float, bottomDark: Float): Brush = Brush.linearGradient(
        0f to lerp(hue, Color.Black, topDark),
        0.44f to hue,
        1f to lerp(hue, Color.Black, bottomDark),
    )

    fun face(group: String, unreviewed: Boolean = false): Color = surfaces(group, unreviewed).face
    fun backFace(group: String, unreviewed: Boolean = false): Color = surfaces(group, unreviewed).backFace
    fun frameHue(group: String, unreviewed: Boolean = false): Color = surfaces(group, unreviewed).frame
    fun backFrameHue(group: String, unreviewed: Boolean = false): Color = surfaces(group, unreviewed).backFrame

    fun frameBrush(group: String, front: Boolean = true, unreviewed: Boolean = false): Brush =
        surfaces(group, unreviewed).let { if (front) it.frontBrush else it.backBrush }

    /** The same frame for any accent colour (detail sheets). */
    fun narrowFrameBrush(baseHue: Color, unreviewed: Boolean = false): Brush = brushOf(frameOf(baseHue, unreviewed), 0.05f, 0.14f)

    val tile = fg.copy(alpha = 0.055f)
    val tileEdge = fg.copy(alpha = 0.10f)
    val faceEdge = fg.copy(alpha = 0.13f)
    val inkSoft = fg.copy(alpha = 0.92f)

    // Unreviewed extension tokens (web global.css --unreviewed-*)
    val unreviewedAccent = Color(0xFFD5C625)
    val unreviewedBg = unreviewedAccent.copy(alpha = 0.13f)
    val unreviewedBorder = unreviewedAccent.copy(alpha = 0.48f)
    val unreviewedFg = Color(0xFFEBE07C)

    fun dependence(level: Int) = when (level) {
        1 -> Color(0xFF4ADE80)
        2 -> Color(0xFFA3E635)
        3 -> Color(0xFFFACC15)
        4 -> Color(0xFFFB923C)
        else -> Color(0xFFEF4444)
    }

    /** Legal status pills (web `.psy-legal__status[data-status]`). */
    fun legal(status: LegalStatus) = when (status) {
        LegalStatus.legal -> Color(0xFF4ADE80)
        LegalStatus.medical -> Color(0xFF60A5FA)
        LegalStatus.decriminalised -> Color(0xFFFACC15)
        LegalStatus.grey -> Color(0xFFCBD5E1)
        LegalStatus.illegal -> Color(0xFFF87171)
        LegalStatus.unknown -> Color(0xFFA1A1AA)
    }

    fun phaseColor(phase: EffectPhase, hue: Color): Color = when (phase) {
        EffectPhase.onset -> lerp(fg, hue, 0.70f).copy(alpha = 0.8f)
        EffectPhase.peak -> hue
        EffectPhase.comedown -> lerp(ink3, hue, 0.55f)
        EffectPhase.after -> fg.copy(alpha = 0.24f)
    }

    fun marginHue(ratio: Double) = (((log10(ratio) - 0.7) / 2.3).coerceIn(0.0, 1.0) * 130).toFloat()

    val emergency = Color(0xFFEF4444)
    val emergencyStrong = Color(0xFFDC2626)
    val emergencyInk = Color(0xFFFECACA)
    val emergencyIcon = Color(0xFFF87171)
    val emergencyMarker = Color(0xFFFCA5A5)
    val riskIcon = Color(0xFFFDBA74)
    val riskIconWell = Color(0xFFF97316).copy(alpha = 0.18f)
    val saveOn = Color(0xFF84CC16)
}

/** Mixes a colour toward its perceptual luminance grey (factor 0 = grey, 1 = original). */
fun desaturate(color: Color, saturationFactor: Float): Color {
    val luma = color.red * 0.299f + color.green * 0.587f + color.blue * 0.114f
    val grey = Color(luma, luma, luma, color.alpha)
    return lerp(grey, color, saturationFactor.coerceIn(0f, 1f))
}

/** Chemical formula formatting on card titles (`N2O` → `N₂O`). */
fun formatSubstanceTitle(name: String): String = name.replace("N2O", "N₂O")

/** CSS `hsl()` — hue in degrees, saturation and lightness 0–1. */
fun hsl(hue: Float, saturation: Float, lightness: Float, alpha: Float = 1f): Color {
    val c = (1 - abs(2 * lightness - 1)) * saturation
    val h = ((hue % 360) + 360) % 360 / 60
    val x = c * (1 - abs(h % 2 - 1))
    val (r, g, b) = when {
        h < 1 -> Triple(c, x, 0f)
        h < 2 -> Triple(x, c, 0f)
        h < 3 -> Triple(0f, c, x)
        h < 4 -> Triple(0f, x, c)
        h < 5 -> Triple(x, 0f, c)
        else -> Triple(c, 0f, x)
    }
    val m = lightness - c / 2
    return Color(r + m, g + m, b + m, alpha)
}

/** `#rrggbb` strings from the data pack (dose level colours). */
fun hexColor(value: String): Color = hexColors.getOrPut(value) {
    runCatching { Color(android.graphics.Color.parseColor(value)) }.getOrDefault(PsyColors.fgMute)
}

private val hexColors = ConcurrentHashMap<String, Color>()

private val PsyColorScheme = darkColorScheme(
    primary = PsyColors.fg,
    onPrimary = PsyColors.ink,
    primaryContainer = PsyColors.ink3,
    onPrimaryContainer = PsyColors.fg,
    secondary = PsyColors.safe,
    onSecondary = PsyColors.ink,
    secondaryContainer = Color(0xFF2A2A2E),
    onSecondaryContainer = PsyColors.fg,
    tertiary = Color(0xFFF9BA3F),
    background = PsyColors.ink,
    onBackground = PsyColors.fg,
    surface = PsyColors.ink,
    onSurface = PsyColors.fg,
    surfaceVariant = PsyColors.ink3,
    onSurfaceVariant = PsyColors.fgMute,
    surfaceContainerLowest = PsyColors.ink,
    surfaceContainerLow = PsyColors.ink2,
    surfaceContainer = Color(0xFF18181B),
    surfaceContainerHigh = PsyColors.ink3,
    surfaceContainerHighest = Color(0xFF26262A),
    outline = Color(0xFF3A3A3F),
    outlineVariant = Color(0xFF2A2A2E),
    error = PsyColors.emergency,
)

private val base = Typography()

private val PsyTypography = Typography(
    displaySmall = base.displaySmall.copy(fontWeight = FontWeight.ExtraBold, letterSpacing = (-1).sp),
    headlineLarge = base.headlineLarge.copy(fontWeight = FontWeight.ExtraBold, letterSpacing = (-0.8).sp),
    headlineMedium = base.headlineMedium.copy(fontWeight = FontWeight.ExtraBold, letterSpacing = (-0.6).sp),
    headlineSmall = base.headlineSmall.copy(fontWeight = FontWeight.ExtraBold, letterSpacing = (-0.4).sp),
    titleLarge = base.titleLarge.copy(fontWeight = FontWeight.Bold),
    titleMedium = base.titleMedium.copy(fontWeight = FontWeight.Bold),
    labelSmall = base.labelSmall.copy(fontWeight = FontWeight.ExtraBold, letterSpacing = 1.1.sp),
)

/** Tile headings (web `.psy-tile h3`): small, heavy, tracked uppercase. */
val TileHeadingStyle = TextStyle(fontSize = 11.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = 0.7.sp)

@Composable
fun PsyCardsTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = PsyColorScheme, typography = PsyTypography) {
        CompositionLocalProvider(LocalMinimumInteractiveComponentSize provides Dp.Unspecified) {
            content()
        }
    }
}
