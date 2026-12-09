import Cocoa

let W = 1920, H = 1080
let img = NSImage(size: NSSize(width: W, height: H))
img.lockFocus()
NSColor.black.setFill()
NSBezierPath(rect: NSRect(x: 0, y: 0, width: W, height: H)).fill()

let center = NSMutableParagraphStyle()
center.alignment = .center

let titleAttrs: [NSAttributedString.Key: Any] = [
  .font: NSFont(name: "Arial", size: 130) ?? NSFont.systemFont(ofSize: 130),
  .foregroundColor: NSColor.white,
  .paragraphStyle: center,
]
let subAttrs: [NSAttributedString.Key: Any] = [
  .font: NSFont(name: "Arial", size: 44) ?? NSFont.systemFont(ofSize: 44),
  .foregroundColor: NSColor(white: 0.72, alpha: 1.0),
  .paragraphStyle: center,
]

("I N F E C T E D" as NSString).draw(in: NSRect(x: 0, y: 560, width: W, height: 200), withAttributes: titleAttrs)
("script two  -  the hands" as NSString).draw(in: NSRect(x: 0, y: 430, width: W, height: 80), withAttributes: subAttrs)

img.unlockFocus()
let rep = NSBitmapImageRep(data: img.tiffRepresentation!)!
let png = rep.representation(using: .png, properties: [:])!
try! png.write(to: URL(fileURLWithPath: "shots/title.png"))
print("wrote shots/title.png")