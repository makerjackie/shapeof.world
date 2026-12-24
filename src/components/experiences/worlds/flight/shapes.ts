/**
 * Slices through things that meet the air. x runs from the front edge (0) to the back edge (1), y is up, all in chords.
 * A slice is a closed line around the shape: over the top from the back edge to the front, and back along the bottom.
 */
export type Line = [x: number, y: number][]
export type ShapeId = 'wing' | 'plate' | 'upside' | 'bird' | 'own' | 'hand'

const N = 72
/** Points crowd together at the round front edge. */
const stations = Array.from({ length: N + 1 }, (_, k) => (1 - Math.cos((Math.PI * k) / N)) / 2)
const around = (top: (x: number) => number, bottom: (x: number) => number): Line => [...stations.map(x => [x, top(x)] as [number, number]).reverse(), ...stations.slice(1).map(x => [x, bottom(x)] as [number, number])]

/** NACA four-digit sections, Abbott, von Doenhoff & Stivers, NACA Report 824 (1945). The last number closes the back edge. */
export function naca(camber: number, at: number, thick: number): Line {
  const half = (x: number) => 5 * thick * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4)
  const mean = (x: number) => (at ? (x < at ? (camber / at ** 2) * (2 * at * x - x * x) : (camber / (1 - at) ** 2) * (1 - 2 * at + 2 * at * x - x * x)) : 0)
  return around(x => mean(x) + half(x), x => mean(x) - half(x))
}
/** A herring gull's wing near the body: Liu, Kuykendoll, Rhew & Jones, Avian Wing Geometry and Kinematics, AIAA Journal 44 (2006). */
export function gull(): Line {
  const span = 0.3, camber = 0.14 / (1 + 1.333 * span ** 1.4), thick = 0.1 / (1 + 3.546 * span ** 1.4), S = [3.8735, -0.807, 0.771], A = [-15.246, 26.482, -18.975, 4.6232]
  const mean = (x: number) => camber * x * (1 - x) * S.reduce((s, v, n) => s + v * (2 * x - 1) ** n, 0)
  const half = (x: number) => thick * A.reduce((s, v, n) => s + v * (x ** (n + 2) - Math.sqrt(x)), 0)
  // Feathers behind the arm are thinner than the grid can hold, so the tail keeps a little thickness.
  const floor = (x: number) => 0.011 * Math.sqrt(Math.min(1, x * 12)) * Math.sqrt(Math.max(0, Math.min(1, (1 - x) * 40)))
  return around(x => mean(x) + Math.max(half(x), floor(x)), x => mean(x) - Math.max(half(x), floor(x)))
}
const plate = (thick: number): Line => { const half = (x: number) => (thick / 2) * Math.sqrt(Math.max(0, Math.min(1, x / (thick / 2), (1 - x) / (thick / 2)))); return around(half, x => -half(x)) }
/** A flat hand, seen from the finger tips: thumb side first, slightly cupped. */
const hand = (): Line => { const half = (x: number) => 0.115 * (Math.sqrt(Math.max(0, 1 - (2 * x - 1) ** 2)) * (1.1 - 0.35 * x)), mean = (x: number) => 0.09 * 4 * x * (1 - x) * (1 - 0.3 * x); return around(x => mean(x) + half(x), x => mean(x) - half(x)) }

/** Where a shape of one's own can be pulled, and how far. */
export const KNOTS = [0.03, 0.12, 0.26, 0.42, 0.6, 0.8] as const
export const REACH = 0.3
export type Own = { top: number[]; bottom: number[] }
/** Starts out as a piece of clay the size of a wing. */
export const CLAY: Own = { top: [0.045, 0.085, 0.11, 0.105, 0.08, 0.045], bottom: [-0.03, -0.04, -0.035, -0.025, -0.015, -0.008] }
/** A smooth curve through the knots, with no overshoot (Fritsch and Carlson). */
function curve(xs: number[], ys: number[]) {
  const n = xs.length, d = xs.slice(1).map((x, k) => (ys[k + 1] - ys[k]) / (x - xs[k])), m = xs.map((_, k) => (k === 0 ? d[0] : k === n - 1 ? d[n - 2] : d[k - 1] * d[k] <= 0 ? 0 : (2 * d[k - 1] * d[k]) / (d[k - 1] + d[k])))
  return (x: number) => { let k = 0; while (k < n - 2 && x > xs[k + 1]) k++; const h = xs[k + 1] - xs[k], t = (x - xs[k]) / h, t2 = t * t, t3 = t2 * t; return ys[k] * (2 * t3 - 3 * t2 + 1) + h * m[k] * (t3 - 2 * t2 + t) + ys[k + 1] * (3 * t2 - 2 * t3) + h * m[k + 1] * (t3 - t2) }
}
export function own(shape: Own): Line {
  // Measured along the square root of x, which makes the front edge round.
  const xs = [0, ...KNOTS.map(Math.sqrt), 1], top = curve(xs, [0, ...shape.top, 0]), bottom = curve(xs, [0, ...shape.bottom, 0]), least = (x: number) => 0.008 * Math.min(1, x * 20, (1 - x) * 20)
  return around(x => { const a = top(Math.sqrt(x)), b = bottom(Math.sqrt(x)); return Math.max(a, (a + b) / 2 + least(x)) }, x => { const a = top(Math.sqrt(x)), b = bottom(Math.sqrt(x)); return Math.min(b, (a + b) / 2 - least(x)) })
}
/** Pulls the surface to y at x; the neighbours come along a little. The two sides never cross. */
export function pinch(shape: Own, side: 'top' | 'bottom', x: number, y: number): Own {
  const next = { top: [...shape.top], bottom: [...shape.bottom] }, mine = next[side], held = (v: number) => Math.max(-REACH, Math.min(REACH, v))
  let near = 0; KNOTS.forEach((k, i) => { if (Math.abs(k - x) < Math.abs(KNOTS[near] - x)) near = i })
  const by = held(y) - mine[near]
  mine.forEach((_, i) => { mine[i] = held(mine[i] + by * (i === near ? 1 : Math.abs(i - near) === 1 ? 0.35 : 0)) })
  KNOTS.forEach((_, i) => { if (next.top[i] - next.bottom[i] < 0.018) { if (side === 'top') { next.bottom[i] = held(next.top[i] - 0.018); next.top[i] = Math.max(next.top[i], next.bottom[i] + 0.018) } else { next.top[i] = held(next.bottom[i] + 0.018); next.bottom[i] = Math.min(next.bottom[i], next.top[i] - 0.018) } } })
  return next
}
/** Twelve letters for a link. */
const LETTERS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxy'
export const OWN_CODE = /^[0-9A-Za-y]{12}$/
export const encodeOwn = ({ top, bottom }: Own) => [...top, ...bottom].map(v => LETTERS[Math.round(((v + REACH) / (2 * REACH)) * 60)]).join('')
export function decodeOwn(code: string): Own { const v = [...code].map(c => (LETTERS.indexOf(c) / 60) * 2 * REACH - REACH); return { top: v.slice(0, 6), bottom: v.slice(6) } }

export function lineOf(id: ShapeId, mine: Own = CLAY): Line {
  if (id === 'wing') return naca(0.04, 0.4, 0.12)
  if (id === 'upside') return naca(0.04, 0.4, 0.12).map(([x, y]) => [x, -y] as [number, number]).reverse()
  if (id === 'plate') return plate(0.03)
  if (id === 'bird') return gull()
  return id === 'hand' ? hand() : own(mine)
}

/** The distance map covers this much around the slice, in chords. */
export const MAP = { left: -0.3, bottom: -0.4, width: 1.6, height: 0.8, w: 320, h: 160 } as const
/** Distance to the outline for every point of the map; negative inside. */
export function distances(line: Line, w: number = MAP.w, h: number = MAP.h, into = new Float32Array(w * h)) {
  const n = line.length
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = MAP.left + ((i + 0.5) / w) * MAP.width, y = MAP.bottom + ((j + 0.5) / h) * MAP.height
    let best = 1e9, inside = false
    for (let k = 0, p = n - 1; k < n; p = k++) {
      const [ax, ay] = line[p], [bx, by] = line[k], ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay, e2 = ex * ex + ey * ey, t = e2 ? Math.max(0, Math.min(1, (wx * ex + wy * ey) / e2)) : 0, dx = wx - ex * t, dy = wy - ey * t, d = dx * dx + dy * dy
      if (d < best) best = d
      if (ay > y !== by > y && x < (ex * (y - ay)) / ey + ax) inside = !inside
    }
    into[j * w + i] = Math.sqrt(best) * (inside ? -1 : 1)
  }
  return into
}
