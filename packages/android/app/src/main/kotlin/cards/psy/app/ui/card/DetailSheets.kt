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
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.IconButton
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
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
import cards.psy.app.data.LocalInfoStore
import cards.psy.app.data.Sex
import cards.psy.app.data.SubstanceCard
import cards.psy.app.data.WeightUnit
import cards.psy.app.ui.CardDetail
import cards.psy.app.ui.LocalBody
import cards.psy.app.ui.LocalCountry
import cards.psy.app.ui.LocalPack
import cards.psy.app.ui.components.CardTile
import cards.psy.app.ui.components.ContributeFooter
import cards.psy.app.ui.components.DashedDivider
import cards.psy.app.ui.components.PhIcon
import cards.psy.app.ui.components.SourceRow
import cards.psy.app.ui.components.StatusIcon
import cards.psy.app.ui.components.TileHeading
import cards.psy.app.ui.components.UnreviewedBadge
import cards.psy.app.ui.components.linkLine
import cards.psy.app.ui.theme.PsyColors
import cards.psy.app.ui.theme.desaturate
import cards.psy.app.ui.theme.formatSubstanceTitle
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.text.Collator

/**
 * Shared A6-inspired Material 3 modal sheet frame with category top accent bar,
 * kicker/title header, 48dp close button, IME-safe scrolling body, and footer.
 */
@Composable
fun DetailSheetFrame(
    kicker: String,
    title: String,
    onClose: () -> Unit,
    accent: Color = PsyColors.fgMute,
    leadingAction: (@Composable () -> Unit)? = null,
    footerMeta: String? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    val pack = LocalPack.current
    Column(
        Modifier
            .fillMaxWidth()
            .imePadding()
            .navigationBarsPadding(),
    ) {
        // Accent hairline + drag indicator
        Box(
            Modifier
                .fillMaxWidth()
                .height(4.dp)
                .background(accent.copy(alpha = 0.85f)),
        )
        // Header
        Row(
            Modifier
                .fillMaxWidth()
                .padding(start = if (leadingAction != null) 8.dp else 20.dp, end = 8.dp, top = 12.dp, bottom = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            leadingAction?.invoke()
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    kicker.uppercase(),
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Black,
                    letterSpacing = 1.1.sp,
                    color = accent,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    title,
                    fontSize = 20.sp,
                    lineHeight = 24.sp,
                    fontWeight = FontWeight.Black,
                    color = PsyColors.fg,
                    modifier = Modifier.semantics { heading() },
                )
            }
            IconButton(
                onClick = onClose,
                modifier = Modifier
                    .size(48.dp)
                    .testTag("sheet-close")
                    .semantics { contentDescription = pack.t("layout.close") },
            ) {
                PhIcon("x-bold", size = 18.dp, tint = PsyColors.fgMute)
            }
        }
        HorizontalDivider(color = PsyColors.fg.copy(alpha = 0.08f))

        // Scrollable content
        Column(
            Modifier
                .fillMaxWidth()
                .weight(1f, fill = false)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
            content = content,
        )

        if (footerMeta != null) {
            HorizontalDivider(color = PsyColors.fg.copy(alpha = 0.08f))
            Row(
                Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Image(painterResource(R.drawable.logo), null, Modifier.size(15.dp).clip(RoundedCornerShape(3.dp)))
                Spacer(Modifier.width(6.dp))
                Text(pack.t("card.brand"), fontSize = 11.5.sp, fontWeight = FontWeight.Bold, color = PsyColors.fgMute)
                Spacer(Modifier.weight(1f))
                Text(footerMeta, fontSize = 11.5.sp, fontWeight = FontWeight.SemiBold, color = PsyColors.fgMute)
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
) {
    when (detail) {
        CardDetail.about -> AboutDetailSheet(card, onClose)
        CardDetail.doses -> DosesDetailSheet(card, onClose)
        CardDetail.body -> BodyDetailSheet(card, onPickCountry, onClose)
        CardDetail.ld50 -> Ld50DetailSheet(card, onClose)
        CardDetail.spacing -> SpacingDetailSheet(card, onClose)
        CardDetail.timeline -> TimelineDetailSheet(card, onClose)
        CardDetail.effects -> EffectsDetailSheet(card, onOpenEffect, onClose)
        CardDetail.combinations -> CombinationsDetailSheet(card, onSelectCombo, onClose)
        CardDetail.dependence -> DependenceDetailSheet(card, onClose)
        CardDetail.help -> HelpDetailSheet(card, onClose)
        CardDetail.emergency -> EmergencyDetailSheet(card, onClose)
        CardDetail.legal -> LegalDetailSheet(card, onClose)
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

        if (!details.links.isEmpty) {
            CardTile {
                Subhead(pack.t("substanceCard.more"))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    details.links.experiences?.let { ExternalLinkChip(pack.t("substanceCard.tripReports")) { uri.openUri(it) } }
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
private fun DosesDetailSheet(card: SubstanceCard, onClose: () -> Unit) {
    val pack = LocalPack.current
    val body = LocalBody.current
    val hue = cardAccent(card)
    val name = formatSubstanceTitle(card.displayName)
    val title = if (card.otherRoutes.isNotEmpty()) pack.t("card.otherRoutes") else pack.t("doseChart.title")

    DetailSheetFrame(kicker = name, title = title, accent = hue, footerMeta = name, onClose = onClose) {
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
        card.doseNote?.let { Text(it, fontSize = 13.sp, lineHeight = 18.sp, color = PsyColors.fgMute) }
    }
}

// -------------------------------------------------- 3. Body & Country Configurator

@Composable
private fun BodyDetailSheet(card: SubstanceCard, onPickCountry: () -> Unit, onClose: () -> Unit) {
    val pack = LocalPack.current
    val body = LocalBody.current
    val country = LocalCountry.current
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

        // Country picker row
        if (country.countries.isNotEmpty()) {
            val code = country.code
            CardTile(
                onClick = { focus.clearFocus(); onPickCountry() },
                onClickLabel = pack.t("country.choose"),
                modifier = Modifier.testTag("body-country"),
            ) {
                Row(
                    Modifier.fillMaxWidth().defaultMinSize(minHeight = 44.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Text(code?.let(LocalInfoStore::flag) ?: "🌍", fontSize = 20.sp)
                    Column(Modifier.weight(1f)) {
                        Text(pack.t("country.title"), fontSize = 12.sp, fontWeight = FontWeight.Bold, color = PsyColors.fgMute)
                        Text(
                            code?.let { country.name(it, pack.javaLocale) } ?: pack.t("country.choose"),
                            fontSize = 15.sp,
                            fontWeight = FontWeight.Black,
                            color = PsyColors.fg,
                        )
                    }
                    PhIcon("caret-right-bold", size = 14.dp, tint = PsyColors.fgMute)
                }
                Text(pack.t("country.hint"), fontSize = 12.sp, lineHeight = 16.sp, color = PsyColors.fgMute)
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

@Composable
private fun Ld50DetailSheet(card: SubstanceCard, onClose: () -> Unit) {
    val pack = LocalPack.current
    val hue = cardAccent(card)
    val name = formatSubstanceTitle(card.displayName)
    val margin = card.margin
    val marginText = buildString {
        append(
            if (margin == null) pack.t("card.marginUnknown")
            else pack.t(if (margin.atLeast) "card.marginAtLeast" else "card.marginLabel", "ratio" to pack.number(margin.ratio)),
        )
        margin?.compound?.let { append(" ($it)") }
        if (margin?.extrapolated == true) append(", ${pack.t("card.marginExtrapolated")}")
    }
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
    }
}

// -------------------------------------------------- 8. Combinations (all 29 partners)

@Composable
private fun CombinationsDetailSheet(card: SubstanceCard, onSelectCombo: (String) -> Unit, onClose: () -> Unit) {
    val pack = LocalPack.current
    val hue = cardAccent(card)
    val name = formatSubstanceTitle(card.displayName)
    val groups = remember(pack, card.key) { pack.comboGroups(card.key) }

    DetailSheetFrame(
        kicker = name,
        title = pack.t("substanceCard.combos"),
        accent = hue,
        footerMeta = name,
        onClose = onClose,
    ) {
        Column {
            groups.forEachIndexed { index, group ->
                ComboStatusRow(group, onSelectCombo)
                if (index < groups.size - 1) HorizontalDivider(color = PsyColors.fg.copy(alpha = 0.08f))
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
private fun HelpDetailSheet(card: SubstanceCard, onClose: () -> Unit) {
    val pack = LocalPack.current
    val country = LocalCountry.current
    val hue = cardAccent(card)
    val name = formatSubstanceTitle(card.displayName)
    val orgs = country.organisations(card.key)
    val countryName = country.code?.let { country.name(it, pack.javaLocale) } ?: ""

    DetailSheetFrame(
        kicker = if (countryName.isNotBlank()) "$name · $countryName" else name,
        title = pack.t("card.help"),
        accent = hue,
        footerMeta = countryName.ifBlank { name },
        onClose = onClose,
    ) {
        orgs.forEach { org ->
            CardTile { OrganisationRow(org, hue) }
        }
    }
}

// -------------------------------------------------- 11. Emergency / Calling for help

@Composable
private fun EmergencyDetailSheet(card: SubstanceCard, onClose: () -> Unit) {
    val pack = LocalPack.current
    val country = LocalCountry.current
    val dial = rememberDialer()
    val info = country.current
    val countryName = country.code?.let { country.name(it, pack.javaLocale) } ?: ""

    DetailSheetFrame(
        kicker = countryName.ifBlank { formatSubstanceTitle(card.displayName) },
        title = pack.t("card.policeQuestion"),
        accent = PsyColors.emergency,
        footerMeta = countryName.ifBlank { null },
        onClose = onClose,
    ) {
        info?.callingForHelp?.let {
            CardTile {
                Text(it, fontSize = 14.5.sp, lineHeight = 21.sp, color = PsyColors.fg)
            }
        }
        info?.emergency?.let { em ->
            CardTile {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Surface(
                        onClick = { dial(em.number) },
                        shape = CircleShape,
                        color = PsyColors.emergencyStrong,
                        contentColor = Color.White,
                    ) {
                        Row(Modifier.defaultMinSize(minHeight = 40.dp).padding(horizontal = 14.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            PhIcon("phone-call-fill", size = 15.dp)
                            Text(pack.t("card.call", "number" to em.number), fontSize = 13.5.sp, fontWeight = FontWeight.Black)
                        }
                    }
                    em.general?.takeIf { it != em.number }?.let { gen ->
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
                em.poison?.let { poison ->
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
                            em.poisonNote?.let { Text(it, fontSize = 12.sp, color = PsyColors.fgMute) }
                        }
                    }
                }
            }
        }
        Text(pack.t("card.legalDisclaimer"), fontSize = 12.sp, lineHeight = 16.sp, color = PsyColors.fgMute)
    }
}

// -------------------------------------------------- 12. Legal Details

@Composable
private fun LegalDetailSheet(card: SubstanceCard, onClose: () -> Unit) {
    val pack = LocalPack.current
    val country = LocalCountry.current
    val uri = LocalUriHandler.current
    val hue = cardAccent(card)
    val info = country.current
    val entry = info?.substances?.get(card.key)
    val countryName = country.code?.let { country.name(it, pack.javaLocale) } ?: ""
    val name = formatSubstanceTitle(card.displayName)

    DetailSheetFrame(
        kicker = if (countryName.isNotBlank()) "$name · $countryName" else name,
        title = pack.t("card.legal"),
        accent = hue,
        footerMeta = info?.asOf?.let { pack.t("card.legalAsOf", "date" to it) },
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
        Text(pack.t("card.legalDisclaimer"), fontSize = 12.sp, lineHeight = 16.sp, color = PsyColors.fgMute)
    }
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
            Modifier.defaultMinSize(minHeight = 40.dp).padding(horizontal = 12.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(5.dp),
        ) {
            Text(label, fontSize = 13.sp, fontWeight = FontWeight.Bold)
            PhIcon("arrow-up-right-bold", size = 13.dp, tint = PsyColors.safe)
        }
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
