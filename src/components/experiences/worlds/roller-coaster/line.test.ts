import { describe, expect, it } from 'vitest'
import { BRAKE_RUN, Circuit, DESIGNS, design, POSTS, PULL, RANGES, STATION_Y } from './line'
import { advance, centre, energy, G, LIFT_SPEED, OFFSETS, TRAIN } from './model'

function run(values: number[], fps = 60, onboard = true) {
  const ride = new Circuit(values)
  ride.start(onboard)
  let max = -Infinity,
    min = Infinity
  const phases = new Set<string>()
  const brakes: number[] = [],
    lights: number[] = []
  for (let frame = 0; frame < fps * 60 && !ride.done; ++frame) {
    phases.add(ride.state)
    if (ride.state === 'coast') {
      max = Math.max(max, ride.force)
      min = Math.min(min, ride.force)
    }
    if (ride.state === 'braking') brakes.push(ride.train.v)
    if (ride.state === 'lights') lights.push(ride.light)
    ride.advance(1 / fps)
  }
  return { ride, phases, brakes, lights, min, max }
}

describe('the five handles above the cliffs', () => {
  it('bounds edits, including values from the keyboard, to quarter metres', () => {
    expect(design([5, 0, 21.15, 100, 50]).heights).toEqual([19, 3, 21.25, 10, 35])
    expect(design([Infinity, NaN]).heights).toEqual(DESIGNS.gentle)
  })
  it('keeps the rails single-valued, above ground and monotone between all extreme handle combinations', () => {
    for (let mask = 0; mask < 32; mask++) {
      const values = RANGES.map((pair, i) => pair[(mask >> i) & 1])
      const { rail, station, heights, peaks } = design(values)
      const y = [...heights, STATION_Y]
      expect(rail.at(rail.start).y).toBeCloseTo(2.92, 5)
      expect(rail.at(station).x).toBeCloseTo(245, 5)
      let last = rail.at(rail.start)
      for (let s = rail.start + 0.09; s < station; s += 0.09) {
        const p = rail.at(s)
        if (p.x <= last.x || p.y < 2.91 || !Number.isFinite(p.y)) throw new Error('Track crosses itself or ground at ' + s)
        last = p
      }
      for (const [i, s] of peaks.entries()) {
        const pose = rail.at(s)
        expect(pose.x).toBeCloseTo(POSTS[i], 5)
        expect(pose.y).toBeCloseTo(y[i], 5)
        expect(pose.angle).toBeCloseTo(0, 5)
        expect(rail.at(s - 0.0001).k).toBeCloseTo(rail.at(s + 0.0001).k, 4)
        if (i === 0) continue
        for (let j = 0; j < 240; j++) {
          const p = rail.at(peaks[i - 1] + ((s - peaks[i - 1]) * j) / 240)
          if (p.angle * Math.sign(y[i] - y[i - 1]) < -0.00001) throw new Error('Unexpected switchback between handles')
        }
      }
    }
  })
  it('conserves the mechanical energy of all four cars when both losses are disabled', () => {
    const { rail, brake } = design(DESIGNS.wild)
    const m = { s: 0, v: LIFT_SPEED }
    const total = energy(rail, m)
    let error = 0
    for (let i = 0; i < 2400 && m.s < brake; i++) {
      advance(rail, m, 1 / 90, { ...TRAIN, rolling: 0, drag: 0 })
      error = Math.max(error, Math.abs(energy(rail, m) - total))
    }
    expect(m.s).toBeGreaterThanOrEqual(brake)
    expect(error / total).toBeLessThan(1e-4)
  })
  it('matches the preview to the ride after release, with different loads in the two rows', () => {
    const ride = new Circuit(DESIGNS.wild),
      preview = new Circuit(DESIGNS.wild)
    ride.start(true)
    expect(ride.train.s).toBe(PULL)
    ride.advance(-PULL / LIFT_SPEED)
    expect(ride.train.s).toBeCloseTo(0)
    preview.start(false)
    let mismatch = 0,
      difference = 0
    for (let f = 0; f < 10 * 60; f++) {
      ride.advance(1 / 60)
      preview.advance(1 / 60)
      mismatch = Math.max(mismatch, Math.abs(preview.train.s - ride.train.s))
      ride.seat = 'back'
      difference = Math.max(difference, Math.abs(preview.force - ride.force))
    }
    expect(mismatch).toBeLessThan(0.001)
    expect(preview.position - ride.position).toBeCloseTo(OFFSETS[0] - OFFSETS[3])
    expect(difference).toBeGreaterThan(1)
  })
  it('brakes smoothly and lights the park only when the train is at rest', () => {
    const mild = run(DESIGNS.gentle),
      strong = run(DESIGNS.wild, 45)
    for (const { ride, phases, brakes, lights } of [mild, strong]) {
      expect([...phases]).toEqual(['chain', 'coast', 'braking', 'lights'])
      expect(brakes.length).toBeGreaterThan(5)
      expect(brakes.every((v, i) => v >= 0 && (!i || brakes[i - 1] >= v))).toBe(true)
      expect(ride.train.v).toBe(0)
      expect(ride.train.s - ride.route.brake).toBeCloseTo(BRAKE_RUN, 6)
      expect(lights.length).toBeGreaterThan(20)
      expect(lights.every((v, i) => v >= 0 && (!i || lights[i - 1] < v))).toBe(true)
      expect(ride.light).toBe(1)
      expect(ride.state).toBe('parked')
    }
    expect(mild.max).toBeLessThan(strong.max)
    expect(mild.min).toBeGreaterThan(0)
    expect(strong.min).toBeLessThan(0)
  })
  it('turns back at a hill above the energy budget and freezes the return before the valley', () => {
    for (const fps of [30, 45, 60, 90]) {
      const { ride, phases } = run(DESIGNS.short, fps, false)
      const { rail, peaks } = ride.route
      expect(G * centre(rail, peaks[2])).toBeGreaterThan(energy(rail, { s: 0, v: LIFT_SPEED }))
      expect(ride.furthest).toBeLessThan(peaks[2])
      expect(ride.train.s).toBeLessThan(ride.furthest - 12)
      expect(ride.train.v).toBeLessThan(0)
      expect(ride.state).toBe('stalled')
      expect(phases.has('return')).toBe(true)
      expect(ride.light).toBe(0)
      const frozen = { ...ride.train }
      ride.advance(0.5)
      expect(ride.train).toEqual(frozen)
    }
  })
})
