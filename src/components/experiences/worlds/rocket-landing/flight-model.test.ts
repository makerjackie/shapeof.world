import { describe, expect, it } from 'vitest'

import {
  altitudeOf,
  COAST,
  dragCoefficient,
  effectiveIsp,
  engineMassFlow,
  engineThrust,
  gravityAt,
  launchState,
  localVelocity,
  MERLIN_PROPULSION,
  RETURNING_STAGE,
  stepPlanar,
  stepVertical,
  type Planar,
  type Vehicle,
  type Vertical,
} from './flight-model'
import { EARTH, MERLIN, MERLIN_DERIVED } from './vehicle-spec'

const NO_DRAG: Vehicle = { ...RETURNING_STAGE, drag: [[0, 0]] }

describe('engine model', () => {
  it('reproduces the rated sea-level and vacuum thrust at full throttle', () => {
    expect(engineThrust(MERLIN_PROPULSION, 1, EARTH.seaLevelPressure)).toBeCloseTo(MERLIN.thrustSeaLevel, 3)
    expect(engineThrust(MERLIN_PROPULSION, 1, 0)).toBeCloseTo(MERLIN.thrustVacuum, 3)
  })

  it('loses a fixed pressure term when throttled down at sea level', () => {
    const full = engineThrust(MERLIN_PROPULSION, 1, EARTH.seaLevelPressure)
    const half = engineThrust(MERLIN_PROPULSION, 0.5, EARTH.seaLevelPressure)
    expect(half).toBeLessThan(full / 2)
    expect(engineThrust(MERLIN_PROPULSION, MERLIN_DERIVED.minThrottle, EARTH.seaLevelPressure)).toBeCloseTo(
      MERLIN.minThrustSeaLevel,
      3,
    )
  })

  it('keeps vacuum Isp and derives a sea-level Isp close to the quoted figure', () => {
    expect(effectiveIsp(MERLIN_PROPULSION, 1, 0)).toBeCloseTo(MERLIN.ispVacuum, 6)
    const sea = effectiveIsp(MERLIN_PROPULSION, 1, EARTH.seaLevelPressure)
    // The brief quotes 282 s; the thrust pair implies about 287.5 s (待核对 in vehicle-spec).
    expect(Math.abs(sea - MERLIN.ispSeaLevel) / MERLIN.ispSeaLevel).toBeLessThan(0.025)
    expect(engineMassFlow(MERLIN_PROPULSION, 1)).toBeGreaterThan(290)
    expect(engineMassFlow(MERLIN_PROPULSION, 1)).toBeLessThan(310)
  })

  it('weakens gravity with altitude', () => {
    expect(gravityAt(0)).toBeCloseTo(EARTH.g0, 9)
    expect(gravityAt(100_000) / EARTH.g0).toBeCloseTo((EARTH.radius / (EARTH.radius + 100_000)) ** 2, 9)
  })

  it('interpolates the drag curve and clamps at the ends', () => {
    const curve = [
      [0, 0.3],
      [1, 0.5],
      [3, 0.3],
    ] as const
    expect(dragCoefficient(curve, 0)).toBe(0.3)
    expect(dragCoefficient(curve, 0.5)).toBeCloseTo(0.4, 12)
    expect(dragCoefficient(curve, 2)).toBeCloseTo(0.4, 12)
    expect(dragCoefficient(curve, 10)).toBe(0.3)
  })
})

describe('RK4 integrators', () => {
  it('drops a body in vacuum-like conditions as the closed form predicts', () => {
    // From 1 km with no drag and nearly constant g, h(t) = h0 - g t² / 2.
    let state: Vertical = { h: 1000, v: 0, m: 30_000 }
    const dt = 0.05
    for (let t = 0; t < 10 - 1e-9; t += dt) state = stepVertical(state, dt, COAST, NO_DRAG)
    const g = gravityAt(500)
    expect(state.h).toBeCloseTo(1000 - 0.5 * g * 100, 0)
    expect(state.v).toBeCloseTo(-g * 10, 1)
  })

  it('burns propellant at the rated flow and stops at dry mass', () => {
    const vehicle: Vehicle = { ...NO_DRAG, dryMass: 25_000 }
    let state: Vertical = { h: 50_000, v: 0, m: 25_000 + 600 }
    const burn = { engines: 1, throttle: 1 }
    for (let i = 0; i < 100; i++) state = stepVertical(state, 0.01, burn, vehicle)
    expect(25_600 - state.m).toBeCloseTo(engineMassFlow(MERLIN_PROPULSION, 1), 0)
    for (let i = 0; i < 400; i++) state = stepVertical(state, 0.01, burn, vehicle)
    expect(state.m).toBe(25_000)
  })

  it('converges at fourth order (halving dt cuts the error by about 16)', () => {
    // Smooth problem (thrust, pressure, falling mass, varying gravity); the drag curve has
    // kinks that would mask the order.
    const vehicle = NO_DRAG
    const run = (dt: number) => {
      let state: Vertical = { h: 6000, v: -280, m: 30_000 }
      const burn = { engines: 1, throttle: 0.8 }
      const steps = Math.round(8 / dt)
      for (let i = 0; i < steps; i++) state = stepVertical(state, dt, burn, vehicle)
      return state.h
    }
    const reference = run(0.001)
    const coarse = Math.abs(run(0.2) - reference)
    const fine = Math.abs(run(0.1) - reference)
    expect(coarse / fine).toBeGreaterThan(10)
    expect(coarse / fine).toBeLessThan(22)
  })

  it('keeps a circular orbit circular in the planar model (gravity only)', () => {
    const r = EARTH.radius + 300_000
    const speed = Math.sqrt((EARTH.g0 * EARTH.radius * EARTH.radius) / r)
    let state: Planar = { x: 0, y: r, vx: speed, vy: 0, m: 1000 }
    const vehicle: Vehicle = { ...NO_DRAG, dryMass: 1000 }
    for (let i = 0; i < 6000; i++) state = stepPlanar(state, 0.5, { ...COAST, angle: 0 }, vehicle)
    // Above 86 km the extension still has some air, but the drag curve here is zero.
    expect(Math.abs(altitudeOf(state) - 300_000)).toBeLessThan(5)
  })

  it('climbs straight up when thrust is vertical at the pad', () => {
    let state = launchState(30_000)
    for (let i = 0; i < 100; i++) state = stepPlanar(state, 0.02, { engines: 1, throttle: 1, angle: 0 }, RETURNING_STAGE)
    expect(altitudeOf(state)).toBeGreaterThan(0)
    expect(Math.abs(localVelocity(state).east)).toBeLessThan(1e-6)
  })
})
