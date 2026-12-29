/** Time: from years ago to the clock of a single day, and what the Earth looked like. No drawing here. */

/** Age of the Earth in millions of years: Patterson 1956 found 4550 ± 70, newer values are close to 4540. */
export const AGE = 4540
export const DAY = 86400
/** Millions of years ago → seconds after midnight, when the whole story is one day. */
export const clockOf = (age: number) => DAY * (1 - age / AGE)
export const ageOf = (clock: number) => AGE * (1 - clock / DAY)
/** Millions of years in one second of that day. */
export const PER_SECOND = AGE / DAY

/** Two rulers: the drift, as far back as the terrain is known, and the whole life of the Earth as one day. */
export const SPANS = ['drift', 'day'] as const
export type Span = (typeof SPANS)[number]
/** How far back each ruler goes, in millions of years. */
const REACH: Record<Span, number> = { drift: 540, day: AGE }
export const oldest = (span: Span) => REACH[span]
/** Links made when there were four rulers: the shorter three all lie on the drift. */
export const spanOf = (value: unknown): Span => (value === 'day' ? 'day' : 'drift')
/** Where an age sits on a ruler: 0 is its start, 1 is today. */
export const along = (span: Span, age: number) => 1 - age / oldest(span)
export const ageAt = (span: Span, at: number) => (1 - at) * oldest(span)

export const MOMENTS = ['magma', 'water', 'haze', 'oxygen', 'snowball', 'sea', 'plants', 'pangaea', 'atlantic', 'high', 'dinosaurs', 'india', 'ice', 'people', 'today'] as const
export type Moment = (typeof MOMENTS)[number]
/** Ages in millions of years. Sources are in SOURCE.md. */
export const AGES: Record<Moment, number> = {
  magma: 4500, water: 4350, haze: 2600, oxygen: 2330, snowball: 700, sea: 480, plants: 380, pangaea: 250, atlantic: 150, high: 90, dinosaurs: 66, india: 45, ice: 2.58, people: 0.3, today: 0,
}
/** The stops marked on each ruler. */
export const STOPS: Record<Span, readonly Moment[]> = {
  drift: ['sea', 'pangaea', 'atlantic', 'india', 'today'],
  day: ['magma', 'haze', 'snowball', 'plants', 'today'],
}
/**
 * Where a moment happened, as a place of today: Chicxulub in Mexico, Africa, the Himalaya, the coasts that let go of each
 * other when the first Atlantic opened, and Morocco, close to the middle of Pangaea. The globe turns so that both this place and the home can be seen.
 */
export const SIGHTS: Partial<Record<Moment, readonly [number, number]>> = { dinosaurs: [21.3, -89.5], people: [14, 8], india: [28, 84], atlantic: [32, -76], pangaea: [31, -7] }
/** Seconds it takes to play a whole ruler. */
export const PLAY: Record<Span, number> = { drift: 40, day: 48 }
/** Seconds the globe takes to drift from one stop to the next: long enough to follow the land with the eye. */
export const sweep = (from: number, to: number) => clamp(1.6 + Math.abs(from - to) / 85, 1.6, 5)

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

export type Look = { lava: number; steam: number; haze: number; blue: number; green: number; rust: number; plants: number; snow: number; sink: number; heat: number; lights: number; ice: number; hit: number; known: number }
/** Everything the picture needs to know about an age, all of it changing smoothly. */
export function lookAt(age: number): Look {
  return {
    lava: line([[4385, 0], [4450, 1]], age),
    steam: line([[4290, 0], [4362, 0.45], [4392, 1], [4425, 0.7], [4470, 0.1], [4500, 0]], age),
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
  if (warmest < 1) return 'ice'
  if (metres < 18) return 'shore'; if (metres < 900) return 'land'; if (metres < 2600) return 'hills'; return 'high'
}
/** Where a home lay, as said in one breath. `lat` is ours, `low` to `high` what other plate models give for the same place. */
export type Belt = 'equator' | 'near' | 'tropics' | 'either' | 'northTropics' | 'southTropics' | 'north' | 'south' | 'northHigh' | 'southHigh' | 'northPole' | 'southPole'
/** Degrees between the models above which only the broad place is told, with a "probably". */
export const UNSURE = 20
export function beltOf(lat: number, low = lat, high = lat): Belt {
  const far = Math.max(Math.abs(low), Math.abs(high)), up = lat > 0, a = Math.abs(lat)
  if (low < 0 && high > 0 && high - low > 12) return far < 16 ? 'near' : far < 28.5 ? 'tropics' : 'either'
  if (high - low > UNSURE && far > 23.5) return up ? 'north' : 'south'
  return a < 5 ? 'equator' : a < 23.5 ? (up ? 'northTropics' : 'southTropics') : a < 56 ? (up ? 'north' : 'south') : a < 66.5 ? (up ? 'northHigh' : 'southHigh') : up ? 'northPole' : 'southPole'
}
/** What it was like to stand there: from the terrain and the climate simulation at the home itself. Temperatures in °C, rain in millimetres a year. */
export type Here = 'ice' | 'dark' | 'trilobites' | 'ammonites' | 'bright' | 'shore' | 'hot' | 'dry' | 'bare' | 'frozen' | 'wet' | 'warm' | 'cool' | 'mild'
export function hereOf(ground: Ground, age: number, warmest: number, mean: number, rain: number): Here {
  if (ground === 'ice') return 'ice'; if (ground === 'deep' || ground === 'sea') return 'dark'
  if (ground === 'shallow') return age > 252 ? 'trilobites' : age > 66 ? 'ammonites' : 'bright'
  if (ground === 'shore') return 'shore'; if (mean < 0) return 'frozen'
  if (rain < (mean > 25 ? 400 : 250)) return warmest > 28 ? 'hot' : 'dry'; if (age > 393) return 'bare'
  return mean > 20 && rain > 1200 ? 'wet' : mean > 24 ? 'warm' : mean < 9 ? 'cool' : 'mild'
}
/** Kilometres between the northernmost and the southernmost answer, rounded to what can be said. */
export const spread = (low: number, high: number) => { const km = (high - low) * 111.2; return km < 1000 ? Math.round(km / 100) * 100 : Math.round(km / 500) * 500 }

/** 23:39. */
export function clockText(age: number) {
  const s = Math.floor(clamp(clockOf(age), 0, DAY) + 1e-6), two = (v: number) => String(v).padStart(2, '0'); return `${two(Math.floor(s / 3600))}:${two(Math.floor(s / 60) % 60)}`
}
