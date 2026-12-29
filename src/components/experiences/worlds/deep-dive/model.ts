/** Values and scope of the three-band approximation are documented in SOURCES.md.
 * Distances in metres, coefficients in inverse metres. Bands are ordered R, G, B. */
export const SIZE = [10.3, 4.4, 3.2] as const // length along X, height along Y, beam along Z
export const BANDS = [625, 550, 475] as const
export const KD = [0.3174, 0.0640, 0.0184] as const // Austin & Petzold, ocean type I
export const ABSORPTION = [0.2834, 0.0565, 0.0114] as const // Pope & Fry
export const SCATTERING = 0.037 // Petzold at 514 nm, used as a constant over the three bands.
export const EXTINCTION = ABSORPTION.map(a => a + SCATTERING)
export const MAX_DEPTH = 1000
export const COLOUR_DEPTH = 18
export const SCUBA = 332.35
export const PENGUIN = 564

export const clamp = (n: number, low = 0, high = 1) => Math.max(low, Math.min(high, n))
export function ease(from: number, to: number, x: number) {
  const u = clamp((x - from) / (to - from))
  return u * u * (3 - 2 * u)
}

export function sunlight(depth: number) {
  return KD.map(k => Math.exp(-k * Math.max(0, depth)))
}

export function transmission(path: number) {
  return EXTINCTION.map(c => Math.exp(-c * Math.max(0, path)))
}

// The same hand motion covers fewer metres near the surface, where red changes fastest.
const SCALE = 7
const SPAN = Math.log1p(MAX_DEPTH / SCALE)
export const travel = (depth: number) => Math.log1p(clamp(depth, 0, MAX_DEPTH) / SCALE) / SPAN
export const depthAt = (progress: number) => progress >= 1 ? MAX_DEPTH : SCALE * Math.expm1(SPAN * clamp(progress))
export const pushed = (depth: number, dy: number, height: number) =>
  depthAt(travel(depth) + dy / Math.max(460, height * 1.34))

export type Stop = 'surface' | 'red' | 'stars'
export const stopAt = (z: number): Stop => z < 8 ? 'surface' : z < 200 ? 'red' : 'stars'
export const STOPS = { surface: 0, red: COLOUR_DEPTH, stars: MAX_DEPTH } as const

/** Origin on the keel. The same coordinates place geometry, lights, glints and suspended particles. */
export const TUNNELS = [[-1.82, .94, .252], [-2.91, 3.50, .168], [2.59, 1.54, .187]] as const
export const SOURCE_X = -4.22
export const SOURCE_Y = 3.02
export const SOURCE_Z = 0.68
export const INNER_Z = 0.386
export const FLOOD_AXIS = [-1, -.38, .122] as const
export const TASK_AXIS = [-.46, -.89, -.09] as const
export const SUN = [-0.42, 0.82, 0.39] as const
