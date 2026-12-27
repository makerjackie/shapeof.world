import { readBoolean, readNumber, readOption, type ShareState } from '~/lib/share-state'
import { PIECE_ACT, PIECE_TEXT, STEPS, TOUR, type PieceId, type StepId } from './content'
import { crossing, DEFAULT_SETTINGS, handSeconds, initialState, setHands, type WatchState } from './model'
import { stepLock } from './repair'
import { cue, seek, type Step } from './slowmo'
import { SHELF, type Stage } from './stages'

const MODES = ['whole', 'apart', 'how'] as const
const PIECES = Object.keys(PIECE_TEXT) as PieceId[]
export type ModeId = (typeof MODES)[number]
export type Focus = { step: Step; exit: boolean; landing?: boolean } | null
/** Angles relative to the shot, zoom relative to the space on this screen. */
export type Bearing = { turn: number; tilt: number; range: number }
/** A demonstration in progress, not another clock for the gear train. */
export type Act = { kind: 'wind' | 'loose' | 'open' | 'run'; from: number; to: number; t: number; seconds: number }
type Place = { mode: ModeId; worn: boolean; piece: PieceId | null; step: StepId }
type Moment = Place & {
  back: boolean; open: number; shown: boolean; rate: number; focus: Focus; loose: boolean; running: boolean
  hold: number | null; act: Act | null; state: WatchState; bearing: Bearing | null; spin: boolean
}

export const isSlowStep = (s: StepId): s is Step => s === 'push' || s === 'kick' || s === 'lock'
export const lengthFor = (v: number) => 1 - v * .28
export function stageOf({ mode, worn, step, piece }: Place): Stage {
  if (mode === 'whole') return worn ? 'worn' : 'held'
  if (mode === 'apart') return piece ? 'part' : 'apart'
  return step === 'seconds' || step === 'minutes' || step === 'hours' ? step : TOUR[step].chapter
}
export const stepOf = (place: Place) => place.mode === 'how' ? place.step : stageOf(place)

export function atTime(a: Act) {
  const { from, to, t, kind } = a
  return from + (to - from) * (kind === 'loose' ? 1 - (1 - t) ** 1.6 : t * t * (3 - 2 * t))
}

/** Chapters begin nearly run down before winding or just before unlocking. */
export function stateFor(stage: Stage, s: WatchState): WatchState {
  if (stage === 'spring') return { ...s, reserve: .1 }
  const ready = { ...s, reserve: initialState().reserve }
  // 8:18 keeps the three hands clear of each other.
  if (stage === 'hands' || stage === 'seconds' || stage === 'minutes' || stage === 'hours') return setHands(ready, handSeconds(initialState()))
  return stage === 'escape' || stage === 'balance' ? seek({ ...ready, beats: ready.beats + 2 }, .06) : ready
}

type Params = Record<string, string>

function readAct(q: Params, place: Place): Act | null {
  const stage = stageOf(place)
  const kind = readOption(q, 'act', ['wind', 'loose', 'open', 'run', 'off'] as const, 'off')
  if (kind === 'off') return null
  const piece = stage === 'part' && place.piece ? PIECE_ACT[place.piece]?.kind : undefined
  const expected = stage === 'part' ? piece === 'spend' ? 'loose' : piece
    : stage === 'apart' ? 'open' : stage === 'spring' ? 'wind' : stage === 'train' ? 'loose'
      : TOUR[place.step].chapter === 'hands' && place.mode === 'how' ? 'run' : undefined
  if (kind !== expected) return null
  const t = readNumber(q, 'progress', 0, { min: 0, max: 1 })
  const seconds = readNumber(q, 'duration', 5, { min: 1, max: 16 })
  const from = readNumber(q, 'from', 0, { min: 0, max: 1 })
  const to = readNumber(q, 'to', 1, { min: 0, max: kind === 'run' ? 43200 : 1 })
  return t < 1 ? { kind, t, seconds, from, to } : null
}

export function restore(q: Params, reduced = false): Moment {
  const mode = readOption(q, 'mode', MODES, 'whole')
  const worn = readOption(q, 'on', ['yes', 'no'] as const, 'yes') === 'yes'
  const step = readOption(q, 'step', STEPS, 'spring')
  const id = readOption(q, 'part', ['none', ...(mode === 'apart' ? SHELF : PIECES)] as const, 'none')
  const piece = id === 'none' || mode === 'whole' ? null : id
  const place = { mode, worn, piece, step }, stage = stageOf(place)
  const back = stage === 'held' && readBoolean(q, 'back', false)
  const open = readNumber(q, 'open', 1, { min: 0, max: 1 })
  const rate = stage === 'balance' ? readNumber(q, 'rate', 0, { min: -1, max: 1 }) : 0
  const act = readAct(q, place)
  const shown = back || rate !== 0 || !!act || readBoolean(q, 'shown', false)
  const loose = (stage === 'train' && shown) || (stage === 'seconds' && !!act)
  const spin = readBoolean(q, 'spin', !back)
  const provided = (key: string) => Number.isFinite(readNumber(q, key, NaN))
  const bearing = !provided('turn') ? null : {
    turn: readNumber(q, 'turn', 0, { min: -Math.PI, max: Math.PI }),
    tilt: readNumber(q, 'tilt', 0, { min: -Math.PI, max: Math.PI }),
    range: readNumber(q, 'range', 1, { min: .02, max: 20 }),
  }

  let state = stateFor(stage, initialState()), focus: Focus = null, hold: number | null = null
  let running = stage === 'balance' && shown
  if (provided('beat') && mode !== 'whole') {
    const position = readNumber(q, 'beat', state.beats + state.phase, { min: 0, max: 1e8 })
    const beats = Math.floor(position)
    state = {
      ...state, beats, phase: position - beats, indicated: beats / 8,
      reserve: readNumber(q, 'reserve', state.reserve, { min: 0, max: 1 }),
      slip: readNumber(q, 'slip', 0, { min: 0, max: 1e9 }),
      set: readNumber(q, 'set', state.set, { min: -1e9, max: 1e9 }),
      pulled: readNumber(q, 'pulled', 0, { min: -1e9, max: 1e9 }),
    }
  }
  if (stage === 'escape') {
    running = readBoolean(q, 'playing', false)
    // Decimal link rounding can move a landing to just before the impact.
    // A frozen contact stores the beat and solves the contact again on arrival.
    if (provided('beat') && readBoolean(q, 'frozen', false) && state.reserve > 0) {
      state = stepLock(state, 0)
      focus = { step: 'lock', exit: crossing(state, DEFAULT_SETTINGS).side === 'exit', landing: true }
      running = false
    } else if (isSlowStep(step)) {
      if (!provided('beat')) {
        // A chapter link plays the cue. A shared instant keeps its exact beat and stone.
        const c = cue(state, step)
        state = c.state; hold = c.until; running = true
        focus = { step, exit: crossing(state, DEFAULT_SETTINGS).side === 'exit' }
      } else {
        const stone = readOption(q, 'focus', ['entry', 'exit', 'off'] as const, 'off')
        if (stone !== 'off') focus = { step, exit: stone === 'exit' }
        if (provided('hold')) hold = readNumber(q, 'hold', 0, { min: 0, max: 6 })
      }
    }
  }
  if (reduced) {
    // Share the pose, not an instruction to start a film. A plain "lock"
    // link opens on contact, while a saved beat must keep its exact phase.
    if (stage === 'escape' && step === 'lock' && !provided('beat')) {
      state = stepLock(state, 0)
      focus = { step, exit: crossing(state, DEFAULT_SETTINGS).side === 'exit', landing: true }
      hold = null
    }
    return { ...place, back, open, shown, rate, loose: loose && stage === 'train', focus, hold, act: null, state, running: false, bearing, spin: false }
  }
  return { ...place, back, open, shown, rate, loose, focus, hold, act, state, running, bearing, spin }
}

export function publish(m: Moment): ShareState {
  const { mode, state: s, act, bearing } = m
  const packed: ShareState = { mode }
  if (mode === 'whole') {
    // The wrist always shows its new owner's local time.
    packed.on = m.worn ? 'yes' : 'no'
    if (m.back) packed.back = true
  } else {
    if (mode === 'apart') packed.open = m.open
    else packed.step = m.step
    if (m.piece) packed.part = m.piece
    packed.beat = s.beats + s.phase
    packed.reserve = s.reserve
    if (s.slip) packed.slip = s.slip
    packed.set = s.set
    if (s.pulled) packed.pulled = s.pulled
    if (m.rate) packed.rate = m.rate
    if (m.focus) packed.focus = m.focus.exit ? 'exit' : 'entry'
    if (m.focus?.landing && !m.running) packed.frozen = true
    if (m.running) packed.playing = true
    if (m.hold !== null) packed.hold = m.hold
    if (act) Object.assign(packed, { act: act.kind, from: act.from, to: act.to, progress: act.t, duration: act.seconds })
  }
  if (m.shown) packed.shown = true
  if (!m.spin) packed.spin = false
  if (bearing) Object.assign(packed, bearing)
  return packed
}
