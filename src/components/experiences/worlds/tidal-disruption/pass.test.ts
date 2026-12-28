import { describe, expect, it } from 'vitest'
import { Debris, MARKED, parabola, timeTo } from './debris'
import { seen } from './lens'
import { holeRadius } from './orbit'
import { CLOSE_PASS, compare, FIRST_PASS, LIMIT, orbitOf, outcome, PASS_SUNS, RANGE, readPass, sharePass, SIDES } from './pass'
import { PARCELS, POINTS } from './tide'
import { decodeShareState, encodeShareState } from '~/lib/share-state'

describe('one star on two independent parabolic flybys', () => {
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
    // Nobody has picked a side yet, so no card opens by itself.
    expect(readPass({}).side).toBeUndefined()
    expect(sharePass(readPass({}))).toEqual({ step: 'pass', rp: FIRST_PASS })
    expect(readPass({ rp: '1e50' }).radius).toBe(RANGE.max)
    expect(compare(readPass({}), -50).radius).toBe(RANGE.min)
    const packed = encodeShareState({ step: 'pass', side: 'far', rp: 80 })
    expect(readPass(decodeShareState(packed))).toEqual({ side: 'far', radius: 80, compared: true })
  })
})

describe('the star and its gas in motion', () => {
  it('moves along the parabola at the speed gravity gives it', () => {
    for (const rp of [RANGE.min, CLOSE_PASS, FIRST_PASS]) {
      expect(parabola(rp, 0).r).toBeCloseTo(rp)
      for (const r of [LIMIT + 90, 310]) {
        const t = timeTo(rp, r)
        expect(parabola(rp, t).r).toBeCloseTo(r, 6)
        expect(parabola(rp, -t).theta).toBeCloseTo(-parabola(rp, t).theta, 9)
        const a = parabola(rp, t - 1e-4), b = parabola(rp, t + 1e-4)
        const speed = Math.hypot(b.x - a.x, b.y - a.y) / 2e-4
        expect(speed / Math.sqrt(2 * PASS_SUNS / r)).toBeCloseTo(1, 5)
      }
    }
  })
  it('lets every parcel fall on its own conic: the near half returns, the far half leaves', () => {
    for (const rp of [RANGE.min, CLOSE_PASS, 98]) {
      const gas = new Debris(rp), path = orbitOf(rp)
      const before = [0, 1].map(side => gas.energy(side as 0 | 1, MARKED))
      for (let t = .1; t < 6.05; t += .1) gas.to(t)
      for (const side of [0, 1] as const) {
        for (const i of [0, 30, MARKED, POINTS - 1]) {
          const k = side * POINTS + i, theta = Math.atan2(gas.y[k], gas.x[k])
          const r = Math.hypot(gas.x[k], gas.y[k])
          expect(r / path.distance(theta, Debris.offset(side, i))).toBeCloseTo(1, 2)
        }
        expect(gas.energy(side, MARKED) / before[side]).toBeCloseTo(1, 2)
      }
      expect(before[0]).toBeLessThan(0)
      expect(before[1]).toBeGreaterThan(0)
      // Near gas has gone round the hole and is close to it; far gas is on its way out.
      const [near, far] = [0, 1].map(side => Math.hypot(gas.x[side * POINTS + MARKED], gas.y[side * POINTS + MARKED]))
      expect(far).toBeGreaterThan(3 * LIMIT)
      expect(near).toBeLessThan(far)
      expect(gas.swept[0]).toBeGreaterThan(gas.swept[1])
    }
  })
  it('gives the same picture whether time runs in one go or in frames, and can start again', () => {
    const a = new Debris(CLOSE_PASS), b = new Debris(CLOSE_PASS), k = POINTS + PARCELS - 1
    a.to(3)
    for (let i = 1; i <= 180; i++) b.to(i / 60)
    expect(a.x[k] / b.x[k]).toBeCloseTo(1, 3)
    b.to(5); b.to(3)
    expect(b.x[k]).toBeCloseTo(a.x[k], 9)
  })
})

describe('where bent light puts things', () => {
  const hole = holeRadius(PASS_SUNS), eye = [0, -400, 400] as const
  it('leaves things in front of the hole almost alone and pushes things behind it outwards', () => {
    const [fx, fy] = seen(0, -200, eye, hole)
    expect(Math.hypot(fx, fy + 200)).toBeLessThan(3)
    const [bx, by] = seen(0, 200, eye, hole)
    expect(bx).toBeCloseTo(0)
    expect(by).toBeGreaterThan(200)
    expect(by).toBeLessThan(240)
  })
  it('matches the weak-field bend 2 rs / b far from the hole', () => {
    // Hole, eye and source nearly in line, both far away: the textbook lens equation.
    const far = 4e4, source = 3e4, b0 = 3000
    const [x, y] = seen(b0, source, [0, -far * Math.cos(.06), far * Math.sin(.06)], 1)
    const height = far * Math.sin(.06), along = far * Math.cos(.06)
    // Angle from the hole to the image, against the straight direction.
    const angle = (px: number, py: number) => { const d = [px, py + along, -height], l = Math.hypot(...d); return Math.acos((d[1] * along + d[2] * -height) / l / far) }
    const beta = angle(b0, source), image = angle(x, y)
    const einstein2 = 2 * source / (far * (far + source))
    const expected = (beta + Math.sqrt(beta * beta + 4 * einstein2)) / 2
    expect((image - beta) / (expected - beta)).toBeCloseTo(1, 1)
  })
})
