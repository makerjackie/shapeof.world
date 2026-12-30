import { describe, expect, it } from 'vitest'
import {
  AU, bead, coast, comparison, CORONA, COURSE, crossing, CROSSINGS, DEEPEST, DESCENT, dive, EARTH_DIAMETER, ELEPHANT,
  escapeIterations, fieldCrop, fly, FORK, framing, gesture, INLET, ISLET, ISLET_PERIOD, LANDING, laps, LEGS, LIGHT,
  LIGHT_YEAR, needsShore, paperWidth, period, pointAt, project, silhouette, SPIRAL, squareAdd, STAR, trace, TRIANGLE, YEAR,
} from './mandelbrot-model'
import { prefix, real, reference, returnMap, shift, site, type Reference, type Site } from './precision'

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
  const last = ref.at === ISLET ? ISLET_PERIOD : ref.end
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
    if (size < dx * dx + dy * dy || m === last) {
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

describe('the guided route', () => {
  it('looks at two real places at the same scale while changing coasts', () => {
    CROSSINGS.forEach((at, leg) => {
      const previous = crossing(at - 1e-7)!
      const current = crossing(at)!
      expect(current.weight).toBeCloseTo(.5)
      expect(previous.spread).toBe(1)
      expect(current.spread).toBe(-1)
      expect(previous.weight).toBeCloseTo(current.weight, 5)
      expect(previous.other).toEqual(dive(at - 1e-7, leg+1))
      // Either coast may track a curl as it zooms. Across the change of
      // foreground, each view must stay continuous at subpixel scale.
      for (const [start,end] of [[previous.other, dive(at)], [dive(at - 1e-7), current.other]]) {
        const x = real(start.center.re-end.center.re)
        const y = real(start.center.im-end.center.im)
        expect(Math.hypot(x,y)*10**at).toBeLessThan(2e-7)
      }
      expect(current.other.depth).toBe(at)
      expect(current.other.center).toEqual(dive(at, leg).center)
      expect(crossing(at + .53)).toBeUndefined()
    })
  })

  it('maps each extra frame of the descent back to the same complex parameter', () => {
    for (const [w,h] of [[390,844],[1440,900]]) {
      const f = framing(w,h)
      for (const d of [6.82, 15.5, 24, 28.1, 31.8]) {
        const a=dive(d), b=dive(d+.015)
        const k=fieldCrop(a,b)
        expect(k).toBeLessThan(1)
        const pixel = pointAt(f, b, { x: .2*w, y: .8*h })
        const source = pointAt(f, a, {
          x: .2*w*k + (1-k)*f.anchor.x,
          y: .8*h*k + (1-k)*f.anchor.y,
        })
        expect(Math.abs(real(pixel.re-source.re))*10**d).toBeLessThan(1e-13)
        expect(Math.abs(real(pixel.im-source.im))*10**d).toBeLessThan(1e-13)
        expect(fieldCrop(b,a)).toBe(1)
        expect(fieldCrop(a,dive(d+.1))).toBe(1)
      }
    }
    for (const d of CROSSINGS) expect(fieldCrop(dive(d-.01),dive(d))).toBe(1)
  })

  it('finds the first return at the selected centres', () => {
    for (const [center, n] of [[ELEPHANT, 60], [FORK, 49], [ISLET, ISLET_PERIOD]] as const) {
      const { orbit, end } = reference(center, n)
      expect(end).toBe(n)
      for (let i = 1; i < n; ++i) {
        const distance = Math.hypot(orbit[2*i], orbit[2*i+1])
        expect(distance).toBeGreaterThan(.1)
        expect(distance).toBeLessThan(2)
      }
      expect(Math.hypot(orbit[2*n], orbit[2*n+1])).toBeLessThan(1e-35)
    }
  })

  it('finds the repelling four-cycle at the centre of the rays', () => {
    const { orbit } = reference(CORONA, 14)
    expect(orbit[10]+orbit[18]).toBeCloseTo(0, 14)
    expect(orbit[11]+orbit[19]).toBeCloseTo(0, 14)
    let gain = 1
    for (let j = 6; j < 10; ++j) {
      const x = orbit[2*j], y = orbit[2*j+1]
      expect(orbit[2*j+8]).toBeCloseTo(x, 14)
      expect(orbit[2*j+9]).toBeCloseTo(y, 14)
      gain *= 2*Math.hypot(x, y)
    }
    expect(gain).toBeCloseTo(1.685344429, 8)
  })

  it('registers the outline with the local scale, leaving the tilt intact', () => {
    const coefficients = returnMap(reference(ISLET), ISLET_PERIOD)
    const { ux, uy, vx, vy } = coefficients
    const mask = silhouette(coefficients)
    expect(10 ** -mask.depth).toBeCloseTo(1.148105531, 8)
    expect(-Math.atan2(ux*vy + uy*vx, ux*vx - uy*vy) * 180 / Math.PI).toBeCloseTo(13.61467, 4)
    expect(real(mask.center.re) * 10 ** mask.depth).toBeCloseTo(LANDING.x, 10)
    expect(real(mask.center.im) * 10 ** mask.depth).toBeCloseTo(LANDING.y, 10)
    const cam = dive(DEEPEST)
    expect(real(cam.center.re - ISLET.re)*1e32).toBeCloseTo(LANDING.x, 10)
    expect(real(cam.center.im - ISLET.im)*1e32).toBeCloseTo(LANDING.y, 10)
  })

  it('matches a direct 288-bit calculation along every leg', () => {
    for (const depth of [3.81, 6.69, 7.22, 9.2, 13.94, 16.2, 17.1, 19.4, 21.3, 24.08, 28.65, DEEPEST]) {
      const cam = dive(depth)
      const ref = reference(LEGS[CROSSINGS.filter(d => depth >= d).length])
      const scale = 10 ** -depth
      const dx = real(cam.center.re-ref.at.re)/scale
      const dy = real(cam.center.im-ref.at.im)/scale
      for (const [x,y] of [[.33, .5], [-.6, .38], [1.61, -.67], [-1.92, .65]]) {
        const c = shift(cam.center, x*scale, y*scale)
        const budget = depth === DEEPEST ? 3800 : 1024
        expect(perturbed(ref, scale, x+dx, y+dy, budget), [depth, x, y].join('/')).toBe(direct(c, budget))
      }
    }
  })

  it('calculates each new unit directly from the same short edge', () => {
    expect(EARTH_DIAMETER).toBeCloseTo(12742016.8, 6)
    expect(AU).toBe(149597870700)
    expect(LIGHT_YEAR).toBe(9460730472580800)
    for (const [d, unit, meters] of [[4, '公里', 1000], [9, '地球直径', EARTH_DIAMETER],
      [12, '日地距离', AU], [17, '光年', LIGHT_YEAR], [25, '年', LIGHT_YEAR]] as const) {
      expect(comparison(d)).toEqual({ unit, value: .210 * 10**d / meters })
      const threshold = unit === '年' ? meters*1e6 : meters
      const change = Math.log10(threshold/.21)
      expect(comparison(change-1e-8).unit).not.toBe(unit)
      expect(comparison(change+1e-8).unit).toBe(unit)
    }
  })
})
