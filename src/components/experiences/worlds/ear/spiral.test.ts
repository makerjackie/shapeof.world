import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { LENGTH, SECTIONS, TAU, TURNS } from './model'
import { ROW, unwind } from './spiral'

describe('unrolling the cochlea', () => {
  const data = new Float32Array(ROW * 4)
  const point = (j: number, row = 0) => new Vector3().fromArray(data, row * ROW + 4 * j)
  it('winds in the right direction and fits the anatomical range', () => {
    const bounds = unwind(data, 0)
    expect(bounds.x).toBeGreaterThan(6)
    expect(bounds.x).toBeLessThan(9)
    expect(bounds.z).toBeGreaterThan(2.5)
    expect(bounds.z).toBeLessThan(4)
    let angle = 0
    for (let j = 1; j <= SECTIONS; j++) {
      const a = point(j - 1, 1),
        b = point(j, 1)
      angle += Math.atan2(a.x * b.y - a.y * b.x, a.dot(b))
    }
    expect(Math.abs(angle / TAU - TURNS)).toBeLessThan(0.03)
  })
  it('keeps equal spacing, total length and orthogonal cross-sections during unrolling', () => {
    for (const open of [0, 0.13, 0.3, 0.5, 0.78, 0.95, 1]) {
      unwind(data, open)
      let length = 0,
        error = 0
      for (let j = 0; j < SECTIONS; j++) {
        const delta = point(j + 1).sub(point(j))
        length += delta.length()
        error = Math.max(
          error,
          Math.abs(delta.length() - LENGTH / SECTIONS),
          Math.abs(delta.dot(point(j, 1))),
          Math.abs(delta.dot(point(j, 2))),
        )
      }
      expect(length).toBeCloseTo(LENGTH, 4)
      expect(error).toBeLessThan(0.00001)
    }
    expect(point(0).distanceTo(point(SECTIONS))).toBeCloseTo(LENGTH)
  })
})
