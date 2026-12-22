package cards.psy.app.ui.card

import android.provider.Settings
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.TextAutoSize
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.Hyphens
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import cards.psy.app.R
import cards.psy.app.data.AvoidCombo
import cards.psy.app.data.CardEffect
import cards.psy.app.data.EffectCurveData
import cards.psy.app.data.EffectCurveMath
import cards.psy.app.data.LocalInfoStore
import cards.psy.app.data.Overdose
import cards.psy.app.data.PersonalDose
import cards.psy.app.data.PersonalDoseMath
import cards.psy.app.data.PersonalResult
import cards.psy.app.data.ReagentReaction
import cards.psy.app.data.RiskItem
import cards.psy.app.data.Sex
import cards.psy.app.data.SpacingText
import cards.psy.app.data.SubstanceCard
import cards.psy.app.generated.GeneratedHolograms
import cards.psy.app.generated.GeneratedMolecules
import cards.psy.app.ui.CardDetail
import cards.psy.app.ui.LocalBody
import cards.psy.app.ui.LocalCountry
import cards.psy.app.ui.LocalPack
import cards.psy.app.ui.components.CardTile
import cards.psy.app.ui.components.DashedDivider
import cards.psy.app.ui.components.MoleculeArt
import cards.psy.app.ui.components.PhIcon
import cards.psy.app.ui.components.StatusIcon
import cards.psy.app.ui.components.TileChip
import cards.psy.app.ui.components.TileHeading
import cards.psy.app.ui.components.UnreviewedBanner
import cards.psy.app.ui.components.UnreviewedBannerVariant
import cards.psy.app.ui.components.dashedBorder
import cards.psy.app.ui.components.dashedLine
import cards.psy.app.ui.theme.PsyColors
import cards.psy.app.ui.theme.desaturate
import cards.psy.app.ui.theme.formatSubstanceTitle
import cards.psy.app.ui.theme.hexColor
import kotlinx.coroutines.delay

private const val DEFAULT_CARD_VERSION = "2026-12-21"
private val VersionDate = Regex("^\\d{4}-\\d{2}-\\d{2}$")

/** One card em: the web sizes the card at 24.5em wide, here 420dp. */
private const val EM = 17.14f

private val TileGap = 7.dp

/** The curve may use spare height up to here; beyond it the bars only get odd. */
private val StretchedRowHeight = 184.dp

/** Of a [TileChip]; headings without one use it to line up with a neighbour that has one. */
private val ChipHeight = 28.dp

// ------------------------------------------------------------- Front

/**
 * Card front, in the order of the web's `card/CardFront.astro`:
 * header (category, name, other names, structure) → takeaway → dose →
 * effects over time + effects → for you + how often → test & prepare.
 */
@Composable
fun CardFront(
    card: SubstanceCard,
    moleculeAsset: String?,
    showFlipButton: Boolean,
    onFlip: () -> Unit,
    onOpenDetail: (CardDetail) -> Unit,
    modifier: Modifier = Modifier,
    preview: Boolean = false,
    angleProvider: HologramAngleProvider = HologramAngleProvider.Rest,
    receded: Boolean = false,
    onSpin: (() -> Unit)? = null,
) {
    val pack = LocalPack.current
    val context = LocalContext.current
    val content = card.content
    val unreviewed = card.isUnreviewed
    val hue = PsyColors.hue(card.group, unreviewed)
    val face = PsyColors.face(card.group, unreviewed)
    val hologramRes = GeneratedHolograms.bySlug[card.slug]
    val effects = content.effects.orEmpty()
    val pwEffectCount = card.details.pwEffects.size
    val curve = remember(card) { EffectCurveMath.buildCardCurve(card.timing) }
    val reduceMotion = remember(context) {
        Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f
    }
    var chipsSettled by remember(card.key) { mutableStateOf(preview || reduceMotion) }
    LaunchedEffect(card.key) {
        if (!chipsSettled) {
            delay(40)
            chipsSettled = true
        }
    }

    CardSurface(
        card = card,
        front = true,
        preview = preview,
        angleProvider = angleProvider,
        receded = receded,
        modifier = modifier,
        header = { FrontHeader(card, moleculeAsset, preview) { onOpenDetail(CardDetail.about) } },
    ) {
        Column(
            Modifier
                .fillMaxWidth()
                .fillMaxHeight()
                .padding(horizontal = 11.dp, vertical = 10.dp),
            verticalArrangement = Arrangement.spacedBy(TileGap),
        ) {
            Column(
                if (preview) Modifier else Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(TileGap),
            ) {
                if (unreviewed) {
                    UnreviewedBanner(
                        variant = UnreviewedBannerVariant.Card,
                        verificationStatus = card.verificationStatus,
                        lastUpdated = card.lastUpdated,
                    )
                }

                LeadRow(content.key, hologramRes, hue, face, unreviewed, angleProvider)

                DoseTile(card, hue, face, preview, onOpenDetail)

                // When the back is the taller side, the curve takes up some of the difference.
                val showTiming = curve != null || card.hasTiming
                val stretch = curve != null && !preview
                TilePair(
                    wide = if (showTiming) ({ mod ->
                        CardTile(
                            modifier = mod.testTag("tile-timeline"),
                            onClick = if (curve != null && !preview) ({ onOpenDetail(CardDetail.timeline) }) else null,
                            onClickLabel = pack.t("timeline.open"),
                        ) {
                            EffectsOverTimeTile(card, curve, hue, preview, stretch, headingHeight = if (pwEffectCount > 0 && !preview) ChipHeight else 0.dp)
                        }
                    }) else null,
                    narrow = if (effects.isNotEmpty()) ({ mod ->
                        CardTile(
                            modifier = mod.testTag("tile-effects"),
                            onClick = if (pwEffectCount > 0 && !preview) ({ onOpenDetail(CardDetail.effects) }) else null,
                            onClickLabel = pack.t("effects.subjectiveEffects"),
                        ) {
                            EffectsTileBody(effects, pwEffectCount, hue, settled = chipsSettled, animate = !preview && !reduceMotion, preview = preview)
                        }
                    }) else null,
                    modifier = if (stretch) Modifier.weight(1f, fill = false).growUpTo(StretchedRowHeight) else Modifier.height(IntrinsicSize.Min),
                )

                val prepare: (@Composable (Modifier, Int) -> Unit)? = content.prepare?.let { text ->
                    { mod, maxDots -> PrepareTile(card, text, hue, maxDots, preview, mod) { onOpenDetail(CardDetail.prepare) } }
                }
                TilePair(
                    wide = when {
                        card.personal != null -> ({ mod ->
                            CardTile(
                                modifier = mod.testTag("tile-personal"),
                                onClick = if (!preview) ({ onOpenDetail(CardDetail.body) }) else null,
                                onClickLabel = pack.t("body.title"),
                            ) {
                                PersonalTileBody(card.personal, hue, showEditIcon = !preview)
                            }
                        })
                        prepare != null -> ({ mod -> prepare(mod, 4) })
                        else -> null
                    },
                    narrow = content.spacing?.let { spacing ->
                        { mod ->
                            CardTile(
                                modifier = mod.testTag("tile-spacing"),
                                onClick = if (!preview) ({ onOpenDetail(CardDetail.spacing) }) else null,
                                onClickLabel = pack.t("card.why"),
                            ) {
                                SpacingTileCompact(card, spacing, hue, showInfoIcon = !preview)
                            }
                        }
                    },
                )
                if (card.personal != null) prepare?.invoke(Modifier, 6)
            }

            if (!preview) {
                CardFooter(
                    card = card,
                    showFlipButton = showFlipButton,
                    flipLabel = pack.t("card.flipToSafety"),
                    flipIcon = "arrows-clockwise-bold",
                    flipProminent = true,
                    onOpenSources = { onOpenDetail(CardDetail.about) },
                    onFlip = onFlip,
                    onSpin = onSpin,
                )
            }
        }
    }
}

/** As tall as the space allows, but no more than [max] unless the content itself needs it. */
private fun Modifier.growUpTo(max: Dp): Modifier = layout { measurable, constraints ->
    val natural = measurable.minIntrinsicHeight(constraints.maxWidth)
    val height = if (constraints.hasBoundedHeight) minOf(constraints.maxHeight, maxOf(natural, max.roundToPx())) else natural
    val placeable = measurable.measure(constraints.copy(minHeight = height, maxHeight = height))
    layout(placeable.width, placeable.height) { placeable.place(0, 0) }
}

/** A 7/5 row of equally tall tiles; one on its own takes the full width. */
@Composable
private fun TilePair(
    wide: (@Composable (Modifier) -> Unit)?,
    narrow: (@Composable (Modifier) -> Unit)?,
    modifier: Modifier = Modifier.height(IntrinsicSize.Min),
) {
    if (wide == null || narrow == null) {
        (wide ?: narrow)?.invoke(modifier)
        return
    }
    Row(modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(TileGap)) {
        wide(Modifier.weight(7f).fillMaxHeight())
        narrow(Modifier.weight(5f).fillMaxHeight())
    }
}

/** Coloured header (web `.psy-head`): the whole of it opens the overview. */
@Composable
private fun FrontHeader(card: SubstanceCard, moleculeAsset: String?, preview: Boolean, onOpenAbout: () -> Unit) {
    val pack = LocalPack.current
    val name = remember(card.displayName) { formatSubstanceTitle(card.displayName) }
    val wraps = name.length > 15 && ' ' in name
    val nameEm = when {
        wraps -> 1.32f
        name.length > 14 -> 1.34f
        name.length > 11 -> 1.54f
        else -> 1.88f
    }
    val hasMolecule = moleculeAsset != null && moleculeAsset in GeneratedMolecules.byAsset
    Box(
        Modifier
            .fillMaxWidth()
            .then(
                if (preview) Modifier
                else Modifier.clickable(
                    role = Role.Button,
                    onClickLabel = pack.t("card.details", "name" to card.displayName),
                    onClick = onOpenAbout,
                ),
            )
            .testTag("card-header"),
    ) {
        if (hasMolecule) {
            MoleculeArt(
                moleculeAsset,
                size = (EM * 5.7f).dp,
                modifier = Modifier.align(Alignment.CenterEnd).padding(end = (EM * 1.85f).dp),
                alpha = if (card.isUnreviewed) 0.72f else 0.9f,
                glow = true,
            )
        }
        Row(
            Modifier.fillMaxWidth().heightIn(min = (EM * 5.2f).dp).height(IntrinsicSize.Min),
            horizontalArrangement = Arrangement.spacedBy((EM * 0.5f).dp),
        ) {
            Column(
                Modifier.padding(start = 9.dp, bottom = 9.dp).then(if (wraps) Modifier.widthIn(max = 190.dp) else Modifier),
                verticalArrangement = Arrangement.SpaceBetween,
            ) {
                Text(
                    card.groupLabel,
                    fontSize = (EM * 0.68f).sp,
                    lineHeight = (EM * 0.9f).sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = Color.White,
                    maxLines = 1,
                    modifier = Modifier
                        .offset(x = (-9).dp)
                        .background(Color.Black.copy(alpha = 0.28f), GroupBadgeShape)
                        .padding(start = 14.dp, end = 10.dp, top = 4.dp, bottom = 4.dp),
                )
                Text(
                    name,
                    fontSize = (EM * nameEm).sp,
                    lineHeight = (EM * nameEm * 1.04f).sp,
                    fontWeight = FontWeight.Black,
                    letterSpacing = (-0.6).sp,
                    color = Color.White,
                    maxLines = if (wraps) 2 else 1,
                    softWrap = wraps,
                    modifier = Modifier.padding(start = 3.dp, top = 6.dp).semantics { heading() },
                )
            }
            HeaderWordCloud(
                title = name,
                aliases = card.aliases,
                emSp = EM,
                modifier = Modifier
                    .weight(1f)
                    .fillMaxHeight()
                    .padding(top = 6.dp, bottom = 6.dp, end = (EM * if (hasMolecule) 7.6f else 1.9f).dp),
            )
        }
        if (!preview) {
            Box(
                Modifier
                    .align(Alignment.TopEnd)
                    .padding(top = 7.dp, end = 7.dp)
                    .size(25.dp)
                    .background(Color.Black.copy(alpha = 0.22f), CircleShape)
                    .border(1.dp, Color.White.copy(alpha = 0.32f), CircleShape),
                contentAlignment = Alignment.Center,
            ) {
                PhIcon("info-bold", size = 14.dp, tint = Color.White)
            }
        }
    }
}

private val GroupBadgeShape = RoundedCornerShape(topStart = 18.dp, topEnd = 4.dp, bottomEnd = 14.dp, bottomStart = 4.dp)

/** Hologram stamp and the one sentence to remember (web `.psy-lead`). */
@Composable
private fun LeadRow(
    takeaway: String?,
    hologramRes: Int?,
    hue: Color,
    face: Color,
    unreviewed: Boolean,
    angleProvider: HologramAngleProvider,
) {
    if (takeaway.isNullOrBlank()) return
    val pack = LocalPack.current
    Row(
        Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(9.dp),
    ) {
        if (hologramRes != null) {
            HologramStamp(hologramRes, hue, unreviewed, size = (EM * 5f).dp, angleProvider = angleProvider)
        }
        CardTile(
            modifier = Modifier.weight(1f).testTag("tile-key"),
            tint = remember(hue, face) { lerp(face, hue, 0.13f) },
            edge = hue.copy(alpha = 0.46f),
        ) {
            Text(
                takeaway,
                fontSize = 16.5.sp,
                lineHeight = 21.sp,
                fontWeight = FontWeight.Bold,
                letterSpacing = (-0.2).sp,
                color = PsyColors.fg,
                modifier = Modifier
                    .padding(vertical = 3.dp)
                    .semantics { contentDescription = "${pack.t("card.keyTitle")}: $takeaway" },
            )
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun DoseTile(card: SubstanceCard, hue: Color, face: Color, preview: Boolean, onOpenDetail: (CardDetail) -> Unit) {
    val pack = LocalPack.current
    val body = LocalBody.current
    val content = card.content
    val primary = card.primary
    val weight = body.weightKg
    val perKgWeight = if (primary?.perKg == true) weight else null
    val sex = body.sex
    val limit = card.personal as? PersonalDose.MgPerKg
    val markerValue = if (limit != null && sex != null && weight != null) {
        PersonalDoseMath.upperLimitMg(weight, if (sex == Sex.male) limit.male else limit.female)
    } else null
    val doseIcon = when (card.cardKind) {
        "mixture" -> "flask-fill"
        "non-psychoactive" -> "drop-fill"
        else -> "scales-fill"
    }
    val doseTitle = when (card.cardKind) {
        "mixture" -> pack.t("cardKinds.mixtureDoseTitle")
        "non-psychoactive" -> pack.t("cardKinds.nonPsychoactiveDoseTitle")
        else -> pack.t("card.dose")
    }

    CardTile(modifier = Modifier.testTag("tile-dose")) {
        Row(
            Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            FlowRow(
                Modifier.weight(1f),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(3.dp),
                itemVerticalAlignment = Alignment.CenterVertically,
            ) {
                TileHeading(doseIcon, doseTitle, iconColor = hue)
                val reference = card.referenceName
                if (reference != null && primary?.chartable == true) {
                    Text(
                        reference,
                        fontSize = 11.5.sp,
                        lineHeight = 14.sp,
                        fontWeight = FontWeight.Bold,
                        color = PsyColors.fg,
                        modifier = Modifier
                            .background(hue.copy(alpha = 0.22f), CircleShape)
                            .padding(horizontal = 7.dp, vertical = 2.dp)
                            .semantics { contentDescription = pack.t("card.reference", "name" to reference) },
                    )
                }
            }
            primary?.let { RouteLabel(it, perKgWeight?.let { w -> "mg · ${pack.number(w)} kg" }) }
            if (!preview) {
                // Only a thin margin is worth a warning here; the dose details have the comparison for every card.
                if (card.marginDanger) {
                    Surface(
                        onClick = { onOpenDetail(CardDetail.ld50) },
                        shape = CircleShape,
                        color = PsyColors.emergency.copy(alpha = 0.22f),
                        contentColor = PsyColors.emergencyInk,
                        border = BorderStroke(1.dp, PsyColors.emergency.copy(alpha = 0.55f)),
                        modifier = Modifier
                            .size(28.dp)
                            .testTag("dose-ld50")
                            .semantics { contentDescription = pack.t("card.margin") },
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            PhIcon("warning-fill", size = 14.dp, tint = PsyColors.emergencyIcon)
                        }
                    }
                }
                if (card.personal != null) {
                    BodyHeaderButton(configured = !body.isEmpty, hue = hue) { onOpenDetail(CardDetail.body) }
                }
                if (card.hasDoseDetails) {
                    val routes = card.otherRoutes.size
                    TileChip(
                        onClick = { onOpenDetail(CardDetail.doses) },
                        modifier = Modifier
                            .testTag("dose-routes")
                            .semantics {
                                contentDescription = if (routes > 0) "${pack.t("card.otherRoutes")} ($routes)" else pack.t("doseChart.title")
                            },
                    ) {
                        if (routes > 0) {
                            Text(pack.t("card.otherRoutesCount", "count" to "$routes"), maxLines = 1)
                            PhIcon("caret-down-bold", size = 9.dp)
                        } else {
                            PhIcon("info-bold", size = 13.dp)
                        }
                    }
                } else if (card.margin != null && !card.marginDanger) {
                    TileChip(
                        onClick = { onOpenDetail(CardDetail.ld50) },
                        modifier = Modifier.testTag("dose-ld50").semantics { contentDescription = pack.t("card.margin") },
                    ) {
                        PhIcon("info-bold", size = 13.dp)
                    }
                }
            }
        }
        val breakdown = content.breakdown.orEmpty()
        if (primary != null) {
            if (primary.chartable) DoseScale(primary, Modifier.padding(top = 3.dp), face, perKgWeight, markerValue)
            else DoseList(primary.rows)
        } else if (breakdown.isNotEmpty()) {
            Column(verticalArrangement = Arrangement.spacedBy(3.5.dp)) {
                breakdown.forEach { row ->
                    Row(
                        Modifier
                            .fillMaxWidth()
                            .background(PsyColors.fg.copy(alpha = 0.045f), RoundedCornerShape(6.dp))
                            .padding(horizontal = 6.dp, vertical = 3.5.dp),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Text(row.label, fontSize = 11.5.sp, lineHeight = 14.5.sp, fontWeight = FontWeight.ExtraBold, color = hue)
                        Text(row.value, fontSize = 11.5.sp, lineHeight = 14.5.sp, fontWeight = FontWeight.SemiBold, color = PsyColors.inkSoft)
                    }
                }
            }
        }
        card.content.dose?.let { TileText(it) }
    }
}

@Composable
private fun PrepareTile(
    card: SubstanceCard,
    text: String,
    hue: Color,
    maxDots: Int,
    preview: Boolean,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    val pack = LocalPack.current
    CardTile(
        modifier = modifier.testTag("tile-prepare"),
        onClick = if (preview) null else onClick,
        onClickLabel = pack.t("card.prepare"),
    ) {
        Row(
            Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            TileHeading("test-tube-fill", pack.t("card.prepare"), Modifier.weight(1f), iconColor = hue)
            val reactions = card.reagents?.reactions.orEmpty()
            if (reactions.isNotEmpty()) ReagentDotsPreview(reactions.take(maxDots))
            if (!preview) PhIcon("info-bold", size = 13.dp, tint = PsyColors.cardMute)
        }
        TileText(text)
    }
}

/** Compact inline reagent colour dots on the "Test & prepare" tile header (web `.psy-reagent-dots`). */
@Composable
private fun ReagentDotsPreview(reactions: List<ReagentReaction>) {
    Row(
        Modifier.clearAndSetSemantics {},
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(3.5.dp),
    ) {
        reactions.forEach { reaction ->
            Canvas(Modifier.size(9.5.dp)) {
                val r = size.minDimension / 2f
                val center = Offset(size.width / 2f, size.height / 2f)
                if (reaction.none || reaction.colors.isEmpty()) {
                    drawCircle(
                        color = PsyColors.fg.copy(alpha = 0.40f),
                        radius = r - 0.6.dp.toPx(),
                        center = center,
                        style = Stroke(
                            width = 1.dp.toPx(),
                            pathEffect = PathEffect.dashPathEffect(floatArrayOf(2.dp.toPx(), 1.8.dp.toPx())),
                        ),
                    )
                } else {
                    val c0 = hexColor(reaction.colors[0])
                    if (reaction.colors.size == 1) {
                        drawCircle(color = c0, radius = r, center = center)
                    } else {
                        val c1 = hexColor(reaction.colors[1])
                        drawCircle(
                            brush = Brush.linearGradient(
                                0.0f to c0,
                                0.38f to c0,
                                0.62f to c1,
                                1.0f to c1,
                                start = Offset.Zero,
                                end = Offset(size.width, size.height),
                            ),
                            radius = r,
                            center = center,
                        )
                    }
                    drawCircle(
                        color = PsyColors.fg.copy(alpha = 0.26f),
                        radius = r - 0.5.dp.toPx(),
                        center = center,
                        style = Stroke(width = 0.9.dp.toPx()),
                    )
                }
            }
        }
    }
}

@Composable
private fun BodyHeaderButton(configured: Boolean, hue: Color, onClick: () -> Unit) {
    val pack = LocalPack.current
    val body = LocalBody.current
    val summary = body.displayWeight?.let {
        val mark = when (body.sex) { Sex.male -> "♂ "; Sex.female -> "♀ "; null -> "" }
        "$mark${pack.number(it)} ${body.unit.name}"
    }
    val desc = if (summary != null) "${pack.t("body.title")}: $summary" else pack.t("body.title")
    Box(Modifier.testTag("dose-body")) {
        Surface(
            onClick = onClick,
            shape = CircleShape,
            color = if (configured) hue.copy(alpha = 0.22f) else PsyColors.fg.copy(alpha = 0.08f),
            contentColor = if (configured) PsyColors.fg else PsyColors.cardMute,
            border = BorderStroke(1.dp, if (configured) hue.copy(alpha = 0.55f) else PsyColors.tileEdge),
            modifier = Modifier.size(28.dp).semantics { contentDescription = desc },
        ) {
            Box(contentAlignment = Alignment.Center) {
                PhIcon("user-fill", size = 13.5.dp, tint = if (configured) hue else PsyColors.cardMute)
            }
        }
        if (configured) {
            Box(
                Modifier
                    .align(Alignment.TopEnd)
                    .offset(x = (-0.5).dp, y = 0.5.dp)
                    .size(7.dp)
                    .background(hue, CircleShape)
                    .border(1.dp, PsyColors.ink2, CircleShape),
            )
        }
    }
}

@Composable
private fun PersonalTileBody(personal: PersonalDose, hue: Color, showEditIcon: Boolean) {
    val pack = LocalPack.current
    val body = LocalBody.current
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        TileHeading("user-fill", pack.t("card.forYou"), modifier = Modifier.weight(1f), iconColor = hue)
        if (showEditIcon) PhIcon("sliders-horizontal-bold", size = 13.dp, tint = PsyColors.cardMute)
    }
    if (personal is PersonalDose.ReferenceWeight) {
        val lighter = body.weightKg?.let { PersonalDoseMath.lighterThanPct(personal.weightKg, it) }
        Text(
            buildAnnotatedString {
                append(pack.t("card.refWeight", "weight" to pack.number(personal.weightKg)))
                if (lighter != null) {
                    append(" ")
                    withStyle(SpanStyle(fontWeight = FontWeight.Bold, color = PsyColors.fg)) {
                        append(if (lighter >= 5) pack.t("card.lighter", "pct" to "$lighter") else pack.t("card.notLighter"))
                    }
                }
            },
            fontSize = 13.sp,
            lineHeight = 17.sp,
            color = PsyColors.inkSoft,
        )
        return
    }
    AnimatedContent(PersonalResult.make(personal, body.snapshot, pack), label = "personal") { shown ->
        if (shown != null) {
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    shown.value,
                    fontSize = if (shown.value.length > 9) 20.sp else 24.sp,
                    fontWeight = FontWeight.Black,
                    letterSpacing = (-0.5).sp,
                    color = PsyColors.fg,
                    maxLines = 1,
                )
                Text(shown.label, fontSize = 13.sp, lineHeight = 16.sp, fontWeight = FontWeight.Bold, color = PsyColors.fg)
                Text(shown.formula, fontSize = 12.sp, lineHeight = 15.sp, color = PsyColors.cardMute)
            }
        } else {
            val needsSex = personal is PersonalDose.MgPerKg || personal is PersonalDose.Bac
            TileText(pack.t(if (needsSex) "card.setBody" else "card.setWeight"))
        }
    }
}

/** Compact spacing tile (value + calendar dots; the reasoning opens in the `spacing` sheet). */
@Composable
private fun SpacingTileCompact(card: SubstanceCard, spacing: SpacingText, hue: Color, showInfoIcon: Boolean) {
    val pack = LocalPack.current
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        TileHeading("calendar-dots-fill", pack.t("card.spacing"), modifier = Modifier.weight(1f), iconColor = hue)
        if (showInfoIcon) PhIcon("info-bold", size = 13.dp, tint = PsyColors.cardMute)
    }
    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Text(spacing.value, fontSize = 21.sp, lineHeight = 24.sp, fontWeight = FontWeight.Black, letterSpacing = (-0.5).sp, color = PsyColors.fg)
        Text(spacing.label, fontSize = 12.5.sp, lineHeight = 15.5.sp, fontWeight = FontWeight.Bold, color = hue)
    }
    val cells = card.spacing.cells
    if (cells.isNotEmpty()) {
        Column(Modifier.clearAndSetSemantics {}, verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Canvas(Modifier.fillMaxWidth().height(7.dp)) {
                val r = 3.5.dp.toPx()
                val step = minOf(size.width / cells.size, 10.5.dp.toPx())
                cells.forEachIndexed { i, used ->
                    drawCircle(if (used) hue else PsyColors.fg.copy(alpha = 0.15f), minOf(r, step * 0.42f), Offset(r + i * step, size.height / 2))
                }
            }
            Text(
                pack.t("card.spacingSpan", "count" to "${cells.size}", "unit" to pack.t("card.units.${card.spacing.unit ?: "week"}")),
                fontSize = 11.5.sp,
                color = PsyColors.cardMute,
            )
        }
    }
}

/** "Effects over time": the curve with how long it takes to start and lasts in all; the peak is in the timeline. */
@Composable
private fun ColumnScope.EffectsOverTimeTile(
    card: SubstanceCard,
    curve: EffectCurveData?,
    hue: Color,
    preview: Boolean,
    stretch: Boolean,
    headingHeight: Dp,
) {
    val pack = LocalPack.current
    Row(Modifier.heightIn(min = headingHeight), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        TileHeading("clock-fill", pack.t("card.effectsOverTime"), modifier = Modifier.weight(1f), iconColor = hue)
        if (curve != null && !preview) PhIcon("arrows-out-simple-bold", size = 13.dp, tint = PsyColors.cardMute)
    }
    if (curve != null) EffectCurveSparkline(curve, hue, if (stretch) Modifier.weight(1f).heightIn(min = 40.dp) else Modifier.height(40.dp), isLsd = card.key == "lsd", preview = preview)
    val stats = remember(card, pack) {
        listOfNotNull(
            card.timing.onset?.let { pack.t("card.phaseOnset") to EffectCurveMath.formatTimingRange(it, pack.javaLocale) },
            card.timing.duration?.let { pack.t("timeline.total") to EffectCurveMath.formatTimingRange(it, pack.javaLocale) },
        )
    }
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        stats.forEachIndexed { index, (label, value) ->
            Column(Modifier.semantics(mergeDescendants = true) {}) {
                Text(
                    label,
                    fontSize = 12.sp,
                    lineHeight = 14.sp,
                    fontWeight = FontWeight.Bold,
                    color = if (index == 0 && card.timing.onset != null) hue else PsyColors.cardMute,
                    maxLines = 1,
                )
                Text(
                    buildAnnotatedString {
                        append(value.value)
                        withStyle(SpanStyle(fontSize = 12.5.sp, fontWeight = FontWeight.Bold, color = PsyColors.cardMute, letterSpacing = 0.sp)) {
                            append(" ${value.unit}")
                        }
                    },
                    fontSize = 19.sp,
                    lineHeight = 22.sp,
                    fontWeight = FontWeight.Black,
                    letterSpacing = (-0.4).sp,
                    color = PsyColors.fg,
                    maxLines = 1,
                )
            }
        }
    }
}

/** Curated effects list + `+N >` Subjective Experience chip. */
@Composable
private fun EffectsTileBody(
    effects: List<CardEffect>,
    pwEffectCount: Int,
    hue: Color,
    settled: Boolean = true,
    animate: Boolean = false,
    preview: Boolean = false,
) {
    val pack = LocalPack.current
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        TileHeading("sparkle-fill", pack.t("substanceCard.effects"), modifier = Modifier.weight(1f), iconColor = hue)
        if (pwEffectCount > 0 && !preview) {
            Row(
                Modifier
                    .background(PsyColors.fg.copy(alpha = 0.08f), CircleShape)
                    .border(1.dp, PsyColors.tileEdge, CircleShape)
                    .padding(horizontal = 5.5.dp, vertical = 1.5.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(2.dp),
            ) {
                Text(
                    pack.t("card.otherRoutesCount", "count" to "$pwEffectCount"),
                    fontSize = 11.5.sp,
                    fontWeight = FontWeight.Black,
                    color = PsyColors.fg,
                )
                PhIcon("caret-right-bold", size = 8.dp, tint = PsyColors.cardMute)
            }
        }
    }
    Column(Modifier.semantics(mergeDescendants = true) {}, verticalArrangement = Arrangement.spacedBy(5.dp)) {
        effects.forEachIndexed { index, effect ->
            val p by animateFloatAsState(
                targetValue = if (settled) 1f else 0f,
                animationSpec = tween(
                    durationMillis = if (animate) 520 else 0,
                    delayMillis = if (animate) index.coerceAtMost(7) * 55 else 0,
                    easing = CubicBezierEasing(0.22f, 1f, 0.36f, 1f),
                ),
                label = "chip-settle-$index",
            )
            Row(
                Modifier.graphicsLayer {
                    alpha = 0.72f + 0.28f * p
                    translationY = 4.dp.toPx() * (1f - p)
                    val s = 0.985f + 0.015f * p
                    scaleX = s
                    scaleY = s
                },
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(5.dp),
            ) {
                Box(Modifier.width(17.dp), contentAlignment = Alignment.Center) { PhIcon(effect.icon, size = 14.5.dp, tint = hue) }
                Text(effect.label, style = TextStyle(hyphens = Hyphens.Auto), fontSize = 13.5.sp, lineHeight = 17.sp, fontWeight = FontWeight.SemiBold, color = PsyColors.fg)
            }
        }
    }
}

// -------------------------------------------------------------- Back

private const val MAX_AVOID = 7
private const val MAX_CAUTION = 6

/** Cuts a list only when that hides more than one entry: "+1" would take the entry's own space. */
internal fun <T> List<T>.shownUpTo(max: Int): List<T> = if (size > max + 1) take(max) else this

/**
 * Card back, in the order of the web's `card/CardBack.astro`: what to do in an
 * emergency first, then what not to mix, the key risks, legal status +
 * dependence, and where to get help.
 */
@Composable
fun CardBack(
    card: SubstanceCard,
    showFlipButton: Boolean,
    onFlip: () -> Unit,
    onOpenDetail: (CardDetail) -> Unit,
    onSelectCombo: (String) -> Unit,
    onPickCountry: () -> Unit,
    modifier: Modifier = Modifier,
    angleProvider: HologramAngleProvider = HologramAngleProvider.Rest,
    receded: Boolean = false,
    onSpin: (() -> Unit)? = null,
) {
    val pack = LocalPack.current
    val country = LocalCountry.current
    val content = card.content
    val hue = PsyColors.hue(card.group, card.isUnreviewed)
    val organisations = country.organisations(card.key)

    CardSurface(
        card = card,
        front = false,
        angleProvider = angleProvider,
        receded = receded,
        modifier = modifier,
        header = {
            BasicText(
                buildAnnotatedString {
                    append(formatSubstanceTitle(card.displayName))
                    withStyle(SpanStyle(fontSize = 0.82.em, fontWeight = FontWeight.SemiBold, color = Color.White.copy(alpha = 0.86f), letterSpacing = 0.sp)) {
                        append("  ${pack.t("card.flipToSafety")}")
                    }
                },
                style = TextStyle(fontSize = 20.5.sp, fontWeight = FontWeight.Black, letterSpacing = (-0.3).sp, color = Color.White),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                autoSize = TextAutoSize.StepBased(minFontSize = 14.sp, maxFontSize = 20.5.sp, stepSize = 0.5.sp),
                modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp).semantics { heading() },
            )
        },
    ) {
        Column(
            Modifier
                .fillMaxWidth()
                .fillMaxHeight()
                .padding(horizontal = 11.dp, vertical = 10.dp),
            verticalArrangement = Arrangement.spacedBy(TileGap),
        ) {
            if (card.isUnreviewed) UnreviewedBanner(variant = UnreviewedBannerVariant.Compact)

            content.overdose?.let { EmergencyTile(it) { onOpenDetail(CardDetail.emergency) } }

            AvoidTile(card, hue, onSelectCombo) { onOpenDetail(CardDetail.combinations) }

            content.risks?.takeIf { it.isNotEmpty() }?.let { risks ->
                CardTile {
                    TileHeading("warning-fill", pack.t("card.risks"), iconColor = hue)
                    Column(verticalArrangement = Arrangement.spacedBy(7.dp)) { risks.forEach { RiskRow(it) } }
                }
            }

            TilePair(
                wide = { mod ->
                    LegalTile(
                        card = card,
                        hue = hue,
                        onShowDetails = { onOpenDetail(CardDetail.legal) },
                        modifier = mod,
                    )
                },
                narrow = { mod ->
                    CardTile(
                        modifier = mod.testTag("tile-dependence"),
                        onClick = { onOpenDetail(CardDetail.dependence) },
                        onClickLabel = pack.t("card.info"),
                    ) {
                        val level = card.dependence.clampedLevel
                        Row(
                            Modifier.heightIn(min = ChipHeight),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp),
                        ) {
                            TileHeading("link-break-fill", pack.t("card.dependence"), Modifier.weight(1f), iconColor = hue)
                            PhIcon("info-bold", size = 13.dp, tint = PsyColors.cardMute)
                        }
                        DependenceMeter(level, height = 7.dp)
                        Text(pack.t("card.dependenceLevels.$level"), fontSize = 16.sp, fontWeight = FontWeight.Black, color = PsyColors.fg)
                        content.dependence?.let { TileText(it) }
                    }
                },
            )

            if (organisations.isNotEmpty()) {
                HelpStrip(organisations = organisations, hue = hue, onShowAll = { onOpenDetail(CardDetail.help) })
            }

            Spacer(Modifier.weight(1f))

            CardFooter(
                card = card,
                showFlipButton = showFlipButton,
                flipLabel = pack.t("card.faceDose"),
                flipIcon = "arrows-counter-clockwise-bold",
                flipProminent = false,
                onOpenSources = { onOpenDetail(CardDetail.about) },
                onFlip = onFlip,
                onPickCountry = onPickCountry,
                onSpin = onSpin,
            )
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun AvoidTile(card: SubstanceCard, hue: Color, onSelectCombo: (String) -> Unit, onShowAll: () -> Unit) {
    val pack = LocalPack.current
    val shownAvoid = card.avoid.shownUpTo(MAX_AVOID)
    val shownCaution = card.caution.shownUpTo(MAX_CAUTION)
    val hiddenAvoid = card.avoid.size - shownAvoid.size
    val hiddenCaution = card.caution.size - shownCaution.size
    fun describe(combo: AvoidCombo) = buildString {
        append("${combo.label}, ${combo.statusLabel}")
        if (combo.isUnreviewed) append(", ${pack.t("review.badgeShort")}")
    }

    val contraindications = if (card.excludeFromMatrix) card.content.contraindications else null
    val avoidTitle = if (card.excludeFromMatrix) {
        pack.t(if (card.cardKind == "mixture") "cardKinds.mixtureAvoidTitle" else "cardKinds.contraindicationsTitle")
    } else {
        pack.t("card.avoid")
    }
    val avoidBtnLabel = pack.t(if (card.excludeFromMatrix) "cardKinds.contraindicationsBtn" else "substanceCard.combos")

    CardTile {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            TileHeading("prohibit-fill", avoidTitle, Modifier.weight(1f), iconColor = hue)
            TileChip(onClick = onShowAll, modifier = Modifier.testTag("card-all-combos")) {
                Text(avoidBtnLabel)
                PhIcon("caret-right-bold", size = 9.dp)
            }
        }
        if (contraindications != null) {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(5.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                contraindications.avoid.forEach { item ->
                    val chipColor = PsyColors.status(item.statusKey)
                    val textColor = PsyColors.inkOnStatus(item.statusKey)
                    val statusIcon = when (item.statusKey) {
                        "serotoninsyndrome" -> "flash"
                        "unsafe" -> "heartbeat"
                        else -> "warning-octagon"
                    }
                    Surface(
                        onClick = onShowAll,
                        shape = CircleShape,
                        color = chipColor,
                        contentColor = textColor,
                    ) {
                        Row(
                            Modifier.defaultMinSize(minHeight = 29.dp).padding(start = 8.dp, end = 10.dp, top = 3.dp, bottom = 3.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp),
                        ) {
                            StatusIcon(statusIcon, size = 15.dp, tint = textColor)
                            Text(item.label, fontSize = 13.sp, fontWeight = FontWeight.ExtraBold, maxLines = 1)
                        }
                    }
                }
            }
            if (contraindications.caution.isNotEmpty()) {
                Text(
                    buildAnnotatedString {
                        withStyle(SpanStyle(fontWeight = FontWeight.Black, color = PsyColors.status("caution"))) {
                            append("${pack.t("card.caution")}: ")
                        }
                        append(contraindications.caution.joinToString(", "))
                    },
                    fontSize = 13.sp,
                    lineHeight = 17.sp,
                    color = PsyColors.inkSoft,
                )
            }
        } else if (card.avoid.isEmpty()) {
            TileText(pack.t("card.avoidNone"))
        } else {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(5.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                shownAvoid.forEach { combo ->
                    val base = PsyColors.status(combo.statusKey)
                    val text = if (combo.isUnreviewed) PsyColors.fg else PsyColors.inkOnStatus(combo.statusKey)
                    Surface(
                        onClick = { onSelectCombo(combo.key) },
                        shape = CircleShape,
                        color = if (combo.isUnreviewed) desaturate(base, 0.38f).copy(alpha = 0.5f) else base,
                        contentColor = text,
                        modifier = Modifier
                            .then(if (combo.isUnreviewed) Modifier.dashedBorder(PsyColors.unreviewedBorder, 999.dp, 1.dp, 4.dp, 3.dp) else Modifier)
                            .semantics { contentDescription = describe(combo) },
                    ) {
                        Row(
                            Modifier.defaultMinSize(minHeight = 29.dp).padding(start = 8.dp, end = 10.dp, top = 3.dp, bottom = 3.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp),
                        ) {
                            StatusIcon(combo.icon, size = 15.dp, tint = text)
                            Text(combo.label, fontSize = 13.sp, fontWeight = FontWeight.ExtraBold, maxLines = 1)
                        }
                    }
                }
                if (hiddenAvoid > 0) {
                    TileChip(onClick = onShowAll) { Text(pack.t("card.otherRoutesCount", "count" to "$hiddenAvoid")) }
                }
            }
        }
        if (!card.excludeFromMatrix && card.caution.isNotEmpty()) {
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(5.dp),
                verticalArrangement = Arrangement.spacedBy(1.dp),
                itemVerticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    "${pack.t("card.caution")}:",
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Black,
                    color = PsyColors.status("caution"),
                )
                shownCaution.forEachIndexed { index, combo ->
                    Text(
                        if (index < shownCaution.lastIndex) "${combo.label}," else combo.label,
                        fontSize = 13.sp,
                        lineHeight = 17.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = if (combo.isUnreviewed) PsyColors.unreviewedFg else PsyColors.inkSoft,
                        textDecoration = if (combo.isUnreviewed) null else TextDecoration.Underline,
                        modifier = Modifier
                            .clip(RoundedCornerShape(3.dp))
                            .clickable(role = Role.Button) { onSelectCombo(combo.key) }
                            .then(if (combo.isUnreviewed) Modifier.dashedUnderline(PsyColors.unreviewedBorder) else Modifier)
                            .padding(horizontal = 1.dp, vertical = 3.dp)
                            .semantics { contentDescription = describe(combo) },
                    )
                }
                if (hiddenCaution > 0) {
                    Text(
                        pack.t("card.otherRoutesCount", "count" to "$hiddenCaution"),
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Bold,
                        color = PsyColors.cardMute,
                        modifier = Modifier
                            .clip(CircleShape)
                            .clickable(role = Role.Button, onClickLabel = pack.t("substanceCard.combos"), onClick = onShowAll)
                            .padding(horizontal = 6.dp, vertical = 3.dp),
                    )
                }
            }
        }
    }
}

private fun Modifier.dashedUnderline(color: Color): Modifier = drawBehind {
    val y = size.height - 2.dp.toPx()
    dashedLine(Offset(0f, y), Offset(size.width, y), color)
}

/** Footer (web `.psy-foot`): address, date and sources on the left, the flip button on the right. */
@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun CardFooter(
    card: SubstanceCard,
    showFlipButton: Boolean,
    flipLabel: String,
    flipIcon: String,
    flipProminent: Boolean,
    onOpenSources: () -> Unit,
    onFlip: () -> Unit,
    onPickCountry: (() -> Unit)? = null,
    onSpin: (() -> Unit)? = null,
) {
    val pack = LocalPack.current
    val versionDate = card.lastUpdated?.takeIf(VersionDate::matches) ?: DEFAULT_CARD_VERSION
    val localePrefix = if (pack.locale == "en") "" else "/${pack.locale}"

    if (onPickCountry != null) {
        Column(Modifier.fillMaxWidth().padding(top = 2.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Row(
                Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                if (showFlipButton) FlipButton(flipLabel, flipIcon, prominent = flipProminent, onClick = onFlip)
                Spacer(Modifier.weight(1f))
                CountryChip(onPickCountry)
            }
            Row(
                Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Row(
                    Modifier.weight(1f),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(5.dp),
                ) {
                    Image(painterResource(R.drawable.logo), null, Modifier.size(14.dp).clip(RoundedCornerShape(3.dp)))
                    Text(
                        "${pack.t("card.brand")}$localePrefix/${card.slug} · $versionDate",
                        fontSize = 11.5.sp,
                        fontWeight = FontWeight.Bold,
                        color = PsyColors.cardMute,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
                Row(
                    Modifier
                        .clip(CircleShape)
                        .combinedClickable(role = Role.Button, onClick = onOpenSources, onLongClick = onSpin)
                        .padding(horizontal = 6.dp, vertical = 3.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(3.dp),
                ) {
                    Text(
                        pack.t("comboCard.sources"),
                        fontSize = 11.5.sp,
                        fontWeight = FontWeight.Bold,
                        color = PsyColors.cardMute,
                        maxLines = 1,
                    )
                    PhIcon("caret-right-bold", size = 9.dp, tint = PsyColors.cardMute)
                }
            }
        }
        return
    }

    Row(
        Modifier.fillMaxWidth().padding(top = 2.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Column(Modifier.weight(1f)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                Image(painterResource(R.drawable.logo), null, Modifier.size(14.dp).clip(RoundedCornerShape(3.dp)))
                Text(
                    "${pack.t("card.brand")}$localePrefix/${card.slug}",
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Bold,
                    color = PsyColors.cardMute,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            Row(
                Modifier
                    .clip(CircleShape)
                    .combinedClickable(role = Role.Button, onClick = onOpenSources, onLongClick = onSpin)
                    .padding(end = 8.dp, top = 4.dp, bottom = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                Text(
                    "$versionDate · ${pack.t("comboCard.sources")}",
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Bold,
                    color = PsyColors.cardMute,
                    maxLines = 1,
                )
                PhIcon("caret-right-bold", size = 9.dp, tint = PsyColors.cardMute)
            }
        }
        if (showFlipButton) FlipButton(flipLabel, flipIcon, prominent = flipProminent, onClick = onFlip)
    }
}

@Composable
private fun RiskRow(risk: RiskItem) {
    Row(
        horizontalArrangement = Arrangement.spacedBy(9.dp),
        verticalAlignment = Alignment.CenterVertically,
        modifier = Modifier.semantics(mergeDescendants = true) {},
    ) {
        Box(Modifier.size(27.dp).background(PsyColors.riskIconWell, RoundedCornerShape(7.dp)), contentAlignment = Alignment.Center) {
            PhIcon(risk.icon, size = 16.dp, tint = PsyColors.riskIcon)
        }
        Text(
            buildAnnotatedString {
                withStyle(SpanStyle(fontWeight = FontWeight.Bold, color = PsyColors.fg)) { append("${risk.title}. ") }
                append(risk.text)
            },
            fontSize = 13.5.sp,
            lineHeight = 17.5.sp,
            color = PsyColors.inkSoft,
        )
    }
}

private val EmergencyTileShape = RoundedCornerShape(12.dp)

/** What to do in an emergency, with the local ambulance and poisoning numbers. Nothing in here is ever cut short. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun EmergencyTile(overdose: Overdose, onOpenEmergencyInfo: () -> Unit) {
    val pack = LocalPack.current
    val country = LocalCountry.current
    val dial = rememberDialer()
    val number = country.emergencyNumber
    val info = country.current
    CardTile(
        modifier = Modifier
            .testTag("tile-emergency")
            .clip(EmergencyTileShape)
            .drawBehind {
                drawRect(
                    Brush.radialGradient(
                        listOf(PsyColors.emergency.copy(alpha = 0.26f), Color.Transparent),
                        center = Offset(size.width, 0f),
                        radius = size.width * 0.8f,
                    ),
                )
            },
        tint = PsyColors.emergency.copy(alpha = 0.11f),
        edge = PsyColors.emergency.copy(alpha = 0.45f),
        onClick = onOpenEmergencyInfo,
        onClickLabel = "${pack.t("card.emergency")}: ${pack.t("sos.recoveryTitle")}",
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            TileHeading(
                "siren-fill",
                pack.t("card.emergency"),
                Modifier.weight(1f),
                iconColor = PsyColors.emergencyIcon,
                textColor = PsyColors.emergencyInk,
            )
            Surface(
                onClick = { dial(number) },
                shape = CircleShape,
                color = PsyColors.emergencyStrong,
                contentColor = Color.White,
                shadowElevation = 4.dp,
                modifier = Modifier
                    .testTag("emergency-call")
                    .semantics { contentDescription = pack.t("card.call", "number" to number) },
            ) {
                Row(
                    Modifier.defaultMinSize(minHeight = 34.dp).padding(horizontal = 14.dp, vertical = 5.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    PhIcon("phone-call-fill", size = 16.dp)
                    Text(number, fontSize = 16.sp, fontWeight = FontWeight.Black, maxLines = 1)
                }
            }
            Box(
                Modifier
                    .size(28.dp)
                    .background(PsyColors.emergency.copy(alpha = 0.22f), CircleShape)
                    .border(1.dp, PsyColors.emergency.copy(alpha = 0.45f), CircleShape),
                contentAlignment = Alignment.Center,
            ) {
                PhIcon("caret-right-bold", size = 11.dp, tint = PsyColors.emergencyInk)
            }
        }
        Text(
            buildAnnotatedString {
                withStyle(SpanStyle(fontWeight = FontWeight.Bold, color = PsyColors.emergencyInk)) { append("${pack.t("card.signs")}: ") }
                append(overdose.signs.joinToString(" · "))
            },
            fontSize = 13.5.sp,
            lineHeight = 17.5.sp,
            color = PsyColors.inkSoft,
        )
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            overdose.actions.forEachIndexed { index, action ->
                Row(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    modifier = Modifier.semantics(mergeDescendants = true) {},
                ) {
                    Text("${index + 1}.", fontSize = 14.sp, lineHeight = 18.sp, fontWeight = FontWeight.Black, color = PsyColors.emergencyMarker)
                    Text(
                        LocalInfoStore.localiseEmergency(action, number),
                        fontSize = 14.sp,
                        lineHeight = 18.sp,
                        fontWeight = FontWeight.Medium,
                        color = PsyColors.fg,
                    )
                }
            }
        }
        val poison = info?.emergency?.poison
        val poisonNote = info?.emergency?.poisonNote?.takeIf { it.isNotBlank() }
        if (poison != null || poisonNote != null) {
            DashedDivider(Modifier.padding(top = 2.dp), color = PsyColors.emergency.copy(alpha = 0.45f))
            if (poison != null) {
                Text(
                    pack.t("card.poisonCentre", "number" to poison.phone),
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Bold,
                    color = PsyColors.emergencyInk,
                    modifier = Modifier
                        .clip(RoundedCornerShape(4.dp))
                        .clickable(role = Role.Button, onClickLabel = pack.t("card.call", "number" to poison.phone)) { dial(poison.phone) }
                        .padding(vertical = 6.dp),
                )
            }
            if (poisonNote != null) {
                Text(poisonNote, fontSize = 12.5.sp, lineHeight = 16.sp, color = PsyColors.emergencyInk.copy(alpha = 0.85f))
            }
        }
    }
}

// ------------------------------------------------------------ Shared

@Composable
fun TileText(text: String, color: Color = PsyColors.inkSoft) {
    Text(text, fontSize = 13.sp, lineHeight = 17.sp, color = color)
}

@Composable
fun FlipButton(title: String, icon: String, prominent: Boolean, onClick: () -> Unit) {
    Surface(
        onClick = onClick,
        shape = CircleShape,
        color = if (prominent) PsyColors.fg else PsyColors.fg.copy(alpha = 0.12f),
        contentColor = if (prominent) PsyColors.ink else PsyColors.fg,
        shadowElevation = if (prominent) 5.dp else 0.dp,
        modifier = Modifier.testTag("card-flip"),
    ) {
        Row(
            Modifier.defaultMinSize(minHeight = 40.dp).padding(horizontal = 15.dp, vertical = 7.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            if (!prominent) PhIcon(icon, size = 15.dp)
            Text(title, fontSize = 14.sp, fontWeight = FontWeight.Black, maxLines = 1)
            if (prominent) PhIcon(icon, size = 15.dp)
        }
    }
}

@Composable
fun DependenceMeter(level: Int, height: Dp = 6.dp) {
    Row(horizontalArrangement = Arrangement.spacedBy(3.dp)) {
        (1..5).forEach { step ->
            Box(
                Modifier
                    .weight(1f)
                    .height(height)
                    .background(if (step <= level) PsyColors.dependence(level) else PsyColors.fg.copy(alpha = 0.12f), CircleShape),
            )
        }
    }
}
