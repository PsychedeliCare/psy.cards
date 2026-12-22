import SwiftUI

/// Animated Liquid Glass lotus splash screen: the centre Dissociative card with
/// the bold symmetrical Ψ appears first, followed by the six side category
/// petals blooming outward pair-by-pair and the PSY.CARDS wordmark rising below.
struct SplashScreenView: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var startDate = Date()

    private static let totalDuration: TimeInterval = 1.45

    var body: some View {
        TimelineView(.animation(paused: reduceMotion)) { context in
            let elapsed = reduceMotion
                ? Self.totalDuration
                : context.date.timeIntervalSince(startDate)

            ZStack {
                splashBackdrop(t: elapsed)

                VStack(spacing: 22) {
                    LotusBloomCanvas(elapsed: elapsed)
                        .frame(width: 220, height: 170)

                    wordmark(t: elapsed)
                }
                .offset(y: -8)
            }
        }
        .ignoresSafeArea()
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("psy.cards")
        .onAppear {
            startDate = Date()
        }
    }

    @ViewBuilder
    private func splashBackdrop(t: TimeInterval) -> some View {
        let aura = Self.easeOutCubic(Self.progress(t, start: 0.35, duration: 0.9))
        ZStack {
            LinearGradient(
                colors: [Color(hex: 0x131A26), PsyCardsColors.ink],
                startPoint: .top,
                endPoint: .bottom
            )
            RadialGradient(
                colors: [
                    PsyCardsColors.dissociative.opacity(0.18 * aura),
                    PsyCardsColors.opioid.opacity(0.07 * aura),
                    .clear,
                ],
                center: .init(x: 0.5, y: 0.44),
                startRadius: 8,
                endRadius: 290
            )
        }
    }

    @ViewBuilder
    private func wordmark(t: TimeInterval) -> some View {
        let p = Self.easeOutCubic(Self.progress(t, start: 0.68, duration: 0.55))
        HStack(spacing: 0) {
            Text("PSY")
            Text(".")
                .foregroundStyle(PsyCardsColors.dissociative)
            Text("CARDS")
        }
        .font(.system(size: 24, weight: .black, design: .default))
        .tracking(1.6)
        .foregroundStyle(PsyCardsColors.fg)
        .opacity(p)
        .offset(y: (1 - p) * 10)
    }

    // MARK: Timing curves

    fileprivate static func clamp(_ v: Double, _ lo: Double = 0, _ hi: Double = 1) -> Double {
        min(hi, max(lo, v))
    }

    fileprivate static func progress(_ t: Double, start: Double, duration: Double) -> Double {
        clamp((t - start) / duration)
    }

    fileprivate static func easeOutCubic(_ p: Double) -> Double {
        1 - pow(1 - p, 3)
    }

    fileprivate static func spring(_ p: Double, damping: Double = 5.8, frequency: Double = 6.5) -> Double {
        if p <= 0 { return 0 }
        if p >= 1 { return 1 }
        return 1 - exp(-damping * p) * cos(frequency * p) * pow(1 - p, 0.2)
    }
}

private struct LotusBloomCanvas: View {
    let elapsed: TimeInterval

    private struct TierSpec {
        let roll: Double
        let arc: Double
        let pivot: Double
        let x: Double
        let y: Double
        let scale: Double
    }

    private static let tiers: [TierSpec] = [
        .init(roll: 0.00, arc: 0.00, pivot: 0.42, x: 0.00, y: 0.455, scale: 1.03),
        .init(roll: 0.50, arc: 0.14, pivot: 0.10, x: 0.05, y: 0.365, scale: 0.86),
        .init(roll: 0.96, arc: 0.24, pivot: 0.11, x: 0.17, y: 0.365, scale: 0.84),
        .init(roll: 1.38, arc: 0.32, pivot: 0.07, x: 0.39, y: 0.375, scale: 0.78),
    ]

    private static let palette: [(hi: Color, mid: Color, lo: Color)] = [
        (Color(hex: 0xFFA26B), Color(hex: 0xF47A42), Color(hex: 0xD85E2B)), // stimulant
        (Color(hex: 0xFFD26A), Color(hex: 0xF9BA3F), Color(hex: 0xDF9E24)), // empathogen
        (Color(hex: 0xB8E07A), Color(hex: 0x99C659), Color(hex: 0x7CAA3E)), // psychedelic
        (Color(hex: 0x8CCBFF), Color(hex: 0x63ADDD), Color(hex: 0x458FC0)), // dissociative
        (Color(hex: 0xAAB0EA), Color(hex: 0x898CC8), Color(hex: 0x6E71AE)), // depressant
        (Color(hex: 0xD8A2DA), Color(hex: 0xB881B9), Color(hex: 0x9A649B)), // opioid
        (Color(hex: 0xFA7BB0), Color(hex: 0xDD568C), Color(hex: 0xBE3B70)), // cannabinoid
    ]

    private static let drawOrder = [-3, 3, -2, 2, -1, 1, 0]

    var body: some View {
        Canvas(rendersAsynchronously: true) { ctx, size in
            let scale = min(size.width / 256.0, size.height / 180.0)
            let cx = size.width / 2.0
            let baseY = size.height * 0.86

            let heroP = SplashScreenView.progress(elapsed, start: 0.04, duration: 0.44)
            let heroAlpha = SplashScreenView.easeOutCubic(heroP)
            let heroLift = (1.0 - heroAlpha) * 12.0 * scale
            let heroScale = 0.88 + 0.12 * SplashScreenView.spring(heroP, damping: 6.4, frequency: 5.2)

            let psiP = SplashScreenView.progress(elapsed, start: 0.16, duration: 0.40)
            let psiAlpha = SplashScreenView.easeOutCubic(psiP)
            let psiScale = 0.78 + 0.22 * SplashScreenView.spring(psiP, damping: 6.2, frequency: 5.5)

            for index in Self.drawOrder {
                let tier = abs(index)
                let colorIdx = index + 3
                let shades = Self.palette[colorIdx]

                if tier == 0 {
                    guard heroAlpha > 0.002 else { continue }
                    var heroCtx = ctx
                    heroCtx.opacity = heroAlpha
                    let anchorY = baseY - 52.0 * scale
                    heroCtx.translateBy(x: cx, y: anchorY + heroLift)
                    heroCtx.scaleBy(x: heroScale, y: heroScale)
                    heroCtx.translateBy(x: -cx, y: -anchorY)

                    let pose = Self.poseForCard(index: 0, open: 1.0)
                    let cardPath = Self.curvedCardPath(pose: pose, inset: 0, cx: cx, baseY: baseY, unitScale: 62.5 * scale)
                    let bevelPath = Self.curvedCardPath(pose: pose, inset: 0.055, cx: cx, baseY: baseY, unitScale: 62.5 * scale)

                    Self.drawGlassCard(in: &heroCtx, path: cardPath, shades: shades, alpha: 0.78, strokeWidth: 2.4 * scale)
                    heroCtx.stroke(bevelPath, with: .color(.white.opacity(0.24)), style: StrokeStyle(lineWidth: 1.1 * scale, lineJoin: .round))

                    if psiAlpha > 0.002 {
                        let psiCenterY = baseY - 62.5 * scale
                        let psi = Self.psiPath(cx: cx, cy: psiCenterY, scale: 1.03 * scale * psiScale)
                        heroCtx.fill(psi, with: .color(.white.opacity(psiAlpha)))
                    }
                } else {
                    let start = 0.46 + Double(tier - 1) * 0.17
                    let p = SplashScreenView.progress(elapsed, start: start, duration: 0.78)
                    guard p > 0.002 else { continue }
                    let open = SplashScreenView.spring(p)
                    let alpha = SplashScreenView.easeOutCubic(SplashScreenView.clamp(p * 3.2))

                    var petalCtx = ctx
                    petalCtx.opacity = alpha
                    let pose = Self.poseForCard(index: index, open: open)
                    let cardPath = Self.curvedCardPath(pose: pose, inset: 0, cx: cx, baseY: baseY, unitScale: 62.5 * scale)
                    Self.drawGlassCard(in: &petalCtx, path: cardPath, shades: shades, alpha: 0.72, strokeWidth: 1.95 * scale)
                }
            }
        }
    }

    private static func drawGlassCard(
        in ctx: inout GraphicsContext,
        path: Path,
        shades: (hi: Color, mid: Color, lo: Color),
        alpha: Double,
        strokeWidth: Double
    ) {
        let rect = path.boundingRect
        let grad = Gradient(stops: [
            .init(color: shades.hi.opacity(alpha), location: 0.0),
            .init(color: shades.mid.opacity(alpha), location: 0.48),
            .init(color: shades.lo.opacity(alpha), location: 1.0),
        ])
        ctx.fill(
            path,
            with: .linearGradient(
                grad,
                startPoint: CGPoint(x: rect.maxX, y: rect.minY),
                endPoint: CGPoint(x: rect.minX, y: rect.maxY)
            )
        )
        let sheen = Gradient(stops: [
            .init(color: .white.opacity(0.30), location: 0.0),
            .init(color: .white.opacity(0.05), location: 0.36),
            .init(color: .clear, location: 0.76),
            .init(color: .white.opacity(0.14), location: 1.0),
        ])
        ctx.fill(
            path,
            with: .linearGradient(
                sheen,
                startPoint: CGPoint(x: rect.midX, y: rect.minY),
                endPoint: CGPoint(x: rect.midX, y: rect.maxY)
            )
        )
        let fresnel = Gradient(stops: [
            .init(color: .white.opacity(0.95), location: 0.0),
            .init(color: .white.opacity(0.50), location: 0.48),
            .init(color: .white.opacity(0.88), location: 1.0),
        ])
        ctx.stroke(
            path,
            with: .linearGradient(
                fresnel,
                startPoint: CGPoint(x: rect.minX, y: rect.minY),
                endPoint: CGPoint(x: rect.maxX, y: rect.maxY)
            ),
            style: StrokeStyle(lineWidth: strokeWidth, lineJoin: .round)
        )
    }

    private static func poseForCard(index: Int, open: Double) -> TierSpec {
        let tier = abs(index)
        let side = index < 0 ? 1.0 : -1.0
        let target = tiers[tier]
        let centre = tiers[0]
        func lerp(_ a: Double, _ b: Double, _ t: Double) -> Double { a + (b - a) * t }
        return TierSpec(
            roll: side * target.roll * open,
            arc: side * target.arc * open,
            pivot: lerp(centre.pivot, target.pivot, open),
            x: lerp(centre.x, target.x * -side, open),
            y: lerp(centre.y, target.y, open),
            scale: lerp(centre.scale * 0.90, target.scale, open)
        )
    }

    private static func curvedCardPath(pose: TierSpec, inset: Double, cx: Double, baseY: Double, unitScale: Double) -> Path {
        let w = 1.0 - inset * 2.0
        let h = 1.72 - inset * 2.0
        let r = max(0.04, 0.135 - inset * 0.85)
        let vShift = inset
        let cornerSegs = 6
        let sideSegs = 12

        var local: [(Double, Double)] = []
        local.reserveCapacity((cornerSegs + 1) * 4 + (sideSegs - 1) * 2)

        for i in 0...cornerSegs {
            let a = .pi + (Double(i) / Double(cornerSegs)) * (.pi / 2.0)
            local.append((-w / 2.0 + r + r * cos(a), vShift + r + r * sin(a)))
        }
        for i in 0...cornerSegs {
            let a = -.pi / 2.0 + (Double(i) / Double(cornerSegs)) * (.pi / 2.0)
            local.append((w / 2.0 - r + r * cos(a), vShift + r + r * sin(a)))
        }
        for i in 1..<sideSegs {
            local.append((w / 2.0, vShift + r + ((h - 2.0 * r) * Double(i)) / Double(sideSegs)))
        }
        for i in 0...cornerSegs {
            let a = (Double(i) / Double(cornerSegs)) * (.pi / 2.0)
            local.append((w / 2.0 - r + r * cos(a), vShift + h - r + r * sin(a)))
        }
        for i in 0...cornerSegs {
            let a = .pi / 2.0 + (Double(i) / Double(cornerSegs)) * (.pi / 2.0)
            local.append((-w / 2.0 + r + r * cos(a), vShift + h - r + r * sin(a)))
        }
        for i in stride(from: sideSegs - 1, through: 1, by: -1) {
            local.append((-w / 2.0, vShift + r + ((h - 2.0 * r) * Double(i)) / Double(sideSegs)))
        }

        let cr = cos(pose.roll)
        let sr = sin(pose.roll)
        var path = Path()
        for (idx, pt) in local.enumerated() {
            var x = pt.0
            var y = pt.1 - pose.pivot
            if abs(pose.arc) > 1e-5 {
                let rad = 1.0 / pose.arc
                let ang = y * pose.arc
                let rho = rad - x
                x = rad - rho * cos(ang)
                y = rho * sin(ang)
            }
            let rx = x * cr - y * sr
            let ry = x * sr + y * cr
            let wx = rx * pose.scale + pose.x
            let wy = ry * pose.scale + pose.y
            let p = CGPoint(x: cx + wx * unitScale, y: baseY - wy * unitScale)
            if idx == 0 { path.move(to: p) } else { path.addLine(to: p) }
        }
        path.closeSubpath()
        return path
    }

    private static func psiPath(cx: Double, cy: Double, scale: Double) -> Path {
        func pt(_ dx: Double, _ dy: Double) -> CGPoint {
            CGPoint(x: cx + dx * scale, y: cy + dy * scale)
        }
        var p = Path()
        p.move(to: pt(-3.3, -22.5))
        p.addCurve(to: pt(0, -26.0), control1: pt(-3.3, -24.6), control2: pt(-1.85, -26.0))
        p.addCurve(to: pt(3.3, -22.5), control1: pt(1.85, -26.0), control2: pt(3.3, -24.6))
        p.addLine(to: pt(3.3, 5.4))
        p.addCurve(to: pt(13.3, -8.0), control1: pt(9.2, 4.5), control2: pt(13.0, -0.1))
        p.addCurve(to: pt(18.0, -19.2), control1: pt(13.5, -12.6), control2: pt(15.0, -16.5))
        p.addCurve(to: pt(22.4, -18.5), control1: pt(19.4, -20.5), control2: pt(21.6, -20.1))
        p.addCurve(to: pt(21.5, -13.9), control1: pt(23.1, -17.1), control2: pt(22.7, -15.4))
        p.addCurve(to: pt(19.2, -6.0), control1: pt(20.0, -12.0), control2: pt(19.4, -9.4))
        p.addCurve(to: pt(3.3, 12.6), control1: pt(18.7, 5.5), control2: pt(11.8, 11.8))
        p.addLine(to: pt(3.3, 22.5))
        p.addCurve(to: pt(0, 26.0), control1: pt(3.3, 24.6), control2: pt(1.85, 26.0))
        p.addCurve(to: pt(-3.3, 22.5), control1: pt(-1.85, 26.0), control2: pt(-3.3, 24.6))
        p.addLine(to: pt(-3.3, 12.6))
        p.addCurve(to: pt(-19.2, -6.0), control1: pt(-11.8, 11.8), control2: pt(-18.7, 5.5))
        p.addCurve(to: pt(-21.5, -13.9), control1: pt(-19.4, -9.4), control2: pt(-20.0, -12.0))
        p.addCurve(to: pt(-22.4, -18.5), control1: pt(-22.7, -15.4), control2: pt(-23.1, -17.1))
        p.addCurve(to: pt(-18.0, -19.2), control1: pt(-21.6, -20.1), control2: pt(-19.4, -20.5))
        p.addCurve(to: pt(-13.3, -8.0), control1: pt(-15.0, -16.5), control2: pt(-13.5, -12.6))
        p.addCurve(to: pt(-3.3, 5.4), control1: pt(-13.0, -0.1), control2: pt(-9.2, 4.5))
        p.closeSubpath()
        return p
    }
}
