import Foundation

/// Pure Swift port of `packages/web/src/lib/effect-curve.ts` and
/// `packages/web/src/lib/format-timing.ts`.
enum EffectPhase: String, Hashable, Sendable {
    case onset
    case peak
    case comedown
    case after
}

struct TimingHourRange: Equatable, Sendable {
    var min: Double
    var max: Double
    var avg: Double { (min + max) / 2 }
}

struct EffectCurveBar: Equatable, Sendable {
    var phase: EffectPhase
    var height: Double
}

struct EffectPhaseSpan: Equatable, Sendable {
    var phase: EffectPhase
    /// Percent of the chart width (0–100).
    var start: Double
    var end: Double
}

struct EffectCurve: Equatable, Sendable {
    var bars: [EffectCurveBar]
    var phases: [EffectPhaseSpan]
}

struct EffectTimeline: Equatable, Sendable {
    var bars: [EffectCurveBar]
    var phases: [EffectPhaseSpan]
    /// Total hours covered by the chart.
    var span: Double
    /// Whether after-effects outlast the plotted chart span.
    var continues: Bool
    var onset: TimingHourRange?
    /// Main effects end range (hours since intake).
    var end: TimingHourRange
    /// Estimated peak start/end (hours since intake).
    var peakStart: Double
    var peakEnd: Double
    /// Latest end of after-effects (hours since intake).
    var afterEnd: Double?
}

struct FormattedTimingText: Equatable, Sendable {
    var value: String
    var unit: String
}

enum EffectCurveMath {
    private static let mainBars = 26
    private static let afterBars = 6
    private static let timelineBars = 64
    private static let afterShare = 0.8

    static func rangeHours(_ input: CardTimingValue?) -> TimingHourRange? {
        guard let input else { return nil }
        let numbers = input.value.matches(of: /\d+(?:\.\d+)?/).compactMap { Double($0.output) }
        guard let first = numbers.first else { return nil }
        let second = numbers.count > 1 ? numbers[1] : first
        let scale: Double = switch input.unit {
        case "seconds": 1.0 / 3600.0
        case "minutes": 1.0 / 60.0
        case "hours": 1.0
        case "days": 24.0
        default: 1.0
        }
        return TimingHourRange(min: first * scale, max: second * scale)
    }

    private static func smooth(_ x: Double) -> Double {
        let clamped = min(1, max(0, x))
        return clamped * clamped * (3 - 2 * clamped)
    }

    private struct Model {
        var duration: TimingHourRange
        var onset: Double
        var peakEnd: Double
        var end: Double
        var after: TimingHourRange?

        func intensity(at t: Double) -> Double {
            if t < onset {
                guard onset > 0 else { return 1 }
                return 0.12 + 0.88 * smooth(t / onset)
            }
            if t < peakEnd {
                let span = max(peakEnd - onset, 0.0001)
                return 1 - 0.06 * sin(((t - onset) / span) * .pi)
            }
            let tail = max(end - peakEnd, 0.0001)
            return 0.2 + 0.8 * (1 - smooth((t - peakEnd) / tail))
        }

        func phase(at t: Double) -> EffectPhase {
            if t < onset { return .onset }
            if t < peakEnd { return .peak }
            if t < end { return .comedown }
            return .after
        }
    }

    private static func buildModel(_ timing: CardTiming) -> Model? {
        guard let duration = rangeHours(timing.duration) else { return nil }
        let end = duration.avg
        let onset = min(rangeHours(timing.onset)?.avg ?? 0, end * 0.4)
        let peakEnd = onset + (end - onset) * 0.45
        return Model(
            duration: duration,
            onset: onset,
            peakEnd: peakEnd,
            end: end,
            after: rangeHours(timing.after)
        )
    }

    /// Compact card curve: 26 main bars + 6 compressed after-effect bars.
    static func buildEffectCurve(_ timing: CardTiming) -> EffectCurve? {
        guard let model = buildModel(timing) else { return nil }
        let hasAfter = (model.after?.avg ?? 0) > 0
        let afterCount = hasAfter ? afterBars : 0
        let total = mainBars + afterCount

        var bars: [EffectCurveBar] = []
        bars.reserveCapacity(total)
        for i in 0..<mainBars {
            let t = (Double(i) + 0.5) / Double(mainBars) * model.end
            bars.append(EffectCurveBar(phase: model.phase(at: t), height: max(0.1, model.intensity(at: t))))
        }
        for i in 0..<afterCount {
            let h = 0.17 * (1 - ((Double(i) + 0.5) / Double(afterCount)) * 0.6)
            bars.append(EffectCurveBar(phase: .after, height: h))
        }

        let mainPct = Double(mainBars) / Double(total) * 100
        let at: (Double) -> Double = { ($0 / max(model.end, 0.0001)) * mainPct }
        var phases: [EffectPhaseSpan] = [
            EffectPhaseSpan(phase: .onset, start: 0, end: at(model.onset)),
            EffectPhaseSpan(phase: .peak, start: at(model.onset), end: at(model.peakEnd)),
            EffectPhaseSpan(phase: .comedown, start: at(model.peakEnd), end: mainPct),
        ]
        if hasAfter {
            phases.append(EffectPhaseSpan(phase: .after, start: mainPct, end: 100))
        }
        return EffectCurve(bars: bars, phases: phases.filter { $0.end - $0.start > 0.5 })
    }

    /// Expanded timeline curve: 64 bars in true real time against a clock.
    static func buildEffectTimeline(_ timing: CardTiming) -> EffectTimeline? {
        guard let model = buildModel(timing) else { return nil }
        let afterMax = model.after?.max ?? 0
        let span = max(model.duration.max, model.end + min(afterMax, model.end * afterShare))
        let tail = max(max(span, model.end + afterMax) - model.end, 0.0001)

        var bars: [EffectCurveBar] = []
        bars.reserveCapacity(timelineBars)
        for i in 0..<timelineBars {
            let t = (Double(i) + 0.5) / Double(timelineBars) * span
            let height = t < model.end
                ? model.intensity(at: t)
                : 0.2 - 0.14 * ((t - model.end) / tail)
            bars.append(EffectCurveBar(phase: model.phase(at: t), height: max(0.04, height)))
        }

        let at: (Double) -> Double = { ($0 / max(span, 0.0001)) * 100 }
        let phases: [EffectPhaseSpan] = [
            EffectPhaseSpan(phase: .onset, start: 0, end: at(model.onset)),
            EffectPhaseSpan(phase: .peak, start: at(model.onset), end: at(model.peakEnd)),
            EffectPhaseSpan(phase: .comedown, start: at(model.peakEnd), end: at(model.end)),
            EffectPhaseSpan(phase: .after, start: at(model.end), end: 100),
        ].filter { $0.end - $0.start > 0.5 }

        return EffectTimeline(
            bars: bars,
            phases: phases,
            span: span,
            continues: model.end + afterMax > span + 1e-6,
            onset: rangeHours(timing.onset),
            end: model.duration,
            peakStart: model.onset,
            peakEnd: model.peakEnd,
            afterEnd: model.after.map { model.duration.max + $0.max }
        )
    }

    // MARK: - Formatting (`lib/format-timing.ts`)

    static func unitLabel(_ unit: String) -> String {
        switch unit {
        case "seconds": "s"
        case "minutes": "min"
        case "hours": "h"
        case "days": "d"
        default: unit
        }
    }

    static func formatTimingRange(_ input: CardTimingValue, locale: Locale) -> FormattedTimingText {
        var numbers = Array(input.value.matches(of: /\d+(?:\.\d+)?/).prefix(2)).compactMap { Double($0.output) }
        var unit = input.unit
        guard !numbers.isEmpty else {
            return FormattedTimingText(value: input.value, unit: unitLabel(unit))
        }
        if unit == "minutes", numbers.allSatisfy({ $0 >= 60 && $0.truncatingRemainder(dividingBy: 30) == 0 }) {
            numbers = numbers.map { $0 / 60 }
            unit = "hours"
        }
        let text = numbers.map { formatNumber($0, locale: locale) }.joined(separator: "–")
        return FormattedTimingText(value: text, unit: unitLabel(unit))
    }

    static func formatApproxHours(_ hours: Double, locale: Locale) -> FormattedTimingText {
        let minutes = hours * 60
        if minutes < 1 {
            let secs = max(1, (minutes * 6).rounded()) * 10
            return FormattedTimingText(value: formatNumber(secs, locale: locale), unit: "s")
        }
        if minutes < 10 {
            return FormattedTimingText(value: formatNumber(minutes.rounded(), locale: locale), unit: "min")
        }
        if minutes < 55 {
            return FormattedTimingText(value: formatNumber((minutes / 5).rounded() * 5, locale: locale), unit: "min")
        }
        return FormattedTimingText(value: formatNumber((hours * 2).rounded() / 2, locale: locale), unit: "h")
    }

    private static func formatNumber(_ value: Double, locale: Locale) -> String {
        value.formatted(
            .number
                .precision(.fractionLength(0...1))
                .locale(locale)
        )
    }
}
