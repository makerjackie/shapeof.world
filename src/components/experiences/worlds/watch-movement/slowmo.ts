/**
 * How the close-up spends screen time on one beat. The real thing takes 1/8 s
 * and the contact only a few thousandths, so the picture slows down again for
 * the moments that matter and says by how much.
 */
import { stageMarks } from './escapement'
import { amplitude, crossing, DEFAULT_SETTINGS, initialState, REFERENCE_HZ, replayAt, type WatchState } from './model'

export const BEAT_SECONDS = 1 / (REFERENCE_HZ * 2)
export const STEPS = ['push', 'kick', 'lock'] as const
export type Step = (typeof STEPS)[number]
const SWING = amplitude(initialState(), DEFAULT_SETTINGS) * 180 / Math.PI
/** Screen seconds: free swing in, unlocking, impulse, drop, free swing out. */
const SCREEN = { approach: 1.5, push: 3, kick: 4, drop: 1.1, away: 2.1 }
const TICK = 1 / 240
type Film = { at: number[]; length: number; steps: Record<Step, number>; unlock: number }

const phaseOf = (swing: number) => Math.asin(swing / SWING) / Math.PI
function shoot(side: 'entry' | 'exit'): Film {
  const m = stageMarks(side), unlock = phaseOf(m.unlock - 1.5), impulse = phaseOf(m.impulse), drop = phaseOf(m.drop), lock = phaseOf(m.lock)
  const push = (impulse - unlock) / SCREEN.push, kick = (drop - impulse) / SCREEN.kick, fall = (lock - drop) / SCREEN.drop
  const run = (length: number, seconds: number) => 1.32 * length / seconds
  const into = run(unlock + .5, SCREEN.approach), out = run(.5 - lock, SCREEN.away)
  const pace = (s: number) => {
    // Brake before the contact and pick up again after it, as a camera ramp does.
    if (s < unlock) return Math.min(into, Math.sqrt(push * push + 2 * into / .55 * (unlock - s) * into / 1.6))
    if (s < impulse) return push
    if (s < drop) return kick
    if (s < lock) return fall
    return Math.min(out, Math.sqrt(fall * fall + 2 * out / .8 * (s - lock) * out / 1.6))
  }
  const at: number[] = []
  let s = -.5
  while (s < .5) { at.push(s); s += pace(s) * TICK }
  at.push(.5)
  const when = (x: number) => at.findIndex(v => v >= x) * TICK
  return { at, length: (at.length - 1) * TICK, steps: { push: when(unlock), kick: when(impulse), lock: when(drop) }, unlock }
}
let films: { entry: Film; exit: Film } | undefined
const film = (side: 'entry' | 'exit') => (films ??= { entry: shoot('entry'), exit: shoot('exit') })[side]

/** The beat being shown and the signed fraction of a beat from its crossing, -0.5 to 0.5. */
function place(state: WatchState) {
  const { beat, side } = crossing(state, DEFAULT_SETTINGS)
  return { beat, side, s: state.beats + state.phase - beat }
}
function timeOf(f: Film, s: number) {
  let lo = 0, hi = f.at.length - 1
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (f.at[mid] <= s) lo = mid; else hi = mid }
  return (lo + (s - f.at[lo]) / Math.max(1e-9, f.at[hi] - f.at[lo])) * TICK
}
function phaseAt(f: Film, time: number) {
  const x = Math.max(0, Math.min(f.at.length - 1, time / TICK)), i = Math.min(f.at.length - 2, Math.floor(x))
  return f.at[i] + (f.at[i + 1] - f.at[i]) * (x - i)
}
/** Real seconds that pass in the watch during `dt` seconds on screen. */
export function realSeconds(state: WatchState, dt: number): number {
  const { beat, side, s } = place(state), f = film(side)
  let time = timeOf(f, s) + dt, to = beat
  let next = f
  while (time > next.length) { time -= next.length; to++; next = film(to % 2 ? 'exit' : 'entry') }
  return Math.max(0, to + phaseAt(next, time) - beat - s) * BEAT_SECONDS
}
/** How many times slower than life the picture is right now, to two figures. */
export function slowdown(state: WatchState): number {
  const n = .02 / Math.max(1e-7, realSeconds(state, .02)), unit = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1)
  return Math.round(n / unit) * unit
}
/** Position in a tick-and-tock pair, 0 to 1, and back. */
export function progress(state: WatchState): number {
  const { beat, side, s } = place(state), f = film(side)
  return ((beat % 2) + timeOf(f, s) / f.length) / 2
}
function position(state: WatchState, value: number, firstPair: number) {
  const v = Math.max(0, Math.min(.99999, value)) * 2, half = Math.floor(v), side = half ? 'exit' : 'entry', f = film(side)
  const pair = Math.max(firstPair, Math.floor(place(state).beat / 2))
  return pair * 2 + half + phaseAt(f, (v - half) * f.length)
}
export function seek(state: WatchState, value: number): WatchState {
  if (state.jammed || !Number.isFinite(value)) return state
  const at = position(state, value, 1)
  return { ...state, beats: Math.floor(at), phase: at - Math.floor(at) }
}
/** The workshop starts at the middle of beat zero. Clamp its earliest
 * position there instead of silently jumping the visitor ahead a tooth. */
export function seekReplay(state: WatchState, value: number): WatchState {
  if (state.jammed || !Number.isFinite(value)) return state
  const at = Math.max(0, position(state, value, 0)), beat = Math.floor(at)
  return replayAt(state, beat, at - beat)
}
/** The step being told. The last one stays up while the balance swings out and back. */
export function stepAt(state: WatchState): Step {
  const { side, s } = place(state), f = film(side), time = timeOf(f, s)
  return time < f.steps.push - .35 ? 'lock' : time < f.steps.kick ? 'push' : time < f.steps.lock ? 'kick' : 'lock'
}
/** Jump to a step of the current beat; `until` is the screen time it runs before holding still. */
export function cue(state: WatchState, step: Step): { state: WatchState; until: number } {
  const { beat, side } = place(state), f = film(side)
  // Hold before the impulse. The click belongs to the following close-up
  // and must fall inside it, even on a 20 Hz screen.
  const kick = f.steps.kick - .16
  const from = step === 'kick' ? kick : f.steps[step] - (step === 'push' ? .3 : 0)
  const to = step === 'push' ? kick : step === 'kick' ? f.steps.lock : f.steps.lock + 2
  return { state: seek(state, ((beat % 2) + from / f.length) / 2), until: to - from }
}
