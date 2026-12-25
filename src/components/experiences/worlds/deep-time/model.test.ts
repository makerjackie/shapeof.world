import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { AGE, ageAt, ageOf, AGES, along, beltOf, clockOf, clockText, groundOf, iceAge, LONG, lookAt, moonAt, MOMENTS, oldest, PER_SECOND, SPANS, STOPS, underIce, warmth, type Look } from './model'
import plates from './art/plates.json'
import { CITIES, CITY_IDS, SHOWN } from './places'
import { move } from './plates'
import { NAMES, stories, storyAt } from './words'

describe('the Earth as one day', () => {
  it('puts every event at the minute that is told', () => {
    expect(PER_SECOND * 1e6).toBeCloseTo(52546, 0); expect(clockText(AGE, 'day')).toBe('00:00:00'); expect(ageOf(clockOf(250))).toBeCloseTo(250, 9)
    // First plants on land: half past nine in the evening. The dinosaurs: 23:39. People: the last six seconds.
    expect(clockText(472, 'day').slice(0, 5)).toBe('21:30'); expect(clockText(66, 'day').slice(0, 5)).toBe('23:39')
    expect(86400 - clockOf(AGES.people)).toBeCloseTo(5.7, 1); expect(86400 - clockOf(AGES.farming)).toBeCloseTo(0.22, 2); expect(86400 - clockOf(145e-6)).toBeCloseTo(0.003, 3)
    expect(clockText(0, 'second')).toBe('24:00:00.000'); expect(clockText(0.021, 'second')).toBe('23:59:59.600')
  })
  it('has rulers that lie inside each other', () => {
    for (let k = 1; k < SPANS.length; k++) expect(LONG[SPANS[k]]).toBeLessThan(LONG[SPANS[k - 1]])
    expect(oldest('day')).toBe(AGE); expect(oldest('hours')).toBeGreaterThan(541)
    for (const span of SPANS) { expect(ageAt(span, along(span, 0))).toBe(0); STOPS[span].forEach((id, k) => { const at = along(span, AGES[id]); expect(at).toBeGreaterThan(0); expect(at).toBeLessThanOrEqual(1); if (k) expect(at).toBeGreaterThan(along(span, AGES[STOPS[span][k - 1]])) }) }
  })
})
describe('what is told', () => {
  it('has words for every age and a different one for every moment', () => {
    for (let age = AGE; age > 1e-6; age *= 0.93) expect(storyAt(age).text.length).toBeGreaterThan(10)
    expect(new Set(MOMENTS.map(id => storyAt(AGES[id]).title)).size).toBe(MOMENTS.length); expect(storyAt(0)).toBe(stories.at(-1)); for (const id of MOMENTS) expect(NAMES[id]).toBeTruthy()
  })
  it('names the ground and the belt', () => {
    expect(groundOf(-168, 34)).toBe('shallow'); expect(groundOf(520, 34)).toBe('land'); expect(groundOf(-3400, 30)).toBe('deep'); expect(beltOf(-7)).toBe('equator'); expect(beltOf(21)).toBe('tropics'); expect(beltOf(-67)).toBe('polar')
    expect(warmth(12)).not.toBe(warmth(4)); expect(warmth(0)).toBe('和今天差不多热')
  })
  it('puts New York under the ice and leaves Shanghai and Chengdu free', () => {
    expect(underIce(40.7, -74, 0.021)).toBe(true); expect(underIce(40.7, -74, 0)).toBe(false); expect(underIce(31.2, 121.5, 0.021)).toBe(false); expect(underIce(30.66, 104.07, 0.021)).toBe(false); expect(underIce(59.9, 10.7, 0.021)).toBe(true); expect(underIce(-33.9, 151, 0.021)).toBe(false)
  })
})
describe('the look of the Earth', () => {
  it('changes without steps', () => {
    let was = lookAt(AGE); for (let age = AGE - 0.25; age >= 0; age -= 0.25) { const now = lookAt(age); for (const key in now) { const k = key as keyof Look; expect(Number.isFinite(now[k])).toBe(true); if (age > 3.5 && Math.abs(age - 66) > 0.5) expect(Math.abs(now[k] - was[k])).toBeLessThan(0.22) } was = now }
  })
  it('brings the great events in the right order', () => {
    expect(lookAt(4500).lava).toBe(1); expect(lookAt(4350).lava).toBe(0); expect(lookAt(2600).haze).toBeGreaterThan(0.9); expect(lookAt(2000).haze).toBe(0); expect(lookAt(700).snow).toBe(1); expect(lookAt(650).snow).toBeLessThan(0.05); expect(lookAt(637).snow).toBe(1); expect(lookAt(600).snow).toBe(0)
    expect(lookAt(480).plants).toBeLessThan(0.03); expect(lookAt(330).plants).toBe(1); expect(iceAge(0.021)).toBe(1); expect(iceAge(0.005)).toBe(0); expect(moonAt(0)).toBe(60.3); expect(moonAt(2460)).toBeCloseTo(50.5, 1); expect(moonAt(4500)).toBeLessThan(6)
  })
})
describe('the plates', () => {
  const raw = readFileSync('src/components/experiences/worlds/deep-time/art/turns.bin'), turns = new Int16Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)), ages = 137, count = plates.ids.length
  const turn = (plate: number, k: number) => [0, 1, 2, 3].map(i => turns[(plate * ages + k) * 4 + i] / 32767) as [number, number, number, number]
  it('are all there, turn without stretching and lie where they are today at age zero', () => {
    expect(turns.length).toBe(count * ages * 4); expect([...plates.rank].sort((a, b) => a - b)).toEqual(plates.ids.map((_, k) => k)); expect(plates.groups.length).toBe(count)
    for (let p = 0; p < count; p++) { for (let k = 0; k < ages; k += 7) expect(Math.hypot(...turn(p, k))).toBeCloseTo(1, 3); const q = move(turn(p, 0), [0.6, 0, 0.8]); expect(q[0]).toBeCloseTo(0.6, 3); expect(q[2]).toBeCloseTo(0.8, 3) }
  })
  it('move at the pace of plates', () => { // North America, Europe, Siberia, India, South China, Africa, Australia, Antarctica
    for (const p of [101, 301, 401, 501, 602, 701, 801, 802].map(id => plates.ids.indexOf(id)).filter(p => p >= 0)) for (let k = 0; k < 108; k++) { const a = turn(p, k), b = turn(p, k + 1), d = Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3])), degrees = (2 * Math.acos(d) * 180) / Math.PI; expect((degrees * 111.2) / 50 /* cm a year */).toBeLessThan(30) }
  })
})
describe('the homes', () => { it('are few and known', () => { for (const list of Object.values(SHOWN)) { expect(list.length).toBeLessThanOrEqual(6); for (const id of list) expect(CITY_IDS).toContain(id) } for (const c of Object.values(CITIES)) expect(Math.abs(c.lat)).toBeLessThan(66) }) })
