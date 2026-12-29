import { bound, lerp, smooth } from './model'

/** One spring day in the compound. The clock is in hours, and everything
 * that follows the light takes it from here: sun, sky, windows, people. */
export const HOMES = 204
export const DAWN = 6.2, DUSK = 18.4

/** On and off in the evening, then on and off before leaving in the morning.
 * An evening that runs past midnight counts on: 24.5 is half past twelve. */
export type Hours = readonly [on: number, off: number, up: number, out: number]
const never: Hours = [30, 30, 30, 30]

function chance(i: number, k: number) {
  const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453
  return s - Math.floor(s)
}
/** Two throws make early and late households rarer than the ones in between. */
const about = (i: number, k: number, middle: number, spread: number) =>
  middle + spread * (chance(i, k) + chance(i, k + 9) - 1)

/** When somebody is up in each household. Invented, but fixed. */
export function homeHours(i: number): Hours {
  if (chance(i, 1) < .07) return never
  const on = about(i, 2, 18.95, 1.35), up = about(i, 4, 6.35, .95)
  return [on, about(i, 3, 23.1, 1.7), up, Math.min(8.1, up + about(i, 5, .9, .5))]
}
/** Bedrooms and kitchens light up for a part of the household's evening. */
export function roomHours(i: number, room: number): Hours {
  const home = homeHours(i)
  if (room === 0 || home === never) return home
  const k = 20 + room * 7
  if (chance(i, k) < .3) return never
  const span = home[1] - home[0]
  const on = home[0] + span * .45 * chance(i, k + 1)
  const morning = chance(i, k + 3) < .5
  return [on, lerp(on + .5, home[1], chance(i, k + 2)), morning ? home[2] + .1 : 30, morning ? home[3] - .1 : 30]
}
export function lit(hour: number, [on, off, up, out]: Hours) {
  const late = hour < 4 ? hour + 24 : hour
  return late >= on && late < off || hour >= up && hour < out
}
const homes = Array.from({ length: HOMES }, (_, i) => homeHours(i))
export const litHomes = (hour: number, power = true) => power ? homes.reduce((n, h) => n + (lit(hour, h) ? 1 : 0), 0) : 0

/** 0 by day, 1 at night. Drives lamps and everything with a bulb in it. */
export const darkness = (hour: number) => 1 - smooth(hour, 5.5, 6.7) * (1 - smooth(hour, 17.7, 19.1))

/** Rises in the east (+x), stands in the south (+z) at noon, sets in the west. */
export function sunAt(hour: number): [number, number, number] {
  const a = Math.PI * (hour - DAWN) / (DUSK - DAWN)
  const x = Math.cos(a), y = Math.sin(a) * 1.28, z = .42 + Math.max(0, Math.sin(a)) * .62
  const r = Math.hypot(x, y, z)
  return [x / r, y / r, z / r]
}

type RGB = readonly [number, number, number]
type Light = { zenith: RGB; low: RGB; ground: RGB; sun: RGB; power: number; sky: number; glow: number; exposure: number }
const hex = (n: number): RGB => [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => {
  const c = v / 255
  return c < .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4
}) as unknown as RGB
const key = (hour: number, zenith: number, low: number, ground: number, sun: number, power: number, sky: number, glow: number, exposure: number) =>
  ({ hour, zenith: hex(zenith), low: hex(low), ground: hex(ground), sun: hex(sun), power, sky, glow, exposure })
/** Mixed by eye from photographs of a clear day. Not measured values. */
const keys = [
  key(0, 0x16264d, 0x34466f, 0x2b3550, 0x9db9f2, .55, .78, 0, 1.16),
  key(4.6, 0x1a2d58, 0x3f5078, 0x323c56, 0x9db9f2, .5, .8, 0, 1.16),
  key(5.7, 0x47639a, 0xe5a58d, 0x7a6b70, 0xffb08a, .1, .95, .55, 1.1),
  key(6.3, 0x76a0cf, 0xffcf9f, 0xa79683, 0xffb172, 1.7, 1.02, 1, 1.04),
  key(7.6, 0x6da7da, 0xf0e6d2, 0xb5a78f, 0xffdcae, 3.1, 1.06, .5, 1),
  key(10, 0x5b9fdc, 0xdcebf0, 0xb9ae98, 0xfff0d6, 3.6, 1.1, .1, .98),
  key(13, 0x5297da, 0xd9ebf3, 0xbab09b, 0xfff4e0, 3.7, 1.1, .1, .97),
  key(15.6, 0x5f9fd8, 0xeee7d6, 0xb9a98e, 0xffe3b4, 3.4, 1.07, .3, .99),
  key(17.4, 0x6b93c6, 0xffc88e, 0xae957c, 0xffb06a, 2.5, 1, .95, 1.03),
  key(18.3, 0x52719f, 0xf0a884, 0x86776f, 0xff9e6c, .7, .94, .9, 1.09),
  key(19.1, 0x2a4276, 0x8d86a3, 0x474d62, 0x9db9f2, .22, .86, .25, 1.15),
  key(20.2, 0x182a58, 0x45517f, 0x333d5c, 0x9db9f2, .5, .8, .04, 1.17),
  key(24, 0x16264d, 0x34466f, 0x2b3550, 0x9db9f2, .55, .78, 0, 1.16),
]
const mix = (a: RGB, b: RGB, f: number) => [lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)] as const
export function lightAt(time: number): Light {
  const hour = (time % 24 + 24) % 24
  let i = 0
  while (keys[i + 1].hour <= hour && i < keys.length - 2) i++
  const a = keys[i], b = keys[i + 1], f = bound((hour - a.hour) / (b.hour - a.hour))
  return {
    zenith: mix(a.zenith, b.zenith, f), low: mix(a.low, b.low, f), ground: mix(a.ground, b.ground, f), sun: mix(a.sun, b.sun, f),
    power: lerp(a.power, b.power, f), sky: lerp(a.sky, b.sky, f), glow: lerp(a.glow, b.glow, f), exposure: lerp(a.exposure, b.exposure, f),
  }
}

export function clock(hour: number) {
  const m = Math.floor(((hour % 24 + 24) % 24) * 60 + 1e-6)
  return Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0')
}
/** The same, the way it is said after 上午 or 下午: from one to twelve. */
export const spoken = (hour: number) => clock(hour % 24 >= 13 ? hour % 24 - 12 : hour)
/** The word that goes in front of the time. */
export function partOfDay(hour: number) {
  const h = (hour % 24 + 24) % 24
  return h < 5 ? '深夜' : h < 7 ? '清晨' : h < 11.5 ? '上午' : h < 13.5 ? '中午' : h < 17 ? '下午' : h < 19 ? '傍晚' : h < 23 ? '晚上' : '深夜'
}
