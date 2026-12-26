import { describe, expect, it } from 'vitest'
import { impacts, strike, type Contact, type Voice } from './impacts'
import { advance, DEFAULT_SETTINGS, initialState } from './model'
import { cue, realSeconds, seek, STEPS } from './slowmo'

describe('watch sound', () => {
  it('finds all three contacts even when the complete movement falls between frames', () => {
    for (const fps of [20, 24, 30, 60, 120]) {
      let s = initialState()
      const hits = []
      for (let i = 0; i < fps; i++) {
        const next = advance(s, 1 / fps, DEFAULT_SETTINGS)
        for (const event of impacts(s, next, DEFAULT_SETTINGS)) {
          expect(event.fraction).toBeGreaterThanOrEqual(0)
          expect(event.fraction).toBeLessThanOrEqual(1)
          hits.push(event.contact + '-' + event.side)
        }
        s = next
      }
      expect(hits).toEqual(Array(4).fill(['unlock-exit', 'impulse-exit', 'lock-exit', 'unlock-entry', 'impulse-entry', 'lock-entry']).flat())
    }
  })
  it('plays one matching impact per slow close-up on either stone', () => {
    for (const side of [.01, .51]) {
      const start = seek(initialState(), side)
      const sounds: Contact[][] = []
      for (const step of STEPS) {
        const c = cue(start, step), heard: Contact[] = []
        let state = c.state, left = c.until
        while (left > 0) {
          const dt = Math.min(left, .05), next = advance(state, realSeconds(state, dt), DEFAULT_SETTINGS)
          for (const h of impacts(state, next, DEFAULT_SETTINGS)) heard.push(h.contact)
          state = next
          left -= dt
        }
        sounds.push(heard)
      }
      expect(sounds).toEqual([['unlock'], ['impulse'], ['lock']])
    }
  })
  it('never clicks while stopped or scrubbing backwards', () => {
    const state = initialState(), empty = { ...state, reserve: 0 }
    expect(impacts(empty, advance(empty, 1, DEFAULT_SETTINGS), DEFAULT_SETTINGS)).toEqual([])
    expect(impacts(advance(state, 1, DEFAULT_SETTINGS), state, DEFAULT_SETTINGS)).toEqual([])
  })
  it('produces short, bounded metallic impulses at either browser sample rate', () => {
    for (const rate of [44100, 48000]) for (const kind of ['lock', 'unlock', 'impulse', 'gear', 'ratchet', 'seat', 'set'] as Voice[]) {
      for (const high of [true, false]) {
        const samples = new Float32Array(Math.floor(rate * .099))
        strike(kind, high, samples, rate)
        const peak = Math.max(...samples.map(Math.abs))
        expect(peak).toBeGreaterThan(.04)
        expect(peak).toBeLessThan(.86)
        expect(Math.abs(samples.at(-1)!)).toBeLessThan(.002)
      }
    }
  })
})
