import { expect, it } from 'vitest'
import { contour } from './sound'

it('bounds the original movement-to-sound mappings even for missing inputs', () => {
  for (const cue of ['pick', 'gather', 'draw', 'edit', 'back'] as const) for (const x of [NaN, -1, 0, .25, 1, 10]) {
    const { from, to, end } = contour(cue, x)
    expect(Math.min(from, to)).toBeGreaterThanOrEqual(150)
    expect(Math.max(from, to)).toBeLessThan(1100)
    expect(end).toBeGreaterThan(0)
    expect(end).toBeLessThan(.25)
  }
})
