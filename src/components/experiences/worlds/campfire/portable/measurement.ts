import { decodeSample, type FieldId, type Reading, type Vec3 } from '../fields'
import { FUEL_PLANE, type FastMeasurement, type InstantMeasurement } from '../measurements'
import { AGE, BED, clamp, D, F, Grid, HEAT, interpolate, ROOM, S, SMOKE, STRIDE, T, U, V, W } from './grid'
import type { Plume } from './solver'

/** Centre differences, using the actual spacing for one-sided samples on the boundary. */
export function rotation(grid: Grid, field: Float32Array, i: number): Vec3 {
  const { n, h, plane } = grid
  const dx = i % n, dy = Math.floor(i / n) % h, dz = Math.floor(i / plane)
  const diff = (axis: number, coord: number, size: number, offset: number) => {
    const a = coord === 0 ? i : i - axis
    const b = coord === size - 1 ? i : i + axis
    return (field[b * STRIDE + offset] - field[a * STRIDE + offset]) * axis / (b - a)
  }
  return [
    diff(n, dy, h, W) - diff(plane, dz, n, V),
    diff(plane, dz, n, U) - diff(1, dx, n, W),
    diff(1, dx, n, V) - diff(n, dy, h, U),
  ]
}

export function probe({ grid, field, time }: Pick<Plume, 'grid' | 'field' | 'time'>, p: Vec3): Reading | null {
  const [x, y, z] = p
  if (!p.every(Number.isFinite) || Math.abs(x) > .6 || y < 0 || y > 1.8 || Math.abs(z) > .6) return null
  const i = grid.cell(...p)
  const sample = new Float32Array(STRIDE)
  const { dx } = grid
  interpolate(grid, field, (x + .6) / dx - .5, y / dx - .5, (z + .6) / dx - .5, sample, 0)
  const raw = [
    sample[T] / 1000, sample[F], sample[S], sample[HEAT] / 10000,
    sample[D], sample[AGE], sample[SMOKE], sample[BED],
    sample[U], sample[V], sample[W], 0, ...rotation(grid, field, i), 0, 0, 0, grid.solid[i],
  ]
  return decodeSample(raw, p, time, dx)
}

export function fieldAt(grid: Grid, field: Float32Array, i: number, which: FieldId) {
  const p = i * STRIDE
  switch (which) {
    case 'temperature': return ROOM + field[p + T]
    case 'heat': return field[p + HEAT]
    case 'soot': return field[p + S]
    case 'fuel': return field[p + F] * 100
    case 'air': return Math.max(0, 1 - field[p + F] - field[p + D]) * 100
    case 'speed': return Math.hypot(field[p + U], field[p + V], field[p + W])
    case 'vorticity': return Math.hypot(...rotation(grid, field, i)) / grid.dx
    case 'age': return 1000 * field[p + AGE] / Math.max(.0001, field[p + F] + field[p + D])
  }
}

export function fastSample(sim: Plume): FastMeasurement {
  const { grid, field, time, chemicalKw, tip } = sim
  const mid = (grid.n - 1) * .5, one = new Float32Array(1)
  const temperature = (y: number) => {
    interpolate(grid, field, mid, y / grid.dx - .5, mid, one, 0, 1)
    return ROOM + one[0]
  }
  return { time, chemicalKw, tip, lower: temperature(.25), value: temperature(.5), upper: temperature(.8) }
}

/** Use the same temperature/young-reaction and soot thresholds as meters.js.
 * Every returned point is a centre of an occupied cell in this exact frame. */
export function inspect(sim: Plume, spark: InstantMeasurement['spark']): InstantMeasurement {
  const { field, grid, time, tip, chemicalKw, thermalKw } = sim
  const { n, h, dx, solid, edge } = grid
  const layerOccupancy = Array<number>(h).fill(0)
  let rawTip = 0, maxTemperature = ROOM, topTemperature = ROOM, hotTop = 0
  let tipIndex = -1, strength = 0, root = -1, yellow = -1, smoke = -1
  let rootValue = 0, yellowValue = 0, smokeValue = .00001
  for (let i = 0, p = 0; i < grid.length; i++, p += STRIDE) {
    if (solid[i]) continue
    const layer = Math.floor(i / n) % h
    const y = (layer + .5) * dx
    const t = ROOM + field[p + T], soot = field[p + S], q = field[p + HEAT]
    maxTemperature = Math.max(t, maxTemperature)
    if (layer >= h - 2) topTemperature = Math.max(t, topTemperature)
    if (t > 600) hotTop = Math.max(hotTop, y)
    const age = field[p + AGE] / Math.max(.0001, field[p + F] + field[p + D])
    const flame = (t > 1000 && soot > .02) || (t > 900 && q > 3000 && age < .05)
    if (flame) {
      rawTip = Math.max(rawTip, y - FUEL_PLANE)
      const tv = ROOM + field[p + T] * edge[i]
      if ((tv > 1000 && soot * edge[i] > .02) || (tv > 900 && q * edge[i] > 3000 && age < .05)) {
        layerOccupancy[layer] = 1
        if (y >= tip + FUEL_PLANE - .5 * dx) {
          const value = (tv - 600) * soot + q / 1000
          if (value > strength) { tipIndex = i; strength = value }
        }
      }
    }
    if (y > .07 && y < .5 && t > 900 && q > 0) {
      const value = q * Math.exp(-soot * 12 - age / .045)
      if (value > rootValue) { root = i; rootValue = value }
    }
    if (y > .15 && y < 1 && soot * (t - 1000) > yellowValue) {
      yellow = i; yellowValue = soot * (t - 1000)
    }
    if (y > .4 && !flame && field[p + SMOKE] > smokeValue) { smoke = i; smokeValue = field[p + SMOKE] }
  }
  const point = (i: number) => i < 0 ? null : grid.centre(i)
  return {
    time, layerOccupancy, dx, chemicalKw, thermalKw, tip, rawTip, centerTemperature: fastSample(sim).value,
    root: point(root), yellow: point(yellow), smoke: point(smoke), tipPosition: point(tipIndex),
    hotTop, topTemperature, maxTemperature, spark,
  }
}

/** Visual texture only. Probes always keep the full floating-point values. */
export function textureData(grid: Grid, field: Float32Array, out: Uint8Array) {
  for (let i = 0, p = 0, q = 0; i < grid.length; i++, p += STRIDE, q += 4) {
    const k = grid.edge[i] * 255
    out[q] = clamp(field[p + T] / 1807) * k
    out[q + 1] = clamp(field[p + S] / 1.2) * k
    out[q + 2] = clamp(field[p + HEAT] / 18000) * k
    out[q + 3] = clamp(field[p + SMOKE] * 36) * k
  }
  return out
}
