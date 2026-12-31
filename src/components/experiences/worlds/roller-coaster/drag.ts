import { markWorldContact } from '~/lib/app-bridge'
import type { Screen } from './camera'
import { clamp, CREST, MIN_HILL } from './model'
import { POSTS, RANGES } from './line'
import { INITIAL, type Ride } from './ride'
import type { Scene } from './Scene'

type Action = 'lift' | 'drop' | 'raise' | 'stop' | 'pinch' | 'speed' | 'zoom' | 'bend' | 'wheel' | 'build' | 'look'
type Grab = { index: number; pitch: number; page: string; target: Action; start: Screen; value: number; moved: boolean; gap: number }
const distance = (a: Screen, b: Screen) => Math.hypot(a.x - b.x, a.y - b.y)
export function hands(canvas: HTMLCanvasElement, ride: Ride, scene: Scene, change: () => void) {
  const lens = scene.lens,
    fingers = new Map<number, Screen>()
  let grab: Grab | null = null
  const local = (e: PointerEvent) => {
    const box = canvas.getBoundingClientRect()
    return { x: e.clientX - box.left, y: e.clientY - box.top }
  }
  function hit(p: Screen) {
    let index = -1,
      near = Math.max(33, lens.w * 0.028)
    if (ride.page === 'build' && !ride.playing)
      scene.marks.pins.forEach((pin, i) => {
        const d = distance(pin, p)
        if (d < near) {
          index = i
          near = d
        }
      })
    return index
  }
  function choose(p: Screen): Action {
    if (ride.page === 'build') return hit(p) >= 0 ? 'build' : 'stop'
    if (ride.page === 'ride') return 'look'
    if (ride.page === 'lift') return ride.ready ? 'drop' : 'lift'
    if (ride.page === 'loops') return 'pinch'
    if (ride.page === 'top') return 'speed'
    if (ride.page === 'spring') return 'bend'
    if (ride.page === 'wheels') return 'wheel'
    const mark = scene.marks.second
    if (Math.abs(p.x - mark.x) < Math.max(43, lens.w * 0.063) && p.y >= mark.y - 42 && p.y < mark.y + Math.max(56, lens.h * 0.138))
      return 'raise'
    return 'stop'
  }
  function down(e: PointerEvent) {
    if (e.button !== 0 || !scene.marks || fingers.size > 1) return
    markWorldContact()
    const p = local(e)
    fingers.set(e.pointerId, p)
    canvas.setPointerCapture(e.pointerId)
    ride.take()
    const both = fingers.size === 2
    const target = both ? (ride.page === 'loops' ? 'pinch' : 'zoom') : choose(p)
    // The flag is also part of the scene. Only a vertical drag starts a new run.
    ride.held = target === 'stop' || target === 'raise' || target === 'bend' || target === 'wheel'
    const index = hit(p)
    const value =
      target === 'build'
        ? ride.circuit.route.heights[index]
        : target === 'look'
          ? ride.circuit.yaw
          : target === 'bend'
            ? ride.bend
            : target === 'lift'
              ? ride.train.s
              : target === 'raise'
                ? ride.course.height
                : target === 'speed'
                  ? ride.crownSpeed
                  : target === 'pinch'
                    ? ride.shape
                    : lens.zoom
    grab = {
      index,
      pitch: ride.circuit.pitch,
      page: ride.page,
      target,
      start: p,
      value,
      moved: false,
      gap: both ? distance(...([...fingers.values()] as [Screen, Screen])) : 0,
    }
    canvas.dataset.active = target
    change()
  }
  function move(e: PointerEvent) {
    const p = local(e)
    if (!grab || !fingers.has(e.pointerId)) {
      if (scene.marks) canvas.dataset.hover = choose(p)
      return
    }
    if (grab.page !== ride.page) {
      finish(e)
      return
    }
    fingers.set(e.pointerId, p)
    const { target, start, value, gap } = grab
    const dx = p.x - start.x,
      dy = p.y - start.y
    if (!grab.moved && (target === 'raise' ? Math.abs(dy) < 5 : Math.hypot(dx, dy) < 2.5)) return
    grab.moved = true
    const gapChange = gap ? distance(...([...fingers.values()] as [Screen, Screen])) - gap : 0
    if (target === 'build') {
      const { index } = grab
      const x = POSTS[index]
      const [min, max] = RANGES[index]
      const scale = Math.abs(lens.screen([x, min, 0]).y - lens.screen([x, max, 0]).y)
      const next = value - (dy * (max - min)) / Math.max(21, scale)
      ride.change(index, next)
    } else if (target === 'look') {
      if (ride.calm || ride.end) return
      ride.circuit.yaw = value - (dx * 3.76) / lens.w
      ride.circuit.pitch = clamp(grab.pitch + (dy * 2.36) / lens.h, -1.09, 1.07)
    } else if (target === 'lift') {
      const length = lens.upright ? Math.min(lens.w * 0.482, lens.h * 0.236) : Math.min(lens.w * 0.184, lens.h * 0.306)
      const offset = (0.75 * dx - 0.84 * dy) / length
      const progress = Math.sqrt(clamp(-value / -INITIAL))
      // Equal hand movement hauls less chain close to the summit.
      const height = 1 - clamp(progress - offset) ** 2
      ride.lift(height > 0.993 ? 0 : INITIAL * (1 - height))
    } else if (target === 'bend') {
      ride.shapeCrest(value - dy / Math.min(lens.w * 0.37, lens.h * 0.216))
    } else if (target === 'wheel' && ride.axle.fixed && dy > 23) {
      ride.testAxle(false)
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
    } else if (target === 'zoom' && gap > 0) lens.zoom = clamp((value * (gap + gapChange)) / gap, 0.83, 1.65)
    change()
  }
  function finish(e: PointerEvent) {
    if (!fingers.has(e.pointerId) || !grab) return
    const { target, moved, page, index } = grab
    fingers.clear()
    grab = null
    delete canvas.dataset.active
    if (page !== ride.page) return
    ride.held = false
    if (target === 'raise' && moved) ride.release()
    if (e.type === 'pointerup' && !moved) {
      if (target === 'bend' && !ride.playing) ride.startSpring()
      if (target === 'wheel') ride.testAxle(!ride.axle.fixed)
      if (target === 'drop') ride.enter('drop')
      if (target === 'lift') ride.demonstrate()
      if (target === 'pinch') ride.race()
      if (target === 'speed') ride.demonstrate()
      if (target === 'build') {
        const value = ride.circuit.route.heights[index],
          [min, max] = RANGES[index]
        ride.change(index, value >= (min + max) * 0.5 ? value - 2 : value + 2)
      }
      if (target === 'stop' && !ride.playing) {
        if (ride.page === 'drop') ride.release()
        if (ride.page === 'build') ride.runLine()
      }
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
  function keyboard(e: KeyboardEvent) {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return
    const active = ride.page
    const inc = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0
    const side = e.key === 'a' || e.key === 'A' ? -1 : e.key === 'd' || e.key === 'D' ? 1 : 0
    if (active === 'ride' && side) ride.circuit.yaw += side * 0.2
    else if (e.key === 'Home' && active === 'ride') ride.circuit.pitch = ride.circuit.yaw = 0
    else if (!inc) return
    else if (active === 'lift' && inc > 0) ride.lift(ride.train.s + 1)
    else if (active === 'drop') {
      ride.raise(ride.course.height + inc * 2)
      ride.release()
    } else if (active === 'spring') ride.shapeCrest(ride.bend + 0.1 * inc)
    else if (active === 'loops') {
      ride.reshape(ride.shape + 0.1 * inc)
      ride.shown = true
    } else if (active === 'top') {
      ride.inspectTop(ride.crownSpeed + 0.5 * inc)
      ride.shown = true
    } else if (active === 'wheels') ride.testAxle(inc > 0)
    else if (active === 'ride') ride.circuit.pitch = clamp(ride.circuit.pitch + inc * 0.13, -1.09, 1.07)
    else return
    e.preventDefault()
    ride.take()
    change()
  }
  const family = new AbortController(),
    signal = family.signal
  canvas.addEventListener('keydown', keyboard, { signal })
  canvas.addEventListener('pointerdown', down, { signal })
  canvas.addEventListener('pointermove', move, { signal })
  canvas.addEventListener('pointerup', finish, { signal })
  canvas.addEventListener('pointercancel', finish, { signal })
  canvas.addEventListener('lostpointercapture', finish, { signal })
  canvas.addEventListener('wheel', wheel, { passive: false, signal })
  return () => family.abort()
}
