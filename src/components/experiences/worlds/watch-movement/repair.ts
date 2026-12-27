import { lockingContact, PITCH, polar, stageMarks, TEETH } from './escapement'
import {
  amplitude, crossing, DEFAULT_SETTINGS, ESCAPEMENT_TURN, forkAngle, initialState,
  replayAt, setHands, TAU, TRAIN_MESHES, wheel, wheelAngle, type WatchState, type WheelId,
} from './model'

/** A probe names one arbor, even when several wheels share the "train" label. */
export type Probe = WheelId | 'fork' | 'balance' | 'stop'
export function sourceOf(probe: Probe): Probe | undefined {
  if (probe === 'fork') return 'escape'
  if (probe === 'balance') return 'fork'
  if (probe === 'stop') return 'fourth'
  return TRAIN_MESHES.find(mesh => mesh.driven === probe)?.driver
}

/** The first tap on the stop inspects the fourth wheel. Only a separate tap
 * on the actual blade or handle in this close-up can lift it. */
export function probeFor(part: string, selected: Probe | null, closeUp = true): Probe | undefined {
  switch (part) {
    case 'stop':
      if (selected !== 'fourth') return 'fourth'
      return closeUp ? 'stop' : undefined
    case 'arbor': case 'mainspring': return 'barrel'
    case 'hairspring': case 'collet': return 'balance'
    case 'barrel': case 'center': case 'third': case 'fourth':
    case 'escape': case 'fork': case 'balance': return part
  }
}

export type Press = Pick<MouseEvent, 'clientX' | 'clientY' | 'timeStamp'>
/** With reduced motion the close-up can replace a wheel under the same
 * finger between two taps. Only merge clicks in that same small patch. */
export function repeatAtWheel(first?: Press, next?: Press) {
  return !!first && !!next && next.timeStamp - first.timeStamp < 320 &&
    Math.hypot(next.clientX - first.clientX, next.clientY - first.clientY) < 14
}

type Contact = Pick<PointerEvent, 'pointerId' | 'clientX' | 'clientY' | 'timeStamp'>
/** Orbit controls keep the pointer. A pinch or an out-and-back drag must not
 * count as a tap just because it finished close to where it started. */
export class ProbeTap {
  private down: { at: Contact; part: Probe } | null = null
  start(at: Contact, part: Probe) { this.down = { at, part } }
  cancel() { this.down = null }
  move(p: Contact) {
    const a = this.down?.at
    if (a && (p.pointerId !== a.pointerId || Math.hypot(p.clientX - a.clientX, p.clientY - a.clientY) > 6)) this.cancel()
  }
  finish(p: Contact, part: Probe | undefined): boolean {
    this.move(p)
    const a = this.down
    this.cancel()
    return !!a && a.part === part && p.timeStamp - a.at.timeStamp <= 700
  }
}

/** A stationary balance at its neutral angle, with the impulse pin in the fork.
 * Winding the arbor can store more energy without moving this train. */
export function jammed(): WatchState {
  const start = initialState()
  return setHands({ ...start, phase: 0, jammed: true }, start.set)
}

/** Withdraw the blade and give the balance its starting push. This changes
 * velocity only: the crossing, hands, contact and energy are continuous. */
export function release(state: WatchState): WatchState {
  return state.jammed ? { ...state, jammed: false } : state
}

/** A fixed blade holds the leading edge at the pitch circle. Dimensions in
 * mm from scripts/watch-movement/{build,parts_small}.py, fourth, gear_outline.
 * The fourth wheel runs counter-clockwise when seen from the bridges. */
const fourth = wheel('fourth')
const radius = fourth.module * fourth.teeth / 2
const pitch = TAU / fourth.teeth
const flank = wheelAngle(fourth, jammed()) + pitch * .46 / 2
const angle = flank + pitch * Math.round((196 / 360 * TAU - flank) / pitch)
export const BLADE = {
  angle, radius, root: radius - 1.45 * fourth.module, tip: radius + 1.18 * fourth.module,
  width: .07, z: 1.25, thickness: .1, reach: radius + 1.18,
}
export const STOP: [number, number, number] = [
  fourth.x + BLADE.reach * Math.cos(angle) - BLADE.width / 2 * Math.sin(angle),
  fourth.y + BLADE.reach * Math.sin(angle) + BLADE.width / 2 * Math.cos(angle),
  1.77,
]

/** Scrub between actual landings on the two stones. The two half pitches
 * differ slightly. A full tooth is two beats on the same stone. Never move a
 * blocked train, or synthesize an earlier beat beyond the start of the replay.
 * A zero offset finds the lock in the current close-up. */
export function stepLock(state: WatchState, by: -2 | -1 | 0 | 1 | 2): WatchState {
  if (state.jammed || state.reserve <= 0) return state
  const beat = crossing(state, DEFAULT_SETTINGS).beat + by
  if (beat < 0) return state
  const lock = stageMarks(beat % 2 ? 'exit' : 'entry').lock * Math.PI / 180
  let at = state
  // The extra fraction is under 0.02 ns. Land just inside the contact, even
  // when the inverse sine is rounded down. Recompute for the change of swing
  // as the spring pays out over the requested interval.
  for (let i = 0; i < 3; i++) {
    const phase = Math.asin(lock / amplitude(at, DEFAULT_SETTINGS)) / Math.PI + 1e-10
    at = replayAt(state, beat, phase)
  }
  return at
}

/** Identify the physical tooth once when entering the replay. Its mark is
 * attached to the wheel, so it moves away as a new tooth takes its place. */
export function referenceTooth(state: WatchState): number {
  const held = stepLock(state, 0)
  const side = crossing(held, DEFAULT_SETTINGS).side
  const angle = wheelAngle(wheel('escape'), held) - ESCAPEMENT_TURN
  return lockingContact(angle * 360 / TAU, forkAngle(held, DEFAULT_SETTINGS) * 360 / TAU, side === 'entry' ? 'exit' : 'entry').tooth
}

/** On the broad shoulder inside the 1.79 mm rim. The dot is an observation
 * aid in the material, so it adds neither mass nor a protrusion. */
export const TOOTH_MARKS = Array.from({ length: TEETH }, (_, i) => polar(1.69, i * PITCH + 11.5))
