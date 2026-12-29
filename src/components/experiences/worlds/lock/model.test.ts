import { describe, expect, it } from 'vitest'
import {
  BLADE,
  BORE,
  CAM,
  COILS,
  CUTS,
  FLAT,
  GOAL,
  LOWERS,
  PAD,
  PIN,
  PITCH,
  PLUG,
  REST,
  STEP,
  STATIONS,
  TIP,
  TOLERANCE,
  TRAVEL,
  WIRE,
  camHeight,
  canTurn,
  contact,
  nose,
  profile,
  root,
  seam,
  springLength,
  supported,
} from './model'

describe('five split pins', () => {
  it('places each flat and each pair at its nominal station', () => {
    expect(STEP).toBeCloseTo(0.381)
    expect(STATIONS.at(-1)).toBeCloseTo(0.8558 * 25.4)
    expect(PITCH).toBeGreaterThan(BORE * 2)
    expect(BORE).toBeGreaterThan(PIN)
    expect(BLADE.at(-1)?.[0]).toBe(TIP)
    for (let i = 0; i < 5; i++) {
      for (const sign of [-1, 1]) {
        expect(BLADE.some(([x, y]) => Math.abs(x - STATIONS[i] - (sign * FLAT) / 2) < 1e-6 && Math.abs(y - GOAL[i]) < 1e-6)).toBe(
          true,
        )
      }
      expect(GOAL[i] + LOWERS[i]).toBeCloseTo(PLUG)
      expect(seam(i, REST)).toBeLessThan(PLUG)
    }
    expect(canTurn(supported(0))).toBe(false)
    expect(canTurn(supported(TRAVEL))).toBe(true)
    expect(canTurn([])).toBe(false)
    expect(canTurn(Array(5))).toBe(false)
  })
  for (const [i, cut] of CUTS.entries()) {
    for (const delta of [-1, 1])
      it('blocks a change of ' + delta + ' at cut ' + (i + 1), () => {
        const other = [...CUTS] as number[]
        other[i] = cut + delta
        const withKey = supported(TRAVEL, profile(other))
        expect(withKey[i]).toBeCloseTo(root(cut + delta), 8)
        expect(seam(i, withKey[i])).toBeCloseTo(PLUG - STEP * delta)
        expect(canTurn(withKey)).toBe(false)
        expect(canTurn(GOAL.map((h, j) => h + (i === j ? delta * STEP : 0)))).toBe(false)
      })
  }
  it('keeps contact on both flanks, at the peaks and over the full stroke, without coil bind', () => {
    let separation = 0,
      penetration = 0,
      compressed = Infinity,
      rate = 0
    for (let k = 0; k <= 1000; k++) {
      const dx = (TRAVEL * k) / 1000
      for (const [i, x] of STATIONS.entries()) {
        const c = x + dx,
          h = contact(c)
        let gap = h - REST
        for (let j = 1; j < BLADE.length; j++) {
          const [l, a] = BLADE[j - 1],
            [r, b] = BLADE[j]
          if (r < c - PIN || l > c + PIN) continue
          const start = Math.max(l, c - PIN),
            end = Math.min(r, c + PIN)
          for (let t = 0; t <= 100; t++) {
            const u = start + ((end - start) * t) / 100
            gap = Math.min(gap, h + nose(Math.abs(c - u)) - a - ((u - l) / (r - l)) * (b - a))
          }
        }
        separation = Math.max(separation, gap)
        penetration = Math.max(penetration, -gap)
        rate = Math.max(rate, Math.abs(h - contact(c + 0.001)) / 0.001)
        compressed = Math.min(compressed, springLength(i, h))
      }
    }
    expect(separation).toBeLessThan(0.001)
    expect(penetration).toBeLessThan(1e-8)
    expect(rate).toBeLessThan(1)
    expect(compressed).toBeGreaterThan((COILS + 1) * WIRE)
  })
})

describe('nominal dimensions and clearances', () => {
  it('uses five admissible adjacent cuts and distinguishes a step from a small height error', () => {
    expect(CUTS).toHaveLength(5)
    expect(CUTS.every((d, i) => d >= 0 && d <= 9 && (!i || Math.abs(CUTS[i - 1] - d) <= 7))).toBe(true)
    expect(BORE - PIN).toBeCloseTo(0.0495, 6)
    expect(TOLERANCE).toBeLessThan(STEP / 2)
    expect(canTurn(GOAL.map(h => h + 0.0508))).toBe(true)
    expect(canTurn(GOAL.map(h => h - TOLERANCE - 0.001))).toBe(false)
  })
  it('allows the turned cam to touch the underside of the follower without passing through it', () => {
    let deepest = 0,
      worstGap = 0
    // Independent dense sampling, including between the vertices of each edge.
    for (let i = 0; i <= 90; i++) {
      const a = (i * Math.PI) / 180,
        c = Math.cos(a),
        s = Math.sin(a)
      const y = camHeight(a)
      let gap = Infinity
      for (const [j, [y0, z0]] of CAM.entries()) {
        const [y1, z1] = CAM[(j + 1) % CAM.length]
        for (let k = 0; k <= 128; k++) {
          const h = y0 + ((y1 - y0) * k) / 128,
            d = z0 + ((z1 - z0) * k) / 128
          const z = h * s + d * c
          if (z < PAD[0] || z > PAD[1]) continue
          const dist = y - (h * c - d * s)
          deepest = Math.max(deepest, -dist)
          gap = Math.min(gap, dist)
        }
      }
      worstGap = Math.max(gap, worstGap)
    }
    expect(deepest).toBeLessThan(1e-8)
    expect(worstGap).toBeLessThan(0.07)
    expect(camHeight(0) + 10.98).toBeGreaterThan(19.84)
    for (const a of [Math.PI / 4, Math.PI / 2]) expect(camHeight(a) + 10.98).toBeLessThan(19.84)
  })
})
