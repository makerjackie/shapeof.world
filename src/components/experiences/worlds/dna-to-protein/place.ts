/** Where a link leads, and what a link has to say. Links of the first version named one of five modes; they still open. */
import { readBoolean, readNumber, readOption } from '~/lib/share-state'
import { FILM } from './film'
import { LETTERS, OPEN, outcome, SICKLE, THE_ONE, type Change } from './gene'

export const stepIds = ['open', 'swap', 'make', 'blood', 'one', 'malaria', 'free'] as const
export type StepId = typeof stepIds[number]
export type Live = {
  step: StepId; still: boolean; /** The exchanged letter, and the place of the one under the eye, counted from 0. */ change: Change; at: number
  /** Second of the shot, and whether it runs. */ film: number; run: boolean
  /** In the vessel: changed copies of the gene, oxygen, the parasite. */ copies: 0 | 1 | 2; oxygen: number; malaria: boolean
}

/** Below this share of oxygen the page speaks of too little. */
export const LOW = 0.5
type Saved = Parameters<typeof readOption>[0]
/** What each old mode has become: the step, and for the shot its second. */
const old: Record<string, [StepId, number]> = { letters: ['swap', 0], copy: ['make', 4.8], make: ['make', 11.5], change: ['free', 0], blood: ['blood', 0] }

export function readPlace(saved: Saved, still: boolean): Live {
  const mode = readOption(saved, 'mode', ['', ...Object.keys(old)] as readonly string[], ''), at = Math.round(readNumber(saved, 'at', -1, { min: -1, max: OPEN - 1 })), to = readOption(saved, 'to', ['', ...LETTERS] as const, '')
  let step = readOption(saved, 'step', stepIds, 'open'), second = readNumber(saved, 'film', 0, { min: 0, max: FILM }), change: Change = at >= 0 && to ? { at, letter: to } : null
  const malaria = readBoolean(saved, 'malaria', false), given = readOption(saved, 'copies', ['', '0', '1', '2'] as const, '')
  if (mode) { [step, second] = old[mode]; if (mode === 'blood') { if (readBoolean(saved, 'inside', false)) { step = 'make'; second = FILM } else if (malaria) step = 'malaria'; else if (given === '1' || given === '0') step = 'one' } }
  if (outcome(change) === 'none') change = null
  if (step === 'swap') change = readBoolean(saved, 'new', false) ? SICKLE : null
  if (step === 'make') change = second >= FILM && readBoolean(saved, 'plain', false) ? null : SICKLE
  if (step === 'blood') change = SICKLE
  const copies = (given ? Number(given) : step === 'malaria' ? 0 : step === 'one' ? 1 : 2) as Live['copies']
  return { step, still, change, at: change?.at ?? THE_ONE, film: second, run: step === 'make' && second === 0 && !still, copies, oxygen: readNumber(saved, 'oxygen', mode === 'blood' ? 0.3 : step === 'blood' ? 1 : step === 'malaria' ? 0.5 : 0.25, { min: 0, max: 1 }), malaria: step === 'malaria' }
}
export function savePlace({ step, change, film, run, copies, oxygen }: Live): Record<string, string | number | boolean> {
  if (step === 'open') return {}
  if (step === 'swap') return { step, ...(change ? { new: true } : {}) }
  if (step === 'make') return { step, ...(run || film === 0 ? {} : { film: Math.round(film * 10) / 10 }), ...(film >= FILM && !change ? { plain: true } : {}) }
  if (step === 'blood') return { step, ...(oxygen < 1 ? { oxygen: Math.round(oxygen * 100) / 100 } : {}) }
  if (step === 'free') return { step, ...(change ? { at: change.at, to: change.letter } : {}) }
  return { step, ...(copies !== (step === 'one' ? 1 : 0) ? { copies: String(copies) } : {}) }
}
