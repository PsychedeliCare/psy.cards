package cards.psy.app.ui.card

import android.icu.text.MeasureFormat
import android.icu.util.Measure
import android.icu.util.MeasureUnit
import android.text.format.DateFormat
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TimePicker
import androidx.compose.material3.TimePickerDialog
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.material3.rememberTimePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cards.psy.app.data.CardSource
import cards.psy.app.data.DaylightMath
import cards.psy.app.data.EffectCurveMath
import cards.psy.app.data.EffectPhase
import cards.psy.app.data.EffectTimelineData
import cards.psy.app.data.Neuroplasticity
import cards.psy.app.data.SubstanceCard
import cards.psy.app.data.SunEventType
import cards.psy.app.ui.LocalPack
import cards.psy.app.ui.components.CardTile
import cards.psy.app.ui.components.DashedDivider
import cards.psy.app.ui.components.LabelLayout
import cards.psy.app.ui.components.PhIcon
import cards.psy.app.ui.components.TileHeading
import cards.psy.app.ui.theme.PsyColors
import cards.psy.app.ui.theme.desaturate
import cards.psy.app.ui.theme.formatSubstanceTitle
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.TimeZone
import kotlin.math.abs
import kotlin.math.roundToInt

/**
 * Interactive "Effects over time" detail sheet (`timeline` modal):
 * 64-bar curve over GPS-free daylight sky gradient + sunrise/sunset markers +
 * live Now line + localized TimePicker + ±12h 5-min slider + phase clock times
 * + Neuroplasticity 28-day window & findings.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TimelineDetailSheet(card: SubstanceCard, onClose: () -> Unit) {
    val pack = LocalPack.current
    val context = LocalContext.current
    val timeline = remember(card.key, card.timing) { EffectCurveMath.buildTimeline(card.timing) }
    val rawHue = PsyColors.group(card.group)
    val hue = if (card.isUnreviewed) desaturate(rawHue, 0.36f) else rawHue
    val timeZone = remember { TimeZone.getDefault() }
    val coords = remember(pack, timeZone) { DaylightMath.resolveTimezoneCoords(timeZone, pack.timezoneCoords) }
    val place = remember(timeZone) { DaylightMath.placeName(timeZone) }
    val clockFormat = remember(context) { DateFormat.getTimeFormat(context) }
    val weekdayFormat = remember(pack.javaLocale) { SimpleDateFormat("EEE", pack.javaLocale) }
    val baseNowMs = remember { System.currentTimeMillis() }
    var offsetMinutes by remember(card.key) { mutableIntStateOf(0) }
    var pickingTime by remember { mutableStateOf(false) }

    val intakeMs = baseNowMs + offsetMinutes * 60_000L
    fun formatClockWithDay(timeMs: Long, refMs: Long = intakeMs): String {
        val c1 = Calendar.getInstance().apply { timeInMillis = refMs }
        val c2 = Calendar.getInstance().apply { timeInMillis = timeMs }
        val sameDay = c1.get(Calendar.YEAR) == c2.get(Calendar.YEAR) && c1.get(Calendar.DAY_OF_YEAR) == c2.get(Calendar.DAY_OF_YEAR)
        val time = clockFormat.format(Date(timeMs))
        return if (sameDay) time else "${weekdayFormat.format(Date(timeMs))} $time"
    }
    val spanMs = ((timeline?.spanHours ?: 4.0) * 3_600_000.0).toLong().coerceAtLeast(60_000L)
    val endMs = intakeMs + spanMs
    val tzOffsetMs = remember(timeZone, intakeMs) { timeZone.getOffset(intakeMs).toLong() }

    val altitudeFn: (Long) -> Double = remember(coords) {
        { t -> DaylightMath.solarAltitude(t, coords.latitude, coords.longitude) }
    }
    val skyStops = remember(intakeMs, endMs, coords) { DaylightMath.skyGradientStops(intakeMs, endMs, altitudeFn) }
    val sunEvents = remember(intakeMs, endMs, coords) { DaylightMath.sunEvents(intakeMs, endMs, altitudeFn) }
    val ticks = remember(intakeMs, endMs, tzOffsetMs) { DaylightMath.clockTicks(intakeMs, endMs, tzOffsetMs, 6) }

    DetailSheetFrame(
        kicker = formatSubstanceTitle(card.displayName),
        title = pack.t("card.effectsOverTime"),
        accent = hue,
        footerMeta = formatSubstanceTitle(card.displayName),
        onClose = onClose,
    ) {
        if (timeline != null) {
            // 1. Daylight + 64-bar curve plot
            TimelinePlotCard(
                timeline = timeline,
                hue = hue,
                intakeMs = intakeMs,
                endMs = endMs,
                nowMs = baseNowMs,
                skyStops = skyStops,
                sunEvents = sunEvents,
                ticks = ticks,
                formatClock = { clockFormat.format(Date(it)) },
            )

            // 2. Intake controls: time chip, Now reset, ±12h 5-min slider
            CardTile {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(pack.t("timeline.takenAt"), fontSize = 13.sp, fontWeight = FontWeight.Bold, color = PsyColors.fgMute)
                    Surface(
                        onClick = { pickingTime = true },
                        shape = CircleShape,
                        color = PsyColors.fg.copy(alpha = 0.1f),
                        contentColor = PsyColors.fg,
                        border = BorderStroke(1.dp, PsyColors.tileEdge),
                    ) {
                        Row(
                            Modifier.defaultMinSize(minHeight = 40.dp).padding(horizontal = 14.dp, vertical = 6.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            PhIcon("clock-fill", size = 14.dp, tint = hue)
                            Text(clockFormat.format(Date(intakeMs)), fontSize = 15.sp, fontWeight = FontWeight.Black)
                        }
                    }
                    if (offsetMinutes != 0) {
                        Text(formatOffsetMinutes(offsetMinutes), fontSize = 12.sp, fontWeight = FontWeight.Bold, color = hue)
                    }
                    Spacer(Modifier.weight(1f))
                    if (offsetMinutes != 0) {
                        Surface(
                            onClick = { offsetMinutes = 0 },
                            shape = CircleShape,
                            color = hue.copy(alpha = 0.2f),
                            contentColor = PsyColors.fg,
                        ) {
                            Text(
                                pack.t("timeline.now"),
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Black,
                                modifier = Modifier.defaultMinSize(minHeight = 36.dp).padding(horizontal = 12.dp, vertical = 8.dp),
                            )
                        }
                    }
                }
                Slider(
                    value = offsetMinutes.toFloat(),
                    onValueChange = { raw ->
                        val snapped = (raw / 5f).roundToInt() * 5
                        offsetMinutes = snapped.coerceIn(-720, 720)
                    },
                    valueRange = -720f..720f,
                    colors = SliderDefaults.colors(
                        thumbColor = hue,
                        activeTrackColor = hue,
                        inactiveTrackColor = PsyColors.fg.copy(alpha = 0.14f),
                    ),
                    modifier = Modifier.semantics { contentDescription = pack.t("timeline.shift") },
                )
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("−12 h", fontSize = 11.sp, color = PsyColors.fgMute)
                    Text(pack.t("timeline.now"), fontSize = 11.sp, fontWeight = FontWeight.Bold, color = PsyColors.fgMute)
                    Text("+12 h", fontSize = 11.sp, color = PsyColors.fgMute)
                }
            }

            // 3. Phase breakdown with live clock times
            PhaseBreakdownCard(card, timeline, hue, intakeMs) { ms -> formatClockWithDay(ms, intakeMs) }

            // Daylight & privacy notes
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(pack.t("timeline.daylight", "place" to place), fontSize = 12.sp, lineHeight = 16.sp, color = PsyColors.fgMute)
                Text(pack.t("timeline.estimate"), fontSize = 12.sp, lineHeight = 16.sp, color = PsyColors.fgMute)
                Text(pack.t("timeline.privacy"), fontSize = 12.sp, lineHeight = 16.sp, color = PsyColors.fgMute)
            }
        }

        // 4. Neuroplasticity section (when present)
        card.plasticity?.let { plasticity ->
            NeuroplasticitySection(plasticity, hue)
        }
    }

    if (pickingTime) {
        val cal = Calendar.getInstance().apply { timeInMillis = intakeMs }
        val pickerState = rememberTimePickerState(
            initialHour = cal.get(Calendar.HOUR_OF_DAY),
            initialMinute = cal.get(Calendar.MINUTE),
            is24Hour = DateFormat.is24HourFormat(context),
        )
        TimePickerDialog(
            onDismissRequest = { pickingTime = false },
            dismissButton = {
                TextButton(onClick = { pickingTime = false }) {
                    Text(pack.t("layout.close"))
                }
            },
            confirmButton = {
                TextButton(onClick = {
                    val chosen = Calendar.getInstance().apply {
                        timeInMillis = baseNowMs
                        set(Calendar.HOUR_OF_DAY, pickerState.hour)
                        set(Calendar.MINUTE, pickerState.minute)
                        set(Calendar.SECOND, 0)
                    }
                    var diffMin = ((chosen.timeInMillis - baseNowMs) / 60_000.0).roundToInt()
                    if (diffMin > 720) diffMin -= 1440
                    if (diffMin < -720) diffMin += 1440
                    offsetMinutes = diffMin.coerceIn(-720, 720)
                    pickingTime = false
                }) {
                    Text(pack.t("comboTable.pickerDone"))
                }
            },
            title = { Text(pack.t("timeline.takenAt")) },
        ) {
            TimePicker(state = pickerState)
        }
    }
}

@Composable
private fun TimelinePlotCard(
    timeline: EffectTimelineData,
    hue: Color,
    intakeMs: Long,
    endMs: Long,
    nowMs: Long,
    skyStops: Array<Pair<Float, Color>>,
    sunEvents: List<cards.psy.app.data.SunEvent>,
    ticks: List<Long>,
    formatClock: (Long) -> String,
) {
    val pack = LocalPack.current
    val measurer = rememberTextMeasurer()
    val density = LocalDensity.current
    val spanMs = (endMs - intakeMs).coerceAtLeast(1L).toDouble()
    val phaseLabelStyle = TextStyle(fontSize = 10.5.sp, fontWeight = FontWeight.ExtraBold, color = PsyColors.fg)
    val tickStyle = TextStyle(fontSize = 10.5.sp, fontWeight = FontWeight.SemiBold, color = PsyColors.fgMute, fontFeatureSettings = "tnum")

    fun phaseText(phase: EffectPhase): String {
        val base = when (phase) {
            EffectPhase.onset -> pack.t("card.phaseOnset")
            EffectPhase.peak -> pack.t("card.phasePeak")
            EffectPhase.comedown -> pack.t("card.phaseComedown")
            EffectPhase.after -> pack.t("card.phaseAfter")
        }
        return if (timeline.continues && phase == EffectPhase.after) "$base →" else base
    }

    Column(
        Modifier
            .fillMaxWidth()
            .semantics { contentDescription = pack.t("timeline.chartLabel") },
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        BoxWithConstraints(
            Modifier
                .fillMaxWidth()
                .height(176.dp)
                .clip(RoundedCornerShape(16.dp))
                .border(1.dp, PsyColors.tileEdge, RoundedCornerShape(16.dp)),
        ) {
            val widthPx = constraints.maxWidth.toFloat().coerceAtLeast(1f)
            fun pct(px: Float) = (px / widthPx * 100.0)
            val labelPlacement = LabelLayout.spread(
                timeline.phases.map { phase ->
                    val txt = phaseText(phase.phase)
                    val w = measurer.measure(txt, phaseLabelStyle).size.width + with(density) { 4.dp.toPx() }
                    val prio = when (phase.phase) {
                        EffectPhase.peak -> 3
                        EffectPhase.after -> 2
                        else -> 1
                    }
                    LabelLayout.Box((phase.startPct + phase.endPct) / 2.0, pct(w), prio)
                },
                gap = pct(with(density) { 6.dp.toPx() }),
            )

            // Daylight sky gradient + vertical phase dividers + 64-bar curve + Now line
            Canvas(Modifier.fillMaxSize()) {
                drawRect(Brush.horizontalGradient(colorStops = skyStops))
                // Soft vignette so bars pop against bright day skies
                drawRect(
                    Brush.verticalGradient(
                        0f to Color.Black.copy(alpha = 0.24f),
                        0.45f to Color.Black.copy(alpha = 0.08f),
                        1f to Color.Black.copy(alpha = 0.36f),
                    ),
                )

                // Phase divider lines
                val dash = PathEffect.dashPathEffect(floatArrayOf(4.dp.toPx(), 4.dp.toPx()))
                timeline.phases.drop(1).forEach { phase ->
                    val x = (phase.startPct / 100.0 * size.width).toFloat()
                    drawLine(Color.White.copy(alpha = 0.22f), Offset(x, 0f), Offset(x, size.height), 1.dp.toPx(), pathEffect = dash)
                }

                // 64 rounded intensity bars
                val barTop = 36.dp.toPx()
                val barBottom = size.height - 10.dp.toPx()
                val barMaxH = (barBottom - barTop).coerceAtLeast(12f)
                val count = timeline.bars.size
                val gap = 1.5.dp.toPx()
                val barW = ((size.width - 12.dp.toPx() - gap * (count - 1)) / count).coerceAtLeast(1.5.dp.toPx())
                val startX = 6.dp.toPx()
                val cr = CornerRadius(barW / 2f)
                timeline.bars.forEachIndexed { idx, bar ->
                    val h = (barMaxH * bar.height).coerceAtLeast(4.dp.toPx())
                    val x = startX + idx * (barW + gap)
                    val color = when (bar.phase) {
                        EffectPhase.after -> Color.White.copy(alpha = 0.35f)
                        EffectPhase.peak -> hue
                        else -> hue.copy(alpha = 0.82f)
                    }
                    drawRoundRect(color, Offset(x, barBottom - h), Size(barW, h), cr)
                }

                // Live "Now" vertical indicator
                if (nowMs in intakeMs..endMs) {
                    val nowX = (((nowMs - intakeMs) / spanMs) * size.width).toFloat()
                    drawLine(Color.White, Offset(nowX, 0f), Offset(nowX, size.height), 1.8.dp.toPx())
                }
            }

            // Phase labels along top
            Box(Modifier.fillMaxWidth().padding(top = 8.dp)) {
                PlacedRow(labelPlacement.map { it.x }) {
                    labelPlacement.forEach { placed ->
                        Text(phaseText(timeline.phases[placed.index].phase), style = phaseLabelStyle, maxLines = 1)
                    }
                }
            }

            // Sunrise / sunset markers (clamped on both left and right edges)
            sunEvents.forEach { ev ->
                val frac = ((ev.timeMs - intakeMs) / spanMs).toFloat().coerceIn(0.05f, 0.95f)
                val xDp = with(density) { (widthPx * frac).toDp() }
                val maxX = (maxWidth - 88.dp).coerceAtLeast(4.dp)
                Row(
                    Modifier
                        .offset(x = (xDp - 36.dp).coerceIn(4.dp, maxX), y = 24.dp)
                        .background(Color.Black.copy(alpha = 0.45f), CircleShape)
                        .padding(horizontal = 6.dp, vertical = 2.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(3.dp),
                ) {
                    PhIcon(
                        "sun-horizon-fill",
                        size = 11.dp,
                        tint = if (ev.type == SunEventType.sunrise) Color(0xFFFDE047) else Color(0xFFFB923C),
                    )
                    Text(
                        pack.t(if (ev.type == SunEventType.sunrise) "timeline.sunrise" else "timeline.sunset"),
                        fontSize = 9.5.sp,
                        fontWeight = FontWeight.Bold,
                        color = PsyColors.fg,
                        maxLines = 1,
                    )
                }
            }

            // "Now" pill badge (clamped on both left and right edges)
            if (nowMs in intakeMs..endMs) {
                val frac = ((nowMs - intakeMs) / spanMs).toFloat().coerceIn(0.04f, 0.96f)
                val xDp = with(density) { (widthPx * frac).toDp() }
                val maxNowX = (maxWidth - 52.dp).coerceAtLeast(4.dp)
                Text(
                    pack.t("timeline.now"),
                    fontSize = 9.5.sp,
                    fontWeight = FontWeight.Black,
                    color = PsyColors.ink,
                    modifier = Modifier
                        .align(Alignment.BottomStart)
                        .offset(x = (xDp - 20.dp).coerceIn(4.dp, maxNowX), y = (-6).dp)
                        .background(Color.White, CircleShape)
                        .padding(horizontal = 6.dp, vertical = 1.dp),
                )
            }
        }

        // Adaptive clock ticks row
        if (ticks.isNotEmpty()) {
            BoxWithConstraints(Modifier.fillMaxWidth()) {
                val widthPx = constraints.maxWidth.toFloat().coerceAtLeast(1f)
                fun pct(px: Float) = (px / widthPx * 100.0)
                val labels = ticks.map { formatClock(it) }
                val placed = LabelLayout.spread(
                    ticks.mapIndexed { idx, t ->
                        val pos = ((t - intakeMs) / spanMs) * 100.0
                        val w = measurer.measure(labels[idx], tickStyle).size.width + with(density) { 4.dp.toPx() }
                        LabelLayout.Box(pos, pct(w), 1)
                    },
                    gap = pct(with(density) { 8.dp.toPx() }),
                )
                PlacedRow(placed.map { it.x }) {
                    placed.forEach { p ->
                        Text(labels[p.index], style = tickStyle, maxLines = 1)
                    }
                }
            }
        }
    }
}

@Composable
private fun PhaseBreakdownCard(
    card: SubstanceCard,
    timeline: EffectTimelineData,
    hue: Color,
    intakeMs: Long,
    formatClock: (Long) -> String,
) {
    val pack = LocalPack.current
    fun addHours(h: Double) = formatClock(intakeMs + (h * 3_600_000.0).toLong())

    data class PhaseRow(val label: String, val durationText: String, val clockText: String, val dotColor: Color)

    val rows = buildList {
        card.timing.duration?.let { dur ->
            val fmt = EffectCurveMath.formatTimingRange(dur, pack.javaLocale)
            add(
                PhaseRow(
                    label = pack.t("timeline.total"),
                    durationText = "${fmt.value} ${fmt.unit}",
                    clockText = pack.t("timeline.totalClock", "from" to addHours(timeline.end.min), "to" to addHours(timeline.end.max)),
                    dotColor = PsyColors.fg,
                ),
            )
        }
        if (card.timing.onset != null && timeline.onset != null) {
            val fmt = EffectCurveMath.formatTimingRange(card.timing.onset, pack.javaLocale)
            add(
                PhaseRow(
                    label = pack.t("card.phaseOnset"),
                    durationText = "${fmt.value} ${fmt.unit}",
                    clockText = pack.t("timeline.onsetClock", "from" to addHours(timeline.onset.min), "to" to addHours(timeline.onset.max)),
                    dotColor = PsyColors.phaseColor(EffectPhase.onset, hue),
                ),
            )
        }
        val peakFmt = EffectCurveMath.formatApproxHours(timeline.peakEnd - timeline.peakStart, pack.javaLocale)
        add(
            PhaseRow(
                label = pack.t("card.phasePeak"),
                durationText = "≈ ${peakFmt.value} ${peakFmt.unit}",
                clockText = pack.t("timeline.spanClock", "from" to addHours(timeline.peakStart), "to" to addHours(timeline.peakEnd)),
                dotColor = PsyColors.phaseColor(EffectPhase.peak, hue),
            ),
        )
        val comedownFmt = EffectCurveMath.formatApproxHours(timeline.end.avg - timeline.peakEnd, pack.javaLocale)
        add(
            PhaseRow(
                label = pack.t("card.phaseComedown"),
                durationText = "≈ ${comedownFmt.value} ${comedownFmt.unit}",
                clockText = pack.t("timeline.spanClock", "from" to addHours(timeline.peakEnd), "to" to addHours(timeline.end.avg)),
                dotColor = PsyColors.phaseColor(EffectPhase.comedown, hue),
            ),
        )
        if (card.timing.after != null && timeline.afterEnd != null) {
            val fmt = EffectCurveMath.formatTimingRange(card.timing.after, pack.javaLocale)
            add(
                PhaseRow(
                    label = pack.t("card.phaseAfter"),
                    durationText = "${fmt.value} ${fmt.unit}",
                    clockText = pack.t("timeline.afterClock", "to" to addHours(timeline.afterEnd)),
                    dotColor = PsyColors.phaseColor(EffectPhase.after, hue),
                ),
            )
        }
    }

    CardTile {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            rows.forEachIndexed { idx, row ->
                if (idx > 0) DashedDivider()
                Row(
                    Modifier.fillMaxWidth().semantics(mergeDescendants = true) {},
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Box(Modifier.size(8.dp).background(row.dotColor, CircleShape))
                    Text(
                        row.label.replaceFirstChar { it.uppercase() },
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Bold,
                        color = PsyColors.fg,
                        modifier = Modifier.width(92.dp),
                    )
                    Text(row.durationText, fontSize = 13.sp, fontWeight = FontWeight.Black, color = PsyColors.fg)
                    Spacer(Modifier.weight(1f))
                    Text(row.clockText, fontSize = 12.sp, color = PsyColors.fgMute, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
        }
    }
}

@Composable
private fun NeuroplasticitySection(plasticity: Neuroplasticity, hue: Color) {
    val pack = LocalPack.current
    val uri = LocalUriHandler.current
    val window = plasticity.window
    val scaleDays = 28.0

    val measureFormat = remember(pack.javaLocale) {
        MeasureFormat.getInstance(pack.javaLocale, MeasureFormat.FormatWidth.WIDE)
    }

    fun formatDays(days: Double): String {
        return if (days < 7.0) {
            val hours = (days * 24.0).roundToInt()
            measureFormat.format(Measure(hours, MeasureUnit.HOUR))
        } else {
            val weeks = days / 7.0
            val amount: Number = if (weeks % 1.0 == 0.0) weeks.toInt() else weeks
            measureFormat.format(Measure(amount, MeasureUnit.WEEK))
        }
    }

    val leadText = when {
        window != null && window.closedByDays != null -> pack.t(
            "timeline.plasticityWindow",
            "open" to formatDays(window.openDays),
            "closed" to formatDays(window.closedByDays),
            "species" to pack.t("timeline.speciesInline.${window.species}"),
        )
        window != null -> pack.t(
            "timeline.plasticityMeasured",
            "open" to formatDays(window.openDays),
            "species" to pack.t("timeline.speciesInline.${window.species}"),
        )
        else -> pack.t("timeline.plasticityOpenEnded", "species" to pack.t("timeline.speciesInline.mouse"))
    }

    CardTile {
        TileHeading("brain-fill", pack.t("timeline.plasticity"), iconColor = hue)
        Text(leadText, fontSize = 13.5.sp, lineHeight = 18.sp, fontWeight = FontWeight.SemiBold, color = PsyColors.fg)

        if (window != null) {
            // 4-week (28-day) animal scale bar
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Box(
                    Modifier
                        .fillMaxWidth()
                        .height(10.dp)
                        .clip(CircleShape)
                        .background(PsyColors.fg.copy(alpha = 0.08f)),
                ) {
                    val openFrac = (window.openDays / scaleDays).toFloat().coerceIn(0.06f, 1f)
                    val closedFrac = window.closedByDays?.let { (it / scaleDays).toFloat().coerceIn(openFrac, 1f) }
                    if (closedFrac != null) {
                        Box(
                            Modifier
                                .fillMaxWidth(closedFrac)
                                .height(10.dp)
                                .background(hue.copy(alpha = 0.28f), CircleShape),
                        )
                    }
                    Box(
                        Modifier
                            .fillMaxWidth(openFrac)
                            .height(10.dp)
                            .background(hue, CircleShape),
                    )
                }
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("0", fontSize = 10.sp, color = PsyColors.fgMute)
                    Text(measureFormat.format(Measure(1, MeasureUnit.WEEK)), fontSize = 10.sp, color = PsyColors.fgMute)
                    Text("2", fontSize = 10.sp, color = PsyColors.fgMute)
                    Text("3", fontSize = 10.sp, color = PsyColors.fgMute)
                    Text(measureFormat.format(Measure(4, MeasureUnit.WEEK)), fontSize = 10.sp, color = PsyColors.fgMute)
                }
            }
        }

        if (plasticity.findings.isNotEmpty()) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                plasticity.findings.forEach { finding ->
                    Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text(
                                pack.t("timeline.species.${finding.species}"),
                                fontSize = 10.5.sp,
                                fontWeight = FontWeight.Bold,
                                color = PsyColors.fg,
                                modifier = Modifier
                                    .background(PsyColors.fg.copy(alpha = 0.09f), CircleShape)
                                    .padding(horizontal = 7.dp, vertical = 2.dp),
                            )
                            finding.source?.let { src ->
                                val short = shortCitation(src)
                                Text(
                                    short,
                                    fontSize = 11.sp,
                                    color = if (src.url != null) PsyColors.safe else PsyColors.fgMute,
                                    textDecoration = if (src.url != null) TextDecoration.Underline else null,
                                    modifier = if (src.url != null) {
                                        Modifier.minimumInteractiveComponentSize().clickable(role = Role.Button) { uri.openUri(src.url) }
                                    } else {
                                        Modifier
                                    },
                                )
                            }
                        }
                        Text(finding.text, fontSize = 12.5.sp, lineHeight = 17.sp, color = PsyColors.inkSoft)
                    }
                }
            }
        }

        DashedDivider()
        Text(pack.t("timeline.plasticityCaveat"), fontSize = 12.sp, lineHeight = 16.sp, color = PsyColors.fgMute)
        plasticity.review?.let { rev ->
            Row(
                Modifier
                    .clip(RoundedCornerShape(8.dp))
                    .clickable(enabled = rev.url != null, role = Role.Button) { rev.url?.let(uri::openUri) }
                    .defaultMinSize(minHeight = 48.dp)
                    .padding(vertical = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(5.dp),
            ) {
                Text("${pack.t("timeline.plasticityReview")}: ${shortCitation(rev)}", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = PsyColors.safe)
                if (rev.url != null) PhIcon("arrow-up-right-bold", size = 11.dp, tint = PsyColors.safe)
            }
        }
    }
}

private fun shortCitation(source: CardSource): String {
    val firstAuthor = source.author.substringBefore(',').substringBefore(' ').ifBlank { source.author }
    val year = Regex("""\b(19|20)\d{2}\b""").find(source.publication ?: source.title)?.value
    return if (year != null) "$firstAuthor et al., $year" else firstAuthor
}

private fun formatOffsetMinutes(minutes: Int): String {
    val sign = if (minutes > 0) "+" else "−"
    val absMin = abs(minutes)
    val h = absMin / 60
    val m = absMin % 60
    return when {
        h > 0 && m > 0 -> "$sign${h}h ${m}m"
        h > 0 -> "$sign${h}h"
        else -> "$sign${m}m"
    }
}
