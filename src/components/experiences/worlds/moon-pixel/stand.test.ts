import { describe, expect, it } from 'vitest'
import { AU_KM, BALL, BODIES, shrunk, type PlanetId } from './model'
import { COIN, onCoin, poseFor, restOf, sayMillimetres, seenAt, type View } from './stand'

const SIZES: [string, View][] = [['desktop', { width: 1440, height: 900, tall: false }], ['phone', { width: 390, height: 844, tall: true }], ['small phone', { width: 360, height: 640, tall: true }], ['phone on its side', { width: 844, height: 390, tall: false }], ['low', { width: 667, height: 375, tall: false }]]
const OUT = ['mercury', 'venus', 'earth', 'mars', 'jupiter'] as const, away = (id: PlanetId) => shrunk(BODIES[id].au * AU_KM)

describe('planets beside a coin', () => {
  it('are as small as they should be', () => {
    expect(OUT.map(sayMillimetres)).toEqual(['0.8', '2.1', '2.2', '1.2', '24'])
    // A cent is 19.05 mm wide: Mercury goes 22 times into it, Jupiter is wider than it.
    expect(COIN.r * 2 / (restOf('mercury').r * 2)).toBeGreaterThan(22); expect(restOf('jupiter').r).toBeGreaterThan(COIN.r)
    expect(OUT.filter(onCoin)).toEqual(['mercury', 'venus', 'earth', 'mars'])
  })
  it('lie on the coin, inside its rim, and Jupiter next to it without touching', () => {
    for (const id of OUT.filter(onCoin)) { const r = restOf(id); expect(Math.hypot(r.x - r.coinX, r.coinZ) + r.r, id).toBeLessThan(COIN.r * .92) }
    const j = restOf('jupiter'); expect(Math.hypot(j.x - j.coinX, j.coinZ)).toBeGreaterThan(j.r + COIN.r)
  })
  for (const [name, view] of SIZES) it(`show the coin whole and the ball far behind on a ${name}`, () => {
    let last = 1e9
    for (const id of OUT) {
      const z = away(id), rest = restOf(id), pose = poseFor(id, z, view, 1), coin = seenAt(pose, view, [rest.coinX, .0535, z + rest.coinZ]), wide = COIN.r * 2 * coin.scale, planet = rest.r * 2 * seenAt(pose, view, [rest.x, rest.y, z]).scale, ball = seenAt(pose, view, [0, BALL / 2, 0]), across = BALL * ball.scale
      expect(coin.x - wide / 2, id).toBeGreaterThan(-4); expect(coin.x + wide / 2, id).toBeLessThan(view.width + 4); expect(coin.y, id).toBeLessThan(view.height * .78)
      expect(ball.x, id).toBeGreaterThan(view.width * .5); expect(ball.x, id).toBeLessThan(view.width * .9); expect(ball.y, id).toBeGreaterThan(view.height * .2); expect(ball.y, id).toBeLessThan(coin.y)
      // Every walk leaves the ball smaller, and never bigger than the coin.
      expect(across, id).toBeLessThan(last); last = across; expect(across, id).toBeLessThan(wide / 5)
      if (onCoin(id)) expect(planet / wide, id).toBeLessThan(.13); else expect(planet, id).toBeGreaterThan(wide)
    }
    expect(last).toBeLessThan(4)
  })
  it('stay put in the picture while the view is turned', () => {
    const view = SIZES[0][1], z = away('mercury'), rest = restOf('mercury'), at = [rest.coinX, .05352, z + rest.coinZ] as const, a = seenAt(poseFor('mercury', z, view, 1), view, at), b = seenAt(poseFor('mercury', z, view, 1, { yaw: .3, pitch: .2 }), view, at)
    expect(b.x).toBeCloseTo(a.x, 3); expect(b.y).toBeCloseTo(a.y, 3)
  })
  it('begin right up against the planet', () => { const view = SIZES[0][1], z = away('mercury'); expect(poseFor('mercury', z, view, 0).away).toBeLessThan(poseFor('mercury', z, view, 1).away / 8) })
})
