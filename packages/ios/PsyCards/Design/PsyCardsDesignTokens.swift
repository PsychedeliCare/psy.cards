import SwiftUI

enum PsyCardsColors {
    static let ink = Color(hex: 0x0B0B0C)
    static let ink2 = Color(hex: 0x141416)
    static let ink3 = Color(hex: 0x1D1D20)
    static let fg = Color(hex: 0xF5F5F5)
    static let fgMute = Color(hex: 0xA6A6AA)

    static let stimulant = Color(hex: 0xF47A42)
    static let empathogen = Color(hex: 0xF9BA3F)
    static let psychedelic = Color(hex: 0x99C659)
    static let dissociative = Color(hex: 0x63ADDD)
    static let depressant = Color(hex: 0x898CC8)
    static let opioid = Color(hex: 0xB881B9)
    static let cannabinoid = Color(hex: 0xDD568C)
    static let antidepressant = Color(hex: 0x7D8BBD)
    static let mixture = Color(hex: 0xE862C4)
    static let nonPsychoactive = Color(hex: 0x3AC2A0)

    static let safe = Color(hex: 0x35AFFF)
    static let synergy = Color(hex: 0x0A89DD)
    static let decrease = Color(hex: 0x006CB3)
    static let caution = Color(hex: 0xD5C625)
    static let unsafe = Color(hex: 0xD98427)
    static let dangerous = Color(hex: 0xD12128)
    static let serotoninSyndrome = Color(hex: 0xB11F57)
    static let unknown = Color(hex: 0x6F6F6F)

    // Unreviewed / extension visual language (web global.css)
    static let unreviewedBadgeBg = caution.opacity(0.14)
    static let unreviewedBadgeBorder = caution.opacity(0.48)
    static let unreviewedBadgeFg = Color(hex: 0xF4E88A)
    static let unreviewedCellOpacity = 0.62
    static let unreviewedCardOpacity = 0.78

    static func group(_ name: String) -> Color {
        switch name {
        case "stimulant": stimulant
        case "empathogen": empathogen
        case "psychedelic": psychedelic
        case "dissociative": dissociative
        case "depressant": depressant
        case "opioid": opioid
        case "cannabinoid": cannabinoid
        case "antidepressant": antidepressant
        case "mixture": mixture
        case "non-psychoactive": nonPsychoactive
        default: fgMute
        }
    }

    static func effectCategory(_ category: String) -> Color {
        switch category {
        case "visual": psychedelic
        case "cognitive": dissociative
        case "physical": stimulant
        case "auditory": empathogen
        case "tactile": cannabinoid
        case "disconnective": depressant
        case "transpersonal": opioid
        case "multisensory": safe
        default: fgMute
        }
    }

    static func status(_ key: String) -> Color {
        switch key {
        case "safe": safe
        case "synergy": synergy
        case "decrease": decrease
        case "caution": caution
        case "unsafe": unsafe
        case "dangerous": dangerous
        case "serotoninsyndrome": serotoninSyndrome
        default: unknown
        }
    }

    /// Formats special chemical display names (web `CardFront`: `N2O` -> `N₂O`).
    static func formattedDisplayName(_ raw: String) -> String {
        raw == "N2O" ? "N₂O" : raw
    }

    // Dose level palette — mirrors packages/web/src/lib/dose-chart.ts
    static let doseThreshold = Color(hex: 0x38BDF8)
    static let doseLight = Color(hex: 0x4ADE80)
    static let doseCommon = Color(hex: 0xFACC15)
    static let doseStrong = Color(hex: 0xFB923C)
    static let doseHeavy = Color(hex: 0xF87171)
    static let doseDangerous = Color(hex: 0xDC2626)
    static let doseFatal = Color(hex: 0x7F1D1D)

    static func doseLevel(_ name: String) -> Color {
        switch name.lowercased() {
        case "threshold": doseThreshold
        case "light": doseLight
        case "common": doseCommon
        case "strong": doseStrong
        case "heavy": doseHeavy
        case "dangerous": doseDangerous
        case "fatal": doseFatal
        default: fgMute
        }
    }

    // MARK: Card surfaces (web styles/substance-card.css)

    /// Card face: ink-2 with a 5% wash of the category hue (desaturated for unreviewed).
    static func face(_ group: String, unreviewed: Bool = false) -> Color {
        let hue = self.group(group)
        let mixed = unreviewed ? ink3.mix(with: hue, by: 0.34, in: .perceptual) : hue
        return ink2.mix(with: mixed, by: 0.055, in: .perceptual)
    }

    /// Face surface per card side (front slightly brighter than back, matching `substance-card.css`).
    static func cardFace(_ group: String, side: CardSide, unreviewed: Bool = false) -> Color {
        let hue = self.group(group)
        let mixed = unreviewed ? ink3.mix(with: hue, by: 0.34, in: .perceptual) : hue
        if side == .back {
            return Color(hex: 0x0C0C0E).mix(with: mixed, by: 0.04, in: .perceptual)
        }
        return ink2.mix(with: mixed, by: 0.05, in: .perceptual)
    }

    /// Deepened, saturated outer frame hue for front cards and popovers.
    static func frameHue(_ group: String, unreviewed: Bool = false) -> Color {
        let base = self.group(group)
        if unreviewed {
            return Color(hex: 0x4D4E55).mix(with: base, by: 0.28, in: .perceptual)
        }
        return base.mix(with: .black, by: 0.26, in: .perceptual)
    }

    /// Darkened outer frame hue for card reverse faces.
    static func backFrameHue(_ group: String, unreviewed: Bool = false) -> Color {
        let base = self.group(group)
        if unreviewed {
            return Color(hex: 0x26272C).mix(with: base, by: 0.18, in: .perceptual)
        }
        return Color(hex: 0x18181D).mix(with: base, by: 0.42, in: .perceptual)
    }

    /// 155° gradient for the coloured outer frame wrapping substance cards and popovers.
    static func frameGradient(_ group: String, side: CardSide = .front, unreviewed: Bool = false) -> LinearGradient {
        let hue = side == .back ? backFrameHue(group, unreviewed: unreviewed) : frameHue(group, unreviewed: unreviewed)
        if side == .front && group == "mixture" && !unreviewed {
            return LinearGradient(
                stops: [
                    .init(color: hue.mix(with: dissociative, by: 0.22, in: .perceptual), location: 0),
                    .init(color: hue, location: 0.48),
                    .init(color: hue.mix(with: empathogen, by: 0.20, in: .perceptual), location: 1),
                ],
                startPoint: .topLeading,
                endPoint: .bottomTrailing
            )
        }
        let darkenTop = side == .back ? 0.08 : 0.05
        let darkenBottom = side == .back ? 0.18 : 0.14
        return LinearGradient(
            stops: [
                .init(color: hue.mix(with: .black, by: darkenTop, in: .perceptual), location: 0),
                .init(color: hue, location: 0.44),
                .init(color: hue.mix(with: .black, by: darkenBottom, in: .perceptual), location: 1),
            ],
            startPoint: .topLeading,
            endPoint: .bottomTrailing
        )
    }

    /// Narrow outer frame gradient for an arbitrary hue (used by list rows and combo cards).
    static func narrowFrameGradient(_ baseHue: Color, unreviewed: Bool = false) -> LinearGradient {
        let hue = unreviewed
            ? Color(hex: 0x4D4E55).mix(with: baseHue, by: 0.28, in: .perceptual)
            : baseHue.mix(with: .black, by: 0.26, in: .perceptual)
        return LinearGradient(
            stops: [
                .init(color: hue.mix(with: .black, by: 0.05, in: .perceptual), location: 0),
                .init(color: hue, location: 0.44),
                .init(color: hue.mix(with: .black, by: 0.14, in: .perceptual), location: 1),
            ],
            startPoint: .topLeading,
            endPoint: .bottomTrailing
        )
    }

    static let tile = fg.opacity(0.045)
    static let tileEdge = fg.opacity(0.08)
    static let faceEdge = fg.opacity(0.13)
    static let inkSoft = fg.opacity(0.84)

    /// Dependence meter, one colour per level (1 = very low … 5 = very high).
    static func dependence(_ level: Int) -> Color {
        switch level {
        case 1: Color(hex: 0x4ADE80)
        case 2: Color(hex: 0xA3E635)
        case 3: Color(hex: 0xFACC15)
        case 4: Color(hex: 0xFB923C)
        default: Color(hex: 0xEF4444)
        }
    }

    /// Toxicity margin track: red ≤ 5×, green at 1000× on a log scale.
    static let marginGradient = Gradient(stops: [
        .init(color: Color(hue: 0, saturation: 0.72, lightness: 0.50), location: 0),
        .init(color: Color(hue: 0, saturation: 0.72, lightness: 0.50), location: 0.23),
        .init(color: Color(hue: 17, saturation: 0.80, lightness: 0.52), location: 0.333),
        .init(color: Color(hue: 45, saturation: 0.85, lightness: 0.52), location: 0.5),
        .init(color: Color(hue: 73, saturation: 0.70, lightness: 0.48), location: 0.667),
        .init(color: Color(hue: 130, saturation: 0.60, lightness: 0.45), location: 1),
    ])

    /// Gable chart bar hue: red (≤ 5×) to green (1000×), same log scale as the meter.
    static func marginHue(_ ratio: Double) -> Double {
        (min(1, max(0, (log10(ratio) - 0.7) / 2.3)) * 130).rounded()
    }

    static let emergency = Color(hex: 0xEF4444)
    static let emergencyStrong = Color(hex: 0xDC2626)
    static let emergencyInk = Color(hex: 0xFECACA)
    static let emergencyIcon = Color(hex: 0xF87171)
    static let emergencyMarker = Color(hex: 0xFCA5A5)
    static let riskIcon = Color(hex: 0xFDBA74)
    static let riskIconWell = Color(hex: 0xF97316).opacity(0.18)

    /// Readable text on top of a status or category colour (web `--hue-ink`).
    static func ink(onStatus key: String) -> Color {
        ["decrease", "dangerous", "serotoninsyndrome", "unknown"].contains(key) ? .white : ink
    }

    static func groupSymbol(_ name: String) -> String {
        switch name {
        case "stimulant": "bolt.fill"
        case "empathogen": "heart.fill"
        case "psychedelic": "sparkles"
        case "dissociative": "cloud.fill"
        case "depressant": "moon.zzz.fill"
        case "opioid": "pills.fill"
        case "cannabinoid": "leaf.fill"
        case "antidepressant": "brain.head.profile"
        case "mixture": "flask.fill"
        case "non-psychoactive": "drop.fill"
        default: "circle.hexagongrid.fill"
        }
    }

    static func groupGradient(_ name: String) -> LinearGradient {
        let base = group(name)
        return LinearGradient(
            colors: [base, base.mix(with: .black, by: 0.35)],
            startPoint: .topLeading,
            endPoint: .bottomTrailing
        )
    }

    static func statusSymbol(_ icon: String) -> String {
        switch icon {
        case "arrow-fat-line-up": "arrow.up"
        case "arrow-fat-line-right": "arrow.right"
        case "arrow-fat-line-down": "arrow.down"
        case "warning": "exclamationmark.triangle.fill"
        case "heartbeat": "heart.fill"
        case "warning-octagon": "xmark.octagon.fill"
        case "flash": "bolt.fill"
        default: "questionmark"
        }
    }
}

struct PsyCardsBrandLabel: View {
    var size: CGFloat = 26

    var body: some View {
        HStack(spacing: 8) {
            Image("Logo")
                .resizable()
                .scaledToFit()
                .frame(width: size, height: size)
                .clipShape(.rect(cornerRadius: size * 0.22, style: .continuous))
                .accessibilityHidden(true)
            Text("psy.cards")
                .font(.headline.weight(.bold))
                .foregroundStyle(PsyCardsColors.fg)
        }
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isHeader)
        .accessibilityLabel("psy.cards")
    }
}

private struct PsyCardsSheetModifier: ViewModifier {
    @Environment(\.accessibilityReduceTransparency) private var reduceTransparency
    let detents: Set<PresentationDetent>

    func body(content: Content) -> some View {
        content
            .presentationDetents(detents)
            .presentationDragIndicator(.visible)
            .presentationCornerRadius(32)
            .presentationSizing(.page)
            .presentationBackground {
                if reduceTransparency {
                    Rectangle().fill(PsyCardsColors.ink2)
                } else {
                    Rectangle()
                        .fill(.regularMaterial)
                        .overlay(PsyCardsColors.ink2.opacity(0.45))
                }
            }
    }
}

extension View {
    /// Full-width, high sheet — page-sized so iPad does not present a narrow centered card.
    func psyCardsSheetPresentation(detents: Set<PresentationDetent> = [.large]) -> some View {
        modifier(PsyCardsSheetModifier(detents: detents))
    }
}

/// Shared screen background: deep ink base with a soft accent glow.
struct PsyCardsBackground: View {
    var accent: Color = PsyCardsColors.fg

    var body: some View {
        ZStack {
            LinearGradient(
                colors: [PsyCardsColors.ink2, PsyCardsColors.ink],
                startPoint: .top,
                endPoint: .bottom
            )
            RadialGradient(
                colors: [accent.opacity(0.18), .clear],
                center: .init(x: 0.15, y: -0.1),
                startRadius: 0,
                endRadius: 520
            )
            RadialGradient(
                colors: [accent.opacity(0.08), .clear],
                center: .init(x: 1.05, y: 0.45),
                startRadius: 0,
                endRadius: 420
            )
        }
        .ignoresSafeArea()
    }
}

enum PsyCardsRadius {
    static let s: CGFloat = 10
    static let m: CGFloat = 16
    static let l: CGFloat = 24
    static let xl: CGFloat = 32
}

enum PsyCardsSpacing {
    static let xs: CGFloat = 6
    static let s: CGFloat = 10
    static let m: CGFloat = 16
    static let l: CGFloat = 24
    static let xl: CGFloat = 32
}

extension Color {
    /// CSS `hsl()` — hue in degrees, saturation and lightness 0–1.
    init(hue: Double, saturation: Double, lightness: Double, opacity: Double = 1) {
        let c = (1 - abs(2 * lightness - 1)) * saturation
        let h = (hue.truncatingRemainder(dividingBy: 360) + 360).truncatingRemainder(dividingBy: 360) / 60
        let x = c * (1 - abs(h.truncatingRemainder(dividingBy: 2) - 1))
        let (r, g, b): (Double, Double, Double) = switch h {
        case ..<1: (c, x, 0)
        case ..<2: (x, c, 0)
        case ..<3: (0, c, x)
        case ..<4: (0, x, c)
        case ..<5: (x, 0, c)
        default: (c, 0, x)
        }
        let m = lightness - c / 2
        self.init(.sRGB, red: r + m, green: g + m, blue: b + m, opacity: opacity)
    }

    /// `#rrggbb` strings from the data pack (dose level colours).
    init(hexString: String) {
        let digits = hexString.trimmingCharacters(in: CharacterSet(charactersIn: "#"))
        self.init(hex: UInt32(digits, radix: 16) ?? 0x888888)
    }

    init(hex: UInt32, opacity: Double = 1) {
        let r = Double((hex >> 16) & 0xFF) / 255
        let g = Double((hex >> 8) & 0xFF) / 255
        let b = Double(hex & 0xFF) / 255
        self.init(.sRGB, red: r, green: g, blue: b, opacity: opacity)
    }
}
