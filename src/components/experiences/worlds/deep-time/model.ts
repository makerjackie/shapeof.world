/** Time: from years ago to the clock of a single day, and what the Earth looked like. No drawing here. */

/** Age of the Earth in millions of years: Patterson 1956 found 4550 ± 70, newer values are close to 4540. */
export const AGE = 4540
export const DAY = 86400
/** Millions of years ago → seconds after midnight, when the whole story is one day. */
export const clockOf = (age: number) => DAY * (1 - age / AGE)
export const ageOf = (clock: number) => AGE * (1 - clock / DAY)
/** Millions of years in one second of that day. */
export const PER_SECOND = AGE / DAY

/** Four rulers. Each is the last piece of the one before, drawn larger. */
export const SPANS = ['day', 'hours', 'minute', 'second'] as const
export type Span = (typeof SPANS)[number]
/** How long each ruler is, in seconds of the day. */
export const LONG: Record<Span, number> = { day: DAY, hours: 3 * 3600, minute: 60, second: 1 }
export const oldest = (span: Span) => LONG[span] * PER_SECOND
/** Where an age sits on a ruler: 0 is its start, 1 is today. */
export const along = (span: Span, age: number) => 1 - age / oldest(span)
export const ageAt = (span: Span, at: number) => (1 - at) * oldest(span)

export const MOMENTS = ['magma', 'water', 'haze', 'oxygen', 'snowball', 'sea', 'plants', 'pangaea', 'high', 'dinosaurs', 'india', 'ice', 'people', 'glacial', 'farming', 'today'] as const
export type Moment = (typeof MOMENTS)[number]
/** Ages in millions of years. Sources are in SOURCE.md. */
export const AGES: Record<Moment, number> = {
  magma: 4500, water: 4350, haze: 2600, oxygen: 2330, snowball: 700, sea: 480, plants: 380, pangaea: 250, high: 90, dinosaurs: 66, india: 45, ice: 2.58, people: 0.3, glacial: 0.021, farming: 0.0117, today: 0,
}
/** The stops marked on each ruler. */
export const STOPS: Record<Span, readonly Moment[]> = {
  day: ['magma', 'water', 'haze', 'snowball', 'pangaea', 'today'],
  hours: ['sea', 'plants', 'pangaea', 'high', 'dinosaurs', 'india', 'today'],
  minute: ['ice', 'people', 'today'],
  second: ['glacial', 'farming', 'today'],
}
/** Two moments happened in one place, far from most homes: the globe turns there. Chicxulub in Mexico, and Africa. */
export const SIGHTS = { dinosaurs: [21.3, -89.5], people: [14, 8] } as const
/** Seconds it takes to play a whole ruler. */
export const PLAY: Record<Span, number> = { day: 48, hours: 46, minute: 22, second: 18 }

/** Playing the whole day goes slower where a lot happens at once: the molten start, the snowball, the last hours. */
export const slowly = (age: number) => line([[540, 0.55], [628, 0.22], [725, 0.22], [770, 1.15], [4340, 1.15], [4390, 0.4]], age)

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const ease = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
/** A smooth line through points sorted by age. */
export function line(points: readonly (readonly [number, number])[], age: number) {
  if (age <= points[0][0]) return points[0][1]
  for (let k = 1; k < points.length; k++) if (age <= points[k][0]) return mix(points[k - 1][1], points[k][1], ease(points[k - 1][0], points[k][0], age))
  return points[points.length - 1][1]
}

/**
 * Ice on land, 0 now to 1 at its largest, for the last 3.2 million years. The beat is real (41,000 years at first, about
 * 100,000 later, last maximum 21,000 years ago, last melt over by 7,000); single swings before the last are only indicated.
 */
export function iceAge(age: number) {
  const k = age * 1000
  if (k < 7) return 0
  if (k < 21) return ease(7, 19.5, k)
  if (k < 129) return mix(1, 0.32, ease(21, 116, k)) * (1 - ease(116, 127, k)) + 0
  const slow = 0.5 - 0.5 * Math.cos(((k - 129) / 101) * 2 * Math.PI), quick = 0.5 - 0.5 * Math.cos(((k - 129) / 41) * 2 * Math.PI)
  return mix(slow * 0.92, quick * 0.55, ease(800, 1200, k)) * (1 - ease(2550, 3000, k)) * ease(129, 150, k)
}
/** The great ice sheets at their largest: latitude, longitude, reach in degrees. Rough circles, only an indication. */
export const SHEETS = [[61, -84, 27], [58, -118, 13], [64, 22, 15], [76, 52, 12], [57, -5, 6], [75, -40, 17], [-49, -73, 5]] as const
/** Is this place under one of them? */
export function underIce(lat: number, lon: number, age: number) {
  const ice = age < 3.2 ? iceAge(age) : 0, r = Math.PI / 180; if (ice < 0.05) return false
  return SHEETS.some(([a, b, reach]) => 1 - Math.acos(clamp(Math.sin(lat * r) * Math.sin(a * r) + Math.cos(lat * r) * Math.cos(a * r) * Math.cos((lon - b) * r), -1, 1)) / r / reach > (1 - ice) * 0.9)
}
/** Metres the sea stood below today's shore. */
export const seaDrop = (age: number) => 130 * iceAge(age)

/** Distance of the Moon in Earth radii. Today 60.3; 1.4 billion years ago 53.5 (Meyers 2018), 2.46 billion years ago 50.5 (Lantink 2022); the start is indicated only. */
export const moonAt = (age: number) => line([[0, 60.3], [650, 57.5], [1400, 53.5], [2460, 50.5], [3200, 46], [4000, 36], [4300, 22], [4420, 11], [4500, 5.2], [4540, 4.2]], age)

export type Look = { lava: number; cloudy: number; haze: number; blue: number; green: number; rust: number; plants: number; snow: number; sink: number; heat: number; lights: number; ice: number; hit: number; known: number }
/** Everything the picture needs to know about an age, all of it changing smoothly. */
export function lookAt(age: number): Look {
  return {
    lava: line([[4385, 0], [4450, 1]], age),
    cloudy: line([[0, 0.45], [540, 0.45], [636, 0.52], [652, 0.24], [660, 0.42], [664, 0.24], [716, 0.24], [724, 0.5], [2300, 0.54], [2600, 0.5], [3600, 0.54], [4300, 0.56], [4362, 0.62], [4392, 1], [4425, 0.7], [4470, 0.12]], age),
    haze: line([[2340, 0], [2480, 0.86], [2560, 1], [2760, 1], [3050, 0]], age),
    blue: line([[2300, 1], [2600, 0.8], [4000, 0.9], [4400, 1], [4470, 0.35]], age),
    green: line([[540, 0], [900, 0.25], [2200, 0.45], [2500, 1], [3600, 0.9], [4300, 0.35]], age),
    rust: line([[380, 0.35], [470, 0.75], [2100, 1], [2360, 0]], age),
    plants: line([[0, 1], [330, 1], [360, 0.92], [385, 0.7], [410, 0.36], [435, 0.16], [470, 0.05], [485, 0]], age),
    snow: Math.max(line([[658, 0], [660.5, 1], [717, 1], [726, 0]], age), line([[634, 0], [636, 1], [640, 1], [647, 0]], age)),
    sink: line([[540, 0], [1000, 0.12], [1900, 0.5], [2600, 0.95], [3200, 1.6], [4000, 3.4], [4300, 5]], age),
    heat: line([[4500, 1], [4540, 1.25]], age) * line([[4385, 0.5], [4500, 1]], age),
    lights: 1 - ease(0.00006, 0.00016, age),
    ice: age < 3.2 ? iceAge(age) : 0,
    hit: age <= 66 && age > 64.4 ? Math.exp((age - 66) / 0.32) : 0,
    known: 1 - ease(541, 556, age),
  }
}

/** What stands under a home, in the words used on the page. */
export type Ground = 'deep' | 'sea' | 'shallow' | 'shore' | 'land' | 'hills' | 'high' | 'ice'
export function groundOf(metres: number, warmest: number): Ground {
  if (metres < -1600) return 'deep'; if (metres < -260) return 'sea'; if (metres < -12) return 'shallow'
  if (warmest < -1) return 'ice'
  if (metres < 18) return 'shore'; if (metres < 900) return 'land'; if (metres < 2600) return 'hills'; return 'high'
}
/** The yearly mean against today, in words: the simulations are not good enough for a number of degrees. */
export const warmth = (more: number) => (more > 9 ? '比今天热得多' : more > 2.5 ? '比今天热' : more > -2.5 ? '和今天差不多热' : more > -9 ? '比今天冷' : '比今天冷得多')
export type Belt = 'equator' | 'tropics' | 'subtropics' | 'middle' | 'high' | 'polar'
export const beltOf = (lat: number): Belt => { const a = Math.abs(lat); return a < 8 ? 'equator' : a < 23.5 ? 'tropics' : a < 35 ? 'subtropics' : a < 55 ? 'middle' : a < 66.5 ? 'high' : 'polar' }

/** 23:39:04, with parts of a second when the ruler is that fine. */
export function clockText(age: number, span: Span) {
  const s = clamp(clockOf(age), 0, DAY), fine = span === 'second' ? 3 : span === 'minute' ? 1 : 0, unit = 10 ** fine, whole = Math.floor(s * unit + 1e-6) / unit, h = Math.floor(whole / 3600), m = Math.floor((whole - h * 3600) / 60), left = whole - h * 3600 - m * 60
  const two = (v: number) => String(v).padStart(2, '0'); return `${two(h)}:${two(m)}:${fine ? left.toFixed(fine).padStart(3 + fine, '0') : two(Math.floor(left))}`
}
