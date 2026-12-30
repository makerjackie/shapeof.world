import { describe, expect, it } from 'vitest'
import { COUNT, deflection, END, MOUTH, radius, RANGE, SkyMap, START, trace } from './model'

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
