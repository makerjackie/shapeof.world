import { describe, expect, it } from 'vitest'
import { LENGTH, SECTIONS, place, solve } from './model'
import { CENTRE, remaining } from './hearing'
import { ROW } from './spiral'
import { CHORD, Waves } from './wave'

const fixture = () => {
  const data = new Float32Array(ROW * 4)
  const field = new Waves(data)
  const displacement = (j: number) => data[3 * ROW + 4 * j]
  const strength = (j: number) => data[3 * ROW + 4 * j + 1]
  const shadow = (j: number) => data[3 * ROW + 4 * j + 2]
  return { field, displacement, strength, shadow }
}

describe('the displacement field sent to WebGL', () => {
  it('superposes the three complex responses and lights three separate places', () => {
    const { field, displacement, strength } = fixture()
    field.excite(CHORD, true, false, 800)
    field.advance(0.08)
    const notes = CHORD.map((f) => solve(f))
    const peaks: number[] = []
    for (let j = 0; j < SECTIONS; j++) {
      let y = 0
      for (const { hz, real, imag, peak, magnitude } of notes) {
        const phase = (2 * Math.PI * hz * 0.08) / 800
        y += (real[j] * Math.cos(phase) - imag[j] * Math.sin(phase)) / magnitude[peak]
      }
      expect(displacement(j)).toBeCloseTo(y, 5)
      if (strength(j) > 0.98 && strength(j - 1) <= 0.98) peaks.push((LENGTH * j) / SECTIONS)
    }
    expect(peaks).toHaveLength(3)
    for (const [i, hz] of [...CHORD].reverse().entries()) expect(Math.abs(peaks[i] - place(hz))).toBeLessThan(0.65)
  })

  it('keeps phase advancing through tiny pitch changes, even when the pointer moves every frame', () => {
    const { field, displacement } = fixture()
    for (let i = 0; i < 15; i++) {
      field.excite([1000 + i], true, false)
      field.advance(1 / 60)
    }
    const { imag, peak, magnitude } = solve(1014)
    expect(displacement(peak)).toBeCloseTo(-imag[peak] / magnitude[peak], 5)
  })

  it('dims the damaged places and scales motion by the filter even without an audio device', () => {
    const { field, displacement, strength, shadow } = fixture()
    field.excite([370, CENTRE], true, true, 800)
    field.advance(0)
    const low = solve(370).peak,
      high = solve(CENTRE).peak
    const previous = [low, high].map((j) => ({ j, level: strength(j), shift: displacement(j) }))
    field.filter(1, 44100)
    field.advance(0)
    for (const { j, level, shift } of previous) {
      const gain = remaining((j * LENGTH) / SECTIONS, 1, 44100)
      expect(strength(j)).toBeCloseTo(level * gain, 5)
      expect(displacement(j)).toBeCloseTo(shift * gain, 5)
      expect(shadow(j)).toBeCloseTo(1 - gain, 5)
    }
    expect(strength(low)).toBeGreaterThan(0.94)
    expect(strength(high)).toBeLessThan(0.03)
    field.excite([], true, true)
    field.advance(0)
    expect(shadow(high)).toBeGreaterThan(0.97)
    field.filter(0)
    expect(shadow(high)).toBe(0)
  })

  it('jumps to a readable steady solution under reduced motion and releases the last note', () => {
    const { field, strength, displacement } = fixture()
    const { peak } = solve(220)
    field.excite([220], false, true)
    field.advance(0)
    expect(strength(peak)).toBeCloseTo(1)
    field.excite([], false, false)
    field.advance(0.09)
    expect(strength(peak)).toBeCloseTo(0.5)
    expect(field.moving).toBe(true)
    field.advance(0.1)
    expect(strength(peak)).toBe(0)
    expect(displacement(peak)).toBe(0)
    expect(field.moving).toBe(false)
  })
})
