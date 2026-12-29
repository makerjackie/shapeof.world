/**
 * One front, seen from the side. Cold air always lies on the left and is the heavier one, so the surface between
 * the two always leans over it. Push the cold air to the right and it is a cold front; push the warm air to the
 * left and it is a warm front. Only the slope differs, and with it everything else.
 *
 * Sources for the numbers are in SOURCE.md. `s` is always the same thing: how many kilometres of cold air lie
 * between the town and the place where the front meets the ground. Below zero the town is still in the warm air.
 */
export type Kind = 'cold' | 'warm'

/** Heights are drawn this many times larger than widths; without it a front is as flat as a sheet of paper. */
export const LIFT = 40

/** Rise per kilometre (Met Office: 1 in 50, 1 in 150) and speed over the ground in km/h (FAA: 25–30 mph, 10–25 mph). */
export const FRONTS = {
  cold: { slope: 1 / 50, speed: 45, rain: [-10, 160] },
  warm: { slope: 1 / 150, speed: 30, rain: [0, 320] },
} as const

export const clamp = (x: number, low = 0, high = 1) => Math.min(high, Math.max(low, x))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
/** Goes smoothly from 0 at `a` to 1 at `b`, whichever is larger. */
export const ramp = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }

/** Height in kilometres of the surface between the two airs, `d` kilometres inside the cold air. */
export function surface(kind: Kind, d: number) {
  return d <= 0 ? 0 : d * FRONTS[kind].slope
}

/** 0 dry, 1 a downpour. */
export function rain(kind: Kind, s: number) {
  return kind === 'cold'
    ? ramp(-10, 4, s) * mix(1, .4, ramp(35, 90, s)) * (1 - ramp(105, 160, s))
    : ramp(320, 230, s) * mix(.62, .45, ramp(60, 300, s)) * (1 - ramp(12, 0, s))
}

/** How much of the sunshine reaches the ground. */
export function sunshine(kind: Kind, s: number) {
  return kind === 'cold'
    ? 1 - .22 * ramp(-150, -80, s) * (1 - ramp(-8, 0, s)) - (1 - .1) * ramp(-62, -14, s) * (1 - ramp(135, 245, s)) + .22 * ramp(-62, -14, s) * (1 - ramp(-8, 0, s))
    : mix(mix(1, .12, ramp(720, 260, s)), 1, 1 - ramp(-70, 0, s))
}

/** Degrees Celsius in the town. An example, not a forecast: how far it falls or rises differs every time. */
export function temperature(kind: Kind, s: number) {
  return kind === 'cold'
    ? 27 - 9 * ramp(-8, 26, s) - 2.6 * ramp(26, 120, s) + 1.6 * ramp(190, 300, s)
    : 18 - 6 * ramp(-60, 16, s) - 3 * ramp(16, 420, s) + 1.5 * ramp(520, 800, s)
}

/** Wind along the picture: above zero it blows to the right, out of the cold air. */
export function wind(kind: Kind, s: number) {
  return kind === 'cold' ? mix(-.55, 1, ramp(-12, 14, s)) - .25 * ramp(90, 260, s) : mix(-.9, -.3, ramp(-30, 30, s))
}

/** Hours of rain the town has had by now. */
export function rainHours(kind: Kind, s: number) {
  const { rain: [from, to], speed } = FRONTS[kind]
  return clamp(kind === 'cold' ? s - from : to - s, 0, to - from) / speed
}

/** Hours until the front reaches the town; below zero it has gone through. */
export function hoursAway(kind: Kind, s: number) {
  return (kind === 'cold' ? -s : s) / FRONTS[kind].speed
}

export type Weather = 'sun' | 'near' | 'storm' | 'rain' | 'clear' | 'cirrus' | 'veil' | 'grey' | 'steady' | 'mild'

/** What someone standing in the town would say. */
export function weather(kind: Kind, s: number): Weather {
  if (kind === 'cold') return s < -70 ? 'sun' : s < -8 ? 'near' : s < 70 ? 'storm' : s < 150 ? 'rain' : 'clear'
  return s > 620 ? 'cirrus' : s > 430 ? 'veil' : s > 315 ? 'grey' : s > 4 ? 'steady' : 'mild'
}

/** The sky over someone at a window, as amounts between 0 and 1. */
export function skyAt(kind: Kind, s: number) {
  const cold = kind === 'cold'
  return {
    /** Kilometres to the wall of cloud. */
    wall: cold ? -s : 900,
    puffs: cold ? 1 - .8 * ramp(-60, -20, s) * (1 - ramp(170, 260, s)) : ramp(-10, -70, s),
    cirrus: cold ? 0 : ramp(900, 720, s) * (1 - ramp(20, -40, s)),
    veil: cold ? 0 : ramp(720, 560, s) * (1 - ramp(10, -40, s)),
    alto: cold ? 0 : ramp(470, 330, s) * (1 - ramp(0, -45, s)),
    nimbo: cold ? ramp(-7, 6, s) * (1 - ramp(140, 235, s)) : ramp(340, 190, s) * (1 - ramp(6, -50, s)),
    rain: rain(kind, s),
    sun: sunshine(kind, s),
  }
}
export type Sky = ReturnType<typeof skyAt>

/** Where everything goes in a picture of this size, in CSS pixels. */
export function layout(width: number, height: number) {
  const tall = width / height < .9, low = height <= 510
  const ground = height * (tall ? .775 : low ? .79 : .8), top = tall ? Math.min(150, height * .18) : low ? 30 : 58
  /** Pixels per kilometre of height, and per kilometre of width. */
  const up = (ground - top) / 12.4, along = up / LIFT
  /** The painted valley: its height, and how far down the ground by the town lies in it. */
  const strip = height * (tall ? .5 : .455)
  return { width, height, tall, low, ground, up, along, strip }
}
export type Layout = ReturnType<typeof layout>

/** Where the town stands, as a share of the width. */
export const TOWN = { open: { wide: .81, tall: .74, low: .89 }, cold: { wide: .6, tall: .62 }, warm: { wide: .33, tall: .4 } } as const
export const townAt = (stand: keyof typeof TOWN, l: Layout) => l.width * (stand === 'open' && l.low && !l.tall ? TOWN.open.low : TOWN[stand][l.tall ? 'tall' : 'wide'])

/** How far the front can be pushed, from the first picture to the last, in kilometres of cold air over the town. */
export function journey(kind: Kind, l: Layout): readonly [start: number, end: number] {
  const town = townAt(kind, l), room = (share: number) => (l.width * share - town) / l.along
  return kind === 'cold' ? [clamp(room(l.tall ? .1 : .3), -420, -120), 290] : [clamp(room(.955), 640, 760), -95]
}

/** The first picture: the front half way across, the town still in the sun. */
export const opening = (l: Layout) => (l.width * (l.tall ? .47 : l.low ? .74 : .645) - townAt('open', l)) / l.along

/** Where the hand holds the front, in CSS pixels left of its foot and above the ground. */
export function grip(kind: Kind, l: Layout) {
  const high = kind === 'cold' ? 1.35 : .8
  return { x: (kind === 'cold' ? 1.3 : 2.8) * l.up, y: high * l.up }
}

/** From the window the last hour before a cold front holds nearly all there is to see, so time runs slower there. */
export function windowPath(kind: Kind, p: number) {
  if (kind === 'warm') return mix(610, -80, p)
  return p < .6 ? -200 * (1 - p / .6) ** 2.2 : 285 * ((p - .6) / .4) ** 1.35
}

/** Where the front meets the ground, in CSS pixels. */
export const footAt = (stand: keyof typeof TOWN, l: Layout, s: number) => townAt(stand, l) + s * l.along
