import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import english from '~/i18n/experience-en/brain-writing.json'
import { layTalk, layWord, turns } from './ink'
import { ELECTRODES, everyElectrode, imagine, LETTERS, Mind, ORDER, reread, some, type Point } from './mind'
import { diveWords, drawWords, mindPages, regionWords, talkWords, thinkWords, wordWords } from './words'

const mind = new Mind(readFileSync(join(process.cwd(), 'src/components/experiences/worlds/brain-writing/art/decoder.bin')))
const box = (points: Point[]) => { const x = points.map(p => p[0]), y = points.map(p => p[1]); return [Math.max(...x) - Math.min(...x), Math.max(...y) - Math.min(...y)] }
/** The same luck every time. */
const luck = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32 }
/** How well two pens agree about where to go. */
const agree = (a: ArrayLike<number>, b: ArrayLike<number>) => { let ab = 0, aa = 0, bb = 0; for (let i = 0; i < a.length; i++) { ab += a[i] * b[i]; aa += a[i] ** 2; bb += b[i] ** 2 } return ab / Math.sqrt(aa * bb) }

describe('letters out of the recording', () => {
  it('has a path for every letter, one unit big', () => {
    for (const name of LETTERS) { const { points } = mind.whole(name), [w, h] = box(points); expect(points.length, name).toBeGreaterThan(40); expect(Math.max(w, h), name).toBeCloseTo(1, 5) }
  })

  it('draws the shapes one would expect', () => {
    const [lw, lh] = box(mind.whole('l').points), [mw, mh] = box(mind.whole('m').points)
    expect(lh).toBeGreaterThan(lw * 2); expect(mw).toBeGreaterThan(mh * 0.8)
    // The pen goes round once for an o. Where it ends up is not exactly where it began: small errors in speed add up.
    const o = mind.whole('o').points; let turn = 0, last: number | null = null; for (let i = 6; i < o.length - 6; i += 3) { const a = Math.atan2(o[i + 3][1] - o[i][1], o[i + 3][0] - o[i][0]); if (last !== null) turn += Math.atan2(Math.sin(a - last), Math.cos(a - last)); last = a }
    expect(Math.abs(turn)).toBeGreaterThan(4.7); expect(Math.abs(turn)).toBeLessThan(8)
  })

  it('reads a letter with a method that never met it', () => {
    const all = everyElectrode(), m = mind.reader('m', all), rest = mind.reader(null, all); expect(agree(m.w, rest.w)).toBeLessThan(0.9999); expect(agree(m.w, rest.w)).toBeGreaterThan(0.9)
  })

  it('gives electrodes that are off no say', () => {
    const on = some(20), { w } = mind.reader('a', on); for (let e = 0; e < ELECTRODES; e++) if (!on[e]) expect(Math.abs(w[e * 2]) + Math.abs(w[e * 2 + 1])).toBe(0)
  })

  it('switches electrodes off one by one, always in the same order', () => {
    expect(new Set(ORDER).size).toBe(ELECTRODES); const few = some(30), more = some(31); expect(few.reduce((a, b) => a + b, 0)).toBe(30); expect(few.every((o, e) => !o || more[e])).toBe(true)
  })
})

it('finds where the pen turns back on itself, and only there', () => {
  const far = (P: Point[]) => P.reduce<number[]>((s, p, i) => [...s, i ? s[i - 1] + Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) : 0], []), spike: Point[] = Array.from({ length: 41 }, (_, i) => [0.01 * i, i < 20 ? i * 0.05 : (40 - i) * 0.05]), ring: Point[] = Array.from({ length: 60 }, (_, i) => [Math.cos(i / 9.5) / 2, Math.sin(i / 9.5) / 2])
  expect(turns(spike, far(spike), 0.1)).toEqual([20]); expect(turns(ring, far(ring), 0.05)).toEqual([])
})

describe('the visitor writes', () => {
  const n = 150, speed = new Float32Array(n * 2); for (let t = 0; t < n; t++) { speed[t * 2] = 1.35 * Math.cos(t / 14); speed[t * 2 + 1] = 1.35 * Math.sin(t / 11) }
  const back = (takes: number, electrodes: number) => { const chance = luck(7); return agree(reread(mind, Array.from({ length: takes }, () => imagine(mind, speed, chance)), some(electrodes)), speed) }

  it('gets the line back from made-up firing', () => expect(back(27, ELECTRODES)).toBeGreaterThan(0.85))
  it('does worse with fewer electrodes', () => expect(back(1, 8)).toBeLessThan(back(1, ELECTRODES) - 0.15))
  it('makes up about as much firing as the recording has', () => {
    const made = imagine(mind, speed, luck(3)); let sum = 0; for (const k of made) sum += k; const real = mind.rate.reduce((a, b) => a + b, 0) * n; expect(sum / real).toBeGreaterThan(0.7); expect(sum / real).toBeLessThan(1.5)
  })
})

describe('the answer', () => {
  it('finishes each letter when the computer recognised it, slips and all', () => {
    const said: [number, string][] = [[1, 'b'], [1.5, 'e'], [2, '>'], [3, 'i'], [3.4, 't'], [4, '>'], [5, 'w'], [5.5, 'i'], [6, 'l']], { strokes, width } = layTalk(said, name => mind.whole(name), 6)
    expect(strokes).toHaveLength(7); expect(strokes.map(s => s.at[s.at.length - 1])).toEqual([1, 1.5, 3, 3.4, 5, 5.5, 6]); expect(width).toBeGreaterThan(1)
    for (let i = 1; i < strokes.length; i++) expect(strokes[i].at[0]).toBeGreaterThanOrEqual(strokes[i - 1].at[strokes[i - 1].at.length - 1])
  })

  it('stands letters next to each other', () => {
    const { strokes } = layWord([...'hello'].map(c => mind.whole(c)), 'hello'), ends = strokes.map(s => [Math.min(...s.points.map(p => p[0])), Math.max(...s.points.map(p => p[0]))]); for (let i = 1; i < ends.length; i++) expect(ends[i][0]).toBeGreaterThan(ends[i - 1][1])
  })
})

it('has English for everything it says', () => {
  const say = [thinkWords, ...mindPages, ...[1, 4, 20, 27].flatMap(r => [5, 40, 192].flatMap(h => [wordWords(r, h, true), wordWords(r, h, false), drawWords('done', r, h)])), drawWords('empty', 27, 192), ...[0, 0.3, 0.6, 1].flatMap(d => [diveWords(d, true), diveWords(d, false)]), ...[0, 15, 31].map(t => talkWords(t, 31.7))].flatMap(w => [w.title, w.text]).concat(Object.values(regionWords)), known = english as Record<string, string>
  for (const line of say) expect(known[line], line).toBeTruthy()
})
