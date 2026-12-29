import { describe, expect, it } from 'vitest'
import {
  AIR_SLOW,
  DRUM_MM,
  DRUM_SLOW,
  HEIGHT,
  HIGH,
  LENGTH,
  LOW,
  MASS,
  Q,
  RHO,
  SECTIONS,
  SHORTEN,
  SPEED_MM_S,
  TAU,
  airPhase,
  frequency,
  place,
  resonance,
  solve,
  strike,
  umbo,
} from './model'

describe('the air and the drum', () => {
  it('moves compression towards the drum and does not change the period when shortening wavelengths', () => {
    const time = (7 * SHORTEN * AIR_SLOW) / SPEED_MM_S
    expect(airPhase(500, 7, time)).toBeCloseTo(airPhase(500, 0, 0))
    expect(airPhase(500, 7, time + AIR_SLOW / 500)).toBeCloseTo(TAU)
  })
  it('enlarges a picometre to half a millimetre, at a fixed temporal scale', () => {
    expect(DRUM_MM).toBeCloseTo(0.5, 10)
    expect(umbo(500, DRUM_SLOW / 2000)).toBeCloseTo(0.5)
    expect(umbo(1000, DRUM_SLOW / 2000)).toBeCloseTo(0)
    expect(umbo(1000, DRUM_SLOW / 4000)).toBeCloseTo(0.5)
  })
})

describe('human place map', () => {
  it('distinguishes distance from the base from fraction from the apex', () => {
    expect(frequency(0)).toBeCloseTo(20676, -1)
    expect(frequency(LENGTH)).toBeCloseTo(19.848)
    expect(place(1000)).toBeCloseTo(21, 1)
    for (const f of [LOW, 220, 440, 1800, 6400, HIGH]) expect(frequency(place(f))).toBeCloseTo(f, 7)
  })
})

describe('coupled fluid and basilar membrane', () => {
  it('produces a travelling wave with a peak near Greenwood and a pressure-release apex', () => {
    let last = LENGTH
    for (let i = 0; i <= 48; i++) {
      const f = LOW * (HIGH / LOW) ** (i / 48)
      const { peak, peakMM, magnitude, real, imag } = solve(f)
      expect(peakMM).toBeLessThan(last)
      expect(Math.abs(peakMM - place(f))).toBeLessThan(0.14)
      last = peakMM
      expect(magnitude[SECTIONS]).toBe(0)
      expect(magnitude[(peak + SECTIONS) >> 1] / magnitude[peak]).toBeLessThan(0.32)
      // A more negative phase at the next location means a later crest with exp(+iωt).
      let phase = 0
      for (let j = 1; j <= peak; j++) {
        const cross = real[j - 1] * imag[j] - imag[j - 1] * real[j]
        const dot = real[j - 1] * real[j] + imag[j - 1] * imag[j]
        phase += Math.atan2(cross, dot)
      }
      expect(phase).toBeLessThan(-0.75 * TAU)
    }
  })
  it('satisfies the discrete fluid equation when pressure is reconstructed from motion', () => {
    const n = SECTIONS,
      w = 1000 * TAU,
      dx = (0.001 * LENGTH) / n
    const { real, imag } = solve(1000, n)
    const p = Array.from({ length: n + 1 }, (_, j) => {
      const w0 = resonance((LENGTH * j) / n) * TAU
      const a = MASS * (w0 ** 2 - w ** 2),
        b = (MASS * w0 * w) / Q
      return [a * real[j] - b * imag[j], a * imag[j] + b * real[j]]
    })
    expect(p[0][0]).toBeCloseTo(1, 10)
    expect(p[0][1]).toBeCloseTo(0, 10)
    for (let i = 1; i < n; i++)
      for (const axis of [0, 1]) {
        const acceleration = -w * w * [real, imag][axis][i]
        const pressureDiff = p[i + 1][axis] + p[i - 1][axis] - 2 * p[i][axis]
        expect(pressureDiff).toBeCloseTo((2 * RHO * dx ** 2 * acceleration) / HEIGHT, 12)
      }
  })
  it('converges with twice the spatial resolution', () => {
    for (const f of [LOW, 440, 1600, 4000, HIGH]) {
      const coarse = solve(f),
        fine = solve(f, 2 * SECTIONS)
      expect(Math.abs(coarse.peakMM - fine.peakMM)).toBeLessThan(0.07)
      expect(Math.abs(coarse.magnitude[coarse.peak] / fine.magnitude[fine.peak] - 1)).toBeLessThan(0.01)
    }
  })
  it('propagates the attack from the oval window before the steady response builds', () => {
    const note = strike(1000),
      shape = solve(1000)
    note.sample(0)
    const early = note.strength.indexOf(Math.max(...note.strength))
    note.sample(1)
    const later = note.strength.indexOf(Math.max(...note.strength))
    expect(early).toBeLessThan(later)
    expect(later).toBeLessThan(shape.peak)
    note.sample(8)
    expect(note.strength[shape.peak]).toBeCloseTo(1)
    expect(note.displacement[shape.peak]).toBeCloseTo(shape.real[shape.peak] / shape.magnitude[shape.peak])
  })
})
