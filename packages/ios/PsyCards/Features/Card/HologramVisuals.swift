import SwiftUI
import UIKit

/// Pre-renders tinted holographic foil `UIImage` textures once per `(slug, variant)`
/// into an `NSCache` so 3D card flips composite a single static Metal texture
/// with zero per-frame offscreen blending.
@MainActor
enum HologramImageCache {
    enum Variant: String {
        case stamp
        case frontSheet
        case backSheet
    }

    private static let cache: NSCache<NSString, UIImage> = {
        let c = NSCache<NSString, UIImage>()
        c.countLimit = 96
        return c
    }()

    static func assetName(forSlug slug: String) -> String {
        "hologram_\(slug.replacingOccurrences(of: "-", with: "_"))"
    }

    static func hasHologram(forSlug slug: String) -> Bool {
        UIImage(named: assetName(forSlug: slug)) != nil
    }

    static func image(slug: String, group: String, variant: Variant) -> UIImage? {
        let key = "\(slug):\(group):\(variant.rawValue)" as NSString
        if let cached = cache.object(forKey: key) {
            return cached
        }
        guard let maskImage = UIImage(named: assetName(forSlug: slug)),
              let cgMask = maskImage.cgImage else {
            return nil
        }

        let targetSide: CGFloat = variant == .stamp ? 240 : 280
        let size = CGSize(width: targetSide, height: targetSide)
        let format = UIGraphicsImageRendererFormat()
        format.scale = variant == .stamp ? 2.0 : 1.5
        format.opaque = false

        let hueUIColor = UIColor(PsyCardsColors.group(group))
        let rendered = UIGraphicsImageRenderer(size: size, format: format).image { rendererCtx in
            let ctx = rendererCtx.cgContext
            let rect = CGRect(origin: .zero, size: size)

            ctx.saveGState()
            // Flip UIKit context vertically for CGContext.clip(to:mask:)
            ctx.translateBy(x: 0, y: size.height)
            ctx.scaleBy(x: 1, y: -1)
            ctx.clip(to: rect, mask: cgMask)

            let colorSpace = CGColorSpaceCreateDeviceRGB()
            switch variant {
            case .stamp, .frontSheet:
                let c0 = blend(UIColor(red: 0.13, green: 0.83, blue: 0.93, alpha: 1), hueUIColor, t: 0.28).cgColor
                let cEnd = blend(UIColor(red: 0.96, green: 0.45, blue: 0.71, alpha: 1), hueUIColor, t: 0.28).cgColor
                let colors: [CGColor] = [
                    c0,
                    UIColor(red: 0.22, green: 0.74, blue: 0.97, alpha: 1).cgColor,
                    UIColor(red: 0.66, green: 0.33, blue: 0.97, alpha: 1).cgColor,
                    UIColor(red: 0.93, green: 0.28, blue: 0.60, alpha: 1).cgColor,
                    UIColor(red: 0.98, green: 0.80, blue: 0.08, alpha: 1).cgColor,
                    UIColor(red: 0.20, green: 0.83, blue: 0.60, alpha: 1).cgColor,
                    UIColor(red: 0.13, green: 0.83, blue: 0.93, alpha: 1).cgColor,
                    UIColor(red: 0.51, green: 0.55, blue: 0.97, alpha: 1).cgColor,
                    cEnd,
                ]
                let locations: [CGFloat] = [0.0, 0.14, 0.28, 0.42, 0.56, 0.70, 0.82, 0.92, 1.0]
                if let grad = CGGradient(colorsSpace: colorSpace, colors: colors as CFArray, locations: locations) {
                    ctx.drawLinearGradient(
                        grad,
                        start: CGPoint(x: -size.width * 0.06, y: size.height * 1.06),
                        end: CGPoint(x: size.width * 1.06, y: -size.height * 0.06),
                        options: [.drawsBeforeStartLocation, .drawsAfterEndLocation]
                    )
                }
                if variant == .stamp {
                    let specColors: [CGColor] = [
                        UIColor(white: 1.0, alpha: 0.34).cgColor,
                        UIColor(red: 0.88, green: 0.95, blue: 1.0, alpha: 0.12).cgColor,
                        UIColor.clear.cgColor,
                    ]
                    if let spec = CGGradient(colorsSpace: colorSpace, colors: specColors as CFArray, locations: [0.0, 0.48, 1.0]) {
                        let center = CGPoint(x: size.width * 0.62, y: size.height * 0.68)
                        ctx.drawRadialGradient(
                            spec,
                            startCenter: center,
                            startRadius: 0,
                            endCenter: center,
                            endRadius: size.width * 0.56,
                            options: []
                        )
                    }
                }

            case .backSheet:
                let silverColors: [CGColor] = [
                    UIColor(white: 0.64, alpha: 1).cgColor,
                    UIColor(white: 0.96, alpha: 1).cgColor,
                    UIColor(white: 0.46, alpha: 1).cgColor,
                    UIColor(white: 1.00, alpha: 1).cgColor,
                    UIColor(white: 0.88, alpha: 1).cgColor,
                ]
                let locations: [CGFloat] = [0.0, 0.25, 0.48, 0.70, 1.0]
                if let grad = CGGradient(colorsSpace: colorSpace, colors: silverColors as CFArray, locations: locations) {
                    ctx.drawLinearGradient(
                        grad,
                        start: CGPoint(x: 0, y: size.height),
                        end: CGPoint(x: size.width, y: 0),
                        options: [.drawsBeforeStartLocation, .drawsAfterEndLocation]
                    )
                }
            }
            ctx.restoreGState()
        }

        cache.setObject(rendered, forKey: key)
        return rendered
    }

    private static func blend(_ a: UIColor, _ b: UIColor, t: CGFloat) -> UIColor {
        var ar: CGFloat = 0, ag: CGFloat = 0, ab: CGFloat = 0, aa: CGFloat = 0
        var br: CGFloat = 0, bg: CGFloat = 0, bb: CGFloat = 0, ba: CGFloat = 0
        a.getRed(&ar, green: &ag, blue: &ab, alpha: &aa)
        b.getRed(&br, green: &bg, blue: &bb, alpha: &ba)
        let u = 1 - t
        return UIColor(red: ar * u + br * t, green: ag * u + bg * t, blue: ab * u + bb * t, alpha: 1)
    }
}

/// 5-column top-right hologram stamp slot on `CardFrontView` (web `.psy-holo-slot` +
/// `.psy-holo-box` + out-of-flow `.psy-head__group` category pill).
struct HologramStampSlot: View {
    let slug: String
    let group: String
    let groupLabel: String
    let hue: Color
    let unreviewed: Bool

    var body: some View {
        ZStack(alignment: .topTrailing) {
            if let stampImage = HologramImageCache.image(slug: slug, group: group, variant: .stamp) {
                Image(uiImage: stampImage)
                    .resizable()
                    .interpolation(.high)
                    .scaledToFit()
                    .opacity(unreviewed ? 0.76 : 0.9)
                    .padding(.top, 11)
                    .padding(.leading, 4)
                    .padding(.trailing, 2)
                    .frame(maxWidth: .infinity)
            }

            Text(groupLabel)
                .font(.system(size: 8.5, weight: .black))
                .tracking(0.85)
                .textCase(.uppercase)
                .foregroundStyle(unreviewed ? PsyCardsColors.fg : PsyCardsColors.ink)
                .lineLimit(1)
                .padding(.horizontal, 7)
                .padding(.vertical, 2.5)
                .background(hue, in: .capsule)
                .shadow(color: .black.opacity(0.28), radius: 3, y: 1.5)
        }
        .frame(maxWidth: .infinity, alignment: .topTrailing)
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

/// Full-sheet holographic security-foil watermark inside `CardSurface` (web `.psy-holo`).
struct HologramSheetOverlay: View {
    let slug: String
    let group: String
    let side: CardSide

    var body: some View {
        let variant: HologramImageCache.Variant = side == .front ? .frontSheet : .backSheet
        if let foilImage = HologramImageCache.image(slug: slug, group: group, variant: variant) {
            GeometryReader { geo in
                let artSide = min(geo.size.width * 1.03, geo.size.height * 0.78)
                Image(uiImage: foilImage)
                    .resizable()
                    .interpolation(.medium)
                    .scaledToFit()
                    .frame(width: artSide, height: artSide)
                    .opacity(side == .front ? 0.085 : 0.075)
                    .position(
                        x: geo.size.width * 0.5,
                        y: artSide * 0.5 + (geo.size.height - artSide) * (side == .front ? 0.56 : 0.52)
                    )
            }
            .allowsHitTesting(false)
            .accessibilityHidden(true)
        }
    }
}
