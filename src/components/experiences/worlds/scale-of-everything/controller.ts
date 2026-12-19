/**
 * All camera input state for the world, as one plain object the React layer mutates and the
 * render loop steps once per frame (no React state per frame).
 *
 * Rules (hub decision 1): the camera never rotates while zooming. Orbit drags are ignored
 * while the zoom moves or the autopilot runs; "reset view" eases yaw/pitch back to 0.
 */
import {
  buildAutopilot,
  autopilotAt,
  DEFAULT_ZOOM,
  directSet,
  isZooming,
  keyZoomDelta,
  nudgeTarget,
  orbitDrag,
  orbitReset,
  release,
  setTarget,
  stepZoom,
  zoomState,
  type AutopilotKey,
  type AutopilotPlan,
  type ZoomParams,
  type ZoomState,
} from './engine/input'
import { SPIKE_S_MAX, SPIKE_S_MIN } from './engine/spike-graph'
import { pitchLimitAt } from './engine/inward-graph'

/** The tour: person → observable universe → back → down to the carbon-12 nucleus (dwells at landmarks). */
export const TOUR: AutopilotKey[] = [
  { s: 7.3, dwell: 2 },
  { s: 12.5, dwell: 2 },
  { s: 21.5, dwell: 2 },
  { s: 27, dwell: 3 },
  { s: 0.25, dwell: 2 },
  { s: -2.3, dwell: 2 },
  { s: -4.6, dwell: 2 },
  { s: -5.2, dwell: 2 },
  { s: -6.6, dwell: 2 },
  { s: -7.9, dwell: 3 },
  { s: -9.6, dwell: 2 },
  { s: -11.5, dwell: 2 },
  { s: -13.7, dwell: 4 },
  { s: 0.25, dwell: 2 },
]

/** The person framed: 1.7 m person, U ≈ 1.8 m. */
export const PERSON_S = 0.25

export class Controller {
  params: ZoomParams
  zoom: ZoomState
  yaw = 0
  pitch = 0
  resetting = false
  plan: AutopilotPlan | null = null
  planT = 0
  keys = { zoomIn: false, zoomOut: false, left: false, right: false, up: false, down: false }
  /** Bumped on every user input (HUD uses it to stop the opening tour, etc.). */
  inputs = 0

  constructor(s: number, reducedMotion: boolean, yaw = 0, pitch = 0) {
    this.params = { ...DEFAULT_ZOOM, sMin: SPIKE_S_MIN, sMax: SPIKE_S_MAX, reducedMotion }
    this.zoom = zoomState(s)
    this.yaw = yaw
    this.pitch = pitch
  }

  get s() {
    return this.zoom.s
  }

  get playing() {
    return this.plan !== null
  }

  get moving() {
    return this.plan !== null || isZooming(this.zoom)
  }

  /** Start the tour (or a custom key list) from the current scale. */
  play(keys: readonly AutopilotKey[] = TOUR, speed = 0.8) {
    if (this.params.reducedMotion) return
    this.plan = buildAutopilot(this.zoom.s, keys, speed)
    this.planT = 0
  }

  stop() {
    if (!this.plan) return
    this.plan = null
    this.zoom = zoomState(this.zoom.s)
  }

  /** Fly to a scale at constant speed in s (≤ ~4 s), or snap under reduced motion. */
  flyTo(s: number) {
    this.inputs++
    if (this.params.reducedMotion) {
      this.plan = null
      this.zoom = setTarget(this.zoom, s, this.params)
      return
    }
    const ds = Math.abs(s - this.zoom.s)
    this.plan = buildAutopilot(this.zoom.s, [{ s, dwell: 0 }], Math.max(0.8, ds / 3.5), 0.6)
    this.planT = 0
  }

  wheel(ds: number) {
    this.inputs++
    this.stop()
    this.zoom = nudgeTarget(this.zoom, ds, this.params)
  }

  pinch(s: number) {
    this.inputs++
    this.stop()
    this.zoom = directSet(this.zoom, s, this.params)
  }

  pinchEnd(velocity: number) {
    this.zoom = release(this.zoom, velocity, this.params)
  }

  /** Orbit drag in CSS px; ignored while a wheel/pinch zoom is still gliding. */
  drag(dx: number, dy: number, viewportHeight: number) {
    this.inputs++
    // A drag during the tour takes over: the tour stops (the zoom halts in place), then orbits.
    if (this.plan) this.stop()
    if (this.moving) return
    this.resetting = false
    const o = orbitDrag({ yaw: this.yaw, pitch: this.pitch }, dx, dy, viewportHeight)
    this.yaw = o.yaw
    this.pitch = o.pitch
  }

  resetView() {
    this.inputs++
    this.resetting = true
  }

  /** Exact state for scripts / share links. */
  set(s: number, yaw = this.yaw, pitch = this.pitch) {
    this.plan = null
    this.zoom = zoomState(Math.min(this.params.sMax, Math.max(this.params.sMin, s)))
    this.yaw = yaw
    this.pitch = pitch
    this.resetting = false
  }

  step(dt: number): { s: number; yaw: number; pitch: number } {
    const k = this.keys
    if (k.zoomIn || k.zoomOut) {
      this.stop()
      this.zoom = nudgeTarget(this.zoom, keyZoomDelta(k.zoomIn, k.zoomOut, dt, 1), this.params)
    }
    if (this.plan) {
      this.planT += dt
      const a = autopilotAt(this.plan, this.planT)
      this.zoom = zoomState(a.s)
      if (a.done) this.plan = null
    } else {
      this.zoom = stepZoom(this.zoom, dt, this.params)
    }
    if (!this.moving && (k.left || k.right || k.up || k.down)) {
      const rate = 1.2 * dt
      this.yaw += ((k.left ? 1 : 0) - (k.right ? 1 : 0)) * rate
      const o = orbitDrag({ yaw: this.yaw, pitch: this.pitch }, 0, ((k.down ? 1 : 0) - (k.up ? 1 : 0)) * rate * 500 / Math.PI, 500)
      this.pitch = o.pitch
      this.resetting = false
    }
    if (this.resetting) {
      const o = orbitReset({ yaw: this.yaw, pitch: this.pitch }, dt, 8, this.params.reducedMotion)
      this.yaw = o.yaw
      this.pitch = o.pitch
      if (o.yaw === 0 && o.pitch === 0) this.resetting = false
    }
    // Inside the skin the tilt is limited (inward-graph.ts pitchLimitAt).
    const lim = pitchLimitAt(this.zoom.s)
    this.pitch = Math.min(lim, Math.max(-lim, this.pitch))
    return { s: this.zoom.s, yaw: this.yaw, pitch: this.pitch }
  }
}
