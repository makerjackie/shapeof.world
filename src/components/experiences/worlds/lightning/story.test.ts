import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { acousticMap, radius, RATE, SOUND_SPEED, thunder, travel, type Location } from './acoustics'
import { advanceCloud, collision, seeds } from './charge'
import { growAir, growReach, simulate } from './discharge'
import { gap, reachLimit, START, UMBRELLA } from './model'
import { clearing, FIRST, landing, locate, SPOTS } from './places'
import { BEATS, countAt, forkAir, pulseAt, shownFlash, slower } from './sequence'
import { publish, restore } from './share'
import { PHASES } from './view'

const first = simulate(210, START)
describe('charge separation and attachment', () => {
  it('the member of each pair going up and the one going down meet where their colours change', () => {
    for (const pair of seeds()) {
      const before = collision(pair, 0.31),
        hit = collision(pair, 0.48),
        after = collision(pair, 0.6)
      expect(before.transferred).toBe(0)
      expect(hit.crystal).toEqual(hit.pellet)
      expect(hit.spark).toBe(1)
      expect(after.crystal.y).toBeLessThan(hit.crystal.y)
      expect(after.pellet.y).toBeGreaterThan(hit.pellet.y)
      expect(after.transferred).toBe(1)
    }
  })
  it('stronger updraft separates more charge with no frame-rate dependence', () => {
    const run = (wind: number, count: number) =>
      Array.from({ length: count }).reduce<number>((q) => advanceCloud(q, wind, 1 / count), 0.14)
    expect(run(0, 24)).toBeCloseTo(0.14)
    expect(run(1, 144)).toBeCloseTo(run(1, 24), 10)
    expect(run(1, 24)).toBeGreaterThan(run(0.25, 24))
    expect(run(1, 24)).toBeLessThan(1)
  })
  it('stops before the final approach when an umbrella is selected', () => {
    const layout = { ...START, rodHeight: 4, treeHeight: 8, personX: 12 }
    const f = simulate(32150321, layout)
    expect(f.reach.joined).toBe('person')
    const umbrella = f.reach.up.find((t) => t.site === 'person')
    expect(umbrella?.path[0].y).toBe(UMBRELLA)
    const last = f.reach.down.filter((q) => q.us <= f.reach.duration * reachLimit(f.reach)).at(-1)
    expect(last?.y).toBeGreaterThanOrEqual(30)
    expect(reachLimit(first.reach)).toBe(1)
    expect(growReach(f.seed, f.air.end, layout, false).up.some((t) => t.site === 'person')).toBe(false)
  })
})

describe('one second stretched out', () => {
  it('fits four distinct, reversible light envelopes into the observation window', () => {
    for (const calm of [false, true]) {
      const scan = Array.from({ length: 1001 }, (_, i) => pulseAt(i * 0.001, calm))
      const crests = scan.filter((v, i) => i && v.level >= 0.95 && scan[i - 1].level < 0.95)
      expect(crests.map((p) => p.count)).toEqual([1, 2, 3, 4])
      expect(crests.filter((p) => p.detour).length).toBe(1)
      for (const [i, t] of BEATS.entries()) {
        expect(countAt(t - 0.0001)).toEqual(i)
        expect(countAt(t)).toEqual(i + 1)
        if (i) expect((t - BEATS[i - 1]) * slower(calm)).toBeGreaterThan(1)
      }
      expect(scan.at(-1)?.level).toBe(0)
    }
  })
  it('keeps the upper channel, changes the lower one once and rejoins the original for the fourth stroke', () => {
    const seed = (first.seed ^ 0xb9615a40) >>> 0
    const air = forkAir(first.air, growAir(seed))
    const next = { air, seed, reach: growReach(seed, air.end, START) }
    const main = air.edges.filter((e) => e.main),
      original = first.air.edges.filter((e) => e.main)
    expect(main).toHaveLength(original.length)
    expect(main.slice(0, 40)).toEqual(original.slice(0, 40))
    expect(main.slice(40)).not.toEqual(original.slice(40))
    expect(main.every((e, i) => !i || (e.a === main[i - 1].b && e.b.us > e.a.us))).toBe(true)
    expect(gap(air.end, next.reach.down[0])).toBe(0)
    expect(next.reach.joined).toBe('tower')
    expect(BEATS.map((t) => shownFlash('repeat', t, first, next)?.seed)).toEqual([210, 210, seed, 210])
    expect(shownFlash('return', 0.5, first, next)).toBe(first)
  })
})

describe('a listener at the origin in still air at 20 °C', () => {
  it('finds the closest point along a segment, even when its ends arrive later', () => {
    const a = { east: -500, north: 0, height: 343 },
      b = { ...a, east: 900 }
    const map = travel([{ points: [a, b], weight: 1 }], FIRST)
    expect(map.closest).toEqual({ east: 0, north: 0, height: 343 })
    expect(map.seconds).toBe(1)
    expect(map.last).toBeCloseTo(radius(b) / SOUND_SPEED)
    expect(SOUND_SPEED * 3).toBe(1029)
    expect(1000 / SOUND_SPEED).toBeCloseTo(2.92, 2)
  })
  it('retains every section, with the sound from near, middle and far arriving in order', () => {
    const locations = [{ east: -214, north: 96 }, FIRST, { east: -1095, north: -913 }]
    const results = locations.map((q) => acousticMap(first, q))
    for (const [i, r] of results.entries()) {
      expect(r.tracks[0].points[0]).toMatchObject(locations[i])
      expect(r.tracks[0].points[0].height).toBe(START.treeHeight)
      expect(r.tracks[0].points.at(-1)).toBe(r.tracks[1].points[0])
      expect(r.seconds).toBeCloseTo(radius(r.closest) / 343, 7)
      expect(r.seconds).toBeLessThan(r.last)
    }
    expect(results[0].seconds).toBeLessThan(1)
    expect(results[1].seconds).toBeCloseTo(3, 1)
    expect(results[2].seconds).toBeGreaterThan(4)
  })
  it('synthesizes bounded waves with soft ends and less high-frequency energy at a distance', () => {
    const detail = (loc: Location) => {
      const map = acousticMap(first, loc),
        wave = thunder(map, first.seed)
      let peak = 0,
        energy = 0,
        change = 0
      expect(wave.length).toBeGreaterThan((map.last - map.seconds) * RATE)
      expect(Math.abs(wave[0])).toBe(0)
      expect(Math.abs(wave[wave.length - 1])).toBeLessThan(0.0001)
      for (let i = 1; i < wave.length; i++) {
        energy += wave[i] ** 2
        change += (wave[i] - wave[i - 1]) ** 2
        peak = Math.max(peak, Math.abs(wave[i]))
      }
      expect(peak).toBeGreaterThan(0.025)
      expect(peak).toBeLessThanOrEqual(0.481)
      return change / energy
    }
    expect(detail({ east: -73, north: 85 })).toBeGreaterThan(detail({ east: 1421, north: -1171 }))
  })
})

describe('gesture coordinates and links', () => {
  it('maps all five places and a lightning tap through both layouts', () => {
    for (const [w, h] of [
      [1440, 900],
      [390, 844],
      [360, 640],
      [844, 390],
      [667, 375],
    ]) {
      const v = clearing(w, h)
      for (const spot of SPOTS) {
        const tip = v.screen(v.targets[spot])
        expect(tip.x).toBeGreaterThan(15)
        expect(tip.x).toBeLessThan(w - 15)
        expect(tip.y).toBeGreaterThan(0)
        expect(tip.y).toBeLessThan(h - 47)
        expect(v.near(v.ground(tip))).toBe(spot)
        expect(v.near(v.ground(tip), true)).toBe(spot)
      }
      expect(landing(w, h, locate(w, h, FIRST))).toEqual(FIRST)
    }
  })
  it('uses a validated round trip for each scene, including a fork, a comparison and the last three paths', () => {
    for (const phase of PHASES) {
      const start = restore({
        step: phase,
        seed: '4215456073',
        rodHeight: '16',
        t: '.456',
        a: '211',
        b: '218',
        c: '219',
        card: '2',
        last: 'rod',
        north: '-750',
        east: '190',
        spot: 'river',
        open: '.93',
        load: '.87',
      })
      const state = publish(start)
      const back = restore(decodeShareState(encodeShareState(state)))
      expect(back.phase).toBe(phase)
      expect(publish(back)).toEqual(state)
    }
  })
  it('rejects unknown options and nonfinite values and repairs a mast over the walker', () => {
    const restored = restore({
      step: 'bad',
      spot: 'bogus',
      seed: '1e999',
      rodHeight: '-100',
      personX: '0',
      rodX: '0',
      t: 'NaN',
      open: '2',
      load: '-3',
      last: 'bad',
    })
    expect(restored).toMatchObject({
      phase: 'cloud',
      spot: 'tree',
      last: 'none',
      seed: 210,
      progress: -1,
      charge: 0,
      opening: 1,
    })
    expect(restored.layout.rodHeight).toBe(4)
    expect(Math.abs(restored.layout.rodX - restored.layout.personX)).toBeGreaterThanOrEqual(3.5)
    expect(restore({ step: 'return', card: '100' }).detail).toBe(2)
    expect(restore({ step: 'repeat', card: '2' }).detail).toBe(-1)
    const state = publish(restore({ step: 'return', t: '1', rest: '19' }))
    expect(state.rest).toBe(3)
    expect(publish(restore({ step: 'return', t: '.9', rest: '3' })).rest).toBeUndefined()
  })
})
