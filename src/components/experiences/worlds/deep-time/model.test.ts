import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { AGE, ageAt, ageOf, AGES, along, beltOf, clockOf, clockText, groundOf, hereOf, iceAge, lookAt, moonAt, MOMENTS, oldest, PER_SECOND, spanOf, SPANS, spread, STOPS, sweep, underIce, type Look } from './model'
import plates from './art/plates.json'
import { CITIES, CITY_IDS, rangeOf, SHOWN, twinOf } from './places'
import { move } from './plates'
import { BELT, HERE, NAMES, stories, storyAt } from './words'

describe('the Earth as one day', () => {
  it('puts every event at the minute that is told', () => {
    expect(PER_SECOND * 1e6).toBeCloseTo(52546, 0); expect(clockText(AGE)).toBe('00:00'); expect(ageOf(clockOf(250))).toBeCloseTo(250, 9)
    // First plants on land: half past nine in the evening. The dinosaurs: 23:39. People: the last six seconds. Electric light: less than a hundredth of one.
    expect(clockText(472)).toBe('21:30'); expect(clockText(66)).toBe('23:39'); expect(clockText(0)).toBe('24:00')
    expect(86400 - clockOf(AGES.people)).toBeCloseTo(5.7, 1); expect(86400 - clockOf(145e-6)).toBeLessThan(0.01)
  })
  it('has its stops in order on both rulers', () => {
    expect(oldest('day')).toBe(AGE); expect(oldest('drift')).toBe(540)
    for (const span of SPANS) { expect(ageAt(span, along(span, 0))).toBe(0); STOPS[span].forEach((id, k) => { const at = along(span, AGES[id]); expect(at).toBeGreaterThan(0); expect(at).toBeLessThanOrEqual(1); if (k) expect(at).toBeGreaterThan(along(span, AGES[STOPS[span][k - 1]])) }) }
  })
  it('opens links from the time of the four rulers', () => { for (const old of ['hours', 'minute', 'second', undefined]) expect(spanOf(old)).toBe('drift'); expect(spanOf('day')).toBe('day') })
  it('takes its time between two stops, but never long', () => { expect(sweep(0, 45)).toBeGreaterThan(1.5); expect(sweep(0, 480)).toBeLessThanOrEqual(5) })
})
describe('what is told', () => {
  it('has words for every age and a different one for every moment', () => {
    for (let age = AGE; age > 1e-6; age *= 0.93) expect(storyAt(age).text.length).toBeGreaterThan(10)
    expect(new Set(MOMENTS.map(id => storyAt(AGES[id]).title)).size).toBe(MOMENTS.length); expect(storyAt(0)).toBe(stories.at(-1)); for (const id of MOMENTS) expect(NAMES[id]).toBeTruthy()
  })
  it('names the ground and the belt', () => {
    expect(groundOf(-168, 34)).toBe('shallow'); expect(groundOf(520, 34)).toBe('land'); expect(groundOf(-3400, 30)).toBe('deep'); expect(beltOf(-2)).toBe('equator'); expect(beltOf(-15)).toBe('southTropics'); expect(beltOf(40)).toBe('north'); expect(beltOf(-67)).toBe('southPole')
  })
  it('names a side of the equator only where the plate models agree', () => {
    const told = (city: 'chengdu' | 'sydney' | 'newyork' | 'beijing', lat: number, age: number) => beltOf(lat, ...rangeOf(city, lat, age))
    expect(told('chengdu', 21, 480)).toBe('tropics'); expect(told('chengdu', 11, 250)).toBe('northTropics'); expect(told('beijing', -8, 480)).toBe('tropics'); expect(told('chengdu', -8, 300)).toBe('near'); expect(beltOf(-74, ...rangeOf('london', -74, 480))).toBe('south'); expect(beltOf(-46, ...rangeOf('london', -46, 450))).toBe('either'); expect(told('sydney', 17, 450)).toBe('northTropics'); expect(told('newyork', -34, 480)).toBe('south')
    for (const id of CITY_IDS) for (let age = 0; age <= 540; age += 20) { const [low, high] = rangeOf(id, 10, age); expect(low).toBeLessThanOrEqual(10); expect(high).toBeGreaterThanOrEqual(10); expect(high - low).toBeLessThan(100); expect(BELT[beltOf(10, low, high)]).toBeTruthy() }
    expect(rangeOf('chengdu', 31, 0)).toEqual([31, 31]); expect(spread(-25, 21)).toBe(5000); expect(spread(28, 33)).toBe(600); expect(twinOf(13, '')).toBe('曼谷'); expect(twinOf(31, '上海')).not.toBe('上海')
  })
  it('says what it was like at the home itself, not in the middle of the continent', () => {
    expect(hereOf(groundOf(400, -4), 300, -4, -20, 300)).toBe('ice'); expect(hereOf(groundOf(-60, 28), 480, 28, 25, 900)).toBe('trilobites'); expect(hereOf('shallow', 100, 28, 25, 900)).toBe('ammonites'); expect(hereOf('land', 250, 38, 27, 90)).toBe('hot'); expect(hereOf('land', 480, 30, 22, 1500)).toBe('bare'); expect(hereOf('land', 330, 30, 25, 1900)).toBe('wet'); expect(hereOf('land', 250, 48, 32, 718)).toBe('warm'); expect(hereOf('land', 45, 31, 18, 1347)).toBe('mild'); expect(hereOf('deep', 200, 20, 15, 800)).toBe('dark')
    for (const words of Object.values(HERE)) expect(words.length).toBeGreaterThan(5)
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
