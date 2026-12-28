import { describe, expect, it } from 'vitest'
import cases from './operation-cases.json'
import { activate, locality, rmsNorm, rotation, sinkhorn, type Activation } from './operations'

const near = (actual: number, expected: number, tolerance = 1e-12) =>
  expect(Math.abs(actual - expected)).toBeLessThan(tolerance)

describe('RoPE in the language backbone · model.py 369–406, 681–699', () => {
  it('matches complex multiplication across the YaRN ramp, at both ends of the context', () => {
    for (const [layer, position, pair, x, y, frequency, u, v] of cases.rotation) {
      const r = rotation(layer, position, pair, x, y)
      expect(r.theta).toBe(layer < 2 ? 10000 : 160000)
      near(r.angularFrequency, frequency, 2e-15)
      near(r.radians, position * frequency, 5e-10)
      near(r.u, u, 5e-10)
      near(r.v, v, 5e-10)
      near(Math.hypot(r.u, r.v), Math.hypot(x, y))
    }
  })

  it('uses a common base across all local and global branches in a layer', () => {
    for (let i = 0; i < 40; i++) {
      const a = rotation(i, 65536, 20)
      expect(a.theta).toBe(i < 2 ? 10000 : 160000)
      expect(a.u).toBe(a.cos)
      expect(a.v).toBe(a.sin)
      const b = rotation(i, 65537, 20)
      near(a.u * b.u + a.v * b.v, Math.cos(a.angularFrequency))
    }
    expect(rotation(0, 0, 0)).toEqual({
      theta: 10000, angularFrequency: 1, radians: 0, cos: 1, sin: 0, u: 1, v: 0,
    })
  })

  it('rejects draft layers, incomplete coordinates, unknown pairs and nonfinite values', () => {
    for (const n of [-1, 1.5, Infinity, NaN, 1048576]) {
      expect(() => locality(n, 1)).toThrow(RangeError)
      expect(() => locality(0, n)).toThrow(RangeError)
      expect(() => rotation(0, 0, n)).toThrow(RangeError)
    }
    expect(() => rotation(40, 0, 0)).toThrow(RangeError)
    expect(() => rotation(39, 0, 32)).toThrow(RangeError)
    expect(() => rotation(0, 1, 1, NaN)).toThrow(RangeError)
    expect(() => rotation(0, 1, 1, 1, Infinity)).toThrow(RangeError)
  })
})

describe('Window ring, completed groups and global cache payload', () => {
  it('includes the query and wraps at 128 without disclosing a partial pair', () => {
    expect(locality(0, 0)).toEqual({
      read: 1, left: 0, slot: 0, local: 1, ratio: 0, groups: 0, global: 0, pending: 0,
      lastStart: -1, candidatePositions: 0, globalBytes: 356,
    })
    expect(locality(2, 0)).toMatchObject({ groups: 0, global: 0, lastStart: -1, pending: 1 })
    expect(locality(8, 126)).toMatchObject({ local: 127, slot: 126, left: 0, groups: 63, lastStart: 124 })
    expect(locality(14, 127)).toMatchObject({ local: 128, slot: 127, left: 0, groups: 64, lastStart: 126 })
    expect(locality(19, 128)).toMatchObject({ local: 128, slot: 0, left: 1, groups: 64, lastStart: 126 })
    expect(locality(20, 128)).toMatchObject({ local: 128, slot: 0, left: 1, groups: 129, lastStart: 128 })
  })

  it('counts all sources exactly once and caps each shortlist across every backbone layer', () => {
    for (const size of [1, 2, 3, 127, 128, 129, 511, 512, 513, 1023, 1024, 1025, 16384, 16385, 1048576]) {
      for (let layer = 0; layer < 40; layer++) {
        const item = locality(layer, size - 1)
        const groups = layer < 2 ? 0 : layer < 20 ? Math.floor(size / 2) : size
        expect(item.read).toBe(size)
        expect(item.groups).toBe(groups)
        expect(item.global).toBe(Math.min(512, groups))
        expect(item.pending).toBe(layer >= 2 && layer < 20 ? size % 2 : 0)
        expect(item.globalBytes).toBe(890 * size - (size % 2) * 534)
      }
    }
    expect(locality(39, 1048575).globalBytes).toBe(933_232_640)
  })

  it('reserves a candidate block for the newest position even when only one slot is valid', () => {
    expect(locality(19, 16384).candidatePositions).toBe(0)
    expect(locality(20, 16383).candidatePositions).toBe(16384)
    expect(locality(24, 16384).candidatePositions).toBe(2047 * 8 + 1)
    expect(locality(36, 16390).candidatePositions).toBe(2047 * 8 + 7)
    expect(locality(39, 16391).candidatePositions).toBe(16384)
  })
})

describe('Synthetic activation inputs · no learned or reconstructed model values', () => {
  const kinds: Activation[] = ['silu', 'sigmoid', 'relu', 'softplus', 'gelu', 'swiglu', 'route']
  it('matches each of seven functions at 17 inputs on both sides of the clamps', () => {
    for (const [x, v, ...expected] of cases.curves) {
      for (const [i, kind] of kinds.entries()) {
        const actual = activate(kind, x, v)
        near(actual, expected[i])
        if (expected[i] !== 0) near(actual / expected[i], 1, 1e-10)
      }
    }
    expect(activate('swiglu', 14, -20)).toBe(activate('swiglu', 10, -10))
    expect(activate('swiglu', -14, 1)).not.toBe(activate('swiglu', -10, 1))
    expect(activate('softplus', 20)).toBeGreaterThan(20)
    expect(activate('softplus', 21)).toBe(21)
  })

  it('remains finite at large magnitudes and rejects invalid controls', () => {
    for (const kind of kinds) {
      for (const x of [-1000, 1000]) expect(Number.isFinite(activate(kind, x))).toBe(true)
      expect(() => activate(kind, NaN)).toThrow(RangeError)
    }
    expect(() => activate('swiglu', 1, Infinity)).toThrow(RangeError)
  })
})

describe('RMSNorm and the four-stream residual matrix · synthetic examples', () => {
  it('uses the uncentered mean square with optional learned gains and either epsilon', () => {
    const x = [3, 4, 0, 0]
    const scaled = rmsNorm(x, [1, -2, 1, 0])
    near(scaled.rms, 2.5)
    near(scaled.output[0], 1.2)
    near(scaled.output[1], -3.2)
    expect(rmsNorm([0, 0]).output).toEqual([0, 0])
    near(rmsNorm([0, 0]).rms, 1e-10, 1e-20)
    near(rmsNorm([0, 0], undefined, 1e-6).rms, 1e-3)
    near(rmsNorm(new Array(1024).fill(1), undefined, 1e-6).output[0], 1 / Math.sqrt(1.000001))
    near(rmsNorm([1e300, 1e300]).output[1], 1)
  })

  it('matches independent first and last rounds, preserves orientation and does not mutate input', () => {
    const input = Object.freeze([...cases.scores])
    for (const round of [1, 20]) {
      const { matrix, rows, cols } = sinkhorn(input, round)
      const expected = round === 1 ? cases.round1 : cases.round20
      for (const [i, value] of matrix.entries()) near(value, expected[i])
      for (let i = 0; i < 4; i++) {
        near(rows[i], expected.slice(i * 4, i * 4 + 4).reduce((s, n) => s + n, 0))
        near(cols[i], expected.filter((_, j) => j % 4 === i).reduce((s, n) => s + n, 0))
        if (round === 20) {
          near(rows[i], 1, 2e-6)
          near(cols[i], 1, 2e-6)
        }
      }
    }
    expect(sinkhorn(input)).toEqual(sinkhorn(input, 20))
    expect(sinkhorn(input, 1)).not.toEqual(sinkhorn(input))
    const extreme = sinkhorn(input.map(n => n * 1000))
    expect(extreme.matrix.every(x => x > 0 && Number.isFinite(x))).toBe(true)
  })

  it('rejects empty, mismatched or malformed vectors and non-checkpoint iteration counts', () => {
    expect(() => rmsNorm([])).toThrow(RangeError)
    expect(() => rmsNorm([1], [])).toThrow(RangeError)
    expect(() => rmsNorm([1], [Infinity])).toThrow(RangeError)
    expect(() => rmsNorm([1], undefined, 0)).toThrow(RangeError)
    expect(() => sinkhorn([0])).toThrow(RangeError)
    for (const n of [0, 1.5, 21, NaN]) expect(() => sinkhorn(cases.scores, n)).toThrow(RangeError)
    expect(() => sinkhorn([...cases.scores.slice(1), NaN])).toThrow(RangeError)
  })
})
