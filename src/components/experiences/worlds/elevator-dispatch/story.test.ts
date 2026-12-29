import { describe, expect, it } from 'vitest'
import { act, direct, heatOf, lobbySpot, SHAFTS } from './cast'
import { carAt, LEVELS, rules } from './model'
import type { Seat } from './scene/data'
import { delivered, facts, HEAVY, HER, LAB, longest, many, meanWait, queueAt, runOf, sendings, stepIds, USUAL } from './story'
import { viewOf } from './views'

const seats: Seat[] = [1, 2, 3, 4, 5, 6, 7].flatMap(f => [-9, -7.6, 7.3, 9.5].map((x, i) => ({ f, x, z: i % 2 ? -4 : -1.3, face: i % 2 ? -1 as const : 1 as const, sit: 1 as const })))

describe('what the page says is what the model did', () => {
  it('the nearest lift is quick for her and slow for seven others; the far empty one costs least', () => {
    const [a, b, c] = sendings(); expect([a, b, c].map(x => x.run.people[HER].car)).toEqual([0, 1, 2])
    expect(a.wait).toBeLessThan(b.wait); expect(a.hit.people).toBe(7); expect(Math.round(a.hit.each)).toBe(12)
    expect(b.total).toBeLessThan(a.total * .6); expect(c.total).toBeGreaterThan(a.total); expect(c.hit.people).toBeGreaterThanOrEqual(6); expect(b.wait - a.wait).toBeLessThan(10)
  })
  it('adding up shortens the queue on the same morning', () => {
    const near = runOf(USUAL.seed, USUAL.rush, 'nearest'), total = runOf(USUAL.seed, USUAL.rush, 'total')
    expect(meanWait(total, USUAL.from, USUAL.until)).toBeLessThan(meanWait(near, USUAL.from, USUAL.until) - 12)
  })
  it('somebody upstairs is forgotten, and patience fetches them within two minutes', () => {
    const who = longest(runOf(USUAL.seed, USUAL.rush, 'total'), USUAL.from, 300), fair = runOf(USUAL.seed, USUAL.rush, 'fair').people[who.id]
    expect(who.from).toBeGreaterThan(1); expect(who.wait).toBeGreaterThan(200); expect(fair.at).toBe(who.at); expect(fair.wait).toBeLessThan(120)
    expect(many.fair.mean - many.total.mean).toBeLessThan(6); expect(many.fair.longest).toBeLessThan(many.total.longest / 2)
  })
  it('asking first brings more people up in the heavy morning', () => {
    const [a, b] = (['total', 'ask'] as const).map(r => delivered(runOf(HEAVY.seed, HEAVY.rush, r), HEAVY.from, HEAVY.until)); expect(b).toBeGreaterThan(a + 12)
  })
  it('switching the rule in the lab shortens the queue of that very minute, and a bigger crowd lengthens it', () => {
    const queue = (rule: typeof rules[number], rush: number, t: number) => queueAt(runOf(LAB.seed, rush, rule, LAB.length), t)
    for (let t = LAB.from; t <= LAB.until; t += 60) { expect(queue('nearest', LAB.rush, t)).toBeGreaterThan(queue('ask', LAB.rush, t) * 1.8); expect(queue('nearest', LAB.rush, t)).toBeGreaterThan(queue('total', LAB.rush, t)); expect(queue('nearest', 110, t)).toBeGreaterThan(queue('nearest', 60, t) + 25) }
    expect([queue('nearest', 90, 660), queue('total', 90, 660), queue('fair', 90, 660), queue('ask', 90, 660)]).toEqual([62, 27, 27, 20])
    expect(runOf(LAB.seed, 90, 'ask', LAB.length).people.map(p => p.at)).toEqual(runOf(LAB.seed, 90, 'nearest', LAB.length).people.map(p => p.at))
  })
  it('the two pictures side by side set in while the queues part, not before anybody has come', () => {
    for (const [m, a, b] of [[USUAL, 'nearest', 'total'], [HEAVY, 'total', 'ask']] as const) { expect(m.start).toBeGreaterThan(m.from + 60); expect(m.until - m.start).toBeGreaterThan(180); expect(queueAt(runOf(m.seed, m.rush, a), m.until - 60)).toBeGreaterThan(queueAt(runOf(m.seed, m.rush, b), m.until - 60)) }
  })
  it('a stop costs about twelve seconds, the whole way up about twenty', () => { expect(Math.round(facts.stop)).toBe(12); expect(Math.round(facts.express)).toBe(21) })
})

describe('everybody has a place', () => {
  it.each(rules)('%s: nobody jumps, floats or walks through a slab', rule => {
    const run = runOf(USUAL.seed, USUAL.rush, rule), pace = 4, tracks = direct(run, seats, pace), last = new Map<number, { x: number; y: number; z: number }>()
    for (let t = 100; t < 260; t += .2) {
      const cars = run.legs.map((l, i) => carAt(l, run.from[i], t))
      for (const tr of tracks) {
        const a = act(tr, t, pace, i => cars[i].y); if (!a) { last.delete(tr.id); continue }
        expect(Number.isFinite(a.x + a.y + a.z)).toBe(true)
        if (a.riding >= 0) { expect(a.y).toBe(cars[a.riding].y) } else expect(LEVELS.some(v => Math.abs(v - a.y) < 1e-6)).toBe(true)
        const p = last.get(tr.id); if (p) { expect(Math.hypot(a.x - p.x, a.z - p.z)).toBeLessThan(.9); expect(Math.abs(a.y - p.y)).toBeLessThan(.36) }
        last.set(tr.id, a)
      }
    }
  })
  it('people inside a lift stand inside it while it moves', () => {
    const run = runOf(USUAL.seed, USUAL.rush, 'total'), tracks = direct(run, seats, 10)
    for (let t = 60; t < 400; t += 1) { const cars = run.legs.map((l, i) => carAt(l, run.from[i], t)); for (const tr of tracks) { const a = act(tr, t, 10, i => cars[i].y); if (a && a.riding >= 0 && cars[a.riding].dir) { expect(Math.abs(a.x - SHAFTS[a.riding])).toBeLessThan(1); expect(a.z).toBeLessThan(-3.6) } } }
  })
  it('a longer queue reaches further, and clothes turn red with waiting', () => {
    expect(lobbySpot(80, 80)[0]).toBeLessThan(lobbySpot(40, 40)[0]); expect(lobbySpot(80, 80)[0]).toBeLessThan(-11.6); expect(heatOf(10)).toBe(0); expect(heatOf(120)).toBe(1); expect(heatOf(50)).toBeGreaterThan(.2)
  })
})

it('every step has a view inside the page at every size', () => {
  for (const step of stepIds) for (const [w, h] of [[1440, 900], [390, 844], [360, 640], [844, 390], [667, 375], [820, 1180]]) { const { views } = viewOf(step, w, h, 4); expect(views).toHaveLength(step === 'compare' || step === 'ask' ? 2 : 1); for (const v of views) { expect(v.x1).toBeGreaterThan(v.x0); expect(v.y1).toBeGreaterThan(v.y0); expect(v.room.right - v.room.left).toBeGreaterThan(.2); expect(v.room.bottom - v.room.top).toBeGreaterThan(.4) } }
})

it('leaves the top floor and lobby between the two bars on short phones', () => {
  for (const [w, h, header] of [[568, 320, 62], [667, 375, 62], [844, 390, 54]]) {
    const { room } = viewOf('pick', w, h).views[0]
    expect(room.top * h).toBeGreaterThanOrEqual(header)
    expect(room.bottom * h).toBeLessThanOrEqual(h - 51)
  }
})
