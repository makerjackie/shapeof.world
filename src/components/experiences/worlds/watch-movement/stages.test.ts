import { describe, expect, it } from 'vitest'
import { opened, PARTS, partsOf, pieceOf, placeOf, SHELF, TALL_REACH } from './stages'

/** Whole rings and discs that would cut through each other if they changed places, from the dial side to the back. */
const STACK = ['crystal', 'bezel', 'minuteHand', 'hourHand', 'secondHand', 'markers', 'dial', 'hourWheel', 'minuteWheel', 'cannon', 'plate', 'barrelBridge', 'balanceCock', 'caseBody', 'caseBack']

describe('taking the watch apart', () => {
  it('starts closed and never lets one layer overtake another', () => {
    for (const reach of [1, TALL_REACH]) {
      for (const part of PARTS) { const { x, y, z, fade } = opened(part, 0, reach); expect(Math.abs(x) + Math.abs(y) + Math.abs(z) + fade).toBe(0) }
      for (let open = 0; open <= 1.0001; open += .02) {
        const z = STACK.map(part => opened(part, open, reach).z)
        for (let i = 1; i < z.length; i++) expect(z[i]).toBeGreaterThanOrEqual(z[i - 1] - 1e-9)
      }
    }
  })
  it('pulls the crown before the case slides over its stem', () => {
    for (let open = 0; open <= 1.0001; open += .01) if (opened('caseBody', open).z > .6) expect(opened('crown', open).x).toBeGreaterThan(5)
  })
  it('gives every part a piece that can be explained', () => { for (const part of PARTS) expect(partsOf(pieceOf(part)!)).toContain(part) })
  it('keeps the brake in place until it is taken off', () => {
    expect(placeOf('train', 'fork', 0, false).fade).toBe(0)
    expect(placeOf('train', 'fork', 0, true).fade).toBe(1)
    expect(placeOf('seconds', 'dial', 0, false).fade).toBe(1)
  })
  it('leaves only the chosen piece when one is picked up', () => {
    for (const piece of SHELF) for (const part of PARTS) {
      const { z, fade } = placeOf('part', part, 1, false, 1, piece); expect(fade).toBe(pieceOf(part) === piece ? 0 : 1)
      if (!fade) expect(Math.abs(z)).toBeLessThan(2)
    }
  })
})
