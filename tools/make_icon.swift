// Қосымша иконкасы: бір түсті фон + әдемі қаріппен «99». Қолдану:
//   swift tools/make_icon.swift icons
import AppKit
import CoreText

let outDir = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "icons"

func render(size: Int, padding: CGFloat, name: String) {
  let S = CGFloat(size)
  let cs = CGColorSpaceCreateDeviceRGB()
  let ctx = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0, space: cs,
                      bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
  // фон: тыныш қою жасыл-көк, жоғарыдан сәл ашық
  let grad = CGGradient(colorsSpace: cs, colors: [
    CGColor(red: 0.075, green: 0.255, blue: 0.235, alpha: 1),
    CGColor(red: 0.039, green: 0.149, blue: 0.137, alpha: 1)] as CFArray, locations: [0, 1])!
  ctx.drawLinearGradient(grad, start: CGPoint(x: 0, y: S), end: CGPoint(x: 0, y: 0), options: [])
  // «99»
  let fontNames = ["Didot-Bold", "Didot", "BodoniSvtyTwoITCTT-Bold", "NewYorkLarge-Bold", "Georgia-Bold"]
  var font: CTFont? = nil
  for f in fontNames { let ft = CTFontCreateWithName(f as CFString, 100, nil); if (CTFontCopyPostScriptName(ft) as String) == f { font = ft; break } }
  let base = font ?? CTFontCreateWithName("Georgia-Bold" as CFString, 100, nil)
  let target = (S - padding * 2) * 0.78
  let probe = NSAttributedString(string: "99", attributes: [.font: base])
  let w0 = CTLineGetTypographicBounds(CTLineCreateWithAttributedString(probe), nil, nil, nil)
  let fs = 100 * target / CGFloat(w0)
  let f2 = CTFontCreateCopyWithAttributes(base, fs, nil, nil)
  let cream = CGColor(red: 0.953, green: 0.910, blue: 0.808, alpha: 1)
  let attr = NSAttributedString(string: "99", attributes: [.font: f2, .foregroundColor: cream, .kern: -fs * 0.02])
  let line = CTLineCreateWithAttributedString(attr)
  let b = CTLineGetImageBounds(line, ctx)
  ctx.textPosition = CGPoint(x: (S - b.width) / 2 - b.minX, y: (S - b.height) / 2 - b.minY)
  CTLineDraw(line, ctx)
  let img = ctx.makeImage()!
  let rep = NSBitmapImageRep(cgImage: img)
  try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: "\(outDir)/\(name)"))
  print("\(name) \(size)px font=\(CTFontCopyPostScriptName(f2))")
}

render(size: 1024, padding: 120, name: "icon-1024.png")
render(size: 512, padding: 60, name: "icon-512.png")
render(size: 192, padding: 22, name: "icon-192.png")
render(size: 180, padding: 20, name: "icon-180.png")
render(size: 512, padding: 110, name: "icon-maskable-512.png")
render(size: 64, padding: 6, name: "icon-64.png")
