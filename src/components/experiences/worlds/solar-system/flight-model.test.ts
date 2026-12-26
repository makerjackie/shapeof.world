import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { BODIES, moonsOf } from './bodies'
import { advance, aim, DESTINATIONS, distanceLeft, insideObstacle, LIGHT_MARK, makeFlight, rayRoom, speedFor, standOff, startAtEarth, throttleFor } from './flight'
import { daysSince2000, LIGHT, UNIT_KM } from './model'
import { moonPoint, occultation, revolution, SYSTEMS, TRACKS } from './satellites'

const day = daysSince2000(Date.UTC(2026, 11, 26)), forward = new Vector3(0, 0, -1)

describe('light speed and steering', () => {
  it('starts at c and allows four orders of magnitude of time compression', () => {
    expect(speedFor(0)).toBe(0)
    expect(speedFor(LIGHT_MARK)).toBe(1)
    expect(speedFor(1)).toBeCloseTo(10000)
    for (const s of [1, 5, 100, 4500]) expect(speedFor(throttleFor(s))).toBeCloseTo(s)
    const f = makeFlight(day), eye = new Vector3()
    startAtEarth(f, eye, false); f.throttle = LIGHT_MARK
    const initial = distanceLeft(f, eye)
    for (let i = 0; i < 60; i++) advance(f, eye, forward, 1 / 60)
    expect((initial - distanceLeft(f, eye)) * UNIT_KM).toBeCloseTo(299792.458, 3)
  })
  it('completes the demo in a short pass, even with a slow frame rate', () => {
    for (const dt of [.016, .05, .1]) {
      const f = makeFlight(day), eye = new Vector3()
      startAtEarth(f, eye, true); f.demo = 0
      for (let i = 0; i < 15 / dt; i++) advance(f, eye, forward, dt, 1.5)
      expect(f.arrived).toBe(true)
      expect(f.speed).toBe(0)
      expect(distanceLeft(f, eye) / standOff('jupiter', 1.5)).toBeCloseTo(1, 2)
    }
  })
  it('reaches every stop without penetrating a body, from a range of departure dates', () => {
    for (const years of [-3, 0, 2.3, 10]) {
      const f = makeFlight(day + years * 365.25), eye = new Vector3()
      startAtEarth(f, eye, false)
      for (const id of [...DESTINATIONS, 'earth', 'saturn', 'earth'] as const) {
        aim(f, id); f.throttle = 1
        for (let i = 0; i < 320 && f.throttle; i++) {
          advance(f, eye, forward, .05)
          if (insideObstacle(f, eye)) throw Error('collision on approach to ' + id)
        }
        expect(f.arrived, id).toBe(true)
        expect(distanceLeft(f, eye) / standOff(id), id).toBeCloseTo(1, 2)
      }
    }
  })
  it('limits free flight by the first intersection, including glancing hits', () => {
    expect(rayRoom(new Vector3(3, 0, -10), forward, 5)).toBeCloseTo(6)
    expect(rayRoom(new Vector3(0, 0, 2), forward, 1)).toBe(Infinity)
    const f = makeFlight(day), eye = f.at.earth.clone().add(new Vector3(0, 0, 11))
    aim(f, null); f.throttle = 1
    advance(f, eye, forward, .1)
    expect(eye.distanceTo(f.at.earth)).toBeCloseTo(1.3)
    expect(f.travelled / LIGHT).toBeLessThan(.25)
  })
})

describe('satellite laboratory', () => {
  it('uses correct periods, distances and near 4:2:1 resonance', () => {
    for (const id of SYSTEMS) for (const moon of moonsOf(id)) {
      const p = moonPoint(new Vector3(), moon, 0)
      expect(p.length() * UNIT_KM).toBeCloseTo(BODIES[moon].away!, 5)
      expect(moonPoint(new Vector3(), moon, TRACKS[moon].days).distanceTo(p)).toBeLessThan(1e-8)
    }
    expect(revolution('jupiter') / TRACKS.io.days).toBeCloseTo(4, 1)
    expect(revolution('jupiter') / TRACKS.europa.days).toBeCloseTo(2, 1)
    expect(TRACKS.io.phase - 3 * TRACKS.europa.phase + 2 * TRACKS.ganymede.phase).toBeCloseTo(3 * Math.PI)
  })
  it('shows retrograde motion only for Triton and a real Io shadow crossing', () => {
    for (const id of SYSTEMS) for (const moon of moonsOf(id)) {
      const normal = moonPoint(new Vector3(), moon, 0).cross(moonPoint(new Vector3(), moon, .01))
      expect(normal.y < 0).toBe(moon === 'triton')
    }
    const sun = new Vector3(.8, 0, .6), seen = (d: number) => occultation(moonPoint(new Vector3(), 'io', d), sun, BODIES.jupiter.km / UNIT_KM)
    expect(seen(.03).offset).toBeLessThan(.4)
    expect(seen(.03).depth).toBeGreaterThan(0)
    expect(seen(.14).offset).toBeGreaterThan(1)
  })
})
