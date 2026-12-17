package cards.psy.app.data

import java.text.NumberFormat
import java.util.Locale
import kotlin.math.PI
import kotlin.math.max
import kotlin.math.min
import kotlin.math.round
import kotlin.math.sin

/**
 * Port of `packages/web/src/lib/effect-curve.ts` and `lib/format-timing.ts`.
 * Produces both the compact card sparkline (26 main + 6 compressed after bars)
 * and the real-time 64-bar expanded timeline.
 */
enum class EffectPhase { onset, peak, comedown, after }

data class HourRange(val min: Double, val max: Double) {
    val avg: Double get() = (min + max) / 2.0
}

data class CurveBar(val phase: EffectPhase, val height: Float)

data class PhaseSpan(val phase: EffectPhase, val startPct: Double, val endPct: Double)

data class EffectCurveData(
    val bars: List<CurveBar>,
    val phases: List<PhaseSpan>,
)

data class EffectTimelineData(
    val bars: List<CurveBar>,
    val phases: List<PhaseSpan>,
    val spanHours: Double,
    val continues: Boolean,
    val onset: HourRange?,
    val end: HourRange,
    val peakStart: Double,
    val peakEnd: Double,
    val afterEnd: Double?,
)

data class TimingText(val value: String, val unit: String)

object EffectCurveMath {
    const val MAIN_BARS = 26
    const val AFTER_BARS = 6
    const val TIMELINE_BARS = 64
    private const val AFTER_SHARE = 0.8

    private val numberRegex = Regex("""\d+(?:\.\d+)?""")

    private fun unitHours(unit: String): Double = when (unit.lowercase(Locale.ROOT)) {
        "seconds", "second", "sec", "s" -> 1.0 / 3600.0
        "minutes", "minute", "min" -> 1.0 / 60.0
        "days", "day", "d" -> 24.0
        else -> 1.0
    }

    fun rangeHours(input: TimingValue?): HourRange? {
        if (input == null) return null
        val numbers = numberRegex.findAll(input.value).map { it.value.toDouble() }.toList()
        if (numbers.isEmpty()) return null
        val scale = unitHours(input.unit)
        val lo = numbers[0] * scale
        val hi = (numbers.getOrElse(1) { numbers[0] }) * scale
        return HourRange(min(lo, hi), max(lo, hi))
    }

    private fun smooth(x: Double): Double {
        val c = x.coerceIn(0.0, 1.0)
        return c * c * (3.0 - 2.0 * c)
    }

    private data class Model(
        val duration: HourRange,
        val onset: Double,
        val peakEnd: Double,
        val end: Double,
        val after: HourRange?,
    ) {
        fun intensity(t: Double): Double = when {
            onset > 0.0 && t < onset -> 0.12 + 0.88 * smooth(t / onset)
            t < peakEnd -> {
                val denom = max(1e-6, peakEnd - onset)
                1.0 - 0.06 * sin(((t - onset) / denom) * PI)
            }
            else -> {
                val denom = max(1e-6, end - peakEnd)
                0.2 + 0.8 * (1.0 - smooth((t - peakEnd) / denom))
            }
        }

        fun phaseAt(t: Double): EffectPhase = when {
            t < onset -> EffectPhase.onset
            t < peakEnd -> EffectPhase.peak
            t < end -> EffectPhase.comedown
            else -> EffectPhase.after
        }
    }

    private fun buildModel(timing: CardTiming): Model? {
        val duration = rangeHours(timing.duration) ?: return null
        val end = duration.avg
        if (end <= 0.0) return null
        val onset = min(rangeHours(timing.onset)?.avg ?: 0.0, end * 0.4)
        val peakEnd = onset + (end - onset) * 0.45
        return Model(duration, onset, peakEnd, end, rangeHours(timing.after))
    }

    fun buildCardCurve(timing: CardTiming): EffectCurveData? {
        val model = buildModel(timing) ?: return null
        val afterBars = if ((model.after?.avg ?: 0.0) > 0.0) AFTER_BARS else 0
        val total = MAIN_BARS + afterBars
        val bars = ArrayList<CurveBar>(total)
        for (i in 0 until MAIN_BARS) {
            val t = ((i + 0.5) / MAIN_BARS) * model.end
            bars += CurveBar(model.phaseAt(t), max(0.1, model.intensity(t)).toFloat())
        }
        for (i in 0 until afterBars) {
            bars += CurveBar(EffectPhase.after, (0.17 * (1.0 - ((i + 0.5) / afterBars) * 0.6)).toFloat())
        }
        val mainPct = (MAIN_BARS.toDouble() / total) * 100.0
        fun at(hours: Double) = (hours / model.end) * mainPct
        val rawPhases = buildList {
            add(PhaseSpan(EffectPhase.onset, 0.0, at(model.onset)))
            add(PhaseSpan(EffectPhase.peak, at(model.onset), at(model.peakEnd)))
            add(PhaseSpan(EffectPhase.comedown, at(model.peakEnd), mainPct))
            if (afterBars > 0) add(PhaseSpan(EffectPhase.after, mainPct, 100.0))
        }.filter { it.endPct - it.startPct > 0.5 }
        return EffectCurveData(bars, rawPhases)
    }

    fun buildTimeline(timing: CardTiming): EffectTimelineData? {
        val model = buildModel(timing) ?: return null
        val afterMax = model.after?.max ?: 0.0
        val span = max(model.duration.max, model.end + min(afterMax, model.end * AFTER_SHARE))
        val tail = max(1e-6, max(span, model.end + afterMax) - model.end)

        val bars = ArrayList<CurveBar>(TIMELINE_BARS)
        for (i in 0 until TIMELINE_BARS) {
            val t = ((i + 0.5) / TIMELINE_BARS) * span
            val h = if (t < model.end) model.intensity(t) else 0.2 - 0.14 * ((t - model.end) / tail)
            bars += CurveBar(model.phaseAt(t), h.coerceIn(0.04, 1.0).toFloat())
        }
        fun at(hours: Double) = (hours / span) * 100.0
        val phases = listOf(
            PhaseSpan(EffectPhase.onset, 0.0, at(model.onset)),
            PhaseSpan(EffectPhase.peak, at(model.onset), at(model.peakEnd)),
            PhaseSpan(EffectPhase.comedown, at(model.peakEnd), at(model.end)),
            PhaseSpan(EffectPhase.after, at(model.end), 100.0),
        ).filter { it.endPct - it.startPct > 0.5 }

        return EffectTimelineData(
            bars = bars,
            phases = phases,
            spanHours = span,
            continues = model.end + afterMax > span + 1e-6,
            onset = rangeHours(timing.onset),
            end = model.duration,
            peakStart = model.onset,
            peakEnd = model.peakEnd,
            afterEnd = model.after?.let { model.duration.max + it.max },
        )
    }

    fun unitLabel(unit: String): String = when (unit) {
        "seconds" -> "s"
        "minutes" -> "min"
        "hours" -> "h"
        "days" -> "d"
        else -> unit
    }

    private fun formatNumber(value: Double, locale: Locale): String =
        NumberFormat.getNumberInstance(locale).apply {
            minimumFractionDigits = 0
            maximumFractionDigits = 1
        }.format(value)

    /** Matches web `formatTimingRange`: converts whole/half-hour minutes to hours. */
    fun formatTimingRange(input: TimingValue, locale: Locale): TimingText {
        var numbers = numberRegex.findAll(input.value).take(2).map { it.value.toDouble() }.toList()
        var unit = input.unit
        if (numbers.isEmpty()) return TimingText(input.value, unitLabel(unit))
        if (unit == "minutes" && numbers.all { it >= 60.0 && it % 30.0 == 0.0 }) {
            numbers = numbers.map { it / 60.0 }
            unit = "hours"
        }
        return TimingText(numbers.joinToString("–") { formatNumber(it, locale) }, unitLabel(unit))
    }

    /** Matches web `formatApproxHours`. */
    fun formatApproxHours(hours: Double, locale: Locale): TimingText {
        val minutes = hours * 60.0
        return when {
            minutes < 1.0 -> TimingText(formatNumber(max(1.0, round(minutes * 6.0)) * 10.0, locale), "s")
            minutes < 10.0 -> TimingText(formatNumber(round(minutes), locale), "min")
            minutes < 55.0 -> TimingText(formatNumber(round(minutes / 5.0) * 5.0, locale), "min")
            else -> TimingText(formatNumber(round(hours * 2.0) / 2.0, locale), "h")
        }
    }
}
