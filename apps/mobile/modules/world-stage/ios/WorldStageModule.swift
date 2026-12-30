import ExpoModulesCore
import UIKit

public final class WorldStageModule: Module {
  static let files = Bundle.main.bundleURL.appendingPathComponent("www", isDirectory: true)

  public func definition() -> ModuleDefinition {
    Name("WorldStage")

    // Where React Native's own pictures find the same files the page uses.
    Constants(["files": Self.files.absoluteString.trimmingCharacters(in: CharacterSet(charactersIn: "/"))])

    Function("device") { () -> [String: Any] in ["tier": Self.tier(), "engine": 0] }

    Function("read") { (key: String) -> String? in UserDefaults.standard.string(forKey: "sow." + key) }
    Function("write") { (key: String, value: String) in UserDefaults.standard.set(value, forKey: "sow." + key) }

    /// What someone had set in the Flutter app this one replaces. Its own values are left as they were.
    Function("previousApp") { () -> [String: Any] in
      let old = UserDefaults.standard
      return ["locale": old.string(forKey: "flutter.locale"), "muted": old.object(forKey: "flutter.muted") as? Bool, "haptics": old.object(forKey: "flutter.haptics") as? Bool].compactMapValues { $0 }
    }

    Function("note") { (text: String) in
      #if DEBUG
      print("SowInspect", text)
      #endif
    }

    AsyncFunction("setHaptics") { (enabled: Bool) in Haptics.shared.enabled = enabled }.runOnQueue(.main)
    AsyncFunction("haptic") { (kind: String, strength: Double) in Haptics.shared.play(kind, strength: strength) }.runOnQueue(.main)

    // There is no system back gesture to tell apart from play: a world is not a pushed screen on iOS.
    Function("sinceTouch") { -1.0 }

    AsyncFunction("setImmersive") { (on: Bool) in UIApplication.shared.isIdleTimerDisabled = on }.runOnQueue(.main)

    View(WorldStageView.self) {
      Events("onMessage", "onGone")
      AsyncFunction("send") { (view: WorldStageView, json: String) in view.send(json) }
      AsyncFunction("reload") { (view: WorldStageView) in view.reload() }
    }
  }

  private static func tier() -> String {
    let memory = Double(ProcessInfo.processInfo.physicalMemory) / 1_073_741_824
    return memory < 2.6 ? "low" : memory < 5 ? "mid" : "high"
  }
}
