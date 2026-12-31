import { describe, expect, it } from 'vitest'
import { CLASSIC, crest, DIALS, emptyScore, Grain, HISTORY, integrationStep, rk4, settle, STEP, turn, velocity, type Point, type Rules, type Side } from './model'
import { compose, lens, pick, project } from './optics'

function after(start: Point, rules: Rules, duration: number) {
  const n = Math.round(duration / integrationStep(rules))
  let p = start
  for (let i = 0; i < n; i++) p = rk4(p, rules)
  return p
}

// Natural logarithm per unit of model time. Re-normalise a nearby trajectory
// every 0.1 units to stay in the linear regime. Discard the first 50 units.
function largestExponent() {
  const epsilon = 1e-7, interval = 20 * STEP, samples = 24000, skip = 500
  let p: Point = [-7, -12, 21], q: Point = [p[0] + epsilon, p[1], p[2]]
  let logStretch = 0
  for (let i = -skip; i < samples; i++) {
    p = after(p, CLASSIC, interval)
    q = after(q, CLASSIC, interval)
    const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2]
    const ratio = Math.hypot(dx, dy, dz) / epsilon
    if (i >= 0) logStretch += Math.log(ratio)
    q = [p[0] + dx / ratio, p[1] + dy / ratio, p[2] + dz / ratio]
  }
  return logStretch / (samples * interval)
}

function returns(rho: number) {
  const rule = { ...CLASSIC, rho }
  const peaks: number[] = []
  let p = after([-9, -12, 17], rule, 80)
  for (let i = 0; i < 40 / integrationStep(rule); i++) {
    const q = rk4(p, rule)
    if (crest(p, q, rule)) peaks.push(p[2])
    p = q
  }
  return peaks
}

describe('Lorenz flow', () => {
  it('approaches the origin below the onset of convection', () => {
    const cool = turn(CLASSIC, 'rho', 0)
    for (const p of [[12, -8, 41], [-7, -12, 21], [1, 2, -5]] as Point[]) {
      expect(Math.hypot(...after(p, cool, 50))).toBeLessThan(1e-10)
    }
  })

  it('keeps both nonzero equilibria and approaches them at the second stop', () => {
    const rules = turn(CLASSIC, 'rho', 1)
    for (const sign of [-1, 1]) {
      const a = sign * Math.sqrt(rules.beta * (rules.rho - 1))
      expect(Math.hypot(...velocity([a, a, rules.rho - 1], rules))).toBeLessThan(1e-12)
      const [x, y, z] = after([a, a, 10], rules, 60)
      expect(Math.hypot(x - a, y - a, z - 11)).toBeLessThan(1e-9)
    }
  })

  it('does not pull an exceptional point on the z axis onto the butterfly', () => {
    for (const rho of DIALS.rho) {
      const [x, y, z] = after([0, 0, 26], { ...CLASSIC, rho }, 1)
      expect([x, y]).toEqual([0, 0])
      expect(z).toBeCloseTo(26 * Math.exp(-CLASSIC.beta), 8)
    }
  })

  it('has a positive largest Lyapunov exponent near 0.9056 for the classic parameters', () => {
    expect(Math.abs(largestExponent() - .9056)).toBeLessThan(.025)
  })

  it('resolves the periodic window and the intermittent bursts one click later', () => {
    for (const rho of [160, 165, 166, 166.1]) {
      const peaks = returns(rho)
      expect(peaks.length).toBeGreaterThan(100)
      const difference = Math.max(...peaks.slice(2).map((z, i) => Math.abs(z - peaks[i])))
      if (rho === 166.1) expect(difference).toBeGreaterThan(5)
      else expect(difference).toBeLessThan(.12)
    }
  })
})

describe('the single grain', () => {
  it('records actual maxima including consecutive turns on the same side', () => {
    const grain = new Grain(), sides: Side[] = []
    expect(grain.length).toBe(HISTORY)
    for (let i = 0; i < 1800; i++) {
      const v = velocity(grain.p, CLASSIC)
      const side = grain.step()
      if (side) {
        expect(v[2]).toBeGreaterThan(0)
        expect(velocity(grain.p, CLASSIC)[2]).toBeLessThanOrEqual(0)
        sides.push(side)
      }
    }
    expect(sides.slice(0, 3)).toEqual(['left', 'left', 'left'])
    const right = sides.indexOf('right')
    expect(right).toBeGreaterThan(2)
    expect(sides.slice(right)).toContain('left')
    grain.place([-1, 2, 24])
    expect(grain.length).toBe(1)
    expect(grain.step()).toBeNull()
    expect(grain.p).toEqual(rk4([-1, 2, 24]))
  })

  it('scores each guess once and ignores unguessed loops', () => {
    const hit = settle({ ...emptyScore, prediction: 'left' }, 'left')
    expect(settle(hit, 'right')).toBe(hit)
    const miss = settle({ ...hit, prediction: 'right' }, 'left')
    expect(miss).toEqual({ tries: 2, hits: 1, prediction: null, result: 'left' })
  })

  it('maps a pinch back into state space at the same depth', () => {
    for (const [w, h] of [[1440, 900], [390, 844], [844, 390], [320, 568]]) {
      const l = lens(w, h), pose = compose(l, CLASSIC, false, 3)
      const p: Point = [-11, -7, 32]
      const q = pick(l, pose, ...project(l, pose, p))
      for (let i = 0; i < 3; i++) expect(q[i]).toBeCloseTo(p[i], 9)
    }
  })
})

