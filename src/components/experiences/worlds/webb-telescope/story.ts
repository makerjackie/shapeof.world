import { readNumber, readOption } from '~/lib/share-state'
import { clamp, ease, EVENTS, flight, lerp } from './model'
import { cutawayHeight } from './sunshield'
import type { View } from './camera'

export const steps = ['pack', 'unfold', 'heat', 'wings', 'focus', 'infrared', 'deep'] as const
export type StepId = (typeof steps)[number]
export type Moment = { step: StepId; t: number }
// The timeline ends on Jan 4. The secondary and radiator open as we
// leave the thermal view. The two mirror hinges belong to the next gesture.
export const shieldReady = EVENTS[13][2]
export const wingsReady = EVENTS[15][2]
export const firstLock = (EVENTS[16][2] - wingsReady) / (1 - wingsReady)
export const timelineAt = (progress: number) => shieldReady * clamp(progress)
// Ten key presses per hinge. Their unequal intervals on the flight clock
// should never make the keyboard cross the first latch without stopping.
export function nudgeWings(t: number, direction: number) {
  const wing = t < firstLock ? t / firstLock : 1 + (t - firstLock) / (1 - firstLock)
  const tick = clamp(Math.round(10 * wing) + direction, 0, 20)
  return tick <= 10 ? firstLock * (tick / 10) : lerp(firstLock, 1, (tick - 10) / 10)
}
export function wingCatch(start: number, end: number) {
  if (start < 1 && end === 1) return 'lock'
  if (start < firstLock && end >= firstLock) return 'first'
  return null
}
export const COUNT = 18
export const shieldHeat = { hot: 383, cold: 36 }
export const degreesC = (kelvin: number) => Math.round(kelvin - 273.15)
export const travelYears = 13_100_000_000

export function incomingMoment(state: Record<string, string>): Moment {
  const step = readOption(state, 'step', steps, 'pack')
  const t = readNumber(state, 't', initial(step).t, { min: 0, max: 1 })
  return sharedMoment({ step, t })
}

export function sharedMoment(moment: Moment): Moment {
  // Links round to five decimals. Keep the first latch on day 13 and
  // the dial on a complete detent after a shared position is restored.
  if (moment.step === 'wings' && Math.abs(moment.t - firstLock) < 0.5e-5) return { step: 'wings', t: firstLock }
  return moment.step === 'focus' ? { step: 'focus', t: Math.round(moment.t * COUNT) / COUNT } : moment
}
export function initial(step: StepId): Moment {
  return { step, t: step === 'infrared' ? 0.39 : 0 }
}
// 512 time divisions keep the transport thumb smooth on a small screen.
// Mechanical motion and star positions still follow every rendered frame.
export function controlsChanged({ step, t }: Moment, next: number) {
  if (t === 0 || t === 1 || next === 0 || next === 1) return true
  if (step === 'focus') return Math.floor(t * COUNT) !== Math.floor(next * COUNT)
  if (step === 'unfold') return Math.floor(t * 512) !== Math.floor(next * 512) || actionAt(t) !== actionAt(next)
  if (step === 'infrared' || step === 'deep') return true
  return (
    Math.round(t * 100) !== Math.round(next * 100) ||
    (step === 'heat' && [0.144, 0.18, 0.94].some((k) => t >= k !== next >= k))
  )
}
export function actionAt(t: number) {
  if (t >= 1) return 'complete'
  const at = timelineAt(t)
  const [name] = EVENTS.find(([, a, b]) => at > a && at <= b) ?? EVENTS[0]
  if (name === 'tripod' || name === 'radiator' || name === 'portWing' || name === 'starboardWing') return 'complete'
  return name
}

// The first two shots trace the same reversible path. Beyond them, isolate
// one operation without replaying unrelated deployment events backwards.
export function pose({ step, t }: Moment) {
  const heat = step === 'heat',
    wings = step === 'wings',
    focus = step === 'focus'
  return {
    at: step === 'pack' ? t - 2 : step === 'unfold' ? timelineAt(t) : heat ? shieldReady : wings ? lerp(wingsReady, 1, t) : 1,
    heat: +heat,
    layers: heat ? t : 1,
    wings: +(wings || focus || step === 'infrared'),
    focus: +focus,
    turns: focus ? t * COUNT : 0,
    compare: +(step === 'infrared'),
    split: step === 'infrared' ? t : 0.39,
    field: +(step === 'deep'),
    journey: step === 'deep' ? t : 0,
  }
}
export type Pose = ReturnType<typeof pose>

export function opticsView(p: Pose): View {
  return {
    close: clamp(p.at + 2),
    release: clamp(p.at + 1),
    time: clamp(p.at),
    heat: p.heat,
    layers: p.layers,
    wings: p.wings,
    pullback: ease(0.65, 1, p.journey) * p.field,
  }
}
export function layersAt(t: number) {
  // Equal hand travel for each of the five pulls. The original flight path
  // assigns different durations to the first two.
  const pull = Math.min(4, Math.floor(clamp(t) * 5))
  const [, a, b] = EVENTS[9 + pull]
  return lerp(a, b, clamp(t) * 5 - pull)
}

// Enlarge the gaps in the already taut shield. The bottom sheet remains
// anchored. Only these five translations and the viewpoint change.
export function sectionAt(heat: number, layers: number) {
  const isolated = ease(0.02, 0.94, heat) * ease(0, 0.183, layers)
  const { tight } = flight(layersAt(layers))
  let raised = 0
  const lift = tight.map((open, i) => {
    const shift = cutawayHeight(0, i, raised, isolated)
    raised += open
    return i === 4 ? shift + open * isolated * 0.266 : shift
  })
  return { isolated, tight, lift }
}
export type Section = ReturnType<typeof sectionAt>

// Going directly to a distant chapter is a change of view. It must not
// compress the omitted two-week sequence into a one-second animation.
export function needsDissolve(from: Pose, to: Pose) {
  if (from.at <= -1 && to.at === 0) return false
  if (from.heat === 1 && to.wings === 1 && to.at === wingsReady) return false
  if (from.field && from.journey > 0.396) return true
  if (from.focus && !to.focus && !to.compare) return true
  return (
    Math.abs(from.at - to.at) > 0.1051 ||
    (from.heat > 0 && !to.heat) ||
    (!!to.heat && (from.wings > 0 || from.field > 0)) ||
    (!!from.compare && !to.focus && !to.field)
  )
}

export function transition(from: Pose, to: Pose, u: number) {
  const next = { ...from }
  for (const key of Object.keys(next) as (keyof Pose)[]) {
    next[key] = lerp(from[key], to[key], ease(0, 1, u))
  }
  // Leave a new observation untouched during its dissolve. Preserve the
  // outgoing photograph / stack / split at the spot where it was left.
  // The cutaway magnifies the gaps without taking tension off the real
  // shield. Hold that hand position during the camera move. Allow time
  // to see the tripod rise and the radiator open before the first wing.
  if (!from.heat) next.layers = to.layers
  if (!to.heat && from.heat) next.layers = u < 1 ? from.layers : to.layers
  if (from.heat === 1 && to.wings && to.at === wingsReady) {
    next.heat = 1 - ease(0.14, 0.458, u)
    next.wings = ease(0, 1, u)
    next.at = lerp(shieldReady, wingsReady, ease(0.28, 0.985, u))
  }
  if (!from.focus) next.turns = to.turns
  if (!to.focus) next.turns = from.turns
  if (!from.compare) next.split = to.split
  if (!to.compare) next.split = from.split
  if (!from.field) next.journey = to.journey
  if (!to.field) next.journey = from.journey
  return next
}
