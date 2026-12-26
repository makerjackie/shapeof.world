import { describe, expect, it } from 'vitest'
import { lightCount, visibleLightCount } from './operating'
import { theatreBeams } from './ward'

describe('operating room light paths', () => {
  it('uses the same focal point for both lamp heads', () => {
    const [a, b] = theatreBeams(-9.475, -.535)
    // Each lamp is positioned from opposite offsets. Undoing those offsets
    // in binary floating point can differ by a few fractions of a nanometre.
    const expected = [-9.475, 1.117, .267]
    for (const head of [a, b]) {
      head.target.forEach((v, axis) => expect(v).toBeCloseTo(expected[axis], 12))
      expect(head.emitters).toHaveLength(7)
    }
    expect(a.emitters.length + b.emitters.length).toBe(lightCount)
  })
  it('allows partial obstruction and restores the same number on rewind', () => {
    const counts = Array.from({ length: 101 }, (_, i) => visibleLightCount(i / 100))
    expect(counts[0]).toBe(lightCount)
    expect(Math.min(...counts)).toBeGreaterThan(0)
    expect(counts[68]).toBeLessThan(lightCount)
    expect(new Set(counts).size).toBeGreaterThan(4)
    expect(visibleLightCount(0)).toBe(counts[0])
  })
})
