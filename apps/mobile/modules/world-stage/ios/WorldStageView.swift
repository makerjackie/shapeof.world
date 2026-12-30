import ExpoModulesCore
import UIKit
import WebKit

/// The one page every world is shown in. It is made once and kept; see docs/RUNTIME.md.
final class WorldStageView: ExpoView, WKNavigationDelegate, WKScriptMessageHandler {
  let onMessage = EventDispatcher()
  let onGone = EventDispatcher()

  private let page: WKWebView
  private static let ground = UIColor(red: 7 / 255, green: 9 / 255, blue: 11 / 255, alpha: 1)

  required init(appContext: AppContext? = nil) {
    let setup = WKWebViewConfiguration()
    setup.allowsInlineMediaPlayback = true
    setup.mediaTypesRequiringUserActionForPlayback = []
    setup.dataDetectorTypes = []
    setup.setURLSchemeHandler(PageFiles(folder: WorldStageModule.files), forURLScheme: PageFiles.scheme)
    setup.userContentController.addUserScript(WKUserScript(
      source: "window.ShapeOfWorldApp={postMessage:function(m){window.webkit.messageHandlers.stage.postMessage(m)}}",
      injectionTime: .atDocumentStart, forMainFrameOnly: true
    ))
    page = WKWebView(frame: .zero, configuration: setup)
    super.init(appContext: appContext)
    // The controller keeps what it is given; a go-between lets this view be released.
    setup.userContentController.add(Relay(self), name: "stage")
    backgroundColor = Self.ground
    page.isOpaque = false
    page.backgroundColor = Self.ground
    page.scrollView.backgroundColor = Self.ground
    page.scrollView.isScrollEnabled = false
    page.scrollView.bounces = false
    page.scrollView.contentInsetAdjustmentBehavior = .never
    page.scrollView.pinchGestureRecognizer?.isEnabled = false
    page.allowsBackForwardNavigationGestures = false
    page.allowsLinkPreview = false
    page.navigationDelegate = self
    #if DEBUG
    page.isInspectable = true
    #endif
    addSubview(page)
    reload()
    NotificationCenter.default.addObserver(self, selector: #selector(sleep), name: UIApplication.didEnterBackgroundNotification, object: nil)
    NotificationCenter.default.addObserver(self, selector: #selector(wake), name: UIApplication.willEnterForegroundNotification, object: nil)
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    page.frame = bounds
  }

  /// What shows at the edges while the screen turns. Without this it is white.
  override func didMoveToWindow() {
    super.didMoveToWindow()
    window?.backgroundColor = Self.ground
    window?.rootViewController?.view.backgroundColor = Self.ground
  }

  func send(_ json: String) {
    page.evaluateJavaScript("window.ShapeOfWorldRuntime && window.ShapeOfWorldRuntime.command(\(json)); 0")
  }

  /// A fresh page for the next world: everything the last one held is given back at once.
  func reload() {
    page.load(URLRequest(url: PageFiles.entry))
  }

  @objc private func sleep() { send(#"{"version":3,"type":"pause"}"#) }
  @objc private func wake() { send(#"{"version":3,"type":"resume"}"#) }

  func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
    guard let json = message.body as? String, json.utf8.count <= 16_384, let data = json.data(using: .utf8),
          let body = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return }
    if body["type"] as? String == "haptic" {
      let touch = body["payload"] as? [String: Any]
      Haptics.shared.play(touch?["kind"] as? String ?? "", strength: touch?["strength"] as? Double ?? 1)
    } else {
      onMessage(["json": json])
    }
  }

  func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping @MainActor @Sendable (WKNavigationActionPolicy) -> Void) {
    decisionHandler(action.request.url == PageFiles.entry && action.targetFrame?.isMainFrame == true ? .allow : .cancel)
  }

  func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
    reload()
    onGone(["crashed": true])
  }
}

private final class Relay: NSObject, WKScriptMessageHandler {
  private weak var view: WorldStageView?
  init(_ view: WorldStageView) { self.view = view }
  func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
    view?.userContentController(controller, didReceive: message)
  }
}
