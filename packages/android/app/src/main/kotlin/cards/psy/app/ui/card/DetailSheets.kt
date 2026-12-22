package cards.psy.app.ui.card

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.waitForUpOrCancellation
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withLink
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cards.psy.app.R
import cards.psy.app.data.ComboStatusGroup
import cards.psy.app.data.DataPack
import cards.psy.app.data.LegalStatus
import cards.psy.app.data.LocalInfoStore
import cards.psy.app.data.LocalPriceItem
import cards.psy.app.data.PersonalDose
import cards.psy.app.data.ReagentReaction
import cards.psy.app.data.Sex
import cards.psy.app.data.SubstanceCard
import cards.psy.app.data.ToxicityMargin
import cards.psy.app.data.WeightUnit
import cards.psy.app.generated.GeneratedRecovery
import cards.psy.app.ui.CardDetail
import cards.psy.app.ui.LocalBody
import cards.psy.app.ui.LocalCountry
import cards.psy.app.ui.LocalPack
import cards.psy.app.ui.components.CardTile
import cards.psy.app.ui.components.ContributeFooter
import cards.psy.app.ui.components.DashedDivider
import cards.psy.app.ui.components.HatchPattern
import cards.psy.app.ui.components.PhIcon
import cards.psy.app.ui.components.SourceRow
import cards.psy.app.ui.components.StatusIcon
import cards.psy.app.ui.components.TileHeading
import cards.psy.app.ui.components.UnreviewedBadge
import cards.psy.app.ui.components.dashedBorder
import cards.psy.app.ui.components.linkLine
import cards.psy.app.ui.theme.PsyColors
import cards.psy.app.ui.theme.desaturate
import cards.psy.app.ui.theme.formatSubstanceTitle
import cards.psy.app.ui.theme.hexColor
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.text.Collator
import java.text.NumberFormat
import java.util.Currency

/**
 * Shared A6-inspired Material 3 modal sheet frame with a coloured outer frame
 * header tint, white kicker/title, translucent white 48dp close button,
 * concentric dark inner sheet, IME-safe scrolling body, and footer.
 */
@Composable
fun DetailSheetFrame(
    kicker: String,
    title: String,
    onClose: () -> Unit,
    accent: Color = PsyColors.fgMute,
    accentGroup: String? = null,
    unreviewed: Boolean = false,
    leadingAction: (@Composable () -> Unit)? = null,
    footerMeta: String? = null,
    footerTrailing: (@Composable () -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    val pack = LocalPack.current
    val hasFrameTint = accentGroup != null || accent != PsyColors.fgMute
    val frameBrush: Brush = when {
        accentGroup != null -> PsyColors.frameBrush(accentGroup, front = true, unreviewed = unreviewed)
        hasFrameTint -> PsyColors.narrowFrameBrush(accent, unreviewed = unreviewed)
        else -> SolidColor(PsyColors.ink3)
    }
    val innerShape = RoundedCornerShape(topStart = 20.dp, topEnd = 20.dp)
    val sheetSurface = if (accentGroup != null) PsyColors.face(accentGroup, unreviewed = unreviewed) else PsyColors.ink2

    Column(
        Modifier
            .fillMaxWidth()
            .background(frameBrush)
            .then(
                if (hasFrameTint && unreviewed) {
                    Modifier.dashedBorder(
                        PsyColors.unreviewedBorder,
                        0.dp,
                        1.2.dp,
                        6.dp,
                        4.dp,
                    )
                } else Modifier,
            )
            .imePadding()
            .navigationBarsPadding(),
    ) {
        // Coloured outer header
        Row(
            Modifier
                .fillMaxWidth()
                .padding(start = if (leadingAction != null) 8.dp else 18.dp, end = 10.dp, top = 9.dp, bottom = 9.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            leadingAction?.invoke()
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(1.dp)) {
                Text(
                    kicker.uppercase(),
                    fontSize = 10.5.sp,
                    fontWeight = FontWeight.Black,
                    letterSpacing = 1.1.sp,
                    color = if (hasFrameTint) Color.White.copy(alpha = 0.82f) else PsyColors.fgMute,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    title,
                    fontSize = 18.5.sp,
                    lineHeight = 22.sp,
                    fontWeight = FontWeight.Black,
                    color = if (hasFrameTint) Color.White else PsyColors.fg,
                    modifier = Modifier.semantics { heading() },
                )
            }
            Box(
                Modifier
                    .size(40.dp)
                    .clip(CircleShape)
                    .clickable(role = Role.Button, onClick = onClose)
                    .testTag("sheet-close")
                    .semantics { contentDescription = pack.t("layout.close") },
                contentAlignment = Alignment.Center,
            ) {
                Box(
                    Modifier
                        .size(30.dp)
                        .background(
                            if (hasFrameTint) Color.White.copy(alpha = 0.22f) else PsyColors.fg.copy(alpha = 0.08f),
                            CircleShape,
                        ),
                    contentAlignment = Alignment.Center,
                ) {
                    PhIcon("x-bold", size = 14.dp, tint = if (hasFrameTint) Color.White else PsyColors.fgMute)
                }
            }
        }

        // Concentric dark inner sheet
        Column(
            Modifier
                .fillMaxWidth()
                .padding(horizontal = if (hasFrameTint) 4.dp else 0.dp)
                .clip(innerShape)
                .background(sheetSurface),
        ) {
            // Scrollable content
            Column(
                Modifier
                    .fillMaxWidth()
                    .weight(1f, fill = false)
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 14.dp, vertical = 12.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
                content = content,
            )

            if (footerMeta != null || footerTrailing != null) {
                HorizontalDivider(color = PsyColors.fg.copy(alpha = 0.08f))
                Row(
                    Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Image(painterResource(R.drawable.logo), null, Modifier.size(15.dp).clip(RoundedCornerShape(3.dp)))
                    Spacer(Modifier.width(6.dp))
                    Text(pack.t("card.brand"), fontSize = 11.5.sp, fontWeight = FontWeight.Bold, color = PsyColors.fgMute)
                    Spacer(Modifier.weight(1f))
                    if (footerTrailing != null) {
                        footerTrailing()
                    } else if (footerMeta != null) {
                        Text(footerMeta, fontSize = 11.5.sp, fontWeight = FontWeight.SemiBold, color = PsyColors.fgMute)
                    }
                }
            }
        }
    }
}

/** Dispatches all 12 Level-1 substance card detail modals. */
@Composable
fun CardDetailSheetDispatcher(
    card: SubstanceCard,
    detail: CardDetail,
    onClose: () -> Unit,
    onPickCountry: () -> Unit,
    onSelectCombo: (String) -> Unit,
    onOpenEffect: (String) -> Unit,
    onOpenDetail: (CardDetail) -> Unit,
) {
    when (detail) {
        CardDetail.about -> AboutDetailSheet(card, onClose)
        CardDetail.doses -> DosesDetailSheet(card, onCompareMargin = { onOpenDetail(CardDetail.ld50) }, onClose = onClose)
        CardDetail.body -> BodyDetailSheet(card, onClose)
        CardDetail.ld50 -> Ld50DetailSheet(card, onClose)
        CardDetail.spacing -> SpacingDetailSheet(card, onClose)
        CardDetail.timeline -> TimelineDetailSheet(card, onClose)
        CardDetail.effects -> EffectsDetailSheet(card, onOpenEffect, onClose)
        CardDetail.prepare -> PrepareDetailSheet(card, onClose)
        CardDetail.combinations -> CombinationsDetailSheet(card, onSelectCombo, onClose)
        CardDetail.dependence -> DependenceDetailSheet(card, onClose)
        CardDetail.help -> HelpDetailSheet(card, onPickCountry, onClose)
        CardDetail.emergency -> EmergencyDetailSheet(card, onPickCountry, onClose)
        CardDetail.legal -> LegalDetailSheet(card, onPickCountry, onClose)
    }
}

// -------------------------------------------------- 1. About / Overview

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun AboutDetailSheet(card: SubstanceCard, onClose: () -> Unit) {
    val pack = LocalPack.current
    val uri = LocalUriHandler.current
    val hue = cardAccent(card)
    val details = card.details
    val name = formatSubstanceTitle(card.displayName)
    val originLabel = pack.t(if (card.origin == "extension") "review.originExtension" else "review.originTripsit")
    val statusLabel = when (card.verificationStatus) {
        "in-review" -> pack.t("review.statusInReview")
        "peer-reviewed" -> pack.t("review.statusPeerReviewed")
        else -> pack.t("review.statusUnreviewed")
    }

    DetailSheetFrame(
        kicker = "$name · ${card.groupLabel}",
        title = pack.t("card.details", "name" to name),
        accent = hue,
        accentGroup = card.group,
        unreviewed = card.isUnreviewed,
        footerMeta = name,
        onClose = onClose,
    ) {
        details.summary?.let { summary ->
            CardTile {
                Text(summary, fontSize = 14.5.sp, lineHeight = 21.sp, color = PsyColors.fg)
                if (details.isClassFallback) {
                    Text(pack.t("substanceCard.classFallback"), fontSize = 12.5.sp, lineHeight = 17.sp, color = PsyColors.fgMute)
                }
            }
        }

        if (card.aliases.isNotEmpty()) {
            CardTile {
                Subhead(pack.t("substanceCard.alsoKnownAs"))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    card.aliases.forEach { alias ->
                        Text(
                            alias,
                            fontSize = 12.5.sp,
                            fontWeight = FontWeight.Medium,
                            color = PsyColors.fg,
                            modifier = Modifier
                                .background(PsyColors.fg.copy(alpha = 0.07f), CircleShape)
                                .border(1.dp, PsyColors.tileEdge, CircleShape)
                                .padding(horizontal = 10.dp, vertical = 5.dp),
                        )
                    }
                }
            }
        }

        if (!details.links.isEmpty || details.dosewikiArticleUrl != null) {
            CardTile {
                Subhead(pack.t("substanceCard.more"))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    details.links.experiences?.let { ExternalLinkChip(pack.t("substanceCard.tripReports")) { uri.openUri(it) } }
                    details.dosewikiArticleUrl?.let { ExternalLinkChip(pack.t("card.dosewikiArticle")) { uri.openUri(it) } }
                    details.links.pihkal?.let { ExternalLinkChip("PiHKAL") { uri.openUri(it) } }
                    details.links.tihkal?.let { ExternalLinkChip("TiHKAL") { uri.openUri(it) } }
                }
            }
        }

        // Source & review provenance
        CardTile {
            Subhead(pack.t("review.provenanceTitle"))
            ProvenanceRow(pack.t("review.originLabel"), originLabel)
            DashedDivider()
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Text(pack.t("review.statusLabel"), fontSize = 12.5.sp, color = PsyColors.fgMute, modifier = Modifier.weight(1f))
                if (card.isUnreviewed) {
                    UnreviewedBadge()
                } else {
                    Text(statusLabel, fontSize = 13.sp, fontWeight = FontWeight.Bold, color = PsyColors.fg)
                }
            }
            card.lastUpdated?.takeIf { it.isNotBlank() }?.let { updated ->
                DashedDivider()
                ProvenanceRow(pack.t("review.lastUpdatedLabel"), updated)
            }
        }

        if (card.sources.isNotEmpty()) {
            CardTile {
                Subhead(pack.t("card.sources"))
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    card.sources.forEach { SourceRow(it) }
                }
            }
        }

        details.knowdrugsUrl?.let { kdUrl ->
            CardTile(
                onClick = { uri.openUri(kdUrl) },
                onClickLabel = pack.t("card.knowdrugs"),
            ) {
                Row(
                    Modifier.fillMaxWidth().defaultMinSize(minHeight = 36.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    PhIcon("arrow-square-out-bold", size = 15.dp, tint = hue)
                    Text(
                        "$name: ${pack.t("card.knowdrugs")}",
                        fontSize = 14.sp,
                        fontWeight = FontWeight.Bold,
                        color = PsyColors.fg,
                        modifier = Modifier.weight(1f),
                    )
                    PhIcon("arrow-up-right-bold", size = 12.dp, tint = PsyColors.fgMute)
                }
                Text(pack.t("card.knowdrugsNote"), fontSize = 12.sp, lineHeight = 16.sp, color = PsyColors.fgMute)
            }
        }

        details.dosewikiUrl?.let { dwUrl ->
            CardTile(
                onClick = { uri.openUri(dwUrl) },
                onClickLabel = pack.t("card.dosewiki"),
            ) {
                Row(
                    Modifier.fillMaxWidth().defaultMinSize(minHeight = 36.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    PhIcon("arrow-square-out-bold", size = 15.dp, tint = hue)
                    Text(
                        "$name: ${pack.t("card.dosewiki")}",
                        fontSize = 14.sp,
                        fontWeight = FontWeight.Bold,
                        color = PsyColors.fg,
                        modifier = Modifier.weight(1f),
                    )
                    PhIcon("arrow-up-right-bold", size = 12.dp, tint = PsyColors.fgMute)
                }
                Text(pack.t("card.dosewikiNote"), fontSize = 12.sp, lineHeight = 16.sp, color = PsyColors.fgMute)
            }
        }

        if (details.hasStructure) {
            Text(
                linkLine("${pack.t("smilesCitation.prefix")} ", pack.t("smilesCitation.tool"), "https://github.com/reymond-group/smilesDrawer"),
                fontSize = 12.sp,
                color = PsyColors.fgMute,
            )
        }
        ContributeFooter(origin = card.origin)
    }
}

// -------------------------------------------------- 2. Doses & all routes

@Composable
private fun DosesDetailSheet(card: SubstanceCard, onCompareMargin: () -> Unit, onClose: () -> Unit) {
    val pack = LocalPack.current
    val body = LocalBody.current
    val hue = cardAccent(card)
    val name = formatSubstanceTitle(card.displayName)
    val title = if (card.otherRoutes.isNotEmpty()) pack.t("card.otherRoutes") else pack.t("doseChart.title")

    DetailSheetFrame(
        kicker = name,
        title = title,
        accent = hue,
        accentGroup = card.group,
        unreviewed = card.isUnreviewed,
        footerMeta = name,
        onClose = onClose,
    ) {
        card.allRoutes.forEachIndexed { index, chart ->
            CardTile {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    RouteLabel(chart, if (chart.perKg) body.weightKg?.let { "mg · ${pack.number(it)} kg" } else null)
                    if (index == 0 && card.referenceName != null) {
                        Text(
                            card.referenceName,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = PsyColors.fg,
                            modifier = Modifier
                                .background(hue.copy(alpha = 0.22f), CircleShape)
                                .padding(horizontal = 7.dp, vertical = 2.dp),
                        )
                    }
                }
                if (chart.chartable) {
                    DoseScale(chart, weightKg = if (chart.perKg) body.weightKg else null)
                    if (chart.segments.isNotEmpty()) {
                        DoseSegmentGrid(chart)
                    }
                } else {
                    DoseList(chart.rows)
                }
            }
        }
        if (card.key == "mushrooms" && pack.mushroomStrains.isNotEmpty()) {
            CardTile {
                Subhead(pack.t("card.mushroomPotencyTitle"))
                Text(pack.t("card.mushroomPotencyLead"), fontSize = 12.sp, lineHeight = 16.sp, color = PsyColors.fgMute)
                Column(verticalArrangement = Arrangement.spacedBy(9.dp), modifier = Modifier.padding(vertical = 2.dp)) {
                    pack.mushroomStrains.forEach { strain ->
                        val lowFrac = (strain.multiplier.low / 3.5).coerceIn(0.0, 1.0).toFloat()
                        val highFrac = (strain.multiplier.high / 3.5).coerceIn(lowFrac.toDouble(), 1.0).toFloat()
                        val loText = pack.number(strain.multiplier.low, if (strain.multiplier.low % 1.0 == 0.0) 0 else 1)
                        val hiText = pack.number(strain.multiplier.high, if (strain.multiplier.high % 1.0 == 0.0) 0 else 1)
                        val multText = if (strain.multiplier.low == strain.multiplier.high) {
                            pack.t("card.mushroomMultSingle", "value" to loText)
                        } else {
                            pack.t("card.mushroomMultRange", "low" to loText, "high" to hiText)
                        }
                        Row(
                            Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(1.dp)) {
                                Text(
                                    pack.t("card.mushroomStrains.${strain.id}"),
                                    fontSize = 12.5.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = PsyColors.fg,
                                )
                                if (strain.kind == "species") {
                                    Text(
                                        strain.species,
                                        fontSize = 11.sp,
                                        fontStyle = FontStyle.Italic,
                                        color = PsyColors.fgMute,
                                    )
                                }
                            }
                            Box(
                                Modifier
                                    .width(72.dp)
                                    .height(14.dp),
                                contentAlignment = Alignment.CenterStart,
                            ) {
                                Box(
                                    Modifier
                                        .fillMaxWidth()
                                        .height(6.dp)
                                        .background(PsyColors.fg.copy(alpha = 0.1f), CircleShape),
                                )
                                Box(
                                    Modifier
                                        .padding(start = (72f * lowFrac).dp)
                                        .width((72f * (highFrac - lowFrac)).coerceAtLeast(6f).dp)
                                        .height(6.dp)
                                        .background(hue, CircleShape),
                                )
                            }
                            Text(
                                multText,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Black,
                                color = PsyColors.fg,
                                textAlign = TextAlign.End,
                                style = TextStyle(fontFeatureSettings = "tnum"),
                                modifier = Modifier.defaultMinSize(minWidth = 46.dp),
                            )
                        }
                    }
                }
                Text(pack.t("card.mushroomPotencyCaveat"), fontSize = 12.sp, lineHeight = 16.sp, color = PsyColors.fgMute)
            }
        }
        card.doseNote?.let { Text(it, fontSize = 13.sp, lineHeight = 18.sp, color = PsyColors.fgMute) }
        // The card shows this only when the margin is dangerously thin, so it stays reachable from here.
        CardTile(
            modifier = Modifier.testTag("margin-compare"),
            onClick = onCompareMargin,
            onClickLabel = pack.t("card.marginCompare"),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                    Subhead(pack.t("card.margin"))
                    Text(marginSummary(card.margin, pack), fontSize = 13.5.sp, lineHeight = 18.sp, color = PsyColors.inkSoft)
                }
                PhIcon("caret-right-bold", size = 14.dp, tint = PsyColors.fgMute)
            }
        }
    }
}

// -------------------------------------------------- 3. Body Configurator

@Composable
private fun BodyDetailSheet(card: SubstanceCard, onClose: () -> Unit) {
    val pack = LocalPack.current
    val body = LocalBody.current
    val hue = cardAccent(card)
    val haptics = LocalHapticFeedback.current
    val focus = LocalFocusManager.current
    val name = formatSubstanceTitle(card.displayName)

    DetailSheetFrame(
        kicker = name,
        title = pack.t("body.title"),
        accent = hue,
        footerMeta = pack.t("body.hint"),
        onClose = onClose,
    ) {
        // Sex toggle (tap active to clear)
        CardTile {
            Subhead(pack.t("body.sex"))
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Sex.entries.forEach { sex ->
                    val selected = body.sex == sex
                    val label = pack.t(if (sex == Sex.male) "body.male" else "body.female")
                    Surface(
                        onClick = {
                            body.toggleSex(sex)
                            haptics.performHapticFeedback(HapticFeedbackType.SegmentTick)
                        },
                        shape = RoundedCornerShape(14.dp),
                        color = if (selected) PsyColors.fg else PsyColors.fg.copy(alpha = 0.06f),
                        contentColor = if (selected) PsyColors.ink else PsyColors.fg,
                        border = BorderStroke(1.dp, if (selected) PsyColors.fg else PsyColors.tileEdge),
                        modifier = Modifier
                            .weight(1f)
                            .defaultMinSize(minHeight = 48.dp)
                            .testTag(if (sex == Sex.male) "body-male" else "body-female"),
                    ) {
                        Row(
                            Modifier.padding(horizontal = 12.dp, vertical = 12.dp),
                            horizontalArrangement = Arrangement.Center,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            PhIcon(if (sex == Sex.male) "gender-male-bold" else "gender-female-bold", size = 18.dp, tint = if (selected) PsyColors.ink else PsyColors.fg)
                            Spacer(Modifier.width(8.dp))
                            Text(label, fontSize = 14.sp, fontWeight = FontWeight.Black)
                        }
                    }
                }
            }
        }

        // Weight stepper + direct numeric field + kg/lb segmented toggle
        CardTile {
            Subhead(pack.t("body.weight"))
            Row(
                Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                HoldRepeatButton("minus-bold", pack.t("body.decrease"), "body-minus") {
                    focus.clearFocus()
                    body.stepWeight(-1)
                    haptics.performHapticFeedback(HapticFeedbackType.SegmentTick)
                }
                WeightNumericField(Modifier.weight(1f))
                HoldRepeatButton("plus-bold", pack.t("body.increase"), "body-plus") {
                    focus.clearFocus()
                    body.stepWeight(1)
                    haptics.performHapticFeedback(HapticFeedbackType.SegmentTick)
                }
            }
            SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth()) {
                WeightUnit.entries.forEachIndexed { index, unit ->
                    SegmentedButton(
                        selected = body.unit == unit,
                        onClick = { focus.clearFocus(); body.setUnit(unit) },
                        shape = SegmentedButtonDefaults.itemShape(index, 2),
                    ) { Text(unit.name, fontWeight = FontWeight.Bold) }
                }
            }
        }

        // Remember switch + Clear
        CardTile {
            Row(Modifier.fillMaxWidth().defaultMinSize(minHeight = 48.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(pack.t("body.saveHint"), fontSize = 14.sp, fontWeight = FontWeight.Bold, color = PsyColors.fg)
                    Text(pack.t("body.privacyDevice"), fontSize = 12.sp, lineHeight = 16.sp, color = PsyColors.fgMute)
                }
                Spacer(Modifier.width(12.dp))
                Switch(
                    checked = body.remember,
                    onCheckedChange = { body.setRemember(it) },
                    colors = SwitchDefaults.colors(checkedTrackColor = PsyColors.saveOn, checkedThumbColor = PsyColors.fg),
                )
            }
            if (!body.isEmpty) {
                TextButton(
                    onClick = { focus.clearFocus(); body.clear() },
                    modifier = Modifier.defaultMinSize(minHeight = 48.dp),
                ) {
                    Text(pack.t("body.clear"), color = PsyColors.emergency, fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}

@Composable
fun WeightNumericField(modifier: Modifier = Modifier) {
    val body = LocalBody.current
    val pack = LocalPack.current
    var text by remember { mutableStateOf("") }
    var focused by remember { mutableStateOf(false) }
    val display = body.displayWeight
    LaunchedEffect(display, focused) {
        if (!focused) text = display?.toInt()?.toString() ?: ""
    }
    val currentText by rememberUpdatedState(text)
    fun commit(rawInput: String = currentText) {
        val raw = rawInput.trim()
        if (raw.isEmpty()) body.setDisplayWeight(null) else raw.toDoubleOrNull()?.let { body.setDisplayWeight(it) }
    }
    DisposableEffect(Unit) {
        onDispose {
            if (focused) commit(currentText)
        }
    }
    Row(
        modifier
            .defaultMinSize(minHeight = 48.dp)
            .background(PsyColors.fg.copy(alpha = 0.07f), RoundedCornerShape(14.dp))
            .border(1.dp, if (focused) PsyColors.fg.copy(alpha = 0.4f) else PsyColors.tileEdge, RoundedCornerShape(14.dp))
            .padding(horizontal = 14.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.Center,
    ) {
        Box(Modifier.weight(1f), contentAlignment = Alignment.CenterEnd) {
            if (text.isEmpty() && !focused) {
                Text("—", fontSize = 22.sp, fontWeight = FontWeight.Black, color = PsyColors.fgMute)
            }
            BasicTextField(
                value = text,
                onValueChange = { value ->
                    val filtered = value.filter { it.isDigit() }.take(3)
                    text = filtered
                    // Apply valid typed weights eagerly so closing the sheet right after typing preserves them.
                    if (filtered.isEmpty()) {
                        body.setDisplayWeight(null)
                    } else {
                        filtered.toDoubleOrNull()?.let { body.setDisplayWeight(it) }
                    }
                },
                singleLine = true,
                textStyle = TextStyle(fontSize = 22.sp, fontWeight = FontWeight.Black, color = PsyColors.fg, textAlign = TextAlign.End, fontFeatureSettings = "tnum"),
                cursorBrush = SolidColor(PsyColors.fg),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number, imeAction = ImeAction.Done),
                keyboardActions = KeyboardActions(onDone = {
                    commit(text)
                    text = body.displayWeight?.toInt()?.toString() ?: ""
                }),
                modifier = Modifier
                    .fillMaxWidth()
                    .onFocusChanged { state ->
                        if (focused && !state.isFocused) {
                            commit(text)
                            text = body.displayWeight?.toInt()?.toString() ?: ""
                        }
                        focused = state.isFocused
                    }
                    .semantics { contentDescription = pack.t("body.weight") },
            )
        }
        Spacer(Modifier.width(8.dp))
        Text(body.unit.name, fontSize = 15.sp, fontWeight = FontWeight.Bold, color = PsyColors.fgMute)
    }
}

@Composable
private fun HoldRepeatButton(icon: String, label: String, tag: String, onStep: () -> Unit) {
    val scope = rememberCoroutineScope()
    val step by rememberUpdatedState(onStep)
    Box(
        Modifier
            .size(48.dp)
            .clip(CircleShape)
            .background(PsyColors.fg.copy(alpha = 0.09f))
            .border(1.dp, PsyColors.tileEdge, CircleShape)
            .testTag(tag)
            .semantics {
                role = Role.Button
                contentDescription = label
                onClick { step(); true }
            }
            .pointerInput(Unit) {
                awaitEachGesture {
                    awaitFirstDown()
                    step()
                    val job: Job = scope.launch {
                        var delayMs = 420L
                        while (true) {
                            delay(delayMs)
                            step()
                            delayMs = maxOf(40L, (delayMs * 0.8).toLong())
                        }
                    }
                    waitForUpOrCancellation()
                    job.cancel()
                }
            },
        contentAlignment = Alignment.Center,
    ) {
        PhIcon(icon, size = 16.dp, tint = PsyColors.fg)
    }
}

// -------------------------------------------------- 4. LD₅₀ / Toxicity Margin

private fun marginSummary(margin: ToxicityMargin?, pack: DataPack): String = buildString {
    append(
        if (margin == null) pack.t("card.marginUnknown")
        else pack.t(if (margin.atLeast) "card.marginAtLeast" else "card.marginLabel", "ratio" to pack.number(margin.ratio)),
    )
    margin?.compound?.let { append(" ($it)") }
    if (margin?.extrapolated == true) append(", ${pack.t("card.marginExtrapolated")}")
}

@Composable
private fun Ld50DetailSheet(card: SubstanceCard, onClose: () -> Unit) {
    val pack = LocalPack.current
    val hue = cardAccent(card)
    val name = formatSubstanceTitle(card.displayName)
    val marginText = marginSummary(card.margin, pack)
    val danger = card.marginDanger

    DetailSheetFrame(
        kicker = name,
        title = pack.t("card.marginChartTitle"),
        accent = if (danger) PsyColors.emergency else hue,
        footerMeta = name,
        onClose = onClose,
    ) {
        CardTile(
            tint = if (danger) PsyColors.emergency.copy(alpha = 0.14f) else PsyColors.tile,
            edge = if (danger) PsyColors.emergency.copy(alpha = 0.45f) else PsyColors.tileEdge,
        ) {
            Row(verticalAlignment = Alignment.Top, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                PhIcon(
                    if (danger) "warning-fill" else "skull-fill",
                    Modifier.padding(top = 2.dp),
                    size = 16.dp,
                    tint = if (danger) PsyColors.emergencyIcon else PsyColors.fgMute,
                )
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(
                        marginText,
                        fontSize = 14.5.sp,
                        lineHeight = 20.sp,
                        fontWeight = FontWeight.Bold,
                        color = if (danger) PsyColors.emergencyInk else PsyColors.fg,
                    )
                    card.content.marginNote?.let { Text(it, fontSize = 13.sp, lineHeight = 18.sp, color = PsyColors.inkSoft) }
                }
            }
        }
        GableChart(pack.gable, card.key)
        Text(pack.t("card.marginChartNote"), fontSize = 12.5.sp, lineHeight = 17.sp, color = PsyColors.fgMute)
        Text(pack.t("card.marginCaveat"), fontSize = 12.5.sp, lineHeight = 17.sp, color = PsyColors.fgMute)
    }
}

// -------------------------------------------------- 5. Spacing

@Composable
private fun SpacingDetailSheet(card: SubstanceCard, onClose: () -> Unit) {
    val pack = LocalPack.current
    val hue = cardAccent(card)
    val name = formatSubstanceTitle(card.displayName)
    val spacing = card.content.spacing

    DetailSheetFrame(kicker = name, title = pack.t("card.spacing"), accent = hue, footerMeta = name, onClose = onClose) {
        if (spacing != null) {
            CardTile {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                    Column {
                        Text(spacing.value, fontSize = 26.sp, fontWeight = FontWeight.Black, color = PsyColors.fg)
                        Text(spacing.label, fontSize = 13.sp, fontWeight = FontWeight.Bold, color = hue)
                    }
                    val cells = card.spacing.cells
                    if (cells.isNotEmpty()) {
                        Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                cells.forEach { used ->
                                    Box(Modifier.size(9.dp).background(if (used) hue else PsyColors.fg.copy(alpha = 0.14f), CircleShape))
                                }
                            }
                            Text(
                                pack.t("card.spacingSpan", "count" to "${cells.size}", "unit" to pack.t("card.units.${card.spacing.unit ?: "week"}")),
                                fontSize = 11.sp,
                                color = PsyColors.fgMute,
                            )
                        }
                    }
                }
                DashedDivider()
                Text(spacing.text, fontSize = 14.5.sp, lineHeight = 21.sp, color = PsyColors.fg)
            }
        }
        card.content.prepare?.let { prep ->
            CardTile {
                TileHeading("test-tube-fill", pack.t("card.prepare"), iconColor = hue)
                Text(prep, fontSize = 13.5.sp, lineHeight = 19.sp, color = PsyColors.inkSoft)
            }
        }
    }
}

// -------------------------------------------------- 7. Subjective Effects (pushes Level-2 card)

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun EffectsDetailSheet(card: SubstanceCard, onOpenEffect: (String) -> Unit, onClose: () -> Unit) {
    val pack = LocalPack.current
    val uri = LocalUriHandler.current
    val hue = cardAccent(card)
    val name = formatSubstanceTitle(card.displayName)
    val curated = card.content.effects.orEmpty()
    val grouped = remember(card.key, pack.locale) {
        val collator = Collator.getInstance(pack.javaLocale)
        pack.effectCategoryOrder.mapNotNull { cat ->
            val items = card.details.pwEffects
                .filter { it.category == cat }
                .sortedWith { a, b -> collator.compare(a.label, b.label) }
            if (items.isEmpty()) null else cat to items
        }
    }

    DetailSheetFrame(
        kicker = name,
        title = pack.t("effects.subjectiveEffects"),
        accent = hue,
        footerMeta = name,
        onClose = onClose,
    ) {
        if (curated.isNotEmpty()) {
            CardTile {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    curated.forEach { ef ->
                        Row(
                            Modifier
                                .background(PsyColors.fg.copy(alpha = 0.06f), CircleShape)
                                .border(1.dp, PsyColors.tileEdge, CircleShape)
                                .padding(horizontal = 10.dp, vertical = 6.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            PhIcon(ef.icon, size = 14.dp, tint = hue)
                            Text(ef.label, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = PsyColors.fg)
                        }
                    }
                }
            }
        }

        if (grouped.isNotEmpty()) {
            Text(pack.t("effects.tapToExplore"), fontSize = 12.5.sp, color = PsyColors.fgMute)
            grouped.forEach { (category, items) ->
                CardTile {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text(
                            pack.t("effects.categories.$category").uppercase(),
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.Black,
                            letterSpacing = 1.sp,
                            color = hue,
                            modifier = Modifier.weight(1f).semantics { heading() },
                        )
                        Text(
                            "${items.size}",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = PsyColors.fgMute,
                            modifier = Modifier
                                .background(PsyColors.fg.copy(alpha = 0.08f), CircleShape)
                                .padding(horizontal = 7.dp, vertical = 2.dp),
                        )
                    }
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        items.forEach { effect ->
                            Surface(
                                onClick = { if (effect.id.isNotBlank()) onOpenEffect(effect.id) },
                                shape = CircleShape,
                                color = PsyColors.fg.copy(alpha = 0.07f),
                                contentColor = PsyColors.fg,
                                border = BorderStroke(1.dp, PsyColors.tileEdge),
                                modifier = Modifier.testTag("effect-pill-${effect.id}"),
                            ) {
                                Text(
                                    effect.label,
                                    fontSize = 12.5.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    modifier = Modifier.defaultMinSize(minHeight = 36.dp).padding(horizontal = 12.dp, vertical = 8.dp),
                                )
                            }
                        }
                    }
                }
            }
        }

        card.details.dosewikiEffectsUrl?.let { dwEffectsUrl ->
            ExternalLinkChip(pack.t("effects.replicationsOnDosewiki")) { uri.openUri(dwEffectsUrl) }
        }
    }
}

// -------------------------------------------------- 8. Combinations (all 29 partners)

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun CombinationsDetailSheet(card: SubstanceCard, onSelectCombo: (String) -> Unit, onClose: () -> Unit) {
    val pack = LocalPack.current
    val hue = cardAccent(card)
    val name = formatSubstanceTitle(card.displayName)
    val groups = remember(pack, card.key) { pack.comboGroups(card.key) }
    val sheetTitle = if (card.excludeFromMatrix) {
        pack.t(if (card.cardKind == "mixture") "cardKinds.mixtureAvoidTitle" else "cardKinds.contraindicationsTitle")
    } else {
        pack.t("substanceCard.combos")
    }

    DetailSheetFrame(
        kicker = name,
        title = sheetTitle,
        accent = hue,
        footerMeta = name,
        onClose = onClose,
    ) {
        if (card.excludeFromMatrix) {
            val contra = card.content.contraindications
            val matrixNote = contra?.note
                ?: pack.t(if (card.cardKind == "mixture") "cardKinds.mixtureMatrixNote" else "cardKinds.nonPsychoactiveMatrixNote")
            CardTile {
                Text(matrixNote, fontSize = 13.5.sp, lineHeight = 19.sp, color = PsyColors.fgMute)
            }
            contra?.avoid?.forEach { item ->
                val chipColor = PsyColors.status(item.statusKey)
                val textColor = PsyColors.inkOnStatus(item.statusKey)
                val statusIcon = when (item.statusKey) {
                    "serotoninsyndrome" -> "flash"
                    "unsafe" -> "heartbeat"
                    else -> "warning-octagon"
                }
                CardTile {
                    Row(
                        Modifier
                            .background(chipColor, CircleShape)
                            .padding(start = 8.dp, end = 10.dp, top = 4.dp, bottom = 4.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp),
                    ) {
                        StatusIcon(statusIcon, size = 14.dp, tint = textColor)
                        Text(item.label, fontSize = 12.5.sp, fontWeight = FontWeight.Black, color = textColor)
                    }
                    item.note?.let { Text(it, fontSize = 13.5.sp, lineHeight = 19.sp, color = PsyColors.inkSoft) }
                }
            }
            if (!contra?.caution.isNullOrEmpty()) {
                CardTile {
                    Subhead(pack.t("card.caution"))
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        contra!!.caution.forEach { item ->
                            Text(
                                item,
                                fontSize = 12.5.sp,
                                fontWeight = FontWeight.Bold,
                                color = PsyColors.fg,
                                modifier = Modifier
                                    .background(PsyColors.status("caution").copy(alpha = 0.14f), CircleShape)
                                    .border(1.dp, PsyColors.status("caution").copy(alpha = 0.42f), CircleShape)
                                    .padding(horizontal = 10.dp, vertical = 4.5.dp),
                            )
                        }
                    }
                }
            }
        } else {
            Column {
                groups.forEachIndexed { index, group ->
                    ComboStatusRow(group, onSelectCombo)
                    if (index < groups.size - 1) HorizontalDivider(color = PsyColors.fg.copy(alpha = 0.08f))
                }
            }
        }
    }
}

@Composable
private fun ComboStatusRow(group: ComboStatusGroup, onSelect: (String) -> Unit) {
    Row(Modifier.padding(vertical = 10.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Row(Modifier.width(120.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(26.dp).background(PsyColors.status(group.statusKey), RoundedCornerShape(7.dp)), contentAlignment = Alignment.Center) {
                StatusIcon(group.icon, size = 15.dp, tint = PsyColors.inkOnStatus(group.statusKey))
            }
            Text(group.label, fontSize = 13.sp, fontWeight = FontWeight.Bold, color = PsyColors.fg)
        }
        Text(
            buildAnnotatedString {
                group.partners.forEachIndexed { index, partner ->
                    val label = if (partner.primarySlang != null) "${partner.name} (${partner.primarySlang})" else partner.name
                    withLink(
                        LinkAnnotation.Clickable(
                            partner.key,
                            TextLinkStyles(
                                SpanStyle(
                                    textDecoration = TextDecoration.Underline,
                                    color = if (partner.isUnreviewed) PsyColors.unreviewedFg else PsyColors.fg,
                                ),
                            ),
                        ) { onSelect(partner.key) },
                    ) { append(label) }
                    if (index < group.partners.size - 1) withStyle(SpanStyle(color = PsyColors.fgMute)) { append(", ") }
                }
            },
            fontSize = 14.sp,
            lineHeight = 22.sp,
            color = PsyColors.fg,
            modifier = Modifier.weight(1f),
        )
    }
}

// -------------------------------------------------- 9. Dependence

@Composable
private fun DependenceDetailSheet(card: SubstanceCard, onClose: () -> Unit) {
    val pack = LocalPack.current
    val hue = cardAccent(card)
    val name = formatSubstanceTitle(card.displayName)
    val level = card.dependence.clampedLevel

    DetailSheetFrame(
        kicker = name,
        title = "${pack.t("card.dependence")}: ${pack.t("card.dependenceLevels.$level")}",
        accent = hue,
        footerMeta = name,
        onClose = onClose,
    ) {
        DependenceMeter(level, height = 10.dp)
        card.content.dependence?.let { Text(it, fontSize = 15.sp, lineHeight = 22.sp, color = PsyColors.fg) }
        val nutt = card.dependence.nutt
        Text(
            if (nutt != null) {
                pack.t("card.nuttScore", "score" to pack.number(nutt, 2), "drug" to (card.dependence.nuttDrug ?: name))
            } else {
                pack.t("card.editorial")
            },
            fontSize = 13.sp,
            lineHeight = 18.sp,
            color = PsyColors.fgMute,
        )
    }
}

// -------------------------------------------------- 10. Help & Support

@Composable
private fun HelpDetailSheet(card: SubstanceCard, onPickCountry: () -> Unit, onClose: () -> Unit) {
    val pack = LocalPack.current
    val country = LocalCountry.current
    val hue = cardAccent(card)
    val name = formatSubstanceTitle(card.displayName)
    val orgs = country.allOrganisations(card.key)
    val countryName = country.code?.let { country.name(it, pack.javaLocale) } ?: ""

    DetailSheetFrame(
        kicker = if (countryName.isNotBlank()) "$name · $countryName" else name,
        title = pack.t("card.help"),
        accent = hue,
        accentGroup = card.group,
        unreviewed = card.isUnreviewed,
        footerTrailing = { CountryChip(onPickCountry) },
        onClose = onClose,
    ) {
        if (orgs.isEmpty()) {
            CardTile {
                Text(
                    pack.t(if (country.code == null) "country.prompt" else "country.noData"),
                    fontSize = 14.sp,
                    lineHeight = 20.sp,
                    color = PsyColors.inkSoft,
                )
            }
        } else {
            orgs.forEach { org ->
                CardTile { OrganisationRow(org, hue) }
            }
        }
    }
}

// -------------------------------------------------- 11. Emergency resources & recovery position

@Composable
private fun EmergencyDetailSheet(card: SubstanceCard, onPickCountry: () -> Unit, onClose: () -> Unit) {
    val pack = LocalPack.current
    val country = LocalCountry.current
    val dial = rememberDialer()
    val info = country.current
    val number = country.emergencyNumber
    val name = formatSubstanceTitle(card.displayName)
    val countryName = country.code?.let { country.name(it, pack.javaLocale) } ?: ""

    DetailSheetFrame(
        kicker = if (countryName.isNotBlank()) "$name · $countryName" else name,
        title = pack.t("sos.title"),
        accent = PsyColors.emergency,
        footerTrailing = { CountryChip(onPickCountry) },
        onClose = onClose,
    ) {
        // Emergency call + optional general / poison centre numbers
        CardTile(
            tint = PsyColors.emergency.copy(alpha = 0.11f),
            edge = PsyColors.emergency.copy(alpha = 0.42f),
        ) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Surface(
                    onClick = { dial(number) },
                    shape = CircleShape,
                    color = PsyColors.emergencyStrong,
                    contentColor = Color.White,
                ) {
                    Row(Modifier.defaultMinSize(minHeight = 40.dp).padding(horizontal = 14.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        PhIcon("phone-call-fill", size = 15.dp)
                        Text(pack.t("card.call", "number" to number), fontSize = 13.5.sp, fontWeight = FontWeight.Black)
                    }
                }
                info?.emergency?.general?.takeIf { it != number }?.let { gen ->
                    Surface(
                        onClick = { dial(gen) },
                        shape = CircleShape,
                        color = PsyColors.fg.copy(alpha = 0.08f),
                        contentColor = PsyColors.fg,
                        border = BorderStroke(1.dp, PsyColors.tileEdge),
                    ) {
                        Text(gen, fontSize = 13.sp, fontWeight = FontWeight.Bold, modifier = Modifier.defaultMinSize(minHeight = 40.dp).padding(horizontal = 12.dp, vertical = 10.dp))
                    }
                }
            }
            val em = info?.emergency
            val poison = em?.poison
            if (poison != null) {
                DashedDivider()
                Row(
                    Modifier
                        .clip(RoundedCornerShape(10.dp))
                        .clickable(role = Role.Button) { dial(poison.phone) }
                        .defaultMinSize(minHeight = 44.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    PhIcon("first-aid-kit-fill", size = 16.dp, tint = PsyColors.emergencyIcon)
                    Column {
                        Text("${poison.name} · ${poison.phone}", fontSize = 13.5.sp, fontWeight = FontWeight.Bold, color = PsyColors.fg)
                        em.poisonNote?.takeIf { it.isNotBlank() }?.let { Text(it, fontSize = 12.sp, color = PsyColors.fgMute) }
                    }
                }
            } else {
                em?.poisonNote?.takeIf { it.isNotBlank() }?.let { note ->
                    DashedDivider()
                    Text(note, fontSize = 12.sp, lineHeight = 16.sp, color = PsyColors.fgMute)
                }
            }
        }

        // ERC 4-step illustrated recovery position
        CardTile {
            TileHeading(
                "person-simple-bold",
                pack.t("sos.recoveryTitle"),
                iconColor = PsyColors.emergencyIcon,
                textColor = PsyColors.emergencyInk,
            )
            Text(pack.t("sos.recoveryLead"), fontSize = 12.sp, lineHeight = 16.sp, color = PsyColors.fgMute)
            val stepPairs = listOf(1 to 2, 3 to 4)
            stepPairs.forEach { (a, b) ->
                Row(
                    Modifier.fillMaxWidth().height(IntrinsicSize.Min),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    listOf(a, b).forEach { step ->
                        Column(
                            Modifier
                                .weight(1f)
                                .fillMaxHeight()
                                .background(PsyColors.fg.copy(alpha = 0.035f), RoundedCornerShape(10.dp))
                                .border(1.dp, PsyColors.tileEdge, RoundedCornerShape(10.dp))
                                .padding(8.dp),
                            verticalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            GeneratedRecovery.steps.getOrNull(step - 1)?.let { resId ->
                                Image(
                                    painter = painterResource(resId),
                                    contentDescription = null,
                                    contentScale = ContentScale.Fit,
                                    colorFilter = ColorFilter.tint(PsyColors.fg),
                                    modifier = Modifier.fillMaxWidth().aspectRatio(16f / 10f),
                                )
                            }
                            Row(
                                verticalAlignment = Alignment.Top,
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                Box(
                                    Modifier.size(18.dp).background(PsyColors.emergencyStrong, CircleShape),
                                    contentAlignment = Alignment.Center,
                                ) {
                                    Text("$step", fontSize = 11.sp, fontWeight = FontWeight.Black, color = Color.White)
                                }
                                Text(
                                    pack.t("sos.recovery.$step"),
                                    fontSize = 12.sp,
                                    lineHeight = 16.sp,
                                    color = PsyColors.inkSoft,
                                )
                            }
                        }
                    }
                }
            }
        }

        // While you wait
        CardTile {
            TileHeading("first-aid-fill", pack.t("sos.whileWaiting"), iconColor = PsyColors.emergencyIcon)
            Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
                (1..5).forEach { step ->
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("$step.", fontSize = 13.sp, lineHeight = 18.sp, fontWeight = FontWeight.Black, color = PsyColors.emergencyMarker)
                        Text(
                            LocalInfoStore.localiseEmergency(pack.t("sos.steps.$step"), number),
                            fontSize = 13.sp,
                            lineHeight = 18.sp,
                            color = PsyColors.inkSoft,
                        )
                    }
                }
            }
        }

        // What to tell paramedics
        CardTile {
            TileHeading("clipboard-text-fill", pack.t("sos.tellTitle"), iconColor = PsyColors.emergencyIcon)
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                (1..6).forEach { index ->
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("•", fontSize = 13.sp, lineHeight = 18.sp, fontWeight = FontWeight.Bold, color = PsyColors.emergencyMarker)
                        Text(
                            pack.t("sos.tell.$index"),
                            fontSize = 13.sp,
                            lineHeight = 18.sp,
                            color = PsyColors.inkSoft,
                        )
                    }
                }
            }
            Text(pack.t("sos.tellNote"), fontSize = 12.sp, lineHeight = 16.sp, color = PsyColors.fgMute)
        }

        // Will police come?
        info?.callingForHelp?.let { calling ->
            CardTile(
                tint = PsyColors.emergency.copy(alpha = 0.08f),
                edge = PsyColors.emergency.copy(alpha = 0.3f),
            ) {
                TileHeading(
                    "scales-fill",
                    pack.t("card.policeQuestion"),
                    iconColor = PsyColors.emergencyIcon,
                    textColor = PsyColors.emergencyInk,
                )
                Text(calling, fontSize = 13.5.sp, lineHeight = 19.sp, color = PsyColors.fg)
                Text(pack.t("card.legalDisclaimer"), fontSize = 12.sp, lineHeight = 16.sp, color = PsyColors.fgMute)
            }
        }
    }
}

// -------------------------------------------------- 12. Legal Details

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun LegalDetailSheet(card: SubstanceCard, onPickCountry: () -> Unit, onClose: () -> Unit) {
    val pack = LocalPack.current
    val country = LocalCountry.current
    val uri = LocalUriHandler.current
    val hue = cardAccent(card)
    val info = country.current
    val entry = info?.substances?.get(card.key)
    val countryName = country.code?.let { country.name(it, pack.javaLocale) } ?: ""
    val name = formatSubstanceTitle(card.displayName)
    var showCart by remember { mutableStateOf(false) }

    DetailSheetFrame(
        kicker = if (countryName.isNotBlank()) "$name · $countryName" else name,
        title = pack.t("card.legal"),
        accent = hue,
        accentGroup = card.group,
        unreviewed = card.isUnreviewed,
        footerMeta = info?.asOf?.let { pack.t("card.legalAsOf", "date" to it) },
        footerTrailing = { CountryChip(onPickCountry) },
        onClose = onClose,
    ) {
        if (info == null || entry == null) {
            val emptyMessage = when {
                country.code == null -> pack.t("country.prompt")
                info == null -> pack.t("country.noData")
                else -> pack.t("country.noSubstanceData", "country" to country.name(info.country, pack.javaLocale))
            }
            CardTile {
                Text(emptyMessage, fontSize = 14.sp, lineHeight = 20.sp, color = PsyColors.inkSoft)
            }
            Text(pack.t("card.legalDisclaimer"), fontSize = 12.sp, lineHeight = 16.sp, color = PsyColors.fgMute)
            return@DetailSheetFrame
        }
        CardTile {
            Row(verticalAlignment = Alignment.Top, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                LegalStatusPill(entry.status)
                entry.note?.let { Text(it, fontSize = 14.5.sp, lineHeight = 20.sp, color = PsyColors.fg) }
            }
        }
        info.summary?.let { Text(it, fontSize = 13.5.sp, lineHeight = 19.sp, color = PsyColors.inkSoft) }
        info.drugChecking?.let { BoldLead("${pack.t("card.services.drug-checking")}: ", it) }
        info.callingForHelp?.let { BoldLead("${pack.t("card.emergency")} ", it) }
        if (entry.sources.isNotEmpty()) {
            CardTile {
                Subhead(pack.t("card.legalSources"))
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    entry.sources.forEach { source ->
                        val url = source.url
                        Text(
                            source.title,
                            fontSize = 13.5.sp,
                            lineHeight = 18.sp,
                            fontWeight = if (url != null) FontWeight.SemiBold else FontWeight.Normal,
                            color = if (url != null) PsyColors.safe else PsyColors.fg,
                            textDecoration = if (url != null) TextDecoration.Underline else null,
                            modifier = if (url != null) Modifier.defaultMinSize(minHeight = 48.dp).clickable(role = Role.Button) { uri.openUri(url) } else Modifier,
                        )
                    }
                }
            }
        }
        Surface(
            onClick = { showCart = true },
            shape = CircleShape,
            color = PsyColors.fg.copy(alpha = 0.08f),
            contentColor = PsyColors.fg,
            border = BorderStroke(1.dp, PsyColors.tileEdge),
            modifier = Modifier.fillMaxWidth().testTag("legal-market-cart"),
        ) {
            Row(
                Modifier.defaultMinSize(minHeight = 44.dp).padding(horizontal = 16.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(7.dp, Alignment.CenterHorizontally),
            ) {
                PhIcon("shopping-cart-simple-fill", size = 15.dp, tint = PsyColors.fg)
                Text(pack.t("card.cart"), fontSize = 13.5.sp, fontWeight = FontWeight.Bold)
            }
        }
        Text(pack.t("card.legalDisclaimer"), fontSize = 12.sp, lineHeight = 16.sp, color = PsyColors.fgMute)
    }

    if (showCart) {
        ModalBottomSheet(
            onDismissRequest = { showCart = false },
            sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
            containerColor = PsyColors.ink2,
            contentColor = PsyColors.fg,
            dragHandle = null,
        ) {
            MarketCartSheetContent(
                card = card,
                onPickCountry = {
                    showCart = false
                    onPickCountry()
                },
                onClose = { showCart = false },
            )
        }
    }
}

// -------------------------------------------------- Market Cart ("Your cart is empty, by law")

@Composable
private fun MarketCartSheetContent(
    card: SubstanceCard,
    onPickCountry: () -> Unit,
    onClose: () -> Unit,
) {
    val pack = LocalPack.current
    val country = LocalCountry.current
    val uri = LocalUriHandler.current
    val info = country.current
    val code = country.code
    val countryName = code?.let { country.name(it, pack.javaLocale) }
    val legal = info?.substances?.get(card.key)
    val isLegal = legal?.status == LegalStatus.legal
    val name = formatSubstanceTitle(card.displayName)
    val hue = cardAccent(card)

    DetailSheetFrame(
        kicker = name,
        title = pack.t("card.cart"),
        accent = hue,
        accentGroup = card.group,
        unreviewed = card.isUnreviewed,
        footerTrailing = { CountryChip(onPickCountry) },
        onClose = onClose,
    ) {
        Row(
            verticalAlignment = Alignment.Top,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Box(
                Modifier.size(44.dp).background(PsyColors.fg.copy(alpha = 0.08f), CircleShape),
                contentAlignment = Alignment.Center,
            ) {
                PhIcon("shopping-cart-simple-fill", size = 22.dp, tint = PsyColors.fg)
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    pack.t(if (isLegal) "cart.titleLegal" else "cart.title"),
                    fontSize = 18.sp,
                    lineHeight = 22.sp,
                    fontWeight = FontWeight.Black,
                    color = PsyColors.fg,
                )
                Text(
                    pack.t(if (isLegal) "cart.leadLegal" else "cart.lead"),
                    fontSize = 12.5.sp,
                    lineHeight = 17.sp,
                    color = PsyColors.fgMute,
                )
            }
        }

        if (info != null && countryName != null) {
            val items = (info.market?.items ?: emptyList()).filter { it.substance == card.key }
            val currency = info.market?.currency ?: "EUR"
            val checking = country.allOrganisations(card.key)
                .filter { "drug-checking" in it.services && it.url != null }
                .take(4)
            val reform = info.advocacy.take(4)

            // Legal status
            CardTile {
                Subhead(pack.t("cart.status", "country" to countryName))
                if (legal != null) {
                    Row(verticalAlignment = Alignment.Top, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        LegalStatusPill(legal.status)
                        legal.note?.takeIf { it.isNotBlank() }?.let { note ->
                            Text(note, fontSize = 13.sp, lineHeight = 18.sp, color = PsyColors.inkSoft, modifier = Modifier.weight(1f))
                        }
                    }
                } else {
                    Text(pack.t("cart.statusUnknown", "country" to countryName), fontSize = 13.sp, color = PsyColors.fgMute)
                }
            }

            // Street price
            val priceRows = items.mapNotNull { formatPriceLine(it, currency, pack) }
            CardTile {
                Subhead(pack.t("cart.price"))
                if (priceRows.isEmpty()) {
                    Text(pack.t("cart.noPrice", "country" to countryName), fontSize = 13.sp, color = PsyColors.fgMute)
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        priceRows.take(3).forEach { (value, meta) ->
                            Column(verticalArrangement = Arrangement.spacedBy(1.dp)) {
                                Text(value, fontSize = 14.sp, fontWeight = FontWeight.Bold, color = PsyColors.fg, style = TextStyle(fontFeatureSettings = "tnum"))
                                Text(meta, fontSize = 11.5.sp, lineHeight = 15.sp, color = PsyColors.fgMute)
                            }
                        }
                    }
                }
            }

            // Purity
            val purityRows = items.mapNotNull { formatPurityLine(it, pack) }
            if (purityRows.isNotEmpty()) {
                CardTile {
                    Subhead(pack.t("cart.purity"))
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        purityRows.take(3).forEach { (value, meta) ->
                            Column(verticalArrangement = Arrangement.spacedBy(1.dp)) {
                                Text(value, fontSize = 14.sp, fontWeight = FontWeight.Bold, color = PsyColors.fg, style = TextStyle(fontFeatureSettings = "tnum"))
                                Text(meta, fontSize = 11.5.sp, lineHeight = 15.sp, color = PsyColors.fgMute)
                            }
                        }
                    }
                }
            }

            // Drug checking
            CardTile {
                Subhead(pack.t("cart.checking"))
                if (checking.isNotEmpty()) {
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        checking.forEach { org ->
                            val url = org.url ?: return@forEach
                            val label = if (org.scope == "regional" && org.city != null) "${org.name}, ${org.city}" else org.name
                            Row(
                                Modifier
                                    .clickable(role = Role.Button) { uri.openUri(url) }
                                    .defaultMinSize(minHeight = 32.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp),
                            ) {
                                Text(label, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = PsyColors.safe)
                                PhIcon("arrow-up-right-bold", size = 11.dp, tint = PsyColors.safe)
                            }
                        }
                    }
                } else {
                    Text(
                        info.drugChecking ?: pack.t("cart.noChecking", "country" to countryName),
                        fontSize = 13.sp,
                        lineHeight = 18.sp,
                        color = PsyColors.fgMute,
                    )
                }
            }

            // Reform organisations
            CardTile {
                Subhead(pack.t("cart.reform"))
                if (reform.isNotEmpty()) {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        reform.forEach { org ->
                            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                Row(
                                    Modifier
                                        .clickable(role = Role.Button) { uri.openUri(org.url) }
                                        .defaultMinSize(minHeight = 28.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                                ) {
                                    Text(org.name, fontSize = 13.sp, fontWeight = FontWeight.Bold, color = PsyColors.safe)
                                    PhIcon("arrow-up-right-bold", size = 11.dp, tint = PsyColors.safe)
                                }
                                org.description(pack.locale)?.let { desc ->
                                    Text(desc, fontSize = 12.sp, lineHeight = 16.sp, color = PsyColors.fgMute)
                                }
                            }
                        }
                    }
                } else {
                    Text(pack.t("cart.noReform", "country" to countryName), fontSize = 13.sp, color = PsyColors.fgMute)
                }
            }
        } else {
            CardTile(
                onClick = onPickCountry,
                onClickLabel = pack.t("country.choose"),
            ) {
                Text(pack.t("cart.noCountry"), fontSize = 13.5.sp, lineHeight = 19.sp, color = PsyColors.inkSoft)
                CountryChip(onPickCountry)
            }
        }
    }
}

private fun formatMoney(value: Double, currency: String, locale: java.util.Locale): String = runCatching {
    val fmt = NumberFormat.getCurrencyInstance(locale)
    fmt.currency = Currency.getInstance(currency)
    fmt.maximumFractionDigits = if (value % 1.0 == 0.0) 0 else 2
    fmt.format(value)
}.getOrElse { "$value $currency" }

private fun formatPriceLine(item: LocalPriceItem, currency: String, pack: cards.psy.app.data.DataPack): Pair<String, String>? {
    val p = item.price ?: return null
    val unit = pack.t("cart.units.${item.unit}")
    val perUnit = pack.t("cart.per", "unit" to unit)
    val main = p.typical ?: p.median ?: p.mean ?: p.mode
    val value: String
    val kind: String
    if (main != null) {
        val kindKey = when {
            p.typical != null -> "typical"
            p.median != null -> "median"
            p.mean != null -> "mean"
            else -> "mode"
        }
        val range = if (p.min != null && p.max != null && p.min != p.max) {
            " (${formatMoney(p.min, currency, pack.javaLocale)}–${formatMoney(p.max, currency, pack.javaLocale)})"
        } else ""
        value = "${formatMoney(main, currency, pack.javaLocale)} $perUnit$range"
        kind = pack.t("cart.stats.$kindKey")
    } else if (p.min != null && p.max != null) {
        value = "${formatMoney(p.min, currency, pack.javaLocale)}–${formatMoney(p.max, currency, pack.javaLocale)} $perUnit"
        kind = pack.t("cart.stats.range")
    } else if (p.max != null) {
        value = "≤ ${formatMoney(p.max, currency, pack.javaLocale)} $perUnit"
        kind = pack.t("cart.stats.max")
    } else {
        return null
    }
    val product = pack.t("cart.products.${item.productKey}")
    val sourceLine = pack.t("cart.priceSource", "source" to item.sourceTitle, "year" to "${item.year}")
    return value to "$product · $kind · $sourceLine"
}

private fun formatPurityLine(item: LocalPriceItem, pack: cards.psy.app.data.DataPack): Pair<String, String>? {
    val p = item.purity ?: return null
    fun fmt(v: Double): String {
        val digits = if (v % 1.0 == 0.0) 0 else 1
        return if (p.unit == "%") "${pack.number(v, digits)}%" else "${pack.number(v, digits)} ${p.unit}"
    }
    val main = p.typical ?: p.median ?: p.mean ?: p.mode
    val value: String
    val kind: String
    if (main != null) {
        val kindKey = when {
            p.typical != null -> "typical"
            p.median != null -> "median"
            p.mean != null -> "mean"
            else -> "mode"
        }
        val range = if (p.min != null && p.max != null && p.min != p.max) " (${fmt(p.min)}–${fmt(p.max)})" else ""
        value = "${fmt(main)}$range"
        kind = pack.t("cart.stats.$kindKey")
    } else if (p.min != null && p.max != null) {
        value = "${fmt(p.min)}–${fmt(p.max)}"
        kind = pack.t("cart.stats.range")
    } else if (p.max != null) {
        value = "≤ ${fmt(p.max)}"
        kind = pack.t("cart.stats.max")
    } else {
        return null
    }
    val product = pack.t("cart.products.${item.productKey}")
    val sourceLine = pack.t("cart.priceSource", "source" to item.sourceTitle, "year" to "${item.year}")
    return value to "$product · $kind · $sourceLine"
}

// -------------------------------------------------- Helpers

private fun cardAccent(card: SubstanceCard): Color {
    val raw = PsyColors.group(card.group)
    return if (card.isUnreviewed) desaturate(raw, 0.36f) else raw
}

@Composable
private fun Subhead(text: String) {
    Text(
        text.uppercase(),
        fontSize = 11.sp,
        fontWeight = FontWeight.Black,
        letterSpacing = 1.sp,
        color = PsyColors.fgMute,
        modifier = Modifier.semantics { heading() },
    )
}

@Composable
private fun ProvenanceRow(label: String, value: String) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Text(label, fontSize = 12.5.sp, color = PsyColors.fgMute, modifier = Modifier.weight(1f))
        Text(value, fontSize = 13.sp, fontWeight = FontWeight.Bold, color = PsyColors.fg)
    }
}

@Composable
private fun ExternalLinkChip(label: String, onClick: () -> Unit) {
    Surface(
        onClick = onClick,
        shape = CircleShape,
        color = PsyColors.fg.copy(alpha = 0.08f),
        contentColor = PsyColors.safe,
        border = BorderStroke(1.dp, PsyColors.tileEdge),
    ) {
        Row(
            Modifier.defaultMinSize(minHeight = 32.dp).padding(horizontal = 11.dp, vertical = 5.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(5.dp),
        ) {
            Text(label, fontSize = 12.5.sp, fontWeight = FontWeight.Bold)
            PhIcon("arrow-up-right-bold", size = 12.dp, tint = PsyColors.safe)
        }
    }
}

// -------------------------------------------------- 13. Test & prepare (reagents)

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun PrepareDetailSheet(card: SubstanceCard, onClose: () -> Unit) {
    val pack = LocalPack.current
    val uri = LocalUriHandler.current
    val hue = cardAccent(card)
    val name = formatSubstanceTitle(card.displayName)
    val reagents = card.reagents
    val reactions = reagents?.reactions.orEmpty()
    val strips = reagents?.strips.orEmpty()
    val caveatText = reagents?.caveatKey?.let { key ->
        pack.t("reagents.caveats.$key").takeIf { it != "reagents.caveats.$key" }
    }
    val footerMeta = if (reactions.isNotEmpty()) pack.t("reagents.sourceLabel") else pack.t("card.prepare")

    DetailSheetFrame(
        kicker = name,
        title = pack.t("card.prepare"),
        accent = hue,
        accentGroup = card.group,
        unreviewed = card.isUnreviewed,
        footerMeta = footerMeta,
        onClose = onClose,
    ) {
        card.content.prepare?.let { prepareText ->
            CardTile {
                Text(prepareText, fontSize = 14.sp, lineHeight = 20.sp, color = PsyColors.fg)
                val personal = card.personal
                if (card.content.dose != null && (personal is PersonalDose.Bac || personal is PersonalDose.Caffeine)) {
                    DashedDivider()
                    Text(card.content.dose, fontSize = 12.5.sp, lineHeight = 17.sp, color = PsyColors.fgMute)
                }
            }
        }

        if (reactions.isNotEmpty()) {
            CardTile {
                Subhead(pack.t("reagents.title"))
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    reactions.forEach { reaction ->
                        ReagentReactionRow(reaction)
                    }
                }
                Text(pack.t("reagents.howTo"), fontSize = 12.sp, lineHeight = 16.sp, color = PsyColors.fgMute)
            }
        }

        if (strips.isNotEmpty()) {
            CardTile {
                Subhead(pack.t("reagents.stripTitle"))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    strips.forEach { strip ->
                        val stripColor = PsyColors.status("unsafe")
                        Row(
                            Modifier
                                .background(stripColor.copy(alpha = 0.14f), CircleShape)
                                .border(1.dp, stripColor.copy(alpha = 0.35f), CircleShape)
                                .padding(horizontal = 10.dp, vertical = 5.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(5.dp),
                        ) {
                            PhIcon("warning-fill", size = 13.dp, tint = stripColor)
                            Text(
                                pack.t("reagents.strips.$strip"),
                                fontSize = 12.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = PsyColors.fg,
                            )
                        }
                    }
                }
            }
        }

        if (caveatText != null || reactions.isNotEmpty()) {
            CardTile {
                if (caveatText != null) {
                    Text(caveatText, fontSize = 12.5.sp, lineHeight = 17.sp, fontWeight = FontWeight.Medium, color = PsyColors.fg)
                }
                if (reactions.isNotEmpty()) {
                    Text(pack.t("reagents.caveat"), fontSize = 12.sp, lineHeight = 16.sp, color = PsyColors.fgMute)
                }
            }
        }

        if (card.aftercare.isNotEmpty()) {
            CardTile {
                TileHeading("hand-heart-fill", pack.t("aftercare.title"), iconColor = hue)
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    card.aftercare.forEachIndexed { index, item ->
                        if (index > 0) {
                            DashedDivider()
                        }
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(7.dp),
                            ) {
                                item.icon?.let { iconName ->
                                    PhIcon(iconName, size = 14.dp, tint = hue)
                                }
                                Text(
                                    item.title,
                                    fontSize = 13.5.sp,
                                    lineHeight = 18.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = PsyColors.fg,
                                )
                            }
                            Text(
                                item.text,
                                fontSize = 13.sp,
                                lineHeight = 18.5.sp,
                                color = PsyColors.inkSoft,
                            )
                            item.note?.takeIf { it.isNotBlank() }?.let { note ->
                                val cautionColor = PsyColors.status("unsafe")
                                val noteShape = RoundedCornerShape(10.dp)
                                Column(
                                    Modifier
                                        .fillMaxWidth()
                                        .background(
                                            if (item.isCaution) cautionColor.copy(alpha = 0.12f) else PsyColors.fg.copy(alpha = 0.045f),
                                            noteShape,
                                        )
                                        .border(
                                            1.dp,
                                            if (item.isCaution) cautionColor.copy(alpha = 0.35f) else PsyColors.tileEdge,
                                            noteShape,
                                        )
                                        .padding(horizontal = 10.dp, vertical = 8.dp),
                                    verticalArrangement = Arrangement.spacedBy(3.dp),
                                ) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(4.dp),
                                    ) {
                                        if (item.isCaution) {
                                            PhIcon("warning-fill", size = 12.dp, tint = cautionColor)
                                        }
                                        Text(
                                            pack.t(if (item.isCaution) "aftercare.cautionBadge" else "aftercare.evidenceBadge").uppercase(),
                                            fontSize = 10.sp,
                                            fontWeight = FontWeight.Black,
                                            letterSpacing = 0.8.sp,
                                            color = if (item.isCaution) cautionColor else PsyColors.fgMute,
                                        )
                                    }
                                    Text(
                                        note,
                                        fontSize = 12.sp,
                                        lineHeight = 16.5.sp,
                                        color = if (item.isCaution) PsyColors.fg else PsyColors.fgMute,
                                    )
                                }
                            }
                            if (item.sources.isNotEmpty()) {
                                FlowRow(
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                    verticalArrangement = Arrangement.spacedBy(6.dp),
                                ) {
                                    item.sources.forEach { src ->
                                        Surface(
                                            onClick = { uri.openUri(src.url) },
                                            shape = CircleShape,
                                            color = PsyColors.fg.copy(alpha = 0.06f),
                                            contentColor = PsyColors.fg,
                                            border = BorderStroke(1.dp, PsyColors.tileEdge),
                                        ) {
                                            Row(
                                                Modifier
                                                    .defaultMinSize(minHeight = 30.dp)
                                                    .padding(horizontal = 10.dp, vertical = 4.dp),
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(5.dp),
                                            ) {
                                                PhIcon("book-open-text-fill", size = 12.dp, tint = hue)
                                                Text(src.label, fontSize = 11.5.sp, fontWeight = FontWeight.SemiBold, color = PsyColors.fg)
                                                PhIcon("arrow-up-right-bold", size = 10.dp, tint = PsyColors.fgMute)
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
                Text(pack.t("aftercare.disclaimer"), fontSize = 11.5.sp, lineHeight = 15.5.sp, color = PsyColors.fgMute)
            }
        }

        if (card.details.knowdrugsUrl != null || card.details.dosewikiReagentsUrl != null) {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                card.details.knowdrugsUrl?.let { kdUrl ->
                    ExternalLinkChip(pack.t("card.knowdrugs")) { uri.openUri(kdUrl) }
                }
                card.details.dosewikiReagentsUrl?.let { dwUrl ->
                    ExternalLinkChip(pack.t("card.dosewiki")) { uri.openUri(dwUrl) }
                }
            }
        }
    }
}

@Composable
private fun ReagentReactionRow(reaction: ReagentReaction) {
    val pack = LocalPack.current
    val shape = RoundedCornerShape(9.dp)
    val swatchShape = CircleShape
    Row(
        Modifier
            .fillMaxWidth()
            .background(PsyColors.fg.copy(alpha = 0.045f), shape)
            .border(1.dp, PsyColors.fg.copy(alpha = 0.08f), shape)
            .padding(horizontal = 10.dp, vertical = 7.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Box(
            Modifier
                .width(28.dp)
                .height(16.dp)
                .clip(swatchShape)
                .then(
                    if (reaction.none || reaction.colors.isEmpty()) {
                        Modifier.dashedBorder(PsyColors.fg.copy(alpha = 0.42f), 999.dp, 1.dp, 3.dp, 2.5.dp)
                    } else if (reaction.colors.size == 1) {
                        Modifier
                            .background(hexColor(reaction.colors[0]), swatchShape)
                            .border(1.dp, PsyColors.fg.copy(alpha = 0.24f), swatchShape)
                    } else {
                        val c0 = hexColor(reaction.colors[0])
                        val c1 = hexColor(reaction.colors[1])
                        Modifier
                            .background(
                                Brush.linearGradient(
                                    0.0f to c0,
                                    0.38f to c0,
                                    0.62f to c1,
                                    1.0f to c1,
                                ),
                                swatchShape,
                            )
                            .border(1.dp, PsyColors.fg.copy(alpha = 0.24f), swatchShape)
                    },
                ),
        ) {
            if (reaction.none || reaction.colors.isEmpty()) {
                HatchPattern(PsyColors.fg.copy(alpha = 0.09f), Modifier.matchParentSize(), spacing = 4.dp)
            }
        }
        Text(
            reaction.label,
            fontSize = 13.sp,
            fontWeight = FontWeight.Bold,
            color = PsyColors.fg,
        )
        Spacer(Modifier.weight(1f))
        Text(
            pack.t("reagents.colors.${reaction.colorKey}"),
            fontSize = 12.5.sp,
            fontStyle = if (reaction.none) FontStyle.Italic else FontStyle.Normal,
            color = PsyColors.inkSoft,
            textAlign = TextAlign.End,
        )
    }
}

@Composable
private fun BoldLead(lead: String, text: String) {
    Text(
        buildAnnotatedString {
            withStyle(SpanStyle(fontWeight = FontWeight.Bold, color = PsyColors.fg)) { append(lead) }
            append(text)
        },
        fontSize = 13.5.sp,
        lineHeight = 19.sp,
        color = PsyColors.inkSoft,
    )
}
