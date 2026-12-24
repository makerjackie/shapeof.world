/**
 * The house as the waves see it: one upright slice through the rooms, at the depth where the router stands.
 * x runs to the right and z upwards, in metres. The same numbers as in the model of the house.
 */
import facts from './facts.json'
import { C, medium, type Matter } from './physics'

export type Rect = readonly [x0: number, x1: number, z0: number, z1: number]
export type Shape = { matter: Matter; rect?: Rect; /** Or a sloping layer: from where to where at every x. */ layer?: { x0: number; x1: number; from: (x: number) => number; to: (x: number) => number }; /** How much of the depth it fills. */ part?: number }
const r = (matter: Matter, x0: number, x1: number, z0: number, z1: number, part = 1): Shape => ({ matter, rect: [x0, x1, z0, z1], part })
const SLOPE = 2.42 / 5.25, ridge = (x: number, h: number) => 7.72 - Math.abs(x - 4.8) * SLOPE + h * Math.hypot(1, SLOPE), roof = (a: number, b: number) => ({ x0: -0.45, x1: 10.05, from: (x: number) => ridge(x, a), to: (x: number) => ridge(x, b) })
const [ox0, ox1, , , oz0, oz1] = facts.oven.box

/** Everything that stays where it is. */
export const HOUSE: readonly Shape[] = [
  r('concrete', 0, 9.6, -0.28, 0), r('concrete', 0, 0.2, 0, 1), r('concrete', 0, 0.2, 2.05, 5.42), r('concrete', 9.4, 9.6, 0, 3.72), r('concrete', 9.4, 9.6, 4.75, 5.42), r('concrete', 0.2, 9.4, 2.6, 2.75), r('concrete', 0.2, 9.4, 5.3, 5.42),
  r('glass', 0.08, 0.084, 1, 2.05), r('glass', 0.11, 0.114, 1, 2.05), r('glass', 9.48, 9.484, 3.72, 4.75), r('glass', 9.51, 9.514, 3.72, 4.75),
  r('brick', 3, 3.12, 2.08, 2.6), r('brick', 2.5, 2.62, 2.75, 5.3), r('concrete', 5.7, 5.9, 2.75, 5.3),
  { matter: 'wood', layer: roof(0.1, 0.125) }, { matter: 'tile', layer: roof(0.125, 0.17) }, r('brick', 7.35, 7.85, 6.2, 8),
  // kitchen
  r('wood', 0.22, 2.12, 0.86, 0.9), r('metal', 2.24, 2.94, 0.06, 1.8), r('metal', 0.38, 0.56, 0.91, 1.02), r('flesh', 1.86, 2.12, 0.05, 1.72, 0.6),
  // living room
  r('wood', 3.52, 4.82, 0.72, 0.74), r('wood', 3.52, 3.54, 0.16, 0.72), r('wood', 4.8, 4.82, 0.16, 0.72), r('wood', 5.2, 7.3, 0.1, 0.3, 0.3), r('flesh', 5.74, 6.08, 0.5, 1.26, 0.8), r('flesh', 4.94, 5.16, 0.05, 0.36, 0.5), r('water', 8.94, 9.12, 0.05, 0.26, 0.5), r('metal', 9.35, 9.4, 0.02, 2.1, 1),
  // upstairs
  r('water', 0.9, 2.34, 3.18, 3.36), r('water', 0.3, 0.54, 4.4, 4.78), r('metal', 0.29, 0.3, 4.38, 4.8), r('flesh', 3.35, 4.3, 3.26, 3.46, 0.7), r('metal', 5.02, 5.42, 3.6, 3.62, 0.5), r('wood', 6.2, 8, 2.86, 3.05, 0.4), r('wood', 8.5, 8.52, 2.77, 4.97), r('wood', 9.34, 9.36, 2.77, 4.97), r('metal', 9.02, 9.3, 2.79, 3.09),
  // attic
  r('water', 7.57, 7.93, 5.46, 5.88), r('metal', 7.55, 7.57, 5.44, 5.99), r('metal', 7.93, 7.95, 5.44, 5.99), r('wood', 4.02, 4.48, 5.44, 5.46), r('metal', 6.65, 7.25, 5.5, 5.52, 0.5),
]

/** Radio waves three metres long take no notice of a table or a fridge. */
export const WALLS = HOUSE.filter(s => s.matter === 'concrete' || s.matter === 'brick' || s.matter === 'tile')
/** What can be carried around: the router and three things to put in its way. */
export type Things = { router: readonly [number, number]; door: boolean; mirror: number | null; tank: number; /** Router shut in the metal box by the door. */ boxed: boolean }
export const HOME_SPOT = [facts.spots.router[0], facts.spots.router[2] + 0.15] as const, BOX_SPOT = [(facts.cabinet[0] + facts.cabinet[1]) / 2, (facts.cabinet[4] + facts.cabinet[5]) / 2] as const, TANK_SPOT = facts.spots.tank[0]
export const START: Things = { router: HOME_SPOT, door: false, mirror: null, tank: TANK_SPOT, boxed: false }
/** The router stands on the fish tank, not in it. */
export const dry = ([x, z]: readonly [number, number], tank: number): [number, number] => [x, Math.abs(x - tank) < 0.42 && z < 1.17 ? 1.17 : z]
/** Up to ten rectangles that may change from one moment to the next. */
export function movable(t: Things, ovenShut = true): Shape[] {
  const [x0, x1, , , z0, z1] = facts.cabinet, out: Shape[] = [r('water', t.tank - 0.33, t.tank + 0.33, 0.75, 1.07)]
  if (ovenShut) out.push(r('metal', ox0, ox1, oz0, oz1))
  if (t.door) out.push(r('wood', 3.128, 3.165, 0.03, 2.05))
  if (t.mirror !== null) out.push(r('metal', t.mirror - 0.014, t.mirror + 0.014, 0.1, 1.74))
  // The cables come in through a gap at the bottom, 3.5 centimetres wide.
  if (t.boxed) out.push(r('metal', x0, x0 + 0.03, z0, z1), r('metal', x1 - 0.03, x1, z0, z1), r('metal', x0, x1, z1 - 0.03, z1), r('metal', x0 + 0.065, x1, z0, z0 + 0.03))
  return out
}

/** For the solver: how fast the wave runs (against empty space, squared) and how much it loses per step. Negative speed marks metal. */
const EPS0 = 8.8541878128e-12
type C2 = readonly [number, number]
const cosine = ([a, b]: C2): C2 => [Math.cos(a) * Math.cosh(b), -Math.sin(a) * Math.sinh(b)]
/**
 * Inside concrete a 5 GHz wave is only three or four cells long, and a plain grid would swallow too much of it. So each
 * material gets the pair of numbers with which this very grid carries the wave at its true length and true loss.
 */
export function tuned(matter: Matter, hz: number, courant: number, dx: number): { epsilon: number; sigma: number } {
  const w = 2 * Math.PI * hz, dt = courant * dx / C, m = medium(matter, hz)
  // Inside water and flesh the wave is too short for the grid. This stand-in turns back and swallows the same share.
  if (matter === 'water' || matter === 'flesh') return { epsilon: 9, sigma: 40 * w * EPS0 }
  const re = m.epsilon, im = -m.sigma / (w * EPS0), size = Math.hypot(re, im), n: C2 = [Math.sqrt((size + re) / 2), -Math.sqrt(Math.max(0, (size - re) / 2))], kh: C2 = [w / C * dx * n[0], w / C * dx * n[1]]
  const c1 = cosine(kh), c2 = cosine([2 * kh[0], 2 * kh[1]]), S: C2 = [(32 * c1[0] - 2 * c2[0] - 30) / 12, (32 * c1[1] - 2 * c2[1]) / 12], kappa = (2 * Math.cos(w * dt) - 2) / S[0], loss = Math.abs(kappa * S[1] / (2 * Math.sin(w * dt))), epsilon = courant * courant / kappa
  return { epsilon, sigma: loss * epsilon * 2 * EPS0 / dt }
}
/** Draws the standing shapes into a grid of (epsilon, sigma), averaging where a cell is only partly covered. */
export function rasterise(shapes: readonly Shape[], hz: number, x0: number, z0: number, dx: number, w: number, h: number, courant: number) {
  const air = tuned('air', hz, courant, dx).epsilon, eps = new Float32Array(w * h).fill(air), sig = new Float32Array(w * h), put = (i: number, cover: number, s: Shape, m: { epsilon: number; sigma: number }) => {
    if (s.matter === 'metal') { if (cover * (s.part ?? 1) > 0.32) sig[i] = -1; return }
    if (sig[i] < 0) return
    const c = cover * (s.part ?? 1); eps[i] += (m.epsilon - air) * c; sig[i] += m.sigma * c
  }
  for (const s of shapes) {
    const m = tuned(s.matter === 'metal' ? 'air' : s.matter, hz, courant, dx), o = s.layer
    if (o) { // Three samples across every column, exact upwards.
      for (let i = Math.max(0, Math.floor((o.x0 - x0) / dx)); i <= Math.min(w - 1, Math.floor((o.x1 - x0) / dx)); i++) {
        const spans = [1, 3, 5].map(k => x0 + (i + k / 6) * dx).filter(x => x >= o.x0 && x <= o.x1).map(x => [o.from(x), o.to(x)] as const); if (!spans.length) continue
        for (let j = Math.max(0, Math.floor((Math.min(...spans.map(q => q[0])) - z0) / dx)); j <= Math.min(h - 1, Math.floor((Math.max(...spans.map(q => q[1])) - z0) / dx)); j++) { const z = z0 + j * dx; let cover = 0; for (const [a, b] of spans) cover += Math.max(0, Math.min(b, z + dx) - Math.max(a, z)) / (3 * dx); if (cover > 0) put(j * w + i, cover, s, m) }
      }
      continue
    }
    const b = s.rect!
    // Metal thinner than a cell still has to stop the wave.
    const thick = s.matter === 'metal' ? Math.max(0, dx * 1.05 - (b[1] - b[0])) / 2 : 0, tall = s.matter === 'metal' ? Math.max(0, dx * 1.05 - (b[3] - b[2])) / 2 : 0, a0 = b[0] - thick, a1 = b[1] + thick, c0 = b[2] - tall, c1 = b[3] + tall
    for (let j = Math.max(0, Math.floor((c0 - z0) / dx)); j <= Math.min(h - 1, Math.floor((c1 - z0) / dx)); j++) for (let i = Math.max(0, Math.floor((a0 - x0) / dx)); i <= Math.min(w - 1, Math.floor((a1 - x0) / dx)); i++) {
      const x = x0 + i * dx, z = z0 + j * dx, cover = Math.max(0, Math.min(a1, x + dx) - Math.max(a0, x)) * Math.max(0, Math.min(c1, z + dx) - Math.max(c0, z)) / (dx * dx)
      if (cover > 0) put(j * w + i, cover, s, m)
    }
  }
  return { eps, sig }
}
export const EPSILON0 = EPS0
