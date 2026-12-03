// Decode every case from scripts/qr_cases.js with CoreImage and Vision; prints ALL DECODED when each matches its text.
import Foundation
import CoreImage
import Vision

struct Case: Decodable { let text: String; let version: Int; let size: Int; let rows: [String] }
let data = try! Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1]))
let cases = try! JSONDecoder().decode([Case].self, from: data)
var failures = 0
for c in cases {
    let scale = 8, quiet = 4, n = (c.size + 2 * quiet) * scale
    var px = [UInt8](repeating: 255, count: n * n)
    for (y, row) in c.rows.enumerated() {
        for (x, ch) in row.enumerated() where ch == "1" {
            for dy in 0..<scale { for dx in 0..<scale { px[((y + quiet) * scale + dy) * n + (x + quiet) * scale + dx] = 0 } }
        }
    }
    let provider = CGDataProvider(data: Data(px) as CFData)!
    let img = CGImage(width: n, height: n, bitsPerComponent: 8, bitsPerPixel: 8, bytesPerRow: n,
                      space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGBitmapInfo(rawValue: 0),
                      provider: provider, decode: nil, shouldInterpolate: false, intent: .defaultIntent)!
    let ci = CIImage(cgImage: img)
    let det = CIDetector(ofType: CIDetectorTypeQRCode, context: nil, options: [CIDetectorAccuracy: CIDetectorAccuracyHigh])!
    let ciText = (det.features(in: ci).first as? CIQRCodeFeature)?.messageString
    let req = VNDetectBarcodesRequest(); req.symbologies = [.qr]
    try? VNImageRequestHandler(cgImage: img).perform([req])
    let vnText = req.results?.first?.payloadStringValue
    let ok = ciText == c.text && vnText == c.text
    if !ok { failures += 1 }
    print("v\(c.version) \(ok ? "OK  " : "FAIL") coreimage=\(ciText == c.text) vision=\(vnText == c.text) len=\(c.text.utf8.count)")
}
print(failures == 0 ? "ALL DECODED" : "\(failures) FAILED")
