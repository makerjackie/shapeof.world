/** H is the distance down the ridge from shoulder to tip, not the total
 * height. Proportions after Pan, fig. 11. The measurements and the limits
 * of this reconstruction are documented separately in SOURCES.md. */
export const BELL = {
  totalMm: 750,
  bodyMm: 430,
  mouth: [.8, .6],
  shoulder: [.6, .4],
  rise: .2,
  thickness: .019,
} as const
export const FACE = 'face', SIDE = 'side'
export const STRIKES = [FACE, SIDE] as const
export type Strike = typeof STRIKES[number]
export type Point = [number, number, number]

/** Shanghai Museum, 1979, row 50 (中 3:8). Do not snap these to concert pitch. */
export const HZ = { face: 257.7, side: 306.2 } as const
export const INTERVAL_CENTS = 1200 * Math.log2(HZ.side / HZ.face)
export const SLOWDOWN = 1000
export const STRIKE = {
  face: { angle: 0, height: .100 },
  side: { angle: Math.PI / 4, height: .106 },
} as const

/** Polar angle in coordinates scaled by the two semi-axes, measured from
 * the middle of the front. The two circular arcs satisfy
 * x² + z² + (a²-b²)|z|/b = a². Round the very tip where they meet. */
export function profile(angle: number, height: number, offset = 0) {
  const f = Math.pow(Math.max(0, 1 - height), 1.26)
  const half = (BELL.shoulder[0] + (BELL.mouth[0] - BELL.shoulder[0]) * f) * .5
  const depth = (BELL.shoulder[1] + (BELL.mouth[1] - BELL.shoulder[1]) * f) * .5
  // Inset each arc about its own centre. They meet again at a single
  // corner, even where the wall is thicker than the fillet radius.
  const radius = (half*half+depth*depth)/(2*depth)
  const a = Math.sqrt(half*half+offset*(2*radius+offset)), b = depth+offset
  const si = Math.sin(angle), co = Math.cos(angle), k = b / a
  const abs = Math.sqrt(co * co + .000081 * si * si)
  const d = (1 - k*k) * abs
  const r = 2 / (Math.sqrt(d*d + 4 * (si*si + k*k*co*co)) + d)
  const x = a * si * r, z = b * co * r
  // The arch dies out below the bottom band of ornament.
  const y = height + BELL.rise * (1 - (si*r)**2) * Math.max(0, 1 - height / .5) ** 1.44
  const nx = x, nz = z + (a*a - b*b) * co / (2*b*abs), length = Math.hypot(nx, nz)
  return { x, y, z, nx: nx / length, nz: nz / length }
}

/** Lowest split doublet (2,0)S / (2,0)A, four nodal meridians each.
 * Approximate the displacement of each section by its radial component. */
export function shape(mode: Strike, angle: number) {
  return mode === FACE ? Math.cos(2 * angle) : Math.sin(2 * angle)
}

export function nodes(mode: Strike) {
  return [0, 1, 2, 3].map(i => (mode === FACE ? Math.PI / 4 : 0) + i * Math.PI / 2)
}

// Clamped shoulder, no nodal ring. The mouth is free to move furthest.
export function envelope(height: number) {
  const t = Math.max(0, 1 - height)
  return t*t * (1.5 - .5*t)
}

// Both skins of a section move together. Radial motion preserves angular
// order at the ridges even when greatly enlarged for viewing.
export function radial(angle: number, height: number) {
  const { x, z } = profile(angle,height)
  const scale = envelope(height)/Math.hypot(x,z)
  return { dx: x*scale, dz: z*scale }
}

export function pointAt(angle: number, height: number, face = 0, side = 0, offset = 0): Point {
  const { x, y, z } = profile(angle, height, offset)
  const { dx, dz } = radial(angle,height)
  const d = face*shape(FACE, angle) + side*shape(SIDE, angle)
  return [x + d*dx, y, z + d*dz]
}

export function strikeAt(mode: Strike, face = 0, side = 0) {
  const { angle, height } = STRIKE[mode]
  return pointAt(angle, height, face, side)
}

/** Each group of nine studs follows one cheek around the casting. */
export function bosses() {
  const rows = [.536, .698, .860]
  return [0, Math.PI].flatMap(centre =>
    [-1, 1].flatMap(sign => rows.flatMap((height, i) =>
      [.47, .868, 1.278].map((angle, j) => ({
        angle: centre + sign * (angle + (2 - i) * .012 * (1 - j/2)),
        height,
      })),
    )),
  )
}

/** Only the phase clock is in slow motion. Strike force is unknown, so the
 * displacement is scaled for visibility. Stop after a few complete cycles. */
export const SWELL = .062
export function phaseAt(mode: Strike, seconds: number) {
  return 2 * Math.PI * HZ[mode] * seconds / SLOWDOWN
}
export function displacement(mode: Strike, seconds: number) {
  const phase = phaseAt(mode, seconds)
  if (phase >= 6*Math.PI || phase <= 0) return 0
  const fade = Math.min(1, (6*Math.PI - phase) / Math.PI)
  return -SWELL * Math.sin(phase) * fade * fade * (3 - 2 * fade)
}

/** Circular comparison at the same sectional perimeter. Each half of the
 * lens subtends 4 atan(b/a) on a circle of radius (a²+b²)/2b. The arch is
 * relaxed as well, otherwise the lip would still break axial symmetry. */
export function circularRadius(height: number) {
  const f = Math.pow(Math.max(0, 1-height), 1.26)
  const a = (.6+.2*f)/2, b = (.4+.2*f)/2
  return (a*a+b*b)*2*Math.atan(b/a)/(b*Math.PI)
}

export function circularPoint(angle: number, height: number, offset=0): Point {
  const r = circularRadius(height)+offset
  const y = height+.10*Math.max(0,1-height/.5)**1.44
  return [r*Math.sin(angle),y,r*Math.cos(angle)]
}

export function rim(angle: number, roundness: number, height=0, offset=0): Point {
  const a = pointAt(angle, height, 0, 0, offset)
  const b = circularPoint(angle, height, offset)
  return [0,1,2].map(i => a[i]+(b[i]-a[i])*roundness) as Point
}

export type Pair = Record<Strike, number>
export function roundPair(pair: Pair, roundness: number): Pair {
  const middle = Math.sqrt(pair.face*pair.side)
  const spread = (pair.side/pair.face)**((1-roundness)*.5)
  return { face: middle/spread, side: middle*spread }
}

// The exercise starts 42 cents sharp. In the side mode the centre line
// is a node. Working here lowers mostly the face tone (see SOURCES).
export const START_CENTS = 42
export const END_CENTS = -15
export function filedPair(cents: number): Pair {
  return {
    face: HZ.face*2**(cents/1200),
    side: HZ.side*2**(cents*.13/1200),
  }
}

// Briefly let the player feel unison, then allow a deliberate further
// pass to ruin it. Stock removal is one-way until a fresh bell is cast.
export function grind(cents: number, travel: number) {
  if (cents < 0) return cents
  if (cents > 0 && cents <= travel+.65) return 0
  return Math.max(END_CENTS, cents-travel)
}

export function intensity(pressure: number, duration: number) {
  // A mouse (and most touchscreens) reports exactly .5 while down.
  if (pressure > 0 && pressure !== .5) return .13+.87*Math.min(1,pressure*1.25)
  return .21+.79*Math.exp(-Math.max(0,duration-28)/145)
}

