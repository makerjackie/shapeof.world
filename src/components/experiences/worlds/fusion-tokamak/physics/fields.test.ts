// @vitest-environment node
import { describe, expect, it } from 'vitest'

import type { Field } from './boris.ts'
import { VACUUM_PERMEABILITY } from './constants.ts'
import { traceFieldLine } from './confinement.ts'
import {
  coilPairField,
  loopField,
  mirrorField,
  mirrorFieldLineRadius,
  mirrorFieldOnAxis,
  tokamakField,
  tokamakPsi,
  toroidalField,
  type TokamakParams,
} from './fields.ts'
import { ellipticKE, seededRandom } from './math.ts'

const ITER_LIKE: TokamakParams = { R0: 6.2, a: 2.0, B0: 5.3, q0: 1, qa: 3 }
const MIRROR = { B0: 0.1, mirrorRatio: 4, halfLength: 1 }

/** div B and |curl B| by central differences, each divided by |B| / L (dimensionless). */
function derivatives(field: Field, x: number, y: number, z: number, h: number, L: number) {
  const out = new Float64Array(6)
  const B = (px: number, py: number, pz: number) => {
    field(px, py, pz, 0, out)
    return [out[3], out[4], out[5]]
  }
  const dx = [B(x + h, y, z), B(x - h, y, z)]
  const dy = [B(x, y + h, z), B(x, y - h, z)]
  const dz = [B(x, y, z + h), B(x, y, z - h)]
  const d = (pair: Array<Array<number>>, k: number) => (pair[0][k] - pair[1][k]) / (2 * h)
  const div = d(dx, 0) + d(dy, 1) + d(dz, 2)
  const curl = [d(dy, 2) - d(dz, 1), d(dz, 0) - d(dx, 2), d(dx, 1) - d(dy, 0)]
  const b = B(x, y, z)
  const scale = Math.hypot(b[0], b[1], b[2]) / L
  return { div: div / scale, curl: curl.map((c) => c / scale) }
}

describe('elliptic integrals', () => {
  it('match Abramowitz & Stegun table 17.1 to 1e-14', () => {
    const cases: Array<[number, number, number]> = [
      [0, Math.PI / 2, Math.PI / 2],
      [0.5, 1.854074677301372, 1.350643881047675],
      [0.9, 2.578092113348173, 1.104774732704073],
    ]
    for (const [m, K, E] of cases) {
      const result = ellipticKE(m)
      expect(Math.abs(result.K / K - 1)).toBeLessThan(1e-14)
      expect(Math.abs(result.E / E - 1)).toBeLessThan(1e-14)
    }
  })
})

describe('divergence-free magnetic fields', () => {
  const random = seededRandom(11)
  it('mirror, toroidal, tokamak and loop fields have |div B| L / |B| < 1e-6', () => {
    const fields: Array<[string, Field, () => [number, number, number], number]> = [
      ['paraxial mirror', mirrorField(MIRROR), () => [0.3 * (random() - 0.5), 0.3 * (random() - 0.5), 1.8 * (random() - 0.5)], 1],
      ['toroidal', toroidalField(ITER_LIKE), () => [4.5 + 3 * random(), 3 * (random() - 0.5), 3 * (random() - 0.5)], 6.2],
      ['tokamak', tokamakField(ITER_LIKE), () => [4.5 + 3 * random(), 3 * (random() - 0.5), 3 * (random() - 0.5)], 6.2],
      ['loop', loopField({ radius: 0.4, current: 1e5, z0: 0.2 }), () => [0.6 * (random() - 0.5), 0.6 * (random() - 0.5), random() - 0.5], 0.4],
    ]
    for (const [name, field, point, L] of fields) {
      for (let i = 0; i < 40; i++) {
        const [x, y, z] = point()
        const { div } = derivatives(field, x, y, z, 1e-5 * L, L)
        expect(Math.abs(div), `${name} at ${x}, ${y}, ${z}`).toBeLessThan(1e-6)
      }
    }
  })

  it('toroidal and loop fields are also curl-free (vacuum fields), |curl B| L / |B| < 1e-6', () => {
    const random = seededRandom(5)
    const checks: Array<[Field, () => [number, number, number], number]> = [
      [toroidalField(ITER_LIKE), () => [4.5 + 3 * random(), 3 * (random() - 0.5), 3 * (random() - 0.5)], 6.2],
      [loopField({ radius: 0.4, current: 1e5, z0: 0 }), () => [0.25 * (random() - 0.5), 0.25 * (random() - 0.5), 0.8 * (random() - 0.5)], 0.4],
    ]
    for (const [field, point, L] of checks) {
      for (let i = 0; i < 40; i++) {
        const [x, y, z] = point()
        const { curl } = derivatives(field, x, y, z, 1e-5 * L, L)
        expect(Math.hypot(curl[0], curl[1], curl[2])).toBeLessThan(1e-6)
      }
    }
  })

  it('paraxial mirror: curl is -r B0 (M - 1) / L^2 in phi, the stated approximation', () => {
    const field = mirrorField(MIRROR)
    const { curl } = derivatives(field, 0.05, 0, 0.3, 1e-6, 1)
    const out = new Float64Array(6)
    field(0.05, 0, 0.3, 0, out)
    const scale = Math.hypot(out[3], out[4], out[5])
    // At (x, 0, z) phi-hat is +y.
    const expected = (-0.05 * MIRROR.B0 * (MIRROR.mirrorRatio - 1)) / (MIRROR.halfLength * MIRROR.halfLength)
    expect(Math.abs((curl[1] * scale) / expected - 1)).toBeLessThan(1e-6)
  })
})

describe('mirror field', () => {
  it('reaches M B0 at the throats and follows flux conservation r = r0 sqrt(B0 / B)', () => {
    expect(mirrorFieldOnAxis(MIRROR, 1)).toBeCloseTo(0.4, 12)
    let last = [0, 0, 0]
    traceFieldLine(mirrorField(MIRROR), [0.1, 0, 0], 1e-3, 1000, (x, y, z) => {
      last = [x, y, z]
    })
    const r = Math.hypot(last[0], last[1])
    expect(Math.abs(r / mirrorFieldLineRadius(MIRROR, 0.1, last[2]) - 1)).toBeLessThan(1e-6)
    expect(mirrorFieldLineRadius(MIRROR, 0.1, 1)).toBeCloseTo(0.05, 12)
  })
})

describe('current loops', () => {
  it('match the on-axis formula mu0 I a^2 / (2 (a^2 + z^2)^(3/2)) to 1e-12', () => {
    const a = 0.3
    const I = 2e4
    const field = loopField({ radius: a, current: I, z0: 0 })
    const out = new Float64Array(6)
    for (const z of [0, 0.1, -0.4, 2]) {
      field(0, 0, z, 0, out)
      const expected = (VACUUM_PERMEABILITY * I * a * a) / (2 * (a * a + z * z) ** 1.5)
      expect(Math.abs(out[5] / expected - 1)).toBeLessThan(1e-12)
    }
    // Just off axis the elliptic formula and the paraxial branch agree.
    field(1.01e-4 * a, 0, 0.1, 0, out)
    const offAxis = out[5]
    field(0.99e-4 * a, 0, 0.1, 0, out)
    // The paraxial branch drops the (rho / a)^2 ~ 1e-8 correction to Bz.
    expect(Math.abs(offAxis / out[5] - 1)).toBeLessThan(1e-7)
  })

  it('look like a dipole from far away (1e-3 at 100 radii)', () => {
    const a = 0.2
    const I = 1e3
    const field = loopField({ radius: a, current: I, z0: 0 })
    const out = new Float64Array(6)
    const d = 100 * a
    const theta = 0.7
    const x = d * Math.sin(theta)
    const z = d * Math.cos(theta)
    field(x, 0, z, 0, out)
    const moment = I * Math.PI * a * a
    const k = (VACUUM_PERMEABILITY * moment) / (4 * Math.PI * d * d * d)
    // B = k (3 (m.r_hat) r_hat - m), m along z.
    const bx = k * 3 * Math.cos(theta) * Math.sin(theta)
    const bz = k * (3 * Math.cos(theta) * Math.cos(theta) - 1)
    expect(Math.abs(out[3] / bx - 1)).toBeLessThan(1e-3)
    expect(Math.abs(out[5] / bz - 1)).toBeLessThan(1e-3)
  })

  it('in a Helmholtz pair give (4/5)^(3/2) mu0 I / R at the centre and a flat field (2e-4 at 0.1 R)', () => {
    const R = 0.5
    const I = 1e3
    const field = coilPairField(R, I, R)
    const out = new Float64Array(6)
    field(0, 0, 0, 0, out)
    const centre = out[5]
    expect(Math.abs(centre / (0.8 ** 1.5 * ((VACUUM_PERMEABILITY * I) / R)) - 1)).toBeLessThan(1e-12)
    field(0, 0, 0.1 * R, 0, out)
    expect(Math.abs(out[5] / centre - 1)).toBeLessThan(2e-4)
  })
})

describe('tokamak field', () => {
  it('has circular flux surfaces: B is tangent to psi = const (B . grad psi = 0)', () => {
    const field = tokamakField(ITER_LIKE)
    const out = new Float64Array(6)
    const random = seededRandom(3)
    for (let i = 0; i < 20; i++) {
      const R = 4.6 + 3 * random()
      const Z = 3 * (random() - 0.5)
      const h = 1e-6
      const dPsidR = (tokamakPsi(ITER_LIKE, R + h, Z) - tokamakPsi(ITER_LIKE, R - h, Z)) / (2 * h)
      const dPsidZ = (tokamakPsi(ITER_LIKE, R, Z + h) - tokamakPsi(ITER_LIKE, R, Z - h)) / (2 * h)
      field(R, 0, Z, 0, out)
      const dot = out[3] * dPsidR + out[5] * dPsidZ
      expect(Math.abs(dot) / (Math.hypot(out[3], out[4], out[5]) * Math.hypot(dPsidR, dPsidZ))).toBeLessThan(1e-8)
      // B_Z = (1/R) dpsi/dR exactly.
      expect(Math.abs(out[5] - dPsidR / R)).toBeLessThan(1e-7 * Math.abs(out[4]))
    }
  })

  it('reduces to B0 R0 / R in the toroidal direction', () => {
    const out = new Float64Array(6)
    tokamakField(ITER_LIKE)(8.0, 0, 0, 0, out)
    expect(out[4]).toBeCloseTo((5.3 * 6.2) / 8.0, 12)
  })
})
