import { describe, expect, it } from 'vitest'
import { arrivals, compare, Debate, GOOD, LARGE, POOR, SCOUTS, SMALL, THRESHOLDS, entranceValue } from './decision'

describe('two competing sites', () => {
  it('reproduces the same experiments and compares successes and first-passage times', () => {
    const n = 1000,
      runs = compare(n)
    expect(compare()).toEqual(compare())
    for (const [i, trial] of runs.entries()) {
      const { errors, need, example } = trial
      expect(need).toEqual(THRESHOLDS[i])
      expect(example.at(-1)?.count).toBe(need)
      expect(example.slice(0, -1).every((v) => v.count < need)).toBe(true)
      const series = arrivals(need)
      expect(
        series.every(
          ({ at, count }, j) => at > (series[j - 1]?.at ?? 0) && Math.abs(count - (series[j - 1]?.count ?? 0)) === 1,
        ),
      ).toBe(true)
      if (i) {
        expect(errors).toBeLessThan(runs[i - 1].errors)
        expect(trial.seconds).toBeGreaterThan(runs[i - 1].seconds)
      }
    }
    expect(runs[0].errors / n).toBeGreaterThan(0.2)
    expect(1 - runs[2].errors / n).toBeGreaterThan(0.85)
    expect(runs.at(-1)!.seconds / runs[0].seconds).toBeGreaterThan(3)
    expect(runs[2].example.some((v, i, all) => i && v.count < all[i - 1].count)).toBe(true)
  })
  it('also favours the better site on the opposite side with other seeds', () => {
    const n = 800
    const swapped = compare(n, 18253, [POOR, GOOD])
    expect(1 - swapped[2].errors / n).toBeGreaterThan(0.85)
    expect(swapped[0].errors).toBeGreaterThan(swapped[2].errors)
    expect(swapped[2].errors).toBeGreaterThan(swapped[3].errors)
  })
  it('has no built-in winner when the two openings are equally good', () => {
    const leftWins = THRESHOLDS.map(() => 0)
    for (let i = 0; i < 1000; i++) {
      const race = new Debate(419231 + Math.imul(i, 0x9e3779b9), [GOOD, GOOD])
      let j = 0
      while (j < THRESHOLDS.length) {
        const side = race.event()
        if (race.present[side] === THRESHOLDS[j]) {
          if (side === 0) leftWins[j]++
          j++
        }
      }
    }
    for (const count of leftWins) {
      expect(count).toBeGreaterThan(430)
      expect(count).toBeLessThan(570)
    }
  })
  it('conserves inspectors, counts arrivals rather than dances, and allows departures', () => {
    const d = new Debate(536873)
    let visits = 0,
      previous = 0,
      first = Infinity
    for (let event = 0; event < 900; event++) {
      const old = d.time
      d.event()
      expect(d.time).toBeGreaterThan(old)
      expect(d.supporters[0] + d.supporters[1]).toBeLessThanOrEqual(SCOUTS)
      for (const i of [0, 1]) {
        expect(d.present[i]).toBeGreaterThanOrEqual(0)
        expect(d.present[i]).toBeLessThanOrEqual(d.supporters[i])
      }
      if (d.supporters[0] >= 25) first = Math.min(first, d.time)
      const delta = d.present[0] - previous
      previous = d.present[0]
      if (delta > 0) visits++
      if (previous === 25) expect(first).toBeLessThan(d.time)
    }
    expect(visits).toBeGreaterThan(previous)
    expect(Number.isFinite(first)).toBe(true)
  })
  it('changes preferences gradually without resetting or editing the current tally', () => {
    let wins = 0,
      flips = 0
    for (let seed = 0; seed < 100; seed++) {
      const d = new Debate(seed * 197)
      d.advance(12)
      const [a, b] = d.supporters
      if (a > b) wins++
      d.setValues([entranceValue(LARGE), entranceValue(SMALL)])
      expect(d.supporters).toEqual([a, b])
      d.advance(13)
      if (d.supporters[0] < d.supporters[1]) flips++
    }
    expect(wins).toBeGreaterThan(90)
    expect(flips).toBeGreaterThan(90)
  })
  it('can be sampled independently of the animation frame rate', () => {
    const a = new Debate(232),
      b = new Debate(232)
    a.advance(1)
    for (let i = 0; i < 60; i++) b.advance(1 / 60)
    expect(a.supporters).toEqual(b.supporters)
    expect(a.present).toEqual(b.present)
  })
})
