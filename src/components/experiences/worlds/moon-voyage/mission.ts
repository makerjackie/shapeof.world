/** What happened when, and what was left of the ship. Sources: SOURCE.md. */
import { read } from './math'
import { EARTH, moonAt, MOON, shipAt } from './where'

export const h = (hours: number, minutes = 0, seconds = 0) => hours * 3600 + minutes * 60 + seconds
export const LANDED = h(102, 45, 39.9)
/** Every time a main engine ran on the way there: start and end. */
export const burns = [
  { id: 's1', from: 0, to: 161.63 }, { id: 's2', from: 164, to: 548.22 }, { id: 's3', from: 552.2, to: 699.33 }, { id: 'tli', from: h(2, 44, 16.2), to: h(2, 50, 3.03) },
  { id: 'evade', from: h(4, 40, 1.72), to: h(4, 40, 4.65) }, { id: 'fix', from: h(26, 44, 58.64), to: h(26, 45, 1.77) }, { id: 'loi', from: h(75, 49, 50.37), to: h(75, 55, 47.9) }, { id: 'round', from: h(80, 11, 36.75), to: h(80, 11, 53.63) },
  { id: 'doi', from: h(101, 36, 14), to: h(101, 36, 44) }, { id: 'pdi', from: h(102, 33, 5.01), to: h(102, 45, 41.4) },
] as const
export const burning = burns.reduce((sum, b) => sum + b.to - b.from, 0)

const LB = 0.45359237
/** Weights at ignition in kilograms, and how much of each part was fuel (Apollo by the Numbers, ground ignition weights). */
export const weights = {
  s1: { all: 5023648 * LB, fuel: (3305786 + 1424889) * LB }, ring: { all: 11477 * LB, fuel: 0 }, s2: { all: 1058140 * LB, fuel: (819050 + 158116) * LB }, cone: { all: 8076 * LB, fuel: 0 }, s3: { all: 262613 * LB, fuel: (192497 + 43608) * LB },
  unit: { all: 4275 * LB, fuel: 0 }, shroud: { all: 3951 * LB, fuel: 0 }, lm: { all: 33278 * LB, fuel: (18184 + 5238) * LB }, sm: { all: (63507 - 12250) * LB, fuel: 40803 * LB }, cm: { all: 12250 * LB, fuel: 0 }, les: { all: 8910 * LB, fuel: 0 },
} as const
/** What the big tanks held, in kilograms: kerosene, liquid oxygen, liquid hydrogen. */
export const tanks = { s1: [1424889 * LB, 3305786 * LB, 0], s2: [0, 819050 * LB, 158116 * LB], s3: [0, 192497 * LB, 43608 * LB] } as const
export const TOTAL = 6477875 * LB
export const FUEL = Object.values(weights).reduce((sum, w) => sum + w.fuel, 0)
type Weight = { all: number; fuel: number; left: number }
const heap = (...ids: (keyof typeof weights)[]) => ({ all: ids.reduce((s, i) => s + weights[i].all, 0), fuel: ids.reduce((s, i) => s + weights[i].fuel, 0) })
/** The rocket in the six pieces it came apart in, from the bottom up, and what was left once each was gone. The escape tower goes with the second stage. */
export const pieceMass = (() => {
  const list = { s1: heap('s1', 'ring'), s2: heap('s2', 'cone', 'les'), s3: heap('s3', 'unit', 'shroud'), lm: heap('lm'), sm: heap('sm'), cm: heap('cm') } as const; let left = TOTAL
  return Object.fromEntries(Object.entries(list).map(([id, w]) => [id, { ...w, left: (left -= w.all) }])) as Record<keyof typeof list, Weight>
})()
/** The command module when it hit the sea. */
export const HOME = 10873 * LB

/** What still flies on toward the Moon, in tonnes. */
const mass: [number, number][] = [
  [-6.4, 2938], [0, 2897], [135.2, 1100], [161.6, 832], [162.3, 663], [192.3, 652], [548.2, 217], [552, 171], [699.3, 135.3], [h(2, 44, 16), 134.4], [h(2, 50, 3), 63.6], [h(3, 17), 61.8], [h(4, 17), 43.8], [h(75, 49, 50), 43.6], [h(75, 55, 48), 32.7], [h(80, 11, 54), 32.2], [h(100, 12), 32.1], [h(100, 12, 1), 15.3], [h(102, 33, 5), 15.1], [h(102, 39, 31), 10.2], [LANDED, 7.3],
]
export const massAt = (get: number) => read(mass, get)

/** The climb: seconds, kilometres up, kilometres a second. Measured against the ground until the ship is in orbit, then against the stars. */
const climb: [number, number, number][] = [[0, 0, 0], [5, 0.022, 0.0094], [10, 0.094, 0.0194], [15, 0.22, 0.031], [30, 1.4, 0.11], [66.3, 7.8, 0.321], [83, 13.6, 0.504], [135.2, 44, 1.622], [162.3, 66.7, 2.403], [192, 92, 2.5], [460.6, 180.2, 5.305], [548.2, 187.3, 6.513], [699.3, 191.1, 7.388], [709, 191.1, 7.793], [h(2, 44, 16), 195.9, 7.79], [h(2, 50, 3), 321, 10.84], [h(2, 50, 13), 334.4, 10.834]]
/** The last fifteen kilometres: seconds, metres up, metres a second down, metres a second forward, metres still to go, degrees tilted back. */
export const descent: [number, number, number, number, number, number][] = [
  [h(102, 33, 5), 15240, 0, 1696, 480000, 90], [h(102, 36, 13), 14000, 14, 1200, 215000, 84], [h(102, 39, 31), 7620, 41, 520, 42000, 62], [h(102, 41, 32), 2173, 38, 152, 8600, 52], [h(102, 41, 51), 1524, 30, 122, 5600, 40], [h(102, 42, 17), 914, 21, 96, 3200, 34], [h(102, 42, 31), 610, 15, 78, 2150, 30], [h(102, 43, 1), 229, 7, 32, 930, 20], [h(102, 43, 16), 165, 4.6, 21, 740, 9],
  [h(102, 43, 26), 122, 2.7, 17.7, 570, 4], [h(102, 43, 46), 91, 1.1, 14.3, 330, 7], [h(102, 44, 7), 76, 0.8, 5.8, 170, 9], [h(102, 44, 24), 61, 1.4, 3.4, 100, 6], [h(102, 44, 45), 30, 1.1, 2.7, 46, 4], [h(102, 45, 8), 18, 0.8, 0.6, 14, 2], [h(102, 45, 21), 9, 0.8, 0.9, 6, 2], [LANDED, 0, 0.5, 0, 0, 0],
]

export type ChapterId = 'pad' | 'stage' | 'orbit' | 'tli' | 'coast' | 'moon' | 'land'
/** The ride: how many seconds each part takes on screen, and the mission clock along it. */
export const chapters: readonly { id: ChapterId; seconds: number; clock: readonly (readonly [number, number])[] }[] = [
  { id: 'pad', seconds: 24, clock: [[0, -9], [24, 15]] },
  { id: 'stage', seconds: 19, clock: [[0, 159.5], [9.5, 169], [9.51, 189.5], [19, 199]] },
  { id: 'orbit', seconds: 15, clock: [[0, h(0, 16, 20)], [15, h(0, 18, 50)]] },
  { id: 'tli', seconds: 24, clock: [[0, h(2, 45)], [12, h(2, 50, 40)], [12.01, h(3, 15, 0)], [24, h(3, 24, 0)]] },
  { id: 'coast', seconds: 17, clock: [[0, h(4, 40)], [4, h(9)], [17, h(71)]] },
  { id: 'moon', seconds: 28, clock: [[0, h(71, 20)], [8, h(73, 10)], [8.01, h(75, 50)], [17, h(75, 55, 30)], [17.01, h(76, 18)], [28, h(76, 22)]] },
  // From the sixteenth second on, the clock keeps step with the recording in landing.mp3, where some silences are shortened.
  { id: 'land', seconds: 63, clock: [[0, h(102, 33, 5)], [8, h(102, 39, 31)], [8.01, h(102, 41, 32)], [16, h(102, 43, 1)], [16.01, h(102, 45, 1.4)], [16.6, h(102, 45, 2)], [22.9, h(102, 45, 10)], [32.3, h(102, 45, 17)], [35.7, h(102, 45, 25)], [37.7, h(102, 45, 27)], [45.5, LANDED], [46.5, h(102, 45, 44)], [47.9, h(102, 45, 57)], [51.6, h(102, 45, 58)], [54.1, h(102, 46, 2)], [54.6, h(102, 46, 6)], [61.1, h(102, 46, 13)], [63, h(102, 46, 15)]] },
]
/** Second of the chapter at which each recording begins. */
export const recordings = { pad: { clip: 'launch', from: 0.45, long: 24.8 }, land: { clip: 'landing', from: 16.01, long: 45.1 } } as const
export const rideSeconds = chapters.reduce((sum, c) => sum + c.seconds, 0)
/** Splits the place on the timeline (0 to 1) into a chapter and the seconds into it. */
export function chapterAt(ride: number) { let left = Math.min(1, Math.max(0, ride)) * rideSeconds; for (const c of chapters) { if (left < c.seconds || c === chapters[chapters.length - 1]) return { chapter: c, seconds: Math.min(left, c.seconds) }; left -= c.seconds } return { chapter: chapters[0], seconds: 0 } }
export function startOf(id: ChapterId) { let sum = 0; for (const c of chapters) { if (c.id === id) break; sum += c.seconds } return (sum + 0.001) / rideSeconds }
export const clockAt = (ride: number) => { const { chapter, seconds } = chapterAt(ride); return read(chapter.clock, seconds) }

/** Kilometres from the ground of the Earth, from the ground of the Moon, and kilometres a second. */
export function flightAt(get: number) {
  if (get < h(2, 50, 13)) return { earth: read(climb, get), moon: moonAt(get).length() - MOON, speed: get < 0 ? 0 : read(climb, get, 2) }
  if (get <= h(75, 49, 50)) { const p = shipAt(get), a = Math.max(h(2, 50, 13), get - 1), b = Math.min(h(75, 49, 50), get + 1); return { earth: p.length() - EARTH, moon: p.distanceTo(moonAt(get)) - MOON, speed: shipAt(b).distanceTo(shipAt(a)) / (b - a) } }
  if (get >= h(102, 33, 5)) return { earth: moonAt(get).length() - EARTH, moon: read(descent, get) / 1000, speed: get >= LANDED ? 0 : Math.hypot(read(descent, get, 2), read(descent, get, 3)) / 1000 }
  return { earth: moonAt(get).length() - EARTH, moon: get < h(76) ? 160 : 170, speed: get < h(75, 55, 48) ? 2.51 - (0.84 * (get - h(75, 49, 50))) / 358 : 1.62 }
}
