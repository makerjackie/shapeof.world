import { describe, expect, it } from 'vitest'
import {
  advance,
  centre,
  CREST,
  energy,
  ENTRY,
  G,
  hills,
  LIFT_SPEED,
  load,
  loop,
  OFFSETS,
  predict,
  RISE,
  TRAIN,
  VALLEY,
  type Rail,
} from './model'

const free = { ...TRAIN, drag: 0, rolling: 0 }
const point = { ...free, offsets: [0] }

describe('gravity and loss along the train', () => {
  it('conserves mechanical energy without either loss, on the hills and both loops', () => {
    for (const rail of [hills().rail, loop(0), loop(1)]) {
      const state = { s: 0, v: rail.start < 0 ? LIFT_SPEED : ENTRY }
      const initial = energy(rail, state, free)
      let maxError = 0
      for (let i = 0; i < 1200 && state.s < rail.end; i++) {
        advance(rail, state, 1 / 60, free)
        maxError = Math.max(maxError, Math.abs(energy(rail, state, free) - initial))
      }
      expect(state.s).toBeGreaterThanOrEqual(rail.end)
      expect(maxError / initial).toBeLessThan(0.00003)
    }
  })
  it('loses energy to rolling resistance and drag separately, in either direction', () => {
    const path = hills()
    for (const train of [
      { ...TRAIN, drag: 0 },
      { ...TRAIN, rolling: 0 },
    ]) {
      for (const v of [20, -20]) {
        const state = { s: path.valley, v }
        const before = energy(path.rail, state, train)
        advance(path.rail, state, 1, train)
        expect(energy(path.rail, state, train)).toBeLessThan(before)
      }
    }
  })
  it('clears the lower hill but turns back if the second crest costs more than remains', () => {
    for (const course of [hills(), hills(CREST)]) {
      const { rail, summit, valley } = course
      const state = { s: 0, v: LIFT_SPEED }
      for (let i = 0; i < 600 && state.s < valley; i++) advance(rail, state, 1 / 60)
      const possible = energy(rail, state) / G
      expect(state.v * 3.6).toBeCloseTo(87.5, 0)
      for (let i = 0; i < 720 && state.s < summit && state.v >= 0; i++) advance(rail, state, 1 / 60)
      if (course.height === CREST) {
        expect(possible).toBeLessThan(centre(rail, summit))
        expect(state.s).toBeLessThan(summit)
        expect(state.v).toBeLessThan(0)
        expect(rail.at(state.s).y).toBeCloseTo(31.56, 1)
        advance(rail, state, 1)
        expect(state.v).toBeLessThan(-4)
      } else {
        expect(state.s).toBeGreaterThanOrEqual(summit)
        expect(state.v).toBeGreaterThan(0)
      }
    }
  })
  it('accounts for the end cars, even when they cross exactly the same point', () => {
    const rail = hills().rail,
      s = 14
    const v2 = (d: number) => LIFT_SPEED ** 2 + 2 * G * (centre(rail, 0) - centre(rail, s - d))
    expect(v2(OFFSETS[3])).toBeGreaterThan(v2(OFFSETS[0]))
    expect(centre(rail, 0)).toBeLessThan(CREST)
  })
})

describe('the two vertical loops', () => {
  it('has a 6 g difference only for the ideal circular point-mass calculation', () => {
    const rail = loop(0)
    const { peak, top } = predict(rail, ENTRY, point)
    expect(peak.g - top!.g).toBeCloseTo(6, 4)
    expect(load(rail.at(rail.end / 2), Math.sqrt((G * RISE) / 2))).toBeCloseTo(0, 4)
    const actual = predict(rail, ENTRY)
    expect(actual.peak.g - actual.top!.g).not.toBeCloseTo(6, 1)
  })
  it('holds height, entry direction and exit direction fixed during a pinch', () => {
    for (const p of [0, 0.1, 0.35, 0.72, 1]) {
      const rail = loop(p),
        apex = rail.at(rail.end / 2)
      expect(apex.y - VALLEY).toBeCloseTo(RISE, 8)
      expect(apex.x).toBeCloseTo(0)
      expect(rail.at(0).angle).toBe(0)
      expect(rail.at(rail.end).angle).toBeCloseTo(2 * Math.PI)
      expect(rail.at(rail.end / 4).k).toBeCloseTo((rail.at(0).k + apex.k) / 2)
    }
  })
  it('eases the peak by more than 30% at the same entry speed, then loses seat contact at low speeds', () => {
    const round = predict(loop(0), ENTRY),
      drop = loop(1)
    const water = predict(drop, ENTRY)
    expect(water.peak.g).toBeLessThan(round.peak.g * 0.7)
    expect(water.top!.g).toBeGreaterThan(0)
    expect(predict(drop, 22).top!.g).toBeLessThan(0)
    expect(predict(drop, 20).top).toBeNull()
  })
  it('reproduces the two peak readings and the unloaded speeds at the crown', () => {
    for (const [shape, radius, threshold, peak] of [
      [0, 10.75, 36.96, 6.734],
      [1, 6.778, 29.35, 4.276],
    ]) {
      const rail = loop(shape),
        top = rail.at(rail.end / 2)
      expect(1 / top.k).toBeCloseTo(radius, 3)
      const v = Math.sqrt(G / top.k)
      expect(3.6 * v).toBeCloseTo(threshold, 2)
      expect(load(top, v)).toBeCloseTo(0, 9)
      expect(predict(rail, ENTRY).peak.g).toBeCloseTo(peak, 3)
    }
  })
  it('agrees with the live time integrator, including intermediate shapes', () => {
    const live = (rail: Rail) => {
      const state = { s: 0, v: ENTRY }
      let peak = 0
      for (let i = 0; i < 2500 && state.s < rail.end / 2; i++) {
        peak = Math.max(peak, load(rail.at(state.s), state.v))
        advance(rail, state, 1 / 360)
      }
      return { peak, top: state.v }
    }
    for (const p of [0, 0.32, 0.67, 1]) {
      const rail = loop(p),
        goal = predict(rail, ENTRY),
        run = live(rail)
      expect(run.top).toBeCloseTo(goal.top!.v, 2)
      expect(run.peak).toBeCloseTo(goal.peak.g, 2)
    }
  })
})
