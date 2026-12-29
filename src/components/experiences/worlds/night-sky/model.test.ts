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

// JPL Horizons, site coord@399, Gregorian calendar, quantity 4. These
// dates, sites and topocentric angles are independent of the orbit fit.
// Targets 1, 2, 4, 5, 6 are DE441 system barycentres for the long
// interval where Horizons does not supply the planet centres.
it.each([
  ['-002999-02-25T06:32Z',-15.86,144.93,Body.Mercury,251.727932,11.382784],
  ['-002999-02-25T06:32Z',-15.86,144.93,Body.Venus,262.022403,25.899060],
  ['-002999-02-25T06:32Z',-15.86,144.93,Body.Mars,310.886468,57.338879],
  ['-002999-02-25T06:32Z',-15.86,144.93,Body.Jupiter,106.259903,-50.200435],
  ['-002999-02-25T06:32Z',-15.86,144.93,Body.Saturn,53.957807,21.334322],
  ['-002999-02-25T06:32Z',-15.86,144.93,Body.Sun,268.666853,32.203210],
  ['-002999-02-25T06:32Z',-15.86,144.93,Body.Moon,184.526519,-53.304864],
  ['-002599-06-21T02:30Z',29.979,31.134,Body.Mercury,53.475503,-18.437540],
  ['-002599-06-21T02:30Z',29.979,31.134,Body.Venus,26.609299,-38.163986],
  ['-002599-06-21T02:30Z',29.979,31.134,Body.Mars,107.083785,42.685425],
  ['-002599-06-21T02:30Z',29.979,31.134,Body.Jupiter,55.067823,-8.233628],
  ['-002599-06-21T02:30Z',29.979,31.134,Body.Saturn,210.510054,32.472799],
  ['-002599-06-21T02:30Z',29.979,31.134,Body.Sun,59.564026,-3.679923],
  ['-002599-06-21T02:30Z',29.979,31.134,Body.Moon,84.033593,18.071310],
  ['0000-11-08T02:50Z',-16.4,-71.53,Body.Mercury,195.561024,-64.902568],
  ['0000-11-08T02:50Z',-16.4,-71.53,Body.Venus,237.680564,-13.526364],
  ['0000-11-08T02:50Z',-16.4,-71.53,Body.Mars,290.778561,61.010613],
  ['0000-11-08T02:50Z',-16.4,-71.53,Body.Jupiter,134.339068,-67.645022],
  ['0000-11-08T02:50Z',-16.4,-71.53,Body.Saturn,56.938944,23.126021],
  ['0000-11-08T02:50Z',-16.4,-71.53,Body.Sun,218.586606,-48.039503],
  ['0000-11-08T02:50Z',-16.4,-71.53,Body.Moon,119.418951,-57.550647],
  ['1815-12-10T07:12Z',70.664,23.68,Body.Mercury,153.216763,-1.858542],
  ['1815-12-10T07:12Z',70.664,23.68,Body.Venus,179.740870,9.817101],
  ['1815-12-10T07:12Z',70.664,23.68,Body.Mars,11.288040,-10.651839],
  ['1815-12-10T07:12Z',70.664,23.68,Body.Jupiter,179.420275,8.143153],
  ['1815-12-10T07:12Z',70.664,23.68,Body.Saturn,85.758167,-21.613130],
  ['1815-12-10T07:12Z',70.664,23.68,Body.Sun,137.405526,-9.018676],
  ['1815-12-10T07:12Z',70.664,23.68,Body.Moon,27.134648,-21.941922],
  ['2195-07-24T22:03Z',69.6,18.9,Body.Mercury,322.183708,-5.315381],
  ['2195-07-24T22:03Z',69.6,18.9,Body.Venus,340.845954,-0.253235],
  ['2195-07-24T22:03Z',69.6,18.9,Body.Mars,73.365579,6.580999],
  ['2195-07-24T22:03Z',69.6,18.9,Body.Jupiter,270.917042,-7.473314],
  ['2195-07-24T22:03Z',69.6,18.9,Body.Saturn,190.137582,-2.336395],
  ['2195-07-24T22:03Z',69.6,18.9,Body.Sun,348.634479,-0.332140],
  ['2195-07-24T22:03Z',69.6,18.9,Body.Moon,140.542517,6.093985],
  ['3901-02-11T00:10Z',-30.01,-70.6,Body.Mercury,254.772042,-0.982555],
  ['3901-02-11T00:10Z',-30.01,-70.6,Body.Venus,231.302199,-20.223232],
  ['3901-02-11T00:10Z',-30.01,-70.6,Body.Mars,226.884468,-22.005655],
  ['3901-02-11T00:10Z',-30.01,-70.6,Body.Jupiter,87.202947,-7.419335],
  ['3901-02-11T00:10Z',-30.01,-70.6,Body.Saturn,207.877900,-33.049743],
  ['3901-02-11T00:10Z',-30.01,-70.6,Body.Sun,247.706683,-8.968338],
  ['3901-02-11T00:10Z',-30.01,-70.6,Body.Moon,353.766421,38.081010],
  ['5000-02-04T12:00Z',-33.87,151.22,Body.Mercury,224.893383,-27.577380],
  ['5000-02-04T12:00Z',-33.87,151.22,Body.Venus,255.462427,-14.953890],
  ['5000-02-04T12:00Z',-33.87,151.22,Body.Mars,275.496704,-3.664516],
  ['5000-02-04T12:00Z',-33.87,151.22,Body.Jupiter,285.817722,4.220062],
  ['5000-02-04T12:00Z',-33.87,151.22,Body.Saturn,281.571795,2.627086],
  ['5000-02-04T12:00Z',-33.87,151.22,Body.Sun,215.189081,-32.233410],
  ['5000-02-04T12:00Z',-33.87,151.22,Body.Moon,146.886580,-25.690719],
  ['2026-01-11T02:00Z',-89.5,42,Body.Moon,19.755654,12.852101],
  ['2026-06-20T15:10Z',89.9,141,Body.Sun,8.057788,23.334965],
  ['2027-04-03T16:35Z',-34.6,-58.45,Body.Mars,93.007644,-36.163303],
] as const)('checks %s at (%s, %s), %s', (iso,lat,lon,body,az,alt)=>{
  const result=bodyAt(skyAt(new Date(iso),lat,lon),body)
  close(result.az,az)
  close(result.alt,alt)
})
