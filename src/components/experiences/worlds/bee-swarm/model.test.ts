import { describe, expect, it } from 'vitest'
import { aim, along, dance, DEG, FAR, FIRST, interpolatePose, NEAR, pointToSite, scatter, sitePoint, SPEED, timing, wrap } from './model'

describe('distance on the waggle run', () => {
  it('uses the nonlinear coefficients in table 2 and keeps the return separate', () => {
    expect(timing(100).waggle).toBeCloseTo(.393, 2)
    expect(timing(1000).waggle).toBeCloseTo(1.657, 2)
    expect(timing(1700).waggle).toBeCloseTo(2.228, 2)
    expect(timing(1000).back).toBeCloseTo(1.895, 4)
    expect(timing(0)).toEqual(timing(NEAR))
    expect(timing(3000)).toEqual(timing(FAR))
    let previous = Infinity
    for (let m = NEAR; m < FAR; m += 10) {
      const delta = timing(m + 10).waggle - timing(m).waggle
      expect(delta).toBeGreaterThan(0)
      expect(delta).toBeLessThan(previous)
      previous = delta
    }
  })
  it('moves forward for the fitted duration and switches off the waggle on returns', () => {
    for (const metres of [100, 230, 610, 1210, 1700]) {
      const site = { ...FIRST, metres }, { circuit, waggle } = timing(metres)
      const a = dance(site, 0), b = dance(site, waggle)
      expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeCloseTo(SPEED * waggle, 5)
      expect(dance(site, waggle / 2).waggle).toBe(1)
      expect(dance(site, (waggle + circuit) / 2).waggle).toBe(0)
    }
  })
})

describe('solar compass on a vertical face', () => {
  it('places the sun above, clockwise to the right, away from the sun below', () => {
    expect(along(0, 1)).toEqual({ x: 0, y: 1 })
    expect(along(90 * DEG, 1).x).toBeCloseTo(1)
    expect(along(-90 * DEG, 1).x).toBeCloseTo(-1)
    expect(along(180 * DEG, 1).y).toBeCloseTo(-1)
  })
  it('preserves bearings and distances while dragging across the wrap and near the origin', () => {
    for (let a = -180; a <= 180; a += 5) for (let metres = NEAR; metres <= FAR; metres += 100) {
      const bearing = a * DEG
      const p = sitePoint({ metres, bearing }, 16, 96)
      const site = pointToSite(p.x, p.y, 16, 96, 0)
      expect(wrap(site.bearing - bearing)).toBeCloseTo(0)
      expect(site.metres).toBe(metres)
    }
    expect(pointToSite(0, 0, 14, 96, 1)).toEqual({ bearing: 1, metres: 100 })
    expect(pointToSite(1000, 0, 14, 96, 0).metres).toBe(FAR)
  })
  it('brackets one flight direction and comes back on alternate sides without jumping', () => {
    expect((scatter(230, 0) - scatter(230, 1)) / DEG).toBeCloseTo(22.11)
    for (const metres of [100, 230, 730, 1700]) {
      const { circuit, waggle, back } = timing(metres)
      for (const bearing of [0, -1.8, 2.9]) {
        const site = { bearing, metres }, right = along(bearing, 0, 1)
        for (let i = 0; i < 10; i++) {
          const mid = dance(site, i * circuit + waggle + back / 2)
          expect(Math.sign(mid.x * right.x + mid.y * right.y)).toBe(i % 2 ? -1 : 1)
          if (i % 2 === 0) expect((mid.heading + dance(site, (i + 1.2) * circuit).heading) / 2).toBeCloseTo(bearing, 8)
          for (const t of [i * circuit + waggle, (i + 1) * circuit]) {
            const a = dance(site, t - 1e-6), b = dance(site, t + 1e-6)
            expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(.001)
            expect(Math.abs(wrap(a.angle - b.angle))).toBeLessThan(.001)
          }
        }
      }
    }
  })
})

describe('taking hold of the tree', () => {
  it('turns along the short arc at the anti-solar direction', () => {
    const a = aim({ bearing:179 * DEG, metres:780 })
    const b = aim({ bearing:-179 * DEG, metres:1340 })
    expect(interpolatePose(a,b,0).x).toBeCloseTo(a.x)
    expect(interpolatePose(a,b,.5).angle).toBeCloseTo(Math.PI)
    expect(wrap(interpolatePose(a,b,1).angle - b.angle)).toBeCloseTo(0)
    expect(interpolatePose(a,b,1).y).toBeCloseTo(b.y)
    expect(aim(FIRST,true)).toMatchObject({x:0,y:0,angle:FIRST.bearing,waggle:0})
  })
})

