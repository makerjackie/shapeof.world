/** Handwriting drawn for this world: pen strokes on a sheet of 28 by 28 cells, x to the right, y down. Nothing here comes from a data set. */

export const SIDE = 28
export type Stroke = readonly number[]
export type Drawing = readonly Stroke[]

/** A few ways to write each digit. Strokes are smooth curves through these points; a sharp corner starts a new stroke. */
export const digits: readonly (readonly Drawing[])[] = [
  [
    [[14.6, 4.6, 10.2, 6.2, 7.8, 11.4, 8.2, 17.2, 11, 22.3, 15.2, 23.3, 19, 20, 20.4, 13.6, 18.8, 7.2, 15.4, 4.7, 13.4, 5.2]],
    [[16.4, 5, 11.6, 6.4, 8.8, 12.4, 9, 19, 12, 23, 16, 21, 18.8, 14.6, 18.6, 7.8, 15.8, 4.8]],
    [[13.6, 5.6, 8.6, 8, 6.8, 13.8, 8.8, 20, 14.2, 22.6, 19.6, 19.8, 21.4, 14, 19.2, 7.8, 13.8, 5.4]],
  ],
  [
    [[14.6, 4.4, 14.4, 10, 13.9, 17, 13.6, 23.6]],
    [[10.6, 9, 12.8, 7.2, 15.2, 4.4], [15.2, 4.4, 15, 13, 14.8, 23.6]],
    [[17.4, 4.6, 15.4, 10.4, 12.8, 17.4, 10.8, 23.4]],
  ],
  [
    [[8.4, 9.2, 10.4, 5.4, 14.8, 4.4, 18.6, 7, 18.2, 11.4, 14.2, 16.4, 8.2, 22.6], [8.2, 22.6, 13.4, 22.3, 20.6, 22.7]],
    [[8, 8.4, 11, 5, 16, 4.8, 18.8, 8.2, 16.8, 13, 11.6, 19, 8.6, 22.4, 8, 20.4, 11, 19.6, 15, 21.8, 20.6, 22.8]],
    [[9.4, 7.6, 13.6, 4.8, 18, 6.2, 18.8, 10, 15.4, 15, 9.6, 21.8], [9.6, 21.8, 14.6, 21.2, 19.8, 21.6]],
  ],
  [
    [[8.3, 8, 11, 5, 15.4, 4.4, 18.8, 7, 17.8, 11, 13.2, 13.2], [13.2, 13.2, 18.2, 14.4, 20.2, 18.2, 17.4, 22.4, 12.4, 23.7, 7.6, 21]],
    [[8.6, 5.2, 13.6, 5, 19, 4.8], [19, 4.8, 16.2, 8.6, 13, 12], [13, 12, 18, 13, 20, 17.2, 17.6, 21.8, 12.6, 23.5, 8, 21.4]],
    [[9.4, 7, 13.8, 4.8, 18, 6.8, 17.4, 10.8, 13.4, 13], [13.4, 13, 17.6, 14.4, 18.6, 18.6, 14.8, 22.6, 9, 22.2]],
    [[7.8, 6.6, 13, 4.6, 18.2, 6.6, 18.4, 10.2, 12, 13.4], [12, 13.4, 18.6, 14.2, 21, 17.8, 18.6, 22, 13, 23.4, 7, 22.2]],
  ],
  [
    [[11.4, 5, 9.6, 10, 7.8, 15.4], [7.8, 15.4, 13.4, 15.2, 20.8, 14.6], [17, 6, 16.2, 14, 15.6, 23.8]],
    [[17, 4.6, 12, 10.6, 7.2, 16.6], [7.2, 16.6, 14, 16.4, 21.2, 16], [17, 4.6, 16.8, 14, 16.6, 24]],
    [[9.8, 5.6, 9, 10, 9.2, 13.8, 13, 14.2, 18.4, 13], [18.8, 5, 18, 13, 16.8, 23.6]],
  ],
  [
    [[18.8, 5, 15, 5, 10.8, 5.2], [10.8, 5.2, 10.4, 8.6, 9.8, 12], [9.8, 12, 14, 10.8, 18.4, 13, 19.4, 17.8, 16.2, 22.4, 11.2, 23.4, 7.8, 21.4]],
    [[19.6, 5.6, 15, 5.2, 11.6, 5.6], [11.6, 5.6, 10.8, 9, 10, 12.4], [10, 12.4, 15, 12, 18.6, 15, 18, 20, 13.6, 23, 8.4, 22]],
  ],
  [
    [[17.4, 4.6, 12.6, 8, 9.2, 14, 8.6, 19.4, 11.8, 23.3, 16.8, 22.6, 19, 18.6, 17, 14.8, 12.6, 15, 9.2, 18.4]],
    [[14, 4.4, 10.8, 10, 9.2, 16.4, 10.2, 21.6, 14, 23.4, 18, 20.8, 17.8, 16.4, 13.8, 14.8, 10, 17.4]],
  ],
  [
    [[7.8, 5.9, 13, 5.5, 20, 5.6], [20, 5.6, 16.6, 11.4, 13.4, 17.6, 11.8, 23.8]],
    [[8.2, 7.6, 8.6, 5.6, 14, 5.4, 19.6, 5.2], [19.6, 5.2, 16.8, 12, 14.6, 18, 13.8, 23.6]],
    [[8, 6, 14, 5.4, 19.8, 5.4], [19.8, 5.4, 16.2, 12, 13.2, 18, 11.8, 23.4], [10.8, 14.4, 14.6, 14, 19, 13.8]],
  ],
  [
    [[18.6, 7.6, 14.8, 4.6, 10.2, 6.2, 10, 10, 14.4, 13, 18.8, 16.8, 18.4, 21.4, 14, 23.5, 9.6, 21.4, 9.8, 17, 14.4, 13, 18.2, 10, 18.6, 7.4]],
    [[14.2, 12.8, 10, 10.4, 10.2, 6.2, 14.4, 4.6, 18.4, 6.6, 18.2, 10.6, 14.2, 12.8, 9.4, 15.6, 8.4, 19.8, 12, 23.2, 17, 22.8, 20, 19.4, 18.8, 15.4, 14.2, 12.8]],
  ],
  [
    [[18.4, 8.6, 15, 5, 10.4, 6.4, 9.2, 10.8, 12.4, 13.8, 16.8, 12.2, 18.6, 8.2], [18.6, 8.2, 18.4, 15, 17.2, 23.6]],
    [[18.2, 8, 14, 4.8, 9.6, 7.4, 10, 11.8, 14.4, 13, 18.2, 9.4], [18.3, 7.8, 18.8, 14.4, 16.6, 21, 11.4, 23.4]],
  ],
]

/** The 3 of the first picture. */
export const three = digits[3][0]

/** The strokes that turn that 3 into an 8. */
export const closing: Drawing = [[8.6, 7.6, 8.8, 10.8, 13.2, 13.2], [13.2, 13.2, 8.6, 16, 7.8, 21]]
export const letterA: Drawing = [[14, 4.6, 10.6, 13.4, 7, 23.6], [14, 4.6, 17.4, 13.4, 21.2, 23.6], [9.6, 16.8, 14, 16.4, 18.6, 16.6]]
export const cat: Drawing = [
  [7, 9.4, 6, 14.2, 7.6, 19.6, 14, 22.8, 20.4, 19.6, 22, 14.2, 21, 9.4], [7, 9.4, 7.3, 6.4, 7.8, 3.6], [7.8, 3.6, 9.8, 5.4, 11.4, 7.6], [11.4, 7.6, 14, 7.1, 16.6, 7.6], [16.6, 7.6, 18.2, 5.4, 20.2, 3.6], [20.2, 3.6, 20.7, 6.4, 21, 9.4],
  [10.8, 12.6, 10.8, 13.8], [17.2, 12.6, 17.2, 13.8], [12.6, 17.2, 14, 18, 15.4, 17.2], [2.4, 14.4, 5, 15], [2.6, 18.6, 5.6, 17.8], [25.6, 14.4, 23, 15], [25.4, 18.6, 22.4, 17.8],
]

/** Points along a smooth curve, close enough together for the pen. */
export function trace(stroke: Stroke, gap = 0.35): [number, number][] {
  const n = stroke.length / 2, at = (i: number) => { const k = Math.max(0, Math.min(n - 1, i)); return [stroke[k * 2], stroke[k * 2 + 1]] as const }, out: [number, number][] = [[stroke[0], stroke[1]]]
  for (let i = 0; i + 1 < n; i++) {
    const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), steps = Math.max(1, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / gap))
    for (let s = 1; s <= steps; s++) {
      const t = s / steps, on = (k: 0 | 1) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)
      out.push([on(0), on(1)])
    }
  }
  return out
}

/** One dab of the pen between two points. The darkest touch stays. */
export function ink(sheet: Float32Array, x0: number, y0: number, x1: number, y1: number, pen = 1.35) {
  const far = pen + 1, dx = x1 - x0, dy = y1 - y0, long = dx * dx + dy * dy
  for (let y = Math.max(0, Math.floor(Math.min(y0, y1) - far)); y <= Math.min(SIDE - 1, Math.ceil(Math.max(y0, y1) + far)); y++) for (let x = Math.max(0, Math.floor(Math.min(x0, x1) - far)); x <= Math.min(SIDE - 1, Math.ceil(Math.max(x0, x1) + far)); x++) {
    const px = x + 0.5 - x0, py = y + 0.5 - y0, t = long ? Math.max(0, Math.min(1, (px * dx + py * dy) / long)) : 0, away = Math.hypot(px - t * dx, py - t * dy), v = Math.max(0, Math.min(1, (pen + 0.55 - away) / 1.1)), i = y * SIDE + x
    if (v > sheet[i]) sheet[i] = v
  }
}

/** The whole drawing at once. */
export function sheetOf(drawing: Drawing, pen = 1.35, move?: (x: number, y: number) => readonly [number, number]) {
  const sheet = new Float32Array(SIDE * SIDE)
  for (const stroke of drawing) { let last: readonly [number, number] | null = null; for (const p of trace(stroke)) { const q = move ? move(p[0], p[1]) : p; ink(sheet, ...(last ?? q), ...q, pen); last = q } }
  return sheet
}

/** How a drawing travels in a link: 22 numbers of 36 cells each, ink or no ink. */
export function packSheet(sheet: Float32Array) { return Array.from({ length: 22 }, (_, k) => { let n = 0; for (let i = 35; i >= 0; i--) n = n * 2 + ((sheet[k * 36 + i] ?? 0) > 0.45 ? 1 : 0); return n }) }
/** The link only knows black and white; a little grey at the rim makes it look written again. */
export function openSheet(numbers: readonly number[]) {
  const on = new Float32Array(SIDE * SIDE); numbers.forEach((n, k) => { let v = n; for (let i = 0; i < 36; i++) { if (k * 36 + i < on.length) on[k * 36 + i] = v % 2; v = Math.floor(v / 2) } })
  return on.map((v, i) => { const x = i % SIDE; return v || Math.min(0.3, 0.12 * ((x > 0 ? on[i - 1] : 0) + (x < SIDE - 1 ? on[i + 1] : 0) + (on[i - SIDE] ?? 0) + (on[i + SIDE] ?? 0))) })
}

export function dice(seed: number) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }

/** The same digit in another hand: slanted, wider, shaky, thicker. */
export function scribble(digit: number, seed: number) {
  const r = dice(seed * 31 + digit * 1009), between = (a: number, b: number) => a + (b - a) * r(), forms = digits[digit], form = forms[Math.floor(r() * forms.length)]
  const turn = between(-0.16, 0.16), slant = between(-0.28, 0.16), wide = between(0.8, 1.14), high = between(0.86, 1.08), dx = between(-1.2, 1.2), dy = between(-0.8, 0.8), p1 = r() * 7, p2 = r() * 7, shake = between(0.2, 0.75), pen = between(0.95, 1.75)
  return sheetOf(form, pen, (x, y) => {
    const u = (x - 14 + shake * Math.sin(y * 0.42 + p1)) * wide + (14 - y) * -slant, v = (y - 14 + shake * Math.sin(x * 0.45 + p2)) * high
    return [14 + u * Math.cos(turn) - v * Math.sin(turn) + dx, 14 + u * Math.sin(turn) + v * Math.cos(turn) + dy]
  })
}
