import { describe, expect, it } from 'vitest'
import { CLOSE_PASS, compare, FIRST_PASS, LIMIT, orbitOf, outcome, RANGE, readPass, sharePass, SIDES } from './pass'
import { decodeShareState, encodeShareState } from '~/lib/share-state'

describe('one parcel on two independent parabolic flybys', () => {
  it('changes only periapsis: half the distance means eight times the tidal gradient', () => {
    expect(LIMIT).toBeCloseTo(100)
    for (const side of SIDES) {
      const start = readPass({ side })
      const closer = compare(start, CLOSE_PASS)
      expect(start).toEqual({ radius: FIRST_PASS, side, compared: false })
      expect(closer).toEqual({ radius: 80, side, compared: true })
      expect(outcome(start.radius, side)).toEqual({ ratio: 1, fate: 'together' })
      expect(outcome(closer.radius, side)).toEqual({ ratio: 8, fate: side === 'near' ? 'bound' : 'free' })
      const restored = compare(closer, FIRST_PASS)
      expect(restored.compared).toBe(true)
      for (const state of [start, closer, restored]) {
        expect(readPass(decodeShareState(encodeShareState(sharePass(state))))).toEqual(state)
      }
      expect(compare(start, CLOSE_PASS)).toEqual(closer)
    }
  })
  it('supports the same fate at different distances and treats the boundary explicitly', () => {
    expect(outcome(LIMIT, 'near').fate).toBe('together')
    expect(outcome(LIMIT + 1, 'far').fate).toBe('together')
    expect(outcome(LIMIT - 1, 'far').fate).toBe('free')
    expect(outcome(RANGE.min, 'far').fate).toBe('free')
    expect(outcome(RANGE.max, 'near').ratio).toBeLessThan(1)
  })
  it('releases both sides at the correct radii and preserves the sign of the conic energy', () => {
    for (let p = RANGE.min; p < LIMIT; p++) {
      const { distance, release } = orbitOf(p)
      expect(distance(0)).toBeCloseTo(p)
      for (const x of [-1, 0, 1]) {
        expect(distance(release, x)).toBeCloseTo(LIMIT + x)
        // Invert the displayed conic at perpendicular directions to recover e.
        const l = 2 * p * (1 + x / LIMIT) ** 2
        const e = Math.hypot(l / distance(0, x) - 1, l / distance(Math.PI / 2, x) - 1)
        if (x < 0) expect(e).toBeLessThan(1)
        else if (x > 0) expect(e).toBeGreaterThan(1)
        else expect(e).toBeCloseTo(1)
      }
    }
  })
  it('uses the existing short share format, rejects broken choices and clamps the drag', () => {
    expect(readPass({ side: 'bad', rp: 'NaN' })).toEqual(readPass({}))
    expect(readPass({ rp: '1e50' }).radius).toBe(RANGE.max)
    expect(compare(readPass({}), -50).radius).toBe(RANGE.min)
    const packed = encodeShareState({ step: 'pass', side: 'far', rp: 80 })
    expect(readPass(decodeShareState(packed))).toEqual({ side: 'far', radius: 80, compared: true })
  })
})
