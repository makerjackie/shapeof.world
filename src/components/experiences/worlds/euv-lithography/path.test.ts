import { describe, expect, it } from 'vitest'
import { bounces, left, perMirror } from './model'
import { bounced, entry, incidence, stops, wayLength } from './path'
import { createGleam } from './studio'

describe('the way of the light', () => {
  it('bounces as often as the sum says', () => { expect(stops.length - 3).toBe(bounces); expect(bounced(1)).toBe(0); expect(bounced(2)).toBe(1); expect(bounced(stops.length - 1)).toBe(bounces) })
  it('meets the mask at 6° and every other mirror steeply enough', () => {
    expect(incidence(stops.findIndex(s => s.id === 'mask'))).toBeCloseTo(6, 0)
    stops.forEach((s, i) => { if (i > 1 && i < stops.length - 1) expect(incidence(i), s.id + i).toBeLessThan(40) })
  })
  it('is drawn three tenths dimmer after every mirror', () => {
    const gleam = createGleam(), power = () => gleam.uWide.value.map(w => w.z); gleam.set(stops.length - 1, 1)
    expect(power()[entry]).toBe(1); for (let i = entry + 1; i < stops.length - 1; i++) expect(power()[i]! / power()[i - 1]!).toBeCloseTo(perMirror, 6)
    expect(power().at(-1)).toBeCloseTo(left(bounces), 6); gleam.set(3, 1); expect(power().slice(3).every(p => p === 0)).toBe(true)
  })
  it('is some thirteen metres long', () => { expect(wayLength).toBeGreaterThan(12); expect(wayLength).toBeLessThan(15) })
})
