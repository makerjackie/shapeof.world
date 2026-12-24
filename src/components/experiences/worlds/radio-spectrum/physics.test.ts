import { describe, expect, it } from 'vitest'
import { EDGE, EYES, LOOKS, mixAt, nearest, PLACE, RADIO } from './eyes'
import { bars, C, firstMetre, heard, leak, LIMIT, medium, meshLoss, OVEN_WATTS, REAL_HOLE, ROUTER_AT_1M, ROUTER_WATTS, speed, SUN, wallLossAround, wavelength, WIFI_HIGH, WIFI_LOW } from './physics'
import { COURANT } from './waves'
import { BOX_SPOT, dry, EPSILON0, HOUSE, movable, rasterise, START, tuned } from './plan'

const both = (matter: 'concrete' | 'wood' | 'brick', thick: number) => [WIFI_LOW, WIFI_HIGH].map(f => wallLossAround(matter, thick, f))
describe('waves', () => {
  it('measures them', () => { expect(wavelength(WIFI_LOW)).toBeCloseTo(0.123, 3); expect(wavelength(WIFI_HIGH)).toBeCloseTo(0.0577, 3); expect(wavelength(100e6)).toBeCloseTo(3, 1) })
  it('loses more of the short one in concrete, hardly more in wood', () => {
    const slab = both('concrete', 0.15), wall = both('concrete', 0.2), door = both('wood', 0.04)
    expect(slab[0]).toBeGreaterThan(9); expect(slab[0]).toBeLessThan(15); expect(slab[1] - slab[0]).toBeGreaterThan(6); expect(wall[1] - wall[0]).toBeGreaterThan(9); expect(door[1]).toBeLessThan(3)
  })
  it('knows tissue and water', () => { const m = medium('flesh', 2.45e9), w = medium('water', 2.45e9); expect(m.epsilon).toBeGreaterThan(48); expect(m.epsilon).toBeLessThan(56); expect(m.sigma).toBeGreaterThan(1.3); expect(m.sigma).toBeLessThan(2.1); expect(w.epsilon).toBeGreaterThan(74); expect(w.epsilon).toBeLessThan(80) })
})
describe('the solver', () => {
  /** Runs the same two-time-step, fourth-order scheme as the graphics card along one line, and looks how fast the wave fades. */
  it('fades a wave inside concrete as fast as the formula says, even with three cells to a wave', () => {
    for (const [hz, dx] of [[WIFI_LOW, 0.0132], [WIFI_HIGH, 0.0076]] as const) {
      const courant = COURANT, { epsilon, sigma } = tuned('concrete', hz, courant, dx), dt = courant * dx / C, k = courant * courant / epsilon, s = sigma * dt / (2 * epsilon * EPSILON0), n = 900
      let now = new Float64Array(n), old = new Float64Array(n), next = new Float64Array(n); const top = new Float64Array(n)
      for (let t = 0; t < 5000; t++) {
        for (let i = 2; i < n - 2; i++) next[i] = (2 * now[i] - (1 - s) * old[i] + k * (16 * (now[i - 1] + now[i + 1]) - now[i - 2] - now[i + 2] - 30 * now[i]) / 12) / (1 + s)
        next[300] = Math.sin(2 * Math.PI * hz * dt * t) * Math.min(1, t / 300);[old, now, next] = [now, next, old]
        if (t > 4000) for (let i = 0; i < n; i++) top[i] = Math.max(top[i], Math.abs(now[i]))
      }
      const run = Math.round(0.15 / dx), fade = 20 * Math.log10(top[310] / top[310 + run]) / (run * dx), m = medium('concrete', hz), size = Math.hypot(m.epsilon, m.sigma / (2 * Math.PI * hz * EPSILON0)), want = 8.686 * 2 * Math.PI * hz / C * Math.sqrt((size - m.epsilon) / 2)
      expect(Math.abs(fade / want - 1)).toBeLessThan(0.12)
    }
  })
  it('draws the house: slabs, air in the rooms, metal closed', () => {
    const { hz, box, dx } = RADIO.wifi, d = dx[0], w = Math.round((box[1] - box[0]) / d), h = Math.round((box[3] - box[2]) / d), g = rasterise([...HOUSE, ...movable(START)], hz[0], box[0], box[2], d, w, h, COURANT), at = (x: number, z: number) => Math.floor((z - box[2]) / d) * w + Math.floor((x - box[0]) / d)
    expect(g.sig[at(4, 1.6)]).toBe(0); expect(g.eps[at(4, 1.6)]).toBeCloseTo(1, 1); expect(g.eps[at(7, 2.68)]).toBeGreaterThan(4); expect(g.sig[at(2.6, 1)]).toBe(-1); expect(g.sig.every(Number.isFinite) && g.eps.every(e => Number.isFinite(e) && e > 0)).toBe(true)
  })
  it('keeps the router out of the water', () => { expect(dry([8.8, 1], 8.7)).toEqual([8.8, 1.17]); expect(dry([5, 1], 8.7)).toEqual([5, 1]) })
  it('shuts the router in its box, and adds a door and a mirror', () => { const n = movable(START).length; expect(movable({ ...START, door: true, mirror: 5 }).length).toBe(n + 2); const b = movable({ ...START, router: BOX_SPOT, boxed: true }); expect(b.length).toBe(n + 4); expect(b.length).toBeLessThanOrEqual(10) })
})
describe('nine pairs of eyes', () => {
  it('stand in order, each clear of its neighbours', () => { for (const e of EYES) { const m = mixAt(PLACE[e]); expect(nearest(PLACE[e])).toBe(e); expect(m.k === 0 ? m.a : m.b).toBe(e); expect([0, 1]).toContain(m.k) } for (let i = 1; i < EDGE.length; i++) expect(EDGE[i].at - EDGE[i].reach).toBeGreaterThan(EDGE[i - 1].at + EDGE[i - 1].reach) })
  it('see what they should', () => { const see = (e: 'mm' | 'heat' | 'ir' | 'light' | 'wifi' | 'radio', m: string) => ((LOOKS[e] as Record<string, readonly number[]>)[m] ?? LOOKS[e].rest)[0]; expect(see('heat', 'glass')).toBe(0); expect(see('light', 'glass')).toBeGreaterThan(0.8); expect(see('mm', 'cloth')).toBeGreaterThan(0.8); expect(see('mm', 'flesh')).toBe(0); expect(see('wifi', 'metal')).toBe(0); expect(see('radio', 'concrete')).toBeGreaterThan(0.9) })
})
describe('the phone', () => {
  it('hears a router across a metre', () => { expect(firstMetre(WIFI_LOW)).toBeCloseTo(40.2, 1); expect(heard(1, WIFI_LOW)).toBeCloseTo(-20.2, 1); expect(bars(-40)).toBe(4); expect(bars(-50)).toBe(3); expect(bars(-90)).toBe(0) })
  it('goes faster on the short wave when it is close, slower when it is far', () => { expect(speed(-40, WIFI_HIGH) / speed(-40, WIFI_LOW)).toBeCloseTo(4.19, 1); expect(speed(-60, WIFI_LOW)).toBeGreaterThan(speed(-76, WIFI_HIGH)); expect(speed(-95, WIFI_LOW)).toBe(0) })
})
describe('the oven', () => {
  it('keeps nearly everything in', () => { expect(leak(REAL_HOLE)).toBeLessThan(0.05); expect(leak(0.06)).toBeGreaterThan(100); expect(leak(0.06)).toBeLessThan(400); expect(meshLoss(REAL_HOLE)).toBeGreaterThan(40); for (let d = 0.001; d < 0.06; d += 0.001) expect(leak(d + 0.001)).toBeGreaterThanOrEqual(leak(d)) })
  it('compares', () => { expect(OVEN_WATTS / ROUTER_WATTS).toBe(10000); expect(SUN / ROUTER_AT_1M).toBeGreaterThan(1.2e5); expect(LIMIT / ROUTER_AT_1M).toBeGreaterThan(1200) })
})
