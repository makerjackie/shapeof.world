/**
 * Zoom input as pure functions / reducers. The React layer turns DOM events into calls
 * and runs `stepZoom` once per frame with the real dt.
 *
 * Model: input sets a TARGET s; the displayed s follows a critically damped spring
 * (no overshoot, frame-rate independent: integrated in closed form). Direct
 * manipulation (pinch) writes s itself, and its release velocity becomes inertia that
 * pushes the target: v·e^(−t/τ), |v| ≤ 3 decades/s. Reduced motion: no inertia and the
 * spring is skipped (s jumps to the target: a discrete step, never a dissolve).
 *
 * Sign convention: s grows when zooming OUT. Wheel down (deltaY > 0) zooms out.
 */
import { clamp } from './math'

export interface ZoomParams {
  sMin: number
  sMax: number
  /** Spring angular frequency ω (1/s). 12 ≈ settles in ~0.4 s. */
  omega: number
  /** Inertia time constant τ (s). */
  inertiaTau: number
  /** Inertia speed clamp (decades/s). */
  maxInertia: number
  reducedMotion: boolean
}

export const DEFAULT_ZOOM: ZoomParams = {
  sMin: -5.3,
  sMax: 27.1,
  omega: 12,
  inertiaTau: 0.35,
  maxInertia: 3,
  reducedMotion: false,
}

export interface ZoomState {
  /** Displayed s. */
  s: number
  /** Spring velocity (decades/s). */
  v: number
  /** Where the spring is heading. */
  target: number
  /** Inertia velocity applied to the target (decades/s). */
  inertia: number
}

export function zoomState(s: number): ZoomState {
  return { s, v: 0, target: s, inertia: 0 }
}

/** Decades per wheel pixel (chip-zoom: 0.0012 ⇒ ~1 decade per 830 px). */
export const WHEEL_DECADES_PER_PX = 0.0012
/**
 * Gain for trackpad pinch, which browsers deliver as wheel + ctrlKey: Chrome and Safari scale the
 * page by exp(−deltaY/100), so 1:1 with the fingers is deltaY / (100 · ln 10) decades.
 */
export const PINCH_WHEEL_GAIN = 1 / (100 * Math.LN10 * 0.0012)
const LINE_PX = 16

/**
 * Wheel event → Δs (decades). deltaMode 0 = pixels, 1 = lines (×16 px), 2 = pages (×viewport height).
 * ctrlKey marks a trackpad pinch (Chrome/Safari/Firefox) → ×3 gain.
 */
export function wheelToDecades(deltaY: number, deltaMode: number, ctrlKey: boolean, viewportHeight: number): number {
  const px = deltaMode === 1 ? deltaY * LINE_PX : deltaMode === 2 ? deltaY * viewportHeight : deltaY
  return px * WHEEL_DECADES_PER_PX * (ctrlKey ? PINCH_WHEEL_GAIN : 1)
}

/** Nudge the target by Δs (wheel, keyboard step). Cancels inertia. */
export function nudgeTarget(state: ZoomState, ds: number, p: ZoomParams): ZoomState {
  const target = clamp(state.target + ds, p.sMin, p.sMax)
  if (p.reducedMotion) return { s: target, v: 0, target, inertia: 0 }
  return { ...state, target, inertia: 0 }
}

/** Fly to an absolute s (buttons, share links). */
export function setTarget(state: ZoomState, s: number, p: ZoomParams): ZoomState {
  return nudgeTarget(state, s - state.target, p)
}

/**
 * Two-finger pinch: s = s0 − gain·log10(d/d0). gain 1 is the physical 1:1 feel (the
 * thing under the fingers grows by exactly the finger spread); chip-zoom used 2.
 */
export function pinchToS(s0: number, d0: number, d: number, gain = 1): number {
  return s0 - gain * Math.log10(d / d0)
}

/** Direct manipulation: s follows the fingers exactly (no spring lag). */
export function directSet(state: ZoomState, s: number, p: ZoomParams): ZoomState {
  const c = clamp(s, p.sMin, p.sMax)
  return { s: c, v: 0, target: c, inertia: 0 }
}

/** Release of a pinch with measured velocity (decades/s) → inertia (none under reduced motion). */
export function release(state: ZoomState, velocity: number, p: ZoomParams): ZoomState {
  if (p.reducedMotion) return { ...state, inertia: 0 }
  return { ...state, inertia: clamp(velocity, -p.maxInertia, p.maxInertia) }
}

/** Velocity (decades/s) from recent (time ms, s) samples: least-squares slope over the last `windowMs`. */
export function sampleVelocity(samples: readonly { t: number; s: number }[], windowMs = 100): number {
  if (samples.length < 2) return 0
  const tEnd = samples[samples.length - 1].t
  const recent = samples.filter((x) => tEnd - x.t <= windowMs)
  if (recent.length < 2) return 0
  const n = recent.length
  const mt = recent.reduce((a, x) => a + x.t, 0) / n
  const ms = recent.reduce((a, x) => a + x.s, 0) / n
  let num = 0
  let den = 0
  for (const x of recent) {
    num += (x.t - mt) * (x.s - ms)
    den += (x.t - mt) ** 2
  }
  return den > 0 ? (num / den) * 1000 : 0
}

/**
 * Critically damped spring, exact solution over dt:
 *   x(t) = target + (c1 + c2·t)·e^(−ωt),  c1 = x0 − target,  c2 = v0 + ω·c1
 *   v(t) = (c2 − ω·(c1 + c2·t))·e^(−ωt)
 * Frame-rate independent: two half steps equal one full step.
 */
export function springStep(x: number, v: number, target: number, omega: number, dt: number): { x: number; v: number } {
  const c1 = x - target
  const c2 = v + omega * c1
  const e = Math.exp(-omega * dt)
  return { x: target + (c1 + c2 * dt) * e, v: (c2 - omega * (c1 + c2 * dt)) * e }
}

/**
 * Advance one frame. Inertia moves the target by v·τ·(1 − e^(−dt/τ)) and decays by e^(−dt/τ)
 * (exact integral of v·e^(−t/τ)); then the spring pulls s towards the target.
 */
export function stepZoom(state: ZoomState, dt: number, p: ZoomParams): ZoomState {
  let { target, inertia } = state
  if (inertia !== 0) {
    const decay = Math.exp(-dt / p.inertiaTau)
    target = clamp(target + inertia * p.inertiaTau * (1 - decay), p.sMin, p.sMax)
    inertia = Math.abs(inertia * decay) < 0.01 || target === p.sMin || target === p.sMax ? 0 : inertia * decay
  }
  if (p.reducedMotion) return { s: target, v: 0, target, inertia: 0 }
  const { x, v } = springStep(state.s, state.v, target, p.omega, dt)
  // Snap when settled so idle frames can stop (demand rendering).
  if (Math.abs(x - target) < 1e-6 && Math.abs(v) < 1e-5 && inertia === 0) return { s: target, v: 0, target, inertia: 0 }
  return { s: x, v, target, inertia }
}

/** True while the zoom is moving (orbit input should be ignored then: the camera never turns while zooming). */
export function isZooming(state: ZoomState): boolean {
  return state.inertia !== 0 || Math.abs(state.v) > 1e-3 || Math.abs(state.s - state.target) > 1e-4
}

/** Keyboard: held +/- zoom at `rate` decades/s; returns Δs for this frame. Home/End handled by the caller via setTarget. */
export function keyZoomDelta(zoomIn: boolean, zoomOut: boolean, dt: number, rate = 1): number {
  return ((zoomOut ? 1 : 0) - (zoomIn ? 1 : 0)) * rate * dt
}

// ---- Orbit ----

export interface OrbitState {
  yaw: number
  pitch: number
}

/** Pitch limit (radians) — matches camera.ts PITCH_LIMIT. */
export const ORBIT_PITCH_LIMIT = (80 * Math.PI) / 180

/** Drag (px) → yaw/pitch; a drag across the full viewport height turns by π. */
export function orbitDrag(o: OrbitState, dx: number, dy: number, viewportHeight: number): OrbitState {
  const k = Math.PI / viewportHeight
  return { yaw: o.yaw - dx * k, pitch: clamp(o.pitch + dy * k, -ORBIT_PITCH_LIMIT, ORBIT_PITCH_LIMIT) }
}

/** "Reset view": ease yaw/pitch back to 0 (critically damped; instant under reduced motion). */
export function orbitReset(o: OrbitState, dt: number, omega = 8, reducedMotion = false): OrbitState {
  if (reducedMotion) return { yaw: 0, pitch: 0 }
  const e = Math.exp(-omega * dt)
  const yaw = Math.abs(o.yaw * e) < 1e-5 ? 0 : o.yaw * e
  const pitch = Math.abs(o.pitch * e) < 1e-5 ? 0 : o.pitch * e
  return { yaw, pitch }
}

// ---- Autopilot ----

export interface AutopilotKey {
  /** s to reach. */
  s: number
  /** Seconds to hold there after arriving. */
  dwell: number
  /** A quick return leg: cruise at max(speed, 0.8 decades/s) instead of the plan's speed. */
  fast?: boolean
}

/** The quick legs' cruise speed (decades/s). */
export const AUTOPILOT_FAST = 0.8

export interface AutopilotPlan {
  start: number
  segments: { from: number; to: number; t0: number; moveT: number; dwell: number }[]
  /** Cruise speed (decades/s). */
  speed: number
  /** Ease-in/out time at each end of a move (s). */
  ramp: number
  duration: number
}

/**
 * Piecewise s(t): from `start`, move to each key at `speed` decades/s with a smooth
 * trapezoidal velocity (ramps of `ramp` s at each end), then dwell. 1 m → 1e26 m at
 * 0.8 decades/s takes ~33 s plus dwells.
 */
export function buildAutopilot(start: number, keys: readonly AutopilotKey[], speed = 0.8, ramp = 0.8): AutopilotPlan {
  let t = 0
  let from = start
  const segments: AutopilotPlan['segments'] = []
  for (const k of keys) {
    const dist = Math.abs(k.s - from)
    const v = k.fast ? Math.max(speed, AUTOPILOT_FAST) : speed
    // Trapezoid: with ramps r, distance = v·(T − r). Moves shorter than one ramp use a
    // two-ramp profile (r = T/2) with the same peak speed: T = 2·dist/speed.
    const moveT = dist / v < ramp ? (2 * dist) / v : dist / v + ramp
    segments.push({ from, to: k.s, t0: t, moveT, dwell: k.dwell })
    t += moveT + k.dwell
    from = k.s
  }
  return { start, segments, speed, ramp, duration: t }
}

/**
 * Normalised position along a move of length T with a smooth-ramped velocity profile:
 * velocity rises with smoothstep over r, cruises, then falls over r. Returns u ∈ [0,1].
 */
function rampedProgress(t: number, T: number, r: number): number {
  if (t <= 0) return 0
  if (t >= T) return 1
  // Velocity v(t) = smoothstep ramp; its integral in closed form. Cruise speed normalised so total = 1.
  const vmax = 1 / (T - r) // area of trapezoid with smoothstep ramps = vmax·(T − r)
  const rampArea = (x: number) => {
    // ∫0^x smoothstep(t/r) dt = r·(u³ − u⁴/2), u = x/r
    const u = x / r
    return r * (u * u * u - (u * u * u * u) / 2)
  }
  if (t < r) return vmax * rampArea(t)
  if (t <= T - r) return vmax * (r / 2 + (t - r))
  return 1 - vmax * rampArea(T - t)
}

/** s at time t (seconds) and whether the plan is dwelling / done. */
export function autopilotAt(plan: AutopilotPlan, t: number): { s: number; segment: number; dwelling: boolean; done: boolean } {
  if (!plan.segments.length) return { s: plan.start, segment: -1, dwelling: true, done: true }
  for (let i = 0; i < plan.segments.length; i++) {
    const g = plan.segments[i]
    if (t < g.t0 + g.moveT) {
      const r = Math.min(plan.ramp, g.moveT / 2)
      const u = rampedProgress(t - g.t0, g.moveT, r)
      return { s: g.from + (g.to - g.from) * u, segment: i, dwelling: false, done: false }
    }
    if (t < g.t0 + g.moveT + g.dwell) return { s: g.to, segment: i, dwelling: true, done: false }
  }
  const last = plan.segments[plan.segments.length - 1]
  return { s: last.to, segment: plan.segments.length - 1, dwelling: true, done: true }
}

/** The spike tour: person → observable universe → back → nucleus, with dwells at landmarks. */
export const SPIKE_TOUR: AutopilotKey[] = [
  { s: 0.25, dwell: 2 },
  { s: 7.3, dwell: 2 },
  { s: 12.5, dwell: 2 },
  { s: 21.5, dwell: 2 },
  { s: 27, dwell: 3 },
  { s: 0.25, dwell: 2 },
  { s: -2.3, dwell: 2 },
  { s: -4.3, dwell: 2 },
  { s: -5.2, dwell: 3 },
]
