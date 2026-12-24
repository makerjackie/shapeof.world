import { describe, expect, it } from 'vitest'
import { between, CITIES, onCircle } from './cities'
import { LIGHT_KM, PROXIMA_AWAY } from './model'
import { Ride, routeFor, START, STOP_IDS } from './route'

const ride = () => { const r = new Ride(routeFor(() => 5)); r.begin(); return r }
const run = (r: Ride, seconds: number) => { for (let t = 0; t < seconds; t += 1 / 60) r.step(1 / 60) }
const land = (r: Ride) => { while (r.flight) r.step(1 / 60) }

describe('riding light', () => {
  it('moves one light-second a second when left alone', () => { const r = ride(); run(r, 10); expect(r.s - START).toBeCloseTo(10, 0); expect(r.speed).toBeCloseTo(1, 5) })
  it('stops beside every planet and reaches the end by swiping', () => {
    const r = ride(), seen: string[] = []; let swipes = 0
    while (r.push(1) && swipes++ < 60) { run(r, 7); if (r.at >= 0) seen.push(r.route[r.at].id) }
    for (const id of ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'end']) expect(seen).toContain(id)
    expect(seen.at(-1)).toBe('end'); expect(swipes).toBeLessThan(40)
  })
  it('goes back the way it came', () => { const r = ride(); r.jump('mars'); const s = r.s; r.push(-1); land(r); expect(r.s).toBeLessThan(s); let n = 0; while (r.push(-1) && n++ < 40) land(r); expect(r.at).toBe(-1) })
  it('says how far a swipe went', () => { const r = ride(); let km = 0; r.onLand = v => { km = v }; const s = r.s; r.push(1); land(r); expect(km / LIGHT_KM).toBeCloseTo(r.s - s, 3) })
  it('falls back to the beginning when an old link names an unknown stop', () => { const r = ride(); r.jump('nowhere'); expect(r.at).toBe(-1); expect(STOP_IDS[0]).toBe('start') })
})
describe('the next star on the globe', () => {
  const city = (en: string) => CITIES.find(c => c.en === en)!
  it('lies within 60 km of Rome when the ball is in New York', () => { const [first] = onCircle(city('New York'), PROXIMA_AWAY / 1000); expect(first.city.en).toBe('Rome'); expect(first.off).toBeLessThan(60) })
  it('measures along the ground', () => expect(between(city('Beijing'), city('Shanghai'))).toBeCloseTo(1068, -1))
})
