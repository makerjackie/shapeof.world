import { describe, expect, it } from 'vitest'
import { bending, closest, EDGE, FAR, rowAt, seenTable, TURNS } from './bend'
import { drawn, stand } from './flight'
import { AU, bright, coast, DAY, EVEN, firstBack, holds, holeRadius, lost, Orbit, PEAK, SUN_KM, SUNLIGHT, tearRadius, UNIT, wayOf } from './orbit'
import { ANGLES, inside, outline, Tracers, type Env, type V3 } from './tide'
import { heavyWords, M87, MILKY, tearWords, throwWords } from './words'

const env = (far: number, more: Partial<Env> = {}): Env => ({ hole: [far, 0, 0], pull: 3, rs: 0.1, mass: 1, body: 1, axis: [0, 0, 1], spin: 0, core: 6, ...more })

describe('numbers on the page', () => {
  it('match the papers', () => {
    expect(holeRadius(1e6) * SUN_KM).toBeCloseTo(2.953e6, -4); expect(tearRadius(1e6)).toBeCloseTo(100, 6); expect((100 * SUN_KM) / AU).toBeCloseTo(0.465, 3)
    expect(EVEN).toBeGreaterThan(1.05e8); expect(EVEN).toBeLessThan(1.2e8); expect(firstBack(1e6)).toBeCloseTo(41, 0); expect(UNIT / 60).toBeCloseTo(26.55, 1); expect((PEAK / SUNLIGHT) / 1e9).toBeCloseTo(9.4, 1)
  })
  it('say what the star loses', () => { expect(lost(0.5)).toBe(0); expect(lost(1.85)).toBe(1); expect(lost(1)).toBeCloseTo(0.081, 2); for (let b = 0.61; b < 1.9; b += 0.02) expect(lost(b + 0.02)).toBeGreaterThanOrEqual(lost(b)) })
  it('follow the light of AT2019qiz', () => { expect(bright(-31)).toBe(0); expect(bright(0)).toBe(PEAK); expect(bright(100) / PEAK).toBeCloseTo((130.6 / 30.6) ** -2.54, 6) })
})
describe('falling past the hole', () => {
  it('passes where it was aimed, and falls in below two radii', () => {
    const rs = holeRadius(1e6); for (const near of [30, 54, 100, 140, 175]) { const way = wayOf(1e6, rs, stand(near), near, 330); expect(way.falls).toBe(false); expect(Math.abs(way.closest / near - 1)).toBeLessThan(0.02) }
    expect(wayOf(1e6, rs, [-132, 0, 2], 5, 330).falls).toBe(true)
  })
  it('comes back after one round', () => {
    // Half of the debris is bound; the most tightly bound piece returns after 41 days.
    const p: V3 = [100, 0, 0], v: V3 = [0, 0, Math.sqrt(2 * (1e6 / 100 - 100))]; coast(p, v, 1e6, firstBack(1e6) * DAY); expect(p[0]).toBeCloseTo(100, 0); expect(Math.abs(p[2])).toBeLessThan(2)
    const o = new Orbit(1e6, 0.0001).launch([-200, 0, 50], 60), q: V3 = [...o.p], w: V3 = [...o.v]; o.step(1.5); coast(q, w, 1e6, 1.5); for (let i = 0; i < 3; i++) expect(Math.abs(q[i] - o.p[i])).toBeLessThan(0.3)
  })
  it('keeps hole and tearing line in their true ratio', () => {
    for (let k = 4; k <= 10; k += 0.25) { const d = drawn(10 ** k); expect(d.rs / d.line).toBeCloseTo(holeRadius(10 ** k) / tearRadius(10 ** k), 6); expect(d.swallowed).toBe(d.rs >= d.line); expect(d.swallowed ? d.near < 2 * d.rs : d.near > 2 * d.rs).toBe(true) }
  })
})
describe('light', () => {
  it('bends as it should', () => {
    // Far out: 2 rs / b. Close in it grows without end at 2.6 radii.
    expect(EDGE).toBeCloseTo(2.598, 3); expect(bending(2000) * 1000).toBeCloseTo(1, 1); expect(bending(EDGE * 1.0001)).toBeGreaterThan(6); expect(closest(EDGE * 1.000001)).toBeCloseTo(2 / 3, 2)
  })
  it('puts far specks where they are', () => { const table = seenTable(), side = Math.round((TURNS - 1) / 4), r = 1 / rowAt(0); expect(r).toBeCloseTo(FAR, 6); expect(table[side]).toBeGreaterThan(1); expect(table[side]).toBeLessThan(1.05); for (const v of table) expect(Number.isFinite(v)).toBe(true) })
})
describe('the star', () => {
  const loss = (far: number) => { const t = new Tracers(), e = env(far); for (let k = 0; k < 500; k++) { t.step(e, 0.01); if (k % 5 === 0) Object.assign(e, t.left(e.core)) } return 1 - e.mass }
  it('is safe far away and lost close by', () => { expect(loss(6)).toBeLessThan(0.02); expect(loss(1.5)).toBeGreaterThan(0.5) })
  it('knows how much mass lies inside', () => { for (const m of [0.1, 0.5, 0.9]) expect(inside(holds(m, 6), 6) / inside(1, 6)).toBeCloseTo(m, 4) })
  it('has a smooth outline that never reaches into the hole', () => {
    const out = new Float32Array(ANGLES); outline(out, env(50)); for (const r of out) expect(r).toBeCloseTo(1, 1)
    for (const far of [3, 2.4, 2, 1.6, 1.2, 0.8]) for (const mass of [1, 0.8, 0.5, 0.2]) {
      const e = env(far, { mass, body: mass ** 0.7 }); outline(out, e); expect(out[0]).toBeLessThan(far - 0.1)
      // No corners away from the tip: neighbours stay close.
      for (let i = 0; i < ANGLES; i++) { expect(out[i]).toBeGreaterThan(0); if (i > 12) expect(Math.abs(out[i] - 2 * out[i - 1] + out[i - 2]) / out[i - 1]).toBeLessThan(0.03) }
    }
  })
})
describe('words', () => {
  it('fit what is seen', () => {
    expect(tearWords(1, 2).title).toBe('星被拉长了'); expect(tearWords(0, 1).title).toBe('碎了'); expect(tearWords(0.9, 3).title).toContain('拖走')
    expect(throwWords('away', 0, 1, 0, false).title).toBe('没事，走了'); expect(throwWords('spread', 0.2, 0.8, 0, false).title).toBe('掉了一层皮'); expect(throwWords('spread', 1, 0, 0, false).title).toContain('一半')
    expect(heavyWords(MILKY).title).toContain('银河系'); expect(heavyWords(M87).title).toContain('M87'); expect(heavyWords(5e8).title).toContain('掉进洞里')
  })
})
