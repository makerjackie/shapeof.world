/** Values and scope of the three-band approximation are documented in SOURCES.md.
 * Distances in metres, coefficients in inverse metres. Bands are ordered R, G, B. */
export const SIZE = [10.3, 4.4, 3.2] as const // length along X, height along Y, beam along Z
export const BANDS = [625, 550, 475] as const
export const KD = [0.3174, 0.0640, 0.0184] as const // Austin & Petzold, ocean type I
export const ABSORPTION = [0.2834, 0.0565, 0.0114] as const // Pope & Fry
export const SCATTERING = 0.037 // Petzold at 514 nm, used as a constant over the three bands.
export const EXTINCTION = ABSORPTION.map(a => a + SCATTERING)
export const MAX_DEPTH = 10909 // this dive, not the deepest survey sounding
export const EVEREST = 8848.86
export const GAP = MAX_DEPTH - EVEREST
export const SEDIMENT_TIME = 2.8
export const STILL_TIME = 3
export const TOUCH_TIME = SEDIMENT_TIME + STILL_TIME
export const CUP_TRIAL = 650
export const SPERM_WHALE = 1433
export const TITANIC = 3800
export const SNAILFISH = 8336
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

// Distance in viewport heights. Logarithmic terms at both ends give finer
// control of colour near the surface and the speed of approach at touchdown.
const distance = (z: number) => .255 * Math.log1p(z / 7) + .00029 * z
  + .148 * Math.log1p(z / (6 + MAX_DEPTH - z))
const SPAN = distance(MAX_DEPTH)
export const travel = (depth: number) => distance(clamp(depth, 0, MAX_DEPTH)) / SPAN
export function depthAt(progress: number) {
  if (progress >= 1) return MAX_DEPTH
  if (progress <= 0) return 0
  let lo = 0, hi = MAX_DEPTH
  const target = progress * SPAN
  for (let i = 0; i < 44; i++) {
    const mid = (lo + hi) / 2
    if (distance(mid) < target) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}
export const pushed = (depth: number, dy: number, height: number) =>
  depthAt(travel(depth) + dy / (Math.max(360, height) * SPAN))

// Keep the depth in metres. Only the unlabelled subdivisions spread out.
export const tickAt = (z: number) => 30 * Math.log1p(z / 150)

export const STOPS = { surface: 0, red: COLOUR_DEPTH, cup: 72, stars: 1000, plain: 4000, trench: 7700, bottom: MAX_DEPTH } as const
export type Stop = keyof typeof STOPS
export const stopAt = (z: number): Stop => z < 8 ? 'surface' : z < 38 ? 'red'
  : z < 786 ? 'cup' : z < 2100 ? 'stars' : z < 5700 ? 'plain' : z < MAX_DEPTH ? 'trench' : 'bottom'

// Use the same encounter for focus, light controls and the bell material.
// The lamps fade back in as the animal leaves the plane of focus.
export const jellyApproach = (z: number) => ease(733,934,z)*(1-ease(1130,1580,z))
export const jellyStrength = (approach: number) => ease(.574,.888,approach)
export const jellyVisible = (z: number) => jellyStrength(jellyApproach(z)) >= .5
export const workLight = (z: number) => 1-ease(.43,.724,jellyApproach(z))
export const atWhale = (z: number) => z >= 3400 && z <= 4220

// Marks on identical cups recovered from five Argus dives (SOURCES.md).
// The monotone illustration follows the 650, 2200 and 3300 m marks. The
// other two cups show how much the recovered sizes vary across separate dives.
// The curve describes retained size. It is not Boyle's law for an ideal gas.
export const CUP_SAMPLES = [[650, 2.75],[1180, 2.6],[1650, 2.95],[2200, 2.6],[3300, 2.55]] as const
export const cupCloseUp = (z:number) => ease(27,67,z)*(1-ease(650,804,z))
export const pairedView = (closeUp:number) => ease(.867,.997,closeUp)
export const cupReturned = (z:number,deepest:number) => deepest>125 && z<deepest-5
export function cupScale(deepest: number) {
  const z = Math.max(0, deepest)
  const initial = (1 - Math.exp(-Math.min(z, 650) / 283)) / (1 - Math.exp(-650 / 283))
  const [a,,,b,c] = CUP_SAMPLES
  const mark = 5 + (a[1]-5)*initial + (b[1]-a[1])*ease(a[0],b[0],z) + (c[1]-b[1])*ease(b[0],c[0],z)
  return mark/5
}
// NOAA's educational rule of thumb for *added* pressure. For sound design
// and explaining what compresses the foam, not a calibrated depth gauge.
export const waterPressureAtm = (z: number) => Math.max(z, 0) / 10

/** Origin on the keel. The same coordinates place geometry, lights, glints and suspended particles. */
export const TUNNELS = [[-1.82, .94, .252], [-2.91, 3.50, .168], [2.59, 1.54, .187]] as const
export const SOURCE_X = -4.22
export const SOURCE_Y = 3.02
export const SOURCE_Z = 0.68
export const INNER_Z = 0.386
export const FLOOD_AXIS = [-1, -.38, .122] as const
export const TASK_AXIS = [-.46, -.89, -.09] as const
export const SUN = [-0.42, 0.82, 0.39] as const

// The two walls, camera and the moving lamp targets share this local basis.
// Along the cleft, +X recedes from the viewer. +Z is the right wall.
export const CLEFT_ANGLE=34
export const CLEFT_X=-.78
const cleft=CLEFT_ANGLE*Math.PI/180
export const ACROSS=[Math.sin(cleft),Math.cos(cleft)] as const
