package cards.psy.app

import cards.psy.app.data.CardTiming
import cards.psy.app.data.DaylightMath
import cards.psy.app.data.EffectCurveMath
import cards.psy.app.data.SunEventType
import cards.psy.app.data.TimingValue
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar
import java.util.Locale
import java.util.TimeZone

class EffectCurveDaylightTest {
    @Test fun cardCurveProduces26Plus6Bars() {
        val timing = CardTiming(
            onset = TimingValue("20-70", "minutes"),
            duration = TimingValue("3-5", "hours"),
            after = TimingValue("1-72", "hours"),
        )
        val curve = EffectCurveMath.buildCardCurve(timing)
        assertNotNull(curve)
        assertEquals(EffectCurveMath.MAIN_BARS + EffectCurveMath.AFTER_BARS, curve!!.bars.size)
        assertTrue(curve.phases.isNotEmpty())
    }

    @Test fun timelineProduces64BarsAndContinuesFlag() {
        val timing = CardTiming(
            onset = TimingValue("20-70", "minutes"),
            duration = TimingValue("3-5", "hours"),
            after = TimingValue("1-72", "hours"),
        )
        val tl = EffectCurveMath.buildTimeline(timing)!!
        assertEquals(EffectCurveMath.TIMELINE_BARS, tl.bars.size)
        assertTrue(tl.continues)
        assertTrue(tl.spanHours > 5.0)
    }

    @Test fun formatTimingRangeConvertsWholeHalfHours() {
        val converted = EffectCurveMath.formatTimingRange(TimingValue("60-120", "minutes"), Locale.US)
        assertEquals("1–2", converted.value)
        assertEquals("h", converted.unit)

        val approx = EffectCurveMath.formatApproxHours(1.4, Locale.US)
        assertEquals("1.5", approx.value)
        assertEquals("h", approx.unit)
    }

    @Test fun solarAltitudeAndSunEventsMatchDayAndNight() {
        // Zurich (47.37°N, 8.54°E) around summer solstice noon vs midnight UTC
        val noonUtc = Calendar.getInstance(TimeZone.getTimeZone("UTC")).apply {
            set(2026, Calendar.JUNE, 21, 11, 30, 0)
        }.timeInMillis
        val midnightUtc = Calendar.getInstance(TimeZone.getTimeZone("UTC")).apply {
            set(2026, Calendar.JUNE, 21, 0, 0, 0)
        }.timeInMillis
        val altNoon = DaylightMath.solarAltitude(noonUtc, 47.37, 8.54)
        val altNight = DaylightMath.solarAltitude(midnightUtc, 47.37, 8.54)
        assertTrue("Noon altitude should be high ($altNoon)", altNoon > 50.0)
        assertTrue("Midnight altitude should be negative ($altNight)", altNight < -10.0)

        val events = DaylightMath.sunEvents(midnightUtc, midnightUtc + 24 * 3_600_000L) { t ->
            DaylightMath.solarAltitude(t, 47.37, 8.54)
        }
        assertEquals(2, events.size)
        assertEquals(SunEventType.sunrise, events[0].type)
        assertEquals(SunEventType.sunset, events[1].type)
    }

    @Test fun timezoneCoordsAndClockTicksWork() {
        val pack = loadTestPack()
        val zurich = TimeZone.getTimeZone("Europe/Zurich")
        val coords = DaylightMath.resolveTimezoneCoords(zurich, pack.timezoneCoords)
        assertTrue(coords.latitude in 46.0..48.5)
        assertTrue(coords.longitude in 7.0..10.0)
        assertEquals("Zurich", DaylightMath.placeName(zurich))

        val start = 1_700_000_000_000L
        val ticks = DaylightMath.clockTicks(start, start + 6 * 3_600_000L, 0L, 6)
        assertTrue(ticks.size in 2..7)
    }
}
