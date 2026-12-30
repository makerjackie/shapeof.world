import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { Body } from 'astronomy-engine'
import { expect, it } from 'vitest'
import dictionary from '~/i18n/experience-en/night-sky.json'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { outdoors } from './outdoors'
import { bounds, calendarLabel, civil, DAY, dayNumber, hhmm, instant, local, validZone } from './calendar'
import { locate, onGlobe } from './earth'
import { describe, lightTravel, physicalRecord, traditional } from './guideStar'
import { lightsAt, readStar, SIDEREAL_MS, skyAt, wrap } from './model'
import { aimAt } from './orientation'
import { coordinateLabel, disambiguate, places, pointSite, resolveSite, search } from './places'
import { initial, pack } from './state'
import { starRows } from './starRows'
import { chapters } from './tour'

const chinese = { en: false, tx: (value: string) => value }
const english = {
  en: true,
  tx: (value: string) => {
    const translated = (dictionary as Record<string, string>)[value]
    if (!translated) throw Error('Missing translation for ' + value)
    return translated
  },
}
const catalogue = new DataView(await starRows(readFileSync(resolve(import.meta.dirname, 'art/hip.bin'))))
function binary(name: string) {
  const b = readFileSync(resolve(import.meta.dirname, 'art', name))
  return new DataView(b.buffer, b.byteOffset, b.byteLength)
}
const now = Date.parse('2026-12-29T13:00Z')

it('the lazy distance rows align with all Hipparcos entries in star order', () => {
  const stars = catalogue,
    data = binary('distances.bin')
  expect(data.byteLength / 8).toBe(stars.byteLength / 15)
  const ids = new Set<number>()
  let strong = 0,
    weak = 0,
    unknown = 0
  for (let i = 0; i < data.byteLength / 8; i++) {
    ids.add(readStar(stars, i).hip)
    const { parallax: p, sigma: s } = physicalRecord(data, i)
    if (p <= 0 || s <= 0 || s / p >= 0.5) unknown++
    else if (s / p > 0.2) weak++
    else strong++
  }
  expect([strong, weak, unknown]).toEqual([16636, 1775, 643])
  expect(Object.keys(traditional).every(key => ids.has(+key))).toBe(true)
  const sirius = readStar(stars, 0)
  expect(physicalRecord(data, 0)).toEqual({ parallax: 379.21, sigma: 1.58, hd: 48915 })
  const target = { star: sirius, index: 0, x: 0.5, y: 0.5, height: 38, mag: sirius.mag }
  const zh = describe(target, data, now, chinese),
    en = describe(target, data, now, english)
  expect(zh.title).toBe('天狼星 · Sirius')
  expect(zh.kicker).toContain('8.6 光年')
  expect(en.title).toBe('Sirius · 天狼星')
  expect(en.story).toContain('2018 CE')
})

it('the travel time uses the chosen observation date and a dynasty only for a well contained interval', () => {
  const p = 3261.56 / 1271
  const tang = lightTravel(p, 0.01, now, chinese)
  expect(tang.story).toContain('唐朝')
  expect(tang.story).toContain('755')
  expect(lightTravel(p, 0.38, now, chinese).story).not.toContain('唐朝')
  expect(lightTravel(p, 0.67, now, chinese).distance).toContain('–')
  expect(lightTravel(-1, 0.2, now, chinese).distance).toBe('距离不确定')
  expect(lightTravel(-1, 0.2, now, english).distance).toBe('Distance uncertain')
  expect(lightTravel(p, 0.67, now, english).story).toContain('between')
  expect(lightTravel(p, 0.01, now, english).story).toContain('Tang dynasty')
  expect(lightTravel(p, 0.01, dayNumber({ year: 1000, month: 6, day: 1 }) * DAY, english).story).toContain('272 BCE')
})

it('shows the correct crescent and fraction on the New York twilight card', () => {
  const ms = Date.parse('2026-07-18T01:00Z')
  const frame = skyAt(new Date(ms), 40.71417, -74.00639)
  const { moon, fraction } = lightsAt(frame)
  const t = {
    body: Body.Moon,
    time: frame.time,
    dist: moon.dist,
    x: 0.5,
    y: 0.25,
    height: moon.apparent,
    phase: fraction,
    mag: -12,
  }
  expect(describe(t, undefined, ms, english).story).toContain('Waxing crescent. 17%')
  expect(describe(t, undefined, ms, chinese).story).toContain('娥眉月')
})

it('matches Chinese, romanised local names and pinyin and keeps legal time zones for the offline directory', () => {
  expect(places.length).toBeGreaterThan(1000)
  expect(
    places.every(
      p => p.zh && p.en && p.pinyin && p.lat >= -90 && p.lat <= 90 && Math.abs(p.lon) <= 180 && validZone(p.zone),
    ),
  ).toBe(true)
  for (const [q, zh] of [
    ['西安', '西安'],
    ['Xi’an', '西安'],
    ['wū lǔ mù qí', '乌鲁木齐'],
    ['Urumqi', '乌鲁木齐'],
    ['changchun', '长春'],
    ['Chongqing', '重庆'],
    ['sao paulo', '圣保罗'],
    ['tromso', '特罗姆瑟'],
  ])
    expect(search(q)[0].zh).toBe(zh)
  expect(search('  ')).toEqual([])
  expect(search('nowhere#')).toEqual([])
})

it('finds every city by its displayed names and pinyin, including punctuation and accents', () => {
  const missing: string[] = []
  for (const city of places) {
    for (const q of [city.zh, city.en, city.pinyin]) {
      if (!search(q).slice(0, 48).includes(city)) missing.push(q)
    }
  }
  expect(missing).toEqual([])
})

it('round trips tapped coordinates on the rotated globe, including antimeridian and poles', () => {
  expect(locate({ lat: 0, lon: 0 }, 0.9, 0.6)).toBeUndefined()
  for (const center of [
    { lat: 90, lon: 23 },
    { lat: -90, lon: 0 },
    { lat: 30, lon: 179.9 },
    { lat: -70, lon: -176 },
  ]) {
    for (const [x, y] of [
      [0, 0],
      [0.55, 0.58],
      [-0.35, -0.88],
      [-0.999, 0.02],
    ]) {
      const point = locate(center, x, y)!
      const result = onGlobe(center, point)
      expect(result[0]).toBeCloseTo(x, 9)
      expect(result[1]).toBeCloseTo(y, 9)
      expect(result[2]).toBeGreaterThan(0)
    }
  }
  const spot = pointSite({ lat: -24.187, lon: -124.681 })
  expect(spot.zone).toBe('')
  expect(coordinateLabel(spot)).toBe('24.2°S 124.7°W')
  expect(hhmm(local(spot, now).minute)).toBe('05:00')
  expect(pointSite({ lat: 31.22, lon: 121.4 }).zone).toBe('Asia/Shanghai')
})

it('uses the camera normal in the W3C device axes, not the top of the screen', () => {
  for (const [alpha, beta, gamma, az, alt] of [
    [0, 90, 0, 0, 0],
    [90, 90, 0, 270, 0],
    [180, 135, 0, 180, 45],
    [0, 0, -90, 90, 0],
  ]) {
    const actual = aimAt(alpha, beta, gamma)
    expect(wrap(actual.az - az + 180) - 180).toBeCloseTo(0, 8)
    expect(actual.alt).toBeCloseTo(alt, 8)
  }
})

it('round trips a real site, remote date, all switches and camera through the shell encoder', () => {
  const source = initial({}, false),
    site = search('wulumuqi')[0]
  source.step = 'free'
  source.options = { lines: true, western: false, red: true, galaxy: false, city: true }
  source.view = { az: 29.28488, alt: 22.97012, x: 0.645, y: 0.5, focal: 0.9388 }
  for (const loc of [site, pointSite({ lat: -19.7, lon: -125.4 })]) {
    const { min, max } = bounds(loc)
    for (const ms of [min, max, instant(loc, dayNumber({ year: 0, month: 9, day: 23 }), 320), now]) {
      source.free = { site: loc, ms }
      const link = encodeShareState(pack(source))
      expect(link.length).toBeLessThan(600)
      const copy = initial(decodeShareState(link), true)
      expect(copy.step).toBe(source.step)
      expect(copy.options).toEqual(source.options)
      expect(copy.view).toEqual(source.view)
      expect(copy.free.ms).toBe(ms)
      expect(copy.free.site.zone).toBe(loc.zone)
      expect(resolveSite(copy.free.site).zh).toBe(loc.zh)
      expect(encodeShareState(pack(copy))).toEqual(link)
    }
  }
})
it('keeps the guided states on a link and rejects invalid values', () => {
  for (const step of chapters) {
    const s = {
      ...initial({}, true),
      step,
      lat: -35,
      day: 202,
      year: -2599,
      mask: 'f0000000000000000000000a',
      trail: { start: 1000, end: -24600, fade: 0.93 },
    }
    const data = encodeShareState(pack(s))
    expect(encodeShareState(pack(initial(decodeShareState(data), true)))).toBe(data)
  }
  const invalid = initial(
    { step: 'unknown', tz: 'No/Zone', utc: 'NaN', latitude: '100', arc: 'Infinity', mask: 'bad' },
    false,
  )
  expect(invalid).toMatchObject({ step: 'tonight', lat: 90, mask: '' })
  const over = initial({ step: 'trails', arc: '12456789000', start: '240', fade: '2' }, false)
  expect(over.trail).toEqual({ start: 240, end: 240 + SIDEREAL_MS, fade: 1 })
})

it('distinguishes both autumn clock readings, advances across a spring gap and avoids year zero', () => {
  const ny = search('New York City')[0],
    day = Date.parse('2026-11-01') / DAY
  const earlier = instant(ny, day, 90)
  expect(local(ny, earlier + 3600000)).toEqual(local(ny, earlier))
  expect(new Date(earlier).toISOString()).toBe('2026-11-01T05:30:00.000Z')
  const gap = instant(ny, Date.parse('2026-03-08') / DAY, 150)
  expect(local(ny, gap).minute).toBe(210)
  const first = dayNumber({ year: 1, month: 1, day: 1 })
  expect(civil(first - 1).year).toBe(0)
  expect(calendarLabel(first - 1, true)).toContain('1 BCE')
})
it('synthesises low-level stereo ambience with no loop-edge jump', () => {
  const [left, right] = outdoors(22050, 3)
  expect(Math.abs(left[0])).toBe(0)
  expect(Math.abs(right.at(-1)!)).toBe(0)
  expect(left[8000]).not.toBe(right[8000])
  expect(left.every(v => Math.abs(v) < 0.12)).toBe(true)
  const rms = Math.sqrt(left.reduce((sum, v) => sum + v * v, 0) / left.length)
  expect(rms).toBeGreaterThan(0.003)
  expect(rms).toBeLessThan(0.02)
  const windows = Array.from({ length: 12 }, (_, i) => left
    .subarray(Math.floor(i * 22050 / 4), Math.floor((i + 1) * 22050 / 4))
    .reduce((sum, v) => sum + v * v, 0))
  expect(10 * Math.log10(Math.max(...windows) / Math.min(...windows))).toBeLessThan(3)
})

it('uses local IANA clocks even when the source place has an overseas namesake', () => {
  for (const [q, zone] of [
    ['Lagos', 'Africa/Lagos'],
    ['Prague', 'Europe/Prague'],
    ['圣地亚哥', 'America/Santiago'],
    ['Apia', 'Pacific/Apia'],
    ['Asuncion', 'America/Asuncion'],
    ['Colombo', 'Asia/Colombo'],
    ['Montevideo', 'America/Montevideo'],
    ['Punta Arenas', 'America/Punta_Arenas'],
    ['San Salvador', 'America/El_Salvador'],
    ['Bridgetown', 'America/Barbados'],
  ])
    expect(search(q)[0].zone, q).toBe(zone)
  const same = search('Birmingham')
  expect(same).toHaveLength(2)
  expect(disambiguate(same[0])).not.toEqual(disambiguate(same[1]))
  expect(disambiguate(search('上海')[0])).toBe('')
})

it('keeps identifiers meaningful without inventing Chinese names or historical dates', () => {
  const file = catalogue,
    data = binary('distances.bin')
  const labels = (id: number) => {
    let index = 0
    while (readStar(file, index).hip !== id) index++
    const star = readStar(file, index)
    return describe({ index, star, mag: star.mag, height: 50, x: 0.56, y: 0.3 }, data, now, chinese)
  }
  expect(labels(25336).story).toContain('清朝')
  expect(labels(42913).title).toContain('天社三')
  expect(labels(66657).title).toBe('半人马座 · ε Cen')
})
