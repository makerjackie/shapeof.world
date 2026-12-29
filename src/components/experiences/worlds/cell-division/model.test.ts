import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { Round } from './catch'
import { chart } from './chart'
import { chromosomes, metres, shorter } from './genome'
import { Life, type Head } from './life'
import { FULL, Mitosis, ropes } from './mitosis'
import { PER_SECOND } from './sea'
import { body, radiusAt, RADIUS, VOLUME } from './shape'
import { placeOf, roundFor, secondAt, stops } from './theatre'
import { sayAt, stages, starts, story } from './words'

const raw = new Uint8Array(gunzipSync(readFileSync('src/components/experiences/worlds/cell-division/art/life.bin')))
const start = 4 + new DataView(raw.buffer, raw.byteOffset).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(raw.subarray(4, start))) as Head, size = head.beads * 3 * head.frames
const life = new Life(head, raw.subarray(start, start + size), raw.subarray(start + size, start + size * 2), raw.subarray(start + size * 2))
const left = (sides: number[]) => sides.filter(s => s < 0).length
const run = (r: Round, seconds: number, stop: () => boolean) => { for (let t = 0; t < seconds && !stop(); t += 0.1) r.step(0.1) }

describe('the chromosomes', () => {
  it('are 46, with about two metres of thread, some ten thousand times shorter when packed', () => {
    expect(chromosomes).toHaveLength(46); expect(metres).toBeGreaterThan(2); expect(metres).toBeLessThan(2.1); expect(shorter).toBeGreaterThan(9000); expect(shorter).toBeLessThan(13000)
    for (const c of chromosomes) expect(c.waist).toBeLessThan(c.letters)
  })
  it('fill the chart in pairs', () => {
    for (const tall of [false, true]) {
      const two = chart(life.chains, head.beads, life.chains.map((_, i) => i % 2 ? 1 : -1), tall), one = chart(life.chains, head.beads, life.chains.map(() => 0), tall)
      expect(two.labels).toHaveLength(46); expect(two.labels.every(l => l.count === 2)).toBe(true); expect(one.labels).toHaveLength(23); expect([...two.at, ...one.at].every(Number.isFinite)).toBe(true)
    }
  })
})

describe('the cell', () => {
  it('keeps its volume while it splits', () => {
    for (const t of [-100, 200, 400, 700, 3000]) { const b = body(Mitosis.outline(t)), n = 4000, d = b.reach * 2 / n; let v = 0; for (let i = 0; i < n; i++) v += radiusAt(b, -b.reach + (i + 0.5) * d) ** 2 * Math.PI * d; expect(v / VOLUME).toBeCloseTo(1, 1) }
    expect(body(Mitosis.outline(3000)).lobe).toBeLessThan(RADIUS * 0.85); expect(body(Mitosis.outline(3000)).lobe).toBeGreaterThan(RADIUS * 0.75)
  })
  it('waits for the last chromosome, then gives each side 46', () => {
    expect(head.tied).toBeGreaterThan(head.few); expect(head.released - head.tied).toBeGreaterThan(400); expect(life.waiting(head.tied + 5)).toBe(0); expect(life.waiting(-10)).toBe(92)
    const { at } = life.seek(life.final), sides = life.chains.map(c => Math.sign(at[(c.start + c.waist) * 3])); expect(left(sides)).toBe(46); sides.forEach((s, i) => expect(s).toBe(-sides[i ^ 1]))
  })
  it('lets all pairs go within two minutes', () => expect(Math.max(...head.parts) - Math.min(...head.parts)).toBeLessThan(120))
  it('grows ropes about as long as the way to the middle', () => { const reach = ropes.grow / ropes.snap; expect(reach).toBeGreaterThan(3); expect(reach).toBeLessThan(5) })
})

describe('being the rope', () => {
  it('splits evenly once both sides are tied', () => {
    const r = new Round(life, 1, 3), c = r.strays[0]; run(r, 40, () => false); expect(r.phase).toBe('catch')
    r.tie(c * 2, 0); r.tie(c * 2 + 1, 1); run(r, 90, () => r.phase !== 'catch'); expect(r.phase).toBe('set'); run(r, 90, () => r.phase === 'done')
    expect(r.phase).toBe('done'); expect(r.waited).toBeLessThan(r.cell.released - r.begun); expect(left(r.sides())).toBe(46); expect(r.skipped).toBe(false)
  })
  it('loses a rope that nothing pulls against', () => {
    const r = new Round(life, 1, 4), c = r.strays[0]; r.tie(c * 2, 0); r.tie(c * 2 + 1, 0); expect(r.news).toBe('same'); run(r, 60, () => r.news === 'slip'); expect(r.news).toBe('slip'); expect(r.phase).toBe('catch')
  })
  it('never holds more ropes than fit', () => { const m = new Mitosis(5); for (let i = 0; i < 9; i++) m.tie(0, i % 2 as 0 | 1); expect(m.hooks[0].held[0] + m.hooks[0].held[1]).toBeLessThanOrEqual(FULL) })
  it('counts the current division after a detour through the chart or the recording', () => {
    const r = new Round(life, 5, 7)
    expect(roundFor('rope', roundFor('count', r))).toBe(r)
    r.skip(); run(r, 120, () => r.phase === 'done')
    expect(r.phase).toBe('done')
    expect(roundFor('count', r)?.sides()).toEqual(r.sides())
    expect(roundFor('count', roundFor('watch', r))).toBeNull()
    expect(roundFor('count', roundFor('now', r))).toBeNull()
    expect(roundFor('rope', r)).toBeNull()
  })
  it('goes wrong when it does not wait', () => {
    let wrong = 0; for (let seed = 1; seed <= 3; seed++) { const r = new Round(life, 5, seed); run(r, 2, () => false); r.skip(); run(r, 120, () => r.phase === 'done'); const sides = r.sides(); expect(sides).toHaveLength(92); if (sides.some((s, i) => s === sides[i ^ 1])) wrong++ }
    expect(wrong).toBeGreaterThan(1)
  })
})

describe('words and time', () => {
  it('goes to and fro on the slider', () => { for (const at of [0, 0.1, 0.33, 0.6, 0.95, 1]) expect(placeOf(secondAt(at))).toBeCloseTo(at, 5); expect(stops[0][1]).toBe(-1200); expect(life.final).toBeGreaterThanOrEqual(stops.at(-1)![1] - 60) })
  it('has something to say at every moment, stage by stage', () => {
    const at = starts(head); expect(at).toHaveLength(stages.length); at.forEach((t, i) => expect(sayAt(t + 1, head).stage).toBe(i)); expect(new Set(story.map(s => s.title)).size).toBe(story.length)
  })
  it('counts about 3.8 million new cells a second', () => { expect(PER_SECOND / 1e6).toBeGreaterThan(3.7); expect(PER_SECOND / 1e6).toBeLessThan(3.9) })
})
