/** The numbers behind the picture, kept apart from drawing so they can be tested. */
import climate from './data/climate.json'

export type ModelId = 'fgoals' | 'fio'
export const modelNames: Record<ModelId, string> = { fgoals: 'FGOALS-f3-L', fio: 'FIO-ESM-2-0' }

const daysInMonth = [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
export const yearly = (daily: readonly number[]) => daily.reduce((sum, rain, month) => sum + rain * daysInMonth[month]!, 0)

/** Rain over 27-32 N, 113-122 E, mm a day by month. */
export const jiangnan = {
  fgoals: { now: climate.fgoals.amip, flat: climate.fgoals.tip },
  fio: { now: climate.fio.amip, flat: climate.fio.tip },
  observed: climate.observed,
}
export const places = climate.places

/** Share of the year's rain that is left once the mountains are pressed down. */
export const shareLeft = (model: ModelId) => jiangnan[model].flat.annual / jiangnan[model].now.annual
/** What the gauges would read: today's measured rain times the share the simulation leaves. */
export const gaugeWithout = (model: ModelId) => Math.round(jiangnan.observed.annual * shareLeft(model) / 10) * 10

/** Jiangnan rain on any day of the blend, mm a day. */
export function rainOn(model: ModelId, month: number, press: number) {
  const m = ((month % 12) + 12) % 12, a = Math.floor(m), b = (a + 1) % 12, t = m - a
  const of = ({ daily }: { daily: readonly number[] }) => daily[a]! * (1 - t) + daily[b]! * t
  return of(jiangnan[model].now) * (1 - press) + of(jiangnan[model].flat) * press
}

/** Mean annual rain below these counts as arid and semi-arid (Liu et al. 2015). */
export const ARID = 200, SEMI_ARID = 400

// ---- Climate grids -------------------------------------------------------
export const GRID = { west: 30, south: -10, stepX: 1.25, stepY: 1, width: 105, height: 71 }
const CELLS = GRID.width * GRID.height
/** Rain is stored as a square root so that drizzle keeps its detail; 255 is 30 mm a day. */
export const RAIN_FULL = 30
export type Grids = Uint8Array

/** Undoes the neighbour differences of data/build.py. */
export function unpack(delta: Uint8Array): Grids {
  const out = new Uint8Array(delta.length)
  for (let row = 0; row < delta.length; row += GRID.width) {
    let sum = 0
    for (let x = 0; x < GRID.width; x += 1) { sum = (sum + delta[row + x]!) & 255; out[row + x] = sum }
  }
  return out
}

/** Terrain in km: high bytes, then low bytes, of neighbour differences in steps of 8 m. */
export function heightsKm(bytes: Uint8Array, width: number): number[] {
  const count = bytes.length / 2, out = new Array<number>(count)
  let sum = 0
  for (let i = 0; i < count; i += 1) {
    if (i % width === 0) sum = 0
    sum = (sum + bytes[i]! * 256 + bytes[count + i]!) & 65535
    out[i] = sum * 0.008
  }
  return out
}

const plane = (flat: 0 | 1, kind: 0 | 1 | 2, month: number) => (flat * 36 + kind * 12 + month) * CELLS

export type Weather = { rain: Uint8Array; u: Float32Array; v: Float32Array; open: Uint8Array }
export const emptyWeather = (): Weather => ({
  rain: new Uint8Array(CELLS * 4), u: new Float32Array(CELLS), v: new Float32Array(CELLS), open: new Uint8Array(CELLS),
})

/**
 * Weather for any moment and any press. Only press 0 and press 1 were simulated;
 * in between the two results are blended in a straight line.
 * `month` runs 0-12, whole numbers are mid-January, mid-February and so on.
 */
export function mixWeather(grids: Grids, press: number, month: number, out: Weather) {
  const m = ((month % 12) + 12) % 12
  const first = Math.floor(m), next = (first + 1) % 12, t = m - first
  const weights = [(1 - press) * (1 - t), (1 - press) * t, press * (1 - t), press * t]
  const at = (kind: 0 | 1 | 2) => [plane(0, kind, first), plane(0, kind, next), plane(1, kind, first), plane(1, kind, next)]
  const rain = at(0), u = at(1), v = at(2)
  for (let cell = 0; cell < CELLS; cell += 1) {
    let r = 0, east = 0, north = 0, open = 0
    for (let k = 0; k < 4; k += 1) {
      const w = weights[k]!
      if (w === 0) continue
      const q = grids[rain[k]! + cell]!
      r += w * q * q
      const a = grids[u[k]! + cell]!, b = grids[v[k]! + cell]!
      // Zero marks air that is inside a mountain.
      if (a !== 0) { east += w * (a - 128) / 5; north += w * (b - 128) / 5; open += w }
    }
    out.rain[cell * 4] = Math.round(Math.sqrt(r))
    out.u[cell] = open > 0 ? east / open : 0
    out.v[cell] = open > 0 ? north / open : 0
    out.open[cell] = open > 0.5 ? 1 : 0
  }
}

/** Annual rain with (red) and without (green) the mountains, square root of mm over 4000. */
export function annualTexture(grids: Grids) {
  const out = new Uint8Array(CELLS * 4)
  for (let cell = 0; cell < CELLS; cell += 1) for (const flat of [0, 1] as const) {
    let total = 0
    for (let month = 0; month < 12; month += 1) total += (grids[plane(flat, 0, month) + cell]! / 255) ** 2 * RAIN_FULL * daysInMonth[month]!
    out[cell * 4 + flat] = Math.round(Math.sqrt(Math.min(1, total / 4000)) * 255)
  }
  return out
}

/** Wind at a point in m/s, or null outside the grid or inside a mountain. */
export function windAt(weather: Weather, lon: number, lat: number): [number, number] | null {
  const x = (lon - GRID.west) / GRID.stepX, y = (lat - GRID.south) / GRID.stepY
  const i = Math.floor(x), j = Math.floor(y)
  if (i < 0 || j < 0 || i >= GRID.width - 1 || j >= GRID.height - 1) return null
  const c = j * GRID.width + i
  if (!weather.open[Math.round(y) * GRID.width + Math.round(x)]) return null
  const fx = x - i, fy = y - j
  const mix = (f: Float32Array) => (f[c]! * (1 - fx) + f[c + 1]! * fx) * (1 - fy) + (f[c + GRID.width]! * (1 - fx) + f[c + GRID.width + 1]! * fx) * fy
  return [mix(weather.u), mix(weather.v)]
}

/** The region the experiment caps at 500 m, corners from Zhou et al. (2016), figure 5 and appendix B. */
export function insideExperiment(lon: number, lat: number) {
  if (lon < 25 || lon > 180 || lat > 75) return false
  if (lon < 40) return lat > 35 && lat < 45
  if (lon < 50) return lat > 25 && lat < 45
  if (lon < 70) return lat > 20
  if (lon < 90) return lat > 5
  return lat > 15
}
export const CAP_KM = 0.5
export const pressedHeight = (km: number, press: number) => km <= CAP_KM ? km : CAP_KM + (km - CAP_KM) * (1 - press)

/** One lap of the 30th parallel. Rain is the 1981-2010 mean of the half-degree cell. */
export type Stop = { id: keyof typeof climate.places; lon: number; lat: number; dry: boolean }
export const lap: readonly Stop[] = [
  { id: 'hangzhou', lon: 120.2, lat: 30.3, dry: false },
  { id: 'multan', lon: 71.5, lat: 30.2, dry: true },
  { id: 'basra', lon: 47.8, lat: 30.5, dry: true },
  { id: 'cairo', lon: 31.2, lat: 30, dry: true },
  { id: 'sahara', lon: 5, lat: 30, dry: true },
  { id: 'jacksonville', lon: -81.7, lat: 30.3, dry: false },
  { id: 'neworleans', lon: -90.1, lat: 30, dry: false },
  { id: 'sonora', lon: -112.5, lat: 30.3, dry: true },
]
