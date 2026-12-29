import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { Body } from 'astronomy-engine'
import { expect, it } from 'vitest'
import { Annotations } from './annotations'
import { basis, project, unproject } from './camera'
import { Field, trailGeometry } from './field'
import { bodyAt, direction, dot, horizontal, lightsAt, RAD, rotate, skyAt, starVector, type Vec } from './model'
import { bridges, chinese, dragon, group, summerStars, western, winter } from './patterns'
import { BINS, cityAzimuth, extinction, limitingMagnitude, Pollution } from './pollution'
import { northPole, poleStar, thubanYear } from './precession'
import { SkyLines } from './skyLines'
import { destination } from './visits'
import { pick } from './targets'
import { starRows } from './starRows'
import {
  betweenSkies,
  daysInYear,
  newest,
  oldest,
  seasonTime,
  shanghai,
  startingPoint,
  tourLens,
  tourSky,
} from './tour'

const file = readFileSync(resolve(import.meta.dirname, 'art/hip.bin'))
const sky = skyAt(new Date('2026-12-29T13:00Z'), shanghai.lat, shanghai.lon)
const field = new Field(await starRows(file), sky)
const lights = lightsAt(sky)
const position = (frame: typeof sky, hip: number) =>
  horizontal(rotate(frame.rotation, starVector(frame, field.find(hip))))
const angle = (a: Vec, b: Vec) => Math.acos(Math.min(1, dot(a, b))) / RAD

it('reproduces the handbook limit and counts magnitude-qualified stars above the entire horizon', () => {
  expect(limitingMagnitude(1)).toBeCloseTo(2.00344, 5)
  expect(limitingMagnitude(0)).toBeCloseTo(6.532065, 5)
  const count = (threshold: number) =>
    field.stars.filter(s => {
      const { apparent } = position(sky, s.hip)
      return apparent > 0 && s.mag + extinction(apparent) <= threshold
    }).length
  const lit = count(limitingMagnitude(1)),
    dark = count(limitingMagnitude(0))
  expect([lit, dark]).toEqual([17, 3585])
  for (const aspect of [0.462, 1.6]) {
    const districts = new Pollution()
    const view = tourLens(startingPoint('lights', 2026), sky, lights, aspect)
    view.az = cityAzimuth(sky, field.trails)
    const bright = field.stars.slice(0, 70).filter(s => {
      const { apparent, ray } = position(sky, s.hip)
      const { x, y } = project(view, aspect, ray)
      return (
        apparent > 0 &&
        s.mag + extinction(apparent) <= limitingMagnitude(1) &&
        x > 0.04 &&
        x < 0.96 &&
        y > 0.2 &&
        y < 0.67
      )
    })
    expect(bright.length).toBeGreaterThanOrEqual(3)
    districts.prepare(field.trails, sky, view, aspect)
    expect(districts.count).toBe(lit)
    let previous = lit
    for (let i = 0; i < BINS; i++) {
      districts.wipe(i / BINS, (i + 1) / BINS, 0)
      expect(districts.count).toBeGreaterThanOrEqual(previous)
      previous = districts.count
      for (let j = 0; j < BINS; j++) {
        const k = j * 4
        const threshold = (8 * (districts.pixels[k + 2] * 256 + districts.pixels[k + 3])) / 65535
        expect(threshold).toBeGreaterThan(2)
        expect(threshold).toBeLessThan(6.533)
      }
    }
    expect(previous).toBe(dark)
    expect(districts.fraction).toBe(0)
    districts.reset()
    districts.wipe(0.66, 0.27, 0.04)
    const { count, mask } = districts
    expect(count).toBeGreaterThan(lit)
    expect(count).toBeLessThan(dark)
    expect(mask).toHaveLength(24)
    districts.reset()
    districts.restore(mask)
    expect(districts.count).toBe(count)
    expect(districts.mask).toBe(mask)
  }
})

it('places Polaris just off the latitude, turns smoothly at the equator and keeps both Clouds visible', () => {
  for (const aspect of [0.462, 1.6]) {
    let lastAz = 0,
      lastY = -Infinity
    for (let lat = 90; lat >= -90; lat -= 0.5) {
      const p = { ...startingPoint('south', 2026), lat }
      const frame = tourSky(p, 2026, aspect < 0.9)
      const lens = tourLens(p, frame, lights, aspect)
      const polaris = position(frame, 11767)
      expect(Math.abs(polaris.alt - lat)).toBeLessThan(0.7)
      if (lat >= 0) {
        const { y } = project(lens, aspect, polaris.ray)
        expect(y).toBeGreaterThan(lastY)
        expect(y).toBeGreaterThan(aspect < 0.9 ? 0.31 : 0.16)
        lastY = y
      }
      if (lat === 0) {
        expect(polaris.apparent).toBeGreaterThan(0)
        expect(polaris.apparent).toBeLessThan(1.2)
      }
      if (lat === -54 || lat === -90)
        for (const star of [direction(-80.9, -69.75), direction(-13.2, -72.8), direction(-186.6, -60)]) {
          const { ray, apparent } = horizontal(rotate(frame.rotation, star))
          const q = project(lens, aspect, ray)
          expect(apparent).toBeGreaterThan(6)
          expect(q.x).toBeGreaterThan(0.035)
          expect(q.x).toBeLessThan(0.965)
          expect(q.y).toBeGreaterThan(0.19)
          expect(q.y).toBeLessThan(0.74)
        }
      expect(lens.az - lastAz).toBeLessThan(4.6)
      lastAz = lens.az
    }
  }
})

it('remembers when and where each district was reached, even if a finger retraces the roofs', () => {
  const districts = new Pollution()
  expect(districts.wipe(0.29, 0.62, 0.04, 2, 0.75)).toBe(true)
  const { revision } = districts
  expect(districts.wipe(0.53, 0.46, 0.03, 2.1, 0.62)).toBe(false)
  expect(districts.revision).toBe(revision)
  const centre = 4 * Math.floor(BINS / 2)
  expect(districts.swept.slice(centre, centre + 4)).toEqual(new Float32Array([2, 0.75, 0.29, 0.62]))
  districts.wipe(0.98, 0.39, 0.06, 2.5, 0.625)
  expect(districts.revision).toBeGreaterThan(revision)
  expect(districts.swept[centre]).toBe(2)
  expect(districts.swept.slice(-4)).toEqual(new Float32Array([2.5, 0.625, 0.39, 0.98]))
  expect(districts.settlingUntil).toBeCloseTo(3.19)
  districts.wipe(0.1, 0.1, 0.03, 3, 0.69)
  const tap = 4 * Math.floor(0.1 * BINS)
  expect(districts.swept.slice(tap, tap + 4)).toEqual(new Float32Array([3, 0.69, 0.1, 0.1]))
  const { mask } = districts
  districts.settle()
  expect(districts.mask).toBe(mask)
  expect(districts.settlingUntil).toBeLessThan(0)
  expect(districts.swept.every(t => t < 0)).toBe(true)
})

it('links all thirty stars of the dragon in mansion order, and keeps the three summer stars separate', () => {
  const names = (day: number, west = false) => group(day, west).map(s => s.zh)
  expect(names(204)).toEqual(['角宿', '亢宿', '氐宿', '房宿', '心宿', '尾宿', '箕宿', '牛郎', '织女', '天津四'])
  expect(names(28)).toEqual(['参宿', '觜宿', '毕宿', '昴宿', '井宿'])
  expect(names(204, true)).toEqual(['天蝎座', '人马座', '天琴座', '天鹰座', '天鹅座'])
  expect(names(28, true)).toEqual(['猎户座', '金牛座', '双子座', '大犬座'])
  const membership = (s: (typeof dragon)[number]) => new Set(s.paths.flat()).size
  expect(dragon.map(membership)).toEqual([2, 4, 4, 4, 3, 9, 4])
  expect(winter.map(membership)).toEqual([7, 3, 8, 7, 8])
  expect(summerStars.map(s => s.anchor)).toEqual([97649, 91262, 102098])
  for (const [i, [a, b]] of bridges.entries()) {
    expect(dragon[i].paths.flat()).toContain(a)
    expect(dragon[i + 1].paths.flat()).toContain(b)
  }
})

it('fades old strokes, then draws the new figures once in 1.5 seconds of foreground time', () => {
  const ink = new SkyLines()
  expect(ink.layers(28, false)[0].ink).toBe(1)
  expect(ink.drawing).toBe(false)
  expect(ink.layers(204, false, 1000)[0].figures).toBe(winter)
  expect(ink.layers(205, false, 1120)[0].opacity).toBeCloseTo(0.5)
  expect(ink.layers(305, true, 1180)[0].opacity).toBeLessThan(0.5)
  expect(ink.layers(203, false, 1240)[0].ink).toBe(0)
  expect(ink.layers(204, false, 1870)[0].ink).toBeCloseTo(0.5)
  ink.resume(5000)
  expect(ink.layers(205, false, 6870)[0].ink).toBeCloseTo(0.5)
  expect(ink.drawing).toBe(true)
  expect(ink.layers(204, false, 7500)[0].ink).toBe(1)
  expect(ink.drawing).toBe(false)
  expect(ink.layers(204, true, 7620)[0].figures).toBe(group(204, false))
  expect(ink.layers(204, true)[0]).toMatchObject({ figures: group(204, true), ink: 1, opacity: 1 })
  expect(ink.drawing).toBe(false)
})

it('inverts Orion in Sydney and puts the rising star HIP 30867 on an almost vertical path in Quito', () => {
  const at = (name: 'sydney' | 'quito', offset = 0) => {
    const { site, ms } = destination(name)
    return skyAt(new Date(ms + offset), site.lat, site.lon)
  }
  const feetAboveHead = (frame: typeof sky) => position(frame, 24436).alt - position(frame, 26207).alt
  expect(feetAboveHead(at('sydney'))).toBeGreaterThan(17)
  expect(feetAboveHead(skyAt(new Date(seasonTime(2026, 28)), shanghai.lat, shanghai.lon))).toBeLessThan(-17)
  const past = position(at('quito', -40 * 60_000), 30867)
  const now = position(at('quito'), 30867)
  expect(past.alt).toBeLessThan(0)
  expect(now.alt).toBeGreaterThan(8)
  expect(Math.abs(now.az - past.az)).toBeLessThan(0.04)
})

it('every outline addresses a catalogued star and Chinese and Western seasonal anchors agree', () => {
  for (const shape of [...chinese, ...western]) {
    expect(shape.paths.flat()).toContain(shape.anchor)
    for (const id of shape.paths.flat()) expect(field.find(id).hip).toBe(id)
  }
  const which = (name: string) => [...chinese, ...western].find(f => f.zh === name)!.anchor
  expect(which('心宿')).toBe(which('天蝎座'))
  expect(which('参宿')).toBe(which('猎户座'))
  expect(daysInYear(2024)).toBe(366)
  for (const day of [28, 193]) {
    const p = { ...startingPoint('seasons', 2026), day }
    const f = tourSky(p, 2026, false)
    expect(seasonTime(2026, day)).toBe(+f.time.date)
    expect(f.time.date.getUTCHours() + 8).toBe(21)
    const top = position(f, day === 28 ? 26311 : 80763)
    const other = position(f, day === 28 ? 80763 : 26311)
    expect(Math.abs(top.az - 180)).toBeLessThan(6)
    expect(top.alt).toBeGreaterThan(30)
    expect(other.alt).toBeLessThan(0)
  }
})

it('propagates the equatorial pole in fixed J2000 axes and includes stellar proper motion', () => {
  expect(angle(northPole(2000), [0, 0, 1])).toBeLessThan(0.00001)
  for (let year = oldest; year <= newest; year += 50) {
    expect(Math.hypot(...northPole(year))).toBeCloseTo(1, 10)
    expect(angle(northPole(year), northPole(year + 1))).toBeLessThan(0.007)
  }
  for (const [hip, year, expected] of [
    [68756, thubanYear, 0.09866],
    [68756, -2796, 0.0976],
    [68756, -2599, 1.1186],
    [11767, 2102, 0.4604],
    [91262, 13597, 5.69],
  ] as const) {
    const f = tourSky({ ...startingPoint('ages', 2026), year }, 2026, true)
    const offset = angle(northPole(year), starVector(f, field.find(hip)))
    expect(offset).toBeCloseTo(expected, 2)
    expect(poleStar(year)?.hip).toBe(hip)
  }
})
it('keeps a right-handed sky throughout ordinary rotations and a half turn', () => {
  const a = [1, 0, 0, 0, 1, 0, 0, 0, 1]
  for (const b of [[-1, 0, 0, 0, -1, 0, 0, 0, 1], sky.rotation]) {
    const midway = betweenSkies(a, b, 0.5)
    for (const v of [direction(0, 0), direction(125, 24), direction(45, 70)]) {
      const next = rotate(midway, v)
      expect(Math.hypot(...next)).toBeCloseTo(1, 12)
      expect(dot(rotate(midway, next), rotate(b, v))).toBeCloseTo(1, 10)
    }
  }
})

it('picks the actual projected star, the Moon, the Sun and Venus in their fields', () => {
  for (const [ms, lat, lon, body] of [
    ['2026-12-29T13:00Z', 31.23333, 121.46667, 32349],
    ['2026-12-29T04:00Z', 31.23333, 121.46667, Body.Sun],
    ['2026-07-18T01:00Z', 40.71417, -74.00639, Body.Moon],
    ['2026-07-18T01:00Z', 40.71417, -74.00639, Body.Venus],
  ] as const) {
    const f = skyAt(new Date(ms), lat, lon),
      l = lightsAt(f)
    const ray = typeof body === 'number' ? position(f, body).ray : bodyAt(f, body).ray
    for (const [w, h] of [
      [1440, 900],
      [390, 844],
    ]) {
      const view = tourLens(startingPoint('free', 2026), f, l, w / h)
      const { x, y } = project(view, w / h, ray)
      expect(dot(rotate(basis(view), unproject(view, w, h, x * w, y * h)), ray)).toBeCloseTo(1, 10)
      const result = pick(field, f, l, view, w, h, false, { x: x * w, y: y * h })
      expect(result && ('star' in result ? result.star.hip : result.body)).toBe(body)
      expect(pick(field, f, l, view, w, h, false, { x: x * w, y: y * h }, () => true)).toBeUndefined()
    }
  }
})

it('keeps at least one readable seasonal asterism each evening in both languages', () => {
  // Collect labels from the same line and label placement pass as the renderer.
  // A projected anchor alone does not guarantee a usable outline or space for its name.
  for (const [w, h] of [
    [390, 844],
    [360, 640],
    [1440, 900],
    [844, 390],
    [667, 375],
  ]) {
    for (const en of [false, true]) {
      const labels: string[] = []
      const noop = () => {}
      const context = {
        save: noop,
        restore: noop,
        clearRect: noop,
        stroke: noop,
        fill: noop,
        arc: noop,
        quadraticCurveTo: noop,
        bezierCurveTo: noop,
        beginPath: noop,
        moveTo: noop,
        lineTo: noop,
        measureText: (name: string) => ({ width: name.length * (en ? 7.14 : 14) }),
        strokeText: noop,
        globalAlpha: 1,
        fillText(text: string) {
          if (this.globalAlpha > 0.35) labels.push(text)
        },
      }
      const marks = new Annotations(
        { clientWidth: w, clientHeight: h, getContext: () => context } as unknown as HTMLCanvasElement,
        en,
        2026,
      )
      const missed: number[] = []
      for (let day = 0; day < 365; day++) {
        const p = { ...startingPoint('seasons', 2026), day }
        const frame = tourSky(p, 2026, w / h < 0.9),
          view = tourLens(p, frame, lights, w / h)
        labels.length = 0
        marks.draw(frame, view, field, p, { western: en, lines: false, city: false, galaxy: true, red: false }, 1)
        if (labels.length === 0 || labels.length > (en ? 5 : 10)) missed.push(day)
        if (day === 28 || day === 204) {
          expect(labels, [w, h, day].join(' ')).toEqual(group(day, en).map(v => en ? v.en : v.zh))
        }
        if (day === 193) expect(labels).toContain(en ? 'Scorpius' : '心宿')
      }
      expect(missed, w + ' ' + (en ? 'en' : 'zh')).toEqual([])
    }
  }
})

it('does not introduce a 1900-year jump when a shared date uses an early civil year', () => {
  expect(daysInYear(0)).toBe(366)
  expect(daysInYear(99)).toBe(365)
  expect(new Date(seasonTime(1, 0)).getUTCFullYear()).toBe(1)
})

it('skips only complete rings that remain outside the refracted camera in both hemispheres', () => {
  for (const latitude of [-89, -34, 0, 31.23, 85]) {
    const origin = skyAt(sky.time.date, latitude, shanghai.lon)
    const geometry = trailGeometry(field.trails, origin)
    const points = geometry.vertices
    for (const aspect of [390 / 844, 1.6, 844 / 390]) {
      const camera = tourLens(startingPoint('trails', 2026), origin, lights, aspect)
      const n = geometry.count(origin, camera, aspect)
      expect(n).toBeGreaterThan(0)
      if (latitude === 31.23 && aspect < 1.7) expect(n).toBeLessThan(1500)
      // Sampling across declination, check a 24-h sweep for each rejected ring.
      const pole = origin.pole
      const meridian: Vec = [-pole[2], 0, pole[0]]
      for (let i = 5 * n; i < points.length; i += 5 * 9) {
        const position = rotate(origin.rotation, [points[i], points[i + 1], points[i + 2]])
        const k = dot(position, pole),
          r = Math.sqrt(1 - k * k)
        for (let t = 0; t < 360; t += 7) {
          const v = r * Math.cos(t * RAD)
          const p = horizontal([pole[0] * k + meridian[0] * v, r * Math.sin(t * RAD), pole[2] * k + meridian[2] * v])
          if (p.apparent < 0) continue
          const { x, y } = project(camera, aspect, p.ray)
          if (x >= 0 && x <= 1 && y >= 0 && y <= 1) throw Error('A visible star would lose its trail')
        }
      }
      expect(geometry.count({ ...origin, rotation: [...origin.rotation] }, camera, aspect)).toBe(points.length / 5)
    }
  }
})
