import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { Body } from 'astronomy-engine'
import { describe, expect, it } from 'vitest'
import {
  bodyAt, catalogue, direction, dot, horizontal, lightsAt, RAD, readStar, RECORD,
  rotate, SIDEREAL_MS, skyAt, spinFrom, starVector, wrap, type Vec,
} from './model'

const file = readFileSync(resolve(import.meta.dirname, 'art/hip.bin'))
const buffer = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer
const view = new DataView(buffer)
const stars = Array.from({ length: view.byteLength / RECORD }, (_, i) => readStar(view, i))
const position = (hip: number) => stars.findIndex(s => s.hip === hip)

it('keeps the entire V ≤ 6.5 sample, ids, colour and the sort order used for trail cutoffs', () => {
  expect(stars).toHaveLength(19054)
  expect(stars.filter(s => s.mag <= 6.5)).toHaveLength(8874)
  expect(stars.every((s,i) => s.hip > 0 && s.hip <= 120404 && (i === 0 || stars[i-1].mag <= s.mag))).toBe(true)
  expect(new Set(stars.map(s => s.hip)).size).toBe(stars.length)
  expect(stars[0]).toMatchObject({ hip: 32349, mag: -1.44, bv: 0 })
  expect(stars[position(27989)].bv).toBe(1.5)
  expect(stars[position(80763)].bv).toBeGreaterThan(1.5)
})

// One date, site, USNO celestial navigation star (HIP, Zn, Hc, Refr) and
// JPL Horizons topocentric object (id, azimuth, elevation, illuminated %) per row.
// The reference values were fetched separately, not calculated by Astronomy Engine.
const samples: [string, number, number, number, number, number, number, Body, number, number, number][] = [
  ['1901-03-15T04:10', -33.45, -70.667, 32349, 269.725995, 30.771920, -.027711, Body.Mars, 342.158188, 37.980411, 97.92385],
  ['1928-02-12T12:47', 35.65, 139.75, 11767, 358.673842, 35.660243, -.023037, Body.Jupiter, 281.605771, -14.773986, 99.56294],
  ['1945-10-17T18:33', -26.2, 28.05, 7588, 145.34077, 42.132817, -.018299, Body.Moon, 29.410395, 75.421607, 83.45195],
  ['1969-07-21T02:56', 21.31, -157.86, 69673, 89.008292, 63.028033, -.008433, Body.Jupiter, 190.287355, 69.189737, 99.31132],
  ['1987-02-24T05:30', -29.258, -70.734, 71683, 147.485466, 42.435787, -.018106, Body.Moon, 128.914015, -9.593588, 18.83252],
  ['1997-04-02T03:00', 39.95, -75.17, 37279, 241.994436, 36.385287, -.022437, Body.Mars, 157.889804, 54.729287, 98.72440],
  ['2000-01-01T12:00', 51.5, -.125, 91262, 183.915584, 77.261104, -.003737, Body.Sun, 179.097900, 15.460553, 100],
  ['2010-11-15T22:15', -1.28, 36.817, 27989, 69.31506, 65.006727, -.007724, Body.Moon, 269.975486, 10.422483, 69.92931],
  ['2024-04-08T18:13', 25.78, -104.19, 24436, 105.321044, 12.011611, -.074941, Body.Venus, 184.390399, 64.544493, 96.70325],
  ['2026-12-29T13:00', 31.23, 121.47, 21421, 133.805442, 70.025174, -.006019, Body.Saturn, 244.305749, 37.140187, 99.72625],
  ['2031-06-21T10:00', -33.87, 151.22, 60718, 199.325283, 57.149422, -.010701, Body.Mars, 4.303183, 70.463432, 91.65980],
  ['2045-08-12T09:35', -36.867, 174.767, 80763, 281.922434, 61.274927, -.009082, Body.Jupiter, 80.146657, 27.893895, 99.88528],
]
function close(actual: number, reference: number) {
  expect(Math.abs(wrap(actual - reference + 180) - 180)).toBeLessThan(.1)
}

describe.each(samples)('%s at %s, %s', (date, lat, lon, hip, zn, hc, refr, body, az, alt, percent) => {
  const sky = skyAt(new Date(date + 'Z'), lat, lon)
  it('compares the rendered star with USNO before and after refraction', () => {
    const v = starVector(sky, stars[position(hip)])
    const star = horizontal(rotate(sky.rotation, v))
    close(star.az, zn)
    close(star.alt, hc)
    close(star.apparent, hc - refr)
  })
  it('compares ' + body + ' with Horizons, airless, centre of body', () => {
    const p = bodyAt(sky, body)
    close(p.az, az)
    close(p.alt, alt)
    if (body === Body.Moon) expect(Math.abs(lightsAt(sky).fraction * 100 - percent)).toBeLessThan(.1)
  })
})

it('handles inferior conjunction, including a nearly unlit Moon', () => {
  const mercury = bodyAt(skyAt(new Date('2019-11-11T15:17Z'), -23.55, -46.63), Body.Mercury)
  close(mercury.az, 313.458367)
  close(mercury.alt, 81.297575)
  const { moon, fraction } = lightsAt(skyAt(new Date('2024-04-08T18:13Z'), 25.78, -104.19))
  close(moon.az, 147.382419)
  close(moon.alt, 68.824379)
  expect(fraction).toBeLessThan(.00001)
})

it('the GPU input puts Polaris just off the pole and follows the small circle through a sidereal day', () => {
  const sky = skyAt(new Date('2026-12-29T13:00Z'), 31.23, 121.47)
  const points = catalogue(buffer, sky), i = 5 * position(11767)
  const v: Vec = [points[i], points[i+1], points[i+2]]
  const p = rotate(sky.rotation, v)
  const radius = Math.acos(dot(p, sky.pole)) / RAD
  expect(radius).toBeGreaterThan(.5)
  expect(radius).toBeLessThan(.7)
  for (const t of [-1, -.7, -.5, 0, .25, .6, 1]) {
    const angle = spinFrom(sky.time, t * SIDEREAL_MS)
    expect(angle).toBeCloseTo(-2 * Math.PI * t, 5)
    const other = skyAt(new Date(sky.time.date.getTime() + t * SIDEREAL_MS), 31.23, 121.47)
    expect(dot(rotate(other.rotation, v), sky.pole)).toBeCloseTo(dot(p, sky.pole), 6)
  }
  expect(direction(90, 0)[1]).toBe(-1)
})

it('matches the Moon, Venus and the sunset sky in the New York twilight view', () => {
  // JPL Horizons Q4/Q10, 2026-07-17 21:00 EDT. See SOURCES.md.
  const sky = skyAt(new Date('2026-07-18T01:00Z'), 40.71417, -74.00639)
  const { sun, moon, fraction } = lightsAt(sky)
  const venus = bodyAt(sky, Body.Venus)
  close(moon.az, 261.685721)
  close(moon.alt, 16.123408)
  close(venus.az, 267.629857)
  close(venus.alt, 16.704049)
  close(sun.az, 305.104848)
  close(sun.alt, -6.511447)
  expect(Math.abs(fraction * 100 - 16.98264)).toBeLessThan(.1)
})
