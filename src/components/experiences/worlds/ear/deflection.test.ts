import { Vector3 } from 'three'
import { expect, it } from 'vitest'
import { bundles, HALF, PITCH } from './bundles'
import { Deflection, LEAN } from './deflection'

it('pivots a bundle with a small overshoot and returns it to rest, independent of frame rate', () => {
  const regular = new Deflection()
  const fast = new Deflection()
  let peak = 0
  for (let i = 0; i < 54; i++) {
    const finger = i < 21 ? PITCH : null
    regular.update(1 / 30, finger, false)
    for (let j = 0; j < 4; j++) fast.update(1 / 120, finger, false)
    expect(regular.tilt[HALF + 1]).toBeCloseTo(fast.tilt[HALF + 1], 4)
    if (i === 0) {
      expect(regular.tilt[HALF + 1]).toBeGreaterThan(0)
      expect(regular.tilt[HALF + 1]).toBeLessThan(0.5)
      expect(regular.tilt[HALF]).toBeLessThan(0.04)
    }
    peak = Math.max(peak, regular.tilt[HALF + 1])
  }
  expect(peak).toBeGreaterThan(1.01)
  expect(peak).toBeLessThan(1.09)
  expect(regular.moving).toBe(false)
  expect(regular.tilt.every((v) => v === 0)).toBe(true)
})

it('moves only under direct control with reduced motion', () => {
  const spring = new Deflection()
  spring.update(0.08, 0, false)
  spring.update(0, 0, true)
  expect(spring.tilt[HALF]).toBe(1)
  spring.update(0, null, true)
  expect(spring.moving).toBe(false)
  expect(spring.tilt[HALF]).toBe(0)
})

it('leaves clearance between adjacent shafts, including when tilted past equilibrium', () => {
  let clearance = Infinity
  // Project the foot-to-foot vector onto the plane perpendicular to
  // the stack. Allow for the slight swell above the tapered insertion.
  for (const cell of bundles()) {
    for (const drive of [-0.09, 0, 0.5, 1, 1.09]) {
      const a = 0.031 + LEAN * drive + 0.035 * (cell.offset - 0.5)
      for (const [i, rod] of cell.rods.entries()) {
        const along = new Vector3(0.02 * (rod.base.x - cell.x), Math.sin(a), Math.cos(a)).normalize()
        for (const other of cell.rods.slice(i + 1, i + 7)) {
          const d = other.base.clone().sub(rod.base)
          const radius = 1.011 * (rod.radius + other.radius)
          clearance = Math.min(clearance, d.addScaledVector(along, -along.dot(d)).length() - radius)
        }
      }
    }
  }
  expect(clearance).toBeGreaterThan(0)
})
