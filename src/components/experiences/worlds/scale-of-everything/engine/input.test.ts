import { describe, expect, it } from 'vitest'
import {
  autopilotAt,
  buildAutopilot,
  DEFAULT_ZOOM,
  directSet,
  isZooming,
  keyZoomDelta,
  nudgeTarget,
  orbitDrag,
  orbitReset,
  ORBIT_PITCH_LIMIT,
  pinchToS,
  release,
  sampleVelocity,
  setTarget,
  springStep,
  SPIKE_TOUR,
  stepZoom,
  wheelToDecades,
  zoomState,
  type ZoomState,
} from './input'

function run(state: ZoomState, seconds: number, hz: number, p = DEFAULT_ZOOM): ZoomState {
  let s = state
  const n = Math.round(seconds * hz)
  for (let i = 0; i < n; i++) s = stepZoom(s, 1 / hz, p)
  return s
}

describe('wheel and pinch mapping', () => {
  it('normalises deltaMode and boosts ctrl+wheel (trackpad pinch)', () => {
    expect(wheelToDecades(100, 0, false, 900)).toBeCloseTo(0.12, 12)
    expect(wheelToDecades(3, 1, false, 900)).toBeCloseTo(3 * 16 * 0.0012, 12)
    expect(wheelToDecades(1, 2, false, 900)).toBeCloseTo(900 * 0.0012, 12)
    // ctrl+wheel (trackpad pinch) is 1:1 with the page scale browsers apply, exp(−deltaY/100).
    expect(wheelToDecades(-10, 0, true, 900)).toBeCloseTo(Math.log10(Math.exp(10 / 100)) * -1, 12)
    // About one decade per 830 px of wheel; wheel down zooms out.
    expect(wheelToDecades(833, 0, false, 900)).toBeCloseTo(1, 2)
  })

  it('pinch is physical 1:1: spreading the fingers 10× zooms in one decade', () => {
    expect(pinchToS(0, 100, 1000)).toBeCloseTo(-1, 12)
    expect(pinchToS(2, 300, 150)).toBeCloseTo(2 + Math.log10(2), 12)
  })
})

describe('spring', () => {
  it('is critically damped: no overshoot, settles, and is frame-rate independent', () => {
    const start = nudgeTarget(zoomState(0), 2, DEFAULT_ZOOM)
    let s = start
    let maxS = 0
    for (let i = 0; i < 120; i++) {
      s = stepZoom(s, 1 / 60, DEFAULT_ZOOM)
      maxS = Math.max(maxS, s.s)
    }
    expect(maxS).toBeLessThanOrEqual(2 + 1e-12)
    expect(s.s).toBeCloseTo(2, 5)
    // Same trajectory at 30, 60, 144 Hz (times that are whole frames at every rate).
    for (const t of [1 / 6, 0.5]) {
      const a = run(start, t, 30).s
      const b = run(start, t, 60).s
      const c = run(start, t, 144).s
      expect(Math.abs(a - b)).toBeLessThan(1e-9)
      expect(Math.abs(b - c)).toBeLessThan(1e-9)
    }
    // Two half steps equal one full step exactly (closed form).
    const one = springStep(0, 0.3, 1, 12, 0.1)
    const half = springStep(0, 0.3, 1, 12, 0.05)
    const two = springStep(half.x, half.v, 1, 12, 0.05)
    expect(two.x).toBeCloseTo(one.x, 12)
    expect(two.v).toBeCloseTo(one.v, 10)
  })

  it('clamps to the zoom range and snaps when settled', () => {
    const p = { ...DEFAULT_ZOOM, sMin: -1, sMax: 1 }
    expect(nudgeTarget(zoomState(0), 50, p).target).toBe(1)
    expect(setTarget(zoomState(0), -9, p).target).toBe(-1)
    const settled = run(nudgeTarget(zoomState(0), 0.5, p), 3, 60, p)
    expect(settled).toEqual({ s: 0.5, v: 0, target: 0.5, inertia: 0 })
    expect(isZooming(settled)).toBe(false)
  })
})

describe('inertia', () => {
  it('decays as v·e^(−t/τ), travels v·τ in total, and is clamped to 3 decades/s', () => {
    const p = DEFAULT_ZOOM
    const s = release(directSet(zoomState(0), 0, p), 2, p)
    expect(isZooming(s)).toBe(true)
    const after = run(s, 5, 120)
    // Total travel of the target ≈ v·τ (minus the tiny tail cut at 0.01 decades/s).
    expect(after.target).toBeGreaterThan(2 * 0.35 - 0.01)
    expect(after.target).toBeLessThanOrEqual(2 * 0.35 + 1e-9)
    expect(release(zoomState(0), 50, p).inertia).toBe(3)
    expect(release(zoomState(0), -50, p).inertia).toBe(-3)
  })

  it('estimates release velocity from recent samples', () => {
    const samples = Array.from({ length: 10 }, (_, i) => ({ t: i * 16, s: 1 - i * 0.016 }))
    expect(sampleVelocity(samples)).toBeCloseTo(-1, 6)
    expect(sampleVelocity([{ t: 0, s: 0 }])).toBe(0)
  })
})

describe('reduced motion', () => {
  it('jumps straight to the target (a discrete step, never a dissolve) and has no inertia', () => {
    const p = { ...DEFAULT_ZOOM, reducedMotion: true }
    const s = nudgeTarget(zoomState(0), 1.5, p)
    expect(s.s).toBe(1.5)
    expect(release(s, 2, p).inertia).toBe(0)
    expect(stepZoom({ ...s, target: 1 }, 1 / 60, p).s).toBe(1)
  })
})

describe('keyboard and orbit', () => {
  it('holds +/− at 1 decade per second', () => {
    expect(keyZoomDelta(true, false, 0.5)).toBeCloseTo(-0.5, 12)
    expect(keyZoomDelta(false, true, 0.25)).toBeCloseTo(0.25, 12)
    expect(keyZoomDelta(true, true, 1)).toBe(0)
  })

  it('drag orbits with a pitch limit and reset eases back to straight down', () => {
    const o = orbitDrag({ yaw: 0, pitch: 0 }, 100, 1e5, 1000)
    expect(o.pitch).toBe(ORBIT_PITCH_LIMIT)
    expect(o.yaw).toBeCloseTo((-100 * Math.PI) / 1000, 12)
    let r = o
    for (let i = 0; i < 240; i++) r = orbitReset(r, 1 / 60)
    expect(r).toEqual({ yaw: 0, pitch: 0 })
    expect(orbitReset(o, 1 / 60, 8, true)).toEqual({ yaw: 0, pitch: 0 })
  })
})

describe('autopilot', () => {
  const plan = buildAutopilot(0, SPIKE_TOUR, 0.8, 0.8)

  it('is continuous with bounded speed and holds still during dwells', () => {
    let prev = autopilotAt(plan, 0).s
    let maxSpeed = 0
    const dt = 1 / 240
    for (let t = dt; t <= plan.duration + 1; t += dt) {
      const a = autopilotAt(plan, t)
      const v = Math.abs(a.s - prev) / dt
      maxSpeed = Math.max(maxSpeed, v)
      if (a.dwelling && !a.done) expect(a.s).toBe(plan.segments[a.segment].to)
      prev = a.s
    }
    expect(maxSpeed).toBeLessThanOrEqual(0.8 * 1.001)
    expect(autopilotAt(plan, plan.duration + 5)).toMatchObject({ s: -5.2, done: true })
  })

  it('has a smooth (C¹) start and end of every move and takes ~|Δs|/v + ramp per move', () => {
    for (const g of plan.segments) {
      const at = (t: number) => autopilotAt(plan, g.t0 + t).s
      const eps = 1e-3
      expect(Math.abs(at(eps) - at(0)) / eps).toBeLessThan(0.01)
      expect(Math.abs(at(g.moveT) - at(g.moveT - eps)) / eps).toBeLessThan(0.01)
      const d = Math.abs(g.to - g.from)
      if (d / 0.8 >= 0.8) expect(g.moveT).toBeCloseTo(d / 0.8 + 0.8, 9)
    }
    console.log(`spike tour: ${plan.duration.toFixed(1)} s for ${plan.segments.length} moves`)
  })

  it('handles short moves with a two-ramp profile', () => {
    const p = buildAutopilot(0, [{ s: 0.1, dwell: 0 }], 0.8, 0.8)
    expect(p.segments[0].moveT).toBeCloseTo(0.25, 12)
    expect(autopilotAt(p, 0.125).s).toBeCloseTo(0.05, 9)
    expect(autopilotAt(p, 1).s).toBe(0.1)
  })
})
