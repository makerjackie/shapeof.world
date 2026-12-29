/** The downhill experiment runs on the showroom clock. Pointer and keyboard
 * events only change a request. The solver samples it at fixed instants. */
import {
  DEMO_INPUT, Descent, HILL, HZ, INPUT_HZ, SAMPLES, effort, frameAt, readInputs, runDescent,
  shareInputs, slotAt, type DriveFrame, type DriveRun,
} from '~/lib/drive-compare'
import { readBoolean, readNumber, readOption, type ShareState } from '~/lib/share-state'
import type { Visit } from './tour'

/** Classify intervals only while rolling. A single long initial compile,
 * a modal dialog or a tab switch must never choose the simplified view. */
export function lateFrames(streak:number, seconds:number) {
  return Number.isFinite(seconds) && seconds >= .125 ? Math.min(3,streak+1) : 0
}

type Previous = Pick<DriveFrame, 'metres' | 'recoveredWh' | 'result' | 'speedKmh'> & { steady?: number }
export type Trial = {
  source: 'ready' | 'hand' | 'demo' | 'link' | 'held'
  frame: DriveFrame
  // A completed first pass and its counterfactual use identical brake commands.
  first?: DriveRun
  second?: DriveRun
  near: boolean
  // Old compare links were calibrated at 98%. Only new runs start full.
  full: boolean
  slow: boolean
  request: number
  prediction?: number
  inputs: number[]
  previous?: Previous
  live?: Descent
  time: number
}

function display(s: Visit, frame: DriveFrame) {
  s.car = frame.car
  s.travel = frame.metres
  s.angle = frame.car.wheelAngle
  s.pedal = -frame.pedal
  s.hill!.frame = frame
  if (frame.result !== 'rolling') s.paused = true
}

/** Carry one manual attempt, never promote the guide, a held prediction,
 * a shared trajectory or the second run to the visitor's result. */
export function lastAttempt(h?: Trial): Previous | undefined {
  if (!h?.first || h.source !== 'hand') return h?.previous
  const { metres, recoveredWh, result, speedKmh } = h.first.last
  const steady = h.inputs.every(v => v === h.inputs[0]) ? h.inputs[0] : undefined
  return { metres, recoveredWh, result, speedKmh, steady }
}

export const initialCharge = (h: Trial, second = h.near) => second ? h.full ? 1 : HILL.near : HILL.soc
const runOf = (h: Trial) => (h.near && h.second) || h.first
export function resetHill(s: Visit, previous?: Previous, slow = false) {
  const live = new Descent()
  s.downhill = true
  s.paused = true
  s.tried = false
  s.pins = false
  s.detail = false
  s.skin = 0
  s.bags = s.loading = 0
  s.cruise = -1
  s.grade = HILL.grade
  s.view = { manual:false, yaw:0, pitch:0, zoom:1 }
  s.hill = {
    source: 'ready', frame: live.view(), near: false, full: true, slow,
    inputs: [], request: 0, previous, live, time: 0,
  }
  display(s, s.hill.frame)
  return s
}

function sample(h: Trial) {
  const live = h.live!
  if (live.tick % (HZ / INPUT_HZ) !== 0 || live.result !== 'rolling') return
  const slot = slotAt(live.tick)
  h.inputs[slot] = h.request
  live.sample(h.request)
}

/** A tap on Play allows a coasting start. Dragging directly from the top
 * applies braking from t=0. A deliberate pause stays paused during edits. */
export function brake(s: Visit, request: number, calm = false) {
  const h = s.hill!
  if (!h.live) return
  if (h.source === 'ready') s.paused = calm
  h.source = 'hand'
  s.tried = true
  const next = effort(request)
  if (next !== h.request) h.prediction = h.live.stopIfHeld(next)
  h.request = next
  sample(h)
  display(s, h.live.view())
}

export function seekHill(s: Visit, seconds: number) {
  const h = s.hill!, run = runOf(h)
  if (!run) return
  s.paused = true
  const f = frameAt(run, seconds)
  h.time = f.time
  display(s, f)
}

/** A paused edit between two samples becomes effective on the next
 * boundary. Use it if the visitor hands the rest of the run to the guide. */
function decisions(h: Trial) {
  if (h.live && h.inputs.length && h.inputs.length < SAMPLES && h.request !== h.inputs.at(-1)) {
    return [...h.inputs, h.request]
  }
  return h.inputs
}

function review(h: Trial, input: readonly number[], compare: boolean) {
  h.inputs = input.slice()
  h.first ??= runDescent(h.inputs)
  if (compare) h.second ??= runDescent(h.inputs, { soc: initialCharge(h, true) })
  else h.second = undefined
  h.near = compare
  h.live = undefined
}

// Start guided replays at the first press. Coasting is still on the timeline.
// Never skip time in a hand drive, a paused link or a reduced-motion result.
export function cueBraking(s: Visit) {
  const h=s.hill!
  if (s.paused || h.source!=='demo') return
  const first=h.inputs.findIndex(force=>force>0)
  if (first<=0) return
  seekHill(s,first/INPUT_HZ)
  s.paused=false
}

export function demoHill(s: Visit, calm: boolean) {
  const h = s.hill!
  if (h.source !== 'ready') return
  h.source = 'demo'
  review(h, DEMO_INPUT, false)
  s.tried = true
  seekHill(s, calm ? HILL.seconds : 0)
  s.paused = calm
}

/** Skipping ahead during a live experiment holds the last sampled request.
 * Its projection is explicitly distinguished from a completed manual run. */
export function compareHill(s: Visit, calm: boolean) {
  const h = s.hill!
  if (h.source === 'ready') h.source = 'demo'
  else if (h.live) h.source = 'held'
  review(h, h.inputs.length ? decisions(h) : DEMO_INPUT, true)
  s.tried = true
  s.detail = false
  s.skin = 1
  s.pins = false
  s.view = { manual:false, yaw:0, pitch:0, zoom:1 }
  seekHill(s, calm ? HILL.seconds : 0)
  s.paused = calm
}

/** A back-step reviews the original stop. Re-entering from another
 * chapter resumes the exact saved time and selected battery, paused. */
export function returnToFirst(s: Visit) {
  const h = s.hill!
  if (!h.second || !h.first) return
  h.second = undefined
  h.near = false
  s.skin = 0
  s.detail = false
  s.view = { manual:false, yaw:0, pitch:0, zoom:1 }
  seekHill(s, h.first.last.time)
}

function playbackFrame(run: DriveRun, time:number) {
  return time >= run.last.time ? run.last : run.frames[Math.floor(time * HZ + 1e-8)]
}

export function swapPack(s: Visit) {
  const h = s.hill!
  if (!h.second) return
  h.near = !h.near
  display(s, frameAt(runOf(h)!, h.frame.time))
}

export function toggleHill(s: Visit, calm: boolean) {
  const h = s.hill!
  if (h.source === 'ready') {
    brake(s, h.request, calm)
    if (!calm) return
  }
  if (calm && h.live) {
    review(h, decisions(h), false)
    seekHill(s, HILL.seconds)
  } else if (calm) {
    seekHill(s, h.frame.result === 'rolling' ? HILL.seconds : 0)
  } else {
    if (h.frame.result !== 'rolling') seekHill(s, 0)
    s.paused = !s.paused
  }
}

export function advanceHill(s: Visit, seconds: number) {
  const h = s.hill!
  if (s.paused || !Number.isFinite(seconds) || seconds <= 0) return
  h.time = Math.min(HILL.seconds, h.time + seconds * (h.slow ? .5 : 1))
  const live = h.live
  if (live) {
    const tick = Math.floor(h.time * HZ + 1e-8)
    while (live.tick < tick && live.result === 'rolling') {
      live.step()
      sample(h)
    }
    if (live.result === 'rolling') {
      display(s, live.view())
      return
    }
    review(h, h.inputs, false)
    h.time = h.first!.last.time
  }
  const run = runOf(h)!
  h.time = Math.min(run.last.time, h.time)
  display(s, playbackFrame(run, h.time))
}

export function hillShare(s: Visit): ShareState {
  const h = s.hill!, { view } = s
  return {
    step: h.second ? 'compare' : 'descent',
    ...(h.inputs.length > 0 && { ...shareInputs(decisions(h)), at: h.frame.time }),
    ...(h.second && !h.near && { near: false }),
    ...(h.full && { full: true }),
    ...(h.slow && { slow: true }),
    ...(s.detail && { detail: true }),
    layer: s.skin,
    ...(view.manual && { yaw: view.yaw, pitch: view.pitch, zoom: view.zoom }),
  }
}

/** A plain visit opens on the car. Only a link that names the hill starts
 * there; the tour owns every other step, including the older full-charge one. */
export function readHillStep(args: Record<string,string>) {
  return readOption(args, 'step', ['descent', 'compare'] as const, '')
}

export function restoreHill(s: Visit, args: Record<string,string>) {
  resetHill(s)
  const h = s.hill!
  const compare = readHillStep(args) === 'compare'
  h.full = readBoolean(args, 'full', false)
  const inputs = readInputs(args, compare ? DEMO_INPUT : [])
  if (inputs.length) {
    h.source = 'link'
    review(h, inputs, compare)
    h.near = compare && readBoolean(args, 'near', true)
    s.tried = true
    seekHill(s, readNumber(args, 'at', HILL.seconds, { min:0, max:HILL.seconds }))
  }
  s.detail = readBoolean(args, 'detail', false)
  s.skin = Math.round(readNumber(args, 'layer', compare || s.detail ? 1 : 0, { min:s.detail ? 1 : 0, max:2 }))
  h.slow = readBoolean(args, 'slow', false)
  const yaw = readNumber(args, 'yaw', NaN, { min:-Math.PI, max:Math.PI })
  if (Number.isFinite(yaw)) {
    s.view = { manual:true, yaw, pitch:readNumber(args, 'pitch', 0, { min:-1.4, max:1.54 }),
      zoom:readNumber(args, 'zoom', 1, { min:.275, max:2.65 }) }
  }
  return s
}
