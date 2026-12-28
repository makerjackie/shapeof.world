import { readBoolean, readNumber, readOption } from '~/lib/share-state'

// NIST Handbook, strong lines in air. Selected neutral-atom components, in Å.
// See SOURCE.md for the selection and resolution of this teaching instrument.
const angstrom = {
  Ne: [5400.5618, 5852.4879, 6402.248, 6929.4673],
  He: [4471.479, 5015.678, 5875.6148, 6678.1517],
  H: [4101.74, 4340.462, 4861.3615, 6562.8518],
} as const

export type Gas = keyof typeof angstrom
export const gases: Gas[] = ['Ne', 'He', 'H']
const readings = (gas: Gas) => angstrom[gas].map(a => Math.round(a * 10) / 100)
export const lines = { Ne: readings('Ne'), He: readings('He'), H: readings('H') }
export const xPercent = (nm: number) => (nm - 400) / 3

export function nearest(values: number[], nm: number) {
  return values.reduce((best, value, i) =>
    Math.abs(value - nm) < Math.abs(values[best] - nm) ? i : best, 0)
}

// Spectra are sorted, unique sets at display precision. Check the whole pattern,
// not the tube ID, a single line, screen pixels or the rendered colour.
export function compare(target: number[], sample: number[]) {
  const match = target.length > 0 && target.length === sample.length && target.every((v, i) => v === sample[i])
  const pairs = target.map(nm => {
    const other = sample[nearest(sample, nm)]
    return { nm, other, delta: Math.round(Math.abs(nm - other) * 100) / 100 }
  })
  const clearest = pairs.reduce((best, pair, i) => pair.delta > pairs[best].delta ? i : best, 0)
  return { match, pairs, clearest }
}

export const orders: Gas[][] = [
  ['Ne', 'He', 'H'], ['Ne', 'H', 'He'], ['He', 'Ne', 'H'],
  ['He', 'H', 'Ne'], ['H', 'Ne', 'He'], ['H', 'He', 'Ne'],
]
export type Stage = 'tubes' | 'scan' | 'sign'
export type Round = {
  target: number
  order: number
  slot: number
  line: number
  step: Stage
  inspected: boolean
  tried: boolean
}

export function start(target = 0, order = 0): Round {
  return { target, order, slot: -1, line: 1, step: 'tubes', inspected: false, tried: false }
}

export function another(round: Round, random = Math.random): Round {
  const target = (round.target + 1 + Math.floor(random() * (gases.length - 1))) % gases.length
  const order = (round.order + 1 + Math.floor(random() * (orders.length - 1))) % orders.length
  return start(target, order)
}

export function inspect(round: Round) {
  const target = gases[round.target]
  const rack = orders[round.order]
  const gas: Gas | undefined = rack[round.slot]
  const reference = lines[target]
  const comparison = gas ? compare(reference, lines[gas]) : null
  return { target, rack, gas, reference, comparison, lit: round.tried && !!comparison?.match }
}

export function connect(round: Round): Round {
  const { comparison } = inspect(round)
  if (!comparison) return round
  return { ...round, inspected: true, tried: true, step: comparison.match ? 'sign' : 'scan',
    line: comparison.match ? round.line : comparison.clearest }
}

export function restore(state: Record<string, string>, fallbackOrder = 0): Round {
  const index = (key: string, value: number, max: number) =>
    Math.trunc(readNumber(state, key, value, { min: 0, max }))
  const round = start(index('target', 0, gases.length - 1), index('order', fallbackOrder, orders.length - 1))
  const step = readOption<Stage>(state, 'step', ['tubes', 'scan', 'sign'], 'tubes')
  const line = index('line', 1, 3)
  const slot = index('tube', step === 'tubes' ? 0 : 1, gases.length) - 1
  if (step === 'sign') {
    const answer = orders[round.order].indexOf(gases[round.target])
    return connect({ ...round, line, slot: answer })
  }
  if (slot < 0) return { ...round, line }
  const trial = { ...round, line, slot, step, inspected: step === 'scan' && readBoolean(state, 'read', false) }
  return step === 'scan' && readBoolean(state, 'try', false) ? { ...connect(trial), line } : trial
}

export function share(r: Round) {
  return { step: r.step, target: r.target, order: r.order, tube: r.slot + 1, line: r.line, read: r.inspected, try: r.tried }
}
