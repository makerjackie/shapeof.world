import { describe, expect, it } from 'vitest'
import { COUNT, deflection, END, MOUTH, radius, RANGE, SkyMap, START, startOfArc, trace } from './model'

// Nakajima & Asada (2012), eq. (9). Evaluate K by the AGM, independently
// of both the quadrature and the impact-parameter map used for drawing.
function ellisBend(k: number) {
  let x = 1, y = Math.sqrt(1 - k * k)
  for (let i = 0; i < 9; i++) [x, y] = [(x + y) / 2, Math.sqrt(x * y)]
  return Math.PI / x - Math.PI
}

// A second calculation in affine time. A.7a,c,d of James et al., θ = π/2.
// Integrate out to ℓ = ±100 and finish with the asymptotically flat angle.
function hamiltonian(l: number, alpha: number) {
  const b = radius(l) * Math.sin(alpha)
  const deriv = (x: number) => {
    const g = 2 / Math.PI, s = Math.max(0, Math.abs(x) - MOUTH.a)
    const r = radius(x), rp = Math.sign(x) * g * Math.atan(g * s / MOUTH.M)
    return [b ** 2 * rp / r ** 3, b / (r * r)]
  }
  let p = Math.cos(alpha), phi = 0
  for (let i = 0; i < 40000 && Math.abs(l) < 100; i++) {
    const h = .0005 * (1 + l * l)
    const [a1, f1] = deriv(l)
    const p2 = p + h * a1 / 2, [a2, f2] = deriv(l + h * p / 2)
    const p3 = p + h * a2 / 2, [a3, f3] = deriv(l + h * p2 / 2)
    const p4 = p + h * a3, [a4, f4] = deriv(l + h * p3)
    l += h * (p + 2 * p2 + 2 * p3 + p4) / 6
    p += h * (a1 + 2 * a2 + 2 * a3 + a4) / 6
    phi += h * (f1 + 2 * f2 + 2 * f3 + f4) / 6
  }
  expect(Math.abs(l)).toBeGreaterThanOrEqual(100)
  return { snow: l > 0, phi: phi + Math.asin(b / radius(l)) }
}

describe('light at a spherical mouth', () => {
  it('recovers the turning point from grazing incidence to a wide miss', () => {
    for (const M of [.018,.06,.21,.48]) for (const rho of [.68,1,1.24]) {
      const metric = { M, rho, a:3.2 }
      for (const offset of [1e-10,.001,.005,.013,.047,.177,.49,1,3,20,40]) {
        const b = rho + offset
        const l = startOfArc(b,metric)
        expect(l).toBeGreaterThan(metric.a)
        expect(radius(l,metric)).toBeCloseTo(b,12)
      }
    }
  })

  it('reproduces the full elliptic integral, including strong deflection', () => {
    for (const rho of [.7, 1, 2.5]) for (const k of [.02, .25, .5, .9, .97, .999]) {
      expect(deflection(rho / k, { rho, M: 0, a: 0 })).toBeCloseTo(ellisBend(k), 8)
    }
    expect(() => deflection(MOUTH.rho)).toThrow()
  })

  it('agrees with the independent Hamiltonian solution on both skies', () => {
    for (const l of [START, -.4, 0, END]) for (const theta of [0, .14, .305, .33, .38, .68, 1.2]) {
      const ray = trace(l, theta), comparison = hamiltonian(l, theta)
      expect(ray.snow).toBe(comparison.snow)
      expect(Math.abs(ray.phi - comparison.phi)).toBeLessThan(.000025)
    }
  })

  it('keeps the forward direction and its neighbourhood continuous across both mouths and the midpoint', () => {
    for (const l of [-MOUTH.a, 0, MOUTH.a]) {
      expect(radius(l)).toBe(1)
      expect(trace(l, 0)).toEqual({ snow: true, phi: 0, b: 0 })
      for (const theta of [.1, .5, 1.2]) {
        const before = trace(l - 1e-7, theta), after = trace(l + 1e-7, theta)
        expect(after.snow && before.snow).toBe(true)
        expect(before.phi).toBeCloseTo(after.phi, 5)
      }
    }
    for (const l of [START, -.5, -.08]) {
      const edge = Math.asin(1 / radius(l))
      expect(() => trace(l, edge)).toThrow(/critical ray/)
      expect(trace(l, edge - .0001).snow).toBe(true)
      expect(trace(l, edge + .0001).snow).toBe(false)
    }
  })

  it('resolves the image on both sides of the rim without interpolating across it', () => {
    const map = new SkyMap()
    for (const l of [START, -1, -.3, -.04, 0, MOUTH.a, .3, END]) {
      expect(map.update(l)).toBe(true)
      expect(map.update(l)).toBe(false)
      expect(map.data.every(Number.isFinite)).toBe(true)
      for (let i = 0; i < 400; i++) {
        const ray = trace(l, i * .003)
        const row = ray.b < 1 ? 0 : COUNT
        if (Math.abs(ray.b - 1) < .002) continue
        const at = row + Math.sqrt(Math.abs(ray.b - 1) / (row ? RANGE : 1)) * (COUNT - .875) - .125
        const k = Math.floor(at), f = at - k
        const phi = map.data[k] * (1 - f) + map.data[k + 1] * f
        expect(Math.abs(ray.phi - phi)).toBeLessThan(.001)
      }
    }
  })
})

describe('adjustable throat', () => {
  it('extends the visible rays as the camera backs away and resets both rows when the bend changes', () => {
    const moving = new SkyMap()
    for (const M of [.018, .48, .09, .018]) {
      for (const l of [0, -.21, -1.2, 2.83, -.4, -4.15, 1]) {
        const fresh = new SkyMap()
        fresh.update(l, .1, M)
        moving.update(l, .1, M)
        expect(moving.data.every((phi, i) => phi === fresh.data[i])).toBe(true)
        if (l !== 0) expect(moving.grazing).toEqual(fresh.grazing)
      }
    }
  })

  it('matches direct quadrature after stretching and narrowing, on both sides of the critical radius', () => {
    const map = new SkyMap()
    for (const rho of [.68,1,1.24]) for (const M of [.018,.24,.48]) {
      for (const a of [.008,1.1,3.2]) {
        const m = { rho,a,M }, l = -a-1.86
        map.update(l/rho,a/rho,M/rho)
        for (const u of [.08,.324,.775,.919,.951,1.049,1.23,1.48]) {
          const actual = trace(l,Math.asin(rho*u/radius(l,m)),m)
          const row = u<1 ? 0 : COUNT
          const col = Math.sqrt(Math.abs(1-u)/(row ? RANGE : 1))*(COUNT-.875)-.125
          const i = Math.floor(col), f = col-i
          const value = (1-f)*map.data[row+i] + f*map.data[row+i+1]
          expect(Math.abs(value-actual.phi)).toBeLessThan(.00032)
        }
      }
    }
  })

  it('adds exactly the constant-radius arc to a transmitted ray and leaves a returning ray alone', () => {
    const m = { ...MOUTH,a:2.87 }
    for (const b of [.39,.79,.97,1.012,1.27,1.97]) {
      const theta = Math.asin(b/radius(START))
      const base = trace(START,theta)
      const longer = trace(START+MOUTH.a-m.a,theta,m)
      const delta = b<1 ? 2*(m.a-MOUTH.a)*b/Math.sqrt(1-b*b) : 0
      expect(longer.phi-base.phi).toBeCloseTo(delta,7)
    }
  })
})
