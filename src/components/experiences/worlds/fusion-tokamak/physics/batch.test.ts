// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { ParticleBatch, pushBatch, type BatchFieldModel } from './batch.ts'
import { createState, pushParticle, type Field } from './boris.ts'
import { MEV } from './constants.ts'
import { mirrorField, tokamakField, toroidalField, uniformField } from './fields.ts'
import { ALPHA, ELECTRON, PROTON, speedFromEnergy } from './species.ts'
import { gyroPeriod } from './textbook.ts'

const ITER_LIKE = { R0: 6.2, a: 2.0, B0: 5.3, q0: 1, qa: 3 }
const MIRROR = { B0: 0.1, mirrorRatio: 4, halfLength: 1 }

const cases: Array<{ name: string; batch: BatchFieldModel; single: Field; start: [number, number, number]; v: number; qm: number; dt: number }> = [
  {
    name: 'uniform E and B',
    batch: { kind: 'uniform', ex: -1e4, ey: 0, ez: 0, bx: 0.02, by: 0, bz: 0.1 },
    single: uniformField([0.02, 0, 0.1], [-1e4, 0, 0]),
    start: [0, 0, 0],
    v: 4e5,
    qm: PROTON.charge / PROTON.mass,
    dt: gyroPeriod(PROTON, 0.1) / 50,
  },
  {
    name: 'paraxial mirror',
    batch: { kind: 'mirror', ...MIRROR },
    single: mirrorField(MIRROR),
    start: [0.01, -0.02, 0.1],
    v: 4e5,
    qm: PROTON.charge / PROTON.mass,
    dt: gyroPeriod(PROTON, 0.4) / 40,
  },
  {
    name: 'toroidal only',
    batch: { kind: 'toroidal', R0: 6.2, B0: 5.3 },
    single: toroidalField(ITER_LIKE),
    start: [6.5, 0.3, 0.2],
    v: speedFromEnergy(ALPHA, 3.5 * MEV),
    qm: ALPHA.charge / ALPHA.mass,
    dt: gyroPeriod(ALPHA, 7.8) / 40,
  },
  {
    name: 'tokamak',
    batch: { kind: 'tokamak', ...ITER_LIKE },
    single: tokamakField(ITER_LIKE),
    start: [7.0, -0.5, 0.4],
    v: speedFromEnergy(ALPHA, 3.5 * MEV),
    qm: ALPHA.charge / ALPHA.mass,
    dt: gyroPeriod(ALPHA, 7.8) / 40,
  },
]

describe('batch pusher', () => {
  it('matches the single-particle Boris pusher for every field model (1e-9 of the distance travelled)', () => {
    for (const c of cases) {
      const directions = [
        [0.6, 0.8, 0],
        [0, 0.6, 0.8],
        [-0.48, 0.6, -0.64],
      ]
      const batch = new ParticleBatch(directions.length)
      const singles = directions.map(([a, b, d]) => {
        batch.add(c.start[0], c.start[1], c.start[2], c.v * a, c.v * b, c.v * d, c.qm)
        return createState(c.start[0], c.start[1], c.start[2], c.v * a, c.v * b, c.v * d)
      })
      const steps = 2000
      pushBatch(batch, c.batch, c.dt, steps)
      for (const [i, state] of singles.entries()) {
        for (let k = 0; k < steps; k++) pushParticle(state, c.qm, c.dt, c.single, k * c.dt)
        const travelled = c.v * c.dt * steps
        const error = Math.hypot(batch.x[i] - state[0], batch.y[i] - state[1], batch.z[i] - state[2])
        expect(error / travelled, `${c.name} particle ${i}`).toBeLessThan(1e-9)
      }
    }
  })

  it('handles mixed species: each particle uses its own q/m', () => {
    const batch = new ParticleBatch(2)
    batch.add(0, 0, 0, 1e5, 0, 0, PROTON.charge / PROTON.mass)
    batch.add(0, 0, 0, 1e5, 0, 0, ELECTRON.charge / ELECTRON.mass)
    pushBatch(batch, { kind: 'uniform', ex: 0, ey: 0, ez: 0, bx: 0, by: 0, bz: 1e-3 }, 1e-10, 10)
    // Opposite charges curve to opposite sides.
    expect(Math.sign(batch.y[0])).toBe(-1)
    expect(Math.sign(batch.y[1])).toBe(1)
  })

  it('marks particles that leave through a boundary and stops pushing them', () => {
    const batch = new ParticleBatch(2)
    const qm = PROTON.charge / PROTON.mass
    // Straight along the axis: no mirror force on axis for a purely parallel velocity.
    batch.add(0, 0, 0.9, 0, 0, 1e6, qm)
    batch.add(0, 0, 0, 1e5, 0, 0, qm)
    const dt = 1e-9
    const work = pushBatch(batch, { kind: 'mirror', ...MIRROR }, dt, 1000, 5e-6, { kind: 'mirror-ends', halfLength: 1 })
    expect(batch.alive[0]).toBe(0)
    expect(batch.alive[1]).toBe(1)
    // Lost after 0.1 m at 1e6 m/s = 100 ns (to one step), stamped from t0 = 5 us.
    expect(Math.abs(batch.lostAt[0] - (5e-6 + 100e-9))).toBeLessThanOrEqual(1.01e-9)
    expect(work).toBeLessThan(2000)
    expect(batch.aliveCount()).toBe(1)
  })

  it('writes scaled float positions for rendering', () => {
    const batch = new ParticleBatch(2)
    batch.add(1, 2, 3, 0, 0, 0, 1)
    batch.add(-1, 0.5, 0, 0, 0, 0, 1)
    const target = new Float32Array(6)
    batch.writePositions(target, 10)
    expect(Array.from(target)).toEqual([10, 20, 30, -10, 5, 0])
  })
})
