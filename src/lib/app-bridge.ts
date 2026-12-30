/**
 * The phone and tablet app (apps/mobile) shows these same worlds inside its own window. This is how a world talks
 * to it: one line, `haptic('tick')`, at the moment a pin drops into place. On the website nobody is listening, so
 * the call does nothing and costs nothing.
 *
 * Messages are JSON: { version, type, payload }. The app's half is apps/mobile/modules/world-stage.
 */
export const APP_BRIDGE_VERSION = 3

/** What a finger feels. `strength` runs from 0 to 1. */
export type HapticKind =
  /** Something small clicks past: a pin, a notch, a tooth. */
  | 'tick'
  /** Two things meet: wood on wood, a gear engaging. */
  | 'tap'
  /** Something heavy lands: a bell struck, a rocket on its legs. */
  | 'thud'
  /** A steady shake for as long as it is asked for again: an engine, thunder. */
  | 'rumble'

type Port = { postMessage: (message: string) => void }
declare global {
  interface Window {
    /** Provided by the app; absent on the website. */
    ShapeOfWorldApp?: Port
  }
}

function port(): Port | undefined {
  return typeof window === 'undefined' ? undefined : window.ShapeOfWorldApp
}

export const inApp = () => port() !== undefined

export function tellApp(type: string, payload: Record<string, unknown> = {}): boolean {
  const app = port()
  if (!app) return false
  app.postMessage(JSON.stringify({ version: APP_BRIDGE_VERSION, type, payload }))
  return true
}

/** A phone's motor needs a moment: contacts closer together than this blur into a buzz. */
const GAP = { tick: 28, tap: 45, thud: 90, rumble: 90 } as const
const last: Partial<Record<HapticKind, number>> = {}

// A control can also move a part. The part owns that gesture's feedback,
// including on the web, where there is no native motor.
let contacts = 0, sounds = 0
export function markWorldContact() { contacts++ }
// Musical notes and the ticking of an escapement have no physical tap.
// Keep the control's tactile feedback, omitting only its audio.
export function markWorldSound() { sounds++ }
export function worldContacts() { return { contacts, sounds } }

export function haptic(kind: HapticKind, strength = 1): void {
  if (kind !== 'rumble' && strength > 0) markWorldContact()
  if (!port()) return
  const now = performance.now()
  if (now - (last[kind] ?? -Infinity) < GAP[kind]) return
  last[kind] = now
  const level = Math.round(Math.min(1, Math.max(0, strength)) * 100) / 100
  if (level > 0) tellApp('haptic', { kind, strength: level })
}

/** Follow a future contact even if the sound is muted. The motor must not
 * fire after the scene has been paused, replaced, or put in the background. */
export class TimedHaptics {
  private timers = new Set<number>()

  after(ms: number, kind: HapticKind, strength = 1) {
    // Reserve the gesture now so the bar does not tick before the landing.
    if (typeof document !== 'undefined' && document.hidden) return
    if (ms <= 0) { haptic(kind, strength); return }
    if (kind !== 'rumble' && strength > 0) markWorldContact()
    if (!inApp()) return
    if (!this.timers.size) {
      window.addEventListener('shapeofworld:pause', this.clear)
      window.addEventListener('pagehide', this.clear)
      document.addEventListener('visibilitychange', this.clear)
    }
    const timer = window.setTimeout(() => {
      if (this.timers.size === 1) this.clear()
      else this.timers.delete(timer)
      if (!document.hidden) haptic(kind, strength)
    }, ms)
    this.timers.add(timer)
  }

  clear = () => {
    if (!this.timers.size) return
    for (const timer of this.timers) window.clearTimeout(timer)
    this.timers.clear()
    window.removeEventListener('shapeofworld:pause', this.clear)
    window.removeEventListener('pagehide', this.clear)
    document.removeEventListener('visibilitychange', this.clear)
  }
}

/** Nobody holding the app has a wheel to scroll, so its hints speak of fingers only. */
export function touchWords(hint: string): string {
  if (!inApp()) return hint
  return hint.replace(/滚轮(?:或双指)?(?=缩放|放大)/u, '双指').replace(/\bscroll or pinch\b/iu, (words) => (words[0] === 'S' ? 'Pinch' : 'pinch'))
}
