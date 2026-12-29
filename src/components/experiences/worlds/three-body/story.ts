/** The one course everyone sees, cut into eras, and its twins with the red sun moved a little. */
import { Course, moved, type Start } from './course.ts'
import { pairStart } from './fate.ts'
import { Sky, type Moment, type Spin } from './moment.ts'

/** Found by search among many random starts (tools: see SOURCE.md). Suns white, orange, red, then the planet: AU, then AU a day. */
export const START: Start = [0.14052, -0.22121, -0.01695, -0.09026, 0.03629, 0.07595, -0.13748, 0.38512, -0.08697, -0.21514, 0.48681, -0.13483, 0.0019182, -0.0052227, 0.0058205, -0.022059, 0.0045885, -0.0025314, 0.0312546, 0.0031467, -0.0076165, 0.0042896, 0.020371, 0.0007253]
export const spin: Spin = { days: 64.4, axis: [126.2, 55], latitude: 52.9, phase: 85.8 }
/** Where the ground camera looks by itself, degrees from north: over the lake, to the south. */
export const HOME_YAW = 186
const YEAR = 365.25, LONGEST = 9 * YEAR, AFTER = 150

const RAD = Math.PI / 180
const between = (a: Moment, b: Moment, k: number) => { const p = a.suns[k].space, q = b.suns[k].space; return Math.acos(Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2])) / RAD }
function once<T>(make: () => T) { let kept: T | undefined; return () => (kept ??= make()) }

export const mainSky = once(() => new Sky(new Course(START, LONGEST, AFTER), spin))

// ————— Eras —————

export type EraId = 'mild' | 'cold' | 'hot' | 'near' | 'gone'
export type Era = { id: EraId; from: number; to: number }
/** What kind of time it is, told from the warmth of the air. Short spells are counted with what surrounds them. */
export function erasOf(sky: Sky): Era[] {
  const { course } = sky, last = course.last, out: Era[] = [], kinds: EraId[] = []
  for (let day = 0; day <= last; day++) {
    const m = sky.at(day), wide = Math.max(...m.suns.map(s => s.wide))
    kinds.push(course.end !== 'alive' && day > course.endsAt ? 'gone' : wide > 3 ? 'near' : m.air < -12 ? 'cold' : m.air > 62 ? 'hot' : 'mild')
  }
  for (let from = 0, day = 1; day <= kinds.length; day++) if (day === kinds.length || kinds[day] !== kinds[from]) { out.push({ id: kinds[from], from, to: day }); from = day }
  for (let short = 10; short <= 22; short += 4) for (let i = 1; i < out.length - 1; i++) { const e = out[i]; if (e.to - e.from < short && e.id !== 'near' && e.id !== 'gone') { const before = out[i - 1], after = out[i + 1]; if (before.id === after.id) { before.to = after.to; out.splice(i, 2) } else { (before.id === 'near' ? after : before).id === before.id ? before.to = e.to : after.from = e.from; out.splice(i, 1) } i-- } }
  return out
}
export const eras = once(() => erasOf(mainSky()))
export const eraAt = (day: number) => { const list = eras(); return list.find(e => day < e.to) ?? list[list.length - 1] }
export type Telling = Exclude<EraId, 'gone'> | 'warming' | 'cooling'
/** What to say on a day. The air lags behind the light, so a hot time is only put down to the suns while they really shine harder than here. */
export function tellingAt(day: number): Telling {
  const { id } = eraAt(day), sky = mainSky(), m = sky.at(day); if (id === 'near') return id
  if (id === 'hot') return m.light < 2 ? 'cooling' : 'hot'
  if (id === 'cold') return m.light > 0.9 ? 'warming' : 'cold'
  return m.air <= 45 ? 'mild' : sky.at(Math.min(sky.course.last, day + 1)).air > m.air ? 'warming' : 'cooling'
}

/** Places worth jumping to: a few days before each. */
export type ChapterId = 'three' | 'cold' | 'near' | 'last'
const APPROACH = 4
export const chapters = once((): { id: ChapterId; day: number }[] => {
  const list = eras(), sky = mainSky(), longest = list.filter(e => e.id === 'cold').sort((a, b) => b.to - b.from - (a.to - a.from))[0]
  let wide = 0, near = 0; for (let day = 60; day < sky.course.endsAt - 60; day += 0.5) { const w = Math.max(...sky.at(day).suns.map(s => s.wide)); if (w > wide) { wide = w; near = day } }
  // The long winter opens on its last morning with all three suns in the picture, small and low; most of the time they stand overhead, where nobody sees them.
  const low = (day: number) => sky.at(day).suns.every(s => s.lift > 20); let cold = longest?.to ?? 200; while (cold > (longest?.from ?? 0) && !low(cold)) cold--; while (cold > (longest?.from ?? 0) && low(cold - 1)) cold--
  return ([{ id: 'three', day: 0 }, { id: 'cold', day: cold }, { id: 'near', day: near - APPROACH }, { id: 'last', day: sky.course.endsAt - 45 }] as { id: ChapterId; day: number }[]).sort((a, b) => a.day - b.day)
})

/** Keep the whole approach on the time bar. Start playback just before
 * sunrise, or show the closest pass itself when time is stopped. */
export function firstDayOf(id: ChapterId, still: boolean) {
  const { day } = chapters().find(c => c.id === id)!
  return id === 'near' ? day + APPROACH - (still ? 0 : 0.5) : day
}

/** Days that pass in a second of film: `base` most of the time, fewer while a sun rushes past. */
export function daysPerSecond(sky: Sky, day: number, base: number) {
  const a = sky.at(day), b = sky.at(Math.min(sky.course.last, day + 0.25)); let fast = 0
  a.suns.forEach((s, k) => { fast = Math.max(fast, between(a, b, k) * 4 * Math.min(1, s.wide / 1.6)) })
  // Nights go by faster.
  const up = Math.min(1, Math.max(0, (Math.max(...a.suns.map(s => s.lift)) + 9) / 9)); return (base * (1.9 - 0.9 * up)) / (1 + fast / 9)
}

/** Ground temperature along the whole course, as colours for the bar under the picture. */
export function stripes(sky: Sky, until: number, bars = 160) { return Array.from({ length: bars }, (_, i) => { const day = ((i + 0.5) / bars) * until; return day > sky.course.last ? null : sky.at(day).air }) }
export const heatColour = (celsius: number) => {
  const stops: [number, number[]][] = [[-110, [18, 28, 66]], [-60, [40, 84, 158]], [-20, [126, 178, 222]], [8, [206, 224, 222]], [22, [244, 222, 160]], [55, [238, 142, 62]], [110, [196, 44, 34]], [260, [110, 10, 28]]]
  let i = 1; while (i < stops.length - 1 && celsius > stops[i][0]) i++
  const [a, from] = stops[i - 1], [b, to] = stops[i], t = Math.min(1, Math.max(0, (celsius - a) / (b - a))); return `rgb(${from.map((v, k) => Math.round(v + (to[k] - v) * t)).join(' ')})`
}

// ————— Twins —————

/** How far the red sun is moved, km. */
export const nudges = [0.001, 1, 1000] as const
/** First day on which a sun is up and stands more than ten degrees away from where it stands in the other world; and first day on which the air differs by more than 20 °C. Written down to save time; the test works them out again. */
export const partings = [1036.25, 776.25, 381.75] as const, strangers = [1037.75, 875.5, 527.25] as const
const firstDay = (a: Sky, b: Sky, differ: (p: Moment, q: Moment) => boolean) => { const end = Math.min(a.course.last, b.course.last); let day = 0; while (day < end && !differ(a.at(day), b.at(day))) day += 0.25; return day }
export const partingOf = (a: Sky, b: Sky) => firstDay(a, b, (p, q) => p.suns.some((s, i) => (s.lift > 0 || q.suns[i].lift > 0) && between(p, q, i) > 10))
export const strangersOf = (a: Sky, b: Sky) => firstDay(a, b, (p, q) => Math.abs(p.air - q.air) > 20)
export type Twin = {
  sky: Sky
  parts: number
  /** A little longer than the first world lasts. */
  until: number
  /** The days worth showing: a last look at two equal skies, the first difference, day beside night, and the end. The film skips the rest. */
  film: [number, number][]
  /** Where the film starts, a few days before the skies part. Everything earlier looks the same on both sides. */
  from: number
  /** One day that tells it all, for those who do not want the picture to move. */
  shows: number
}
/** Days on which the left world has a sun well up and the right one has none. */
const contrasts: ([number, number] | null)[] = [null, [1000, 1019], [648, 666]], telling = [1040.5, 1010, 657]
const twins: (Twin | undefined)[] = []
export function twin(k: number): Twin {
  return (twins[k] ??= (() => {
    const sky = new Sky(new Course(moved(START, 2, nudges[k]), LONGEST, AFTER), spin)
    const parts = partings[k], { last, endsAt } = mainSky().course, until = Math.min(last + 24, sky.course.last), beside = contrasts[k]
    const film: [number, number][] = beside ? [[parts - 3, parts + 7], beside, [endsAt - 4, until]] : [[parts - 5, until]]; return { sky, parts, until, film, from: film[0][0], shows: telling[k] }
  })())
}

// ————— Suns for the crowds of planets —————

/** The same three suns with no planet of their own to follow: it is parked far away. */
const parked = (s: Start): Start => [...s.slice(0, 9), 500, 0, 0, ...s.slice(12, 21), 0, 0, 0]
const jumble = once(() => new Course(parked(START), 10 * YEAR, 0, 1e-12)), pair = once(() => new Course(pairStart(), 10 * YEAR, 0, 1e-12))
export const crowdCourse = (kind: 'jumble' | 'pair') => (kind === 'pair' ? pair() : jumble())

export type { Dance } from './dances'
