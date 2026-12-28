import { readBoolean, readNumber, readOption, type ShareState } from '~/lib/share-state'
import { buildClock, locationOf, waits, type CaseClock, type PickedWait } from './case-clock'

/** The story clock (seconds on screen) is independent of the queue experiment (minutes).
 * All positions, times and capacities except the cited instrument references are invented. */
export const FLOOR = 4.32
export const LAB_X = -9.15
export const LAB_Z = 0.02
export const CT_X = 7.85
export const CT_Z = -1.64
export const PHARMACY_X = 8.35
export const PHARMACY_Z = -0.38
export const LIFT_X = 13.92
export const TAU = Math.PI * 2
export const clamp = (n: number, low = 0, high = 1) => Math.max(low, Math.min(high, n))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export function smooth(a: number, b: number, x: number) {
  const u = clamp((x - a) / (b - a))
  return u * u * (3 - 2 * u)
}
export function randomSeed(seed: number) {
  let n = seed | 0
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0
    return n / 4294967296
  }
}

export const sequence = [
  'hospital', 'identity', 'fork', 'lab', 'report', 'timeline',
  'ct', 'projections', 'stack',
  'pharmacy', 'supply', 'ward', 'theatre',
  'load', 'capacity', 'network',
] as const
export type Stop = typeof sequence[number]
export type Chapter = 'enter' | 'sample' | 'imaging' | 'supply' | 'manage'
export const chapters: Record<Stop, Chapter> = {
  hospital: 'enter', identity: 'sample', fork: 'sample', lab: 'sample', report: 'sample', timeline: 'sample',
  ct: 'imaging', projections: 'imaging', stack: 'imaging',
  pharmacy: 'supply', supply: 'supply', ward: 'supply', theatre: 'supply',
  load: 'manage', capacity: 'manage', network: 'manage',
}
export const durations: Partial<Record<Stop, number>> = {
  fork: 10, lab: 14, report: 8, timeline: 18, pharmacy: 11, supply: 14, network: 32,
}
export const reportReceipt = .784
export const replayReceipt = (durations.fork! + durations.lab! + durations.report! * reportReceipt) / durations.network!
export const inCarrier = (p: number) => p > .136 && p < .851

/** The whole-hospital replay is the very same tour, including the hand-off
 * from the courier capsule to the lab carrier and the return of the record. */
export function followCase(elapsed: number): { step: 'fork' | 'lab' | 'report'; p: number } {
  const split = durations.fork!, tests = durations.lab!
  if (elapsed < split) return { step: 'fork', p: clamp(elapsed / split) }
  if (elapsed < split + tests) return { step: 'lab', p: clamp((elapsed - split) / tests) }
  return { step: 'report', p: clamp((elapsed - split - tests) / durations.report!) }
}

export const automatic: Partial<Record<Stop, number>> = {
  ct: 2.5, projections: 5, stack: 4.5, theatre: 3.6, load: 2.4, capacity: 2.8,
}
export const isExperiment = (step: Stop) => step === 'load' || step === 'capacity'
export const isVolume = (step: Stop) => step === 'stack' || step === 'projections'
export const wide = (step: Stop) => step === 'hospital' || step === 'network'
export const focusModes = ['both', 'person', 'pod'] as const
export type Focus = typeof focusModes[number]
export const exhibits = [
  'tube', 'order', 'carrier', 'read', 'test', 'release', 'data', 'source', 'receiver', 'bed',
  'beam', 'anatomy', 'dispenser', 'check', 'robot', 'lift', 'vitals', 'pump', 'light', 'air', 'limits',
] as const
export type Exhibit = typeof exhibits[number]

export type View = {
  yaw: number
  pitch: number
  zoom: number
  panX: number
  panY: number
}
export const home: View = { yaw: 0, pitch: 0, zoom: 1, panX: 0, panY: 0 }
export type Story = {
  step: Stop
  p: number
  running: boolean
  demonstrated: boolean
  focus: Focus
  layer: number
  cut: number
  arrivals: number
  /** The other side of the 48/h comparison, including a custom demand slider value. */
  comparison: number
  pick: PickedWait
  booked: number
  exhibit: Exhibit | ''
  camera: View
  revision: number
}

export function enter(step: Stop, revision = 0): Story {
  return {
    step, p: step === 'projections' ? 2 / 179 : step === 'timeline' ? 1 : 0,
    running: !!durations[step] && step !== 'timeline', demonstrated: false,
    focus: 'both', layer: 0.51, cut: 1,
    arrivals: step === 'capacity' ? 96 : 48, comparison: 96, pick: '',
    booked: 0, exhibit: '', camera: { ...home }, revision,
  }
}

/** Preserve a manual experiment when continuing to the booking comparison.
 * A second quick press during the crowd demo means "finish and continue". */
export function advance(s: Story, next: Stop, showing = false) {
  const target = enter(next, s.revision + 1)
  if (next === 'timeline' && (isExperiment(s.step) || s.step === 'timeline')) {
    target.arrivals = s.arrivals
    target.comparison = s.arrivals === 48 ? s.comparison : s.arrivals
  } else if (s.step === 'load' && next === 'capacity') {
    target.arrivals = showing ? 96 : s.arrivals
    target.booked = s.booked
  } else if (s.step === 'capacity' && next === 'load') {
    target.arrivals = s.arrivals
    target.booked = s.booked
    target.demonstrated = true
  }
  return target
}

export function restore(link: Record<string, string>): Story {
  const step = readOption(link, 'step', sequence, 'hospital')
  const state = enter(step)
  const unit = (key: string, fallback: number) => readNumber(link, key, fallback, { min: 0, max: 1 })
  state.p = unit('p', state.p)
  state.running = !!durations[step] && readBoolean(link, 'play', state.running) && state.p < 1
  state.focus = step === 'fork' ? readOption(link, 'focus', focusModes, 'both') : 'both'
  state.layer = unit('z', state.layer)
  state.cut = wide(step) ? unit('cut', 1) : 1
  const rate = (key: string, fallback: number) => Math.round(readNumber(link, key, fallback, { min: 24, max: 132 }) / 6) * 6
  state.arrivals = rate('rate', state.arrivals)
  state.booked = Math.round(readNumber(link, 'booked', 0, { min: 0, max: 65 }) / 5) * 5
  state.demonstrated = readBoolean(link, 'done', false)
  state.exhibit = readOption(link, 'item', ['', ...exhibits] as const, '')
  if (step === 'timeline') {
    const pair = state.arrivals === 48 ? rate('pair', 96) : state.arrivals
    state.comparison = pair === 48 ? 96 : pair
    state.pick = readOption(link, 'pick', ['', ...waits, 'demo'] as const, '')
    state.p = unit('p', locationOf(caseClock(state.arrivals), state.pick))
    state.running = readBoolean(link, 'play', false) && state.p < 1
    state.demonstrated = !!state.pick
    state.exhibit = ''
  }
  state.camera = {
    yaw: readNumber(link, 'yaw', 0, { min: -TAU, max: TAU }),
    pitch: readNumber(link, 'pitch', 0, { min: -1.4, max: 1.4 }),
    zoom: readNumber(link, 'zoom', 1, { min: 0.22, max: 6 }),
    panX: readNumber(link, 'x', 0, { min: -0.55, max: 0.55 }),
    panY: readNumber(link, 'y', 0, { min: -0.5, max: 0.5 }),
  }
  return state
}

export function publish(s: Story): ShareState {
  const out: ShareState = { step: s.step }
  if (durations[s.step] || automatic[s.step]) out.p = s.p
  if (durations[s.step]) out.play = s.running
  if (s.demonstrated) out.done = true
  if (s.focus !== 'both') out.focus = s.focus
  if (s.step === 'stack') out.z = s.layer
  if (wide(s.step)) out.cut = s.cut
  if (isExperiment(s.step)) { out.rate = s.arrivals; out.booked = s.booked }
  if (s.step === 'timeline') {
    out.rate = s.arrivals
    if (s.arrivals === 48 && s.comparison !== 96) out.pair = s.comparison
    if (s.pick) out.pick = s.pick
  }
  if (s.exhibit) out.item = s.exhibit
  const { yaw, pitch, zoom, panX, panY } = s.camera
  if (yaw || pitch || zoom !== 1 || panX || panY) Object.assign(out, { yaw, pitch, zoom, x: panX, y: panY })
  return out
}

// A repeatable comparison, not a forecast. Each run follows a new one-hour cohort from
// an empty system through its last completion. Waiting is start - ready, excluding service.
// The lab server represents a whole line and its dispatch interval, not assay duration.
export const stations = ['desk', 'analysis', 'scanner', 'dispense'] as const
export type Station = typeof stations[number]
export type Visit = { id: number; ready: number; start: number; end: number; server: number }
export type Lane = {
  visits: Visit[]
  mean: number
  peak: number
  capacity: number
}
export type Demand = { rows: Record<Station, Lane>; worst: Station; end: number }

function serve(input: { id: number; ready: number }[], servers: number, minutes: number): Lane {
  const free = Array<number>(servers).fill(0)
  const ordered = input.sort((a, b) => a.ready - b.ready || a.id - b.id)
  const visits = ordered.map(({ id, ready }) => {
    const at = Math.min(...free)
    const server = free.indexOf(at)
    const start = Math.max(at, ready)
    const end = start + minutes
    free[server] = end
    return { id, ready, start, end, server }
  })
  let peak = 0, left = 0, total = 0
  for (let i = 0; i < visits.length; i++) {
    const v = visits[i]
    while (left <= i && visits[left].start <= v.ready + 1e-9) left++
    peak = Math.max(peak, i + 1 - left)
    total += v.start - v.ready
  }
  return { visits, peak, mean: total / Math.max(1, visits.length), capacity: 60 * servers / minutes }
}

// Teaching assumptions from the table in SOURCE.md. A reserved share is
// spread evenly over the hour, yielding an effective service interval.
const sampleInterval = 5 / 3
const ctDuration = 4
export function workload(arrivals: number, booked: number) {
  const count = clamp(Math.round(arrivals / 6), 4, 22) * 6
  const available = 60 * (1 - clamp(booked, 0, 65) / 100)
  return {
    count, samples: count / 2, throughput: 60 / sampleInterval,
    scans: count / 6, minutes: count / 6 * ctDuration, available,
  }
}

/** One of six visitors goes to CT, three have a lab order and two go directly
 * to consultation. Half have a prescription, distributed across all three routes.
 * Screening/consultation are fixed delays; neither is a constrained resource here. */
export function simulate(arrivals: number, booked: number): Demand {
  const { count, available } = workload(arrivals, booked)
  const rng = randomSeed(174203)
  const patients = Array.from({ length: count }, (_, id) => ({
    id,
    ready: ((id + rng() * 0.92) * 60) / count,
  }))
  const desk = serve(patients, 2, 0.9)
  const lab: { id: number; ready: number }[] = []
  const imaging: typeof lab = [], orders: typeof lab = []
  // The order rotates which of the six slots fills first, keeping case mix constant.
  const rx = (id: number) => (id + Math.floor(id / 6)) % 2 === 0
  for (const { id, end } of desk.visits) {
    const route = (id % 6 + 2 * Math.floor(id / 6)) % 6
    if (route < 3) lab.push({ id, ready: end + 3 })
    else if (route === 3) imaging.push({ id, ready: end + 2 })
    else if (rx(id)) orders.push({ id, ready: end + 6 })
  }
  const analysis = serve(lab, 1, sampleInterval)
  const scanner = serve(imaging, 1, ctDuration * 60 / available)
  for (const { id, end } of analysis.visits) if (rx(id)) orders.push({ id, ready: end + 12 })
  for (const { id, end } of scanner.visits) if (rx(id)) orders.push({ id, ready: end + 8 })
  const dispense = serve(orders, 2, 1.6)
  const rows = { desk, analysis, scanner, dispense }
  let worst: Station = 'desk', end = 0
  for (const id of stations) {
    const lane = rows[id]
    if (lane.mean > rows[worst].mean) worst = id
    for (const v of lane.visits) end = Math.max(end, v.end)
  }
  return { rows, worst, end }
}

export function queueAt(lane: Lane, minute: number) {
  return lane.visits.filter(v => v.ready <= minute && minute < v.start).length
}

// At most 19 schedules. Rendering, the guide and the published clock must all
// use the same single-case timestamps, independent of the CT booking slider.
const clocks = new Map<number, CaseClock>()
export function caseClock(arrivals: number) {
  const { count } = workload(arrivals, 0)
  const cached = clocks.get(count)
  if (cached) return cached
  const clock = buildClock(simulate(count, 0).rows.analysis)
  clocks.set(count, clock)
  return clock
}

export function inspectWait(s: Story, pick: PickedWait, arrivals = s.arrivals): Story {
  return {
    ...s, pick, arrivals, comparison: arrivals === 48 ? s.comparison : arrivals,
    p: locationOf(caseClock(arrivals), pick),
    running: false, demonstrated: !!pick, revision: s.revision + 1,
    camera: pick && pick === s.pick ? s.camera : { ...home },
  }
}
