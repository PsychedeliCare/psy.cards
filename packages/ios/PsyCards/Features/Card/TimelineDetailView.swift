import SwiftUI

/// Interactive real-time Timeline modal (web `TimelinePopover.astro`):
/// 64-bar curve over a GPS-free daylight sky gradient (`DaylightMath` +
/// `timezone-coords.json`), sunrise/sunset markers, phase labels, live Now
/// line + badge, time picker + ±12h 5-minute scrubber + Now reset, cross-day
/// phase clock breakdown, and Neuroplasticity 28-day animal window & findings.
struct TimelineDetailView: View {
    @Environment(DataPackStore.self) private var store
    let card: SubstanceCardData

    @State private var baseNow = Date.now
    /// Offset from `baseNow` in minutes (−720…+720, step 5).
    @State private var offsetMinutes: Double = 0

    private var hue: Color { PsyCardsColors.group(card.group) }
    private var timeline: EffectTimeline? { EffectCurveMath.buildEffectTimeline(card.timing) }
    private var timeZone: TimeZone { .current }
    private var coordinate: GeoCoordinate {
        DaylightMath.coordinate(for: timeZone, table: store.timezoneCoords)
    }
    private var intakeDate: Date {
        baseNow.addingTimeInterval(offsetMinutes * 60)
    }
    private var hourBucket: Int {
        Int((offsetMinutes / 60).rounded())
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                if let timeline {
                    chartCard(timeline)
                    controlsCard
                    phaseBreakdown(timeline)
                    notesSection
                } else {
                    Text(store.t("card.noChart"))
                        .font(.subheadline)
                        .foregroundStyle(PsyCardsColors.fgMute)
                }

                if let plasticity = card.plasticity {
                    NeuroplasticitySection(plasticity: plasticity, hue: hue)
                }
            }
            .padding(20)
        }
        .sensoryFeedback(.selection, trigger: hourBucket)
    }

    // MARK: Daylight + 64-bar chart

    private func chartCard(_ timeline: EffectTimeline) -> some View {
        let start = intakeDate
        let end = start.addingTimeInterval(timeline.span * 3600)
        let sky = DaylightMath.skyGradient(start: start, end: end, coordinate: coordinate)
        let events = DaylightMath.sunEvents(start: start, end: end, coordinate: coordinate)
        let ticks = DaylightMath.clockTicks(start: start, end: end, timeZone: timeZone, maxCount: 5)
        let spanSeconds = max(end.timeIntervalSince(start), 1)
        let nowFraction = baseNow.timeIntervalSince(start) / spanSeconds
        let showNowMarker = nowFraction >= 0.03 && nowFraction <= 0.99

        return VStack(alignment: .leading, spacing: 8) {
            GeometryReader { geo in
                let width = max(geo.size.width, 1)

                ZStack(alignment: .topLeading) {
                    // Sky gradient backdrop
                    RoundedRectangle(cornerRadius: 14, style: .continuous)
                        .fill(LinearGradient(gradient: sky, startPoint: .leading, endPoint: .trailing))
                        .overlay(
                            LinearGradient(
                                colors: [.black.opacity(0.14), .black.opacity(0.36)],
                                startPoint: .top,
                                endPoint: .bottom
                            )
                            .clipShape(.rect(cornerRadius: 14, style: .continuous))
                        )

                    // 64 intensity bars + live Now vertical line
                    Canvas { context, size in
                        let padX: CGFloat = 10
                        let padTop: CGFloat = 44
                        let padBottom: CGFloat = 10
                        let plotW = max(size.width - padX * 2, 1)
                        let plotH = max(size.height - padTop - padBottom, 1)
                        let count = timeline.bars.count
                        let gap: CGFloat = 1.5
                        let barW = max(1.5, (plotW - gap * CGFloat(count - 1)) / CGFloat(count))

                        // Subtle tick guides
                        for tick in ticks {
                            let frac = tick.timeIntervalSince(start) / spanSeconds
                            guard frac >= 0, frac <= 1 else { continue }
                            let x = padX + plotW * frac
                            var guide = Path()
                            guide.move(to: CGPoint(x: x, y: padTop - 6))
                            guide.addLine(to: CGPoint(x: x, y: size.height - padBottom))
                            context.stroke(guide, with: .color(.white.opacity(0.14)), style: StrokeStyle(lineWidth: 1, dash: [2, 3]))
                        }

                        // Intensity bars
                        for (index, bar) in timeline.bars.enumerated() {
                            let x = padX + CGFloat(index) * (barW + gap)
                            let h = max(3, plotH * CGFloat(bar.height))
                            let rect = CGRect(x: x, y: size.height - padBottom - h, width: barW, height: h)
                            let opacity: Double = switch bar.phase {
                            case .onset: 0.72
                            case .peak: 0.96
                            case .comedown: 0.62
                            case .after: 0.34
                            }
                            context.fill(
                                Path(roundedRect: rect, cornerRadius: barW / 2),
                                with: .color(hue.opacity(opacity))
                            )
                        }

                        // Live Now indicator (hidden when < 3% from start, matching web)
                        if showNowMarker {
                            let x = padX + plotW * nowFraction
                            var nowPath = Path()
                            nowPath.move(to: CGPoint(x: x, y: 20))
                            nowPath.addLine(to: CGPoint(x: x, y: size.height - 6))
                            context.stroke(nowPath, with: .color(.white.opacity(0.9)), lineWidth: 1.5)
                            context.fill(
                                Path(ellipseIn: CGRect(x: x - 3, y: 18, width: 6, height: 6)),
                                with: .color(.white)
                            )
                        }
                    }

                    // Phase labels along upper plot band
                    ForEach(timeline.phases, id: \.phase) { span in
                        let widthPct = span.end - span.start
                        if widthPct >= 14 {
                            let midPct = (span.start + span.end) / 200.0
                            let text = phaseShortLabel(span.phase, continues: timeline.continues && span.phase == .after)
                            Text(text)
                                .font(.system(size: 10, weight: .bold))
                                .foregroundStyle(.white.opacity(0.75))
                                .lineLimit(1)
                                .position(x: min(max(10 + (width - 20) * midPct, 30), width - 30), y: 34)
                                .accessibilityHidden(true)
                        }
                    }

                    // Live Now pill badge
                    if showNowMarker {
                        let x = 10 + (width - 20) * nowFraction
                        Text(store.t("timeline.now"))
                            .font(.system(size: 9, weight: .heavy))
                            .foregroundStyle(PsyCardsColors.ink)
                            .padding(.horizontal, 6)
                            .padding(.vertical, 2)
                            .background(.white, in: .capsule)
                            .position(x: min(max(x, 26), width - 26), y: 11)
                            .accessibilityHidden(true)
                    }

                    // Sunrise & sunset markers along top edge
                    ForEach(events) { event in
                        let frac = event.date.timeIntervalSince(start) / spanSeconds
                        if frac > 0.08 && frac < 0.92 {
                            let eventX = 10 + (width - 20) * frac
                            let tooCloseToNow = showNowMarker && abs(frac - nowFraction) < 0.16
                            HStack(spacing: 3) {
                                PhIcon("sun-horizon-fill", size: 11)
                                    .foregroundStyle(event.kind == .sunrise ? Color(hex: 0xFCD34D) : Color(hex: 0xFB923C))
                                Text(TimelineFormatting.clock(event.date, locale: store.swiftLocale))
                                    .font(.caption2.weight(.bold).monospacedDigit())
                                    .foregroundStyle(.white.opacity(0.92))
                            }
                            .padding(.horizontal, 6)
                            .padding(.vertical, 2)
                            .background(.black.opacity(0.38), in: .capsule)
                            .position(x: min(max(eventX, 44), width - 44), y: tooCloseToNow ? 52 : 14)
                            .accessibilityLabel("\(store.t(event.kind == .sunrise ? "timeline.sunrise" : "timeline.sunset")) \(TimelineFormatting.clock(event.date, locale: store.swiftLocale))")
                        }
                    }
                }
                .overlay {
                    RoundedRectangle(cornerRadius: 14, style: .continuous)
                        .strokeBorder(PsyCardsColors.tileEdge, lineWidth: 1)
                }
            }
            .frame(height: 172)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(store.t("timeline.chartLabel"))

            // Adaptive clock ticks row (midnight ticks display short weekday, matching web)
            GeometryReader { geo in
                let width = max(geo.size.width, 1)
                ZStack(alignment: .topLeading) {
                    ForEach(ticks, id: \.self) { tick in
                        let frac = tick.timeIntervalSince(start) / spanSeconds
                        if frac >= 0.04, frac <= 0.96 {
                            let isMidnight = TimelineFormatting.isMidnight(tick, timeZone: timeZone)
                            Text(isMidnight
                                 ? TimelineFormatting.weekdayShort(tick, locale: store.swiftLocale)
                                 : TimelineFormatting.clock(tick, locale: store.swiftLocale))
                                .font(.caption2.weight(isMidnight ? .heavy : .semibold).monospacedDigit())
                                .foregroundStyle(isMidnight ? PsyCardsColors.fg : PsyCardsColors.fgMute)
                                .fixedSize()
                                .position(x: min(max(10 + (width - 20) * frac, 24), width - 24), y: 8)
                        }
                    }
                }
            }
            .frame(height: 18)
            .accessibilityHidden(true)
        }
    }

    private func phaseShortLabel(_ phase: EffectPhase, continues: Bool) -> String {
        switch phase {
        case .onset: store.t("card.phaseOnset")
        case .peak: store.t("card.phasePeak")
        case .comedown: store.t("card.phaseComedown")
        case .after: continues ? "\(store.t("card.phaseAfter")) →" : store.t("card.phaseAfter")
        }
    }

    // MARK: Intake Controls

    private var controlsCard: some View {
        CardTile {
            HStack(spacing: 10) {
                Text(store.t("timeline.takenAt"))
                    .font(.subheadline.weight(.bold))
                    .foregroundStyle(PsyCardsColors.fg)
                Spacer(minLength: 4)
                DatePicker(
                    store.t("timeline.takenAt"),
                    selection: Binding(
                        get: { intakeDate },
                        set: { newDate in
                            let diff = (newDate.timeIntervalSince(baseNow) / 60.0 / 5.0).rounded() * 5.0
                            offsetMinutes = min(720, max(-720, diff))
                        }
                    ),
                    displayedComponents: .hourAndMinute
                )
                .labelsHidden()
                .environment(\.locale, store.swiftLocale)

                Button {
                    withAnimation(.snappy) {
                        baseNow = Date.now
                        offsetMinutes = 0
                    }
                } label: {
                    Text(store.t("timeline.now"))
                        .font(.caption.weight(.bold))
                        .padding(.horizontal, 10)
                        .frame(minHeight: 32)
                }
                .buttonStyle(.glass)
                .disabled(offsetMinutes == 0)
            }

            VStack(alignment: .leading, spacing: 4) {
                HStack {
                    Text(store.t("timeline.shift"))
                        .font(.caption)
                        .foregroundStyle(PsyCardsColors.fgMute)
                    Spacer()
                    Text(relativeOffsetLabel)
                        .font(.caption.weight(.bold).monospacedDigit())
                        .foregroundStyle(hue)
                        .contentTransition(.numericText())
                }
                Slider(value: $offsetMinutes, in: -720...720, step: 5)
                    .tint(hue)
                    .accessibilityLabel(store.t("timeline.shift"))
                    .accessibilityValue(relativeOffsetLabel)
            }
        }
    }

    private var relativeOffsetLabel: String {
        let mins = Int(offsetMinutes.rounded())
        if mins == 0 { return store.t("timeline.now") }
        return TimelineFormatting.relativeOffset(minutes: mins, locale: store.swiftLocale)
    }

    // MARK: Phase Breakdown (with cross-day weekday prefixes, matching web `effect-timeline.ts`)

    private func phaseBreakdown(_ timeline: EffectTimeline) -> some View {
        let start = intakeDate
        let locale = store.swiftLocale
        return VStack(spacing: 8) {
            if let onset = timeline.onset, let rawOnset = card.timing.onset {
                let text = EffectCurveMath.formatTimingRange(rawOnset, locale: locale)
                let fromDate = start.addingTimeInterval(onset.min * 3600)
                let toDate = start.addingTimeInterval(onset.max * 3600)
                phaseRow(
                    title: store.t("card.phaseOnset"),
                    duration: "\(text.value) \(text.unit)",
                    clock: TimelineFormatting.formatSpan(
                        template: store.t("timeline.onsetClock"),
                        from: fromDate,
                        to: toDate,
                        intake: start,
                        locale: locale,
                        timeZone: timeZone
                    ),
                    opacity: 0.72
                )
            }

            let peakDur = EffectCurveMath.formatApproxHours(timeline.peakEnd - timeline.peakStart, locale: locale)
            phaseRow(
                title: store.t("card.phasePeak"),
                duration: "≈ \(peakDur.value) \(peakDur.unit)",
                clock: TimelineFormatting.formatSpan(
                    template: store.t("timeline.spanClock"),
                    from: start.addingTimeInterval(timeline.peakStart * 3600),
                    to: start.addingTimeInterval(timeline.peakEnd * 3600),
                    intake: start,
                    locale: locale,
                    timeZone: timeZone
                ),
                opacity: 1.0
            )

            let comedownDur = EffectCurveMath.formatApproxHours(max(0, timeline.end.avg - timeline.peakEnd), locale: locale)
            phaseRow(
                title: store.t("card.phaseComedown"),
                duration: "≈ \(comedownDur.value) \(comedownDur.unit)",
                clock: TimelineFormatting.formatSpan(
                    template: store.t("timeline.spanClock"),
                    from: start.addingTimeInterval(timeline.peakEnd * 3600),
                    to: start.addingTimeInterval(timeline.end.avg * 3600),
                    intake: start,
                    locale: locale,
                    timeZone: timeZone
                ),
                opacity: 0.58
            )

            if let rawDuration = card.timing.duration {
                let text = EffectCurveMath.formatTimingRange(rawDuration, locale: locale)
                phaseRow(
                    title: store.t("timeline.total"),
                    duration: "\(text.value) \(text.unit)",
                    clock: TimelineFormatting.formatSpan(
                        template: store.t("timeline.totalClock"),
                        from: start.addingTimeInterval(timeline.end.min * 3600),
                        to: start.addingTimeInterval(timeline.end.max * 3600),
                        intake: start,
                        locale: locale,
                        timeZone: timeZone
                    ),
                    opacity: 0.85
                )
            }

            if let afterEnd = timeline.afterEnd, let rawAfter = card.timing.after {
                let text = EffectCurveMath.formatTimingRange(rawAfter, locale: locale)
                let afterEndDate = start.addingTimeInterval(afterEnd * 3600)
                let toText = TimelineFormatting.clockWithDayIfDifferent(
                    afterEndDate,
                    comparedTo: start,
                    locale: locale,
                    timeZone: timeZone
                )
                phaseRow(
                    title: store.t("card.phaseAfter"),
                    duration: "\(text.value) \(text.unit)",
                    clock: store.t("timeline.afterClock", ["to": toText]),
                    opacity: 0.34
                )
            }
        }
    }

    private func phaseRow(title: String, duration: String, clock: String, opacity: Double) -> some View {
        HStack(spacing: 10) {
            Capsule()
                .fill(hue.opacity(opacity))
                .frame(width: 4, height: 32)
            VStack(alignment: .leading, spacing: 2) {
                Text(title.capitalized)
                    .font(.subheadline.weight(.bold))
                    .foregroundStyle(PsyCardsColors.fg)
                Text(clock)
                    .font(.caption.monospacedDigit())
                    .foregroundStyle(PsyCardsColors.fgMute)
            }
            Spacer(minLength: 8)
            Text(duration)
                .font(.subheadline.weight(.heavy).monospacedDigit())
                .foregroundStyle(PsyCardsColors.fg)
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 9)
        .background(PsyCardsColors.tile, in: .rect(cornerRadius: 12, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).strokeBorder(PsyCardsColors.tileEdge))
        .accessibilityElement(children: .combine)
    }

    private var notesSection: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(store.t("timeline.daylight", ["place": DaylightMath.placeName(for: timeZone)]))
                .font(.caption)
                .foregroundStyle(PsyCardsColors.fgMute)
            Text(store.t("timeline.estimate"))
                .font(.caption)
                .foregroundStyle(PsyCardsColors.fgMute)
            Text(store.t("timeline.privacy"))
                .font(.caption)
                .foregroundStyle(PsyCardsColors.fgMute)
        }
        .fixedSize(horizontal: false, vertical: true)
    }
}

// MARK: - Locale-aware Timeline & Neuroplasticity Formatting Helpers

enum TimelineFormatting {
    static func clock(_ date: Date, locale: Locale) -> String {
        date.formatted(.dateTime.hour().minute().locale(locale))
    }

    static func weekdayShort(_ date: Date, locale: Locale) -> String {
        date.formatted(.dateTime.weekday(.abbreviated).locale(locale))
    }

    static func isMidnight(_ date: Date, timeZone: TimeZone = .current) -> Bool {
        var cal = Calendar.current
        cal.timeZone = timeZone
        let comps = cal.dateComponents([.hour, .minute], from: date)
        return comps.hour == 0 && comps.minute == 0
    }

    static func clockWithDayIfDifferent(
        _ date: Date,
        comparedTo reference: Date,
        locale: Locale,
        timeZone: TimeZone = .current
    ) -> String {
        var cal = Calendar.current
        cal.timeZone = timeZone
        let timeText = clock(date, locale: locale)
        if cal.isDate(date, inSameDayAs: reference) {
            return timeText
        }
        return "\(weekdayShort(date, locale: locale)) \(timeText)"
    }

    static func formatSpan(
        template: String,
        from: Date,
        to: Date,
        intake: Date,
        locale: Locale,
        timeZone: TimeZone = .current
    ) -> String {
        let fromText = clockWithDayIfDifferent(from, comparedTo: intake, locale: locale, timeZone: timeZone)
        let toText = clockWithDayIfDifferent(to, comparedTo: from, locale: locale, timeZone: timeZone)
        if fromText == toText {
            return template
                .replacingOccurrences(of: "{from}–{to}", with: toText)
                .replacingOccurrences(of: "{to}", with: toText)
        }
        return template
            .replacingOccurrences(of: "{from}", with: fromText)
            .replacingOccurrences(of: "{to}", with: toText)
    }

    /// Locale-aware relative offset (web `effect-timeline.ts`: `Intl.RelativeTimeFormat`).
    static func relativeOffset(minutes: Int, locale: Locale) -> String {
        let formatter = RelativeDateTimeFormatter()
        formatter.locale = locale
        formatter.unitsStyle = .short
        formatter.dateTimeStyle = .numeric
        if abs(minutes) < 60 {
            return formatter.localizedString(from: DateComponents(minute: minutes))
        }
        let hours = Int((Double(minutes) / 60.0).rounded())
        let remMins = minutes - hours * 60
        if remMins == 0 {
            return formatter.localizedString(from: DateComponents(hour: hours))
        }
        return formatter.localizedString(fromTimeInterval: Double(minutes) * 60.0)
    }

    /// Locale-aware long duration for Neuroplasticity windows (web `TimelinePopover.astro:106-109`):
    /// `< 7` days -> hours (e.g. "48 hours"), `>= 7` days -> weeks (e.g. "1 week", "2 weeks").
    static func plasticityDuration(days: Double, locale: Locale) -> String {
        var calendar = Calendar.current
        calendar.locale = locale
        let formatter = DateComponentsFormatter()
        formatter.calendar = calendar
        formatter.unitsStyle = .full
        if days < 7 {
            let hours = Int((days * 24).rounded())
            formatter.allowedUnits = [.hour]
            return formatter.string(from: DateComponents(hour: hours)) ?? "\(hours) h"
        }
        let weeks = Int((days / 7).rounded())
        formatter.allowedUnits = [.weekOfMonth]
        return formatter.string(from: DateComponents(weekOfMonth: weeks)) ?? "\(weeks)"
    }
}

// MARK: - Neuroplasticity Section (28-day animal window + findings)

private struct NeuroplasticitySection: View {
    @Environment(DataPackStore.self) private var store
    let plasticity: Neuroplasticity
    let hue: Color

    private static let scaleDays: Double = 28

    var body: some View {
        CardTile {
            TileHeading(icon: "brain-fill", title: store.t("timeline.plasticity"), iconColor: hue)

            if let window = plasticity.window {
                windowBar(window)
            }
            Text(windowCaption)
                .font(.footnote.weight(.semibold))
                .foregroundStyle(PsyCardsColors.fg)
                .fixedSize(horizontal: false, vertical: true)

            if !plasticity.findings.isEmpty {
                VStack(alignment: .leading, spacing: 10) {
                    ForEach(plasticity.findings) { finding in
                        VStack(alignment: .leading, spacing: 4) {
                            HStack(spacing: 6) {
                                Text(store.t("timeline.species.\(finding.species)"))
                                    .font(.caption2.weight(.heavy))
                                    .foregroundStyle(PsyCardsColors.ink)
                                    .padding(.horizontal, 7)
                                    .padding(.vertical, 2)
                                    .background(hue.opacity(0.88), in: .capsule)
                                if let source = finding.source, let url = source.link {
                                    Link(destination: url) {
                                        HStack(spacing: 2) {
                                            Text(shortCitation(source))
                                                .lineLimit(1)
                                            PhIcon("arrow-up-right-bold", size: 9)
                                        }
                                        .font(.caption2.weight(.semibold))
                                        .foregroundStyle(PsyCardsColors.fgMute)
                                    }
                                }
                            }
                            Text(finding.text)
                                .font(.footnote)
                                .foregroundStyle(PsyCardsColors.inkSoft)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                        .accessibilityElement(children: .combine)
                    }
                }
                .padding(.top, 2)
            }

            Text(store.t("timeline.plasticityCaveat"))
                .font(.caption)
                .foregroundStyle(PsyCardsColors.fgMute)
                .fixedSize(horizontal: false, vertical: true)
                .padding(.top, 4)

            if let review = plasticity.review, let url = review.link {
                Link(destination: url) {
                    HStack(spacing: 4) {
                        Text("\(store.t("timeline.plasticityReview")): \(shortCitation(review))")
                        PhIcon("arrow-up-right-bold", size: 10)
                    }
                    .font(.caption.weight(.bold))
                    .foregroundStyle(PsyCardsColors.fg)
                }
            }
        }
    }

    private func windowBar(_ window: PlasticityWindow) -> some View {
        let openFrac = min(1, max(0, (window.openDays ?? 0) / Self.scaleDays))
        let closedFrac = min(1, max(openFrac, (window.closedByDays ?? Self.scaleDays) / Self.scaleDays))
        let isOpenEnded = window.openEnded == true || window.closedByDays == nil

        return VStack(alignment: .leading, spacing: 4) {
            GeometryReader { geo in
                let w = max(geo.size.width, 1)
                ZStack(alignment: .leading) {
                    Capsule()
                        .fill(PsyCardsColors.fg.opacity(0.1))
                    if isOpenEnded {
                        Capsule()
                            .fill(
                                LinearGradient(
                                    colors: [hue, hue.opacity(0.7), hue.opacity(0.08)],
                                    startPoint: .leading,
                                    endPoint: .trailing
                                )
                            )
                            .frame(width: max(w * max(openFrac, 0.35), 24))
                    } else {
                        Capsule()
                            .fill(hue.opacity(0.32))
                            .frame(width: max(w * closedFrac, 12))
                        Capsule()
                            .fill(hue)
                            .frame(width: max(w * openFrac, 10))
                    }
                }
            }
            .frame(height: 10)

            HStack {
                Text("0")
                Spacer()
                Text("1")
                Spacer()
                Text("2")
                Spacer()
                Text("3")
                Spacer()
                Text("4 \(store.t("card.units.week"))")
            }
            .font(.caption2.monospacedDigit())
            .foregroundStyle(PsyCardsColors.fgMute)
        }
        .accessibilityHidden(true)
    }

    private var windowCaption: String {
        let locale = store.swiftLocale
        guard let window = plasticity.window else {
            return store.t("timeline.plasticityOpenEnded", ["species": store.t("timeline.speciesInline.mouse")])
        }
        let species = store.t("timeline.speciesInline.\(window.species)")
        let openText = window.openDays.map { TimelineFormatting.plasticityDuration(days: $0, locale: locale) } ?? ""
        if window.openEnded == true {
            return store.t("timeline.plasticityOpenEnded", ["species": species])
        }
        if let closed = window.closedByDays {
            return store.t("timeline.plasticityWindow", [
                "open": openText,
                "closed": TimelineFormatting.plasticityDuration(days: closed, locale: locale),
                "species": species,
            ])
        }
        return store.t("timeline.plasticityMeasured", [
            "open": openText,
            "species": species,
        ])
    }

    private func shortCitation(_ source: CardSource) -> String {
        let authorShort = source.author.split(separator: ",").first.map(String.init) ?? source.author
        if let pub = source.publication, let year = pub.matches(of: /\b(19|20)\d{2}\b/).last {
            return "\(authorShort), \(year.output)"
        }
        return authorShort
    }
}
