import { describe, expect, it } from 'vitest'
import { opened, PARTS, partsOf, pieceOf, placeOf, proofPlace, repairPlace, SHELF, TALL_REACH } from './stages'

/** Whole rings and discs that would cut through each other if they changed places, from the dial side to the back. */
const STACK = ['crystal', 'bezel', 'minuteHand', 'hourHand', 'secondHand', 'markers', 'dial', 'hourWheel', 'minuteWheel', 'cannon', 'plate', 'barrelBridge', 'balanceCock', 'caseBody', 'caseBack']

describe('taking the watch apart', () => {
  it('shows a continuous path from the small seconds to the oscillator after repair', () => {
    for (const part of ['secondHand', 'fourth', 'escape', 'fork', 'balance', 'hairspring', 'collet']) {
      expect(proofPlace(part)).toMatchObject({ x: 0, y: 0, z: 0, fade: 0 })
    }
    expect(proofPlace('plate')).toMatchObject({ z: 0, fade: 1 })
    expect(proofPlace('dial').fade).toBe(1)
    expect(placeOf('seconds', 'balance', 0, false).fade).toBe(1)
    for (const spring of ['hairspring', 'collet']) {
      expect(repairPlace(spring, 1).fade).toBe(0)
      expect(placeOf('train', spring, 1, false).fade).toBe(1)
    }
  })
  it('lifts only the covers during diagnosis, keeping the train together while scrubbing in either direction', () => {
    for (const part of PARTS) {
      expect(repairPlace(part, 0)).toEqual(placeOf('held', part, 0, false))
      const retainedSpring = part === 'hairspring' || part === 'collet'
      expect(repairPlace(part, 1).fade).toBe(retainedSpring ? 0 : placeOf('train', part, 1, false).fade)
    }
    for (let i = 0; i <= 100; i++) {
      const at = (name: string) => repairPlace(name, Math.abs(50 - i) / 50)
      for (const p of ['barrel', 'mainspring', 'arbor', 'center', 'third', 'fourth', 'escape', 'fork', 'balance', 'hairspring', 'collet']) {
        expect(at(p)).toMatchObject({ x: 0, y: 0, z: 0, fade: 0 })
      }
      for (const path of [
        ['caseBack', 'screws', 'ratchet', 'barrelBridge', 'barrelLid'],
        ['caseBack', 'screwsTrain', 'regulator', 'balanceCock', 'hairspring'],
        ['caseBack', 'screwsTrain', 'trainBridge', 'fourth'],
      ]) for (let j = 1; j < path.length; j++) expect(at(path[j - 1]).z).toBeGreaterThanOrEqual(at(path[j]).z)
    }
  })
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
