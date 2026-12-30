import { MathUtils, Vector3, type PerspectiveCamera } from 'three'
import { clamp, smooth } from './model'

export const radius = 6371
export const startHeight = 20_000
export const eyeAt = [18.694, 126.833] as const
const rad = Math.PI / 180
const centre = new Vector3(0, -radius, 0)

/** Earth-fixed frame used by the storm. East, up, south at the eye. */
export function normalAt(latitude: number, longitude: number, out = new Vector3()) {
  const b = rad * latitude, a = rad * eyeAt[0], l = rad * (longitude - eyeAt[1])
  const x = Math.cos(b) * Math.cos(l)
  return out.set(Math.cos(b) * Math.sin(l), x * Math.cos(a) + Math.sin(b) * Math.sin(a), x * Math.sin(a) - Math.sin(b) * Math.cos(a))
}

export const beijing = normalAt(39.9248428735, 116.326721268)
export const shanghai = normalAt(31.23, 121.47)
export const rulerKm = radius * beijing.angleTo(shanghai)
export const shieldKm = 2 * Math.sqrt(637770.75 / Math.PI)

export const overlook = { target: [0, 9, 0] as [number, number, number], distance: 421, yaw: 1.024, pitch: 0.350 }
export const approach = (upright: boolean) => upright ? { ...overlook, distance: 526, pitch: 0.53 } : overlook

/** One coordinate on the shot, independent of elapsed time. All inputs
 * can retrace it. At 1 the original overlook takes over with no cut. */
export type Orbit = {
  at: number
  auto: -1 | 0 | 1 | 'jump'
  turn: number
  held: boolean
  wheelUntil: number
  project?: (camera: PerspectiveCamera, width: number, height: number, dt: number) => void
}
export function orbitAt(at: number): Orbit { return { at, auto: 0, turn: 0, held: false, wheelUntil: 0 } }

// A trackpad can keep sending decreasing deltas after crossing the
// landing. Do not feed that tail into the overlook's opposite zoom.
const wheelGap = 170
export function coasting(trip: Orbit, event: WheelEvent) {
  if (!trip.wheelUntil) return false
  const continuing = event.timeStamp < trip.wheelUntil && (event.ctrlKey ? -event.deltaY : event.deltaY) > 0
  trip.wheelUntil = continuing ? event.timeStamp + wheelGap : 0
  return continuing
}

export function advance(trip: Orbit, delta: number, calm: boolean) {
  if (trip.auto) {
    // The hand and wheel set the position directly. Only Next and
    // resuming a stopped dive use the full 2.8-second camera path.
    const end = trip.auto === -1 ? 0 : 1
    const seconds = trip.auto === 1 ? 2.8 : 1.6
    const step = delta / seconds
    if (calm || Math.abs(end - trip.at) <= step + 1e-9) trip.at = end
    else trip.at += end ? step : -step
    if (trip.at === 0 || trip.at === 1) trip.auto = 0
  }
  if (!trip.held) trip.turn = calm || Math.abs(trip.turn) < 0.0001 ? 0 : trip.turn * Math.exp(-delta * 3.6)
  return trip.at >= 1 && !trip.held && !trip.auto
}

const end = new Vector3(), target = new Vector3()
export function diveCamera(trip: Orbit, helper: PerspectiveCamera, width: number, height: number, room: { x: number; y: number }) {
  const p = trip.at, t = smooth(0, 1, p), distance = radius + startHeight
  const { pitch, yaw, distance: stop } = approach(width / height < 0.9)
  const tilt = smooth(0.34, 1, p)
  // Start looking at the centre of the disc. Home in on the very same
  // point, 9 km above the eye, before banking towards the eyewall.
  const pos = normalAt(12, 134 - trip.turn / rad, helper.position).multiplyScalar(distance).add(centre)
  const aim = target.set(...overlook.target)
  const reach = pos.sub(aim).length()
  end.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
  // Use exactly the overlook's arithmetic at handoff. A last-bit
  // discrepancy would invalidate a fully accumulated paused picture.
  if (p === 1) pos.copy(end).multiplyScalar(stop).add(aim)
  else pos.normalize().lerp(end, tilt).normalize().multiplyScalar(reach * (stop / reach) ** t).add(aim)
  aim.lerp(centre, 1 - smooth(0, 0.47, p))
  const bank = smooth(0.17, 0.92, p)
  helper.up.set(0, bank, bank - 1)
  helper.lookAt(aim)
  const column = room.x === 0.5
  const span = column ? Math.min(0.56, 0.945 * width / height, Math.max(.33, 1 - 328 / height)) : Math.min(height <= 510 ? 0.70 : 0.78, 0.563 * width / height)
  const halfAngle = Math.atan(radius / Math.sqrt(distance ** 2 - radius ** 2) / span)
  // Follow the southeast arm through the roll. Once the opening text
  // has gone, use the spare width until the overlook title arrives.
  const arm = smooth(0.41, 0.66, p) * (1 - smooth(0.68, 0.99, p))
  const fov = MathUtils.lerp(2 * halfAngle / rad, 34, smooth(0.16, 0.83, p)) + arm * (column ? 10 : 6)
  const x = MathUtils.lerp(column ? 0.5 : 0.645, room.x, t) - arm * (column ? 0.115 : 0.145)
  const y = MathUtils.lerp(column ? 0.55 : 0.47, room.y, t) - arm * 0.065
  return { fov, shiftX: (x - 0.5) * width, shiftY: (y - 0.5) * height }
}

/** The first few pixels choose a gesture. Lifting the hand releases
 * longitude, never altitude. A click during the automatic dive stops it. */
export function navigate(element: HTMLCanvasElement, trip: Orbit, calm: boolean) {
  const listeners = new AbortController(), { signal } = listeners
  let id: number | null = null, x = 0, y = 0, start = 0, turn = 0
  let axis: 'spin' | 'dive' | null = null
  let crossfade = false
  const scale = () => Math.max(145, Math.min(460, element.clientHeight * 0.44))
  element.addEventListener('pointerdown', event => {
    if (id !== null || event.button !== 0) return
    id = event.pointerId
    element.setPointerCapture(id)
    x = event.clientX; y = event.clientY; start = trip.at; turn = trip.turn
    axis = null; crossfade = false; trip.auto = 0; trip.held = true
  }, { signal })
  element.addEventListener('pointermove', event => {
    if (id !== event.pointerId) return
    const dx = event.clientX - x, dy = y - event.clientY
    if (!axis && Math.max(Math.abs(dx), Math.abs(dy)) < 4) return
    axis ??= Math.abs(dx) > Math.abs(dy) && start < 0.28 ? 'spin' : 'dive'
    if (axis === 'spin') trip.turn = clamp(turn + 1.6 * dx / Math.min(element.clientWidth, element.clientHeight), -0.30, 0.30)
    else if (calm) crossfade = dy > 14
    else trip.at = clamp(start + dy / scale())
  }, { signal })
  const release = (event: PointerEvent) => {
    if (event.pointerId !== id) return
    if (crossfade && event.type === 'pointerup') trip.auto = 1
    id = null; trip.held = false
  }
  element.addEventListener('pointerup', release, { signal })
  element.addEventListener('pointercancel', release, { signal })
  element.addEventListener('lostpointercapture', release, { signal })
  // The kit's Back button is disabled on step one. While still in this
  // shot the left arrow can nevertheless retrace its elapsed portion.
  window.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' || !trip.at || trip.held || event.defaultPrevented || event.isComposing
      || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
    const stage = element.closest('.experience-stage')
    if (!stage || stage.closest('[inert], [data-panel-open="true"]') || document.querySelector('dialog[open]')) return
    const node = event.target
    if (node instanceof Element && node !== document.body && node !== document.documentElement
      && (!stage.contains(node) || node.closest('input, textarea, select, [contenteditable], [role="slider"], [role="dialog"]'))) return
    event.preventDefault()
    trip.auto = -1
  }, { signal, capture: true })
  element.addEventListener('wheel', event => {
    event.preventDefault()
    const step = event.deltaMode === 1 ? 18 : event.deltaMode === 2 ? scale() : 1
    const dy = event.deltaY * step * (event.ctrlKey ? -1 : 1)
    if (calm) trip.auto = !trip.held && dy > 0 ? 1 : 0
    else { trip.auto = 0; trip.at = clamp(trip.at + dy / (scale() * 1.35)) }
    if (dy > 0 && (trip.at === 1 || trip.auto === 1)) trip.wheelUntil = event.timeStamp + wheelGap
  }, { signal, passive: false })
  return () => { trip.held = false; listeners.abort() }
}
