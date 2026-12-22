import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { expect, it } from 'vitest'
import { annualTexture, emptyWeather, gaugeWithout, GRID, heightsKm, insideExperiment, jiangnan, mixWeather, places, pressedHeight, RAIN_FULL, SEMI_ARID, shareLeft, unpack, windAt, yearly } from './model'

const load = (id: string) => unpack(new Uint8Array(gunzipSync(readFileSync(`src/components/experiences/worlds/no-tibet/data/${id}.bin.gz`))))
const models = ['fgoals', 'fio'] as const

it('agrees in both simulations: about a third less rain, nowhere near a desert', () => {
  for (const id of models) {
    expect(shareLeft(id)).toBeGreaterThan(0.63)
    expect(shareLeft(id)).toBeLessThan(0.7)
    expect(jiangnan[id].flat.driestYear).toBeGreaterThan(SEMI_ARID)
    expect(gaugeWithout(id)).toBeGreaterThan(1.8 * places.beijing)
    expect(Math.abs(yearly(jiangnan[id].now.daily) - jiangnan[id].now.annual)).toBeLessThan(4)
  }
})

it('loses the rain in February to June, not at the height of summer', () => {
  for (const id of models) {
    const { now, flat } = jiangnan[id]
    for (let month = 1; month <= 5; month += 1) expect(flat.daily[month]!).toBeLessThan(now.daily[month]! * 0.65)
    for (const month of [6, 7]) expect(flat.daily[month]!).toBeGreaterThan(now.daily[month]!)
  }
})

it('keeps the grids true to the averages they were made from', () => {
  for (const id of models) {
    const grids = load(id)
    expect(grids.length).toBe(72 * GRID.width * GRID.height)
    const weather = emptyWeather()
    for (const [press, key] of [[0, 'now'], [1, 'flat']] as const) {
      mixWeather(grids, press, 3, weather)
      let sum = 0, weight = 0
      for (let lat = 27; lat <= 32; lat += 1) for (let x = 67; x <= 73; x += 1) {
        const w = Math.cos(lat * Math.PI / 180), q = weather.rain[((lat - GRID.south) * GRID.width + x) * 4]! / 255
        sum += w * q * q * RAIN_FULL; weight += w
      }
      expect(sum / weight).toBeCloseTo(jiangnan[id][key].daily[3]!, 0)
    }
  }
})

it('stops low wind at the plateau until the plateau is pressed down', () => {
  const grids = load('fgoals'), weather = emptyWeather()
  mixWeather(grids, 0, 3, weather)
  expect(windAt(weather, 88, 33)).toBeNull()
  mixWeather(grids, 1, 3, weather)
  expect(windAt(weather, 88, 33)).not.toBeNull()
  expect(annualTexture(grids).length).toBe(GRID.width * GRID.height * 4)
})

it('caps the mountains the experiment caps and leaves the rest', () => {
  expect(insideExperiment(88, 33)).toBe(true)
  expect(insideExperiment(38, 10)).toBe(false)
  expect(pressedHeight(5, 1)).toBe(0.5)
  expect(pressedHeight(0.2, 1)).toBe(0.2)
})

it('has real terrain: a plateau above 4 km, and Jiangnan near sea level', () => {
  const km = heightsKm(new Uint8Array(gunzipSync(readFileSync('src/components/experiences/worlds/no-tibet/data/height.bin.gz'))), 768)
  expect(km.length).toBe(768 * 350)
  const at = (lon: number, lat: number) => km[Math.floor((57 - lat) / 57 * 350) * 768 + Math.floor((lon - 25) / 125 * 768)]!
  expect(at(88, 33)).toBeGreaterThan(4.3)
  expect(at(120, 31.5)).toBeLessThan(0.1)
})
