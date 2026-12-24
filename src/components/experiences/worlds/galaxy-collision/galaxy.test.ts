import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

import catalog from '~/data/worlds/catalog/cosmos/galaxy-collision'
import english from '~/i18n/experience-en-overrides/galaxy-collision.json'
import { crowds, SUN_WIDE } from './crossing'
import { dance, END, STEP, type Dance } from './dance'
import { galaxies } from './galaxies'
import { FUTURES, future, measured } from './odds'
import { LY, motion, seen } from './orbit'
import { greatNight, LAST_NIGHT, meltAt, slideAt, timeAt, torn, wholeAt, youngAt } from './story'
import { oddsWords, openingWords, photos, skyWords, spaceWords, starsWords } from './words'

const hits = (across: number, spread = 0) => { let n = 0; for (let i = 0; i < FUTURES; i++) if (future(across, spread, i).merged !== null) n++; return n }
const gap = (d: Dance, time: number) => { const i = Math.round(time / STEP) * 6, p = d.path; return Math.hypot(p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]) }

describe('Andromeda today', () => {
  const now = motion(seen.andromeda)
  it('is 2.5 million light-years away and comes closer by about 110 km/s', () => {
    expect(now.apart * LY / 1e6).toBeGreaterThan(2.45); expect(now.apart * LY / 1e6).toBeLessThan(2.55)
    // van der Marel et al. (2012): 109.3 ± 4.4 km/s. The motion of the Sun used here is a little newer.
    expect(now.closing).toBeGreaterThan(105); expect(now.closing).toBeLessThan(118)
  })
  it('drifts sideways as slowly as Wu et al. (2026) find in Gaia DR4', () => { expect(Math.abs(now.across - 19.4)).toBeLessThan(7.8) })
  it('is about six full Moons wide', () => { const wide = 2 * galaxies[1].edge / now.apart * 180 / Math.PI / 0.52; expect(wide).toBeGreaterThan(5.5); expect(wide).toBeLessThan(8.5) })
})

describe('the path', () => {
  const usual = dance(19.4)
  it('brings the first pass when the literature does', () => {
    // First pass: 3.87 (−0.32, +0.42) billion years in van der Marel et al. (2012), 5.3 in Wu et al. (2026). Our own N-body run: 4.80.
    const [first] = usual.passes
    expect(first.time).toBeGreaterThan(3.87); expect(first.time).toBeLessThan(5.3); expect(Math.abs(first.time - 4.8)).toBeLessThan(0.03)
    // Closest point: 31.0 (−19.8, +38.0) kpc in 2012, 28.9 kpc in Wu et al. (2026).
    expect(first.apart).toBeGreaterThan(8); expect(first.apart).toBeLessThan(31 + 38)
  })
  it('meets at the speed of the 2012 N-body run when it comes as close', () => {
    // Table and text of van der Marel et al. (2012): 586 km/s at 35 kpc.
    const near = dance(32).passes[0]; expect(Math.abs(near.apart - 35)).toBeLessThan(4); expect(Math.abs(near.speed - 586) / 586).toBeLessThan(0.1)
  })
  it('follows our three N-body runs', () => {
    expect(Math.abs(usual.passes[1].time - 5.6)).toBeLessThan(0.03); expect(Math.abs(gap(usual, 5.17) - 83)).toBeLessThan(10); expect(Math.abs(usual.merged! - 5.9)).toBeLessThan(0.15)
    const wider = dance(40); expect(Math.abs(wider.passes[0].time - 5.07)).toBeLessThan(0.03); expect(Math.abs(gap(wider, 5.85) - 143)).toBeLessThan(12); expect(Math.abs(wider.merged! - 7.15)).toBeLessThan(0.15)
    const widest = dance(55); expect(Math.abs(widest.passes[0].time - 5.43)).toBeLessThan(0.05); expect(Math.abs(gap(widest, 6.95) - 211)).toBeLessThan(12); expect(Math.abs(gap(widest, 8) - 142)).toBeLessThan(20)
  })
  it('merges when it drifts slowly and misses when it drifts fast', () => {
    for (const v of [0, 20, 35, 45, 55]) expect(dance(v).merged, `${v} km/s`).not.toBeNull()
    for (const v of [70, 100, 181]) { const d = dance(v); expect(d.merged).toBeNull(); expect(torn(d)).toBe(false) }
  })
})

describe('a hundred futures', () => {
  it('agrees with the published odds', () => {
    const by = Object.fromEntries(measured.map(m => [m.id, hits(m.across, m.spread)]))
    // Sawala et al. (2025): 54%. Wu et al. (2026): 94.3%. Sawala et al. (2026), 181 km/s: next to none.
    expect(by.gaia).toBeGreaterThan(36); expect(by.gaia).toBeLessThan(62)
    expect(by.slow).toBeGreaterThanOrEqual(88); expect(by.hubble).toBeGreaterThanOrEqual(85); expect(by.fast).toBe(0)
  })
  it('turns from hit to miss near 65 km/s', () => { expect(hits(40)).toBeGreaterThan(75); const even = hits(65); expect(even).toBeGreaterThan(35); expect(even).toBeLessThan(65); expect(hits(100)).toBe(0) })
})

describe('the stars', () => {
  const c = crowds()
  it('pass each other without a single hit', () => { expect(c.hits(1)).toBe(0); expect(c.pairs[0].miss / c.pairs[0].reach).toBeGreaterThan(1e5) })
  it('hit as often as their size says', () => { const ratio = c.hits(1e7) / c.hits(3e6); expect(ratio).toBeGreaterThan(7); expect(ratio).toBeLessThan(18) })
  it('are as far apart as Beijing and Shanghai when the Sun is a ping-pong ball', () => {
    const km = 4.2465 / SUN_WIDE * 0.04 / 1000
    // Beijing to Shanghai about 1070 km, Paris to Rome about 1105 km.
    expect(Math.abs(km - 1090) / 1090).toBeLessThan(0.08)
  })
})

describe('the telling', () => {
  it('goes from slider to time and back', () => {
    for (const d of [dance(19.4), dance(55), dance(120)]) for (const end of [LAST_NIGHT, END]) {
      let last = -1
      for (let s = 0; s <= 1; s += 0.05) { const t = timeAt(d, s, end); expect(t).toBeGreaterThan(last); last = t; expect(slideAt(d, t, end)).toBeCloseTo(s, 3) }
      expect(timeAt(d, 0, end)).toBeCloseTo(0, 5); expect(timeAt(d, 1, end)).toBeCloseTo(end, 5)
    }
  })
  it('stops looking up before the Sun swallows the Earth', () => { expect(LAST_NIGHT).toBeLessThan(7.59 - 0.05) })
  it('shows whole discs first and one glow at the end', () => {
    const d = dance(19.4); expect(wholeAt(d, greatNight(d))).toBe(1); expect(wholeAt(d, d.passes[0].time + 0.1)).toBe(0); expect(meltAt(d, 7)).toBe(1); expect(youngAt(d, 7.4)).toBeLessThan(0.1)
  })
  it('has every line in English', () => {
    const lines = new Set<string>([openingWords.kicker, openingWords.title, openingWords.text]), put = (w: { title: string; text: string }) => { if (w.title) lines.add(w.title); lines.add(w.text) }
    for (const v of [19.4, 55, 60, 120]) { const d = dance(v); for (let t = 0; t <= END; t += 0.02) { if (t <= LAST_NIGHT) put(skyWords(d, t)); put(spaceWords(d, t)) } }
    Object.values(starsWords).forEach(put); photos.forEach(p => { lines.add(p.tab); put(p) }); Object.values(oddsWords).forEach(w => { if (w.tab) lines.add(w.tab); lines.add(w.text) })
    const component = readFileSync(resolve(__dirname, 'GalaxyCollision.tsx'), 'utf8')
    for (const m of component.matchAll(/tx\('([^']+)'\)/g)) lines.add(m[1])
    for (const line of lines) if (/[\u4e00-\u9fff]/.test(line)) expect(english, line).toHaveProperty([line])
  })
  it('names its sources', () => { for (const id of ['2612.10982', '2612.07969', '1205.6865', '0801.4031']) expect(catalog.sources.some(s => s.url.includes(id))).toBe(true) })
})
