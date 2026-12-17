import Foundation
import SwiftUI

/// Pure Swift port of `packages/web/src/lib/daylight.ts` and
/// `packages/web/src/lib/timezone-location.ts` with NOAA/SunCalc solar altitude
/// so the Timeline modal renders sunrise, sunset, and daylight sky gradients
/// without requiring CoreLocation permissions.
struct SunEvent: Equatable, Identifiable, Sendable {
    enum Kind: String, Sendable {
        case sunrise
        case sunset
    }

    var kind: Kind
    var date: Date

    var id: String { "\(kind.rawValue)-\(Int(date.timeIntervalSince1970))" }
}

struct GeoCoordinate: Equatable, Sendable {
    var latitude: Double
    var longitude: Double
}

enum DaylightMath {
    /// Horizon crossing including atmospheric refraction (degrees).
    static let horizonDegrees = -0.833

    /// Sky RGB stops from deep astronomical night (−18°) to full day (+22°).
    /// Dark enough across the range that white labels remain legible.
    static let skyStops: [(altitude: Double, r: Double, g: Double, b: Double)] = [
        (-18, 13, 17, 38),
        (-12, 24, 28, 66),
        (-7, 58, 45, 104),
        (-3, 128, 62, 112),
        (0, 186, 82, 78),
        (4, 190, 112, 62),
        (10, 98, 122, 150),
        (22, 52, 112, 170),
    ]

    /// Solar altitude in degrees above the horizon at `date` for `coordinate` (SunCalc/NOAA).
    static func solarAltitude(at date: Date, coordinate: GeoCoordinate) -> Double {
        let rad = Double.pi / 180.0
        // Days since J2000.0 (2000-01-01T12:00:00Z = 946728000s = 10957.5 days after epoch).
        let d = date.timeIntervalSince1970 / 86400.0 - 10957.5
        let meanAnomaly = rad * (357.5291 + 0.98560028 * d)
        let center = rad * (1.9148 * sin(meanAnomaly) + 0.02 * sin(2 * meanAnomaly) + 0.0003 * sin(3 * meanAnomaly))
        let perihelion = rad * 102.9372
        let eclipticLongitude = meanAnomaly + center + perihelion + .pi
        let obliquity = rad * 23.4397

        let declination = asin(sin(obliquity) * sin(eclipticLongitude))
        let rightAscension = atan2(sin(eclipticLongitude) * cos(obliquity), cos(eclipticLongitude))

        let lw = rad * (-coordinate.longitude)
        let sidereal = rad * (280.16 + 360.9856235 * d) - lw
        let hourAngle = sidereal - rightAscension
        let phi = rad * coordinate.latitude

        let altitudeRad = asin(sin(phi) * sin(declination) + cos(phi) * cos(declination) * cos(hourAngle))
        return altitudeRad / rad
    }

    static func skyColor(altitude: Double) -> Color {
        let rgb = skyRGB(altitude: altitude)
        return Color(.sRGB, red: rgb.r / 255.0, green: rgb.g / 255.0, blue: rgb.b / 255.0)
    }

    static func skyRGB(altitude: Double) -> (r: Double, g: Double, b: Double) {
        if let first = skyStops.first, altitude <= first.altitude {
            return (first.r, first.g, first.b)
        }
        for i in 1..<skyStops.count {
            let upper = skyStops[i]
            if altitude < upper.altitude {
                let lower = skyStops[i - 1]
                let share = (altitude - lower.altitude) / (upper.altitude - lower.altitude)
                return (
                    (lower.r + (upper.r - lower.r) * share).rounded(),
                    (lower.g + (upper.g - lower.g) * share).rounded(),
                    (lower.b + (upper.b - lower.b) * share).rounded()
                )
            }
        }
        let last = skyStops[skyStops.count - 1]
        return (last.r, last.g, last.b)
    }

    static func skyGradient(start: Date, end: Date, coordinate: GeoCoordinate) -> Gradient {
        let span = max(end.timeIntervalSince(start), 60)
        let steps = min(160, max(12, Int(ceil(span / (12 * 60)))))
        let stops: [Gradient.Stop] = (0...steps).map { i in
            let share = Double(i) / Double(steps)
            let time = start.addingTimeInterval(span * share)
            let alt = solarAltitude(at: time, coordinate: coordinate)
            return Gradient.Stop(color: skyColor(altitude: alt), location: share)
        }
        return Gradient(stops: stops)
    }

    /// Finds every sunrise and sunset crossing between `start` and `end` (to ~30s precision).
    static func sunEvents(start: Date, end: Date, coordinate: GeoCoordinate) -> [SunEvent] {
        let step: TimeInterval = 10 * 60
        let startTs = start.timeIntervalSince1970
        let endTs = end.timeIntervalSince1970
        guard endTs > startTs else { return [] }

        func isAbove(_ ts: TimeInterval) -> Bool {
            solarAltitude(at: Date(timeIntervalSince1970: ts), coordinate: coordinate) > horizonDegrees
        }

        var events: [SunEvent] = []
        var from = startTs
        while from < endTs {
            var low = from
            var high = min(from + step, endTs)
            let wasAbove = isAbove(low)
            if isAbove(high) != wasAbove {
                while high - low > 30 {
                    let mid = (low + high) / 2
                    if isAbove(mid) == wasAbove {
                        low = mid
                    } else {
                        high = mid
                    }
                }
                events.append(SunEvent(
                    kind: wasAbove ? .sunset : .sunrise,
                    date: Date(timeIntervalSince1970: high)
                ))
            }
            from += step
        }
        return events
    }

    private static let tickStepsSeconds: [TimeInterval] =
        [1, 2, 5, 10, 15, 30, 60, 120, 180, 240, 360, 720, 1440].map { Double($0) * 60 }

    /// Round local clock times between `start` and `end`, at most `maxCount`.
    static func clockTicks(start: Date, end: Date, timeZone: TimeZone = .current, maxCount: Int = 5) -> [Date] {
        let startTs = start.timeIntervalSince1970
        let endTs = end.timeIntervalSince1970
        guard endTs > startTs else { return [] }
        let span = endTs - startTs
        let step = tickStepsSeconds.first { span / $0 <= Double(maxCount) } ?? tickStepsSeconds.last!
        let offset = TimeInterval(timeZone.secondsFromGMT(for: start))
        var ticks: [Date] = []
        var t = ceil((startTs + offset) / step) * step - offset
        while t <= endTs {
            ticks.append(Date(timeIntervalSince1970: t))
            t += step
        }
        return ticks
    }

    /// Resolves approximate coordinates for an IANA time zone from `timezone-coords.json`,
    /// falling back to 45°N + UTC-offset longitude (matches `timezone-location.ts`).
    static func coordinate(
        for timeZone: TimeZone = .current,
        table: [String: [Double]]
    ) -> GeoCoordinate {
        if let pair = table[timeZone.identifier], pair.count >= 2 {
            return GeoCoordinate(latitude: pair[0], longitude: pair[1])
        }
        let offsetHours = Double(timeZone.secondsFromGMT()) / 3600.0
        let lon = min(180, max(-180, offsetHours * 15))
        return GeoCoordinate(latitude: 45, longitude: lon)
    }

    /// Human-readable place name from an IANA identifier (e.g., "Europe/Zurich" -> "Zurich").
    static func placeName(for timeZone: TimeZone = .current) -> String {
        let city = timeZone.identifier.split(separator: "/").last.map(String.init) ?? timeZone.identifier
        return city.replacingOccurrences(of: "_", with: " ")
    }
}
