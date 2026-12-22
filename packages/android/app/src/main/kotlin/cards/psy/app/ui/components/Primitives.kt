package cards.psy.app.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.TextAutoSize
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.Density
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withLink
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cards.psy.app.data.CardSource
import cards.psy.app.generated.GeneratedIcons
import cards.psy.app.generated.GeneratedMolecules
import cards.psy.app.ui.LocalPack
import cards.psy.app.ui.theme.PsyColors
import cards.psy.app.ui.theme.TileHeadingStyle

/**
 * A Phosphor icon generated from the web's icon set, so card iconography
 * matches the web and print cards exactly.
 */
@Composable
fun PhIcon(name: String, modifier: Modifier = Modifier, size: Dp = 16.dp, tint: Color = LocalContentColor.current) {
    val id = GeneratedIcons.byName["ph:$name"] ?: GeneratedIcons.byName.getValue("ph:sparkle-fill")
    Icon(painterResource(id), contentDescription = null, modifier = modifier.size(size), tint = tint)
}

/** Phosphor duotone combo-status icon (web `Icon.astro`). */
@Composable
fun StatusIcon(name: String, modifier: Modifier = Modifier, size: Dp = 16.dp, tint: Color = LocalContentColor.current) {
    val id = GeneratedIcons.byName["status:$name"] ?: GeneratedIcons.byName.getValue("status:question")
    Icon(painterResource(id), contentDescription = null, modifier = modifier.size(size), tint = tint)
}

/** Dashed rounded rectangle border modifier (used for unreviewed cards, chips, badges). */
fun Modifier.dashedBorder(
    color: Color,
    cornerRadius: Dp,
    strokeWidth: Dp = 1.dp,
    dashLength: Dp = 5.dp,
    gapLength: Dp = 4.dp,
): Modifier = drawWithContent {
    drawContent()
    val strokePx = strokeWidth.toPx()
    val inset = strokePx / 2f
    drawRoundRect(
        color = color,
        topLeft = Offset(inset, inset),
        size = androidx.compose.ui.geometry.Size(size.width - strokePx, size.height - strokePx),
        cornerRadius = CornerRadius(cornerRadius.toPx()),
        style = Stroke(
            width = strokePx,
            pathEffect = PathEffect.dashPathEffect(floatArrayOf(dashLength.toPx(), gapLength.toPx())),
        ),
    )
}

/** A card tile (web `.psy-tile`): soft translucent well with a hairline edge; optionally clickable. */
@Composable
fun CardTile(
    modifier: Modifier = Modifier,
    tint: Color = PsyColors.tile,
    edge: Color = PsyColors.tileEdge,
    compact: Boolean = false,
    onClick: (() -> Unit)? = null,
    onClickLabel: String? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    val shape = RoundedCornerShape(12.dp)
    val interactive = if (onClick != null) {
        Modifier
            .clip(shape)
            .clickable(role = Role.Button, onClickLabel = onClickLabel, onClick = onClick)
    } else {
        Modifier.clip(shape)
    }
    Column(
        modifier = modifier
            .fillMaxWidth()
            .then(interactive)
            .background(tint, shape)
            .border(1.dp, edge, shape)
            .padding(
                start = if (compact) 9.dp else 10.dp,
                end = if (compact) 9.dp else 10.dp,
                top = if (compact) 6.dp else 7.dp,
                bottom = if (compact) 6.5.dp else 8.dp,
            ),
        verticalArrangement = Arrangement.spacedBy(if (compact) 3.5.dp else 4.5.dp),
        content = content,
    )
}

/** Uppercase tile heading with a hue-tinted icon (web `.psy-tile h3`). */
@Composable
fun TileHeading(
    icon: String,
    title: String,
    modifier: Modifier = Modifier,
    iconColor: Color = PsyColors.cardMute,
    textColor: Color = PsyColors.cardMute,
) {
    Row(
        modifier = modifier.semantics(mergeDescendants = true) { heading() },
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(5.dp),
    ) {
        PhIcon(icon, size = 14.dp, tint = iconColor)
        BasicText(
            title.uppercase(),
            style = TileHeadingStyle.copy(color = textColor),
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            autoSize = TextAutoSize.StepBased(minFontSize = 8.5.sp, maxFontSize = TileHeadingStyle.fontSize, stepSize = 0.5.sp),
        )
    }
}

/** Small pill button inside tiles (web `.psy-chip-btn`). */
@Composable
fun TileChip(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    containerColor: Color = PsyColors.fg.copy(alpha = 0.08f),
    contentColor: Color = PsyColors.fg,
    borderColor: Color = PsyColors.tileEdge,
    content: @Composable RowScope.() -> Unit,
) {
    Surface(
        onClick = onClick,
        modifier = modifier.defaultMinSize(minHeight = 28.dp),
        shape = CircleShape,
        color = containerColor,
        contentColor = contentColor,
        border = BorderStroke(1.dp, borderColor),
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 9.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(3.5.dp),
        ) {
            CompositionLocalProvider(
                LocalTextStyle provides TextStyle(fontSize = 11.5.sp, fontWeight = FontWeight.Bold),
            ) { content() }
        }
    }
}

/** Compact dashed amber badge (`Not peer-reviewed`). */
@Composable
fun UnreviewedBadge(modifier: Modifier = Modifier) {
    val pack = LocalPack.current
    val shape = CircleShape
    Row(
        modifier = modifier
            .background(PsyColors.unreviewedBg, shape)
            .dashedBorder(PsyColors.unreviewedBorder, cornerRadius = 999.dp, strokeWidth = 1.dp, dashLength = 3.dp, gapLength = 2.5.dp)
            .padding(horizontal = 7.dp, vertical = 2.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(3.5.dp),
    ) {
        PhIcon("flask-fill", size = 10.dp, tint = PsyColors.unreviewedFg)
        Text(
            pack.t("review.badgeShort"),
            fontSize = 10.sp,
            fontWeight = FontWeight.Bold,
            color = PsyColors.unreviewedFg,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

enum class UnreviewedBannerVariant { Card, Compact, Combo }

/** Localized notice for unreviewed extension substances and interactions (web `UnreviewedBanner.astro`). */
@Composable
fun UnreviewedBanner(
    variant: UnreviewedBannerVariant,
    modifier: Modifier = Modifier,
    verificationStatus: String = "unreviewed",
    lastUpdated: String? = null,
) {
    val pack = LocalPack.current
    if (variant == UnreviewedBannerVariant.Compact) {
        UnreviewedBadge(modifier)
        return
    }
    val shape = RoundedCornerShape(12.dp)
    val metaParts = buildList {
        if (verificationStatus == "in-review") add(pack.t("review.statusInReview"))
        lastUpdated?.takeIf { it.isNotBlank() }?.let { add(it) }
    }
    val bodyKey = if (variant == UnreviewedBannerVariant.Combo) "review.comboBannerBody" else "review.bannerBody"
    Column(
        modifier = modifier
            .fillMaxWidth()
            .background(PsyColors.unreviewedBg, shape)
            .dashedBorder(PsyColors.unreviewedBorder, cornerRadius = 12.dp, strokeWidth = 1.dp, dashLength = 5.dp, gapLength = 4.dp)
            .padding(horizontal = 10.dp, vertical = 7.dp)
            .semantics(mergeDescendants = true) {},
        verticalArrangement = Arrangement.spacedBy(3.dp),
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(5.dp),
        ) {
            PhIcon("flask-fill", size = 13.dp, tint = PsyColors.unreviewedFg)
            Text(
                pack.t("review.bannerTitle"),
                fontSize = 11.5.sp,
                fontWeight = FontWeight.Black,
                color = PsyColors.unreviewedFg,
                modifier = Modifier.weight(1f, fill = false),
            )
            if (metaParts.isNotEmpty()) {
                Text(
                    metaParts.joinToString(" · "),
                    fontSize = 10.5.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = PsyColors.unreviewedFg.copy(alpha = 0.78f),
                )
            }
        }
        Text(
            pack.t(bodyKey),
            fontSize = 11.5.sp,
            lineHeight = 15.sp,
            color = PsyColors.inkSoft,
        )
    }
}

/** Static, clean, low-opacity molecule watermark (replaces the retired hologram). */
@Composable
fun MoleculeWatermark(assetName: String?, modifier: Modifier = Modifier, alpha: Float = 0.14f) {
    val res = assetName?.let { GeneratedMolecules.byAsset[it] } ?: return
    Image(
        painter = painterResource(res),
        contentDescription = null,
        contentScale = ContentScale.Fit,
        colorFilter = ColorFilter.tint(PsyColors.fg),
        modifier = modifier.alpha(alpha),
    )
}

/** Diagonal hatching (web `repeating-linear-gradient(135deg, …)`). */
@Composable
fun HatchPattern(color: Color, modifier: Modifier = Modifier, spacing: Dp = 8.dp, lineWidth: Dp = 1.dp, background: Color? = null) {
    Canvas(modifier) {
        background?.let { drawRect(it) }
        val step = spacing.toPx()
        var x = -size.height
        while (x < size.width + size.height) {
            drawLine(color, Offset(x, size.height), Offset(x + size.height, 0f), strokeWidth = lineWidth.toPx())
            x += step
        }
    }
}

fun DrawScope.dashedLine(start: Offset, end: Offset, color: Color = PsyColors.tileEdge) {
    drawLine(color, start, end, strokeWidth = 1.dp.toPx(), pathEffect = PathEffect.dashPathEffect(floatArrayOf(6f, 6f)))
}

@Composable
fun DashedDivider(modifier: Modifier = Modifier, color: Color = PsyColors.tileEdge) {
    Box(modifier.fillMaxWidth().height(1.dp).drawBehind { dashedLine(Offset(0f, 0f), Offset(size.width, 0f), color) })
}

/** Edge-to-edge status bar protection scrim for scrollable screens without a solid TopAppBar. */
@Composable
fun StatusBarProtection(modifier: Modifier = Modifier, color: Color = PsyColors.ink) {
    val density = LocalDensity.current
    val topPx = WindowInsets.statusBars.getTop(density)
    if (topPx <= 0) return
    val heightDp = with(density) { (topPx * 1.25f).toDp() }
    Spacer(
        modifier = modifier
            .fillMaxWidth()
            .height(heightDp)
            .background(
                Brush.verticalGradient(
                    listOf(color.copy(alpha = 0.94f), color.copy(alpha = 0.65f), Color.Transparent),
                ),
            ),
    )
}

@Composable
fun SourceRow(source: CardSource) {
    val uri = LocalUriHandler.current
    Column(Modifier.semantics(mergeDescendants = true) {}) {
        Text(
            source.title,
            fontSize = 13.sp,
            lineHeight = 17.5.sp,
            fontWeight = FontWeight.SemiBold,
            color = if (source.url != null) PsyColors.safe else PsyColors.fg,
            textDecoration = if (source.url != null) TextDecoration.Underline else null,
            modifier = if (source.url != null) {
                Modifier
                    .clip(RoundedCornerShape(4.dp))
                    .clickable(role = Role.Button) { uri.openUri(source.url) }
                    .padding(vertical = 2.dp)
            } else {
                Modifier
            },
        )
        val meta = listOfNotNull(source.author.takeIf { it.isNotBlank() }, source.publication?.takeIf { it.isNotBlank() }).joinToString(", ")
        if (meta.isNotBlank()) {
            Text(meta, fontSize = 11.5.sp, lineHeight = 15.sp, color = PsyColors.fgMute)
        }
    }
}

/** Plain text followed by an underlined link. */
fun linkLine(prefix: String, link: String, url: String) = buildAnnotatedString {
    append(prefix)
    withLink(LinkAnnotation.Url(url, TextLinkStyles(SpanStyle(textDecoration = TextDecoration.Underline, color = PsyColors.safe)))) { append(link) }
}

/** Origin-aware "Contribute on GitHub" block (web `CardContribute.astro`). */
@Composable
fun ContributeFooter(modifier: Modifier = Modifier, origin: String = "tripsit") {
    val pack = LocalPack.current
    val uri = LocalUriHandler.current
    val isExtension = origin == "extension"
    val repoUrl = if (isExtension) "https://github.com/psychedelicare/psy.cards" else "https://github.com/TripSit/drugs"
    Column(modifier, verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Surface(
            onClick = { uri.openUri(repoUrl) },
            shape = CircleShape,
            color = PsyColors.fg.copy(alpha = 0.06f),
            contentColor = PsyColors.fg,
            border = BorderStroke(1.dp, PsyColors.tileEdge),
        ) {
            Row(
                Modifier.defaultMinSize(minHeight = 36.dp).padding(horizontal = 14.dp, vertical = 7.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Text(pack.t("footer.contributeOn"), fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                PhIcon("github-logo-fill", size = 16.dp)
                Text("GitHub", fontSize = 13.sp, fontWeight = FontWeight.Bold)
            }
        }
        Text(
            pack.t(if (isExtension) "review.extensionContributeNote" else "cardContribute.communityNote"),
            fontSize = 11.5.sp,
            lineHeight = 15.sp,
            color = PsyColors.fgMute,
        )
        Text(
            linkLine(pack.t("cardContribute.chartIssuePrefix"), pack.t("cardContribute.chartIssueLink"), "https://github.com/psychedelicare/psy.cards"),
            fontSize = 11.5.sp,
            lineHeight = 15.sp,
            color = PsyColors.fgMute,
        )
    }
}

// ---------------------------------------------------- Label placement

/** Overlap-free label placement along a 0–100% axis (web `lib/label-layout.ts`). */
object LabelLayout {
    data class Box(val pos: Double, val width: Double, val priority: Int = 0)
    data class Placed(val index: Int, val x: Double)

    fun spread(items: List<Box>, gap: Double = 1.5, iterations: Int = 60): List<Placed> {
        val kept = items.mapIndexed { index, box -> index to box }.sortedBy { it.second.pos }.toMutableList()
        fun total() = kept.sumOf { it.second.width } + gap * maxOf(0, kept.size - 1)
        while (kept.size > 1 && total() > 100) {
            kept.remove(kept.minBy { it.second.priority })
        }
        fun clamp(x: Double, width: Double) = x.coerceIn(width / 2, maxOf(width / 2, 100 - width / 2))
        val xs = kept.map { clamp(it.second.pos, it.second.width) }.toMutableList()
        repeat(iterations) {
            var moved = false
            for (i in 1 until kept.size) {
                val min = xs[i - 1] + (kept[i - 1].second.width + kept[i].second.width) / 2 + gap
                val overlap = min - xs[i]
                if (overlap > 0.01) {
                    xs[i - 1] -= overlap / 2
                    xs[i] += overlap / 2
                    moved = true
                }
            }
            for (i in kept.indices) xs[i] = clamp(xs[i], kept[i].second.width)
            if (!moved) return kept.mapIndexed { i, (index, _) -> Placed(index, xs[i]) }
        }
        return kept.mapIndexed { i, (index, _) -> Placed(index, xs[i]) }
    }
}

/** Limits how far the system font size enlarges labels in a spot that cannot grow with them, such as a tab or a grid header. */
@Composable
fun CappedFontScale(max: Float, content: @Composable () -> Unit) {
    val density = LocalDensity.current
    CompositionLocalProvider(
        LocalDensity provides Density(density.density, density.fontScale.coerceAtMost(max)),
        content = content,
    )
}
