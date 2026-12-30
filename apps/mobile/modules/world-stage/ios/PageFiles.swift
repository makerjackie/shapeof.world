import Foundation
import WebKit

/// The page's whole internet: files from the app's own bundle, read-only. An address of its own (`sow-world://app/`)
/// rather than a local server, so no port is open and nothing else on the device can ask for them.
///
/// Free of UIKit on purpose: `ios/check/run.sh` runs this very file in a macOS WebView.
final class PageFiles: NSObject, WKURLSchemeHandler {
  static let scheme = "sow-world"
  static let entry = URL(string: "sow-world://app/index.html")!

  private let folder: URL
  private var open = Set<ObjectIdentifier>()

  init(folder: URL) {
    self.folder = folder.standardizedFileURL.resolvingSymlinksInPath()
  }

  func webView(_ webView: WKWebView, start task: any WKURLSchemeTask) {
    guard let url = task.request.url, let file = file(for: url) else { return refuse(task, 403) }
    open.insert(ObjectIdentifier(task as AnyObject))
    let range = task.request.value(forHTTPHeaderField: "Range")
    DispatchQueue.global(qos: .userInitiated).async {
      // Mapped, not copied: a large model costs memory only while the page is reading it.
      let whole = try? Data(contentsOf: file, options: .mappedIfSafe)
      DispatchQueue.main.async { self.answer(task, url: url, file: file, whole: whole, range: range) }
    }
  }

  func webView(_ webView: WKWebView, stop task: any WKURLSchemeTask) {
    open.remove(ObjectIdentifier(task as AnyObject))
  }

  private func answer(_ task: any WKURLSchemeTask, url: URL, file: URL, whole: Data?, range: String?) {
    // A task the page has given up on must not be answered: WebKit treats it as a crash.
    guard open.remove(ObjectIdentifier(task as AnyObject)) != nil else { return }
    guard let whole else { return refuse(task, 404) }
    var headers = [
      "Content-Type": Self.types[file.pathExtension] ?? "application/octet-stream",
      "Accept-Ranges": "bytes",
      "Cache-Control": "no-cache",
      "X-Content-Type-Options": "nosniff",
    ]
    var body = whole, status = 200
    if let part = range.flatMap({ Self.part(of: $0, size: whole.count) }) {
      body = whole.subdata(in: part.lowerBound ..< part.upperBound + 1)
      headers["Content-Range"] = "bytes \(part.lowerBound)-\(part.upperBound)/\(whole.count)"
      status = 206
    }
    headers["Content-Length"] = String(body.count)
    task.didReceive(HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: headers)!)
    task.didReceive(body)
    task.didFinish()
  }

  private func refuse(_ task: any WKURLSchemeTask, _ status: Int) {
    let url = task.request.url ?? Self.entry
    task.didReceive(HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: ["Content-Length": "0"])!)
    task.didFinish()
  }

  private func file(for url: URL) -> URL? {
    guard url.scheme == Self.scheme, url.host == "app" else { return nil }
    let path = url.path.split(separator: "/").joined(separator: "/")
    let file = folder.appendingPathComponent(path.isEmpty ? "index.html" : path).standardizedFileURL.resolvingSymlinksInPath()
    return file.path.hasPrefix(folder.path + "/") ? file : nil
  }

  /// "bytes=0-99", "bytes=100-" and "bytes=-100"; anything else is answered with the whole file.
  static func part(of range: String, size: Int) -> ClosedRange<Int>? {
    guard range.hasPrefix("bytes=") else { return nil }
    let ends = range.dropFirst(6).split(separator: "-", omittingEmptySubsequences: false)
    guard ends.count == 2 else { return nil }
    let first: Int, last: Int
    if ends[0].isEmpty {
      guard let count = Int(ends[1]) else { return nil }
      first = max(0, size - count); last = size - 1
    } else {
      guard let from = Int(ends[0]) else { return nil }
      first = from
      if ends[1].isEmpty { last = size - 1 } else {
        guard let to = Int(ends[1]) else { return nil }
        last = min(to, size - 1)
      }
    }
    return first >= 0 && first <= last ? first ... last : nil
  }

  private static let types = [
    "html": "text/html; charset=utf-8", "js": "text/javascript; charset=utf-8", "mjs": "text/javascript; charset=utf-8", "css": "text/css; charset=utf-8",
    "json": "application/json", "wasm": "application/wasm", "txt": "text/plain; charset=utf-8",
    "webp": "image/webp", "png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg", "avif": "image/avif", "svg": "image/svg+xml",
    "woff2": "font/woff2", "glb": "model/gltf-binary",
    "mp3": "audio/mpeg", "m4a": "audio/mp4", "ogg": "audio/ogg", "wav": "audio/wav", "mp4": "video/mp4", "webm": "video/webm",
  ]
}
