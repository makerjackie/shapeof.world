import { describe, expect, it } from 'vitest'
import { CELLS, Fault, magnitude, YEARS } from './fault'
import { across, TOWN_MAX, TOWN_MIN } from './theatre'
import { Table } from './towers'
import { ALERT, arrival, BLIND, energy, FAINT, intensity, motion, peakSpeed, VP, VS, warning } from './waves'
import * as words from './words'

const dice = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }

describe('the race', () => {
  it('has a blind zone of about 20 km, and the city can be dragged into it and far out of it', () => {
    expect(BLIND).toBeGreaterThan(19); expect(BLIND).toBeLessThan(23); expect(warning(BLIND)).toBeCloseTo(0, 6)
    expect(warning(across(TOWN_MIN))).toBeLessThan(0); expect(warning(across(TOWN_MAX))).toBeGreaterThan(15)
  })
  it('keeps the order: fast wave, then slow wave, with a longer gap farther away', () => {
    let gap = 0; for (const d of [0, 20, 60, 90]) { const g = arrival(d, VS) - arrival(d, VP); expect(g).toBeGreaterThan(gap); gap = g }
    expect(arrival(60, VP)).toBeCloseTo(Math.hypot(60, 11) / 5.8, 6)
  })
  it('stays still until the fast wave comes, is nudged by it and shaken by the slow one', () => {
    const d = 64, top = (from: number, to: number) => { let m = 0; for (let t = from; t < to; t += 0.02) m = Math.max(m, Math.abs(motion(d, d, t).speed)); return m }
    expect(top(0, arrival(d, VP))).toBe(0); const soft = top(arrival(d, VP), arrival(d, VS)), hard = top(arrival(d, VS), arrival(d, VS) + 20)
    expect(soft).toBeGreaterThan(0); expect(hard).toBeGreaterThan(soft * 3); expect(hard / peakSpeed(d)).toBeGreaterThan(0.85); expect(hard / peakSpeed(d)).toBeLessThan(1.2); expect(FAINT).toBeCloseTo(0.194, 2)
  })
  it('shakes less with distance, by believable amounts', () => {
    expect(peakSpeed(10)).toBeGreaterThan(peakSpeed(30)); expect(peakSpeed(30)).toBeGreaterThan(peakSpeed(90)); expect(peakSpeed(10)).toBeGreaterThan(15); expect(peakSpeed(10)).toBeLessThan(60)
    expect(intensity(peakSpeed(64))).toBeGreaterThan(5); expect(intensity(peakSpeed(64))).toBeLessThan(7); expect(ALERT).toBe(7)
  })
})

describe('the fault', () => {
  it('breaks at uneven times, with big and small breaks', () => {
    const fault = new Fault(dice(7)), waits: number[] = []; let since = 0, small = 0
    for (let n = 0; n < 4000 && waits.length < 30; n++) { let left = 0.02; while (left > 1e-7) { const o = fault.push(left); since += left - o.left; left = o.left; if (!o.broke) break; expect(o.broke.size).toBeGreaterThan(0); expect(o.broke.size).toBeLessThanOrEqual(CELLS); if (o.broke.magnitude >= 6) { waits.push(since * YEARS); since = 0; expect(o.broke.magnitude).toBeLessThan(7.8) } else small++ } }
    expect(waits.length).toBe(30); expect(small).toBeGreaterThan(30); expect(Math.max(...waits)).toBeGreaterThan(Math.min(...waits) * 3)
  })
  it('gives a magnitude 7 when the whole wall slips a metre and a half', () => { expect(magnitude(CELLS, 1.5)).toBeGreaterThan(6.9); expect(magnitude(CELLS, 1.5)).toBeLessThan(7.3) })
})

describe('the buildings', () => {
  const worst = (period: number, set: (t: Table) => void = () => {}) => { const t = new Table(); t.period = period; set(t); for (let i = 0; i < 60 * 40; i++) t.step(1 / 60); return t.peak }
  it('fast shaking picks on the low one, slow shaking on the tall one', () => {
    const [quick, middle, slow] = [worst(0.4), worst(1), worst(2.4)]
    expect(quick[0]).toBeGreaterThan(Math.max(quick[1], quick[2])); expect(middle[1]).toBeGreaterThan(Math.max(middle[0], middle[2])); expect(slow[2]).toBeGreaterThan(Math.max(slow[0], slow[1]))
  })
  it('the ball calms the tall one and the pads the low one', () => {
    expect(worst(2.4, t => { t.towers[2].hasBall = true })[2]).toBeLessThan(worst(2.4)[2] * 0.65); expect(worst(0.4, t => { t.towers[0].hasPads = true })[0]).toBeLessThan(worst(0.4)[0] * 0.1)
  })
  it('survives a wild hand', () => { const t = new Table(); for (let i = 0; i < 3000; i++) { t.hold = Math.sin(i * i) * 0.7; t.step(1 / 60) } for (const w of t.towers) expect(w.x.every(Number.isFinite)).toBe(true) })
})

describe('sizes and words', () => {
  it('a step of one is 32 times the energy', () => { expect(energy(7, 8)).toBeCloseTo(31.6, 1); expect(Math.round(energy(7, 9.5))).toBe(5623); expect(Math.round(energy(7, 9.1))).toBe(1413); expect(Math.round(energy(7, 7.9))).toBe(22) })
  it('sends people only to https pages, and never repeats itself', () => {
    const pages = [...words.dutyPages, ...words.foretellPages, ...words.howPages]; for (const p of pages) if (p.url) { expect(p.url).toMatch(/^https:\/\//); expect(p.source).toBeTruthy() }
    expect(new Set(pages.map(p => p.text)).size).toBe(pages.length)
  })
})
