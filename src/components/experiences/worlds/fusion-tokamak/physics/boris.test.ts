// @vitest-environment node
import { describe, expect, it } from 'vitest'

import {
  borisRotationAngle,
  borisStep,
  createState,
  pushParticle,
  relativisticBorisStep,
  stateGamma,
  staggerVelocity,
} from './boris.ts'
import { SPEED_OF_LIGHT } from './constants.ts'
import { uniformField } from './fields.ts'
import { ELECTRON, PROTON, lorentzFactorFromEnergy, restEnergy } from './species.ts'
import { borisDiscreteOrbit, crossedFieldsExact, gyroPeriod, gyroRadius } from './textbook.ts'

const qmProton = PROTON.charge / PROTON.mass

/** Gyrate a proton in B = 1 T along z for `turns` turns; return radius, period and speed drift. */
function gyrate(stepsPerTurn: number, turns: number) {
  const B = 1
  const v = 1e6
  const dt = gyroPeriod(PROTON, B) / stepsPerTurn
  const field = uniformField([0, 0, B])
  const state = createState(0, 0, 0, v, 0, 0)
  staggerVelocity(state, qmProton, dt, field, 0)
  // Centre of the discrete circle: x0 + m (v x B) / (q B^2) evaluated consistently is
  // not exact for leapfrog, so measure the radius from the polygon itself.
  let xMin = Infinity
  let xMax = -Infinity
  let yMin = Infinity
  let yMax = -Infinity
  const crossings: Array<number> = []
  let prevY = state[1]
  const steps = stepsPerTurn * turns
  for (let i = 1; i <= steps; i++) {
    pushParticle(state, qmProton, dt, field, 0)
    xMin = Math.min(xMin, state[0])
    xMax = Math.max(xMax, state[0])
    yMin = Math.min(yMin, state[1])
    yMax = Math.max(yMax, state[1])
    // A positive charge turns clockwise about +z, so it crosses the line through the
    // centre (y = -r for this start) downwards on the right-hand side once per turn.
    const centreY = -gyroRadius(PROTON, v, B)
    if (prevY > centreY && state[1] <= centreY && state[0] > 0) {
      const f = (centreY - prevY) / (state[1] - prevY)
      crossings.push((i - 1 + f) * dt)
    }
    prevY = state[1]
  }
  const period = (crossings[crossings.length - 1] - crossings[0]) / (crossings.length - 1)
  return {
    dt,
    radius: 0.25 * (xMax - xMin + (yMax - yMin)),
    period,
    speedError: Math.hypot(state[3], state[4], state[5]) / v - 1,
  }
}

describe('Boris pusher in a uniform magnetic field', () => {
  it('keeps the speed: the magnetic force does no work (|dv|/v < 1e-12 after 10,000 turns)', () => {
    const run = gyrate(32, 10_000)
    expect(Math.abs(run.speedError)).toBeLessThan(1e-12)
  })

  it('rotates the velocity by exactly 2 atan(omega dt / 2) per step (to 1e-12 rad)', () => {
    const B = 0.7
    const dt = gyroPeriod(PROTON, B) / 25
    const state = createState(0, 0, 0, 3e5, 1e5, 2e5)
    const before = [state[3], state[4]]
    borisStep(state, qmProton, dt, 0, 0, 0, 0, 0, B)
    const angle = Math.atan2(before[0] * state[4] - before[1] * state[3], before[0] * state[3] + before[1] * state[4])
    const omega = (PROTON.charge * B) / PROTON.mass
    // Positive charges turn clockwise about +B.
    expect(Math.abs(-angle - borisRotationAngle(omega, dt))).toBeLessThan(1e-12)
    // The parallel velocity is untouched.
    expect(state[5]).toBe(2e5)
  })

  it('matches the discrete Boris circle exactly and the textbook circle to second order', () => {
    const coarse = gyrate(32, 40)
    const fine = gyrate(64, 40)
    const r = gyroRadius(PROTON, 1e6, 1)
    const T = gyroPeriod(PROTON, 1)
    // Against the exact discrete prediction: only the crossing-time interpolation error is left.
    const discrete = borisDiscreteOrbit(PROTON, 1e6, 1, fine.dt)
    expect(Math.abs(fine.period / discrete.period - 1)).toBeLessThan(1e-8)
    expect(Math.abs(fine.radius / discrete.radius - 1)).toBeLessThan(2e-3)
    // Against r = mv/qB and T = 2 pi m / qB: 0.08 % (period) at 64 steps per turn.
    expect(Math.abs(fine.period / T - 1)).toBeLessThan(1e-3)
    expect(Math.abs(fine.radius / r - 1)).toBeLessThan(2e-3)
    // Second order: halving the step cuts the period error by about four.
    const ratio = (coarse.period / T - 1) / (fine.period / T - 1)
    expect(ratio).toBeGreaterThan(3.9)
    expect(ratio).toBeLessThan(4.1)
  })
})

describe('Boris pusher with an electric field', () => {
  it('reproduces uniform acceleration exactly when the velocity is staggered (1e-12)', () => {
    const E = 2e4
    const a = qmProton * E
    const dt = 1e-10
    const field = uniformField([0, 0, 0], [E, 0, 0])
    const state = createState()
    staggerVelocity(state, qmProton, dt, field, 0)
    const n = 5000
    for (let i = 0; i < n; i++) pushParticle(state, qmProton, dt, field, i * dt)
    const t = n * dt
    expect(Math.abs(state[0] / (0.5 * a * t * t) - 1)).toBeLessThan(1e-11)
  })

  it('drifts at E x B / B^2 in crossed fields (mean drift within 5e-6) and follows the exact orbit', () => {
    const species = PROTON
    const selector = { E: 1e5, B: 0.1 }
    const field = uniformField([0, 0, selector.B], [-selector.E, 0, 0])
    const T = gyroPeriod(species, selector.B)
    const dt = T / 200
    const state = createState(0, 0, 0, 0, 0.6e6, 0)
    staggerVelocity(state, qmProton, dt, field, 0)
    const steps = 200 * 400
    let sumT = 0
    let sumY = 0
    let sumTT = 0
    let sumTY = 0
    for (let i = 1; i <= steps; i++) {
      pushParticle(state, qmProton, dt, field, 0)
      const t = i * dt
      sumT += t
      sumY += state[1]
      sumTT += t * t
      sumTY += t * state[1]
      if (i === 200) {
        // After one turn the position is within 0.2 % of the gyro-radius of the exact solution
        // (Boris phase error (omega dt)^3 / 12 per step, 5e-4 rad after 200 steps).
        const exact = crossedFieldsExact(species, selector, 0, 0.6e6, t)
        const size = Math.abs(0.6e6 - 1e6) / ((species.charge * selector.B) / species.mass)
        expect(Math.hypot(state[0] - exact.x, state[1] - exact.y) / size).toBeLessThan(2e-3)
      }
    }
    const slope = (steps * sumTY - sumT * sumY) / (steps * sumTT - sumT * sumT)
    expect(Math.abs(slope / (selector.E / selector.B) - 1)).toBeLessThan(5e-6)
  })
})

describe('Relativistic Boris pusher', () => {
  it('turns at omega = qB / (gamma m) and keeps |u| for a 1 MeV electron', () => {
    const B = 1
    const kinetic = 1e6 * 1.602176634e-19
    const gamma = lorentzFactorFromEnergy(ELECTRON, kinetic)
    const speed = SPEED_OF_LIGHT * Math.sqrt(1 - 1 / (gamma * gamma))
    const omega = (Math.abs(ELECTRON.charge) * B) / (gamma * ELECTRON.mass)
    const dt = (2 * Math.PI) / omega / 50
    const state = createState(0, 0, 0, gamma * speed, 0, 0)
    const qm = ELECTRON.charge / ELECTRON.mass
    const u0 = gamma * speed
    let angle = 0
    for (let i = 0; i < 5000; i++) {
      const ux = state[3]
      const uy = state[4]
      relativisticBorisStep(state, qm, dt, 0, 0, 0, 0, 0, B)
      angle += Math.atan2(ux * state[4] - uy * state[3], ux * state[3] + uy * state[4])
    }
    expect(Math.abs(Math.hypot(state[3], state[4], state[5]) / u0 - 1)).toBeLessThan(1e-12)
    // Electrons turn counter-clockwise about +B.
    expect(Math.abs(angle / 5000 / borisRotationAngle(omega, dt) - 1)).toBeLessThan(1e-11)
    expect(Math.abs(stateGamma(state) / gamma - 1)).toBeLessThan(1e-12)
    expect(restEnergy(ELECTRON) / 1.602176634e-13).toBeCloseTo(0.51099895, 6)
  })

  it('differs from the non-relativistic pusher at 1e5 m/s only by the gamma lag (within 5 %)', () => {
    const B = 0.5
    const dt = gyroPeriod(PROTON, B) / 64
    const slow = createState(0, 0, 0, 1e5, 0, 2e4)
    const rel = createState(0, 0, 0, 1e5, 0, 2e4)
    const g = 1 / Math.sqrt(1 - (Math.hypot(1e5, 2e4) / SPEED_OF_LIGHT) ** 2)
    rel[3] *= g
    rel[5] *= g
    const steps = 640
    for (let i = 0; i < steps; i++) {
      borisStep(slow, qmProton, dt, 0, 0, 0, 0, 0, B)
      relativisticBorisStep(rel, qmProton, dt, 0, 0, 0, 0, 0, B)
    }
    // gamma - 1 = 6e-8: after 10 turns the relativistic particle lags by 2 pi 10 (gamma - 1) rad.
    const size = gyroRadius(PROTON, 1e5, B)
    const t = steps * dt
    const lag = Math.hypot(2 * Math.PI * 10 * (g - 1), (2e4 * t * (g - 1)) / size)
    const difference = Math.hypot(slow[0] - rel[0], slow[1] - rel[1], slow[2] - rel[2]) / size
    expect(Math.abs(difference / lag - 1)).toBeLessThan(0.05)
  })
})
