import { describe, expect, it } from 'vitest'
import {
  bead, coast, comparison, COURSE, DEEPEST, DESCENT, dive, escapeIterations, fly, framing, gesture, INLET, laps, needsShore,
  LIGHT, paperWidth, period, pointAt, project, SPIRAL, squareAdd, STAR, trace, TRIANGLE, YEAR,
} from './mandelbrot-model'
import { prefix, real, reference, shift, site, type Reference, type Site } from './precision'

describe('the critical orbit', () => {
  it('starts at zero, lands on c, then keeps adding that same c', () => {
    expect(squareAdd({ x: 0, y: 0 }, TRIANGLE)).toEqual(TRIANGLE)
    expect(trace({ x: 1, y: 0 }).points.slice(0, 3)).toEqual([{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 5, y: 0 }])
    expect(squareAdd({ x: 1, y: 2 }, { x: -1, y: 1 })).toEqual({ x: -4, y: 5 })
  })
  it('only certifies escape strictly outside radius 2', () => {
    for (const [x, y, n] of [[0, 0, 1600], [-1, 0, 1600], [-2, 0, 1600], [1, 0, 3], [2, 0, 2], [2, 2, 1]]) {
      expect(escapeIterations(x, y)).toBe(n)
      expect(trace({ x, y }).escaped).toBe(n === 1600 ? 0 : n)
    }
  })
  it('checks exactly the requested number of iterates before extending an escaping path', () => {
    const short = trace({ x: 1, y: 0 }, 2)
    expect(short.escaped).toBe(0)
    expect(short.points).toHaveLength(2)
    const escaping = trace({ x: 1, y: 0 }, 3)
    expect(escaping.escaped).toBe(3)
    expect(escaping.points.at(-1)!.x).toBeGreaterThan(16)
  })
  it('raises the note on completed returns and spiral windings', () => {
    expect(laps(trace(TRIANGLE, 7).points, period(TRIANGLE))).toEqual([0, 0, 0, 1, 1, 1, 2])
    expect(laps(trace(STAR, 6).points, period(STAR))).toEqual([0, 0, 0, 0, 0, 1])
    expect(laps(trace(SPIRAL, 28).points, null).at(-1)).toBeGreaterThan(2)
    expect(laps(trace({ x: 1, y: 0 }).points, null).every(n => n === 0)).toBe(true)
  })
  it('puts five genuine crossings in the star path', () => {
    const { points } = trace(STAR, 6)
    const side = (a: number, b: number, c: number) => (points[b].x - points[a].x) * (points[c].y - points[a].y)
      - (points[b].y - points[a].y) * (points[c].x - points[a].x)
    let crossings = 0
    for (let i = 0; i < 5; ++i) {
      for (let j = i + 2; j < 5; ++j) {
        if (!i && j === 4) continue
        if (side(i, i + 1, j) * side(i, i + 1, j + 1) < 0 &&
          side(j, j + 1, i) * side(j, j + 1, i + 1) < 0) crossings++
      }
    }
    expect(crossings).toBe(5)
  })
  it('recognises first returns of periods 1, 2, 3 and 5, not a spiral or an escaping point', () => {
    expect([period({ x: 0, y: 0 }), period({ x: -1, y: 0 }), period(TRIANGLE), period(STAR)]).toEqual([1, 2, 3, 5])
    expect(period(SPIRAL)).toBeNull()
    expect(trace(SPIRAL).escaped).toBe(0)
    expect(trace({ x: -.02, y: -.89 }).escaped).toBe(8)
    expect(period({ x: 1, y: 0 })).toBeNull()
    expect(period({ x: TRIANGLE.x, y: TRIANGLE.y + 1e-7 })).toBeNull()
  })
})

/** Independent direct calculation, with 64 extra guard bits and an exact integer bailout. */
function direct(c: Site, limit: number) {
  const one = 1n << 288n, a = c.re << 64n, b = c.im << 64n
  let x = 0n, y = 0n
  for (let i = 1; i <= limit; i++) {
    const next = (x * x - y * y) / one + a
    y = (2n * x * y) / one + b
    x = next
    if (x * x + y * y > 4n * one * one) return i
  }
  return limit
}

/** Scalar version of the shader including its 32-bit reference texture,
 * prefix and critical-point rebasing. The test's oracle does none of these. */
function perturbed(ref: Reference, scale: number, x: number, y: number, limit: number) {
  const p = prefix(ref, scale, 6), f = Math.fround
  const a = x * x - y * y, b = 2 * x * y, u = a * x - b * y, v = a * y + b * x
  let dx = f(x*p.ax - y*p.ay + a*p.bx - b*p.by + u*p.dx - v*p.dy)
  let dy = f(x*p.ay + y*p.ax + a*p.by + b*p.bx + u*p.dy + v*p.dx)
  let m = p.n
  for (let n = p.n; n < limit; ++n) {
    const tx = f(2 * f(ref.orbit[2*m]) + dx), ty = f(2 * f(ref.orbit[2*m+1]) + dy)
    const q = f(f(tx * dx) - f(ty * dy) + f(x * scale))
    dy = f(f(tx * dy) + f(ty * dx) + f(y * scale))
    dx = q
    m++
    const zx = f(f(ref.orbit[2*m]) + dx), zy = f(f(ref.orbit[2*m+1]) + dy)
    const size = zx * zx + zy * zy
    if (size > 4) return n + 1
    if (size < dx * dx + dy * dy || m === ref.end) {
      dx = zx; dy = zy; m = 0
    }
  }
  return limit
}

describe('deep survey', () => {
  const ref = reference(COURSE)
  it('does the reference bailout before rounding to a texture', () => {
    const edge = site('2', '0'), beyond = shift(edge, 1e-35, 0)
    expect(real(beyond.re)).toBe(2)
    expect(reference(edge).end).toBe(2)
    expect(reference(beyond).end).toBe(1)
  })
  it('keeps two pixels distinct after ordinary floating point has merged them', () => {
    const next = shift(COURSE, 1e-35, -2e-35)
    expect(next.re).not.toBe(COURSE.re)
    expect(real(next.re)).toBe(real(COURSE.re))
    expect(real(next.im - COURSE.im)).toBe(-2e-35)
    expect(site('-0.5', '1.25')).toEqual(shift({ re: 0n, im: 0n }, -.5, 1.25))
  })
  it('advances a common prefix only where the orbit stays safely below escape', () => {
    expect(prefix(ref, 1, 5).n).toBe(0)
    expect(prefix(ref, 1e-32, 5).n).toBeGreaterThan(120)
    expect(ref.end).toBe(258)
    expect(ref.end).toBe(direct(COURSE, 512))
  })
  it('agrees with high precision direct iteration in each decade through 10^32', () => {
    for (let depth = 2; depth <= DEEPEST; ++depth) {
      const s = 10 ** -depth
      for (const [x, y] of [[.74, .36], [-.29, -.97], [.25, -.875], [-.9375, .5625]]) {
        const at = shift(COURSE, s * x, s * y)
        expect(perturbed(ref, s, x, y, 512), [depth, x, y].join('/')).toBe(direct(at, 512))
      }
    }
  })
  it('can rebase and continue when the reference has already escaped', () => {
    const early = reference(site('1', '0'))
    expect(early.end).toBe(3)
    expect(perturbed(early, 1, -2, 0, 100)).toBe(100)
    expect(perturbed(early, 1, -.5, 0, 100)).toBe(5)
  })
})

describe('camera and scale', () => {
  for (const [w, h] of [[1440, 900], [390, 844], [360, 640], [667, 375]]) {
    const f = framing(w, h)
    it('maps bead positions both ways at ' + w, () => {
      for (const p of [TRIANGLE, STAR, SPIRAL]) {
        const c = pointAt(f, bead(f), project(f, bead(f), p))
        expect(real(c.re)).toBeCloseTo(p.x, 13)
        expect(real(c.im)).toBeCloseTo(p.y, 13)
      }
    })
    it('keeps the place beneath a moving pinch midpoint even at the limit at ' + w, () => {
      const a = { x: w * .39, y: h * .68 }, b = { x: w * .5, y: h * .32 }
      for (const cam of [coast(f), dive(16), dive(31.9)]) {
        const after = gesture(f, cam, a, b, 7)
        expect(pointAt(f, after, b)).toEqual(pointAt(f, cam, a))
        expect(after.depth).toBeLessThanOrEqual(DEEPEST)
      }
    })
    it('ends a flight exactly at the destination at ' + w, () => {
      const a = coast(f), b = dive(DEEPEST)
      expect(fly(a, b, 0)).toEqual(a)
      expect(fly(a, b, 1)).toEqual(b)
      expect(fly(b, a, .5)).toEqual(fly(a, b, .5))
    })
  }
  it('offers a route back from the plateau without moving a coastal pinch', () => {
    const f = framing(390, 844), p = { x: f.w * .48, y: f.h * .52 }
    expect(needsShore(f, gesture(f, coast(f), p, p, 5.8))).toBe(true)
    const shore = { x: 141, y: 497 }
    expect(needsShore(f, gesture(f, coast(f), shore, shore, 7))).toBe(false)
    for (const depth of [INLET, DESCENT, 16, DEEPEST]) expect(needsShore(f, dive(depth))).toBe(false)
  })
  it('scales the short edge of A4 by the linear magnification', () => {
    expect(comparison(0)).toEqual({ value: 21, unit: '厘米' })
    expect(comparison(3)).toEqual({ value: 210, unit: '米' })
    expect(comparison(5)).toEqual({ value: 21, unit: '公里' })
    expect(paperWidth(32) / 1e31).toBeCloseTo(2.1, 12)
    expect(LIGHT * YEAR).toBe(9460730472580800)
    expect(comparison(32).unit).toBe('年')
    expect(comparison(32).value / 1e15).toBeCloseTo(2.2197, 3)
  })
})
