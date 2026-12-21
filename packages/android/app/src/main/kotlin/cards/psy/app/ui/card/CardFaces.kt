package cards.psy.app.ui.card

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import cards.psy.app.generated.GeneratedMolecules
import kotlinx.coroutines.delay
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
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
import cards.psy.app.data.EffectCurveMath
import cards.psy.app.data.LocalInfoStore
import cards.psy.app.data.Overdose
import cards.psy.app.data.PersonalDose
import cards.psy.app.data.PersonalDoseMath
import cards.psy.app.data.PersonalResult
import cards.psy.app.data.RiskItem
import cards.psy.app.data.Sex
import cards.psy.app.data.SpacingText
import cards.psy.app.data.SubstanceCard
import cards.psy.app.ui.CardDetail
import cards.psy.app.ui.LocalBody
import cards.psy.app.ui.LocalCountry
import cards.psy.app.ui.LocalPack
import cards.psy.app.ui.components.CardTile
import cards.psy.app.ui.components.DashedDivider
import cards.psy.app.ui.components.MoleculeWatermark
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

// ------------------------------------------------------------- Front

/**
 * Denser A6 bento card front (web `card/CardFront.astro`):
 * - Static faded molecule watermark (no hologram)
 * - Tappable header with inline category pill + aliases -> `about`
 * - Unreviewed banner when extension is awaiting peer review
 * - Dose tile with header LD₅₀ / Body / Routes controls
 * - Paired 7/5 bento tiles: Personal + Spacing, Effects over time + Effects
 * - Prepare tile + Footer (`psy.cards · Card sources >` + flip button)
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
    minHeight: Dp = 0.dp,
    preview: Boolean = false,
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
        modifier = modifier,
        header = {
            val molRes = moleculeAsset?.let { GeneratedMolecules.byAsset[it] }
            Box(
                Modifier
                    .fillMaxWidth()
                    .then(
                        if (!preview) {
                            Modifier.clickable(role = Role.Button, onClickLabel = pack.t("card.details", "name" to card.displayName)) {
                                onOpenDetail(CardDetail.about)
                            }
                        } else Modifier,
                    )
                    .padding(horizontal = 12.dp, vertical = 9.dp)
                    .testTag("card-header"),
            ) {
                if (molRes != null) {
                    Box(
                        Modifier
                            .align(Alignment.CenterEnd)
                            .padding(end = if (preview) 4.dp else 36.dp)
                            .size(62.dp),
                        contentAlignment = Alignment.Center,
                    ) {
                        Box(
                            Modifier
                                .size(62.dp)
                                .background(
                                    Brush.radialGradient(
                                        listOf(Color.White.copy(alpha = 0.24f), Color.White.copy(alpha = 0.08f), Color.Transparent),
                                    ),
                                    CircleShape,
                                ),
                        )
                        Image(
                            painterResource(molRes),
                            contentDescription = null,
                            contentScale = ContentScale.Fit,
                            colorFilter = ColorFilter.tint(Color.White),
                            modifier = Modifier.size(54.dp).alpha(if (unreviewed) 0.72f else 0.92f),
                        )
                    }
                }
                Row(
                    Modifier.fillMaxWidth().heightIn(min = 38.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    val long = formattedName.length > 11
                    Text(
                        formattedName,
                        fontSize = if (long) 25.sp else 32.sp,
                        lineHeight = if (long) 28.sp else 35.sp,
                        fontWeight = FontWeight.Black,
                        letterSpacing = if (long) (-0.6).sp else (-1.1).sp,
                        color = Color.White,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f, fill = false).semantics { heading() },
                    )
                    Spacer(Modifier.weight(1f))
                    if (!preview) {
                        Box(
                            Modifier
                                .size(30.dp)
                                .background(Color.White.copy(alpha = 0.18f), CircleShape)
                                .border(1.dp, Color.White.copy(alpha = 0.32f), CircleShape),
                            contentAlignment = Alignment.Center,
                        ) {
                            PhIcon("info-bold", size = 14.dp, tint = Color.White.copy(alpha = 0.94f))
                        }
                    }
                }
            }
        },
    ) {
        Column(
            Modifier
                .fillMaxWidth()
                .heightIn(min = (minHeight - 60.dp).coerceAtLeast(0.dp))
                .padding(horizontal = 12.dp, vertical = 10.dp),
            verticalArrangement = Arrangement.spacedBy(7.dp),
        ) {
            // Category pill inline with up to 4 street names (+N overflow) inside the inner sheet
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp),
                itemVerticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    card.groupLabel.uppercase(),
                    fontSize = 10.sp,
                    fontWeight = FontWeight.Black,
                    letterSpacing = 1.sp,
                    color = if (unreviewed) PsyColors.fg else PsyColors.ink,
                    modifier = Modifier
                        .background(hue, CircleShape)
                        .padding(horizontal = 8.dp, vertical = 3.dp),
                )
                if (card.aliases.isNotEmpty()) {
                    val shownAliases = card.aliases.take(4)
                    val extraCount = card.aliases.size - shownAliases.size
                    val aliasLine = buildString {
                        append(shownAliases.joinToString(" · "))
                        if (extraCount > 0) append(" · +$extraCount")
                    }
                    Text(
                        aliasLine,
                        fontSize = 12.sp,
                        color = PsyColors.fgMute,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }

            if (unreviewed) {
                UnreviewedBanner(
                    variant = UnreviewedBannerVariant.Card,
                    verificationStatus = card.verificationStatus,
                    lastUpdated = card.lastUpdated,
                )
            }

            // Dose tile with LD₅₀, Body, and Routes header controls
            CardTile {
                FlowRow(
                    Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                    itemVerticalAlignment = Alignment.CenterVertically,
                ) {
                    TileHeading("scales-fill", pack.t("card.dose"), iconColor = hue)
                    val reference = card.referenceName
                    if (reference != null && card.primary?.chartable == true) {
                        Text(
                            reference,
                            fontSize = 10.5.sp,
                            fontWeight = FontWeight.Bold,
                            color = PsyColors.fg,
                            maxLines = 1,
                            modifier = Modifier
                                .background(hue.copy(alpha = 0.22f), CircleShape)
                                .padding(horizontal = 7.dp, vertical = 2.dp)
                                .semantics { contentDescription = pack.t("card.reference", "name" to reference) },
                        )
                    }
                    card.primary?.let { RouteLabel(it, perKgWeight?.let { w -> "mg · ${pack.number(w)} kg" }) }
                    Spacer(Modifier.weight(1f))
                    // Action controls: LD50 chip, Body profile button, Routes/Info button
                    Row(horizontalArrangement = Arrangement.spacedBy(5.dp), verticalAlignment = Alignment.CenterVertically) {
                        val danger = card.marginDanger
                        TileChip(
                            onClick = { onOpenDetail(CardDetail.ld50) },
                            containerColor = if (danger) PsyColors.emergency.copy(alpha = 0.22f) else PsyColors.fg.copy(alpha = 0.08f),
                            contentColor = if (danger) PsyColors.emergencyInk else PsyColors.fg,
                            borderColor = if (danger) PsyColors.emergency.copy(alpha = 0.55f) else PsyColors.tileEdge,
                            modifier = Modifier.testTag("dose-ld50").semantics { contentDescription = pack.t("card.margin") },
                        ) {
                            PhIcon(if (danger) "warning-fill" else "skull-fill", size = 12.dp, tint = if (danger) PsyColors.emergencyIcon else PsyColors.fgMute)
                            Text("LD₅₀", fontSize = 11.sp, fontWeight = FontWeight.Black)
                        }

                        BodyHeaderButton(
                            configured = bodyConfigured,
                            hue = hue,
                            onClick = { onOpenDetail(CardDetail.body) },
                        )

                        if (card.otherRoutes.isNotEmpty() || card.hasDoseDetails) {
                            TileChip(
                                onClick = { onOpenDetail(CardDetail.doses) },
                                modifier = Modifier.testTag("dose-routes").semantics {
                                    contentDescription = if (card.otherRoutes.isNotEmpty()) {
                                        "${pack.t("card.otherRoutes")} (${card.otherRoutes.size})"
                                    } else {
                                        pack.t("doseChart.title")
                                    }
                                },
                            ) {
                                if (card.otherRoutes.isNotEmpty()) {
                                    Text(pack.t("card.otherRoutesCount", "count" to "${card.otherRoutes.size}"))
                                    PhIcon("caret-down-bold", size = 10.dp)
                                } else {
                                    PhIcon("info-bold", size = 12.dp)
                                }
                            }
                        }
                    }
                }
                val primary = card.primary
                when {
                    primary != null && primary.chartable -> DoseScale(primary, Modifier.padding(horizontal = 2.dp), face, perKgWeight, markerValue)
                    primary != null -> DoseList(primary.rows)
                    content.dose != null -> Text(content.dose, fontSize = 14.sp, color = PsyColors.fg)
                }
            }

            // Paired 7/5 bento row: Personal ("For you" / "Start low") + Spacing
            if (showPersonalTile || hasSpacing) {
                Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (showPersonalTile) {
                        val personalClickable = card.personal != null
                        CardTile(
                            modifier = Modifier.weight(if (hasSpacing) 7f else 12f).fillMaxHeight().testTag("tile-personal"),
                            onClick = if (personalClickable) ({ onOpenDetail(CardDetail.body) }) else null,
                            onClickLabel = pack.t("body.title"),
                        ) {
                            PersonalTileBody(card, hue, showEditIcon = personalClickable)
                        }
                    }
                    content.spacing?.let { spacing ->
                        CardTile(
                            modifier = Modifier.weight(if (showPersonalTile) 5f else 12f).fillMaxHeight().testTag("tile-spacing"),
                            onClick = { onOpenDetail(CardDetail.spacing) },
                            onClickLabel = pack.t("card.why"),
                        ) {
                            SpacingTileCompact(card, spacing, hue)
                        }
                    }
                }
            }

            // Paired 7/5 bento row: Effects over time + Effects
            if (curve != null || card.hasTiming || effects.isNotEmpty()) {
                val showTiming = curve != null || card.hasTiming
                val showEffects = effects.isNotEmpty()
                Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (showTiming) {
                        val canExpandTimeline = curve != null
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
                            onClick = if (pwEffectCount > 0) ({ onOpenDetail(CardDetail.effects) }) else null,
                            onClickLabel = pack.t("effects.subjectiveEffects"),
                        ) {
                            EffectsTileBody(effects, pwEffectCount, hue, settled = chipsSettled, animate = !preview && !reduceMotion)
                        }
                    }
                }
            }

            // Test & prepare
            if (content.prepare != null) {
                CardTile {
                    TileHeading("test-tube-fill", pack.t("card.prepare"), iconColor = hue)
                    TileText(content.prepare)
                    if (content.dose != null && (personal is PersonalDose.Bac || personal is PersonalDose.Caffeine)) {
                        DashedDivider()
                        TileText(content.dose, color = PsyColors.fgMute)
                    }
                }
            }

            if (!preview) {
                Spacer(Modifier.weight(1f))

                // Footer
                CardFooter(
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
            modifier = Modifier.defaultMinSize(minWidth = 34.dp, minHeight = 32.dp).semantics { contentDescription = desc },
        ) {
            Box(Modifier.padding(horizontal = 8.dp, vertical = 6.dp), contentAlignment = Alignment.Center) {
                PhIcon("user-fill", size = 14.dp, tint = if (configured) hue else PsyColors.fgMute)
            }
        }
        if (configured) {
            Box(
                Modifier
                    .align(Alignment.TopEnd)
                    .offset(x = (-1).dp, y = 1.dp)
                    .size(7.dp)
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
            PhIcon("sliders-horizontal-bold", size = 13.dp, tint = PsyColors.fgMute)
        }
    }
    when {
        personal == null -> card.content.dose?.let { TileText(it) }
        personal is PersonalDose.ReferenceWeight -> {
            val weight = body.weightKg
            val lighter = weight?.let { PersonalDoseMath.lighterThanPct(personal.weightKg, it) }
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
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
                    fontSize = 12.5.sp,
                    lineHeight = 16.5.sp,
                    color = PsyColors.inkSoft,
                )
                card.content.dose?.let { TileText(it, color = PsyColors.fgMute) }
            }
        }
        else -> {
            val result = PersonalResult.make(personal, body.snapshot, pack)
            AnimatedContent(result, label = "personal") { shown ->
                if (shown != null) {
                    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(
                            shown.value,
                            fontSize = if (shown.value.length > 9) 18.sp else 22.sp,
                            fontWeight = FontWeight.Black,
                            letterSpacing = (-0.5).sp,
                            color = PsyColors.fg,
                            maxLines = 1,
                        )
                        Text(shown.label, fontSize = 11.5.sp, fontWeight = FontWeight.Bold, color = PsyColors.fg)
                        Text(shown.formula, fontSize = 11.sp, color = PsyColors.fgMute, modifier = Modifier.padding(top = 1.dp))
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

/** Compact spacing tile (value + calendar dots + "Why?" affordance; prose opens in `spacing` modal). */
@Composable
private fun ColumnScope.SpacingTileCompact(card: SubstanceCard, spacing: SpacingText, hue: Color) {
    val pack = LocalPack.current
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        TileHeading("calendar-dots-fill", pack.t("card.spacing"), modifier = Modifier.weight(1f), iconColor = hue)
        Text(pack.t("card.why"), fontSize = 10.5.sp, fontWeight = FontWeight.Bold, color = PsyColors.fgMute)
    }
    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Text(spacing.value, fontSize = 20.sp, fontWeight = FontWeight.Black, letterSpacing = (-0.5).sp, color = PsyColors.fg, maxLines = 1)
        Text(spacing.label, fontSize = 11.5.sp, fontWeight = FontWeight.Bold, color = hue, maxLines = 2)
    }
    val cells = card.spacing.cells
    if (cells.isNotEmpty()) {
        Column(Modifier.clearAndSetSemantics {}, verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(3.5.dp)) {
                cells.forEach { used ->
                    Box(
                        Modifier
                            .size(7.dp)
                            .then(if (used) Modifier.shadow(4.dp, CircleShape, ambientColor = hue, spotColor = hue) else Modifier)
                            .background(if (used) hue else PsyColors.fg.copy(alpha = 0.13f), CircleShape),
                    )
                }
            }
            Text(
                pack.t("card.spacingSpan", "count" to "${cells.size}", "unit" to pack.t("card.units.${card.spacing.unit ?: "week"}")),
                fontSize = 10.5.sp,
                color = PsyColors.fgMute,
            )
        }
    }
}

/** Front face "Effects over time" tile: mini 26+6 bar curve + come-up / ≈ peak / total stats. */
@Composable
private fun ColumnScope.EffectsOverTimeTile(card: SubstanceCard, curve: cards.psy.app.data.EffectCurveData?, hue: Color, preview: Boolean = false) {
    val pack = LocalPack.current
    val timeline = remember(card.key, card.timing) { EffectCurveMath.buildTimeline(card.timing) }
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        TileHeading("clock-fill", pack.t("card.effectsOverTime"), modifier = Modifier.weight(1f), iconColor = hue)
        if (curve != null) {
            PhIcon("arrows-out-simple-bold", size = 12.dp, tint = PsyColors.fgMute)
        }
    }
    if (curve != null) {
        EffectCurveSparkline(curve, hue, isLsd = card.key == "lsd", preview = preview)
    }
    val stats = buildList {
        card.timing.onset?.let {
            val fmt = EffectCurveMath.formatTimingRange(it, pack.javaLocale)
            add(pack.t("card.phaseOnset") to "${fmt.value} ${fmt.unit}")
        }
        if (timeline != null) {
            val peakFmt = EffectCurveMath.formatApproxHours(timeline.peakEnd - timeline.peakStart, pack.javaLocale)
            add("≈ ${pack.t("card.phasePeak")}" to "${peakFmt.value} ${peakFmt.unit}")
        }
        card.timing.duration?.let {
            val fmt = EffectCurveMath.formatTimingRange(it, pack.javaLocale)
            add(pack.t("timeline.total") to "${fmt.value} ${fmt.unit}")
        }
    }
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        stats.forEach { (label, value) ->
            Column(Modifier.weight(1f).semantics(mergeDescendants = true) {}, verticalArrangement = Arrangement.spacedBy(1.dp)) {
                Text(label, fontSize = 10.sp, fontWeight = FontWeight.SemiBold, color = PsyColors.fgMute, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(value, fontSize = 12.sp, fontWeight = FontWeight.Black, color = PsyColors.fg, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
    }
}

/** Curated effects list + `+N` Subjective Experience chip button. */
@Composable
private fun ColumnScope.EffectsTileBody(
    effects: List<CardEffect>,
    pwEffectCount: Int,
    hue: Color,
    settled: Boolean = true,
    animate: Boolean = false,
) {
    val pack = LocalPack.current
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        TileHeading("sparkle-fill", pack.t("substanceCard.effects"), modifier = Modifier.weight(1f), iconColor = hue)
        if (pwEffectCount > 0) {
            Text(
                pack.t("card.otherRoutesCount", "count" to "$pwEffectCount"),
                fontSize = 10.5.sp,
                fontWeight = FontWeight.Black,
                color = PsyColors.fg,
                modifier = Modifier
                    .background(PsyColors.fg.copy(alpha = 0.09f), CircleShape)
                    .padding(horizontal = 6.dp, vertical = 2.dp),
            )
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
                    translationY = 5.dp.toPx() * (1f - p)
                    val s = 0.985f + 0.015f * p
                    scaleX = s
                    scaleY = s
                },
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Box(Modifier.width(15.dp), contentAlignment = Alignment.Center) { PhIcon(effect.icon, size = 13.dp, tint = hue) }
                Text(effect.label, fontSize = 12.sp, lineHeight = 15.sp, fontWeight = FontWeight.SemiBold, color = PsyColors.fg)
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
 * 6. Footer (`psy.cards · Card sources >` + Dose flip button)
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
    minHeight: Dp = 0.dp,
    onSpin: (() -> Unit)? = null,
) {
    val pack = LocalPack.current
    val country = LocalCountry.current
    val content: CardContent = card.content
    val unreviewed = card.isUnreviewed
    val rawHue = PsyColors.group(card.group)
    val hue = if (unreviewed) desaturate(rawHue, 0.36f) else rawHue
    val maxAvoid = 7
    val shownAvoid = if (card.avoid.size > maxAvoid + 1) card.avoid.take(maxAvoid) else card.avoid
    val hiddenAvoid = card.avoid.size - shownAvoid.size
    val maxCaution = 6
    val shownCaution = if (card.caution.size > maxCaution + 1) card.caution.take(maxCaution) else card.caution
    val hiddenCaution = card.caution.size - shownCaution.size
    val organisations = country.organisations(card.key)

    CardSurface(
        card = card,
        front = false,
        modifier = modifier,
        header = {
            Column(
                Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 9.dp)
                    .heightIn(min = 38.dp),
                verticalArrangement = Arrangement.spacedBy(2.dp),
            ) {
                Text(
                    formatSubstanceTitle(card.displayName).uppercase(),
                    fontSize = 10.5.sp,
                    fontWeight = FontWeight.Black,
                    letterSpacing = 1.2.sp,
                    color = Color.White.copy(alpha = 0.84f),
                )
                Text(
                    pack.t("card.flipToSafety"),
                    fontSize = 22.sp,
                    fontWeight = FontWeight.Black,
                    letterSpacing = (-0.6).sp,
                    color = Color.White,
                    modifier = Modifier.semantics { heading() },
                )
            }
        },
    ) {
        Column(
            Modifier
                .fillMaxWidth()
                .heightIn(min = (minHeight - 60.dp).coerceAtLeast(0.dp))
                .padding(horizontal = 12.dp, vertical = 10.dp),
            verticalArrangement = Arrangement.spacedBy(7.dp),
        ) {
            if (unreviewed) {
                UnreviewedBanner(variant = UnreviewedBannerVariant.Compact)
            }

        // 1. Key risks
        content.risks?.takeIf { it.isNotEmpty() }?.let { risks ->
            CardTile {
                TileHeading("warning-fill", pack.t("card.risks"), iconColor = hue)
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) { risks.forEach { RiskRow(it) } }
            }
        }

        // 2. Don't mix with + inline Caution
        CardTile {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                TileHeading("prohibit-fill", pack.t("card.avoid"), Modifier.weight(1f), iconColor = hue)
                TileChip(
                    onClick = { onOpenDetail(CardDetail.combinations) },
                    modifier = Modifier.testTag("card-all-combos"),
                ) {
                    Text(pack.t("substanceCard.combos"))
                    PhIcon("caret-right-bold", size = 10.dp)
                }
            }
            if (card.avoid.isEmpty()) {
                TileText(pack.t("card.avoidNone"))
            } else {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(5.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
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
                                Modifier.defaultMinSize(minHeight = 32.dp).padding(start = 8.dp, end = 10.dp, top = 4.dp, bottom = 4.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp),
                            ) {
                                StatusIcon(combo.icon, size = 14.dp, tint = textColor)
                                Text(combo.label, fontSize = 12.sp, fontWeight = FontWeight.Black)
                            }
                        }
                    }
                    if (hiddenAvoid > 0) {
                        TileChip(onClick = { onOpenDetail(CardDetail.combinations) }) {
                            Text(pack.t("card.otherRoutesCount", "count" to "$hiddenAvoid"))
                        }
                    }
                }
            }
            if (card.caution.isNotEmpty()) {
                DashedDivider()
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                    itemVerticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        "${pack.t("card.caution")}:",
                        fontSize = 11.5.sp,
                        fontWeight = FontWeight.Black,
                        color = PsyColors.status("caution"),
                    )
                    shownCaution.forEach { combo ->
                        val unreviewedCombo = combo.isUnreviewed
                        val cautionDesc = buildString {
                            append("${combo.label}, ${combo.statusLabel}")
                            if (unreviewedCombo) append(", ${pack.t("review.badgeShort")}")
                        }
                        Text(
                            combo.label,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = if (unreviewedCombo) PsyColors.unreviewedFg else PsyColors.inkSoft,
                            textDecoration = if (unreviewedCombo) null else TextDecoration.Underline,
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .clip(RoundedCornerShape(4.dp))
                                .clickable(role = Role.Button) { onSelectCombo(combo.key) }
                                .then(
                                    if (unreviewedCombo) {
                                        Modifier.drawBehind {
                                            val y = size.height - 2.dp.toPx()
                                            dashedLine(Offset(3.dp.toPx(), y), Offset(size.width - 3.dp.toPx(), y), PsyColors.unreviewedBorder)
                                        }
                                    } else {
                                        Modifier
                                    },
                                )
                                .padding(horizontal = 3.dp, vertical = 2.dp)
                                .semantics { contentDescription = cautionDesc },
                        )
                    }
                    if (hiddenCaution > 0) {
                        Text(
                            pack.t("card.otherRoutesCount", "count" to "$hiddenCaution"),
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.Bold,
                            color = PsyColors.fgMute,
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .clip(CircleShape)
                                .clickable(role = Role.Button, onClickLabel = pack.t("substanceCard.combos")) { onOpenDetail(CardDetail.combinations) }
                                .padding(horizontal = 5.dp, vertical = 2.dp),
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
        Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            LegalTile(
                card = card,
                hue = hue,
                onPickCountry = onPickCountry,
                onShowDetails = { onOpenDetail(CardDetail.legal) },
                modifier = Modifier.weight(7f).fillMaxHeight(),
            )
            CardTile(
                modifier = Modifier.weight(5f).fillMaxHeight().testTag("tile-dependence"),
                onClick = { onOpenDetail(CardDetail.dependence) },
                onClickLabel = pack.t("card.info"),
            ) {
                val level = card.dependence.clampedLevel
                Row(verticalAlignment = Alignment.CenterVertically) {
                    TileHeading("link-break-fill", pack.t("card.dependence"), Modifier.weight(1f), iconColor = hue)
                    PhIcon("info-bold", size = 12.dp, tint = PsyColors.fgMute)
                }
                DependenceMeter(level)
                Text(pack.t("card.dependenceLevels.$level"), fontSize = 15.sp, fontWeight = FontWeight.Black, color = PsyColors.fg, maxLines = 1)
                content.dependence?.let {
                    Text(it, fontSize = 11.5.sp, lineHeight = 15.sp, color = PsyColors.fgMute, maxLines = 2, overflow = TextOverflow.Ellipsis)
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
            showFlipButton = showFlipButton,
            flipLabel = pack.t("card.faceDose"),
            flipIcon = "arrows-counter-clockwise-bold",
            flipProminent = false,
            onOpenSources = { onOpenDetail(CardDetail.about) },
            onFlip = onFlip,
            onSpin = onSpin,
        )
        }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun CardFooter(
    showFlipButton: Boolean,
    flipLabel: String,
    flipIcon: String,
    flipProminent: Boolean,
    onOpenSources: () -> Unit,
    onFlip: () -> Unit,
    onSpin: (() -> Unit)? = null,
) {
    val pack = LocalPack.current
    Row(Modifier.fillMaxWidth().padding(top = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        Row(
            Modifier
                .clip(CircleShape)
                .combinedClickable(
                    role = Role.Button,
                    onClick = onOpenSources,
                    onLongClick = onSpin,
                )
                .defaultMinSize(minHeight = 48.dp)
                .padding(horizontal = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(5.dp),
        ) {
            Image(painterResource(R.drawable.logo), null, Modifier.size(18.dp).clip(RoundedCornerShape(4.dp)))
            Text(
                "${pack.t("card.brand")} · ${pack.t("card.sources")}",
                fontSize = 11.5.sp,
                fontWeight = FontWeight.Bold,
                color = PsyColors.fgMute,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            PhIcon("caret-right-bold", size = 10.dp, tint = PsyColors.fgMute)
        }
        Spacer(Modifier.weight(1f))
        if (showFlipButton) {
            FlipButton(flipLabel, flipIcon, prominent = flipProminent, onClick = onFlip)
        }
    }
}

@Composable
private fun RiskRow(risk: RiskItem) {
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.semantics(mergeDescendants = true) {}) {
        Box(Modifier.size(28.dp).background(PsyColors.riskIconWell, RoundedCornerShape(8.dp)), contentAlignment = Alignment.Center) {
            PhIcon(risk.icon, size = 15.dp, tint = PsyColors.riskIcon)
        }
        Text(
            buildAnnotatedString {
                withStyle(SpanStyle(fontWeight = FontWeight.Bold, color = PsyColors.fg)) { append("${risk.title}. ") }
                append(risk.text)
            },
            fontSize = 12.5.sp,
            lineHeight = 16.5.sp,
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
        Row(verticalAlignment = Alignment.CenterVertically) {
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
                shadowElevation = 6.dp,
                modifier = Modifier.testTag("emergency-call"),
            ) {
                Row(
                    Modifier.defaultMinSize(minHeight = 36.dp).padding(horizontal = 12.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(5.dp),
                ) {
                    PhIcon("phone-call-fill", size = 15.dp)
                    Text(pack.t("card.call", "number" to number), fontSize = 13.sp, fontWeight = FontWeight.Black)
                }
            }
        }
        Text(
            buildAnnotatedString {
                withStyle(SpanStyle(fontWeight = FontWeight.Bold, color = PsyColors.emergencyInk)) { append("${pack.t("card.signs")}: ") }
                append(overdose.signs.joinToString(" · "))
            },
            fontSize = 12.5.sp,
            lineHeight = 16.5.sp,
            color = PsyColors.inkSoft,
        )
        // Accessible numbered actions: let TalkBack read each step cleanly!
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            overdose.actions.forEachIndexed { index, action ->
                val localizedAction = LocalInfoStore.localiseEmergency(action, number)
                Row(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    modifier = Modifier.semantics(mergeDescendants = true) {},
                ) {
                    Text("${index + 1}.", fontSize = 12.5.sp, fontWeight = FontWeight.Black, color = PsyColors.emergencyMarker)
                    Text(localizedAction, fontSize = 12.5.sp, lineHeight = 16.5.sp, color = PsyColors.fg)
                }
            }
        }
        val poison = info?.emergency?.poison
        val poisonNote = info?.emergency?.poisonNote
        val calling = info?.callingForHelp
        if (poison != null || !poisonNote.isNullOrBlank() || calling != null) {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                DashedDivider(color = PsyColors.emergency.copy(alpha = 0.35f))
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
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
                                Modifier.defaultMinSize(minHeight = 32.dp).padding(horizontal = 10.dp, vertical = 5.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(5.dp),
                            ) {
                                PhIcon("first-aid-kit-fill", size = 13.dp, tint = PsyColors.emergencyInk)
                                Text(pack.t("card.poisonCentre", "number" to poison.phone), fontSize = 11.5.sp, fontWeight = FontWeight.Black)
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
                                Modifier.defaultMinSize(minHeight = 32.dp).padding(horizontal = 10.dp, vertical = 5.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp),
                            ) {
                                Text(pack.t("card.policeQuestion"), fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                                PhIcon("caret-right-bold", size = 10.dp, tint = PsyColors.emergencyInk)
                            }
                        }
                    }
                }
                if (!poisonNote.isNullOrBlank()) {
                    Text(poisonNote, fontSize = 11.sp, lineHeight = 14.5.sp, color = PsyColors.emergencyInk.copy(alpha = 0.8f))
                }
            }
        }
    }
}

// ------------------------------------------------------------ Shared

@Composable
fun TileText(text: String, color: Color = PsyColors.inkSoft) {
    Text(text, fontSize = 12.5.sp, lineHeight = 16.5.sp, color = color)
}

@Composable
fun FlipButton(title: String, icon: String, prominent: Boolean, onClick: () -> Unit) {
    Surface(
        onClick = onClick,
        shape = CircleShape,
        color = if (prominent) PsyColors.fg else PsyColors.fg.copy(alpha = 0.1f),
        contentColor = if (prominent) PsyColors.ink else PsyColors.fg,
        shadowElevation = if (prominent) 6.dp else 0.dp,
    ) {
        Row(
            Modifier.defaultMinSize(minHeight = 40.dp).padding(horizontal = 14.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            if (!prominent) PhIcon(icon, size = 14.dp)
            Text(title, fontSize = 13.sp, fontWeight = FontWeight.Black)
            if (prominent) PhIcon(icon, size = 14.dp)
        }
    }
}

@Composable
fun DependenceMeter(level: Int, height: Dp = 8.dp) {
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
