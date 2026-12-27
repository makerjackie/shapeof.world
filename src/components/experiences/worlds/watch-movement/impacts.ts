import { stageMarks, type Side } from './escapement'
import { amplitude, type Settings, type WatchState } from './model'

const CONTACTS = ['unlock', 'impulse', 'lock'] as const
export type Contact = (typeof CONTACTS)[number]
export type Impact = { contact: Contact; side: Side; fraction: number }

/**
 * A complete release and landing can fit between two pictures. Locate each
 * crossing of the actual stone geometry in the interval (before, after].
 * Positive swing is always in the direction of travel, on either beat.
 */
export function impacts(before: WatchState, after: WatchState, settings: Settings): Impact[] {
  if (before.jammed || after.jammed) return []
  const from = before.beats + before.phase, to = after.beats + after.phase
  if (to <= from || !before.reserve) return []
  const a = amplitude(before, settings) * 180 / Math.PI
  const b = after.reserve > 0 ? amplitude(after, settings) * 180 / Math.PI : a
  const heard: Impact[] = []
  for (let beat = Math.floor(from + .5); beat <= Math.floor(to + .5); beat++) {
    const side = beat % 2 ? 'exit' : 'entry', marks = stageMarks(side)
    for (const contact of CONTACTS) {
      // Subtract the whole beats before adding the fraction, so resuming on
      // the very edge of a paused lock cannot sound that same contact again.
      const d0 = before.beats - beat + before.phase - Math.asin(marks[contact] / a) / Math.PI
      const d1 = after.beats - beat + after.phase - Math.asin(marks[contact] / b) / Math.PI
      if (d0 < 0 && d1 >= 0) heard.push({ contact, side, fraction: -d0 / (d1 - d0) })
    }
  }
  return heard
}

export type Voice = Contact | 'ratchet' | 'gear' | 'seat' | 'set'
// The case rings for a few milliseconds after the much shorter metal strike.
// These are designed sounds for this watch, never recordings of a movement.
const PROFILES: Record<Voice, [pitch: number, decay: number, level: number]> = {
  unlock: [3400, .0048, .19],
  impulse: [2460, .0054, .14],
  lock: [3910, .0078, .49],
  ratchet: [2350, .0031, .17],
  gear: [1630, .0048, .13],
  seat: [1110, .0125, .36],
  set: [2020, .0053, .2],
}

/** Short, inharmonic decays over a repeatable high-passed impact. */
export function strike(kind: Voice, high: boolean, samples: Float32Array, sampleRate: number) {
  const [hz, decay, level] = PROFILES[kind]
  const freq = hz * (high ? 1.08 : .94)
  let seed = hz + (high ? 77 : 31), previous = 0
  for (let i = 0; i < samples.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const white = seed / 2147483648 - 1, t = i / sampleRate, angle = t * freq * 2 * Math.PI
    const metal = .31 * Math.sin(angle) + .24 * Math.sin(angle * 1.538) + .12 * Math.sin(angle * 1.943)
    const body = .23 * Math.sin(angle * .382) + .19 * Math.sin(angle * .164)
    const attack = (.62 * white - .4 * previous) * Math.exp(-t / .0015)
    samples[i] = level * Math.min(1, t / .00018) * (attack + metal * Math.exp(-t / decay) + body * Math.exp(-t / (decay * 1.4)))
    previous = white
  }
}
