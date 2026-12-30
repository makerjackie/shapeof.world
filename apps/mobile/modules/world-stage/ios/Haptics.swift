import UIKit

/// Turns the page's four kinds of touch into Apple's own taps. iPads have no motor and stay quiet by themselves.
@MainActor
final class Haptics {
  static let shared = Haptics()
  var enabled = true

  private lazy var styles: [String: UIImpactFeedbackGenerator] = [
    "tick": UIImpactFeedbackGenerator(style: .rigid),
    "tap": UIImpactFeedbackGenerator(style: .medium),
    "thud": UIImpactFeedbackGenerator(style: .heavy),
    "rumble": UIImpactFeedbackGenerator(style: .soft),
  ]

  func play(_ kind: String, strength: Double) {
    guard enabled, strength > 0, let motor = styles[kind] else { return }
    let level = min(1, strength)
    motor.impactOccurred(intensity: CGFloat(kind == "tick" ? 0.3 + 0.4 * level : 0.4 + 0.6 * level))
    motor.prepare()
  }
}
