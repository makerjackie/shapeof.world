import { describe, expect, it } from 'vitest'
import { advance, DEFAULT_SETTINGS, initialState } from './model'
import { cue, progress, realSeconds, seek, slowdown, stepAt, STEPS } from './slowmo'

const start = { ...initialState(), beats: 2 }
describe('slow motion', () => {
  it('returns to the same place from the slider', () => {
    for (const v of [0, .07, .2, .33, .49, .51, .7, .84, .99]) expect(progress(seek(start, v))).toBeCloseTo(v, 3)
  })
  it('tells the three steps in order on both beats', () => {
    let state = seek(start, .001), told: string[] = []
    for (let i = 0; i < 60 * 24; i++) {
      state = advance(state, realSeconds(state, 1 / 60), DEFAULT_SETTINGS)
      const step = stepAt(state); if (told.at(-1) !== step) told.push(step)
    }
    expect(told.slice(0, 7)).toEqual(['lock', ...STEPS, ...STEPS])
  })
  it('slows down most at the contact and says by how much', () => {
    const contact = cue(start, 'push').state, free = seek(start, .001)
    expect(slowdown(advance(contact, realSeconds(contact, 1), DEFAULT_SETTINGS))).toBeGreaterThan(1000)
    expect(slowdown(free)).toBeLessThan(100)
  })
})
