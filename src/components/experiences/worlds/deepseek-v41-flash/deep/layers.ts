/** Forty rounds for the pictures under the page. The real model has 40 layers, each with 384 experts of its own.
 * What any of them does with a sentence is not published, so the picks here come from a stand-in: it starts from
 * the trained reader's idea of the word and goes on with fixed random numbers. It has learnt nothing. See SOURCE.md. */
import { spec } from '../reader'

export const LAYERS = 40, EXPERTS = spec.experts, CALLED = spec.active

export interface Floor {
  /** How much of its attention goes to each word of the sentence at this layer, itself included. */
  look: number[]
  /** The 6 of this layer's 384 experts it calls, in the order they sit. */
  experts: number[]
}

export function random(seed: number) {
  let a = seed >>> 0
  return () => {
    a = a + 0x6d2b79f5 | 0
    let t = Math.imul(a ^ a >>> 15, 1 | a)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
}
const normal = (next: () => number) => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next())

/** `state` is what the reader makes of the last word, `gaze` where it looked. */
export function descend(state: ArrayLike<number>, gaze: readonly number[]): Floor[] {
  const d = state.length
  let h = Array.from(state)
  return Array.from({ length: LAYERS }, (_, layer) => {
    const next = random(layer * 7919 + 17)
    const raw = gaze.map(share => (share + .03) * Math.exp(.62 * normal(next))), whole = raw.reduce((a, b) => a + b, 0)
    const fit = Array.from({ length: EXPERTS }, () => { let sum = 0; for (let j = 0; j < d; j++) sum += normal(next) * h[j]; return sum })
    const best = Array.from(fit, (_, i) => i).sort((a, b) => fit[b] - fit[a] || a - b).slice(0, CALLED)
    // Each one called nudges the word a little, so an early difference is carried down.
    const sum = h.slice()
    for (const id of best) { const own = random(layer * 1009 + id * 9176 + 5); for (let j = 0; j < d; j++) sum[j] += .22 * normal(own) }
    const size = Math.sqrt(sum.reduce((s, v) => s + v * v / d, 1e-9))
    h = sum.map(v => v / size)
    return { look: raw.map(v => v / whole), experts: best.sort((a, b) => a - b) }
  })
}
