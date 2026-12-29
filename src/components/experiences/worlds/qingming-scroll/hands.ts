import type { Eye, View } from './camera'

/** A place in the picture, −1..1 across and up. */
export type Taps = { tap: (x: number, y: number) => void; twice: (x: number, y: number) => void; /** The picture was moved on purpose, starting from this view. */ moved: (from: View) => void }

type Spot = { x: number; y: number }
/** Two fingers: where they are, how far apart, at what angle, and what they turned out to be doing. */
type Two = Spot & { d: number; a: number; way: 'side' | 'pinch' | null; turned: number; wide?: number; from: Spot[] }
/**
 * Mouse, trackpad and fingers. One finger or the left button takes hold of the
 * picture, two fingers side by side or the right button turn it, two fingers
 * that part or turn against each other zoom and twist, and the wheel comes
 * closer to whatever is under it. Returns the way to stop listening.
 */
export function listen(el: HTMLElement, eye: () => Eye | null | undefined, on: () => Taps): () => void {
  const held = new Map<number, { x: number; y: number }>(); let far = 0, began = 0, many = false, other = false, from: View = 'air', last = { t: -1e9, x: 0, y: 0 }, squeeze = 1, two: Two | null = null
  const wide = () => { const [a, b] = [...held.values()]; return { x: (a!.x + b!.x) / 2, y: (a!.y + b!.y) / 2, d: Math.hypot(a!.x - b!.x, a!.y - b!.y) || 1, a: Math.atan2(b!.y - a!.y, b!.x - a!.x) } }
  const place = (x: number, y: number) => { const r = el.getBoundingClientRect(); return [(x - r.left) / r.width * 2 - 1, 1 - (y - r.top) / r.height * 2] as const }
  const down = (e: PointerEvent) => {
    if (!held.size) { far = 0; many = false; began = e.timeStamp; from = eye()?.view ?? 'air'; other = e.button === 2 || e.button === 1 || e.ctrlKey || e.metaKey || e.shiftKey } else many = true
    held.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { el.setPointerCapture(e.pointerId) } catch { /* the pointer is already gone */ } eye()?.hold(true); two = held.size === 2 ? { ...wide(), way: null, turned: 0, from: [...held.values()].map(p => ({ ...p })) } : null
  }
  const move = (e: PointerEvent) => {
    const p = held.get(e.pointerId), w = eye(); if (!p || !w) return
    const finger = e.pointerType === 'touch', slack = finger ? 8 : 4, h = el.clientHeight, dx = e.clientX - p.x, dy = e.clientY - p.y
    if (held.size === 1) {
      // A tap that shakes a little is still a tap.
      if (far <= slack && (far = Math.max(far, Math.hypot(dx, dy))) <= slack) return
      p.x = e.clientX; p.y = e.clientY; w.drag(dx, dy, h, finger, other, place(e.clientX, e.clientY)); return
    }
    p.x = e.clientX; p.y = e.clientY; far = 99; if (!two || held.size !== 2) return
    // Wait for a few pixels to tell which of the two is meant: both fingers going the same way, or one against the other.
    const now = wide(), [a, b] = [...held.values()].map((q, i) => ({ x: q.x - two!.from[i]!.x, y: q.y - two!.from[i]!.y })) as [Spot, Spot], A = Math.hypot(a.x, a.y), B = Math.hypot(b.x, b.y)
    if (!two.way) { if (A + B < 22 || (Math.min(A, B) < 4 && A + B < 34)) return; two.way = a.x * b.x + a.y * b.y > 0.5 * A * B && Math.min(A, B) > 0.35 * Math.max(A, B) ? 'side' : 'pinch'; if (two.way === 'pinch') w.zoom(two.d / now.d, ...place(now.x, now.y)); Object.assign(two, now); return }
    // Someone who starts pinching half way means it.
    if (two.way === 'side' && Math.abs(Math.log(now.d / (two.wide ??= now.d))) > 0.22) { two.way = 'pinch'; w.hold(true) }
    const at = place(now.x, now.y), dx2 = now.x - two.x, dy2 = now.y - two.y
    w.drag(dx2, dy2, h, finger, two.way === 'side' || w.bench, at)
    if (two.way === 'pinch') { const turn = Math.atan2(Math.sin(now.a - two.a), Math.cos(now.a - two.a)), was = two.turned; two.turned += turn; if (Math.abs(was) > 0.12) w.twist(turn, ...at); w.zoom(two.d / now.d, ...at) }
    two.x = now.x; two.y = now.y; two.d = now.d; two.a = now.a
  }
  const up = (e: PointerEvent) => {
    if (!held.delete(e.pointerId)) return; two = null; if (held.size) { eye()?.hold(true); return } eye()?.hold(false); if (far > 9 || many) on().moved(from)
    if (e.type === 'pointercancel' || many || other || far > (e.pointerType === 'touch' ? 8 : 4) || e.timeStamp - began > 450) return
    const at = place(e.clientX, e.clientY), again = e.timeStamp - last.t < 340 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 28; last = again ? { t: -1e9, x: 0, y: 0 } : { t: e.timeStamp, x: e.clientX, y: e.clientY }
    if (again) on().twice(...at); else on().tap(...at)
  }
  const wheel = (e: WheelEvent) => {
    e.preventDefault(); const px = e.deltaY * (e.deltaMode === 1 ? 24 : e.deltaMode === 2 ? 400 : 1)
    // Pinching a trackpad arrives as a wheel with ctrl held, in much smaller steps.
    eye()?.zoom(Math.exp(Math.max(-90, Math.min(90, px)) * (e.ctrlKey ? 0.011 : 0.002)), ...place(e.clientX, e.clientY))
  }
  // Safari on a Mac tells about trackpad pinches in its own way.
  const pinch = (e: Event) => { e.preventDefault(); if (held.size) return; const g = e as Event & { scale: number; clientX: number; clientY: number }; if (e.type === 'gesturechange') eye()?.zoom(squeeze / g.scale, ...place(g.clientX, g.clientY)); squeeze = g.scale || 1 }
  const menu = (e: Event) => e.preventDefault()
  const list = [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up], ['wheel', wheel], ['contextmenu', menu], ['gesturestart', pinch], ['gesturechange', pinch]] as const
  for (const [name, fn] of list) el.addEventListener(name, fn as EventListener, { passive: false })
  return () => { for (const [name, fn] of list) el.removeEventListener(name, fn as EventListener) }
}

const KEYS: Record<string, string> = { KeyW: 'ahead', ArrowUp: 'ahead', KeyS: 'back', ArrowDown: 'back', KeyA: 'left', KeyD: 'right', ArrowLeft: 'turnleft', ArrowRight: 'turnright', ShiftLeft: 'shift', ShiftRight: 'shift', Equal: 'in', NumpadAdd: 'in', Minus: 'out', NumpadSubtract: 'out' }
/** W A S D and the arrows, taken before the page around the world sees them: there the down arrow leaves for the next world. Keys typed into a slider, a list or a field are left alone. */
export function listenKeys(target: Window, eye: () => Eye | null | undefined, on: () => void, /** True while left and right belong to the step bar. */ steps: () => boolean = () => false): () => void {
  const down = (e: KeyboardEvent) => {
    const k = KEYS[e.code]; if (!k || (/^turn/.test(k) && steps()) || e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement | null)?.closest?.('input,textarea,select,[contenteditable],[role=dialog]') || document.querySelector('.qm-shade')?.closest('[inert],[data-panel-open="true"]')) return
    e.preventDefault(); eye()?.keys.add(k); if (k !== 'shift') on()
  }
  const up = (e: KeyboardEvent) => { const k = KEYS[e.code]; if (k) eye()?.keys.delete(k) }, clear = () => eye()?.keys.clear()
  target.addEventListener('keydown', down, true); target.addEventListener('keyup', up); target.addEventListener('blur', clear)
  return () => { clear(); target.removeEventListener('keydown', down, true); target.removeEventListener('keyup', up); target.removeEventListener('blur', clear) }
}
