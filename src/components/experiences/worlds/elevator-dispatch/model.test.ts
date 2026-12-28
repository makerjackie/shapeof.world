import { describe, expect, it } from 'vitest'
import { DECISION, SEEDS, simulate } from '~/lib/elevator-dispatch'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { advance, change, depart, lab, pack, pick, report, restore, start, type Session } from './model'

const reload = (s: Session) => restore(decodeShareState(encodeShareState(pack(s))))

describe('dispatch guide', () => {
  it('stops exactly on the decision and cannot be reassigned during a trip', () => {
    const base = simulate(10)
    const decision = advance(start(), base, 1000)
    expect(decision).toEqual(pick(start()))
    expect(decision.time).toBe(DECISION)
    expect(advance(decision, base, 10)).toBe(decision)
    expect(depart(decision, base, 'hand', 8)).toBe(decision)
    const trip = depart(decision, base, 'hand', 1)
    expect(depart(trip, base, 'hand', 7)).toBe(trip)
    const run = simulate(10, 'nearest', 1)
    expect(advance(trip, run, 999)).toEqual(report(trip, run))
    expect(pick(report(trip, run))).toEqual(decision)
  })

  it.each(SEEDS)('replays the same inputs after reopening seed %s', seed => {
    for (const rule of ['nearest', 'zone'] as const) {
      const base = simulate(seed, rule)
      const scene = start(seed, rule)
      for (const s of [scene, pick(scene), lab(scene)]) expect(reload(s)).toEqual(s)
      for (const floor of base.options) {
        const run = simulate(seed, rule, floor)
        const trip = depart(lab(scene), base, 'hand', floor)
        expect(reload(trip)).toEqual(trip)
        const paused = { ...trip, time: 9.2, playing: false, car: 1 }
        expect(reload(paused)).toEqual(paused)
        const recap = report(trip, run)
        expect(reload(recap)).toEqual(recap)
        expect(encodeShareState(pack(recap)).length).toBeLessThan(100)
      }
    }
  })

  it('rejects fabricated choices, incorrect goals, and stale decision times', () => {
    expect(restore({ step: 'report', seed: '0', floor: '4' })).toEqual(pick(start()))
    expect(restore({ step: 'ride', floor: '1', at: '1' })).toEqual(pick(start()))
    expect(restore({ step: 'report', seed: '27', floor: '7', via: 'mean' })).toEqual(lab(start(27)))
    expect(restore({ rule: 'bad', t: 'NaN', car: '__proto__' })).toEqual(start())
  })

  it('compares the same people including ties, separating the demonstration from a hand dispatch', () => {
    const base = simulate(10)
    const chosen = simulate(10, 'nearest', base.oldest)
    const people = change(chosen, base)
    expect(people.sooner).toBeGreaterThan(0)
    expect(people.later).toBeGreaterThan(0)
    expect(change(base, base)).toMatchObject({ later: 0, sooner: 0 })
    expect(reload(depart(pick(start()), base, 'demo', base.oldest)).method).toBe('demo')
    expect(reload(depart(pick(start()), base, 'hand', base.oldest)).method).toBe('hand')
  })
})

it('keeps the longest-wait suggestion attached to the real decision, not a supplied label', () => {
  const run = simulate(10)
  const trial = depart(pick(start()), run, 'demo', run.oldest)
  expect(reload(trial).floor).toBe(run.oldest)
  expect(restore({ step: 'report', floor: '1', via: 'demo' }).phase).toBe('pick')
})

it('only compares completed journeys and counts people who did not benefit', () => {
  const base = simulate(27)
  const hand = simulate(27, 'nearest', 1)
  expect(advance(depart(pick(start(27)), base, 'hand', 1), hand, hand.duration - DECISION - .1).phase).toBe('ride')
  const d = change(hand, base)
  expect(d.worst.diff).toBeGreaterThan(0)
  expect(d.sooner + d.later + hand.people.filter(p => p.wait === base.people[p.id].wait).length).toBe(base.people.length)
})
