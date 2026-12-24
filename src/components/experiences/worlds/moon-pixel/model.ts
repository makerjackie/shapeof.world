/**
 * Distances, sizes and times. No drawing here. Sources are in SOURCE.md.
 * One light-second is the unit of the road: 299,792.458 km.
 */
export const LIGHT_KM = 299792.458
export const AU_KM = 149597870.7
export const AU = AU_KM / LIGHT_KM
export const SUN_KM = 695700
/** Edge of the Sun, in light-seconds from its middle. */
export const SUN = SUN_KM / LIGHT_KM

export const PLANET_IDS = ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'] as const
export type PlanetId = (typeof PLANET_IDS)[number]
export type BodyId = PlanetId | 'moon'
type Body = { name: string; /** Mean distance from the Sun in AU. */ au: number; /** Mean, equatorial and polar radius in km. */ mean: number; wide: number; tall: number }
export const BODIES: Record<BodyId, Body> = {
  mercury: { name: '水星', au: 0.3871, mean: 2439.4, wide: 2440.53, tall: 2438.26 },
  venus: { name: '金星', au: 0.72334, mean: 6051.8, wide: 6051.8, tall: 6051.8 },
  earth: { name: '地球', au: 1, mean: 6371.0084, wide: 6378.1366, tall: 6356.7519 },
  mars: { name: '火星', au: 1.52371, mean: 3389.5, wide: 3396.19, tall: 3376.2 },
  jupiter: { name: '木星', au: 5.2029, mean: 69911, wide: 71492, tall: 66854 },
  saturn: { name: '土星', au: 9.5367, mean: 58232, wide: 60268, tall: 54364 },
  uranus: { name: '天王星', au: 19.1892, mean: 25362, wide: 25559, tall: 24973 },
  neptune: { name: '海王星', au: 30.0699, mean: 24622, wide: 24764, tall: 24341 },
  moon: { name: '月球', au: 1, mean: 1737.4, wide: 1737.4, tall: 1737.4 },
}
/** Light-seconds from the Sun. */
export const placeOf = (id: PlanetId) => BODIES[id].au * AU

/** Voyager 1 late in December 2026: one light-day from the Earth since 18 November, about this far from the Sun. */
export const VOYAGER_AU = 172.6
/** Proxima Centauri, in light-years. */
export const PROXIMA_LY = 4.2465
export const LIGHT_YEAR_KM = 9.4607304725808e12
/** The farthest people have been from the Earth: Artemis II, 6 April 2026. */
export const FARTHEST_KM = 406771

/** Seconds in which a beam crosses all eight planets, one after another. */
export const planetsInARow = PLANET_IDS.reduce((sum, id) => sum + 2 * BODIES[id].mean, 0) / LIGHT_KM
/** Driving without a stop. */
export const DRIVE_KMH = 120
export const yearsByCar = (km: number) => km / DRIVE_KMH / 24 / 365.25

// ---- between the Earth and the Moon

export const FILLERS = ['mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'] as const
export type Filler = (typeof FILLERS)[number]
export const MOON = { mean: 384400, near: 356400, far: 406700 }
/** Free space from ground to ground when the middles are this far apart. */
export const gapFor = (apart: number) => apart - BODIES.earth.wide - BODIES.moon.mean
/** Pole to pole, which is how the row is laid: the giants are flattened and take the least room this way. */
export const lengthOf = (id: Filler) => 2 * BODIES[id].tall
export const rowLength = (ids: readonly Filler[]) => ids.reduce((sum, id) => sum + lengthOf(id), 0)
/** The Moon has to be at least this far for all seven to fit. */
export const NEEDED = rowLength(FILLERS) + BODIES.earth.wide + BODIES.moon.mean

const TERMS = [[0, 0, 1, 0, -20905355], [2, 0, -1, 0, -3699111], [2, 0, 0, 0, -2955968], [0, 0, 2, 0, -569925], [0, 1, 0, 0, 48888], [0, 0, 0, 2, -3149], [2, 0, -2, 0, 246158], [2, -1, -1, 0, -152138], [2, 0, 1, 0, -170733], [2, -1, 0, 0, -204586], [0, 1, -1, 0, -129620], [1, 0, 0, 0, 108743], [0, 1, 1, 0, 104755], [2, 0, 0, -2, 10321], [0, 0, 1, -2, 79661], [4, 0, -1, 0, -34782], [0, 0, 3, 0, -23210], [4, 0, -2, 0, -21636], [2, 1, -1, 0, 24208], [2, 1, 0, 0, 30824], [1, 0, -1, 0, -8379], [1, 1, 0, 0, -16675], [2, -1, 1, 0, -12831], [2, 0, 2, 0, -10445], [4, 0, 0, 0, -11650], [2, 0, -3, 0, 14403], [0, 1, -2, 0, -7003], [2, -1, -2, 0, 10056], [1, 0, 1, 0, 6322], [2, -2, 0, 0, -9884]] as const
/** Distance of the Moon in km at a Julian day (Meeus, Astronomical Algorithms, chapter 47, the largest terms). */
export function moonAt(day: number) {
  const t = (day - 2451545) / 36525, rad = Math.PI / 180
  const d = 297.8501921 + 445267.1114034 * t, m = 357.5291092 + 35999.0502909 * t, n = 134.9633964 + 477198.8675055 * t, f = 93.272095 + 483202.0175233 * t
  return 385000.56 + TERMS.reduce((sum, [a, b, c, e, k]) => sum + k * Math.cos((a * d + b * m + c * n + e * f) * rad), 0) / 1000
}
export const julian = (ms: number) => ms / 86400000 + 2440587.5

// ---- the Sun as a basketball

/** A size 7 ball, in metres. */
export const BALL = 0.24
export const SHRINK = BALL / (2 * SUN_KM * 1000)
/** Metres in the shrunken world for kilometres in the real one. */
export const shrunk = (km: number) => km * 1000 * SHRINK
export const PROXIMA_AWAY = shrunk(PROXIMA_LY * LIGHT_YEAR_KM)
/** Proxima's radius is 0.154 of the Sun's. */
export const PROXIMA_BALL = 0.154 * BALL
/** Metres a second. */
export const LIGHT_CRAWL = shrunk(LIGHT_KM)

// ---- saying it

const digits = (n: number, k = 3) => { const v = Number(n.toPrecision(k)); return v >= 1000 ? Math.round(v).toLocaleString('en-US') : String(v) }
export function sayKm(km: number, english: boolean): string {
  if (english) return km >= 1e12 ? `${digits(km / 1e12)} trillion km` : km >= 9.995e8 ? `${digits(km / 1e9)} billion km` : km >= 9.995e5 ? `${digits(km / 1e6)} million km` : `${digits(km)} km`
  return km >= 1e12 ? `${digits(km / 1e12)} 万亿公里` : km >= 9.995e7 ? `${digits(km / 1e8)} 亿公里` : km >= 1e4 ? `${digits(km / 1e4)} 万公里` : `${digits(km)} 公里`
}
/** Clock time, to the second while that still means something. */
export function sayTime(seconds: number, english: boolean): string {
  const s = Math.floor(seconds), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, r = s % 60
  if (english) return h ? `${h} h ${m} min` : m ? `${m} min ${r} s` : `${seconds < 10 ? seconds.toFixed(1) : r} s`
  return h ? `${h} 小时 ${m} 分` : m ? `${m} 分 ${r} 秒` : `${seconds < 10 ? seconds.toFixed(1) : r} 秒`
}
export function sayYears(years: number, english: boolean): string {
  if (years < 1) { const days = Math.max(1, Math.round(years * 365.25)); return english ? `${days} day${days > 1 ? 's' : ''}` : `${days} 天` }
  const n = years < 10 ? years.toFixed(1).replace('.0', '') : digits(years)
  return english ? `${n} years` : `${n} 年`
}
/** Metres while they are few, then kilometres. */
export function sayHeight(metres: number, english: boolean): string {
  const km = metres / 1000, n = metres < 995 ? Math.round(metres / 10) * 10 : km < 10 ? Math.round(km * 10) / 10 : km < 100 ? Math.round(km) : Math.round(km / 10 ** Math.floor(Math.log10(km) - 1)) * 10 ** Math.floor(Math.log10(km) - 1)
  return `${n.toLocaleString('en-US')} ${metres < 995 ? (english ? 'm' : '米') : english ? 'km' : '公里'}`
}

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const mix = (a: number, b: number, k: number) => a + (b - a) * k
export const smooth = (a: number, b: number, x: number) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k) }
