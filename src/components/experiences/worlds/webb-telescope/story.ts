import { readNumber, readOption } from '~/lib/share-state'
import { clamp, ease, EVENTS, lerp, type Mechanism } from './model'
import type { View } from './camera'

export const steps = ['pack', 'unfold', 'heat', 'wings', 'focus', 'infrared', 'deep'] as const
export type StepId = (typeof steps)[number]
export type Moment = { step: StepId; t: number }
export const COUNT = 18
export const shieldHeat = { hot: 383, cold: 36 }
export const degreesC = (kelvin: number) => Math.round(kelvin - 273.15)
export const travelYears = 13_100_000_000

export function incomingMoment(state: Record<string, string>): Moment {
  const step = readOption(state, 'step', steps, 'pack')
  const t = readNumber(state, 't', initial(step).t, { min: 0, max: 1 })
  // Save turns in full detents. Rounding the URL to five places must never
  // leave a point just shy of home or select the previous mirror.
  return sharedMoment({ step, t })
}

export function sharedMoment(moment: Moment): Moment {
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
export function actionAt(t: number): Mechanism | 'complete' {
  if (t >= 1) return 'complete'
  return (EVENTS.find(([, a, b]) => t > a && t <= b) ?? EVENTS[0])[0]
}

// The first two shots trace the same reversible path. Beyond them, isolate
// one operation without replaying unrelated deployment events backwards.
export function pose({ step, t }: Moment) {
  const heat = step === 'heat',
    wings = step === 'wings',
    focus = step === 'focus'
  return {
    at: step === 'pack' ? t - 2 : step === 'unfold' ? t : wings ? lerp(0.895, 1, t) : 1,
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

// Going directly to a distant chapter is a change of view. It must not
// compress the omitted two-week sequence into a one-second animation.
export function needsDissolve(from: Pose, to: Pose) {
  if (from.at <= -1 && to.at === 0) return false
  if (from.heat === 1 && to.wings === 1 && to.at < 1) return false
  if (from.field && from.journey > 0.396) return true
  if (from.focus && !to.focus && !to.compare) return true
  return (
    Math.abs(from.at - to.at) > 0.1051 ||
    (from.heat > 0 && to.at < 1) ||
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
  // In the cutaway the optics are hidden. Reset their hinges before
  // bringing the telescope back into view, while the shield is still in place.
  if (from.heat === 1 && to.wings && u > 0) next.at = to.at
  if (!from.focus) next.turns = to.turns
  if (!to.focus) next.turns = from.turns
  if (!from.compare) next.split = to.split
  if (!to.compare) next.split = from.split
  if (!from.field) next.journey = to.journey
  if (!to.field) next.journey = from.journey
  return next
}
