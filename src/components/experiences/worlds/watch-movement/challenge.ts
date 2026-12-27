import { readBoolean, readNumber, readOption, type ShareState } from '~/lib/share-state'
import { crossing, DEFAULT_SETTINGS, REFERENCE_HZ, RESERVE_HOURS, smallSeconds, type WatchState } from './model'
import { jammed, referenceTooth, release, stepLock, type Probe } from './repair'
import { type Bearing, type Focus } from './share'
import type { Stage } from './stages'

/** The open watch, the repaired train and the close-up use the same movement.
 * A shared outcome never counts as a repair performed by the recipient. */
export const INSPECT = ['barrel', 'center', 'third', 'fourth', 'escape', 'fork', 'balance'] as const
export type Suspect = (typeof INSPECT)[number]
export type Trial = {
  view: 'dial' | 'train' | 'proof' | 'face' | 'contact'
  selected: Suspect | null
  outcome: 'hand' | 'demo' | 'shared' | null
  open: number
  wound: boolean
  playing: boolean
  stepped: boolean
  tooth?: number
  locked: boolean
  /** Winding is the only change allowed to the initial conditions. */
  charge: number
}
export type TrialEntry = { trial: Trial; state: WatchState; bearing: Bearing | null }
export const freshTrial = (): Trial => ({
  view: 'dial', selected: null, outcome: null, open: 0, wound: false,
  playing: false, stepped: false, locked: false, charge: jammed().reserve,
})
export const trialStep = (t: Trial) => t.view === 'dial' ? 'stalled' : t.view === 'contact' ? 'contact' : 'trace'
export const trialShown = (t: Trial) => t.view === 'dial' ? t.wound : t.view === 'contact' ? t.stepped : !!t.outcome
export const trialStage = (t: Trial): Stage => {
  if (t.view === 'train') return 'train'
  if (t.view === 'contact') return 'escape'
  return t.view === 'proof' ? 'seconds' : 'held'
}
export const trialLens = (t: Trial) => t.view === 'train' && t.selected === 'fourth' ? 'tooth' : t.view
export function lockFocus(s: WatchState): Focus {
  return { step: 'lock', landing: true, exit: crossing(s, DEFAULT_SETTINGS).side === 'exit' }
}
/** Taking a look at the dial while paused must not repaint a different
 * tooth on return. Normal running outside the replay starts a new inspection. */
export function playback(t: Trial, playing: boolean): Trial {
  const tooth = playing && t.view !== 'contact' ? undefined : t.tooth
  return { ...t, playing, tooth, locked: false }
}
export function lockedTrial(t: Trial, state: WatchState): Trial {
  return {
    ...t, open: 1, selected: null, outcome: t.outcome ?? 'demo', view: 'contact',
    tooth: t.tooth ?? referenceTooth(state), locked: true, playing: false,
  }
}
const atRest = smallSeconds(jammed())
export const elapsedOnDial = (s: WatchState) => smallSeconds(s) - atRest
export function retryTrial(t: Trial, atWheel = false): TrialEntry {
  const state = { ...jammed(), reserve: t.charge }
  const trial: Trial = { ...freshTrial(), view: 'train', charge: t.charge, selected: atWheel ? 'fourth' : null, open: 1 }
  return { trial, state, bearing: null }
}

/** Only a second, specific hit on the stop can undo the fault. The bit of
 * cover that is still in the way also blocks its keyboard/label targets. */
export function inspect(t: Trial, state: WatchState, hit: Probe): { trial: Trial; state: WatchState } {
  if (t.view !== 'train' || t.open < .8 || t.outcome || !state.jammed) return { trial: t, state }
  if (hit !== 'stop' || t.selected !== 'fourth') {
    return { trial: { ...t, selected: hit === 'stop' ? 'fourth' : hit, open: 1 }, state }
  }
  return { trial: { ...t, playing: true, outcome: 'hand' }, state: release(state) }
}

/** Links carry a pose and a beat, never a list of inputs. A stopped watch
 * always starts on the same tooth, regardless of any stray clock fields. */
export function readTrial(q: Record<string, string>): TrialEntry | null {
  // A plain visit starts here. Leave old links, even those without a mode, to the tour.
  if (Object.keys(q).length && readOption(q, 'mode', ['repair'], '') !== 'repair') return null
  const t = freshTrial()
  const n = (key: string, x: number, min: number, max: number) => readNumber(q, key, x, { min, max })
  t.view = readOption(q, 'view', ['dial', 'train', 'proof', 'face', 'contact'] as const, 'dial')
  t.charge = n('charge', t.charge, t.charge, 1)
  t.wound = t.charge > jammed().reserve
  const fixed = t.view === 'train' ? readBoolean(q, 'free', false) : t.view !== 'dial'
  let state = { ...jammed(), reserve: t.charge }
  if (t.view === 'train') {
    t.open = fixed ? 1 : n('open', 1, 0, 1)
    const name = readOption(q, 'wheel', [...INSPECT, 'none'] as const, 'none')
    if (name !== 'none' && t.open >= .8) t.selected = name
    if (fixed) t.selected = 'fourth'
  }
  if (fixed) {
    const position = n('beat', t.view === 'contact' ? 8 : 2, 0, 100000)
    const beats = Math.floor(position), elapsed = position / (REFERENCE_HZ * 2)
    state = release({ ...state, beats, phase: position - beats, elapsed, indicated: beats / (REFERENCE_HZ * 2),
      reserve: t.charge - elapsed / (RESERVE_HOURS * 3600) })
    t.outcome = 'shared'
    t.open = 1
    if (t.view === 'contact') {
      t.stepped = readBoolean(q, 'shown', false)
      t.locked = readBoolean(q, 'lock', true)
      if (t.locked) state = stepLock(state, 0)
      t.tooth = Math.round(n('tooth', referenceTooth(state), 0, 14))
    }
    // Pause at the shared instant until the viewer expressly chooses Play.
  }
  const bearing = Number.isFinite(readNumber(q, 'turn', NaN)) ? {
    turn: n('turn', 0, -Math.PI, Math.PI), tilt: n('tilt', 0, -Math.PI, Math.PI), range: n('range', 1, .02, 20),
  } : null
  return { trial: t, state, bearing }
}

export function publishTrial(t: Trial, state: WatchState, bearing: Bearing | null): ShareState {
  const params: ShareState = { mode: 'repair', view: t.view, charge: t.charge }
  if (t.view === 'train') {
    params.open = t.open
    if (t.selected) params.wheel = t.selected
    if (!state.jammed) params.free = true
  }
  if (!state.jammed) params.beat = state.beats + state.phase
  if (t.view === 'contact') { params.lock = t.locked; params.shown = t.stepped; params.tooth = t.tooth ?? referenceTooth(state) }
  if (bearing) Object.assign(params, bearing)
  return params
}
