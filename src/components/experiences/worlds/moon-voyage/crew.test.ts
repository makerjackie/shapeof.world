import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { approach, canTakeOver, readFlight, readRide, takeOver, writeFlight } from './crew'
import { assist, fly, handover, hoverLeft, limits } from './lander'
import { chapterAt, clockAt, flightAt, rideSeconds } from './mission'
import { watch, watching } from './walk'

const flat = () => 0
const land = (s: number) => (154 + s) / rideSeconds

describe('from the historical approach to the controls', () => {
  it('preserves the approach through West Crater without skipping from 229 m to the radio at 20 m', () => {
    let previous = Infinity
    for (let i = 0; i < 30 * 5; i++) {
      const get = clockAt(land(12 + i / 30)), high = flightAt(get).moon * 1000
      expect(high).toBeLessThan(previous)
      if (previous < 230) expect(previous - high).toBeLessThan(7)
      previous = high
    }
    expect(canTakeOver(land(12.6))).toBe(false)
    expect(canTakeOver(land(13))).toBe(true)
    expect(canTakeOver(land(45.49))).toBe(true)
    expect(canTakeOver(land(45.5))).toBe(false)
  })

  it('starts exactly where Eagle was, with the historical tilt, range and descent rate', () => {
    const ground = (x: number, z: number) => 2 + x / 80 + z / 44
    for (const s of [12.9, 13.4, 15, 16.01, 22, 37, 44.8]) {
      const at = land(s), get = clockAt(at), f = takeOver(at, ground)
      expect(f).toMatchObject(approach(get, ground))
      expect(Math.hypot(f.vx, f.vy, f.vz)).toBeCloseTo(1000 * flightAt(get).speed, 5)
    }
    expect(hoverLeft(takeOver(land(45.49), ground))).toBeCloseTo(45, 0)
    expect(takeOver(0, ground)).toEqual(handover())
  })

  it('uses the same engine and contact limits for a demonstration as for free flight', () => {
    for (const f of [handover(), takeOver(land(12.9), flat), takeOver(land(19), flat), takeOver(land(31), flat)]) {
      const startFuel = f.fuel, p = { x: 0, z: 0, burn: false }
      for (let i = 0; f.state === 'flying' && i < 120 * 50; i++) {
        assist(p, f, flat)
        fly(f, p, 1 / 120, flat, () => null)
      }
      expect(f.state).toBe('down')
      expect(f.hit.down).toBeLessThan(limits.down)
      expect(f.hit.side).toBeLessThan(limits.side)
      expect(f.fuel).toBeLessThan(startFuel)
      expect(f.thrust).toBe(0)
    }
  })

  it('steers around obstructions with the stick, without bypassing the same four-foot test', () => {
    for (const danger of ['rocks', 'slope'] as const) {
      const bad = (x: number, z: number) => Math.hypot(x, z) < 5 ? danger : null
      for (const navigate of [false, true]) {
        const f = { ...handover(), x: 0, y: 20, z: 0, vx: 0, vy: -2, lean: 0 }
        const p = { x: 0, z: 0, burn: false }
        let banked = false, error = 0
        for (let i = 0; f.state === 'flying' && i < 120 * 50; i++) {
          const x = f.x, z = f.z
          assist(p, f, flat, navigate ? bad : undefined)
          if (p.x || p.z) banked = true
          fly(f, p, 1 / 120, flat, bad)
          error = Math.max(error, Math.hypot(f.x - x - f.vx / 120, f.z - z - f.vz / 120))
        }
        expect(error).toBeLessThan(1e-10)
        expect(banked).toBe(navigate)
        expect(f.state).toBe(navigate ? 'down' : 'crashed')
        expect(f.why).toBe(navigate ? null : danger)
        expect(f.hit.down).toBeLessThan(limits.down)
        expect(f.hit.side).toBeLessThan(limits.side)
      }
    }
  })

  it('keeps a share within the site budget, including impact, fuel, orientation and the return instant', () => {
    const f = takeOver(land(21.2), flat)
    f.state = 'crashed'
    f.why = 'side'
    f.hit = { down: 1.5, side: 1.9 }
    f.time = 5.1
    f.since = 1.3
    f.thrust = 0
    const packed = encodeShareState({
      mode: 'fly', v: 3, slow: true, track: true, go: true, at: 175.2, ...writeFlight(f),
      yaw: -33.98, pitch: 20.123, zoom: 2.32,
    })
    const s = decodeShareState(packed), other = readFlight(s)
    expect(s.zoom).toBe('2.32')
    expect(other).toMatchObject({ hit: f.hit, state: f.state, why: f.why, time: f.time, since: f.since })
    expect(other.y).toBeCloseTo(f.y, 4)
    expect(other.fuel).toBeCloseTo(f.fuel, 4)
    expect(readRide(s)).toBeCloseTo(land(21.2), 5)
    expect(readFlight({ x: 'NaN', thrust: '80', time: '-1', result: 'fly' })).toMatchObject({ x: 640, thrust: .6, time: 0, state: 'flying' })
  })

  it('keeps both kinds of old link on the lunar surface at the very end', () => {
    for (const id of [readRide({ ride: '1' }), readRide({ at: '217' })]) {
      expect(chapterAt(id).chapter.id).toBe('land')
    }
    expect(chapterAt(readRide({ at: '217', v: '3' })).chapter.id).toBe('lift')
  })

  it('maps every timeline mark to itself while playback and scrubbing move the current step', () => {
    expect(new Set(watch.map(p => p.id)).size).toBe(watch.length)
    for (const point of watch) {
      expect(watching(point.ride)).toBe(point.id)
      expect(watching(point.seek)).toBe(point.id)
      expect(point.seconds).toBeGreaterThan(2)
      expect(point.title.length).toBeGreaterThan(0)
    }
    for (let t = 0; t <= rideSeconds; t++) {
      const r = t / rideSeconds
      expect(watching(r).startsWith(chapterAt(r).chapter.id)).toBe(true)
    }
  })
})
