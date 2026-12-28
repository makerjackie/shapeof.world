import { describe, expect, it } from 'vitest'
import { DECISION, MARKED, SEEDS, frameAt, simulate } from '~/lib/elevator-dispatch'
import { comparison, detailStory, dispatchLabels, liftLabel, rideStory } from './story'

describe('dispatch copy uses the current run and language', () => {
  it.each(SEEDS)('keeps the same timing and people in both languages for rush %s', seed => {
    const baseline = simulate(seed)
    const run = simulate(seed, 'nearest', 1)
    const rider = run.people[MARKED]
    const frame = frameAt(run, DECISION)
    for (const en of [true, false]) {
      const props = { en, baseline, run }
      const detail = detailStory(props)
      const text = dispatchLabels(en)
      const labels = [
        text.boards(rider.board), text.wait(rider.wait), text.longest(run.oldest),
        text.arrived(frame.done.length, run.people.length), text.waiting(frame.waiting.length),
        text.floor(1, frame.waiting.length), liftLabel(en, frame.cars[1]),
        ...Object.values(detail), comparison(props), rideStory(props, DECISION), rideStory(props, rider.board),
      ].filter((line): line is string => line !== null)
      expect(detail.counts).toContain(String(run.people.length))
      expect(detail.p90).toContain(String(run.stats.p90))
      expect(detail.rider).toContain(String(rider.wait))
      expect(detail.rules).toContain('#' + run.seed)
      for (const label of labels) {
        expect(label).not.toMatch(/undefined|NaN/)
        expect(/\p{Script=Han}/u.test(label), label).toBe(!en)
      }
    }
  })

  it('does not claim a delay for an identical trip', () => {
    const run = simulate(10)
    expect(detailStory({ run, baseline: run, en: false }).delay).toBeNull()
    expect(detailStory({ run, baseline: run, en: true }).delay).toBeNull()
  })
})
