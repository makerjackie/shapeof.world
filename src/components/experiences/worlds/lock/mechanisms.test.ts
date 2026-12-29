import { describe, expect, it } from 'vitest'
import { contacts } from './sound'
import {
  CUTS,
  STATIONS,
  STEP,
  FLAT,
  MOUTH,
  STOCK,
  TRAVEL,
  PLUG,
  PIN,
  BORE,
  lower,
  root,
  profile,
  bladeEnd,
  supported,
} from './model'
import {
  binding,
  SPOOL_BORE,
  SPOOL_PROFILE,
  excessive,
  countDepths,
  USABLE,
  RAW,
  MAX_DIFFERENCE,
  legal,
  accepted,
  KEYS,
  chamber,
  opens,
  MANAGER,
  clearance,
  CLEARANCE,
  SAMPLES,
  GAP_SCALE,
  TIMBER,
  together,
} from './mechanisms'

describe('ten depths on a five-position key', () => {
  it('counts valid prefixes and agrees with a direct enumeration of 100,000 equally long strings', () => {
    let n = 0
    for (let i = 0; i < 100000; i++) {
      const d = i.toString().padStart(5, '0').split('').map(Number)
      if (legal(d)) n++
    }
    expect([0, 1, 2, 3, 4, 5].map(countDepths)).toEqual([1, 10, 94, 890, 8420, 79666])
    expect(n).toBe(USABLE)
    expect(RAW - USABLE).toBe(20334)
    expect(USABLE).toBeGreaterThan(200 * 366)
    expect(MAX_DIFFERENCE).toBe(7)
    for (const d of [
      [9, 1, 1, 1, 1],
      [4, 6, 3, 1, 9],
      [4, 3, 2, 1, 0.5],
      [0, 0, 0, 0],
      [-1, 1, 1, 1, 1],
      [10, 8, 7, 5, 5],
    ])
      expect(legal(d)).toBe(false)
  })
  it('leaves a whole flat under every pin, including the extremes next to the nose and shoulder', () => {
    const [left, right, bed] = MOUTH
    let worst = 0,
      minMargin = Infinity
    for (let a = 0; a <= 9; a++)
      for (let b = 0; b <= 9; b++) {
        const cuts = [a, b, a, b, a]
        if (!legal(cuts)) continue
        const edge = profile(cuts)
        const levels = supported(TRAVEL, edge)
        const at = (x: number) => {
          const j = edge.findIndex(([s]) => s > x)
          const [l, y] = edge[j - 1],
            [r, z] = edge[j]
          return y + ((z - y) * (x - l)) / (r - l)
        }
        expect(at(left)).toBeCloseTo(STOCK, 7)
        expect(at(right)).toBeCloseTo(bladeEnd(right), 7)
        for (const [i, x] of STATIONS.entries()) {
          worst = Math.max(
            worst,
            Math.abs(levels[i] + lower(cuts[i]) - PLUG),
            Math.abs(at(x - FLAT / 2) - root(cuts[i])),
            Math.abs(at(x + FLAT / 2) - root(cuts[i])),
          )
          minMargin = Math.min(minMargin, levels[i] - bed)
        }
      }
    expect(worst).toBeLessThan(1e-7)
    expect(minMargin).toBeGreaterThan(0.4)
  })
  it('shows that extreme neighbours remove part of the intended flat', () => {
    const cuts = [0, 9, 3, 3, 3]
    expect(cuts.map((_, i) => excessive(cuts, i))).toEqual([true, true, false, false, false])
    expect(supported(TRAVEL, profile(cuts))[0]).toBeLessThan(root(0))
  })
})

describe('one ring of keys', () => {
  it('permits each tenant only their own door and the common key all three', () => {
    expect(KEYS.map(k => [0, 1, 2].map(d => opens(d, k)))).toEqual([
      [true, false, false],
      [false, true, false],
      [false, false, true],
      [true, true, true],
    ])
    for (const door of [0, 1, 2]) {
      for (const [i, depth] of CUTS.entries()) {
        const { disc, foot } = chamber(door, i)
        expect(disc === 0 || disc >= 2 * STEP - 1e-7).toBe(true)
        expect(foot + root(KEYS[door][i])).toBeCloseTo(PLUG, 7)
        expect(foot + disc + root(depth)).toBeCloseTo(PLUG, 7)
      }
      expect(KEYS[MANAGER]).toEqual(CUTS)
      expect(accepted(door)).toBe(4)
    }
  })
  it('counts even unissued keys, with the same blank, without double-counting an uncut joint', () => {
    const count = [0, 0, 0]
    for (let i = 0; i < 100000; i++) {
      const d = i.toString().padStart(5, '0').split('').map(Number)
      count.forEach((_, door) => {
        if (opens(door, d)) count[door]++
      })
    }
    expect(count).toEqual(count.map((_, i) => accepted(i)))
  })
})
describe('first contact', () => {
  it('tilts until both rims touch without clipping a wall or the supporting pin', () => {
    let overshoot = -Infinity
    for (let j = 0; j <= 300; j++) {
      const { tilt, x, base, slack } = binding(j / 300)
      const c = Math.cos(tilt),
        s = Math.sin(tilt)
      let extent = 0,
        lowest = Infinity
      for (const [r, y] of SPOOL_PROFILE)
        for (const u of [r, -r]) {
          const h = y * c + u * s
          const d = u * c - y * s + (h < 0 ? -x : x)
          extent = Math.max(extent, Math.abs(d))
          lowest = Math.min(lowest, h)
        }
      overshoot = Math.max(overshoot, extent - SPOOL_BORE)
      expect(extent + slack).toBeCloseTo(SPOOL_BORE, 8)
      expect(lowest).toBeCloseTo(-base, 8)
    }
    expect(overshoot).toBeLessThan(1e-10)
    expect(binding(1).slack).toBe(0)
    expect(binding(1).tilt).toBeGreaterThan(0)
  })
  it('moves all five bores together until a steel end just touches, never through either wall', () => {
    for (let j = 0; j <= 100; j++) {
      const row = j / 100
      const stop = clearance(row)
      let previous = -CLEARANCE
      for (let k = 0; k <= 20; k++) {
        const { offsets, travel, distances, first } = clearance(row, k / 20)
        expect(travel).toBeGreaterThan(previous)
        expect(first).toBe(stop.first)
        expect(distances[first] === 0).toBe(k === 20)
        expect(Math.min(...offsets) + travel).toBeGreaterThan(-CLEARANCE)
        expect(Math.max(...offsets) + travel).toBeLessThanOrEqual(CLEARANCE + 1e-12)
        previous = travel
      }
    }
  })
  it('subtracts the common motion from every available gap without crossing the wall', () => {
    expect(CLEARANCE / GAP_SCALE).toBeCloseTo(BORE - PIN)
    expect(SAMPLES.map((_, i) => clearance(i / (SAMPLES.length - 1)).first)).toEqual([1, 3, 0, 2, 4])
    for (let j = 0; j <= 250; j++) {
      const { travel, distances, first, offsets } = clearance(j / 250)
      expect(travel).toBeGreaterThan(0)
      expect(distances[first]).toBe(0)
      expect(Math.max(...offsets.map(x => Math.abs(x + travel)))).toBeCloseTo(CLEARANCE, 8)
    }
  })
})
describe('wood and brass', () => {
  it('fits the case and holds both bolts until all their pins clear', () => {
    const w = TIMBER
    expect([w.height, w.width, w.thick]).toEqual([136, 87, 43])
    let previous = -1
    for (let i = 0; i <= 1000; i++) {
      const { wood, travel, turn } = together(i / 1000)
      if (wood.rise > 0) expect(wood.insert).toBe(1)
      if (wood.bolt > 0) expect(wood.lift).toBeGreaterThan(w.notch)
      if (turn > 0) expect(travel).toBe(1)
      expect(wood.bolt).toBeGreaterThanOrEqual(previous)
      previous = wood.bolt
    }
    expect(previous).toBeGreaterThan(w.capture)
    expect(together(0).wood.lift).toBe(0)
    expect(together(1).turn).toBe(1)
  })
})

describe('sound and contact', () => {
  it('ticks at the instant the round nose reaches a flat in each direction', () => {
    for (const [from, to] of [
      [0, TRAVEL],
      [TRAVEL, 0],
    ]) {
      const direction = Math.sign(to - from)
      const hits = contacts(from, to)
      expect(hits.map(hit => hit.i)).toEqual(from === 0 ? [4, 3, 2, 1, 0] : [1, 2, 3, 4])
      for (const { x, i } of hits) {
        for (const key of KEYS) {
          const edge = profile(key)
          expect(supported(x - direction * 0.005, edge)[0]).toBeGreaterThan(root(key[i]))
          expect(supported(x, edge)[0]).toBeCloseTo(root(key[i]), 8)
          expect(supported(x + direction * 0.005, edge)[0]).toBeCloseTo(root(key[i]), 8)
        }
      }
    }
  })

  it('does not drop or double a contact when a drag stops on the crossing', () => {
    for (const [from, to] of [
      [0, TRAVEL],
      [TRAVEL, 0],
    ]) {
      const all = contacts(from, to)
      const stops = [from, ...all.map(hit => hit.x), to]
      expect(stops.flatMap((s, i) => contacts(stops[i ? i - 1 : 0], s))).toEqual(all)
      expect(stops.flatMap(x => contacts(x, x))).toHaveLength(0)
    }
  })
})
