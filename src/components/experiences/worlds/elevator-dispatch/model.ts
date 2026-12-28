import { DECISION, SEEDS, recommend, simulate, type Run, type Strategy } from '~/lib/elevator-dispatch'
import { readBoolean, readNumber, readOption, type ShareState } from '~/lib/share-state'

export const phases = ['lobby', 'pick', 'ride', 'report', 'lab'] as const
type Phase = (typeof phases)[number]
export type Method = 'auto' | 'hand' | 'demo' | 'mean' | 'oldest'
export type Session = {
  phase: Phase
  seed: number
  strategy: Strategy
  floor?: number
  method: Method
  time: number
  playing: boolean
  car: number | null
  details: boolean
  lab: boolean
}

export function start(seed: number = SEEDS[0], strategy: Strategy = 'nearest'): Session {
  return { phase: 'lobby', seed, strategy, method: 'auto', time: 0, playing: true, car: null, details: false, lab: false }
}

export function pick(s: Session): Session {
  return { ...start(s.seed, s.strategy), phase: 'pick', time: DECISION, playing: false, lab: s.lab }
}

export function lab(s: Session): Session {
  return { ...pick(s), phase: 'lab', lab: true }
}

export function depart(s: Session, base: Run, method: Method, floor?: number): Session {
  if (method !== 'auto' && (!floor || !base.options.includes(floor))) return s
  if (s.phase !== 'pick' && s.phase !== 'lab') return s
  return { ...pick(s), phase: 'ride', method, floor: method === 'auto' ? undefined : floor, playing: true }
}

export function report(s: Session, run: Run): Session {
  return { ...s, phase: 'report', playing: false, time: run.duration, car: null, details: false }
}

/** Playback never advances a paused decision or applies an override twice. */
export function advance(s: Session, run: Run, seconds: number): Session {
  if (!s.playing || seconds <= 0) return s
  const time = s.time + seconds
  if (s.phase === 'lobby' && time >= DECISION) return pick(s)
  if (s.phase === 'ride' && time >= run.duration) return report(s, run)
  return { ...s, time }
}

export function pack(s: Session): ShareState {
  return {
    seed: s.seed, rule: s.strategy, step: s.phase,
    ...(s.floor ? { floor: s.floor, at: DECISION, via: s.method } : {}),
    ...(s.lab ? { lab: true } : {}),
    ...(s.phase === 'lobby' || s.phase === 'ride' ? { t: Math.floor(s.time * 10) / 10, play: s.playing } : {}),
    ...(s.details ? { details: true } : {}),
    ...(s.car !== null ? { car: s.car } : {}),
  }
}

export function restore(input: Record<string, string>): Session {
  const seed = Number(readOption(input, 'seed', SEEDS.map(String), String(SEEDS[0])))
  const strategy = readOption(input, 'rule', ['nearest', 'zone'] as const, 'nearest')
  const phase = readOption(input, 'step', phases, 'lobby')
  const base = simulate(seed, strategy)
  const floor = readNumber(input, 'floor', -1)
  const s = start(seed, strategy)
  const car = readOption(input, 'car', ['0', '1', '2', ''] as const, '')
  const selected = car === '' ? null : Number(car)
  const playing = selected === null && readBoolean(input, 'play', true)
  if (phase === 'lobby') {
    return { ...s, playing, car: selected, time: readNumber(input, 't', 0, { min: 0, max: DECISION }) }
  }
  s.lab = readBoolean(input, 'lab', false)
  if (phase === 'lab' || phase === 'pick') return { ...(phase === 'lab' ? lab(s) : pick(s)), car: selected }
  // A malformed manual assignment reopens the decision. It must never become an automatic win.
  if ('floor' in input && (!base.options.includes(floor) || readNumber(input, 'at', DECISION) !== DECISION)) return pick(s)
  const method = readOption(input, 'via', ['hand', 'demo', 'mean', 'oldest'] as const, 'hand')
  if (method === 'demo' && floor !== base.oldest) return pick(s)
  if ((method === 'mean' || method === 'oldest') && floor !== recommend(base, method)) return lab(s)
  const trip = 'floor' in input ? depart(pick(s), base, method, floor) : depart(pick(s), base, 'auto')
  const run = simulate(seed, strategy, trip.floor)
  if (phase === 'report') return { ...report(trip, run), details: readBoolean(input, 'details', false) }
  return { ...trip, time: readNumber(input, 't', DECISION, { min: 0, max: run.duration }), playing, car: selected }
}

/** Pair people by stable ID. A lower mean can conceal a longer individual wait. */
export function change(run: Run, baseline: Run) {
  const waits = new Map(baseline.people.map(p => [p.id, p.wait]))
  const rows = run.people.map(person => ({ person, diff: person.wait - waits.get(person.id)! }))
  const sorted = rows.sort((a, b) => b.diff - a.diff)
  return {
    later: rows.filter(row => row.diff > 0).length,
    sooner: rows.filter(row => row.diff < 0).length,
    worst: sorted[0],
    best: sorted[sorted.length - 1],
  }
}
