/** Which step a link opens, new ones (`s=`) and those from the old classroom version (`#chapter=`). */
import { readNumber, readOption } from '~/lib/share-state'
import { FOOT, MAX_WARMING, TOP } from './model'

export const STEPS = ['foot', 'climb', 'line', 'warm', 'north'] as const
export type StepId = (typeof STEPS)[number]
export type Opening = { step: StepId; height?: number; warming?: number }

/** The old chapters: overview, layers, biomes, mountain, seasons, succession. */
const OLD: Record<string, StepId> = { overview: 'foot', layers: 'foot', biomes: 'climb', mountain: 'climb', seasons: 'line', succession: 'warm' }

export function openLink(state: Record<string, string>, hash: string): Opening {
  if (Object.hasOwn(state, 'step')) {
    const step = readOption(state, 'step', STEPS, 'foot')
    return {
      step,
      height: Object.hasOwn(state, 'h') ? readNumber(state, 'h', FOOT, { min: FOOT, max: TOP }) : undefined,
      warming: Object.hasOwn(state, 'warm') ? readNumber(state, 'warm', 0, { min: 0, max: MAX_WARMING }) : undefined,
    }
  }
  const old = new URLSearchParams(hash.replace(/^#/, '')), step = OLD[old.get('chapter') ?? '']
  if (!step) return { step: 'foot' }
  // The old mountain counted its height from 0 to 100.
  const share = Number(old.get('altitude') ?? NaN)
  return { step, height: old.get('chapter') === 'mountain' && Number.isFinite(share) ? FOOT + (TOP - FOOT) * Math.min(100, Math.max(0, share)) / 100 : undefined }
}
