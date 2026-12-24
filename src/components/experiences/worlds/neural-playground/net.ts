/** The network itself: a place in the picture goes in, a colour comes out. Everything here is plain arithmetic, no page, no graphics. */

/** Units in each of the three rows. */
export const WIDTH = 64
export const SIZES = { small: 16, middle: 64, large: 128 } as const
export type Size = keyof typeof SIZES
export const count = (w: number) => 2 * w * w + 8 * w + 3
/** Where each part sits in the long list of numbers. */
export const parts = (w: number) => ({ A: 0, a: 2 * w, B: 3 * w, b: 3 * w + w * w, C: 4 * w + w * w, c: 4 * w + 2 * w * w, D: 5 * w + 2 * w * w, d: 8 * w + 2 * w * w })

/** The same sum as in net.c and in the shader, written out plainly. `units` receives what the last row of units says. */
export function answer(n: ArrayLike<number>, w: number, x: number, y: number, units?: Float64Array): [number, number, number] {
  const o = parts(w), one = new Float64Array(w), two = new Float64Array(w), three = units ?? new Float64Array(w)
  for (let j = 0; j < w; j++) one[j] = Math.sin(n[o.A + 2 * j] * x + n[o.A + 2 * j + 1] * y + n[o.a + j])
  for (let j = 0; j < w; j++) { let s = n[o.b + j]; for (let i = 0; i < w; i++) s += n[o.B + j * w + i] * one[i]; two[j] = Math.sin(s) }
  for (let j = 0; j < w; j++) { let s = n[o.c + j]; for (let i = 0; i < w; i++) s += n[o.C + j * w + i] * two[i]; three[j] = Math.sin(s) }
  return [0, 1, 2].map(k => { let s = n[o.d + k]; for (let i = 0; i < w; i++) s += n[o.D + k * w + i] * three[i]; return s }) as [number, number, number]
}

/** A picture to learn: colours from -1 to 1, row by row from the top. */
export type Picture = { wide: number; high: number; rgb: Float32Array }
export const shape = (p: { wide: number; high: number }) => p.wide / p.high
/** The middle of pixel `i`, in the network's own measure: the picture is 2 high and as wide as its shape asks. */
export const place = (p: { wide: number; high: number }, i: number): [number, number] => [((i % p.wide) + 0.5 - p.wide / 2) * (2 / p.high), (Math.floor(i / p.wide) + 0.5) * (2 / p.high) - 1]

/** A lesson runs for this many steps, and is shown along this many seconds; the first steps change the most and get the most time. */
export const STEPS = 3000, SECONDS = 12
const BEND = 12, RATE = Math.log(STEPS / BEND + 1) / SECONDS
export const stepAt = (seconds: number) => Math.min(STEPS, BEND * (Math.exp(RATE * Math.max(0, seconds)) - 1))
export const secondsAt = (step: number) => Math.log(Math.max(0, step) / BEND + 1) / RATE
/** The size of a nudge: large at first, a twentieth at the end. */
export const nudge = (step: number, most = 0.01) => most * (0.05 + 0.95 * 0.5 * (1 + Math.cos(Math.PI * Math.min(1, step / STEPS))))
/** Steps at which the numbers are kept, so that any moment can be looked at again. */
export const MARKS = [...new Set(Array.from({ length: 121 }, (_, i) => Math.round(stepAt((i / 120) * SECONDS))))]

/** The error as people read it: how far off a colour is on average, as a share of black to white. */
export const off = (meanSquare: number) => Math.sqrt(meanSquare) / 2
