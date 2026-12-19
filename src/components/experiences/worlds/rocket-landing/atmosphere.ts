/**
 * U.S. Standard Atmosphere, 1976, from -5 km to 86 km geometric altitude.
 *
 * Source: U.S. Standard Atmosphere, 1976, NOAA-S/T 76-1562 / NASA-TM-X-74335, Part 1
 * (constants, eqs. 18, 23, 33a/b, 42, 50) and Table 4 (layer bases).
 * https://ntrs.nasa.gov/citations/19770009539
 *
 * The standard defines seven layers in geopotential altitude H with a linear molecular-scale
 * temperature T_M(H). Pressure follows the hydrostatic equation, density the perfect-gas law,
 * and the speed of sound uses T_M (exact below 86 km). Base pressures are recomputed from
 * the sea-level value here rather than copied, and the tests compare them with Table 4.
 *
 * Simplifications, stated so the UI can say them:
 * - `temperature` is T_M. The kinetic temperature differs from it by at most 0.042 % between
 *   80 and 86 km (the M/M0 correction of the standard), and not at all below 80 km.
 * - Above 86 km the standard switches to a different model. This module extends the 86 km
 *   layer isothermally instead (示意). At 100 km that is about 3 % off the tabulated pressure,
 *   where drag on the stage is already negligible. `extrapolated` marks those values.
 */

/** Gas constant R*, N·m/(kmol·K). [SA] Part 1 (1976 value). */
export const R_STAR = 8314.32
/** Mean molecular weight of sea-level air, kg/kmol. [SA] */
export const M0 = 28.9644
/** Standard gravity, m/s². [SA] */
export const G0 = 9.80665
/** Effective Earth radius for the geopotential conversion, m. [SA] */
export const R0 = 6_356_766
/** Ratio of specific heats for air. [SA] */
export const GAMMA = 1.4
/** Sea-level pressure and temperature. [SA] */
export const P0 = 101_325
export const T0 = 288.15

/** Layer bases in geopotential metres and lapse rates in K per geopotential metre. [SA] Table 4 */
const LAYER_DEFINITIONS: ReadonlyArray<readonly [baseHeight: number, lapseRate: number]> = [
  [0, -0.0065],
  [11_000, 0],
  [20_000, 0.001],
  [32_000, 0.0028],
  [47_000, 0],
  [51_000, -0.0028],
  [71_000, -0.002],
  [84_852, 0],
]

export type AtmosphereLayer = {
  baseHeight: number
  lapseRate: number
  baseTemperature: number
  basePressure: number
}

const HYDROSTATIC = (G0 * M0) / R_STAR

function pressureInLayer(layer: AtmosphereLayer, geopotential: number): number {
  const dh = geopotential - layer.baseHeight
  if (layer.lapseRate === 0) {
    return layer.basePressure * Math.exp((-HYDROSTATIC * dh) / layer.baseTemperature)
  }
  const temperature = layer.baseTemperature + layer.lapseRate * dh
  return layer.basePressure * (layer.baseTemperature / temperature) ** (HYDROSTATIC / layer.lapseRate)
}

/** The eight layer bases with temperatures and pressures carried up from sea level. */
export const LAYERS: ReadonlyArray<AtmosphereLayer> = (() => {
  const layers: Array<AtmosphereLayer> = []
  let temperature = T0
  let pressure = P0
  for (let index = 0; index < LAYER_DEFINITIONS.length; index++) {
    const [baseHeight, lapseRate] = LAYER_DEFINITIONS[index]
    if (index > 0) {
      const below = layers[index - 1]
      temperature = below.baseTemperature + below.lapseRate * (baseHeight - below.baseHeight)
      pressure = pressureInLayer(below, baseHeight)
    }
    layers.push({ baseHeight, lapseRate, baseTemperature: temperature, basePressure: pressure })
  }
  return layers
})()

/** Top of the defined model: 86 km geometric = 84.852 km geopotential. */
export const MODEL_TOP_GEOMETRIC = 86_000

export function geopotentialAltitude(geometric: number): number {
  return (R0 * geometric) / (R0 + geometric)
}

export function geometricAltitude(geopotential: number): number {
  return (R0 * geopotential) / (R0 - geopotential)
}

export type AtmosphereState = {
  /** Geometric altitude, m. */
  altitude: number
  /** Geopotential altitude, m'. */
  geopotential: number
  /** Molecular-scale temperature T_M, K. */
  temperature: number
  pressure: number
  density: number
  speedOfSound: number
  /** True above 86 km, where the isothermal extension (示意) is used. */
  extrapolated: boolean
}

function layerFor(geopotential: number): AtmosphereLayer {
  for (let index = LAYERS.length - 1; index > 0; index--) {
    if (geopotential >= LAYERS[index].baseHeight) return LAYERS[index]
  }
  return LAYERS[0]
}

/** Standard atmosphere at a geometric altitude in metres (clamped below -5 km). */
export function standardAtmosphere(altitude: number): AtmosphereState {
  const geometric = Math.max(-5_000, altitude)
  const geopotential = geopotentialAltitude(geometric)
  const layer = layerFor(geopotential)
  const temperature = layer.baseTemperature + layer.lapseRate * (geopotential - layer.baseHeight)
  const pressure = pressureInLayer(layer, geopotential)
  return {
    altitude: geometric,
    geopotential,
    temperature,
    pressure,
    density: (pressure * M0) / (R_STAR * temperature),
    speedOfSound: Math.sqrt((GAMMA * R_STAR * temperature) / M0),
    extrapolated: geometric > MODEL_TOP_GEOMETRIC,
  }
}

/** Pressure only, for the thrust model. */
export function ambientPressure(altitude: number): number {
  const geopotential = geopotentialAltitude(Math.max(-5_000, altitude))
  return pressureInLayer(layerFor(geopotential), geopotential)
}
