/**
 * The last row of the network, taken apart: every unit is one pattern in one pair of colours, and the picture is
 * their sum. The even tone that a unit adds everywhere is counted with the ground, so the ground is the average
 * colour of the painting and each piece is nothing but its pattern. The sum stays the same. No page, no graphics.
 */
import { answer, parts, WIDTH } from './net'

export type Pieces = {
  /** Which unit is laid on first, second, …: always the one that then helps most. */
  order: number[]
  /** What each unit says on average over the picture, by unit. */
  mean: number[]
  /** Average error with the first 0, 1, 2, … 64 pieces on. */
  after: number[]
  /** Average error with all pieces but this one, by place in `order`. */
  without: number[]
}
export function takeApart(n: Float32Array, places: Float32Array, colours: Float32Array, step = 2): Pieces {
  const w = WIDTH, o = parts(w), m = Math.floor(places.length / 2 / step), says = new Float64Array(m * w), left = new Float64Array(m * 3), units = new Float64Array(w), D = (c: number, k: number) => n[o.D + c * w + k]
  for (let i = 0; i < m; i++) { const j = i * step; answer(n, w, places[2 * j], places[2 * j + 1], units); says.set(units, i * w); for (let c = 0; c < 3; c++) left[3 * i + c] = colours[3 * j + c] - n[o.d + c] }
  const mean = Array.from({ length: w }, (_, k) => { let s = 0; for (let i = 0; i < m; i++) s += says[i * w + k]; return s / m })
  for (let i = 0; i < m; i++) for (let k = 0; k < w; k++) { says[i * w + k] -= mean[k]; for (let c = 0; c < 3; c++) left[3 * i + c] -= D(c, k) * mean[k] }
  const error = () => { let s = 0; for (const v of left) s += v * v; return Math.sqrt(s / left.length) / 2 }, lay = (k: number, by: number) => { for (let i = 0; i < m; i++) for (let c = 0; c < 3; c++) left[3 * i + c] -= by * D(c, k) * says[i * w + k] }
  const order: number[] = [], after = [error()], rest = new Set(Array.from({ length: w }, (_, k) => k))
  while (rest.size) {
    let best = -1, most = -Infinity
    for (const k of rest) { let gain = 0; for (let i = 0; i < m; i++) { const s = says[i * w + k]; for (let c = 0; c < 3; c++) { const v = D(c, k) * s; gain += v * (2 * left[3 * i + c] - v) } } if (gain > most) { most = gain; best = k } }
    lay(best, 1); rest.delete(best); order.push(best); after.push(error())
  }
  const without = order.map(k => { lay(k, -1); const e = error(); lay(k, 1); return e })
  return { order, mean, after, without }
}
