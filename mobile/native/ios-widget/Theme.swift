import SwiftUI

enum BZ {
  static let cream = Color(red: 0xFA / 255, green: 0xF7 / 255, blue: 0xED / 255)
  static let ink = Color(red: 0x14 / 255, green: 0x14 / 255, blue: 0x14 / 255)
  static let tomato = Color(red: 0xFF / 255, green: 0x40 / 255, blue: 0x2D / 255)
  static let powder = Color(red: 0xFF / 255, green: 0xD3 / 255, blue: 0xD1 / 255)
  static let butter = Color(red: 0xFC / 255, green: 0xE6 / 255, blue: 0x99 / 255)
  static let lavender = Color(red: 0xDC / 255, green: 0xCD / 255, blue: 0xF2 / 255)

  static func bg(_ name: String) -> Color {
    switch name { case "ink": return ink; case "tomato": return tomato; case "powder": return powder; case "butter": return butter; case "lavender": return lavender; default: return cream }
  }
  /// Kolor kreski z płótna: nazwa z palety albo #RRGGBB.
  static func stroke(_ v: String) -> Color {
    guard v.hasPrefix("#"), v.count == 7, let n = UInt32(v.dropFirst(), radix: 16) else { return bg(v) }
    return Color(red: Double((n >> 16) & 0xFF) / 255, green: Double((n >> 8) & 0xFF) / 255, blue: Double(n & 0xFF) / 255)
  }
  static func fg(_ name: String) -> Color { name == "ink" || name == "tomato" ? cream : ink }
  /// Grotesk z polskimi znakami (Bricolage Grotesque dołączony do aplikacji i rozszerzenia).
  static func display(_ size: CGFloat) -> Font { .custom("BricolageGrotesque-Bold", size: size, relativeTo: .title) }
  static func body(_ size: CGFloat) -> Font { .custom("Inter-Medium", size: size, relativeTo: .body) }
}

/// Ręcznie rysowane, celowo nierówne oczy — ta sama geometria co src/ui/Eyes.tsx (uproszczona).
struct DrawnEyes: View {
  var color: Color = BZ.ink
  var look: CGFloat = 0.35 // -1 lewo … 1 prawo
  var sleepy = false
  var body: some View {
    Canvas { ctx, size in
      let w = size.width, h = size.height
      for (i, cx) in [w * 0.27, w * 0.73].enumerated() {
        let rx = w * (i == 0 ? 0.2 : 0.215), ry = h * (i == 0 ? 0.34 : 0.31)
        let cy = h * (i == 0 ? 0.55 : 0.53)
        var p = Path()
        if sleepy {
          p.move(to: CGPoint(x: cx - rx, y: cy)); p.addQuadCurve(to: CGPoint(x: cx + rx, y: cy - 2), control: CGPoint(x: cx, y: cy + ry * 0.9))
          ctx.stroke(p, with: .color(color), style: StrokeStyle(lineWidth: max(2, w * 0.035), lineCap: .round))
        } else {
          p.addEllipse(in: CGRect(x: cx - rx, y: cy - ry, width: rx * 2, height: ry * 2).applying(.init(rotationAngle: i == 0 ? -0.04 : 0.05)))
          ctx.stroke(p, with: .color(color), style: StrokeStyle(lineWidth: max(2, w * 0.035), lineCap: .round))
          let pr = rx * 0.42
          ctx.fill(Path(ellipseIn: CGRect(x: cx + look * rx * 0.45 - pr, y: cy + ry * 0.1 - pr, width: pr * 2, height: pr * 2)), with: .color(color))
        }
        var lid = Path()
        lid.move(to: CGPoint(x: cx - rx * 0.8, y: cy - ry * 1.35)); lid.addQuadCurve(to: CGPoint(x: cx + rx * 0.85, y: cy - ry * 1.3), control: CGPoint(x: cx, y: cy - ry * 1.75))
        ctx.stroke(lid, with: .color(color), style: StrokeStyle(lineWidth: max(1.5, w * 0.028), lineCap: .round))
      }
    }
    .accessibilityHidden(true)
  }
}
