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
