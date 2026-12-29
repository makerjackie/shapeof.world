import { readBoolean, readNumber, readOption } from '~/lib/share-state'
import { mainSky, twin } from './story'

const MODES = ['look', 'space', 'nudge', 'fate', 'dance'] as const

/** A glimpse of the experiment at the exact instant of impact.
 * Keep the first stop selected so Start still leads to the first morning. */
export function oneMetre() {
  return { mode: 'nudge' as const, day: 0, opening: true, nudge: 0, apart: mainSky().course.endsAt, paths: false }
}

export function readStart(state: Record<string, string>) {
  const mode = readOption(state, 'mode', MODES, 'look'), last = mainSky().course.last
  const day = readNumber(state, 'day', 0, { min: 0, max: last })
  const opening = mode === 'look' && day === 0
  if (opening && readBoolean(state, 'preview', false)) return oneMetre()
  const nudge = Math.floor(readNumber(state, 'nudge', 0, { min: 0, max: 2 }))
  const apart = mode === 'nudge' ? Math.max(twin(nudge).from, readNumber(state, 'apart', 0, { min: 0, max: last + 24 })) : 0
  return { mode, opening, day, nudge, apart, paths: readBoolean(state, 'paths', false) }
}
