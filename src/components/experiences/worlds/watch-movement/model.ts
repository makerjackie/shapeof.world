/**
 * The movement in numbers, in millimetres, seen from the bridge side with the
 * crown to the right. An original design, not a production calibre.
 */
import { BEAT, ENTRY_REST, LEVER, PALLET, stageAt, STAFF, TEETH, forkAngle as forkFor, wheelTravel, type Side, type Stage } from './escapement.ts'

export const TAU = Math.PI * 2
const RAD = Math.PI / 180
export type Point = [number, number]
export type WheelId = 'barrel' | 'center' | 'third' | 'fourth' | 'escape'
export type Wheel = { id: WheelId; teeth: number; pinion: number; module: number; x: number; y: number; ratio: number; phase: number }
function beside(at: Point, distance: number, degrees: number): Point {
  return [at[0] + Math.cos(degrees * RAD) * distance, at[1] + Math.sin(degrees * RAD) * distance]
}
export const PLATE_RADIUS = 15
/** The driving wheel sets the module of each mesh. */
export const TRAIN_MESHES = [
  { driver: 'barrel', driven: 'center', driving: 96, pinion: 12, module: .11 },
  { driver: 'center', driven: 'third', driving: 80, pinion: 10, module: .09 },
  { driver: 'third', driven: 'fourth', driving: 75, pinion: 10, module: .08 },
  { driver: 'fourth', driven: 'escape', driving: 96, pinion: 6, module: .066 },
] as const
const reach = (i: number) => TRAIN_MESHES[i].module * (TRAIN_MESHES[i].driving + TRAIN_MESHES[i].pinion) / 2
const center: Point = [0, 0]
const barrel = beside(center, reach(0), 62)
const third = beside(center, reach(1), 172)
const fourth = beside(third, reach(2), -112)
const escape = beside(fourth, reach(3), -72)
/** Turns relative to the center (minute) wheel; plus is counter-clockwise from this side, clockwise from the dial. */
export const WHEELS: Wheel[] = [
  { id: 'barrel', teeth: 96, pinion: 0, module: .11, x: barrel[0], y: barrel[1], ratio: -1 / 8, phase: .012 },
  { id: 'center', teeth: 80, pinion: 12, module: .09, x: center[0], y: center[1], ratio: 1, phase: 0 },
  { id: 'third', teeth: 75, pinion: 10, module: .08, x: third[0], y: third[1], ratio: -8, phase: 0 },
  { id: 'fourth', teeth: 96, pinion: 10, module: .066, x: fourth[0], y: fourth[1], ratio: 60, phase: 0 },
  { id: 'escape', teeth: TEETH, pinion: 6, module: .3, x: escape[0], y: escape[1], ratio: -960, phase: 0 },
]
export const wheel = (id: WheelId) => WHEELS.find(w => w.id === id)!

/** Direction from the escape wheel through the pallet staff to the balance staff. */
export const LINE = -17
/** Turns the escapement's own frame into the movement. */
export const ESCAPEMENT_TURN = (LINE - 90) * RAD
export const FORK: Point = beside(escape, PALLET[1], LINE)
export const BALANCE: Point = beside(escape, STAFF[1], LINE)
export const FORK_TO_BALANCE = LEVER

// The pallet stones fix the escape wheel, so tooth-to-gap alignment is passed back up the train from there.
wheel('escape').phase = ESCAPEMENT_TURN + ENTRY_REST * RAD
/** The escape pinion is set on its arbor so that it meets the fourth wheel; see `pinionPhase`. */
for (let i = 1; i < 4; i++) {
  const a = WHEELS[i - 1], b = WHEELS[i], theta = Math.atan2(b.y - a.y, b.x - a.x)
  b.phase = ((a.teeth + b.pinion) * theta + b.pinion * Math.PI - Math.PI - a.teeth * a.phase) / b.pinion
}
export const ESCAPE_PINION_PHASE = (() => {
  const a = wheel('fourth'), b = wheel('escape'), theta = Math.atan2(b.y - a.y, b.x - a.x)
  return ((a.teeth + b.pinion) * theta + b.pinion * Math.PI - Math.PI - a.teeth * a.phase) / b.pinion - b.phase
})()

export const REFERENCE_HZ = 4
export const RESERVE_HOURS = 40
export const BEATS_PER_ESCAPE_TURN = TEETH * 2
export type Settings = { length: number; inertia: number; friction: number }
export const DEFAULT_SETTINGS: Settings = { length: 1, inertia: 1, friction: 1 }
/** `beats` counts crossings of the centre; `phase` runs 0–1 from one crossing to the next. */
export type WatchState = {
  elapsed: number; beats: number; phase: number; reserve: number; indicated: number
  /** The teaching stop bears on the fourth wheel. The whole train is still in mesh. */
  jammed?: boolean
  /** Seconds of train motion that did not pass through the escapement: the train running free. */
  slip: number
  /** Seconds the hands were moved by setting the watch. */
  set: number
  /** The part of `set` that came from pulling the big hands, which leaves the small seconds where it is. */
  pulled: number
}
/** 8:18, which leaves the small seconds and the balance window uncovered. */
const START = 8 * 3600 + 18 * 60 + 24
export function initialState(): WatchState {
  return { elapsed: 0, beats: 0, phase: .5, reserve: .76, indicated: 0, slip: 0, set: START, pulled: 0 }
}
export function frequency(s: Settings): number {
  return REFERENCE_HZ / Math.sqrt(Math.max(.1, s.length) * Math.max(.1, s.inertia))
}
export function dailyRate(s: Settings): number { return (frequency(s) / REFERENCE_HZ - 1) * 86400 }
/** Reserve is a deliberately simple energy store. Wear/friction changes the load, not the ideal natural frequency. */
export function advance(state: WatchState, dt: number, settings: Settings): WatchState {
  if (state.jammed || !Number.isFinite(dt) || dt <= 0 || state.reserve <= 0) return state
  const load = Math.max(.25, settings.friction)
  const running = Math.min(dt, state.reserve * RESERVE_HOURS * 3600 / load)
  const totalPhase = state.phase + running * frequency(settings) * 2
  const newBeats = Math.floor(totalPhase), beats = state.beats + newBeats
  return {
    ...state, elapsed: state.elapsed + running, beats, phase: totalPhase - newBeats,
    reserve: Math.max(0, state.reserve - running * load / (RESERVE_HOURS * 3600)),
    indicated: beats / (REFERENCE_HZ * 2),
  }
}
/** Scrub the repaired watch at its reference rate. Move the stored energy,
 * indicated seconds and elapsed time together with the escapement. */
export function replayAt(state: WatchState, beats: number, phase: number): WatchState {
  if (state.jammed || state.reserve <= 0 || beats < 0 || !Number.isSafeInteger(beats) || !(phase >= 0 && phase < 1)) return state
  const seconds = (beats - state.beats + phase - state.phase) / (REFERENCE_HZ * 2)
  const reserve = Math.min(1, state.reserve - seconds / (RESERVE_HOURS * 3600))
  if (reserve <= 0) return state
  return { ...state, beats, phase, indicated: beats / (REFERENCE_HZ * 2), elapsed: Math.max(0, state.elapsed + seconds), reserve }
}
/** Turns of the ratchet wheel from slack to tight; the crown turns four times as often. */
export const SPRING_TURNS = 5
export const CROWN_TURNS = SPRING_TURNS * 80 / 20
export function wind(state: WatchState, crownTurns = 1): WatchState {
  return { ...state, reserve: Math.max(0, Math.min(1, state.reserve + crownTurns / CROWN_TURNS)) }
}
/** Lets the train run without the escapement until this much is left. */
export function runFree(state: WatchState, reserve: number): WatchState {
  if (state.jammed) return state
  const spent = Math.max(0, state.reserve - Math.max(0, reserve))
  return { ...state, reserve: state.reserve - spent, slip: state.slip + spent * RESERVE_HOURS * 3600 }
}
/** The fork can only come back between two teeth, a quarter of a second apart on the dial. */
export function settle(state: WatchState): WatchState { return state.jammed ? state : { ...state, slip: Math.round(state.slip * REFERENCE_HZ) / REFERENCE_HZ } }
/** Half-swing in radians. */
export function amplitude(state: WatchState, s: Settings): number {
  if (state.reserve <= 0) return 0
  return Math.min(300, 165 + 130 * Math.sqrt(state.reserve) / Math.sqrt(s.friction)) * RAD
}
export function balanceAngle(state: WatchState, s: Settings): number {
  // Keep the fraction intact even when a saved view is millions of beats in.
  return (state.beats % 2 ? -1 : 1) * Math.sin(state.phase * Math.PI) * amplitude(state, s)
}
/** Which crossing the balance is nearest to, and how far it is from the centre in its direction of travel. */
export function crossing(state: WatchState, s: Settings): { beat: number; side: Side; swing: number; stage: Stage } {
  const next = state.phase >= .5, beat = state.beats + (next ? 1 : 0)
  const swing = Math.sin((state.phase - (next ? 1 : 0)) * Math.PI) * amplitude(state, s) / RAD
  const side: Side = beat % 2 ? 'exit' : 'entry'
  return { beat, side, swing, stage: stageAt(side, swing) }
}
export function forkAngle(state: WatchState, s: Settings): number { return forkFor(balanceAngle(state, s) / RAD) * RAD }
/** Half tooth pitches let through so far, following the contact at the stones. */
export function escapeAdvance(state: WatchState, s: Settings = DEFAULT_SETTINGS): number {
  const { beat, side, swing } = crossing(state, s)
  // The two stones share one full pitch; over a pair of beats it is exact.
  const before = beat % 2 ? wheelTravel('entry', 90) / BEAT - 1 : 0
  return beat + before + wheelTravel(side, swing) / BEAT
}
/** The hands share the train's motion instead of a clock of their own. */
export function indicationSeconds(state: WatchState, s: Settings = DEFAULT_SETTINGS): number { return escapeAdvance(state, s) / (REFERENCE_HZ * 2) }
export function wheelAngle(w: Wheel, state: WatchState, s: Settings = DEFAULT_SETTINGS): number {
  return w.phase + (indicationSeconds(state, s) + state.slip) / 3600 * TAU * w.ratio
}
/** What the dial shows, in seconds since twelve; it keeps counting past a full turn. */
export function handSeconds(state: WatchState, s: Settings = DEFAULT_SETTINGS): number { return state.set + indicationSeconds(state, s) + state.slip }
/** Sets the hands without touching the movement. */
export function setHands(state: WatchState, seconds: number, s: Settings = DEFAULT_SETTINGS): WatchState { return { ...state, set: state.set + seconds - handSeconds(state, s), pulled: 0 } }
/** Runs the whole train forward without touching the spring. */
export function carry(state: WatchState, seconds: number): WatchState { return state.jammed ? state : { ...state, slip: state.slip + seconds } }
/** Turns the minute and hour hands by hand: they slip on the centre wheel's arbor, so the train does not notice. */
export function pull(state: WatchState, seconds: number): WatchState { return { ...state, set: state.set + seconds, pulled: state.pulled + seconds } }
/** The small seconds, which sits straight on the fourth wheel. */
export function smallSeconds(state: WatchState, s: Settings = DEFAULT_SETTINGS): number { return handSeconds(state, s) - state.pulled }
/** The arbor stands still while the watch runs and only turns with the crown; the difference to the barrel is what the spring holds. */
export function arborAngle(state: WatchState, s: Settings = DEFAULT_SETTINGS): number {
  return wheelAngle(wheel('barrel'), state, s) - wheel('barrel').phase - state.reserve * SPRING_TURNS * TAU
}
