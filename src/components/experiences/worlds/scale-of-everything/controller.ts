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

/**
 * The tour (hub decision C1-7): person → observable universe at viewing pace (~5 s per decade),
 * a quick return to the person, then in through the skin and the three focus sinks to the
 * carbon-12 nucleus, and a quick return. Dwells at landmarks.
 */
export const TOUR: AutopilotKey[] = [
  { s: 2.3, dwell: 1 },
  { s: 7.3, dwell: 2.5 },
  { s: 12.5, dwell: 2 },
  { s: 21.3, dwell: 2.5 },
  { s: 26.5, dwell: 2.5 },
  { s: 0.35, dwell: 2, fast: true },
  { s: -1.0, dwell: 1.5 },
  { s: -3.0, dwell: 2 },
  { s: -4.6, dwell: 2 },
  { s: -5.3, dwell: 2 },
  { s: -6.6, dwell: 2 },
  { s: -7.9, dwell: 2.5 },
  { s: -11, dwell: 1.5 },
  { s: -13.7, dwell: 3 },
  { s: 0.35, dwell: 2, fast: true },
]

/** On first open the tour holds on the student this long before it leaves him (s). */
export const OPENING_HOLD_S = 3.5

/** One wheel event moves the zoom target by at most this many decades (a hard flick glides, it does not jump). */
export const WHEEL_MAX_DECADES = 0.35

/** Viewing pace: ~5 s per decade. The faster option is three times that. */
export const TOUR_SPEED = 0.2
export const TOUR_SPEED_FAST = 0.6

/** The person framed (HERO A): the student on the grass, U ≈ 2.2 m. */
export const PERSON_S = 0.35

/**
 * The person's framing for a viewport: s sizes the view's height, so on a portrait screen the
 * lying student (≈ 1.8 m along the screen's width) would be cut off; widen until he fits.
 */
export function personSFor(width: number, height: number): number {
  if (!(width > 0 && height > width)) return PERSON_S
  return PERSON_S + Math.min(0.5, Math.log10(height / width) + 0.1)
}

export class Controller {
  params: ZoomParams
  zoom: ZoomState
  yaw = 0
  pitch = 0
  resetting = false
  plan: AutopilotPlan | null = null
  planT = 0
  /** Cruise speed of the tour (decades/s): TOUR_SPEED or TOUR_SPEED_FAST. */
  speed = TOUR_SPEED
  /** The keys the running plan was built from (to re-time it when the pace changes). */
  private planKeys: readonly AutopilotKey[] = []
  keys = { zoomIn: false, zoomOut: false, left: false, right: false, up: false, down: false }
  /** Bumped on every user input (HUD uses it to stop the opening tour, etc.). */
  inputs = 0

  /** The person's framing on this screen (personSFor); the tour's PERSON_S keys land here. */
  personS = PERSON_S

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
  play(keys: readonly AutopilotKey[] = TOUR, speed = this.speed) {
    if (this.params.reducedMotion) return
    keys = keys.map((k) => (k.s === PERSON_S && this.personS !== PERSON_S ? { ...k, s: this.personS } : k))
    this.plan = buildAutopilot(this.zoom.s, keys, speed)
    this.planKeys = keys
    this.planT = 0
  }

  /** Change the tour's pace; a running tour continues from where it is at the new pace. */
  setSpeed(speed: number) {
    this.speed = speed
    if (!this.plan) return
    const a = autopilotAt(this.plan, this.planT)
    const rest = this.planKeys.slice(Math.max(0, a.segment + (a.dwelling ? 1 : 0)))
    if (!rest.length) return
    this.plan = buildAutopilot(this.zoom.s, rest, speed)
    this.planKeys = rest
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
    this.zoom = nudgeTarget(this.zoom, Math.max(-WHEEL_MAX_DECADES, Math.min(WHEEL_MAX_DECADES, ds)), this.params)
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
    // Orbiting is for looking around a paused view: once the zoom moves again the view eases
    // back to straight down, so the zoom itself always runs along the one axis.
    if (this.moving && (this.yaw !== 0 || this.pitch !== 0)) this.resetting = true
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
