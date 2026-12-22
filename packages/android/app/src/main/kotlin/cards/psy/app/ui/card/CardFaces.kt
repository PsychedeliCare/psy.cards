package cards.psy.app.ui.card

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
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.PlatformTextStyle
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cards.psy.app.R
import cards.psy.app.data.CardContent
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
import cards.psy.app.ui.components.LabelLayout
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
import kotlin.math.abs

private const val DEFAULT_CARD_VERSION = "2026-12-21"

// ------------------------------------------------------------- Front

/**
 * Denser A6 bento card front aligned with latest web `card/CardFront.astro`:
 * - Coloured header with single-line/balanced title, 2D floating synonym word cloud,
 *   non-overlapping glowing white molecule artwork, and info trigger -> `about`
 * - Top 7/5 bento row: Dose tile (`7f`) + 1:1 iridescent Hologram stamp & category pill (`5f`)
 * - Paired 7/5 bento rows: Personal + Spacing, Effects over time + Effects
 * - Test & prepare tile with colorimetric reagent preview dots -> `prepare`
 * - Compact two-row footer (`Risks & safety ↻` pill above `psy.cards/<slug> · <date> · Sources >`)
 * - Full-sheet holographic security-foil watermark overlay (via `CardSurface`)
 */
@OptIn(ExperimentalLayoutApi::class)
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
    val body = LocalBody.current
    val context = LocalContext.current
    val content = card.content
    val unreviewed = card.isUnreviewed
    val rawHue = PsyColors.group(card.group)
    val hue = if (unreviewed) desaturate(rawHue, 0.36f) else rawHue
    val face = PsyColors.face(card.group, unreviewed)
    val hologramRes = GeneratedHolograms.bySlug[card.slug]
    val isPerKgChart = card.personal is PersonalDose.PerKgChart
    val showDoseTip = card.primary?.chartable == true && content.dose != null && !isPerKgChart
    val showPersonalTile = card.personal != null || showDoseTip
    val hasSpacing = content.spacing != null
    val effects = content.effects.orEmpty()
    val pwEffectCount = card.details.pwEffects.size
    val curve = remember(card.key, card.timing) { EffectCurveMath.buildCardCurve(card.timing) }
    val perKgWeight = if (card.primary?.perKg == true) body.weightKg else null
    val personal = card.personal
    val markerValue = if (personal is PersonalDose.MgPerKg && body.sex != null && body.weightKg != null) {
        PersonalDoseMath.upperLimitMg(body.weightKg!!, if (body.sex == Sex.male) personal.male else personal.female)
    } else null
    val bodyConfigured = !body.isEmpty
    val formattedName = remember(card.displayName) { formatSubstanceTitle(card.displayName) }
    val reduceMotion = android.provider.Settings.Global.getFloat(
        context.contentResolver,
        android.provider.Settings.Global.ANIMATOR_DURATION_SCALE,
        1f,
    ) == 0f
    var chipsSettled by remember(card.key) { mutableStateOf(preview || reduceMotion) }
    LaunchedEffect(card.key) {
        if (!preview && !reduceMotion && !chipsSettled) {
            delay(40)
            chipsSettled = true
        }
    }

    CardSurface(
        card = card,
        front = true,
        showsShadow = !preview,
        angleProvider = angleProvider,
        receded = receded,
        modifier = modifier,
        header = {
            val molRes = moleculeAsset?.let { GeneratedMolecules.byAsset[it] }
            Row(
                Modifier
                    .fillMaxWidth()
                    .then(
                        if (!preview) {
                            Modifier.clickable(
                                role = Role.Button,
                                onClickLabel = pack.t("card.details", "name" to card.displayName),
                            ) {
                                onOpenDetail(CardDetail.about)
                            }
                        } else Modifier,
                    )
                    .padding(horizontal = 10.dp, vertical = 5.dp)
                    .heightIn(min = 38.dp)
                    .testTag("card-header"),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                val isWrappedMultiWord = formattedName.length > 14 && formattedName.contains(" ")
                if (isWrappedMultiWord) {
                    Text(
                        formattedName,
                        fontSize = 17.5.sp,
                        lineHeight = 18.5.sp,
                        fontWeight = FontWeight.Black,
                        letterSpacing = (-0.5).sp,
                        color = Color.White,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier
                            .widthIn(max = if (molRes != null) 152.dp else 210.dp)
                            .semantics { heading() },
                    )
                } else {
                    val maxTitleSp = when {
                        formattedName.length > 13 -> 19.5.sp
                        formattedName.length > 10 -> 22.sp
                        else -> 26.sp
                    }
                    BasicText(
                        formattedName,
                        style = TextStyle(
                            fontSize = maxTitleSp,
                            lineHeight = 28.sp,
                            fontWeight = FontWeight.Black,
                            letterSpacing = (-0.75).sp,
                            color = Color.White,
                        ),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        autoSize = TextAutoSize.StepBased(minFontSize = 15.sp, maxFontSize = maxTitleSp, stepSize = 0.5.sp),
                        modifier = Modifier
                            .widthIn(max = if (molRes != null) 170.dp else 235.dp)
                            .semantics { heading() },
                    )
                }

                // 2D floating synonym word cloud filling open header space (web `.psy-head__cloud`)
                HeaderWordCloud(
                    key = card.key,
                    displayName = formattedName,
                    aliases = card.aliases,
                    modifier = Modifier.weight(1f).height(36.dp),
                )

                if (molRes != null) {
                    Box(
                        Modifier.size(44.dp),
                        contentAlignment = Alignment.Center,
                    ) {
                        Box(
                            Modifier
                                .size(44.dp)
                                .background(
                                    Brush.radialGradient(
                                        listOf(
                                            Color.White.copy(alpha = 0.24f),
                                            Color.White.copy(alpha = 0.08f),
                                            Color.Transparent,
                                        ),
                                    ),
                                    CircleShape,
                                ),
                        )
                        Image(
                            painterResource(molRes),
                            contentDescription = null,
                            contentScale = ContentScale.Fit,
                            colorFilter = ColorFilter.tint(Color.White),
                            modifier = Modifier.size(38.dp).alpha(if (unreviewed) 0.72f else 0.92f),
                        )
                    }
                }

                if (!preview) {
                    Box(
                        Modifier
                            .size(26.dp)
                            .background(Color.White.copy(alpha = 0.18f), CircleShape)
                            .border(1.dp, Color.White.copy(alpha = 0.32f), CircleShape),
                        contentAlignment = Alignment.Center,
                    ) {
                        PhIcon("info-bold", size = 13.dp, tint = Color.White.copy(alpha = 0.94f))
                    }
                }
            }
        },
    ) {
        Column(
            Modifier
                .fillMaxWidth()
                .padding(horizontal = 10.dp, vertical = 8.5.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            if (unreviewed) {
                UnreviewedBanner(
                    variant = UnreviewedBannerVariant.Card,
                    verificationStatus = card.verificationStatus,
                    lastUpdated = card.lastUpdated,
                )
            }

            // Top 7/5 bento row: Dose tile + Hologram stamp & category pill (web `commit 8a1ad64`)
            if (hologramRes != null) {
                Row(
                    Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    DoseTile(
                        card = card,
                        hue = hue,
                        face = face,
                        perKgWeight = perKgWeight,
                        markerValue = markerValue,
                        bodyConfigured = bodyConfigured,
                        narrow = true,
                        preview = preview,
                        onOpenDetail = onOpenDetail,
                        modifier = Modifier.weight(7f),
                    )
                    HologramStampSlot(
                        hologramRes = hologramRes,
                        groupLabel = card.groupLabel,
                        hue = hue,
                        unreviewed = unreviewed,
                        angleProvider = angleProvider,
                        modifier = Modifier.weight(5f),
                    )
                }
            } else {
                Row(
                    Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.End,
                ) {
                    Text(
                        card.groupLabel.uppercase(),
                        fontSize = 9.sp,
                        fontWeight = FontWeight.Black,
                        letterSpacing = 0.9.sp,
                        color = if (unreviewed) PsyColors.fg else PsyColors.ink,
                        modifier = Modifier
                            .background(hue, CircleShape)
                            .padding(horizontal = 7.5.dp, vertical = 2.5.dp),
                    )
                }
                DoseTile(
                    card = card,
                    hue = hue,
                    face = face,
                    perKgWeight = perKgWeight,
                    markerValue = markerValue,
                    bodyConfigured = bodyConfigured,
                    narrow = false,
                    preview = preview,
                    onOpenDetail = onOpenDetail,
                )
            }

            // Paired 7/5 bento row: Personal ("For you" / "Start low") + Spacing
            if (showPersonalTile || hasSpacing) {
                Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    if (showPersonalTile) {
                        val personalClickable = card.personal != null && !preview
                        CardTile(
                            modifier = Modifier.weight(if (hasSpacing) 7f else 12f).fillMaxHeight().testTag("tile-personal"),
                            onClick = if (personalClickable) ({ onOpenDetail(CardDetail.body) }) else null,
                            onClickLabel = pack.t("body.title"),
                        ) {
                            PersonalTileBody(card, hue, showEditIcon = card.personal != null && !preview)
                        }
                    }
                    content.spacing?.let { spacing ->
                        CardTile(
                            modifier = Modifier.weight(if (showPersonalTile) 5f else 12f).fillMaxHeight().testTag("tile-spacing"),
                            onClick = if (!preview) ({ onOpenDetail(CardDetail.spacing) }) else null,
                            onClickLabel = pack.t("card.why"),
                        ) {
                            SpacingTileCompact(card, spacing, hue, showInfoIcon = !preview)
                        }
                    }
                }
            }

            // Paired 7/5 bento row: Effects over time + Effects
            if (curve != null || card.hasTiming || effects.isNotEmpty()) {
                val showTiming = curve != null || card.hasTiming
                val showEffects = effects.isNotEmpty()
                Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    if (showTiming) {
                        val canExpandTimeline = curve != null && !preview
                        CardTile(
                            modifier = Modifier.weight(if (showEffects) 7f else 12f).fillMaxHeight().testTag("tile-timeline"),
                            onClick = if (canExpandTimeline) ({ onOpenDetail(CardDetail.timeline) }) else null,
                            onClickLabel = pack.t("timeline.open"),
                        ) {
                            EffectsOverTimeTile(card, curve, hue, preview = preview)
                        }
                    }
                    if (showEffects) {
                        CardTile(
                            modifier = Modifier.weight(if (showTiming) 5f else 12f).fillMaxHeight().testTag("tile-effects"),
                            onClick = if (pwEffectCount > 0 && !preview) ({ onOpenDetail(CardDetail.effects) }) else null,
                            onClickLabel = pack.t("effects.subjectiveEffects"),
                        ) {
                            EffectsTileBody(effects, pwEffectCount, hue, settled = chipsSettled, animate = !preview && !reduceMotion, preview = preview)
                        }
                    }
                }
            }

            // Test & prepare with inline colorimetric reagent preview dots
            if (content.prepare != null) {
                val reactions = card.reagents?.reactions.orEmpty()
                CardTile(
                    modifier = Modifier.testTag("tile-prepare"),
                    onClick = if (!preview) ({ onOpenDetail(CardDetail.prepare) }) else null,
                    onClickLabel = pack.t("card.prepare"),
                ) {
                    Row(
                        Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        TileHeading("test-tube-fill", pack.t("card.prepare"), Modifier.weight(1f), iconColor = hue)
                        if (reactions.isNotEmpty()) {
                            ReagentDotsPreview(reactions.take(5))
                        }
                        if (!preview) {
                            PhIcon("info-bold", size = 12.dp, tint = PsyColors.fgMute)
                        }
                    }
                    TileText(content.prepare)
                    if (content.dose != null && (personal is PersonalDose.Bac || personal is PersonalDose.Caffeine)) {
                        DashedDivider()
                        TileText(content.dose, color = PsyColors.fgMute)
                    }
                }
            }

            if (!preview) {
                Spacer(Modifier.weight(1f))
                CardFooter(
                    card = card,
                    showFlipButton = showFlipButton,
                    flipLabel = pack.t("card.flipToSafety"),
                    flipIcon = "arrows-clockwise-bold",
                    flipProminent = true,
                    alignFlipEnd = true,
                    onOpenSources = { onOpenDetail(CardDetail.about) },
                    onFlip = onFlip,
                    onSpin = onSpin,
                )
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun DoseTile(
    card: SubstanceCard,
    hue: Color,
    face: Color,
    perKgWeight: Double?,
    markerValue: Double?,
    bodyConfigured: Boolean,
    narrow: Boolean,
    preview: Boolean,
    onOpenDetail: (CardDetail) -> Unit,
    modifier: Modifier = Modifier,
) {
    val pack = LocalPack.current
    val content = card.content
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
    CardTile(modifier = modifier, compact = narrow) {
        Row(
            Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            TileHeading(doseIcon, doseTitle, Modifier.weight(1f), iconColor = hue)
            if (!narrow) {
                val reference = card.referenceName
                if (reference != null && card.primary?.chartable == true) {
                    Text(
                        reference,
                        fontSize = 9.5.sp,
                        fontWeight = FontWeight.Bold,
                        color = PsyColors.fg,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier
                            .background(hue.copy(alpha = 0.22f), CircleShape)
                            .padding(horizontal = 6.dp, vertical = 1.5.dp)
                            .semantics { contentDescription = pack.t("card.reference", "name" to reference) },
                    )
                }
                card.primary?.let { RouteLabel(it, perKgWeight?.let { w -> "mg · ${pack.number(w)} kg" }) }
            }
            if (!preview) {
                Row(horizontalArrangement = Arrangement.spacedBy(3.dp), verticalAlignment = Alignment.CenterVertically) {
                    val danger = card.marginDanger
                    Surface(
                        onClick = { onOpenDetail(CardDetail.ld50) },
                        shape = CircleShape,
                        color = if (danger) PsyColors.emergency.copy(alpha = 0.22f) else PsyColors.fg.copy(alpha = 0.08f),
                        contentColor = if (danger) PsyColors.emergencyInk else PsyColors.fgMute,
                        border = BorderStroke(1.dp, if (danger) PsyColors.emergency.copy(alpha = 0.55f) else PsyColors.tileEdge),
                        modifier = Modifier
                            .defaultMinSize(minHeight = 22.dp)
                            .testTag("dose-ld50")
                            .semantics { contentDescription = pack.t("card.margin") },
                    ) {
                        Row(
                            Modifier.padding(horizontal = 5.5.dp, vertical = 2.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(2.5.dp),
                        ) {
                            PhIcon(if (danger) "warning-fill" else "skull-fill", size = 10.dp, tint = if (danger) PsyColors.emergencyIcon else PsyColors.fgMute)
                            Text("LD₅₀", fontSize = 9.5.sp, fontWeight = FontWeight.Black, maxLines = 1)
                        }
                    }

                    BodyHeaderButton(
                        configured = bodyConfigured,
                        hue = hue,
                        onClick = { onOpenDetail(CardDetail.body) },
                    )

                    if (card.otherRoutes.isNotEmpty() || card.hasDoseDetails) {
                        Surface(
                            onClick = { onOpenDetail(CardDetail.doses) },
                            shape = CircleShape,
                            color = PsyColors.fg.copy(alpha = 0.08f),
                            contentColor = PsyColors.fg,
                            border = BorderStroke(1.dp, PsyColors.tileEdge),
                            modifier = Modifier
                                .defaultMinSize(minHeight = 22.dp)
                                .testTag("dose-routes")
                                .semantics {
                                    contentDescription = if (card.otherRoutes.isNotEmpty()) {
                                        "${pack.t("card.otherRoutes")} (${card.otherRoutes.size})"
                                    } else {
                                        pack.t("doseChart.title")
                                    }
                                },
                        ) {
                            Row(
                                Modifier.padding(horizontal = 5.5.dp, vertical = 2.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(2.dp),
                            ) {
                                if (card.otherRoutes.isNotEmpty()) {
                                    Text(pack.t("card.otherRoutesCount", "count" to "${card.otherRoutes.size}"), fontSize = 9.5.sp, fontWeight = FontWeight.Bold, maxLines = 1)
                                    PhIcon("caret-down-bold", size = 8.dp)
                                } else {
                                    PhIcon("info-bold", size = 10.5.dp)
                                }
                            }
                        }
                    }
                }
            }
        }
        if (narrow && (card.primary != null || card.referenceName != null)) {
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(5.dp),
                verticalArrangement = Arrangement.spacedBy(2.dp),
                itemVerticalAlignment = Alignment.CenterVertically,
            ) {
                card.primary?.let { RouteLabel(it, perKgWeight?.let { w -> "mg · ${pack.number(w)} kg" }) }
                val reference = card.referenceName
                if (reference != null && card.primary?.chartable == true) {
                    Text(
                        reference,
                        fontSize = 9.5.sp,
                        fontWeight = FontWeight.Bold,
                        color = PsyColors.fg,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier
                            .background(hue.copy(alpha = 0.22f), CircleShape)
                            .padding(horizontal = 5.5.dp, vertical = 1.dp)
                            .semantics { contentDescription = pack.t("card.reference", "name" to reference) },
                    )
                }
            }
        }
        val primary = card.primary
        val breakdown = content.breakdown.orEmpty()
        when {
            primary != null && primary.chartable -> DoseScale(primary, Modifier.padding(horizontal = 1.dp), face, perKgWeight, markerValue)
            primary != null -> DoseList(primary.rows)
            breakdown.isNotEmpty() -> {
                Column(verticalArrangement = Arrangement.spacedBy(3.5.dp)) {
                    breakdown.forEach { row ->
                        Row(
                            Modifier
                                .fillMaxWidth()
                                .background(PsyColors.fg.copy(alpha = 0.045f), RoundedCornerShape(6.dp))
                                .padding(horizontal = 6.dp, vertical = 3.5.dp),
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            Text(row.label, fontSize = 10.5.sp, lineHeight = 13.5.sp, fontWeight = FontWeight.ExtraBold, color = hue)
                            Text(row.value, fontSize = 10.5.sp, lineHeight = 13.5.sp, fontWeight = FontWeight.SemiBold, color = PsyColors.inkSoft)
                        }
                    }
                    content.dose?.let { Text(it, fontSize = 11.sp, lineHeight = 14.5.sp, color = PsyColors.fg) }
                }
            }
            content.dose != null -> Text(content.dose, fontSize = 12.sp, lineHeight = 15.5.sp, color = PsyColors.fg)
        }
    }
}

/**
 * Deterministic 2D floating synonym word-cloud layout inside the coloured outer header
 * (web `CardFront.astro` `buildHeaderWordCloud()` + `.psy-head__cloud`), measured against
 * actual glyph widths so words never collide or clip.
 */
@Composable
private fun HeaderWordCloud(
    key: String,
    displayName: String,
    aliases: List<String>,
    modifier: Modifier = Modifier,
) {
    val candidates = remember(key, displayName, aliases) {
        val normTitle = displayName.trim().lowercase()
        val sizes = listOf(9.sp, 8.2.sp, 8.8.sp, 8.sp, 8.5.sp, 8.sp)
        val weights = listOf(
            FontWeight.Bold,
            FontWeight.SemiBold,
            FontWeight.Bold,
            FontWeight.Medium,
            FontWeight.SemiBold,
            FontWeight.Medium,
        )
        val opacities = listOf(0.84f, 0.64f, 0.76f, 0.58f, 0.72f, 0.58f)
        aliases
            .map { it.trim() }
            .filter { it.isNotEmpty() && it.lowercase() != normTitle && it.length <= 16 }
            .take(6)
            .mapIndexed { i, text ->
                CloudCandidate(
                    text = text,
                    fontSize = sizes[i % sizes.size],
                    weight = weights[i % weights.size],
                    opacity = opacities[i % opacities.size],
                    order = i,
                )
            }
    }

    if (candidates.isEmpty()) {
        Spacer(modifier)
        return
    }

    val seed = remember(key) {
        var acc = 0
        for (ch in key) acc = (acc * 31 + ch.code) and 0x7FFFFFFF
        acc
    }

    Layout(
        content = {
            candidates.forEach { word ->
                Text(
                    word.text,
                    fontSize = word.fontSize,
                    lineHeight = 10.sp,
                    fontWeight = word.weight,
                    color = Color.White.copy(alpha = word.opacity),
                    maxLines = 1,
                    style = TextStyle(platformStyle = PlatformTextStyle(includeFontPadding = false)),
                )
            }
        },
        modifier = modifier.clearAndSetSemantics {},
    ) { measurables, constraints ->
        val availW = constraints.maxWidth
        val availH = constraints.maxHeight
        if (availW < 42.dp.roundToPx() || availH <= 0) {
            return@Layout layout(availW.coerceAtLeast(0), availH.coerceAtLeast(0)) {}
        }

        val gapPx = 10.dp.roundToPx()
        val padPx = 5.dp.roundToPx()
        val placeables = measurables.map { it.measure(constraints.copy(minWidth = 0, minHeight = 0)) }
        // Two well-separated vertical lanes so words never touch vertically inside the 36dp header.
        val laneCount = 2
        val lanes = Array(laneCount) { mutableListOf<Int>() }
        val laneWidths = IntArray(laneCount)
        var totalPlaced = 0

        placeables.forEachIndexed { idx, p ->
            if (p.width > availW - padPx * 2) return@forEachIndexed
            val eligible = (0 until laneCount).filter { lane ->
                lanes[lane].size < 2 &&
                    laneWidths[lane] + (if (lanes[lane].isNotEmpty()) gapPx else 0) + p.width <= availW - padPx * 2
            }
            if (eligible.isEmpty()) return@forEachIndexed
            val chosen = eligible.sortedWith { a, b ->
                if (lanes[a].size != lanes[b].size) lanes[a].size - lanes[b].size
                else {
                    val remDiff = (availW - laneWidths[b]) - (availW - laneWidths[a])
                    if (abs(remDiff) > 6) remDiff else ((a + seed) % laneCount) - ((b + seed) % laneCount)
                }
            }.first()
            laneWidths[chosen] += (if (lanes[chosen].isNotEmpty()) gapPx else 0) + p.width
            lanes[chosen].add(idx)
            totalPlaced++
        }

        val activeLanes = (0 until laneCount).filter { lanes[it].isNotEmpty() }
        val flip = if (seed % 2 == 1) -1 else 1
        val gapPct = (gapPx.toDouble() / availW.coerceAtLeast(1)) * 100.0

        layout(availW, availH) {
            if (activeLanes.isEmpty()) return@layout
            if (totalPlaced == 1) {
                val p = placeables[lanes[activeLanes[0]][0]]
                p.placeRelative((availW - p.width) / 2, (availH - p.height) / 2)
                return@layout
            }
            val baseYs = if (activeLanes.size == 1) listOf(0.50f) else listOf(0.26f, 0.76f)
            val pairTemplates = if (flip > 0) {
                listOf(listOf(22.0, 74.0), listOf(34.0, 84.0))
            } else {
                listOf(listOf(34.0, 84.0), listOf(22.0, 74.0))
            }

            activeLanes.forEachIndexed { laneIdx, laneId ->
                val indices = lanes[laneId]
                val count = indices.size
                val targets = when (count) {
                    1 -> listOf(if ((laneIdx + flip) % 2 == 0) 34.0 else 68.0)
                    else -> pairTemplates[laneIdx % 2]
                }
                val placed = LabelLayout.spread(
                    indices.mapIndexed { j, idx ->
                        val wPct = (placeables[idx].width.toDouble() / availW) * 100.0
                        LabelLayout.Box(targets[j], wPct, priority = 10 - candidates[idx].order)
                    },
                    gap = gapPct,
                )
                val centerY = (availH * baseYs[laneIdx]).toInt()
                for (item in placed) {
                    val p = placeables[indices[item.index]]
                    val centerX = ((item.x / 100.0) * availW).toInt()
                    val x = (centerX - p.width / 2).coerceIn(padPx, (availW - p.width - padPx).coerceAtLeast(0))
                    val y = (centerY - p.height / 2).coerceIn(0, (availH - p.height).coerceAtLeast(0))
                    p.placeRelative(x, y)
                }
            }
        }
    }
}

private data class CloudCandidate(
    val text: String,
    val fontSize: androidx.compose.ui.unit.TextUnit,
    val weight: FontWeight,
    val opacity: Float,
    val order: Int,
)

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
            contentColor = if (configured) PsyColors.fg else PsyColors.fgMute,
            border = BorderStroke(1.dp, if (configured) hue.copy(alpha = 0.55f) else PsyColors.tileEdge),
            modifier = Modifier.size(22.dp).semantics { contentDescription = desc },
        ) {
            Box(contentAlignment = Alignment.Center) {
                PhIcon("user-fill", size = 11.dp, tint = if (configured) hue else PsyColors.fgMute)
            }
        }
        if (configured) {
            Box(
                Modifier
                    .align(Alignment.TopEnd)
                    .offset(x = (-0.5).dp, y = 0.5.dp)
                    .size(6.dp)
                    .background(hue, CircleShape)
                    .border(1.dp, PsyColors.ink2, CircleShape),
            )
        }
    }
}

@Composable
private fun ColumnScope.PersonalTileBody(card: SubstanceCard, hue: Color, showEditIcon: Boolean) {
    val pack = LocalPack.current
    val body = LocalBody.current
    val personal = card.personal
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        TileHeading(
            if (personal == null) "sparkle-fill" else "user-fill",
            pack.t(if (personal == null) "card.startLow" else "card.forYou"),
            modifier = Modifier.weight(1f),
            iconColor = hue,
        )
        if (showEditIcon) {
            PhIcon("sliders-horizontal-bold", size = 12.dp, tint = PsyColors.fgMute)
        }
    }
    when {
        personal == null -> card.content.dose?.let { TileText(it) }
        personal is PersonalDose.ReferenceWeight -> {
            val weight = body.weightKg
            val lighter = weight?.let { PersonalDoseMath.lighterThanPct(personal.weightKg, it) }
            Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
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
                    fontSize = 11.5.sp,
                    lineHeight = 15.sp,
                    color = PsyColors.inkSoft,
                )
                card.content.dose?.let { TileText(it, color = PsyColors.fgMute) }
            }
        }
        else -> {
            val result = PersonalResult.make(personal, body.snapshot, pack)
            AnimatedContent(result, label = "personal") { shown ->
                if (shown != null) {
                    Column(verticalArrangement = Arrangement.spacedBy(1.5.dp)) {
                        Text(
                            shown.value,
                            fontSize = if (shown.value.length > 9) 16.5.sp else 20.sp,
                            fontWeight = FontWeight.Black,
                            letterSpacing = (-0.5).sp,
                            color = PsyColors.fg,
                            maxLines = 1,
                        )
                        Text(shown.label, fontSize = 11.sp, fontWeight = FontWeight.Bold, color = PsyColors.fg)
                        Text(shown.formula, fontSize = 10.sp, color = PsyColors.fgMute)
                    }
                } else {
                    TileText(
                        when (personal) {
                            is PersonalDose.Bac -> pack.t("card.setBody")
                            is PersonalDose.Caffeine -> pack.t("card.setWeight")
                            else -> card.content.dose ?: ""
                        },
                    )
                }
            }
        }
    }
}

/** Compact spacing tile (value + calendar dots + info icon; prose opens in `spacing` modal). */
@Composable
private fun ColumnScope.SpacingTileCompact(
    card: SubstanceCard,
    spacing: SpacingText,
    hue: Color,
    showInfoIcon: Boolean = true,
) {
    val pack = LocalPack.current
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        TileHeading("calendar-dots-fill", pack.t("card.spacing"), modifier = Modifier.weight(1f), iconColor = hue)
        if (showInfoIcon) {
            PhIcon("info-bold", size = 12.dp, tint = PsyColors.fgMute)
        }
    }
    Column(verticalArrangement = Arrangement.spacedBy(1.5.dp)) {
        Text(spacing.value, fontSize = 18.sp, lineHeight = 20.sp, fontWeight = FontWeight.Black, letterSpacing = (-0.5).sp, color = PsyColors.fg, maxLines = 1)
        Text(spacing.label, fontSize = 11.sp, lineHeight = 13.5.sp, fontWeight = FontWeight.Bold, color = hue, maxLines = 2)
    }
    val cells = card.spacing.cells
    if (cells.isNotEmpty()) {
        Column(Modifier.clearAndSetSemantics {}, verticalArrangement = Arrangement.spacedBy(2.5.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(3.dp)) {
                cells.forEach { used ->
                    Box(
                        Modifier
                            .size(6.dp)
                            .then(if (used) Modifier.shadow(3.dp, CircleShape, ambientColor = hue, spotColor = hue) else Modifier)
                            .background(if (used) hue else PsyColors.fg.copy(alpha = 0.13f), CircleShape),
                    )
                }
            }
            Text(
                pack.t("card.spacingSpan", "count" to "${cells.size}", "unit" to pack.t("card.units.${card.spacing.unit ?: "week"}")),
                fontSize = 9.5.sp,
                color = PsyColors.fgMute,
            )
        }
    }
}

/** Front face "Effects over time" tile: mini 26+6 bar curve + come-up / ≈ peak / total stats. */
@Composable
private fun ColumnScope.EffectsOverTimeTile(card: SubstanceCard, curve: EffectCurveData?, hue: Color, preview: Boolean = false) {
    val pack = LocalPack.current
    val timeline = remember(card.key, card.timing) { EffectCurveMath.buildTimeline(card.timing) }
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        TileHeading("clock-fill", pack.t("card.effectsOverTime"), modifier = Modifier.weight(1f), iconColor = hue)
        if (curve != null && !preview) {
            PhIcon("arrows-out-simple-bold", size = 11.5.dp, tint = PsyColors.fgMute)
        }
    }
    if (curve != null) {
        EffectCurveSparkline(curve, hue, isLsd = card.key == "lsd", preview = preview)
    }
    val stats = buildList {
        card.timing.onset?.let {
            val fmt = EffectCurveMath.formatTimingRange(it, pack.javaLocale)
            add(Triple(pack.t("card.phaseOnset"), "${fmt.value} ${fmt.unit}", false))
        }
        if (timeline != null) {
            val peakFmt = EffectCurveMath.formatApproxHours(timeline.peakEnd - timeline.peakStart, pack.javaLocale)
            add(Triple("≈ ${pack.t("card.phasePeak")}", "${peakFmt.value} ${peakFmt.unit}", false))
        }
        card.timing.duration?.let {
            val fmt = EffectCurveMath.formatTimingRange(it, pack.javaLocale)
            add(Triple(pack.t("timeline.total"), "${fmt.value} ${fmt.unit}", true))
        }
    }
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        stats.forEach { (label, value, isTotal) ->
            Column(Modifier.semantics(mergeDescendants = true) {}, verticalArrangement = Arrangement.spacedBy(0.5.dp)) {
                Text(
                    label,
                    fontSize = 9.5.sp,
                    fontWeight = FontWeight.Bold,
                    color = if (isTotal) PsyColors.fgMute else hue,
                    maxLines = 1,
                )
                Text(value, fontSize = 11.sp, fontWeight = FontWeight.Black, color = PsyColors.fg, maxLines = 1)
            }
        }
    }
}

/** Curated effects list + `+N >` Subjective Experience chip. */
@Composable
private fun ColumnScope.EffectsTileBody(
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
                    fontSize = 9.5.sp,
                    fontWeight = FontWeight.Black,
                    color = PsyColors.fg,
                )
                PhIcon("caret-right-bold", size = 8.dp, tint = PsyColors.fgMute)
            }
        }
    }
    Column(Modifier.semantics(mergeDescendants = true) {}, verticalArrangement = Arrangement.spacedBy(3.5.dp)) {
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
                Box(Modifier.width(14.dp), contentAlignment = Alignment.Center) { PhIcon(effect.icon, size = 12.dp, tint = hue) }
                Text(effect.label, fontSize = 11.5.sp, lineHeight = 14.sp, fontWeight = FontWeight.SemiBold, color = PsyColors.fg)
            }
        }
    }
}

// -------------------------------------------------------------- Back

/**
 * Denser A6 bento card back (web `card/CardBack.astro`) in exact web order:
 * 1. Key risks (`span-12`)
 * 2. Don't mix with + inline Caution (`span-12`)
 * 3. Too much? Emergency (`span-12`) with local number, Poisoning advice & Will police come?
 * 4. Legal status (`span-7`) paired with Dependence (`span-5`, 2-line clamp)
 * 5. Help & support compact strip (`span-12`, hidden when 0 orgs)
 * 6. Compact two-row footer (`↺ Dose` pill above `psy.cards/<slug> · <date> · Sources >`)
 */
@OptIn(ExperimentalLayoutApi::class)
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
    val content: CardContent = card.content
    val unreviewed = card.isUnreviewed
    val rawHue = PsyColors.group(card.group)
    val hue = if (unreviewed) desaturate(rawHue, 0.36f) else rawHue
    val maxAvoid = 5
    val shownAvoid = if (card.avoid.size > maxAvoid + 1) card.avoid.take(maxAvoid) else card.avoid
    val hiddenAvoid = card.avoid.size - shownAvoid.size
    val maxCaution = 5
    val shownCaution = if (card.caution.size > maxCaution + 1) card.caution.take(maxCaution) else card.caution
    val hiddenCaution = card.caution.size - shownCaution.size
    val organisations = country.organisations(card.key)

    CardSurface(
        card = card,
        front = false,
        angleProvider = angleProvider,
        receded = receded,
        modifier = modifier,
        header = {
            Column(
                Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 10.dp, vertical = 6.dp),
                verticalArrangement = Arrangement.spacedBy(1.dp),
            ) {
                Text(
                    formatSubstanceTitle(card.displayName).uppercase(),
                    fontSize = 9.5.sp,
                    lineHeight = 11.sp,
                    fontWeight = FontWeight.Black,
                    letterSpacing = 1.1.sp,
                    color = Color.White.copy(alpha = 0.84f),
                )
                Text(
                    pack.t("card.flipToSafety"),
                    fontSize = 18.sp,
                    lineHeight = 20.sp,
                    fontWeight = FontWeight.Black,
                    letterSpacing = (-0.5).sp,
                    color = Color.White,
                    modifier = Modifier.semantics { heading() },
                )
            }
        },
    ) {
        Column(
            Modifier
                .fillMaxWidth()
                .padding(horizontal = 9.dp, vertical = 7.dp),
            verticalArrangement = Arrangement.spacedBy(4.5.dp),
        ) {
            if (unreviewed) {
                UnreviewedBanner(variant = UnreviewedBannerVariant.Compact)
            }

            // 1. Key risks
            content.risks?.takeIf { it.isNotEmpty() }?.let { risks ->
                CardTile(compact = true) {
                    TileHeading("warning-fill", pack.t("card.risks"), iconColor = hue)
                    Column(verticalArrangement = Arrangement.spacedBy(4.5.dp)) { risks.forEach { RiskRow(it) } }
                }
            }

            // 2. Don't mix with + inline Caution (or non-matrix Contraindications)
            val contraindications = if (card.excludeFromMatrix) content.contraindications else null
            val avoidTitle = if (card.excludeFromMatrix) {
                pack.t(if (card.cardKind == "mixture") "cardKinds.mixtureAvoidTitle" else "cardKinds.contraindicationsTitle")
            } else {
                pack.t("card.avoid")
            }
            val avoidBtnLabel = pack.t(if (card.excludeFromMatrix) "cardKinds.contraindicationsBtn" else "substanceCard.combos")
            CardTile(compact = true) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    TileHeading("prohibit-fill", avoidTitle, Modifier.weight(1f), iconColor = hue)
                    TileChip(
                        onClick = { onOpenDetail(CardDetail.combinations) },
                        modifier = Modifier.testTag("card-all-combos"),
                    ) {
                        Text(avoidBtnLabel, fontSize = 10.sp)
                        PhIcon("caret-right-bold", size = 9.dp)
                    }
                }
                if (contraindications != null) {
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        contraindications.avoid.forEach { item ->
                            val chipColor = PsyColors.status(item.statusKey)
                            val textColor = PsyColors.inkOnStatus(item.statusKey)
                            val statusIcon = when (item.statusKey) {
                                "serotoninsyndrome" -> "flash"
                                "unsafe" -> "heartbeat"
                                else -> "warning-octagon"
                            }
                            Surface(
                                onClick = { onOpenDetail(CardDetail.combinations) },
                                shape = CircleShape,
                                color = chipColor,
                                contentColor = textColor,
                            ) {
                                Row(
                                    Modifier.defaultMinSize(minHeight = 24.dp).padding(start = 6.dp, end = 8.dp, top = 2.5.dp, bottom = 2.5.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(3.5.dp),
                                ) {
                                    StatusIcon(statusIcon, size = 12.5.dp, tint = textColor)
                                    Text(item.label, fontSize = 11.sp, fontWeight = FontWeight.Black, maxLines = 1)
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
                            fontSize = 11.sp,
                            lineHeight = 14.sp,
                            color = PsyColors.inkSoft,
                        )
                    }
                } else if (card.avoid.isEmpty()) {
                    TileText(pack.t("card.avoidNone"))
                } else {
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        shownAvoid.forEach { combo ->
                            val baseColor = PsyColors.status(combo.statusKey)
                            val chipColor = if (combo.isUnreviewed) desaturate(baseColor, 0.38f).copy(alpha = 0.78f) else baseColor
                            val textColor = if (combo.isUnreviewed) PsyColors.fg else PsyColors.inkOnStatus(combo.statusKey)
                            Surface(
                                onClick = { onSelectCombo(combo.key) },
                                shape = CircleShape,
                                color = chipColor,
                                contentColor = textColor,
                                modifier = Modifier
                                    .then(if (combo.isUnreviewed) Modifier.dashedBorder(PsyColors.unreviewedBorder, 999.dp, 1.dp, 4.dp, 3.dp) else Modifier)
                                    .semantics {
                                        contentDescription = buildString {
                                            append("${combo.label}, ${combo.statusLabel}")
                                            if (combo.isUnreviewed) append(", ${pack.t("review.badgeShort")}")
                                        }
                                    },
                            ) {
                                Row(
                                    Modifier.defaultMinSize(minHeight = 24.dp).padding(start = 6.dp, end = 8.dp, top = 2.5.dp, bottom = 2.5.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(3.5.dp),
                                ) {
                                    StatusIcon(combo.icon, size = 12.5.dp, tint = textColor)
                                    Text(combo.label, fontSize = 11.sp, fontWeight = FontWeight.Black, maxLines = 1)
                                }
                            }
                        }
                        if (hiddenAvoid > 0) {
                            TileChip(onClick = { onOpenDetail(CardDetail.combinations) }) {
                                Text(pack.t("card.otherRoutesCount", "count" to "$hiddenAvoid"), fontSize = 10.sp)
                            }
                        }
                    }
                }
                if (!card.excludeFromMatrix && card.caution.isNotEmpty()) {
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(4.dp),
                        verticalArrangement = Arrangement.spacedBy(2.dp),
                        itemVerticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            "${pack.t("card.caution")}:",
                            fontSize = 11.sp,
                            lineHeight = 14.sp,
                            fontWeight = FontWeight.Black,
                            color = PsyColors.status("caution"),
                        )
                        shownCaution.forEachIndexed { index, combo ->
                            val unreviewedCombo = combo.isUnreviewed
                            val cautionDesc = buildString {
                                append("${combo.label}, ${combo.statusLabel}")
                                if (unreviewedCombo) append(", ${pack.t("review.badgeShort")}")
                            }
                            val suffix = if (index < shownCaution.lastIndex) "," else ""
                            Text(
                                "${combo.label}$suffix",
                                fontSize = 11.sp,
                                lineHeight = 14.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = if (unreviewedCombo) PsyColors.unreviewedFg else PsyColors.inkSoft,
                                textDecoration = if (unreviewedCombo) null else TextDecoration.Underline,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(3.dp))
                                    .clickable(role = Role.Button) { onSelectCombo(combo.key) }
                                    .then(
                                        if (unreviewedCombo) {
                                            Modifier.drawBehind {
                                                val y = size.height - 1.5.dp.toPx()
                                                dashedLine(Offset(2.dp.toPx(), y), Offset(size.width - 2.dp.toPx(), y), PsyColors.unreviewedBorder)
                                            }
                                        } else {
                                            Modifier
                                        },
                                    )
                                    .padding(horizontal = 1.5.dp, vertical = 1.dp)
                                    .semantics { contentDescription = cautionDesc },
                            )
                        }
                        if (hiddenCaution > 0) {
                            Text(
                                pack.t("card.otherRoutesCount", "count" to "$hiddenCaution"),
                                fontSize = 11.sp,
                                lineHeight = 14.sp,
                                fontWeight = FontWeight.Bold,
                                color = PsyColors.fgMute,
                                modifier = Modifier
                                    .clip(CircleShape)
                                    .clickable(role = Role.Button, onClickLabel = pack.t("substanceCard.combos")) { onOpenDetail(CardDetail.combinations) }
                                    .padding(horizontal = 4.dp, vertical = 1.dp),
                            )
                        }
                    }
                }
            }

            // 3. Too much? Emergency
            content.overdose?.let {
                EmergencyTile(
                    overdose = it,
                    onOpenEmergencyInfo = { onOpenDetail(CardDetail.emergency) },
                )
            }

            // 4. Legal status (7f) paired with Dependence (5f)
            Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                LegalTile(
                    card = card,
                    hue = hue,
                    onPickCountry = onPickCountry,
                    onShowDetails = { onOpenDetail(CardDetail.legal) },
                    modifier = Modifier.weight(7f).fillMaxHeight(),
                )
                CardTile(
                    compact = true,
                    modifier = Modifier.weight(5f).fillMaxHeight().testTag("tile-dependence"),
                    onClick = { onOpenDetail(CardDetail.dependence) },
                    onClickLabel = pack.t("card.info"),
                ) {
                    val level = card.dependence.clampedLevel
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        TileHeading("link-break-fill", pack.t("card.dependence"), Modifier.weight(1f), iconColor = hue)
                        PhIcon("info-bold", size = 11.5.dp, tint = PsyColors.fgMute)
                    }
                    DependenceMeter(level, height = 6.dp)
                    Text(pack.t("card.dependenceLevels.$level"), fontSize = 13.5.sp, fontWeight = FontWeight.Black, color = PsyColors.fg, maxLines = 1)
                    content.dependence?.let {
                        Text(it, fontSize = 10.5.sp, lineHeight = 13.5.sp, color = PsyColors.fgMute, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    }
                }
            }

            // 5. Compact Help & support strip (hidden when 0 orgs)
            if (organisations.isNotEmpty()) {
                HelpStrip(
                    organisations = organisations,
                    hue = hue,
                    onShowAll = { onOpenDetail(CardDetail.help) },
                )
            }

            Spacer(Modifier.weight(1f))

            // 6. Footer
            CardFooter(
                card = card,
                showFlipButton = showFlipButton,
                flipLabel = pack.t("card.faceDose"),
                flipIcon = "arrows-counter-clockwise-bold",
                flipProminent = false,
                alignFlipEnd = false,
                onOpenSources = { onOpenDetail(CardDetail.about) },
                onFlip = onFlip,
                onSpin = onSpin,
            )
        }
    }
}

/**
 * Compact two-row card footer matching latest web `.psy-foot`:
 * 1. Single-line `.psy-flip` pill (`Risks & safety ↻` right-aligned on front, `↺ Dose` left-aligned on back)
 * 2. `.psy-foot__bar` (`psy.cards/<slug> · <YYYY-MM-DD>` on left, `Sources >` on right)
 */
@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun CardFooter(
    card: SubstanceCard,
    showFlipButton: Boolean,
    flipLabel: String,
    flipIcon: String,
    flipProminent: Boolean,
    alignFlipEnd: Boolean,
    onOpenSources: () -> Unit,
    onFlip: () -> Unit,
    onSpin: (() -> Unit)? = null,
) {
    val pack = LocalPack.current
    val versionDate = remember(card.lastUpdated) {
        val raw = card.lastUpdated
        if (raw != null && Regex("^\\d{4}-\\d{2}-\\d{2}$").matches(raw)) raw else DEFAULT_CARD_VERSION
    }
    val localePrefix = if (pack.locale == "en") "" else "/${pack.locale}"
    val shortUrl = "${pack.t("card.brand")}$localePrefix/${card.slug}"
    val sourcesLabel = pack.t("comboCard.sources").let { if (it == "comboCard.sources") pack.t("card.sources") else it }

    Column(
        Modifier.fillMaxWidth().padding(top = 2.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        if (showFlipButton) {
            Box(
                Modifier.fillMaxWidth(),
                contentAlignment = if (alignFlipEnd) Alignment.CenterEnd else Alignment.CenterStart,
            ) {
                FlipButton(flipLabel, flipIcon, prominent = flipProminent, onClick = onFlip)
            }
        }
        Row(
            Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Row(
                Modifier.weight(1f),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                Image(painterResource(R.drawable.logo), null, Modifier.size(13.dp).clip(RoundedCornerShape(3.dp)))
                Text(
                    "$shortUrl · $versionDate",
                    fontSize = 10.sp,
                    fontWeight = FontWeight.Bold,
                    color = PsyColors.fgMute,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            Row(
                Modifier
                    .clip(CircleShape)
                    .combinedClickable(
                        role = Role.Button,
                        onClick = onOpenSources,
                        onLongClick = onSpin,
                    )
                    .padding(horizontal = 6.dp, vertical = 3.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(3.dp),
            ) {
                Text(
                    sourcesLabel,
                    fontSize = 10.5.sp,
                    fontWeight = FontWeight.Bold,
                    color = PsyColors.fgMute,
                    maxLines = 1,
                )
                PhIcon("caret-right-bold", size = 9.dp, tint = PsyColors.fgMute)
            }
        }
    }
}

@Composable
private fun RiskRow(risk: RiskItem) {
    Row(
        horizontalArrangement = Arrangement.spacedBy(7.dp),
        verticalAlignment = Alignment.CenterVertically,
        modifier = Modifier.semantics(mergeDescendants = true) {},
    ) {
        Box(Modifier.size(22.dp).background(PsyColors.riskIconWell, RoundedCornerShape(6.dp)), contentAlignment = Alignment.Center) {
            PhIcon(risk.icon, size = 13.dp, tint = PsyColors.riskIcon)
        }
        Text(
            buildAnnotatedString {
                withStyle(SpanStyle(fontWeight = FontWeight.Bold, color = PsyColors.fg)) { append("${risk.title}. ") }
                append(risk.text)
            },
            fontSize = 11.5.sp,
            lineHeight = 14.5.sp,
            color = PsyColors.inkSoft,
        )
    }
}

/** What to do in an emergency, with local ambulance/poison numbers & "Will police come?" trigger. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun EmergencyTile(overdose: Overdose, onOpenEmergencyInfo: () -> Unit) {
    val pack = LocalPack.current
    val country = LocalCountry.current
    val dial = rememberDialer()
    val number = country.emergencyNumber
    val info = country.current
    CardTile(
        compact = true,
        modifier = Modifier.drawBehind {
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
                modifier = Modifier.testTag("emergency-call"),
            ) {
                Row(
                    Modifier.defaultMinSize(minHeight = 27.dp).padding(horizontal = 10.dp, vertical = 4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    PhIcon("phone-call-fill", size = 13.dp)
                    Text(pack.t("card.call", "number" to number), fontSize = 11.5.sp, fontWeight = FontWeight.Black, maxLines = 1)
                }
            }
        }
        Text(
            buildAnnotatedString {
                withStyle(SpanStyle(fontWeight = FontWeight.Bold, color = PsyColors.emergencyInk)) { append("${pack.t("card.signs")}: ") }
                append(overdose.signs.joinToString(" · "))
            },
            fontSize = 11.5.sp,
            lineHeight = 14.5.sp,
            color = PsyColors.inkSoft,
        )
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            overdose.actions.forEachIndexed { index, action ->
                val localizedAction = LocalInfoStore.localiseEmergency(action, number)
                Row(
                    horizontalArrangement = Arrangement.spacedBy(5.dp),
                    modifier = Modifier.semantics(mergeDescendants = true) {},
                ) {
                    Text("${index + 1}.", fontSize = 11.5.sp, lineHeight = 14.5.sp, fontWeight = FontWeight.Black, color = PsyColors.emergencyMarker)
                    Text(localizedAction, fontSize = 11.5.sp, lineHeight = 14.5.sp, color = PsyColors.fg)
                }
            }
        }
        val poison = info?.emergency?.poison
        val poisonNote = info?.emergency?.poisonNote
        val calling = info?.callingForHelp
        if (poison != null || !poisonNote.isNullOrBlank() || calling != null) {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                DashedDivider(color = PsyColors.emergency.copy(alpha = 0.35f))
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                    itemVerticalAlignment = Alignment.CenterVertically,
                ) {
                    if (poison != null) {
                        Surface(
                            onClick = { dial(poison.phone) },
                            shape = CircleShape,
                            color = PsyColors.emergency.copy(alpha = 0.16f),
                            contentColor = PsyColors.emergencyInk,
                            border = BorderStroke(1.dp, PsyColors.emergency.copy(alpha = 0.35f)),
                        ) {
                            Row(
                                Modifier.defaultMinSize(minHeight = 25.dp).padding(horizontal = 8.dp, vertical = 3.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp),
                            ) {
                                PhIcon("first-aid-kit-fill", size = 11.5.dp, tint = PsyColors.emergencyInk)
                                Text(pack.t("card.poisonCentre", "number" to poison.phone), fontSize = 10.5.sp, fontWeight = FontWeight.Black, maxLines = 1)
                            }
                        }
                    }
                    if (calling != null) {
                        Surface(
                            onClick = onOpenEmergencyInfo,
                            shape = CircleShape,
                            color = PsyColors.fg.copy(alpha = 0.08f),
                            contentColor = PsyColors.emergencyInk,
                            border = BorderStroke(1.dp, PsyColors.emergency.copy(alpha = 0.35f)),
                            modifier = Modifier.testTag("emergency-police"),
                        ) {
                            Row(
                                Modifier.defaultMinSize(minHeight = 25.dp).padding(horizontal = 8.dp, vertical = 3.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(3.5.dp),
                            ) {
                                Text(pack.t("card.policeQuestion"), fontSize = 10.5.sp, fontWeight = FontWeight.Bold, maxLines = 1)
                                PhIcon("caret-right-bold", size = 9.dp, tint = PsyColors.emergencyInk)
                            }
                        }
                    }
                }
                if (!poisonNote.isNullOrBlank()) {
                    Text(poisonNote, fontSize = 10.5.sp, lineHeight = 13.5.sp, color = PsyColors.emergencyInk.copy(alpha = 0.8f))
                }
            }
        }
    }
}

// ------------------------------------------------------------ Shared

@Composable
fun TileText(text: String, color: Color = PsyColors.inkSoft) {
    Text(text, fontSize = 11.5.sp, lineHeight = 15.sp, color = color)
}

@Composable
fun FlipButton(title: String, icon: String, prominent: Boolean, onClick: () -> Unit) {
    Surface(
        onClick = onClick,
        shape = CircleShape,
        color = if (prominent) PsyColors.fg else PsyColors.fg.copy(alpha = 0.1f),
        contentColor = if (prominent) PsyColors.ink else PsyColors.fg,
        shadowElevation = if (prominent) 5.dp else 0.dp,
    ) {
        Row(
            Modifier.defaultMinSize(minHeight = 32.dp).padding(horizontal = 12.dp, vertical = 5.5.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(5.dp),
        ) {
            if (!prominent) PhIcon(icon, size = 13.dp)
            Text(title, fontSize = 12.sp, fontWeight = FontWeight.Black, maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (prominent) PhIcon(icon, size = 13.dp)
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
