import SwiftUI

/// Renders any of the 48 minimalist `280 × 112` Subjective Experience vector
/// illustrations from `DataPack/effect-illustrations.json` natively in SwiftUI
/// `Canvas` with category-accent tinting, rotations, dashed strokes, and full
/// SVG path `d` support (`M/m/L/l/H/h/V/v/C/c/S/s/Q/q/T/t/A/a/Z/z`).
struct EffectIllustrationView: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    let primitives: [IllustrationPrimitive]
    let accent: Color
    var illustrationKey: String? = nil
    var viewBoxWidth: Double = 280
    var viewBoxHeight: Double = 112

    @State private var touchOffset: CGSize = .zero

    private enum MotionMode {
        case crawl, swell, turn, beat, flicker, shift
    }

    private var motionMode: MotionMode {
        let key = (illustrationKey ?? "").lowercased()
        if ["tracer", "drift", "flow", "ripple", "stream", "loop", "warp", "afterimage", "symmetry", "wave", "current"].contains(where: key.contains) {
            return .crawl
        }
        if ["geometry", "mandala", "kaleidoscope", "vortex", "spiral", "orbit", "wheel", "spin", "tunnel"].contains(where: key.contains) {
            return .turn
        }
        if ["heartbeat", "tachycardia", "stim", "rhythm", "buzz", "tremor", "vibrat"].contains(where: key.contains) {
            return .beat
        }
        if ["flicker", "flash", "spark", "static", "glitch", "snow", "dissociat", "noise", "strobe"].contains(where: key.contains) {
            return .flicker
        }
        if ["breathe", "enhance", "expand", "magnify", "halo", "bloom", "dilat", "glow", "pulse", "acuity", "depth", "ego", "unity"].contains(where: key.contains) {
            return .swell
        }
        return .shift
    }

    private func layerParallax(_ role: IllustrationRole) -> Double {
        switch role {
        case .ghost: 0.4
        case .line: 0.8
        case .accent: 1.3
        case .dot: 1.7
        }
    }

    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 30.0, paused: reduceMotion)) { timeline in
            let t = reduceMotion ? 0 : timeline.date.timeIntervalSinceReferenceDate
            let mode = motionMode
            Canvas { context, size in
                guard viewBoxWidth > 0, viewBoxHeight > 0 else { return }
                let scaleX = size.width / viewBoxWidth
                let scaleY = size.height / viewBoxHeight
                let scale = min(scaleX, scaleY)
                let offsetX = (size.width - viewBoxWidth * scale) / 2
                let offsetY = (size.height - viewBoxHeight * scale) / 2
                let centerX = viewBoxWidth / 2
                let centerY = viewBoxHeight / 2

                var base = context
                base.translateBy(x: offsetX, y: offsetY)
                base.scaleBy(x: scale, y: scale)

                for (index, primitive) in primitives.enumerated() {
                    var ctx = base
                    let phase = Double(index) * 0.65
                    let factor = layerParallax(primitive.role)
                    if !reduceMotion {
                        ctx.translateBy(
                            x: Double(touchOffset.width) * factor,
                            y: Double(touchOffset.height) * factor
                        )
                        switch mode {
                        case .swell:
                            if primitive.role == .accent || primitive.role == .ghost {
                                let s = 1.0 + 0.045 * sin(t * 1.4 + phase)
                                ctx.translateBy(x: centerX, y: centerY)
                                ctx.scaleBy(x: s, y: s)
                                ctx.translateBy(x: -centerX, y: -centerY)
                            }
                        case .turn:
                            if primitive.role != .line {
                                let deg = (t * 8.0) * (primitive.role == .ghost ? -0.6 : 1.0)
                                ctx.translateBy(x: centerX, y: centerY)
                                ctx.rotate(by: .degrees(deg))
                                ctx.translateBy(x: -centerX, y: -centerY)
                            }
                        case .beat:
                            let cyc = t.truncatingRemainder(dividingBy: 1.6) / 1.6
                            let bump: Double = cyc < 0.14 ? sin(cyc / 0.14 * .pi) : (cyc > 0.2 && cyc < 0.32 ? 0.65 * sin((cyc - 0.2) / 0.12 * .pi) : 0)
                            let s = 1.0 + 0.08 * bump
                            ctx.translateBy(x: centerX, y: centerY)
                            ctx.scaleBy(x: s, y: s)
                            ctx.translateBy(x: -centerX, y: -centerY)
                        case .shift:
                            let dy = 1.8 * factor * sin(t * 1.15 + phase)
                            let dx = 1.0 * factor * cos(t * 0.8 + phase)
                            ctx.translateBy(x: dx, y: dy)
                        case .crawl, .flicker:
                            break
                        }
                    }

                    if let rot = primitive.rotate {
                        ctx.translateBy(x: rot.cx, y: rot.cy)
                        ctx.rotate(by: .degrees(rot.angle))
                        ctx.translateBy(x: -rot.cx, y: -rot.cy)
                    }

                    guard let path = buildPath(for: primitive) else { continue }
                    let dashPhase: CGFloat = (!reduceMotion && mode == .crawl) ? CGFloat(-t * 10.0) : 0
                    let flickerAlpha: Double = (!reduceMotion && mode == .flicker && primitive.role != .line)
                        ? 0.55 + 0.45 * (0.5 + 0.5 * sin(t * 3.8 + phase * 1.9))
                        : 1.0

                    switch primitive.role {
                    case .dot:
                        ctx.fill(path, with: .color(accent.opacity(flickerAlpha)))
                    case .accent:
                        ctx.stroke(
                            path,
                            with: .color(accent.opacity(flickerAlpha)),
                            style: strokeStyle(lineWidth: 1.75, dash: primitive.dash, dashPhase: dashPhase)
                        )
                    case .line:
                        ctx.stroke(
                            path,
                            with: .color(PsyCardsColors.fg.opacity(0.72)),
                            style: strokeStyle(lineWidth: 1.45, dash: primitive.dash, dashPhase: dashPhase * 0.5)
                        )
                    case .ghost:
                        ctx.stroke(
                            path,
                            with: .color(PsyCardsColors.fg.opacity(0.28 * flickerAlpha)),
                            style: strokeStyle(lineWidth: 1.15, dash: primitive.dash ?? [2.5, 3.5], dashPhase: dashPhase)
                        )
                    }
                }
            }
        }
        .aspectRatio(viewBoxWidth / max(viewBoxHeight, 1), contentMode: .fit)
        .background {
            ZStack {
                PsyCardsColors.tile
                RadialGradient(
                    colors: [accent.opacity(0.14), .clear],
                    center: .center,
                    startRadius: 0,
                    endRadius: 150
                )
            }
        }
        .clipShape(.rect(cornerRadius: 16, style: .continuous))
        .overlay {
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .strokeBorder(PsyCardsColors.tileEdge, lineWidth: 1)
        }
        .gesture(
            DragGesture(minimumDistance: 0)
                .onChanged { value in
                    guard !reduceMotion else { return }
                    touchOffset = CGSize(
                        width: max(-5, min(5, value.translation.width * 0.08)),
                        height: max(-5, min(5, value.translation.height * 0.08))
                    )
                }
                .onEnded { _ in
                    withAnimation(.spring(response: 0.4, dampingFraction: 0.78)) {
                        touchOffset = .zero
                    }
                }
        )
        .accessibilityHidden(true)
    }

    private func strokeStyle(lineWidth: CGFloat, dash: [Double]?, dashPhase: CGFloat = 0) -> StrokeStyle {
        if let dash, !dash.isEmpty {
            return StrokeStyle(
                lineWidth: lineWidth,
                lineCap: .round,
                lineJoin: .round,
                dash: dash.map { CGFloat($0) },
                dashPhase: dashPhase
            )
        }
        return StrokeStyle(lineWidth: lineWidth, lineCap: .round, lineJoin: .round)
    }

    private func buildPath(for p: IllustrationPrimitive) -> Path? {
        switch p.type {
        case "circle":
            guard let cx = p.cx, let cy = p.cy, let r = p.r else { return nil }
            return Path(ellipseIn: CGRect(x: cx - r, y: cy - r, width: r * 2, height: r * 2))
        case "ellipse":
            guard let cx = p.cx, let cy = p.cy, let rx = p.rx, let ry = p.ry else { return nil }
            return Path(ellipseIn: CGRect(x: cx - rx, y: cy - ry, width: rx * 2, height: ry * 2))
        case "rect":
            guard let x = p.x, let y = p.y, let w = p.width, let h = p.height else { return nil }
            let rx = p.rx ?? p.ry ?? 0
            let ry = p.ry ?? p.rx ?? 0
            let rect = CGRect(x: x, y: y, width: w, height: h)
            if rx > 0 || ry > 0 {
                return Path(roundedRect: rect, cornerSize: CGSize(width: rx, height: ry))
            }
            return Path(rect)
        case "line":
            guard let x1 = p.x1, let y1 = p.y1, let x2 = p.x2, let y2 = p.y2 else { return nil }
            var path = Path()
            path.move(to: CGPoint(x: x1, y: y1))
            path.addLine(to: CGPoint(x: x2, y: y2))
            return path
        case "polygon", "polyline":
            guard let pts = p.points, !pts.isEmpty else { return nil }
            var path = Path()
            var started = false
            for pair in pts where pair.count >= 2 {
                let pt = CGPoint(x: pair[0], y: pair[1])
                if !started {
                    path.move(to: pt)
                    started = true
                } else {
                    path.addLine(to: pt)
                }
            }
            if p.type == "polygon" && started {
                path.closeSubpath()
            }
            return path
        case "path":
            guard let d = p.d else { return nil }
            return SVGPathParser.parse(d)
        default:
            return nil
        }
    }
}

/// Complete, allocation-light SVG path `d` parser supporting absolute & relative
/// `M, L, H, V, C, S, Q, T, A, Z` commands (including elliptical arc-to-cubic conversion).
enum SVGPathParser {
    static func parse(_ d: String) -> Path {
        var path = Path()
        var scanner = ScannerState(d)
        var current = CGPoint.zero
        var subpathStart = CGPoint.zero
        var lastCubicControl: CGPoint? = nil
        var lastQuadControl: CGPoint? = nil
        var activeCommand: Character? = nil

        while true {
            scanner.skipSeparators()
            if scanner.isAtEnd { break }

            if let cmd = scanner.peekCommand() {
                scanner.advance()
                activeCommand = cmd
            } else if activeCommand == nil {
                break
            }

            guard let cmd = activeCommand else { break }
            switch cmd {
            case "M", "m":
                guard let x = scanner.nextNumber(), let y = scanner.nextNumber() else { return path }
                let pt = cmd == "m" ? CGPoint(x: current.x + x, y: current.y + y) : CGPoint(x: x, y: y)
                path.move(to: pt)
                current = pt
                subpathStart = pt
                lastCubicControl = nil
                lastQuadControl = nil
                // Subsequent coordinate pairs after M/m are implicit L/l.
                activeCommand = cmd == "m" ? "l" : "L"

            case "L", "l":
                guard let x = scanner.nextNumber(), let y = scanner.nextNumber() else { return path }
                let pt = cmd == "l" ? CGPoint(x: current.x + x, y: current.y + y) : CGPoint(x: x, y: y)
                path.addLine(to: pt)
                current = pt
                lastCubicControl = nil
                lastQuadControl = nil

            case "H", "h":
                guard let x = scanner.nextNumber() else { return path }
                let pt = CGPoint(x: cmd == "h" ? current.x + x : x, y: current.y)
                path.addLine(to: pt)
                current = pt
                lastCubicControl = nil
                lastQuadControl = nil

            case "V", "v":
                guard let y = scanner.nextNumber() else { return path }
                let pt = CGPoint(x: current.x, y: cmd == "v" ? current.y + y : y)
                path.addLine(to: pt)
                current = pt
                lastCubicControl = nil
                lastQuadControl = nil

            case "C", "c":
                guard let x1 = scanner.nextNumber(), let y1 = scanner.nextNumber(),
                      let x2 = scanner.nextNumber(), let y2 = scanner.nextNumber(),
                      let x = scanner.nextNumber(), let y = scanner.nextNumber() else { return path }
                let rel = cmd == "c"
                let c1 = CGPoint(x: rel ? current.x + x1 : x1, y: rel ? current.y + y1 : y1)
                let c2 = CGPoint(x: rel ? current.x + x2 : x2, y: rel ? current.y + y2 : y2)
                let end = CGPoint(x: rel ? current.x + x : x, y: rel ? current.y + y : y)
                path.addCurve(to: end, control1: c1, control2: c2)
                current = end
                lastCubicControl = c2
                lastQuadControl = nil

            case "S", "s":
                guard let x2 = scanner.nextNumber(), let y2 = scanner.nextNumber(),
                      let x = scanner.nextNumber(), let y = scanner.nextNumber() else { return path }
                let rel = cmd == "s"
                let c1 = lastCubicControl.map {
                    CGPoint(x: 2 * current.x - $0.x, y: 2 * current.y - $0.y)
                } ?? current
                let c2 = CGPoint(x: rel ? current.x + x2 : x2, y: rel ? current.y + y2 : y2)
                let end = CGPoint(x: rel ? current.x + x : x, y: rel ? current.y + y : y)
                path.addCurve(to: end, control1: c1, control2: c2)
                current = end
                lastCubicControl = c2
                lastQuadControl = nil

            case "Q", "q":
                guard let x1 = scanner.nextNumber(), let y1 = scanner.nextNumber(),
                      let x = scanner.nextNumber(), let y = scanner.nextNumber() else { return path }
                let rel = cmd == "q"
                let ctrl = CGPoint(x: rel ? current.x + x1 : x1, y: rel ? current.y + y1 : y1)
                let end = CGPoint(x: rel ? current.x + x : x, y: rel ? current.y + y : y)
                path.addQuadCurve(to: end, control: ctrl)
                current = end
                lastQuadControl = ctrl
                lastCubicControl = nil

            case "T", "t":
                guard let x = scanner.nextNumber(), let y = scanner.nextNumber() else { return path }
                let rel = cmd == "t"
                let ctrl = lastQuadControl.map {
                    CGPoint(x: 2 * current.x - $0.x, y: 2 * current.y - $0.y)
                } ?? current
                let end = CGPoint(x: rel ? current.x + x : x, y: rel ? current.y + y : y)
                path.addQuadCurve(to: end, control: ctrl)
                current = end
                lastQuadControl = ctrl
                lastCubicControl = nil

            case "A", "a":
                guard let rx = scanner.nextNumber(), let ry = scanner.nextNumber(),
                      let xAxisRotation = scanner.nextNumber(),
                      let largeArcFlag = scanner.nextFlag(),
                      let sweepFlag = scanner.nextFlag(),
                      let x = scanner.nextNumber(), let y = scanner.nextNumber() else { return path }
                let rel = cmd == "a"
                let end = CGPoint(x: rel ? current.x + x : x, y: rel ? current.y + y : y)
                addSVGArc(
                    to: &path,
                    from: current,
                    to: end,
                    rx: abs(rx),
                    ry: abs(ry),
                    xAxisRotationDeg: xAxisRotation,
                    largeArc: largeArcFlag,
                    sweep: sweepFlag
                )
                current = end
                lastCubicControl = nil
                lastQuadControl = nil

            case "Z", "z":
                path.closeSubpath()
                current = subpathStart
                lastCubicControl = nil
                lastQuadControl = nil
                activeCommand = nil

            default:
                return path
            }
        }
        return path
    }

    /// W3C SVG 1.1 F.6.5 / F.6.6 endpoint-to-center elliptical arc conversion
    /// approximated by ≤ 90° cubic Bézier segments.
    private static func addSVGArc(
        to path: inout Path,
        from p1: CGPoint,
        to p2: CGPoint,
        rx rxIn: Double,
        ry ryIn: Double,
        xAxisRotationDeg: Double,
        largeArc: Bool,
        sweep: Bool
    ) {
        if p1 == p2 { return }
        guard rxIn > 0, ryIn > 0 else {
            path.addLine(to: p2)
            return
        }

        let phi = xAxisRotationDeg * .pi / 180.0
        let cosPhi = cos(phi)
        let sinPhi = sin(phi)

        let dx2 = (Double(p1.x) - Double(p2.x)) / 2.0
        let dy2 = (Double(p1.y) - Double(p2.y)) / 2.0
        let x1p = cosPhi * dx2 + sinPhi * dy2
        let y1p = -sinPhi * dx2 + cosPhi * dy2

        var rx = rxIn
        var ry = ryIn
        let rxSq = rx * rx
        let rySq = ry * ry
        let x1pSq = x1p * x1p
        let y1pSq = y1p * y1p

        let lambda = x1pSq / rxSq + y1pSq / rySq
        if lambda > 1 {
            let root = sqrt(lambda)
            rx *= root
            ry *= root
        }

        let rx2 = rx * rx
        let ry2 = ry * ry
        let num = max(0, rx2 * ry2 - rx2 * y1pSq - ry2 * x1pSq)
        let den = max(rx2 * y1pSq + ry2 * x1pSq, 1e-12)
        let sign: Double = (largeArc == sweep) ? -1.0 : 1.0
        let factor = sign * sqrt(num / den)

        let cxp = factor * (rx * y1p) / ry
        let cyp = factor * -(ry * x1p) / rx

        let cx = cosPhi * cxp - sinPhi * cyp + (Double(p1.x) + Double(p2.x)) / 2.0
        let cy = sinPhi * cxp + cosPhi * cyp + (Double(p1.y) + Double(p2.y)) / 2.0

        func vectorAngle(_ ux: Double, _ uy: Double, _ vx: Double, _ vy: Double) -> Double {
            let dot = ux * vx + uy * vy
            let mag = max(sqrt(ux * ux + uy * uy) * sqrt(vx * vx + vy * vy), 1e-12)
            let clamped = min(1, max(-1, dot / mag))
            let sign = (ux * vy - uy * vx) < 0 ? -1.0 : 1.0
            return sign * acos(clamped)
        }

        let ux = (x1p - cxp) / rx
        let uy = (y1p - cyp) / ry
        let vx = (-x1p - cxp) / rx
        let vy = (-y1p - cyp) / ry

        let theta1 = vectorAngle(1, 0, ux, uy)
        var dTheta = vectorAngle(ux, uy, vx, vy)
        if !sweep && dTheta > 0 {
            dTheta -= 2 * .pi
        } else if sweep && dTheta < 0 {
            dTheta += 2 * .pi
        }

        let segmentCount = max(1, Int(ceil(abs(dTheta) / (.pi / 2.0))))
        let delta = dTheta / Double(segmentCount)
        let alpha = (4.0 / 3.0) * tan(delta / 4.0)

        for i in 0..<segmentCount {
            let a1 = theta1 + Double(i) * delta
            let a2 = a1 + delta
            let cos1 = cos(a1), sin1 = sin(a1)
            let cos2 = cos(a2), sin2 = sin(a2)

            let e1x = cos1 - alpha * sin1
            let e1y = sin1 + alpha * cos1
            let e2x = cos2 + alpha * sin2
            let e2y = sin2 - alpha * cos2

            func mapPoint(_ x: Double, _ y: Double) -> CGPoint {
                let px = rx * x
                let py = ry * y
                return CGPoint(
                    x: cosPhi * px - sinPhi * py + cx,
                    y: sinPhi * px + cosPhi * py + cy
                )
            }

            path.addCurve(
                to: mapPoint(cos2, sin2),
                control1: mapPoint(e1x, e1y),
                control2: mapPoint(e2x, e2y)
            )
        }
    }

    private struct ScannerState {
        private let chars: [Character]
        private var index = 0

        init(_ string: String) {
            self.chars = Array(string)
        }

        var isAtEnd: Bool { index >= chars.count }

        mutating func skipSeparators() {
            while index < chars.count, chars[index].isWhitespace || chars[index] == "," {
                index += 1
            }
        }

        func peekCommand() -> Character? {
            guard index < chars.count else { return nil }
            let ch = chars[index]
            return ch.isLetter ? ch : nil
        }

        mutating func advance() {
            index += 1
        }

        mutating func nextFlag() -> Bool? {
            skipSeparators()
            guard index < chars.count else { return nil }
            let ch = chars[index]
            if ch == "0" { index += 1; return false }
            if ch == "1" { index += 1; return true }
            return nil
        }

        mutating func nextNumber() -> Double? {
            skipSeparators()
            guard index < chars.count else { return nil }
            let start = index
            if chars[index] == "+" || chars[index] == "-" {
                index += 1
            }
            var hasDot = false
            var hasDigits = false
            while index < chars.count {
                let ch = chars[index]
                if ch.isNumber {
                    hasDigits = true
                    index += 1
                } else if ch == "." && !hasDot {
                    hasDot = true
                    index += 1
                } else {
                    break
                }
            }
            if hasDigits, index < chars.count, (chars[index] == "e" || chars[index] == "E") {
                index += 1
                if index < chars.count, (chars[index] == "+" || chars[index] == "-") {
                    index += 1
                }
                while index < chars.count, chars[index].isNumber {
                    index += 1
                }
            }
            guard hasDigits else {
                index = start
                return nil
            }
            return Double(String(chars[start..<index]))
        }
    }
}
