import { describe, expect, it } from 'vitest'

import { encodeShareState } from '~/lib/share-state'
import { battlements, closeUp, height, overshoot, penAt, putTogether, takeApart, wave, type Point } from './circles'
import { CRANE, CRANE_AT, CRANE_EYE, CRANE_PAINT } from './crane'
import { CAT, doodle, PIECE, PIECES, unpack } from './doodle'
import { ANCHORAGE, tide } from './tide'
import { circlesOf, share, TONES } from './tones'

const TAU = Math.PI * 2, far = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])
/** A closed line with a sharp corner, a curl and a flat side. */
const line: Point[] = Array.from({ length: 256 }, (_, i) => { const t = i / 256; return [0.5 * Math.cos(TAU * t) + 0.1 * Math.abs(t - 0.4), 0.3 * Math.sin(TAU * t) + 0.12 * Math.cos(5 * TAU * t)] })
/** How far, at most, the line of the first `n` circles strays from the line itself. */
const strays = (points: readonly Point[], n: number) => { const c = takeApart(points); return Math.max(...points.map((p, i) => far(p, penAt(c, i / points.length, j => (j < n ? 1 : 0))))) }

describe('taking a line apart into circles', () => {
  it('gives the line back exactly when every circle is used', () => {
    expect(takeApart(line).circles).toHaveLength(255); expect(strays(line, 255)).toBeLessThan(1e-9)
  })
  it('gets closer with more circles, the largest first', () => {
    const c = takeApart(line).circles, off = [1, 3, 10, 60].map(n => strays(line, n)); c.slice(1).forEach((q, i) => expect(q.r).toBeLessThanOrEqual(c[i].r)); expect(off).toEqual([...off].sort((a, b) => b - a)); expect(off[3]).toBeLessThan(0.01)
  })
  it('draws the same line in one go and point by point', () => {
    const c = takeApart(line), some = (i: number) => (i < 20 ? 1 : 0), all = putTogether(c, some, new Float32Array(1026), 512)
    for (const i of [0, 77, 300, 512]) expect(far([all[i * 2], all[i * 2 + 1]], penAt(c, i / 512, some))).toBeLessThan(1e-6)
  })
  it('turns every wheel at a whole number of rounds, so the pen comes home', () => { const c = takeApart(line); expect(c.circles.every(q => Number.isInteger(q.k) && q.k !== 0)).toBe(true); expect(far(penAt(c, 0), penAt(c, 1))).toBeLessThan(1e-9) })
})

describe('the crane', () => {
  const circles = Array.from({ length: CRANE.length / 3 }, (_, i) => Math.hypot(CRANE[i * 3 + 1], CRANE[i * 3 + 2]))
  it('has the circles the page speaks of, each speed once, largest first', () => {
    expect(circles.length).toBeGreaterThanOrEqual(200); expect(new Set(circles.map((_, i) => CRANE[i * 3])).size).toBe(circles.length); circles.slice(1, 200).forEach((r, i) => expect(r).toBeLessThanOrEqual(circles[i] + 2)); expect(CRANE_AT).toHaveLength(2)
  })
  it('keeps its paint on the line', () => { for (const { run } of CRANE_PAINT) for (const [a, b] of run) { expect(b).toBeGreaterThan(a); expect(a).toBeGreaterThanOrEqual(0); expect(b).toBeLessThanOrEqual(1.01) } expect(CRANE_EYE.at).toHaveLength(4) })
})

describe('a drawing in a link', () => {
  const scribble: Point[] = Array.from({ length: 900 }, (_, i) => { const t = i / 900; return [-1.1 + 2.2 * t + 0.09 * Math.sin(47 * t), 0.8 * Math.sin(61 * t) * Math.cos(13 * t)] })
  it('fits, however wild it is, and opens as the same drawing', () => {
    for (const stroke of [CAT, scribble]) {
      const d = doodle(stroke)!; expect(d.code.length).toBeLessThanOrEqual(PIECES * PIECE)
      const pieces = d.code.match(new RegExp(`.{1,${PIECE}}`, 'g'))!, packed = encodeShareState({ mode: 'draw', back: d.back, n: 99, ...Object.fromEntries(pieces.map((p, i) => [`d${i}`, p])) }); expect(packed.length).toBeLessThanOrEqual(600); for (const p of pieces) expect(packed).toContain(p)
      expect(unpack(pieces.join(''), d.back)!.chain).toEqual(d.chain)
    }
  })
  it('stays close to what the finger drew', () => {
    const d = doodle(CAT)!, drawn = closeUp(CAT)!; expect(d.back).toBe(false); expect(Math.max(...drawn.points.map((p, i) => far(p, penAt(d.chain, i / 1024))))).toBeLessThan(0.03)
  })
  it('walks an open line back the way it came', () => { const d = doodle(scribble)!; expect(d.back).toBe(true); for (const t of [0.1, 0.23, 0.4]) expect(far(penAt(d.chain, t), penAt(d.chain, 1 - t))).toBeLessThan(1e-6) })
  it('refuses broken links and dots', () => { for (const code of ['', 'AAAAA', 'A'.repeat(16), '!'.repeat(20), 'A'.repeat(20), 'A'.repeat(485)]) expect(unpack(code, false)).toBeNull(); expect(doodle([[0, 0], [0.001, 0], [0.002, 0]])).toBeNull(); expect(doodle([])).toBeNull() })
})

describe('waves made of circles', () => {
  it('overshoots a jump by about 9%, and never by less', () => {
    expect(overshoot(1)).toBeCloseTo(0.1366, 3); for (const n of [5, 12, 60, 400]) { expect(overshoot(n)).toBeGreaterThan(0.0894); expect(overshoot(n)).toBeLessThan(0.0915) }
    const c = battlements(60, 0.5), top = Math.max(...Array.from({ length: 4000 }, (_, i) => height(c, i / 8000))); expect(top - 0.5).toBeCloseTo(overshoot(60), 3)
  })
  it('gives the same heights in one sweep and one by one', () => { const c = circlesOf('violin', 0.4), out = wave(c, () => 1, 0.2, 2.2, 500, new Float32Array(1002)); for (const i of [0, 123, 500]) expect(out[i * 2 + 1]).toBeCloseTo(height(c, 0.2 + (2 * i) / 500), 5) })
  it('counts the strong circles of flute and violin as the notes do', () => { const strong = (a: readonly number[]) => a.filter(v => v > 0.03).length; expect(strong(TONES.flute)).toBe(6); expect(strong(TONES.violin)).toBe(11); expect(share('flute', 3)).toBeGreaterThan(0.95); expect(share('violin', 3)).toBeLessThan(0.7); expect(share('violin', 16)).toBeCloseTo(1, 9) })
  it('agrees with the tide NOAA predicts for Anchorage', () => {
    // Metres above mean sea level, hours after midnight UTC on 24 December 2026 (NOAA CO-OPS, station 9455920).
    const noaa: [number, number][] = [[0, 1.157], [3, 4.7], [9, -3.964], [19, 1.107], [57, -1.534], [76, 3.385], [114, 3.257], [133, -3.757], [171, -3.3], [190, 3.806], [228, 2.461], [247, -4.354]]
    const c = tide(Date.UTC(2026, 11, 24)); expect(c).toHaveLength(28); expect(ANCHORAGE).toHaveLength(28); expect(c.slice(0, 2).map(q => q.name)).toEqual(['M2', 'S2']); expect(24 / c[0].w).toBeCloseTo(12.42, 2)
    for (const [hour, metres] of noaa) expect(Math.abs(height(c, hour / 24) - metres)).toBeLessThan(0.8)
    expect(Math.sqrt(noaa.reduce((s, [h, m]) => s + (height(c, h / 24) - m) ** 2, 0) / noaa.length)).toBeLessThan(0.35)
  })
})
