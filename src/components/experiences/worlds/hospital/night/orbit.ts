import type { View } from './engine'

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
export const limits = { yaw: .95, down: -.16, up: .72, near: 9, far: .7 }

/** Drag to turn, wheel or pinch to come closer to the spot under the pointer, two fingers to slide, tap to choose. */
export function bindView(canvas: HTMLCanvasElement, read: () => View, spot: (x: number, y: number) => { x: number; y: number },
  write: (view: View) => void, tap: (x: number, y: number) => void, reset: () => void) {
  const held = new Map<number, [number, number]>()
  let travel = 0
  const place = (e: { clientX: number; clientY: number }) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] as [number, number] }
  function zoomAt(view: View, factor: number, x: number, y: number) {
    const zoom = clamp(view.zoom * factor, limits.far, limits.near), k = 1 - view.zoom / zoom, at = spot(x, y)
    return { ...view, zoom, x: clamp(view.x + (at.x - origin.x - view.x) * k, -16, 16), y: clamp(view.y + (at.y - origin.y - view.y) * k, -14, 14) }
  }
  // The point the camera looks at without the reader's own shift.
  const origin = { x: 0, y: 0 }
  function down(e: PointerEvent) {
    if (e.button !== 0 && e.button !== 2) return
    if (!held.size) travel = 0
    canvas.setPointerCapture(e.pointerId); held.set(e.pointerId, place(e))
  }
  function move(e: PointerEvent) {
    const a = held.get(e.pointerId)
    if (!a) return
    const b = place(e), other = [...held].find(([id]) => id !== e.pointerId)?.[1], dx = b[0] - a[0], dy = b[1] - a[1]
    travel += Math.hypot(dx, dy)
    if (travel < 4 && !other) return
    held.set(e.pointerId, b)
    let view = { ...read() }
    if (other || e.shiftKey || e.buttons === 2) {
      const k = other ? .5 : 1, from = spot(a[0], a[1]), to = spot(b[0], b[1])
      view.x = clamp(view.x - (to.x - from.x) * k, -16, 16); view.y = clamp(view.y - (to.y - from.y) * k, -14, 14)
      if (other) view = zoomAt(view, Math.hypot(b[0] - other[0], b[1] - other[1]) / Math.max(8, Math.hypot(a[0] - other[0], a[1] - other[1])), (b[0] + other[0]) / 2, (b[1] + other[1]) / 2)
    } else {
      const s = Math.max(280, Math.min(canvas.clientWidth, canvas.clientHeight))
      view.yaw = clamp(view.yaw - dx / s * 1.5, -limits.yaw, limits.yaw); view.pitch = clamp(view.pitch + dy / s * 1.3, limits.down, limits.up)
    }
    write(view)
  }
  function up(e: PointerEvent) {
    const at = held.get(e.pointerId)
    if (at && held.size === 1 && travel < 6 && e.type === 'pointerup' && e.button === 0) tap(...place(e))
    if (held.size > 1) travel = 99
    held.delete(e.pointerId)
  }
  function wheel(e: WheelEvent) { e.preventDefault(); write(zoomAt(read(), Math.exp(-clamp(e.deltaY, -180, 180) * .0019), ...place(e))) }
  const stop = (e: Event) => e.preventDefault()
  const on = [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up], ['lostpointercapture', up], ['contextmenu', stop], ['dblclick', reset]] as const
  for (const [name, f] of on) canvas.addEventListener(name, f as EventListener)
  canvas.addEventListener('wheel', wheel, { passive: false })
  return { base: (x: number, y: number) => { origin.x = x; origin.y = y }, off: () => { for (const [name, f] of on) canvas.removeEventListener(name, f as EventListener); canvas.removeEventListener('wheel', wheel) } }
}
