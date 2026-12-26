/** The way home. The original outbound mission clocks remain unchanged.
 * Event times and masses: SP-4029. Flight fixes: MSC-00171, 7-II and 7-VII.
 * Between measured events the short manoeuvres and atmospheric entry are
 * illustrations. In particular, NASA had no telemetry during radio blackout. */
import { clamp, h, mix, read } from './math'
import { EARTH, MOON, moonAt, returnAt, returnFrom, returnTo } from './where'

export const LUNAR_START = h(124, 22, .79)
export const LUNAR_STOP = h(124, 29, 15.67)
export const DOCK = h(128, 3)
export const JETTISON = h(130, 9, 31.2)
export const TEI = { from: h(135, 23, 42.28), to: h(135, 26, 13.69) }
export const CORRECTION = { from: h(150, 29, 57.4), to: h(150, 30, 7.4) }
export const SM_DROP = h(194, 49, 12.7)
export const ENTRY = h(195, 3, 5.7)
export const DROGUE = h(195, 12, 6.9)
export const MAINS = h(195, 13, 20) // Barometric switch at about 10,000 ft, time approximate.
export const SPLASH = h(195, 18, 35)
export const UPRIGHT = SPLASH + 460
export const IMPACT_AT = 32 // seconds into the entry chapter
export const REEF = 10

export const returnChapters = [
  { id: 'lift', seconds: 10, clock: [
    [0, LUNAR_START - 2.8], [2.8, LUNAR_START], [7.8, LUNAR_START + 5], [10, LUNAR_START + 20],
  ] },
  { id: 'meet', seconds: 16, clock: [
    [0, LUNAR_START + 20], [5, LUNAR_STOP], [5.01, DOCK - 95], [10.4, DOCK],
    [12, DOCK + 18], [12.01, JETTISON - 2], [12.62, JETTISON], [16, JETTISON + 39],
  ] },
  { id: 'home', seconds: 24, clock: [
    [0, TEI.from - 4], [.6, TEI.from], [5.3, TEI.to], [7, h(136, 12)],
    [10.9, CORRECTION.from], [11.3, CORRECTION.to], [14.36, h(188)],
    [17.75, SM_DROP - 63], [18.8, SM_DROP], [23.1, SM_DROP + 67], [24, ENTRY - 9],
  ] },
  { id: 'entry', seconds: 40, clock: [
    [0, ENTRY - 9], [.65, ENTRY], [4, ENTRY + 72], [9.5, ENTRY + 231],
    [13, DROGUE - 9], [13.42, DROGUE - 1.6], [14.2, DROGUE], [15.15, DROGUE + 2.1],
    [18.35, MAINS - 1.3], [18.6, MAINS], [19.65, MAINS + 1.9],
    [20.5, MAINS + REEF], [21.56, MAINS + 14.3],
    [25.75, SPLASH - 167], [IMPACT_AT - 4.3, SPLASH - 12], [IMPACT_AT - 2, SPLASH - 2],
    [IMPACT_AT, SPLASH], [IMPACT_AT + 2.55, SPLASH + 2.55], [35.45, SPLASH + 28],
    [38.3, UPRIGHT], [40, UPRIGHT + 5],
  ] },
] as const
export type ReturnId = typeof returnChapters[number]['id']

const lb = .45359237 / 1000
/** Mass follows the vehicle being observed. At docking we begin to count
 * Columbia as well. The upward step there is intentional. */
export const returnMass: [number, number][] = [
  [LUNAR_START - .001, 16153.2 * lb], [LUNAR_START, 10776.6 * lb], [LUNAR_STOP, 5928.6 * lb],
  [DOCK - .001, 5738 * lb], [DOCK, 42585.4 * lb], [JETTISON - .001, (37100.5 + 5462.5) * lb],
  [JETTISON, 37100.5 * lb], [TEI.from, 36965.7 * lb], [TEI.to, 26792.7 * lb],
  [SM_DROP - .001, 26656.5 * lb], [SM_DROP, 12107.4 * lb], [ENTRY, 12095.5 * lb],
  [DROGUE, 11603.7 * lb], [MAINS, 11318.9 * lb], [SPLASH, 10873 * lb],
]

/** Initial net upward acceleration ~1.55 m/s². After clearing the descent
 * stage Eagle pitches towards a shallow, almost horizontal orbit. */
const climb = [
  [20, .31, .036], [45, 1.41, .093], [96, 4.68, .224], [175, 9.84, .46],
  [310, 15.93, .976], [LUNAR_STOP - LUNAR_START, 18.52, 5537.9 * .0003048],
] as const
export function riseAt(get: number) {
  const dt = Math.max(0, get - LUNAR_START)
  const coast = Math.max(0, get - LUNAR_STOP)
  const km = dt <= 20 ? .000775 * dt * dt : read(climb, dt)
  const speed = dt <= 20 ? .00155 * dt + dt*dt*.0000125 : read(climb, dt, 2)
  return { km, speed, coast }
}

const lunar = [
  [LUNAR_STOP, 10, 5537.9], [h(125, 19, 35), 47.4, 5382.1],
  [h(127, 3, 51.8), 44.1, 5391.5], [DOCK, 60.6, 5345.5],
  [JETTISON, 61.6, 5335.9], [TEI.from, 52.4, 5376], [TEI.to, 58.1, 8589],
] as const

/** Approximate ground track from the measured entry and landing fixes.
 * The small rise in altitude is the lift-guided skip. Peak speed is reached
 * after entry, before denser air starts to slow the spacecraft. */
const fall = [
  [ENTRY, 121.92, 36194.4 * .0003048, 0],
  [ENTRY + 26, 91.2, 36277.4 * .0003048, .10],
  [ENTRY + 48, 70.6, 10.72, .186],
  [ENTRY + 95, 54, 8.63, .357],
  [ENTRY + 144, 60, 7.43, .487],
  [ENTRY + 196, 67, 7.02, .615],
  [ENTRY + 254, 60, 6.21, .748],
  [ENTRY + 305, 47, 4.16, .853],
  [ENTRY + 371, 34, 1.58, .943],
  [ENTRY + 436, 22.1, .47, .982],
  [ENTRY + 503, 12.2, .195, .995],
  [DROGUE, 7.315, .149, 1],
  [DROGUE + 8, 6.52, .067, 1],
  [MAINS, 3.048, .046, 1],
  [MAINS + REEF, 2.701, .025, 1],
  [MAINS + 14, 2.646, .0088, 1],
  [SPLASH - 12, .108, .009, 1], [SPLASH, 0, .009, 1],
] as const

export function descentAt(get: number) {
  const phase = read(fall, get, 3)
  return {
    height: read(fall, get),
    speed: get >= SPLASH ? 0 : read(fall, get, 2),
    lat: mix(-3.19, 13.30, phase),
    lon: mix(171.96, 190.85, phase),
  }
}

export function aboveMoon(get: number) {
  return get >= h(71, 20) && get < h(146)
}

/** Spacecraft speeds are relative to the body shown by the altimeter. */
export function returnFlight(get: number) {
  const m = moonAt(get)
  if (get < TEI.to) {
    const earth = m.length() - EARTH
    if (get < LUNAR_STOP) {
      const { km: moon, speed } = riseAt(get)
      return { earth, moon, speed }
    }
    return { earth, moon: read(lunar, get)*1.852, speed: read(lunar, get, 2)*.0003048 }
  }
  if (get >= ENTRY) {
    const { height: earth, speed } = descentAt(get)
    return { earth, moon: m.length() - MOON, speed }
  }
  const p = returnAt(get)
  const start = clamp(get-1, returnFrom, returnTo-2), end = start+2
  const velocity = returnAt(end).sub(returnAt(start))
  if (aboveMoon(get)) velocity.sub(moonAt(end).sub(moonAt(start)))
  const radius = p.length()
  const earth = radius - 6378.137 + 21.38 * (p.z/radius)**2
  return { earth, moon: p.distanceTo(m) - MOON, speed: velocity.length()/2 }
}
