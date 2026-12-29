import { expect, it } from 'vitest'
import { fullness, LAYERS, stage, STACK } from './grains'
import { cathodeSites, graphiteSites, LONG, EDGE } from './lattice'
import { TURN } from './model'
import { left, PULLED } from './roll'

it('stacks the five layers at their measured thickness, copper to aluminium', () => {
  for (let k = 1; k < LAYERS.length; k++) expect(STACK[LAYERS[k]][0]).toBeCloseTo(STACK[LAYERS[k - 1]][1], 6)
  expect(STACK.aluminium[1] - STACK.copper[0]).toBeCloseTo(200.8, 1)
})
it('makes the roll thinner by exactly the foil that has left it', () => {
  const area = (r: number) => Math.PI * r * r; expect(area(left(0)) - area(left(PULLED))).toBeCloseTo(PULLED * TURN / 1000, 6)
})
it('keeps the same average charge however far the front runs ahead', () => {
  for (const soc of [.1, .35, .65, .8, 1]) for (const hurry of [0, .5, 1]) {
    const depths = Array.from({ length: 41 }, (_, k) => k / 40), all = depths.map(d => fullness(d, soc, hurry))
    expect(all.reduce((a, b) => a + b) / all.length).toBeCloseTo(soc, 1); all.forEach((v, k) => { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); if (k) expect(v).toBeLessThanOrEqual(all[k - 1] + 1e-9) })
  }
})
it('paints empty graphite dark and full graphite gold', () => {
  const none = stage(0).clone(), full = stage(1).clone(); expect(none.r + none.g + none.b).toBeLessThan(.3); expect(full.r).toBeGreaterThan(full.g); expect(full.g).toBeGreaterThan(full.b * 2)
})
it('gives each lithium in full graphite its own six carbon atoms', () => {
  const sites = graphiteSites(); expect(sites.length).toBeGreaterThan(80)
  for (const a of sites) { expect(a.x).toBeLessThan(-EDGE); expect(a.x).toBeGreaterThan(-EDGE - LONG); for (const b of sites) if (a !== b && a.floor === b.floor) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(2.45 * 1.51 * Math.sqrt(3) - .05) }
  expect(cathodeSites().length).toBeGreaterThanOrEqual(sites.length)
})
