import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { Body } from 'astronomy-engine'
import { expect, it } from 'vitest'
import { Annotations, poleStar } from './annotations'
import { basis, project, unproject } from './camera'
import { Field, trailGeometry } from './field'
import { bodyAt, direction, dot, horizontal, lightsAt, RAD, rotate, skyAt, starVector, type Vec } from './model'
import { chinese, western } from './patterns'
import { BINS, cityAzimuth, extinction, limitingMagnitude, Pollution } from './pollution'
import { northPole } from './precession'
import { pick } from './targets'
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
const field = new Field(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer, sky)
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
        beginPath: noop,
        moveTo: noop,
        lineTo: noop,
        measureText: (name: string) => ({ width: name.length * (en ? 7.14 : 14) }),
        globalAlpha: 1,
        fillText(text: string) {
          if (this.globalAlpha > 0.35) labels.push(text)
        },
      }
      const marks = new Annotations(
        { clientWidth: w, clientHeight: h, getContext: () => context } as unknown as HTMLCanvasElement,
        en,
      )
      const missed: number[] = []
      for (let day = 0; day < 365; day++) {
        const p = { ...startingPoint('seasons', 2026), day }
        const frame = tourSky(p, 2026, w / h < 0.9),
          view = tourLens(p, frame, lights, w / h)
        labels.length = 0
        marks.draw(frame, view, field, p, { western: en, lines: false, city: false, galaxy: true, red: false }, 1)
        if (labels.length === 0 || labels.length > 2) missed.push(day)
        if (day === 28) expect(labels).toContain(en ? 'Orion' : '参宿')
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
