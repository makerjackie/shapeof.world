/** The voices of the street: who calls what, where, and at what time of day. Nothing here touches the browser's audio. */

/** Every file is AI-generated; SOURCE.md lists the words, where they come from and which model made them. */
export const CLIPS = ['drinks', 'cakes', 'scissors', 'flowers', 'roses', 'festival', 'bones', 'running', 'look', 'alarm', 'steady', 'way', 'haul', 'welcome', 'order', 'noodles', 'tale', 'bravo', 'tea', 'watch', 'dawn'] as const
export type ClipId = (typeof CLIPS)[number]
export type Voice = {
  clip: ClipId; x: number; z: number
  /** Comes from whoever of this kind is closest to the place, and goes along with them. */
  who?: readonly string[]
  /** Comes from a boat instead, by its number in the town. */
  boat?: number
  /** Heard only while that boat is this close to the bridge, in metres. */
  near?: number
  /** Comes from the first of the men who pull a boat. A work song goes on under everyone's talk. */
  tow?: boolean
  /** From and until, in hours; past midnight is written as more than 24. */
  hours: readonly [number, number]
  /** Seconds of quiet after a call. */
  rest: readonly [number, number]
  loud: number
  /** Shouting, a work song and struck iron or wood carry this many times further than a call across a stall. */
  carry?: number
  /** Answered at once by another clip from the same place. */
  then?: ClipId
}

const DAY = [6.2, 19.4] as const, LATE = [6.2, 23.6] as const, SELLER = ['seller', 'porter', 'worker', 'hat'] as const
export const VOICES: readonly Voice[] = [
  // Round the bridge and the square before it.
  { clip: 'alarm', x: 0, z: 0, boat: 0, near: 40, hours: DAY, rest: [34, 60], loud: 1, carry: 1.6 },
  { clip: 'haul', x: -40, z: -42, tow: true, hours: DAY, rest: [4, 9], loud: 1, carry: 2.2 },
  // The jam at the top of the bridge: a sedan chair going one way, a man on a horse the other.
  { clip: 'way', x: -1.6, z: 4.3, who: ['worker', 'porter'], hours: DAY, rest: [22, 44], loud: 0.95 },
  { clip: 'drinks', x: -12.5, z: 40, who: SELLER, hours: LATE, rest: [16, 34], loud: 1 },
  { clip: 'cakes', x: -3, z: 30.5, who: SELLER, hours: DAY, rest: [18, 36], loud: 1 },
  { clip: 'scissors', x: -17, z: 25, who: SELLER, hours: DAY, rest: [20, 44], loud: 0.95 },
  { clip: 'bones', x: -27, z: 28, who: ['child'], hours: [5, 10.5], rest: [20, 42], loud: 0.95 },
  { clip: 'running', x: -22, z: 34, who: ['child'], hours: DAY, rest: [40, 80], loud: 0.8 },
  { clip: 'look', x: 3.5, z: 3, who: ['child'], hours: DAY, rest: [45, 90], loud: 0.9 },
  { clip: 'steady', x: -40, z: -20, boat: 2, hours: DAY, rest: [22, 46], loud: 1 },
  // The street to the gate.
  { clip: 'noodles', x: -39.4, z: 44.6, who: ['waiter'], hours: LATE, rest: [30, 60], loud: 0.85 },
  { clip: 'flowers', x: -62, z: 32, who: ['woman'], hours: DAY, rest: [16, 34], loud: 0.95 },
  { clip: 'festival', x: -98, z: 31, who: SELLER, hours: DAY, rest: [18, 38], loud: 0.95 },
  { clip: 'cakes', x: -128, z: 27, who: SELLER, hours: DAY, rest: [24, 48], loud: 0.95 },
  // Over the river, and out by the wharf.
  { clip: 'drinks', x: 36, z: -27, who: SELLER, hours: DAY, rest: [22, 44], loud: 0.95 },
  { clip: 'steady', x: 96, z: 18, boat: 3, hours: DAY, rest: [28, 56], loud: 0.9 },
  // Inside the gate.
  { clip: 'roses', x: -212, z: 25, who: ['woman'], hours: DAY, rest: [16, 34], loud: 0.95 },
  { clip: 'welcome', x: -222.6, z: 19.4, who: ['waiter'], hours: LATE, rest: [18, 36], loud: 1 },
  { clip: 'order', x: -224, z: 16, hours: LATE, rest: [26, 52], loud: 0.8 },
  { clip: 'drinks', x: -231, z: 20.5, who: SELLER, hours: LATE, rest: [26, 50], loud: 0.9 },
  { clip: 'tale', x: -239, z: 22.6, who: ['teller'], hours: LATE, rest: [16, 30], loud: 0.95, then: 'bravo' },
  { clip: 'cakes', x: -252, z: 20, who: SELLER, hours: LATE, rest: [20, 40], loud: 0.95 },
  { clip: 'bones', x: -262, z: 22, who: ['child'], hours: [5, 10.5], rest: [18, 36], loud: 0.95 },
  { clip: 'scissors', x: -268, z: 33, who: SELLER, hours: DAY, rest: [24, 50], loud: 0.9 },
  // After dark, and before light.
  { clip: 'tea', x: -18, z: 32, who: SELLER, hours: [20.4, 29], rest: [14, 30], loud: 0.95 },
  { clip: 'tea', x: -222, z: 27, who: SELLER, hours: [20.4, 29], rest: [16, 34], loud: 0.95 },
  { clip: 'watch', x: -70, z: 32, hours: [20, 28.6], rest: [24, 50], loud: 0.75, carry: 1.6 },
  { clip: 'watch', x: -250, z: 40, hours: [20, 28.6], rest: [30, 60], loud: 0.75, carry: 1.6 },
  { clip: 'dawn', x: -44, z: 33, hours: [4.6, 6.6], rest: [9, 20], loud: 0.85, carry: 1.6 },
  { clip: 'dawn', x: -206, z: 27, hours: [4.6, 6.6], rest: [10, 22], loud: 0.85, carry: 1.6 },
]

/** Nobody is heard from further away than this, in metres. */
export const REACH = 62
export const awake = (v: Voice, hour: number) => (hour >= v.hours[0] && hour <= v.hours[1]) || (hour + 24 >= v.hours[0] && hour + 24 <= v.hours[1])
/** Loudness and brightness of a voice `d` metres away: distance takes away the high end first. */
export const heard = (d: number, carry = 1) => ({ gain: 5 * carry / Math.max(5 * carry, d) * Math.min(1, Math.max(0, (REACH - d) / 18)), cut: Math.max(1500, 15000 * Math.exp(-d / 36)) })
/** How far to the left (-1) or right (1) a voice is heard; `right` points to the listener's right hand. */
export const side = (dx: number, dy: number, dz: number, right: readonly [number, number]) => 0.85 * (dx * right[0] + dz * right[1]) / Math.max(4, Math.hypot(dx, dy, dz))
/** Where one listens from: on foot from one's own ears, from the air from somewhere above the place one looks at. */
export function ears(eye: readonly [number, number, number], at: readonly [number, number, number] | null): [number, number, number] {
  if (!at) return [...eye]
  const d = Math.hypot(eye[0] - at[0], eye[1] - at[1], eye[2] - at[2]), k = d ? Math.min(1, (9 + d * 0.2) / d) : 0
  return [at[0] + (eye[0] - at[0]) * k, at[1] + (eye[1] - at[1]) * k, at[2] + (eye[2] - at[2]) * k]
}
/** A voice that is waiting for its turn. */
export type Turn = { voice: Voice; next: number; d: number }
/** Who calls now: the closest whose rest is over, unless two are calling already. */
export function speaks(turns: readonly Turn[], now: number, hour: number, busy: number): Turn | null {
  let best: Turn | null = null
  for (const t of turns) if (t.next <= now && awake(t.voice, hour) && (t.voice.tow ? t.d < REACH : busy < 2 && t.d < REACH * (busy ? 0.4 : 0.92)) && (!best || t.d < best.d)) best = t
  return best
}
