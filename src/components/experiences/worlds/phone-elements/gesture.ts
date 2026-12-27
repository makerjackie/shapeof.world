import * as T from 'three'
import { partOf } from './assembly'
import { SLAB } from './bench'
import type { Mining } from './mining'
import { clamp, still, type Live, type Stop } from './model'
import { PARTS, type PartName, type Phone } from './phone'
import type { PartId } from './words'

export type Hands = {
  focus: (over: PartId | null) => void
  stop: () => void
  change: () => void
  visit: (s: Stop) => void
  demo: () => void
  lens: (ray: T.Raycaster) => void
  diagnose: () => void
  draw: (x: number, y: number) => void
  mine: () => Mining | undefined
}

export function hands(el: HTMLCanvasElement, l: Live, camera: T.PerspectiveCamera, phone: Phone, actions: Hands) {
  const down = new Map<number, [number, number]>()
  const r = new T.Raycaster(), ndc = new T.Vector2(), into = new T.Matrix4()
  let travel = 0, gap = 0, drawing = false, last = 0, pressedOn = ''
  const surface = () => [l.mode, l.opening, l.closing, l.part, l.af, l.pull, l.gone, l.rock].join()
  const setRay = (e: PointerEvent) => {
    const box = el.getBoundingClientRect()
    ndc.set(2 * (e.clientX - box.left) / box.width - 1, 1 - 2 * (e.clientY - box.top) / box.height)
    r.setFromCamera(ndc, camera)
  }
  function draw(e: PointerEvent) {
    const m = phone.parts.screen?.mesh
    if (!m?.visible) return false
    setRay(e)
    const ray = r.ray.applyMatrix4(into.copy(m.matrixWorld).invert())
    const t = (.305 - ray.origin.z) / ray.direction.z
    if (!(t > 0)) return false
    const u = (ray.origin.x + ray.direction.x * t) / 6.7 + .5
    const v = (ray.origin.y + ray.direction.y * t) / 14.5 + .5
    if (!(u > 0 && u < 1 && v > 0 && v < 1)) return false
    actions.draw(u, v)
    return true
  }
  function hit(e: PointerEvent) {
    setRay(e)
    const visible = PARTS.map(n => phone.parts[n]?.mesh).filter(m => m?.visible)
    const part = r.intersectObjects(visible, false)[0]
    return part ? partOf(part.object.name as PartName) : null
  }
  function tap(e: PointerEvent) {
    if (l.af) {
      if (l.af === 'out') { setRay(e); actions.lens(r) }
      return
    }
    if (l.mode === 'open' && !l.part) {
      const id = hit(e)
      if (id) actions.visit({ kind: 'detail', id })
      return
    }
    if (l.mode === 'pull') {
      const id = hit(e)
      if (!id) return
      if (l.pull === 'nd' && l.gone) {
        if (id === 'camera') actions.diagnose()
        return
      }
    }
    const m = actions.mine()
    if (l.mode === 'weigh' && m?.bench.ready) {
      setRay(e)
      const point = new T.Vector3(), horizontal = new T.Plane(new T.Vector3(0, 1, 0), -SLAB.y)
      if (!r.ray.intersectPlane(horizontal, point)) return
      point.sub(SLAB)
      const i = m.bench.stops.findIndex(s => point.distanceTo(s.at) < s.reach * 1.18 + .3)
      if (i >= 0) actions.visit({ kind: 'weight', index: i + 1 })
    } else actions.demo()
  }
  function press(e: PointerEvent) {
    if (e.button !== 0) return
    actions.stop()
    el.setPointerCapture(e.pointerId)
    down.set(e.pointerId, [e.clientX, e.clientY])
    if (down.size === 1) pressedOn = surface()
    travel = down.size > 1 ? 8 : 0
    drawing = down.size === 1 && ((l.mode === 'pull' && l.pull === 'in') || l.part === 'touch') && draw(e)
    gap = 0
  }
  function move(e: PointerEvent) {
    const was = down.get(e.pointerId)
    if (!was) {
      if (!down.size && e.pointerType === 'mouse' && l.mode === 'open' && !l.part && e.timeStamp > last + 80) {
        last = e.timeStamp
        actions.focus(hit(e))
      }
      return
    }
    if (pressedOn !== surface()) { travel = 8; return }
    const h = l.hand, dx = e.clientX - was[0], dy = e.clientY - was[1]
    travel += Math.hypot(dx, dy)
    down.set(e.pointerId, [e.clientX, e.clientY])
    if (down.size === 1 && drawing) draw(e)
    else if (down.size === 1 && travel > 4) {
      const orbit = l.mode === 'weigh' || l.mode === 'rock'
      h.yaw += dx * .008 * (orbit ? -1 : 1)
      h.pitch = clamp(h.pitch + dy * .007, -1.5, 1.5)
    } else if (down.size === 2) {
      const [a, b] = [...down.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1])
      if (gap > 3) h.zoom = clamp(h.zoom * d / gap, .55, 3.6)
      gap = d
    }
  }
  function lift(e: PointerEvent) {
    const was = down.get(e.pointerId)
    if (!was) return
    down.delete(e.pointerId)
    if (pressedOn !== surface()) return
    travel += Math.hypot(e.clientX - was[0], e.clientY - was[1])
    if (!down.size && travel <= 4 && e.type === 'pointerup' && !drawing) tap(e)
    actions.change()
    gap = 0
  }
  function wheel(e: WheelEvent) {
    e.preventDefault()
    actions.stop()
    l.hand.zoom = clamp(l.hand.zoom * Math.exp(-e.deltaY * .0016), .55, 3.6)
    actions.change()
  }
  function key(e: KeyboardEvent) {
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', '0', '+', '=', '-', 'Enter', ' '].includes(e.key)) return
    e.preventDefault(); e.stopPropagation(); actions.stop()
    const h = l.hand
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') h.yaw += e.key === 'ArrowLeft' ? -.14 : .14
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') h.pitch = clamp(h.pitch + (e.key === 'ArrowUp' ? -.12 : .12), -1.5, 1.5)
    else if (e.key === 'Enter' || e.key === ' ') { if (!l.af) actions.demo() }
    else if (e.key === '0') l.hand = still()
    else h.zoom = clamp(h.zoom * (e.key === '-' ? .9 : 1.11), .55, 3.6)
    actions.change()
  }
  const leave = () => actions.focus(null)
  el.addEventListener('pointerdown', press); el.addEventListener('pointermove', move)
  el.addEventListener('pointerup', lift); el.addEventListener('pointercancel', lift)
  el.addEventListener('lostpointercapture', lift); el.addEventListener('pointerleave', leave)
  el.addEventListener('wheel', wheel, { passive: false }); el.addEventListener('keydown', key)
  return () => {
    el.removeEventListener('pointerdown', press); el.removeEventListener('pointermove', move)
    el.removeEventListener('pointerup', lift); el.removeEventListener('pointercancel', lift)
    el.removeEventListener('lostpointercapture', lift); el.removeEventListener('pointerleave', leave)
    el.removeEventListener('wheel', wheel); el.removeEventListener('keydown', key)
  }
}
