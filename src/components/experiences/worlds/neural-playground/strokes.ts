/** What a finger leaves on a board, and how it fits into a link. No page, no graphics except one plain 2D canvas. */
export type Stroke = { colour: number; size: number; points: [number, number][] }
/** Across is 1.2 times the height; both are measured in heights of the board. */
export const BOARD = 1.2
export const COLOURS = ['#f7f1e3', '#1c2431', '#e5484d', '#f28c28', '#ffd23f', '#3aa76d', '#2f7fd8', '#8e5bd0'] as const
/** Width of the brush in heights of the board. */
export const BRUSHES = [0.035, 0.085, 0.2] as const

const SIGNS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', PIECE = 60
/** At most this many pieces of 60 signs go into a link. */
export const PIECES = 8
/** Leaves out points that a straight line passes close by anyway. */
export function thin(p: [number, number][], near: number): [number, number][] {
  if (p.length < 3) return p
  const [ax, ay] = p[0], [bx, by] = p[p.length - 1], l = Math.hypot(bx - ax, by - ay); let far = 0, at = 0
  for (let i = 1; i < p.length - 1; i++) { const d = l < 1e-6 ? Math.hypot(p[i][0] - ax, p[i][1] - ay) : Math.abs((bx - ax) * (p[i][1] - ay) - (by - ay) * (p[i][0] - ax)) / l; if (d > far) { far = d; at = i } }
  return far <= near ? [p[0], p[p.length - 1]] : [...thin(p.slice(0, at + 1), near).slice(0, -1), ...thin(p.slice(at), near)]
}
const grid = (v: number, most: number) => SIGNS[Math.max(0, Math.min(63, Math.round((v / most) * 63)))]
/** One sign for colour and brush, one for the number of points, two for every point. */
export function pack(strokes: readonly Stroke[], wide = BOARD): string[] {
  let near = 0.006, all = ''
  for (let k = 0; k < 14; k++, near *= 1.4) {
    all = ''; for (const s of strokes) { const p = thin(s.points, near); for (let i = 0; i < p.length; i += 62) { const part = p.slice(Math.max(0, i - 1), i + 62); all += SIGNS[s.colour + 8 * s.size] + SIGNS[part.length] + part.map(([x, y]) => grid(x, wide) + grid(y, 1)).join('') } }
    if (all.length <= PIECE * PIECES) break
  }
  // Too much for a link even so: the last strokes stay out.
  if (all.length > PIECE * PIECES) return pack(strokes.slice(0, Math.floor(strokes.length * 0.8)), wide)
  return Array.from({ length: Math.ceil(all.length / PIECE) }, (_, i) => all.slice(i * PIECE, (i + 1) * PIECE))
}
export function unpack(all: string, wide = BOARD): Stroke[] {
  const out: Stroke[] = [], v = (i: number) => SIGNS.indexOf(all[i]); let i = 0
  while (i + 3 < all.length) {
    const head = v(i), n = v(i + 1); if (head < 0 || head >= 24 || n < 1 || i + 2 + 2 * n > all.length) break
    out.push({ colour: head % 8, size: head >> 3, points: Array.from({ length: n }, (_, k) => [(v(i + 2 + 2 * k) / 63) * wide, v(i + 3 + 2 * k) / 63]) }); i += 2 + 2 * n
  }
  return out
}
/** Draws one stroke as a soft line through its points. */
export function draw(g: CanvasRenderingContext2D, s: Stroke, colour: string = COLOURS[s.colour]) {
  const k = g.canvas.height, p = s.points; if (!p.length) return
  g.strokeStyle = g.fillStyle = colour; g.lineWidth = BRUSHES[s.size] * k; g.lineCap = g.lineJoin = 'round'; g.beginPath()
  if (p.length === 1) { g.arc(p[0][0] * k, p[0][1] * k, g.lineWidth / 2, 0, 7); g.fill(); return }
  g.moveTo(p[0][0] * k, p[0][1] * k); for (let i = 1; i < p.length - 1; i++) g.quadraticCurveTo(p[i][0] * k, p[i][1] * k, ((p[i][0] + p[i + 1][0]) / 2) * k, ((p[i][1] + p[i + 1][1]) / 2) * k)
  g.lineTo(p[p.length - 1][0] * k, p[p.length - 1][1] * k); g.stroke()
}

const line = (colour: number, size: number, ...points: [number, number][]): Stroke => ({ colour, size, points })
/** Something to begin with: a fish. */
export const SEA = 6
export const FISH: Stroke[] = [
  line(1, 1, [0, 0.99], [0.4, 0.97], [0.8, 0.99], [1.2, 0.96]),
  line(5, 1, [0.1, 1], [0.13, 0.86], [0.08, 0.74], [0.13, 0.62]), line(5, 1, [0.23, 1], [0.21, 0.9], [0.26, 0.8]), line(5, 1, [1.1, 1], [1.07, 0.87], [1.12, 0.77], [1.08, 0.68]),
  line(3, 1, [0.36, 0.47], [0.22, 0.33], [0.2, 0.47], [0.22, 0.62], [0.36, 0.5]), line(3, 1, [0.27, 0.42], [0.27, 0.54]),
  line(3, 2, [0.46, 0.47], [0.62, 0.41], [0.8, 0.45]), line(3, 2, [0.46, 0.5], [0.62, 0.57], [0.8, 0.51]), line(3, 1, [0.55, 0.32], [0.66, 0.24], [0.72, 0.34]),
  line(0, 1, [0.56, 0.35], [0.59, 0.49], [0.56, 0.64]), line(4, 0, [0.68, 0.6], [0.64, 0.69], [0.73, 0.64]),
  line(0, 1, [0.79, 0.43]), line(1, 0, [0.8, 0.43]), line(2, 0, [0.86, 0.55], [0.82, 0.57]),
  line(0, 0, [0.98, 0.36]), line(0, 0, [1.03, 0.24]), line(0, 0, [0.99, 0.13]),
]
