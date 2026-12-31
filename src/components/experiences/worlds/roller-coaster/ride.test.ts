import { describe, expect, it } from 'vitest'
import { CIRCLE, CREST, DROP, ENTRY, G, hills, loop, mix, type Rail } from './model'
import { INITIAL, Ride } from './ride'
import { leadIn, loopLegs, onRail } from './track'
import { lane } from './train'

const run = (ride: Ride, seconds: number) => {
  for (let i = 0; i < Math.ceil(seconds * 60); i++) ride.tick(1 / 60)
}

describe('the three experiments', () => {
  it('locks the pawl on the incline, waits at the top, and obeys a hold on the descent', () => {
    const ride = new Ride()
    ride.lift(INITIAL / 2)
    ride.lift(INITIAL)
    expect(ride.train.s).toBe(INITIAL / 2)
    ride.demonstrate()
    run(ride, 5)
    expect(ride.ready).toBe(true)
    expect(ride.running).toBe(false)
    expect(ride.train).toEqual({ s: 0, v: 0 })
    ride.enter('drop')
    run(ride, 3)
    ride.held = true
    const saved = { ...ride.train }
    run(ride, 2)
    expect(ride.train).toEqual(saved)
    ride.held = false
    run(ride, 7)
    expect(ride.status.passed).toBe(true)
    expect(ride.playing).toBe(false)
    ride.raise(CREST)
    expect(ride.train.s).toBe(0)
    ride.release()
    run(ride, 16)
    expect(ride.rewind).toBe(true)
    expect(ride.train.v).toBeLessThan(0)
  })

  it('starts both at the same speed and holds the readings with the cars', () => {
    const ride = new Ride()
    ride.enter('loops')
    ride.reshape(0)
    expect(ride.status.g).toEqual([6.7, 6.7])
    ride.reshape(1)
    expect(ride.status.g).toEqual([6.7, 4.3])
    ride.race()
    expect(ride.circle.train.v).toBe(ENTRY)
    expect(ride.droplet.train.v).toBe(ENTRY)
    expect(ride.status.g).toEqual([6.7, 1])
    run(ride, 1)
    ride.paused = true
    const measures = ride.status.g,
      at = ride.droplet.train.s
    run(ride, 2)
    expect(ride.status.g).toEqual(measures)
    expect(ride.droplet.train.s).toBe(at)
    ride.paused = false
    run(ride, 5)
    expect(ride.finished).toBe(true)
    for (const trial of [ride.circle, ride.droplet]) expect(trial.train.s).toBe(trial.rail.end)
    ride.reshape(ride.shape)
    expect(ride.status.g).toEqual([6.7, 4.3])
  })

  it('restores the speed without reshaping a hand-drawn loop on a crown retry', () => {
    const ride = new Ride()
    ride.enter('loops')
    ride.reshape(0.48)
    ride.enter('top')
    const { critical, crownSpeed } = ride
    ride.inspectTop(critical - 2)
    run(ride, 0.5)
    expect(ride.fall).toBe(1)
    ride.enter('top')
    expect(ride.shape).toBe(0.48)
    expect(ride.crownSpeed).toBe(crownSpeed)
    expect(ride.critical).toBe(critical)
    expect(ride.fall).toBe(0)
    ride.enter('loops')
    expect(ride.shape).toBe(0.48)
    ride.enter('loops')
    expect(ride.shape).toBe(1)
  })

  it('uses the actual crown radius after a pinch and transfers load to the restraint', () => {
    for (const shape of [0, 0.35, 0.85, 1]) {
      const ride = new Ride()
      ride.enter('loops')
      ride.reshape(shape)
      ride.enter('top')
      expect(ride.shape).toBe(shape)
      const rail = ride.droplet.rail
      expect(ride.critical ** 2).toBeCloseTo(G / rail.at(rail.end / 2).k)
      ride.inspectTop(ride.critical)
      expect(ride.weight).toBeCloseTo(0, 9)
      ride.inspectTop(ride.critical - 0.5)
      expect(ride.weight).toBeLessThan(0)
      run(ride, 0.35)
      expect(ride.fall).toBe(1)
      ride.demonstrate()
      run(ride, 2)
      expect(ride.weight).toBeGreaterThan(0)
      expect(ride.fall).toBe(0)
      expect(ride.running).toBe(false)
    }
  })
})

describe('loop trestles', () => {
  it('joins the second hill, circle and adjustable loop without a step or kink', () => {
    const path = hills(),
      round = loop(0)
    function joint(a: Rail, end: number, xa: number, b: Rail, xb: number) {
      const s = leadIn(b)
      const [x, y, z] = onRail(a, end),
        [u, v, w] = onRail(b, s)
      expect(x + xa).toBeCloseTo(u + xb, 8)
      expect(y).toBeCloseTo(v, 8)
      expect(z).toBeCloseTo(w, 8)
      expect(Math.cos(a.at(end).angle - b.at(s).angle)).toBeCloseTo(1, 8)
      expect((lane(b, s + 0.01) - w) / 0.01).toBeCloseTo(0, 3)
      expect((z - lane(a, end - 0.01)) / 0.01).toBeCloseTo(0, 3)
    }
    joint(path.rail, path.finish, 0, round, CIRCLE)
    for (const p of [0, 0.25, 0.5, 0.75, 1]) joint(round, round.end, CIRCLE, loop(p, -1), DROP)
  })
  it('keeps the steel legs clear of the train on both the rising and falling runs', () => {
    // Sweep a conservative rectangular envelope around the rails, including up-stop
    // wheels, seat backs and axle caps. This checks the drawing, not ride safety.
    for (let i = 0; i <= 20; i++) {
      const rail = loop(i / 20, i % 2 ? 1 : -1)
      const legs = loopLegs(rail)
      let margin = Infinity
      for (let s = -17; s < rail.end + 17; s += 0.083) {
        const { x, y, angle } = rail.at(s),
          z = lane(rail, s)
        const dx = Math.cos(angle),
          dy = Math.sin(angle)
        for (const { top, foot, radius } of legs) {
          if (top[1] + 2.13 < y || Math.abs(top[0] - x) > 7) continue
          for (let k = 0; k <= 54; k++) {
            const a = mix(foot[0], top[0], k / 54) - x,
              b = (top[1] * k) / 54 - y
            const along = a * dx + b * dy
            if (Math.abs(along) > 0.5) continue
            const up = b * dx - a * dy,
              away = Math.abs(mix(foot[2], top[2], k / 54) - z)
            const distance = Math.hypot(along, Math.max(0, -0.26 - up, up - 1.81), Math.max(0, away - 1.04))
            margin = Math.min(margin, distance - radius)
          }
        }
      }
      expect(margin, 'shape ' + i / 20).toBeGreaterThan(0.08)
    }
  })
})
