import { describe, expect, it } from 'vitest'

import { FRET_COUNT, SCALE_LENGTH, fretZ, vibratingLength } from './ukulele-geometry'
import {
  LINE, LINE_WORDS, OCTAVE, OPEN_PLACES, PLACES, SLOWER, TRACE_SECONDS,
  easiestPlace, fingerZ, fretAt, lineArrangement, openHz, pluckMode, stringHz, stringLeft,
} from './ukulele-lesson'
import { renderPluck, bodyImpulse, convolve } from './ukulele-synth'

const G = 0, C = 1, E = 2, A = 3

describe('what the strings do', () => {
  it('tunes the open strings to G4 C4 E4 A4', () => {
    expect(openHz(G)).toBeCloseTo(391.995, 2)
    expect(openHz(C)).toBeCloseTo(261.626, 2)
    expect(openHz(E)).toBeCloseTo(329.628, 2)
    expect(openHz(A)).toBe(440)
  })

  it('multiplies by the twelfth root of two at every fret of every string', () => {
    for (const s of [G, C, E, A]) for (let f = 0; f < FRET_COUNT; f++) {
      expect(stringHz(s, f + 1) / stringHz(s, f)).toBeCloseTo(2 ** (1 / 12), 12)
    }
  })

  it('leaves exactly half the string and exactly doubles the rate at fret 12', () => {
    expect(stringLeft(OCTAVE)).toBe(0.5)
    for (const s of [G, C, E, A]) expect(stringHz(s, OCTAVE)).toBeCloseTo(2 * openHz(s), 9)
    expect(fretZ(OCTAVE)).toBeCloseTo(-SCALE_LENGTH / 2, 12)
  })

  it('keeps rate times length the same, and agrees with where the frets are drawn', () => {
    for (let f = 0; f <= FRET_COUNT; f++) {
      expect(stringHz(A, f) * stringLeft(f)).toBeCloseTo(440, 9)
      expect(stringLeft(f)).toBeCloseTo(vibratingLength(f) / SCALE_LENGTH, 12)
    }
    expect(1 - stringLeft(1)).toBeCloseTo(0.056, 3) // the 5.6% in the text
  })

  it('draws the trace in one second at the speed the strings are slowed to', () => {
    expect(TRACE_SECONDS * SLOWER).toBe(1)
  })

  it('finds the fret under a finger, and puts the finger back over the same fret', () => {
    expect(fretAt(-SCALE_LENGTH - 0.01)).toBe(0)
    for (let f = 0; f <= FRET_COUNT; f++) expect(fretAt(fingerZ(f))).toBe(f)
    expect(fretAt(0)).toBe(FRET_COUNT)
  })

  it('starts the swing from the pulled shape', () => {
    let sum = 0
    for (let n = 1; n < 400; n++) sum += pluckMode(n, 0.3) * Math.sin(n * Math.PI * 0.3)
    expect(sum).toBeCloseTo(1, 2)
  })
})

describe('the first line of Songbie', () => {
  it('needs the four open strings and two fingers', () => {
    expect(PLACES).toEqual([{ s: G, f: 0 }, { s: C, f: 0 }, { s: E, f: 0 }, { s: A, f: 0 }, { s: C, f: 2 }, { s: A, f: 3 }])
    expect(OPEN_PLACES).toBe(4)
  })

  it('is 5 3 5 1 6 1 5 5 1 2 3 2 1 2 in C, with every note where it is played', () => {
    const degrees = LINE.map((n) => ({ 60: 1, 62: 2, 64: 3, 67: 5, 69: 6, 72: 1 })[n.midi])
    expect(degrees).toEqual([5, 3, 5, 1, 6, 1, 5, 5, 1, 2, 3, 2, 1, 2])
    LINE.forEach((n) => expect(stringHz(PLACES[n.place].s, PLACES[n.place].f)).toBeCloseTo(440 * 2 ** ((n.midi - 69) / 12), 9))
  })

  it('has a syllable for every note', () => {
    expect(LINE_WORDS.reduce((sum, [, notes]) => sum + notes, 0)).toBe(LINE.length)
    expect(LINE_WORDS.map(([word]) => word).join('')).toBe('长亭外，古道边，芳草碧连天')
  })

  it('plays as an arrangement of its own', () => {
    const arr = lineArrangement()
    expect(arr.events).toHaveLength(14)
    expect(arr.perString.flat()).toHaveLength(14)
    arr.events.forEach((e, i) => i && expect(e.t).toBeGreaterThan(arr.events[i - 1].t))
    expect(arr.duration).toBeGreaterThan(arr.events[13].t)
  })

  it('knows when a note is out of reach', () => {
    expect(easiestPlace(59)).toBeNull() // the B below the C string
    expect(easiestPlace(69)).toEqual({ s: A, f: 0 })
  })
})

// Nobody listens to a test run, so the sound itself is measured: pitch, level and clicks.
describe('what comes out of the speaker', () => {
  const FS = 48000
  const body = bodyImpulse(FS)
  /** Pitch by phase: correlate with the expected frequency in two windows and see how far the phase drifts. */
  const cents = (x: Float32Array, hz: number) => {
    const phase = (t0: number) => {
      let re = 0, im = 0
      const n0 = Math.round(t0 * FS), len = Math.round(0.12 * FS)
      for (let n = 0; n < len; n++) {
        const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * n) / len), a = (2 * Math.PI * hz * (n0 + n)) / FS
        re += x[n0 + n] * w * Math.cos(a)
        im -= x[n0 + n] * w * Math.sin(a)
      }
      return Math.atan2(im, re)
    }
    const dt = 0.05
    let d = phase(0.1 + dt) - phase(0.1)
    d -= 2 * Math.PI * Math.round(d / (2 * Math.PI))
    return 1200 * Math.log2(1 + d / (2 * Math.PI * dt * hz))
  }

  it.each([[G, 0], [C, 0], [E, 0], [A, 0], [A, 5], [A, 12], [C, 12], [A, 15]])('string %i at fret %i is within 3 cents of its note', (s, f) => {
    const note = convolve(renderPluck(FS, [67, 60, 64, 69][s] + f, { seed: 3 + s * 5 + (f % 5) }), body)
    expect(Math.abs(cents(note, stringHz(s, f)))).toBeLessThan(3)
  })

  it('never clips and ends in silence, so no note finishes with a click', () => {
    for (const s of [G, C, E, A]) for (const f of [0, 7, 12, 15]) {
      const note = convolve(renderPluck(FS, [67, 60, 64, 69][s] + f, { seed: 3 + s * 5 + (f % 5) }), body)
      expect(note.reduce((m, v) => Math.max(m, Math.abs(v)), 0)).toBeLessThan(1)
      expect(Math.abs(note[note.length - 1])).toBeLessThan(1e-3)
    }
  })
})
