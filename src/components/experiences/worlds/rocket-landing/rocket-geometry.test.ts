import { describe, expect, it } from 'vitest'

import {
  BOOSTER_LENGTH,
  BODY_RADIUS,
  ENGINE_POSITIONS,
  firingEngines,
  footDrop,
  legSpan,
  NOZZLE_EXIT_RADIUS,
  STACK_HEIGHT,
  STATIONS,
} from './rocket-geometry'

describe('placeholder model proportions', () => {
  it('uses the public diameter and length', () => {
    expect(BODY_RADIUS * 2).toBeCloseTo(3.66, 6)
    expect(BOOSTER_LENGTH).toBe(47)
    // Falcon user's guide Table 2-1: 70 m with both stages and the standard fairing.
    expect(STACK_HEIGHT).toBe(70)
  })

  it('fits nine engines, eight around one, inside the base without overlapping', () => {
    expect(ENGINE_POSITIONS).toHaveLength(9)
    for (let i = 0; i < ENGINE_POSITIONS.length; i++) {
      const [x, z] = ENGINE_POSITIONS[i]
      expect(Math.hypot(x, z) + NOZZLE_EXIT_RADIUS).toBeLessThan(BODY_RADIUS + 0.05)
      for (let j = i + 1; j < ENGINE_POSITIONS.length; j++) {
        const [x2, z2] = ENGINE_POSITIONS[j]
        expect(Math.hypot(x - x2, z - z2)).toBeGreaterThan(2 * NOZZLE_EXIT_RADIUS - 0.05)
      }
    }
    expect(firingEngines(9)).toHaveLength(9)
    expect(firingEngines(3)).toHaveLength(3)
    expect(firingEngines(1)).toEqual([0])
    expect(firingEngines(0)).toEqual([])
  })

  it('opens four legs to a wide stance with the feet just below the engines', () => {
    expect(STATIONS).toHaveLength(4)
    expect(footDrop(0)).toBe(0)
    expect(footDrop(1)).toBeGreaterThan(0.5)
    expect(footDrop(1)).toBeLessThan(4)
    expect(legSpan()).toBeGreaterThan(15)
    expect(legSpan()).toBeLessThan(21)
  })
})
