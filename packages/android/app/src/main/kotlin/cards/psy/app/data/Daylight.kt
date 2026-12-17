package cards.psy.app.data

import androidx.compose.ui.graphics.Color
import java.util.TimeZone
import kotlin.math.PI
import kotlin.math.asin
import kotlin.math.atan2
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin

/**
 * Pure Kotlin port of `packages/web/src/lib/daylight.ts`, `timezone-location.ts`,
 * and solar altitude calculation (SunCalc / NOAA equations, zero GPS needed).
 */
data class GeoCoords(val latitude: Double, val longitude: Double)

enum class SunEventType { sunrise, sunset }

data class SunEvent(val type: SunEventType, val timeMs: Long)

object DaylightMath {
    private const val HORIZON_DEG = -0.833
    private const val MINUTE_MS = 60_000L
    private const val DAY_MS = 86_400_000.0
    private const val J1970 = 2440588.0
    private const val J2000 = 2451545.0
    private const val RAD = PI / 180.0
    private const val OBLIQUITY = RAD * 23.4397

    private val skyStops: List<Pair<Double, Triple<Int, Int, Int>>> = listOf(
        -18.0 to Triple(13, 17, 38),
        -12.0 to Triple(24, 28, 66),
        -7.0 to Triple(58, 45, 104),
        -3.0 to Triple(128, 62, 112),
        0.0 to Triple(186, 82, 78),
        4.0 to Triple(190, 112, 62),
        10.0 to Triple(98, 122, 150),
        22.0 to Triple(52, 112, 170),
    )

    private val tickStepsMs: List<Long> = listOf(
        1, 2, 5, 10, 15, 30, 60, 120, 180, 240, 360, 720, 1440,
    ).map { it * MINUTE_MS }

    /** Solar altitude in degrees at UTC timestamp [timeMs] for ([latitude], [longitude]). */
    fun solarAltitude(timeMs: Long, latitude: Double, longitude: Double): Double {
        val lw = RAD * -longitude
        val phi = RAD * latitude
        val d = (timeMs / DAY_MS) - 0.5 + J1970 - J2000

        // Solar mean anomaly & ecliptic longitude (SunCalc / Mourner equations).
        val m = RAD * (357.5291 + 0.98560028 * d)
        val c = RAD * (1.9148 * sin(m) + 0.02 * sin(2 * m) + 0.0003 * sin(3 * m))
        val p = RAD * 102.9372
        val l = m + c + p + PI

        val dec = asin(sin(0.0) * cos(OBLIQUITY) + cos(0.0) * sin(OBLIQUITY) * sin(l))
        val ra = atan2(sin(l) * cos(OBLIQUITY) - kotlin.math.tan(0.0) * sin(OBLIQUITY), cos(l))
        val sidereal = RAD * (280.16 + 360.9856235 * d) - lw
        val h = sidereal - ra

        return asin(sin(phi) * sin(dec) + cos(phi) * cos(dec) * cos(h)) / RAD
    }

    fun skyColor(altitudeDeg: Double): Color {
        val next = skyStops.indexOfFirst { altitudeDeg < it.first }
        if (next == 0) {
            val (r, g, b) = skyStops.first().second
            return Color(r, g, b)
        }
        if (next == -1) {
            val (r, g, b) = skyStops.last().second
            return Color(r, g, b)
        }
        val (fromAlt, fromRgb) = skyStops[next - 1]
        val (toAlt, toRgb) = skyStops[next]
        val share = (altitudeDeg - fromAlt) / (toAlt - fromAlt)
        val r = (fromRgb.first + (toRgb.first - fromRgb.first) * share).roundToInt().coerceIn(0, 255)
        val g = (fromRgb.second + (toRgb.second - fromRgb.second) * share).roundToInt().coerceIn(0, 255)
        val b = (fromRgb.third + (toRgb.third - fromRgb.third) * share).roundToInt().coerceIn(0, 255)
        return Color(r, g, b)
    }

    /** Normalized [0f..1f] gradient color stops across [startMs, endMs]. */
    fun skyGradientStops(startMs: Long, endMs: Long, altitude: (Long) -> Double): Array<Pair<Float, Color>> {
        val duration = max(1L, endMs - startMs)
        val steps = min(240, max(12, ceil(duration.toDouble() / (12 * MINUTE_MS)).toInt()))
        return Array(steps + 1) { i ->
            val share = i.toFloat() / steps
            val t = startMs + (duration * share).toLong()
            share to skyColor(altitude(t))
        }
    }

    /** Finds sunrise/sunset horizon crossings within [startMs, endMs] to the minute. */
    fun sunEvents(startMs: Long, endMs: Long, altitude: (Long) -> Double): List<SunEvent> {
        val step = 10 * MINUTE_MS
        fun above(time: Long) = altitude(time) > HORIZON_DEG
        val events = mutableListOf<SunEvent>()
        var from = startMs
        while (from < endMs) {
            var low = from
            var high = min(from + step, endMs)
            val wasAbove = above(low)
            if (above(high) != wasAbove) {
                while (high - low > 30_000L) {
                    val mid = (low + high) / 2L
                    if (above(mid) == wasAbove) low = mid else high = mid
                }
                events += SunEvent(if (wasAbove) SunEventType.sunset else SunEventType.sunrise, high)
            }
            from += step
        }
        return events
    }

    /** Round local clock times between [startMs] and [endMs], at most [maxTicks]. */
    fun clockTicks(startMs: Long, endMs: Long, offsetMs: Long, maxTicks: Int): List<Long> {
        val span = max(1L, endMs - startMs)
        val step = tickStepsMs.firstOrNull { span.toDouble() / it <= maxTicks } ?: tickStepsMs.last()
        val first = ceil((startMs + offsetMs).toDouble() / step).toLong() * step - offsetMs
        val result = mutableListOf<Long>()
        var t = first
        while (t <= endMs) {
            result += t
            t += step
        }
        return result
    }

    /** Looks up timezone coordinates from `timezone-coords.json`, falling back to UTC offset at 45°N. */
    fun resolveTimezoneCoords(timeZone: TimeZone, coordsMap: Map<String, List<Double>>, nowMs: Long = System.currentTimeMillis()): GeoCoords {
        val known = coordsMap[timeZone.id]
        if (known != null && known.size >= 2) {
            return GeoCoords(known[0], known[1])
        }
        val offsetHours = timeZone.getOffset(nowMs).toDouble() / 3_600_000.0
        return GeoCoords(45.0, (offsetHours * 15.0).coerceIn(-180.0, 180.0))
    }

    /** Human-friendly place name from an IANA timezone ID (e.g. "Europe/Zurich" -> "Zurich"). */
    fun placeName(timeZone: TimeZone): String =
        timeZone.id.substringAfterLast('/').replace('_', ' ')
}
