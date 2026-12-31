import type { Screen } from './camera'
import { clamp, CREST, MIN_HILL } from './model'
import { INITIAL, type Ride } from './ride'
import type { Scene } from './Scene'

type Action = 'lift' | 'drop' | 'raise' | 'stop' | 'pinch' | 'speed' | 'zoom'
type Grab = { target: Action; start: Screen; value: number; moved: boolean; gap: number }
const distance = (a: Screen, b: Screen) => Math.hypot(a.x - b.x, a.y - b.y)
export function hands(canvas: HTMLCanvasElement, ride: Ride, scene: Scene, change: () => void) {
  const lens = scene.lens,
    fingers = new Map<number, Screen>()
  let grab: Grab | null = null
  const local = (e: PointerEvent) => {
    const box = canvas.getBoundingClientRect()
    return { x: e.clientX - box.left, y: e.clientY - box.top }
  }
  function choose(p: Screen): Action {
    if (ride.page === 'lift') return ride.ready ? 'drop' : 'lift'
    if (ride.page === 'loops') return 'pinch'
    if (ride.page === 'top') return 'speed'
    const mark = scene.marks.second
    if (Math.abs(p.x - mark.x) < Math.max(43, lens.w * 0.063) && p.y >= mark.y - 42 && p.y < mark.y + Math.max(56, lens.h * 0.138))
      return 'raise'
    return 'stop'
  }
  function down(e: PointerEvent) {
    if (e.button !== 0 || !scene.marks || fingers.size > 1) return
    const p = local(e)
    fingers.set(e.pointerId, p)
    canvas.setPointerCapture(e.pointerId)
    ride.take()
    const both = fingers.size === 2
    const target = both ? (ride.page === 'loops' ? 'pinch' : 'zoom') : choose(p)
    // The flag is also part of the scene. Only a vertical drag starts a new run.
    ride.held = target === 'stop' || target === 'raise'
    const value =
      target === 'lift'
        ? ride.train.s
        : target === 'raise'
          ? ride.course.height
          : target === 'speed'
            ? ride.crownSpeed
            : target === 'pinch'
              ? ride.shape
              : lens.zoom
    grab = { target, start: p, value, moved: false, gap: both ? distance(...([...fingers.values()] as [Screen, Screen])) : 0 }
    canvas.dataset.active = target
    change()
  }
  function move(e: PointerEvent) {
    const p = local(e)
    if (!grab || !fingers.has(e.pointerId)) {
      if (scene.marks) canvas.dataset.hover = choose(p)
      return
    }
    fingers.set(e.pointerId, p)
    const { target, start, value, gap } = grab
    const dx = p.x - start.x,
      dy = p.y - start.y
    if (!grab.moved && (target === 'raise' ? Math.abs(dy) < 5 : Math.hypot(dx, dy) < 2.5)) return
    grab.moved = true
    const gapChange = gap ? distance(...([...fingers.values()] as [Screen, Screen])) - gap : 0
    if (target === 'lift') {
      const length = lens.upright ? Math.min(lens.w * 0.482, lens.h * 0.236) : Math.min(lens.w * 0.184, lens.h * 0.306)
      const offset = (0.75 * dx - 0.84 * dy) / length
      const progress = Math.sqrt(clamp(-value / -INITIAL))
      // Equal hand movement hauls less chain close to the summit.
      const height = 1 - clamp(progress - offset) ** 2
      ride.lift(height > 0.993 ? 0 : INITIAL * (1 - height))
    } else if (target === 'raise') {
      ride.held = false
      const scale = Math.abs(lens.screen([88, CREST, 0]).y - lens.screen([88, MIN_HILL, 0]).y)
      const next = value - (dy * (CREST - MIN_HILL)) / Math.max(20, Math.min(scale, lens.h * 0.378))
      ride.raise(next > CREST - 0.61 ? CREST : next)
    } else if (target === 'pinch') {
      const sign = start.x < scene.marks.right.x ? -1 : 1
      const d = gap ? gapChange : dx * sign
      const reach = Math.max(18, 0.83 * (sign > 0 ? lens.w - start.x : start.x))
      const distance = gap ? lens.w * 0.141 : Math.min(lens.w * 0.109, lens.h * 0.114, reach)
      ride.reshape(clamp(value - d / distance))
      ride.shown = true
    } else if (target === 'speed') {
      const v = value - (dx * 12) / (lens.w * 0.58)
      ride.inspectTop(Math.abs(v - ride.critical) < 0.264 ? ride.critical : v)
      ride.shown = true
    } else if (target === 'zoom') lens.zoom = clamp((value * (gap + gapChange)) / gap, 0.83, 1.65)
    change()
  }
  function finish(e: PointerEvent) {
    if (!fingers.has(e.pointerId) || !grab) return
    const { target, moved } = grab
    fingers.clear()
    grab = null
    delete canvas.dataset.active
    ride.held = false
    if (target === 'raise' && moved) ride.release()
    if (e.type === 'pointerup' && !moved) {
      if (target === 'drop') ride.enter('drop')
      if (target === 'lift') ride.demonstrate()
      if (target === 'pinch') ride.race()
      if (target === 'speed') ride.demonstrate()
      if (target === 'stop' && !ride.playing) ride.release()
    }
    change()
  }
  function wheel(e: WheelEvent) {
    e.preventDefault()
    if (ride.page === 'loops') {
      ride.take()
      ride.reshape(clamp(ride.shape + e.deltaY * 0.003))
      ride.shown = true
    } else lens.zoom = clamp(lens.zoom * Math.exp(-e.deltaY * 0.00086), 0.83, 1.65)
    change()
  }
  const family = new AbortController(),
    signal = family.signal
  canvas.addEventListener('pointerdown', down, { signal })
  canvas.addEventListener('pointermove', move, { signal })
  canvas.addEventListener('pointerup', finish, { signal })
  canvas.addEventListener('pointercancel', finish, { signal })
  canvas.addEventListener('lostpointercapture', finish, { signal })
  canvas.addEventListener('wheel', wheel, { passive: false, signal })
  return () => family.abort()
}
