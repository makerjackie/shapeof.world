import { describe, expect, it } from 'vitest'
import { ringStart } from './grow'
import { buildAt, chance, decodeSky, encodeSky, Life, LIFE, settle, SKY_CODE, SPAN, weatherAt, type Sky } from './life'
import { BOND, gives, hands, Net, placeOf, type Site } from './net'
import { HERO } from './samples'
import { kindOf, kindWords } from './words'

const steady = (temp: number, wet: number): Sky => Array.from({ length: LIFE }, () => ({ temp, wet }))
const grow = (sky: Sky, radius = 110) => { const l = new Life(sky, radius); while (l.age < LIFE) l.tick(); return l }
/** Share of the hexagon around the crystal that is ice. */
function filled(l: Life) { const c = l.crystal; let ice = 0, all = 0; for (let r = 1; r <= c.tip; r++) for (let k = ringStart(r); k < ringStart(r + 1); k++) { all++; if (c.born[k] <= LIFE) ice++ } return ice / all }

describe('the weather a crystal remembers', () => {
  it('fits into a link and comes back unchanged', () => {
    for (const seed of [1, 7, 99]) { const sky = chance(seed, -14, 5), code = encodeSky(sky); expect(code).toMatch(SKY_CODE); expect(code.length).toBe(LIFE * 2); expect(encodeSky(decodeSky(code))).toBe(code); expect(decodeSky(code)[4].temp).toBe(settle(sky[4]).temp) }
    expect(HERO).toMatch(SKY_CODE)
  })
  it('turns away broken links', () => { for (const bad of ['', 'a', 'abc', '<b>', 'aa'.repeat(31)]) expect(SKY_CODE.test(bad)).toBe(false) })
  it('keeps the last weather when the sky is short', () => expect(weatherAt([{ temp: -5, wet: 1 }], 20)).toEqual({ temp: -5, wet: 1 }))
})

describe('growing', () => {
  it('gives the same crystal for the same weather', () => {
    const [a, b] = [grow(chance(3, -14.6, 3)), grow(chance(3, -14.6, 3))]; expect(a.crystal.tip).toBe(b.crystal.tip); expect(a.crystal.ice).toEqual(b.crystal.ice); expect(a.builds).toEqual(b.builds)
  })
  it('gives another crystal for other weather', () => { expect(grow(chance(3, -14.6, 3)).crystal.ice).not.toEqual(grow(chance(4, -14.6, 3)).crystal.ice) })
  it('follows the map: plates at -2, needles at -5, stars at -15', () => {
    const plate = grow(steady(-2, 0.4)), needle = grow(steady(-5, 0.9)), star = grow(steady(-15, 0.6)), end = (l: Life) => buildAt(l.builds, LIFE)
    expect(filled(plate)).toBeGreaterThan(0.85); expect(end(plate).long * 2).toBeLessThan(end(plate).tip)
    expect(end(needle).long).toBeGreaterThan(end(needle).stout * 5)
    expect(filled(star)).toBeLessThan(0.6); expect(end(star).tip).toBeGreaterThan(end(plate).tip); expect(end(star).long).toBeLessThan(2)
    expect(end(star).tip).toBeLessThanOrEqual(SPAN)
  })
  it('has words for every kind of weather on the map', () => { for (let t = 0; t <= 30; t += 0.5) for (const wet of [0, 0.5, 1]) expect(kindWords[kindOf({ temp: -t, wet })]).toBeDefined() })
})

describe('molecules of ordinary ice', () => {
  const sites: Site[] = []; for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) for (let n = 0; n < 3; n++) for (const b of [0, 1] as const) sites.push({ i, j, n, b })
  const minus = (a: readonly number[], b: readonly number[]) => a.map((v, k) => v - b[k]), size = (a: number[]) => Math.hypot(...a)
  it('hold four others, 2.76 Å away, 109.5 degrees apart', () => {
    for (const s of sites) {
      const arms = hands(s).map(h => minus(placeOf(h), placeOf(s))); expect(arms).toHaveLength(4)
      for (const a of arms) expect(size(a)).toBeCloseTo(BOND, 6)
      for (let p = 0; p < 4; p++) for (let q = 0; q < p; q++) expect((Math.acos(arms[p].reduce((v, x, k) => v + x * arms[q][k], 0) / BOND ** 2) * 180) / Math.PI).toBeCloseTo(109.47, 1)
    }
  })
  it('are each held back by the one they hold', () => { for (const s of sites) for (const h of hands(s)) expect(hands(h)).toContainEqual(s) })
  it('give two hydrogens each, and every bond carries exactly one', () => {
    for (const s of sites) { expect(gives(s).filter(Boolean)).toHaveLength(2); hands(s).forEach((h, k) => expect(Number(gives(s)[k]) + Number(gives(h)[hands(h).findIndex(x => JSON.stringify(x) === JSON.stringify(s))])).toBe(1)) }
  })
  it('stay a hexagon wherever they are thrown', () => {
    const net = new Net(3.6, 2, true), before = net.sites.length; for (let k = 0; k < 500; k++) { net.time += 0.1; net.throwAt(40 * Math.cos(k * 0.7), 40 * Math.sin(k * 0.7)) }
    expect(net.sites.length).toBe(before + 500); expect(new Set(net.sites.map(s => JSON.stringify(s))).size).toBe(net.sites.length)
    // Of the smallest hexagon around it, most is filled; a random heap would leave much more empty.
    const edge = Math.max(...net.sites.map(s => { const t = (s.b - 2) / 3, u = s.i + t, v = s.j + t; return Math.max(Math.abs(u), Math.abs(v), Math.abs(u + v)) })); expect(net.sites.length / (2 * 2 * 3 * edge * edge)).toBeGreaterThan(0.62); net.dispose()
  })
})
