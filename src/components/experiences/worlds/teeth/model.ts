import { readBoolean, readNumber, readOption } from '~/lib/share-state'

/**
 * One lower first permanent molar in millimetres. The x axis runs mesial to
 * distal, +z points to the cheek, y=0 is the cervical reference. Wheeler's
 * teaching dimensions and the CBCT measurements are cited in SOURCE.md.
 */
export const MOLAR = {
  width: 11,
  depth: 10.5,
  neck: 9,
  crown: 7.5,
  root: 14,
  fossa: 5.38,
  roofDepth: 4.75,
  floorDepth: 6.29,
  forkDepth: 8.53,
  cusps: [
    // x, z, height, and artistic radii of the triangular ridges.
    [-2.67, 2.64, 7.16, 2.07, 1.81],
    [1.56, 2.43, 6.96, 1.82, 1.72],
    [4.06, 0.63, 6.5, 1.24, 1.55],
    [-2.54, -2.83, 7.5, 1.79, 1.68],
    [2.37, -2.65, 7.31, 1.72, 1.58],
  ],
} as const
export const ROOF = MOLAR.fossa - MOLAR.roofDepth
export const FLOOR = MOLAR.fossa - MOLAR.floorDepth
export const FORK = MOLAR.fossa - MOLAR.forkDepth
export const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export function ramp(a: number, b: number, x: number) {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
export const square = (x: number) => x * x
export function softMin(a: number, b: number, k: number) {
  const h = Math.max(0, k - Math.abs(a - b))
  return Math.min(a, b) - (h * h * 0.25) / k
}
export function softMax(a: number, b: number, k: number) {
  return -softMin(-a, -b, k)
}

/** Two roots. The mesial canals are one behind the other, not side by side. */
export function rootAxis(mesial: boolean, y: number) {
  const u = clamp((-y - 0.9) / (mesial ? 13.1 : 12.14))
  return mesial ? -1.94 - 1.55 * Math.sin(u * 2.5) + 0.19 * u : 2 + 1.44 * u + 0.42 * Math.sin(u * 2.9)
}
export type Canal = 'mb' | 'ml' | 'd'
export const CANALS: Canal[] = ['mb', 'ml', 'd']
export function canalAt(id: Canal, y: number) {
  const mesial = id !== 'd'
  const u = clamp((-y - 0.9) / (mesial ? 13.1 : 12.14))
  const z = mesial ? (id === 'mb' ? 1 : -1) * (1.34 - 1.02 * u + 0.08 * Math.sin(u * 5)) - 0.04 : -0.16 + 0.21 * u
  return {
    x: rootAxis(mesial, y) + (id === 'mb' ? 0.09 : id === 'ml' ? -0.1 : 0.02) * (1 - u),
    z,
    radius: (mesial ? 0.43 : 0.54) * (1 - 0.76 * u) + 0.19 * ramp(-3.4, -0.52, y),
  }
}

/** In the transparent model the dividing planes lie between the three
 * canal centrelines. The pulpal floor is the boundary with the chamber. */
export function channelAt(x: number, y: number, z: number): Canal | 'pulp' {
  return y >= FLOOR ? 'pulp' : x > 0 ? 'd' : z > -0.04 ? 'mb' : 'ml'
}

/** The final cut follows the buccal canal and returns to the central fissure at the top. */
export function sectionZ(x: number, y: number, amount: number) {
  const weight = 1 - ramp(-2.16, 0.58, x)
  const offset = mix(canalAt('d', y).z, canalAt('mb', y).z, weight)
  return (1 - amount) * 5.65 + mix(offset, 0.02, ramp(-1.4, 3.7, y))
}

export const CHAPTERS = ['look', 'inside', 'decay', 'repair', 'bite'] as const
export type Chapter = (typeof CHAPTERS)[number]
export const SHOTS = [
  'pit',
  'whole',
  'fissure',
  'slice',
  'pulp',
  'canals',
  'socket',
  'mineral',
  'predict',
  'cavity',
  'filling',
  'endo',
  'cap',
  'implant',
  'arches',
  'contact',
] as const
export type Shot = (typeof SHOTS)[number]
// The opening shares its cavity with the prediction. The healthy groove
// and the whole tooth keep their own addresses for existing links.
export const MAIN = ['pit', 'slice', 'predict', 'cavity', 'filling', 'endo', 'contact'] as const
export const EXTRAS = SHOTS.filter(id => !MAIN.some(step => step === id))
export function itinerary(shot: Shot): readonly Shot[] {
  if (!EXTRAS.includes(shot)) return MAIN
  const after = shot === 'whole' || shot === 'fissure' ? 'pit'
    : shot === 'mineral' ? 'predict'
    : shot === 'cap' || shot === 'implant' || shot === 'arches' ? 'endo' : 'slice'
  return MAIN.flatMap<Shot>(id => id === after ? [id, shot] : [id])
}

export const PARTS = [
  'enamel',
  'fissure',
  'dentin',
  'pulp',
  'nerve',
  'cementum',
  'canal',
  'mb',
  'ml',
  'd',
  'ligament',
  'bone',
  'gum',
  'spot',
  'lesion',
  'resin',
  'seal',
  'stump',
  'porcelain',
  'fixture',
  'abutment',
  'incisor',
  'canine',
  'premolar',
  'molar',
] as const
export type Part = (typeof PARTS)[number]

export type Gesture = { yaw: number; pitch: number; zoom: number }
export const NEUTRAL: Gesture = { yaw: 0, pitch: 0, zoom: 1 }
export type Visit = {
  shot: Shot
  value: number
  done: boolean
  section: boolean
  through: boolean
  protect: boolean
  part: Part | null
  /** Only the visitor can place a prediction. The guided cut has none. */
  guess: number | null
}
export function arrive(shot: Shot): Visit {
  return {
    shot,
    value: shot === 'contact' ? 0.77 : shot === 'mineral' ? 0.35 : shot === 'cavity' ? 0.2 : shot === 'slice' ? 1 : 0,
    done: false,
    section: true,
    through: false,
    protect: false,
    part: null,
    guess: null,
  }
}
export function restore(src: Record<string, string>): { visit: Visit; view: Gesture; labels: boolean } {
  const shot = readOption(src, 'shot', SHOTS, 'pit')
  const state = arrive(shot)
  state.value = readNumber(src, 'v', state.value, { min: 0, max: 1 })
  state.done = readBoolean(src, 'done', false)
  if (shot === 'predict') {
    const mm = readNumber(src, 'guess', NaN)
    if (Number.isFinite(mm)) state.guess = snapWidth(mm)
    if (state.value > 0) state.done = true
  }
  state.section =
    shot === 'slice' || !['pulp', 'cavity', 'filling', 'endo', 'socket'].includes(shot) || readBoolean(src, 'cut', true)
  state.through = shot === 'endo' && state.section && state.value >= 0.999 && readBoolean(src, 'through', false)
  state.protect = shot === 'mineral' && readBoolean(src, 'protect', false)
  state.part = readOption(src, 'part', [...PARTS, ''] as const, '') || null
  return {
    visit: state,
    labels: readBoolean(src, 'labels', true),
    view: {
      yaw: readNumber(src, 'yaw', 0, { min: -Math.PI, max: Math.PI }),
      pitch: readNumber(src, 'pitch', 0, { min: -3, max: 3 }),
      zoom: readNumber(src, 'zoom', 1, { min: 0.55, max: 3.6 }),
    },
  }
}
export function publish(v: Visit, view: Gesture, labels = true) {
  return {
    shot: v.shot,
    v: v.value,
    cut: v.section,
    done: v.done,
    through: v.through,
    protect: v.protect,
    part: v.part ?? '',
    guess: v.shot === 'predict' ? v.guess ?? '' : '',
    labels,
    ...view,
  }
}

/** These are illustrative milestones, never clinical intervals or indications for a treatment. */
export function decayStage(t: number) {
  return t < 0.085 ? 0 : t < 0.33 ? 1 : t < 0.53 ? 2 : t < 0.81 ? 3 : 4
}
export function lesionAt(t: number) {
  // A small breach can undermine a broad area at the enamel/dentin junction.
  return {
    spot: ramp(0.04, 0.26, t),
    opening: ramp(0.32, 0.64, t),
    depth: 0.18 + 0.93 * ramp(0.05, 0.48, t) + 3.54 * ramp(0.43, 1.1, t),
    width: 0.14 + 0.5 * ramp(0.1, 0.49, t) + 1.43 * ramp(0.42, 0.95, t),
  }
}

/** The cavity opening, shadow and points picked in the cut are tied to
 * one uneven cross section. A prepared access is smoother than a lesion. */
export function pitCenter(depth: number, access: number) {
  const t = access ? 0 : ramp(-0.3, 2.9, depth)
  return { x: -0.46 + t * (0.26 + 0.058 * Math.sin(depth * 4.1)), z: 0.1 - 0.14 * t }
}
export function pitRadius(angle: number, d: number, depth: number, access: number, opening: number, width: number) {
  let r = access === 2 ? 1.38 - 0.045 * d : access === 1 ? 1.22 - 0.052 * d : 0.54 + 0.591 * ramp(0.29, 1.5, d)
  if (!access) {
    const uneven =
      1 +
      0.093 * Math.sin(3 * angle + 1.16 * d) +
      0.063 * Math.sin(7 * angle - 1.74 * d) +
      0.03 * Math.cos(11 * angle + 4.41 * d)
    r *= uneven * (0.12 + 0.89 * opening) * Math.min(1, width * 0.82)
  }
  return r * Math.sqrt(Math.max(0.00001, 1 - square(Math.max(0, d - depth * 0.68) / (0.32 * depth))))
}

// Freeze one example from the decay timeline. Neither a new guess nor a
// slice changes the cavity. The two rulers span the void, not its stained rim.
export const FIXED_DAMAGE = 0.744
export const WIDTH_RANGE = { min: 0.5, max: 4, step: 0.1 } as const
export const snapWidth = (mm: number) => Math.round(clamp(mm, WIDTH_RANGE.min, WIDTH_RANGE.max) * 10) / 10

function pitSpan(d: number) {
  // Intersect the irregular shader/mesh profile with the central cut. At
  // both chosen heights the cut is planar and crosses each wall just once.
  const lesion = lesionAt(FIXED_DAMAGE)
  const y = MOLAR.fossa - d
  const center = pitCenter(d, 0)
  const z = sectionZ(center.x, y, 1)
  const dz = (z - center.z) * 1.11
  const wall = (sign: number) => {
    let inside = 0,
      outside = 3
    for (let i = 0; i < 18; i++) {
      const x = (inside + outside) / 2
      const dx = x * sign * 0.9
      const radius = pitRadius(Math.atan2(dx, dz), d, lesion.depth * 0.73, 0, lesion.opening, lesion.width)
      if (Math.hypot(dx, dz) < radius) inside = x
      else outside = x
    }
    return center.x + sign * (inside + outside) * 0.5
  }
  const left = wall(-1),
    right = wall(1)
  return { left, right, y, z, mm: Math.round((right - left) * 10) / 10 }
}
export const ENTRANCE = pitSpan(0)
export const INTERIOR = pitSpan(1.5)

/** Compare the readings at the displayed resolution (one tenth of a mm). */
export function compareWidth(guess: number | null) {
  if (guess === null) return null
  return Math.round((INTERIOR.mm - snapWidth(guess)) * 10) / 10
}

// Motion boundaries drive text, picking and both the volume and mesh shaders.
export const CLEAN_END = 0.43,
  SEAL_END = 0.82
export const SEATED = { filling: 0.95, cap: 0.965, implant: 0.96 } as const
/** The paste goes in, the section trims it flush, then a blue lamp comes
 * down, sets it and leaves. All four follow the same slider. */
export const PLACED = 0.6
export function repairing(t: number) {
  return {
    placed: ramp(0, PLACED, t),
    trimmed: ramp(PLACED, 0.68, t),
    lamp: ramp(0.64, 0.75, t) * (1 - ramp(0.93, 1, t)),
    light: ramp(0.74, 0.78, t) * (1 - ramp(0.9, 0.94, t)),
  }
}
export function treatment(t: number) {
  const clean = ramp(0, CLEAN_END, t)
  const seal = ramp(CLEAN_END, SEAL_END, t)
  const core = ramp(SEAL_END, 1, t)
  return {
    clean,
    seal,
    core,
    cleanEdge: mix(2.83, -14.2, clean),
    sealEdge: mix(-14.2, FLOOR, seal),
    coreEdge: mix(FLOOR, 6.53, core),
  }
}
export function lumenPart(y: number, t: number): Part {
  const { cleanEdge, sealEdge, coreEdge } = treatment(t)
  if (t > SEAL_END && y >= FLOOR && y <= coreEdge) return 'resin'
  if (y <= sealEdge) return 'seal'
  if (y > cleanEdge || y < FLOOR) return 'canal'
  return 'pulp'
}

export function toothState({ shot, section, through, value: t, protect }: Visit) {
  const endo = shot === 'endo',
    filling = shot === 'filling'
  const arch = shot === 'arches' || shot === 'contact'
  // The two early paths both start at the same intact surface. Turning back a
  // timeline is replay, never evidence that a hole has regrown.
  const damage =
    shot === 'pit' || shot === 'predict' ? FIXED_DAMAGE :
    shot === 'mineral' ? 0.19 + (protect ? -0.17 : 0.124) * t : shot === 'cavity' ? t : filling ? 0.745 : endo ? 1 : 0
  const outside = shot === 'pit' || shot === 'whole' || shot === 'fissure' || arch || shot === 'cap' || shot === 'implant'
  const cut = outside || !section ? 0 : shot === 'slice' || shot === 'predict' ? t : shot === 'mineral' ? 0.96 : 1
  return {
    cut,
    damage,
    arch,
    xray: shot === 'canals' ? t : Number(endo && section && through && t >= 0.999),
    access: filling ? 1 : endo ? 2 : 0,
    restoration: filling ? t : 0,
    ...treatment(endo ? t : 0),
    crown: shot === 'cap',
    implant: shot === 'implant',
    support: shot === 'socket' || shot === 'implant',
  }
}
