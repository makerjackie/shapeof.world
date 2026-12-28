import { Vector3, type PerspectiveCamera } from 'three'
import { BODY_IDS, type BodyId } from './bodies'
import { aim, type Flight } from './flight'
import { keyOf, type Slots, type View } from './layout'
import { estimateAt } from './signal'

export type Drag = ReturnType<typeof makeDrag>
export const makeDrag = () => ({
  yaw: 0, pitch: 0, zoom: 1, toYaw: 0, toPitch: 0, toZoom: 1, fresh: true,
  baseNow: [0, 0] as [number, number], distance: 0,
})
type Latest = { view: View; onEstimate?: (seconds: number) => void; pickable: (id: BodyId) => boolean; onPick: (id: BodyId) => void; onInteract: () => void }

export function gestures(canvas: HTMLCanvasElement, camera: PerspectiveCamera, slots: Slots, drag: Drag,
  latest: { current: Latest }, flight: { current: Flight }) {
  const down = new Map<number, { x: number; y: number }>(), a = new Vector3()
  let moved = 0, spread = 0, multi = false, step = ''
  const measure = (e: PointerEvent) => {
    const set = latest.current.onEstimate
    if (!set || !slots.earth.on || !slots.moon.on) return
    const rect = canvas.getBoundingClientRect()
    a.copy(slots.earth.p).applyMatrix4(camera.projectionMatrix)
    const left = (a.x + 1) / 2 * rect.width, top = (1 - a.y) / 2 * rect.height
    a.copy(slots.moon.p).applyMatrix4(camera.projectionMatrix)
    const seconds = estimateAt(e.clientX - rect.left - left, e.clientY - rect.top - top,
      (a.x + 1) / 2 * rect.width - left, (1 - a.y) / 2 * rect.height - top)
    if (seconds != null) set(seconds)
  }
  const apart = () => {
    const [p, r] = [...down.values()]
    return Math.hypot(p.x - r.x, p.y - r.y)
  }
  const press = (e: PointerEvent) => {
    if (e.button !== 0) return
    if (!down.size) { moved = 0; multi = false; step = keyOf(latest.current.view) }
    down.set(e.pointerId, { x: e.clientX, y: e.clientY })
    canvas.setPointerCapture(e.pointerId)
    if (down.size === 2) { spread = apart(); multi = true }
  }
  const turn = (x: number, y: number) => {
    const v = latest.current.view, inside = v.mode === 'real' && v.step !== 'row'
    if (v.mode === 'real' && v.step === 'fly' && flight.current.target) {
      aim(flight.current, null)
      drag.toYaw = drag.yaw; drag.toPitch = drag.pitch
    }
    drag.toYaw += x * (inside ? 1 : -1); drag.toPitch += y
    latest.current.onInteract()
  }
  const move = (e: PointerEvent) => {
    const p = down.get(e.pointerId)
    if (!p || step !== keyOf(latest.current.view)) return
    const dx = e.clientX - p.x, dy = e.clientY - p.y
    p.x = e.clientX; p.y = e.clientY
    moved += Math.hypot(dx, dy)
    if (latest.current.onEstimate) {
      if (!multi && moved >= 5) measure(e)
      return
    }
    if (down.size >= 2) {
      const wide = apart()
      if (spread > 8 && wide > 8) drag.toZoom *= spread / wide
      spread = wide; latest.current.onInteract()
      return
    }
    if (moved < 5) return
    const v = latest.current.view, inside = v.mode === 'real' && v.step !== 'row'
    const k = (inside ? 1.06 : 3.34) * Math.min(1, drag.zoom) / Math.max(canvas.clientHeight, 1)
    turn(dx * k, dy * k)
  }
  const lift = (e: PointerEvent) => {
    if (!down.has(e.pointerId)) return
    const tap = !multi && down.size === 1 && moved < 5 && e.type === 'pointerup'
    down.delete(e.pointerId)
    spread = down.size === 2 ? apart() : 0
    if (!tap || step !== keyOf(latest.current.view)) return
    const box = canvas.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top
    let best: BodyId | null = null, error = Infinity
    for (const id of BODY_IDS) {
      const n = slots[id]
      if (!n.on || n.p.z > -.001 || !latest.current.pickable(id)) continue
      a.copy(n.p).applyMatrix4(camera.projectionMatrix)
      const px = (a.x + 1) / 2 * box.width, py = (1 - a.y) / 2 * box.height
      const r = Math.max(n.r / -n.p.z * camera.projectionMatrix.elements[5] * box.height / 2, 16)
      const score = Math.hypot(px - x, py - y) / r
      if (score <= 1 && score < error) { best = id; error = score }
    }
    if (best) latest.current.onPick(best)
    else measure(e)
  }
  const wheel = (e: WheelEvent) => {
    if (latest.current.onEstimate) return
    e.preventDefault()
    drag.toZoom *= Math.exp(Math.max(-65, Math.min(65, e.deltaY)) * (e.ctrlKey ? .011 : .0022))
    latest.current.onInteract()
  }
  const keys = (e: KeyboardEvent) => {
    if (latest.current.onEstimate || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.isComposing || document.querySelector('dialog[open]')) return
    if ((e.target as HTMLElement)?.closest?.('input,textarea,select,[role=slider],[role=menu],[contenteditable]')) return
    // Let the shared StepBar have left, right and Space.
    const k = { a: [.16, 0], d: [-.16, 0], ArrowUp: [0, .12], ArrowDown: [0, -.12] }[e.key]
    if (k) turn(k[0], k[1])
    else if (e.key === '+' || e.key === '=') drag.toZoom *= .86
    else if (e.key === '-') drag.toZoom *= 1.16
    else return
    latest.current.onInteract(); e.preventDefault()
  }
  const events = new AbortController(), { signal } = events
  canvas.addEventListener('pointerdown', press, { signal }); canvas.addEventListener('pointermove', move, { signal })
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) canvas.addEventListener(event, lift, { signal })
  canvas.addEventListener('wheel', wheel, { passive: false, signal })
  window.addEventListener('keydown', keys, { signal })
  const cancel = () => {
    for (const id of down.keys()) if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id)
    down.clear(); spread = moved = 0; multi = false
  }
  window.addEventListener('blur', cancel, { signal })
  document.addEventListener('visibilitychange', cancel, { signal })
  return () => { events.abort(); cancel() }
}
