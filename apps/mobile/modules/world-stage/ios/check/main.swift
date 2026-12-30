// Runs the app's own PageFiles.swift in a real WebKit view on a Mac: no iPhone, no Xcode, no network.
//   ios/check/run.sh [world…]
import AppKit
import WebKit

let folder = URL(fileURLWithPath: CommandLine.arguments[1]), shots = CommandLine.arguments[2]
let worlds = Array(CommandLine.arguments.dropFirst(3))

@MainActor
final class Check: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
  let page: WKWebView, window: NSWindow
  var heard: [String: [String: Any]] = [:], problems: [String] = []

  override init() {
    let setup = WKWebViewConfiguration()
    setup.mediaTypesRequiringUserActionForPlayback = []
    setup.setURLSchemeHandler(PageFiles(folder: folder), forURLScheme: PageFiles.scheme)
    setup.userContentController.addUserScript(WKUserScript(source: """
      window.ShapeOfWorldApp={postMessage:function(m){window.webkit.messageHandlers.stage.postMessage(m)}};
      addEventListener('error',function(e){window.ShapeOfWorldApp.postMessage(JSON.stringify({type:'pageerror',payload:{message:String(e.message)}}))});
      """, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    window = NSWindow(contentRect: NSRect(x: 40, y: 40, width: 430, height: 860), styleMask: [.titled], backing: .buffered, defer: false)
    page = WKWebView(frame: window.contentLayoutRect, configuration: setup)
    super.init()
    setup.userContentController.add(self, name: "stage")
    page.navigationDelegate = self
    window.contentView = page
    window.orderFrontRegardless()
  }

  func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
    guard let json = message.body as? String, let body = try? JSONSerialization.jsonObject(with: Data(json.utf8)) as? [String: Any], let type = body["type"] as? String else { return }
    let payload = body["payload"] as? [String: Any] ?? [:]
    heard[type] = payload
    if type == "error" || type == "pageerror" { problems.append("\(type): \(payload["message"] ?? "")") }
  }

  func wait(_ type: String, _ seconds: Double = 25) async -> [String: Any]? {
    let end = Date().addingTimeInterval(seconds)
    while Date() < end { if let found = heard[type] { return found }; try? await Task.sleep(for: .milliseconds(40)) }
    problems.append("never said \(type)")
    return nil
  }

  func run() async {
    page.load(URLRequest(url: PageFiles.entry))
    guard await wait("runtimeReady") != nil else { return }
    let parts = try? await page.callAsyncJavaScript("""
      const file = '/manifest.json', whole = new Uint8Array(await (await fetch(file)).arrayBuffer())
      const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i])
      const part = async (range) => { const r = await fetch(file, { headers: { Range: range } }); return [r.status, new Uint8Array(await r.arrayBuffer()), r.headers.get('content-range')] }
      const [s1, middle, r1] = await part('bytes=100-299'), [s2, end] = await part('bytes=-50'), [s3, rest] = await part('bytes=1000-')
      const missing = (await fetch('/no-such-file')).status, outside = (await fetch('/../../Info.plist')).status
      const web = await fetch('https://example.com/').then(() => 'reached', () => 'refused')
      return JSON.stringify({ secure: isSecureContext, middle: s1 === 206 && same(middle, whole.slice(100, 300)) && r1, end: s2 === 206 && same(end, whole.slice(-50)), rest: s3 === 206 && same(rest, whole.slice(1000)), missing, outside, web, wasm: typeof WebAssembly.instantiateStreaming })
      """, contentWorld: .page)
    print("files:", parts ?? "failed")
    for world in worlds {
      heard = [:]
      let open = #"{"version":3,"type":"open","payload":{"worldId":"\#(world)","locale":"zh","muted":false,"tier":"high","insets":{"top":47}}}"#
      page.evaluateJavaScript("window.ShapeOfWorldRuntime.command(\(open)); 0", completionHandler: nil)
      let poster = await wait("poster"), ready = await wait("ready")
      try? await Task.sleep(for: .seconds(2))
      let image = try? await page.takeSnapshot(configuration: nil)
      if let data = image?.tiffRepresentation, let png = NSBitmapImageRep(data: data)?.representation(using: .png, properties: [:]) { try? png.write(to: URL(fileURLWithPath: "\(shots)/webkit-\(world).png")) }
      let audio = try? await page.callAsyncJavaScript("const a = new AudioContext(); await Promise.race([a.resume(), new Promise((r) => setTimeout(r, 500))]); const s = a.state; a.close(); return s", contentWorld: .page)
      print(world, "picture", poster?["ms"] ?? "-", "ms  first frame", ready?["ms"] ?? "-", "ms  audio", audio ?? "-")
      heard = [:]
      page.load(URLRequest(url: PageFiles.entry))
      _ = await wait("runtimeReady")
    }
    print(problems.isEmpty ? "No problems." : "Problems:\n  " + problems.joined(separator: "\n  "))
    exit(problems.isEmpty ? 0 : 1)
  }
}

let application = NSApplication.shared
application.setActivationPolicy(.accessory)
Task { @MainActor in await Check().run() }
application.run()
