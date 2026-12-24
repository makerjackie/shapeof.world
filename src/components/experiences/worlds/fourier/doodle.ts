/** A visitor's drawing: the circles it is made of, small enough to travel in a link. */
import { closeUp, takeApart, type Chain, type Point } from './circles'

const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
/** Five letters hold one circle: how often it turns (8 bits) and the two halves of its first position (11 bits each). */
const STEP = 800, MOST = 96
export const PIECES = 8, PIECE = 60
export type Doodle = { chain: Chain; code: string; back: boolean }

export function pack(chain: Chain, back: boolean): string {
  const rows = [{ k: 0, x: chain.x, y: chain.y }, ...chain.circles.filter(c => Math.abs(c.k) < 128 && (!back || c.k > 0)).filter(c => c.r > 0.0009).slice(0, MOST - 1).map(c => ({ k: c.k, x: c.r * Math.cos(c.a), y: c.r * Math.sin(c.a) }))]
  const half = (v: number) => Math.max(0, Math.min(2047, Math.round(v * STEP) + 1024))
  return rows.map(({ k, x, y }) => { const v = (k + 128) * 4194304 + half(x) * 2048 + half(y); return [24, 18, 12, 6, 0].map(b => ABC[Math.floor(v / 2 ** b) % 64]).join('') }).join('')
}
export function unpack(code: string, back: boolean): Doodle | null {
  if (code.length < 15 || code.length % 5 || code.length > PIECES * PIECE) return null
  const chain: Chain = { x: 0, y: 0, circles: [] }, seen = new Set<number>()
  for (let i = 0; i < code.length; i += 5) {
    let v = 0; for (const c of code.slice(i, i + 5)) { const n = ABC.indexOf(c); if (n < 0) return null; v = v * 64 + n }
    const k = Math.floor(v / 4194304) - 128, x = (Math.floor(v / 2048) % 2048 - 1024) / STEP, y = ((v % 2048) - 1024) / STEP; if (seen.has(k)) return null; seen.add(k)
    if (!k) { chain.x = x; chain.y = y; continue }
    const r = Math.hypot(x, y), a = Math.atan2(y, x); if (r < 0.0004) continue
    chain.circles.push({ k, r, a }); if (back) chain.circles.push({ k: -k, r, a })
  }
  chain.circles.sort((a, b) => b.r - a.r || Math.abs(a.k) - Math.abs(b.k))
  return chain.circles.length ? { chain, code, back } : null
}
/** From a finger's path to the circles a link can carry. */
export function doodle(stroke: readonly Point[]): Doodle | null { const line = closeUp(stroke); return line && unpack(pack(takeApart(line.points), line.back), line.back) }

/** A cat in one line, for anyone who does not know what to draw. */
export const CAT: readonly Point[] = smooth([
  [-0.02, 0.45], [0.075, 0.455], [0.175, 0.6, 1], [0.215, 0.41], [0.205, 0.27], [0.125, 0.165], [0.2, 0.02], [0.275, -0.17], [0.29, -0.36], [0.262, -0.51, 1], [0.4, -0.535], [0.58, -0.47], [0.675, -0.3], [0.65, -0.11], [0.55, -0.03], [0.505, -0.1], [0.565, -0.18],
  [0.56, -0.31], [0.47, -0.42], [0.33, -0.455, 1], [0.24, -0.59], [0.06, -0.61], [0.045, -0.5], [0.04, -0.36, 1], [0.0, -0.5], [-0.015, -0.61], [-0.2, -0.6], [-0.262, -0.53], [-0.215, -0.47, 1], [-0.265, -0.33], [-0.245, -0.13], [-0.185, 0.05], [-0.145, 0.165], [-0.235, 0.27], [-0.25, 0.41], [-0.215, 0.6, 1], [-0.115, 0.455], [-0.021, 0.45],
])
function smooth(p: readonly (readonly [number, number, number?])[]): Point[] {
  const out: Point[] = []
  for (let i = 0; i < p.length - 1; i++) {
    const b = p[i], c = p[i + 1], a = i && !b[2] ? p[i - 1] : b, d = i + 2 < p.length && !c[2] ? p[i + 2] : c
    for (let j = 0; j < 14; j++) { const t = j / 14, f = (q: 0 | 1) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t); out.push([f(0), f(1)]) }
  }
  return out
}
