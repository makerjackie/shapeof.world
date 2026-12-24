/**
 * The first 16 partials of one steady note, A above middle C, measured from recordings by the University of Iowa
 * Electronic Music Studios (Flute.nonvib.ff.A4, Violin.arco.ff.sulA.A4). Loudest = 1. See SOURCE.md.
 */
import type { Turner } from './circles'

export const TONES = {
  flute: [0.5166, 1, 0.8003, 0.1761, 0.0379, 0.2316, 0.0278, 0.0043, 0.0224, 0.0185, 0.0069, 0.0081, 0.0067, 0.0046, 0.004, 0.0053],
  violin: [1, 0.4127, 0.2577, 0.2367, 0.5581, 0.3497, 0.5177, 0.0916, 0.0114, 0.1397, 0.0537, 0.022, 0.0198, 0.0391, 0.0115, 0.0093],
} as const
/** Where each partial stood in the recording, in radians from the first. The ear hardly notices; the line looks different. */
const STARTS = {
  flute: [0, 1.6, 0.87, -0.02, -1.48, -1.39, 1.52, 1.13, -1.39, 0.98, 1.41, -2.45, 1.41, -3.06, -1.98, 0.67],
  violin: [0, -0.62, 2.96, -0.76, 3.1, -1.24, -0.59, 1.73, -2.73, -2.74, 0.35, 1.08, 1.32, 2.88, -2.85, -2.98],
} as const
export type ToneId = keyof typeof TONES
export const NOTE = 440
/** The circles of a tone, slowest first, as high as `tall` at most. */
export function circlesOf(id: ToneId, tall: number): Turner[] {
  const raw = TONES[id].map((r, i) => ({ w: i + 1, r: r as number, a: STARTS[id][i] + Math.PI / 2 })); let top = 0
  for (let t = 0; t < 1; t += 1 / 512) top = Math.max(top, Math.abs(raw.reduce((s, c) => s + c.r * Math.sin(2 * Math.PI * c.w * t + c.a), 0)))
  return raw.map(c => ({ ...c, r: (c.r / top) * tall }))
}
/** Share of the sound's strength that the first `n` circles carry. */
export const share = (id: ToneId, n: number) => { const all = TONES[id].reduce<number>((s, a) => s + a * a, 0); return TONES[id].slice(0, n).reduce<number>((s, a) => s + a * a, 0) / all }
