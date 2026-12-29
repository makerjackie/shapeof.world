/** One red cell's way round: heart, lungs, heart, body. The heart part follows the model; lungs and body are drawn as a sketch. */
import * as T from 'three'
import type { Heart } from './load'
import { speedAt, type Pose, type Route } from './model'
import { moveRoot, rootsBetween, type Bed, type Roots } from './vessels'

export const PLACES = ['ra', 'rv', 'pulm', 'lungs', 'la', 'lv', 'aorta', 'body'] as const
export type Place = (typeof PLACES)[number]
/** Four stops of the guided route. Dragging or playing freely can visit any of the eight locations. */
export const LEGS = ['ra', 'lungs', 'la', 'body'] as const
export type Leg = typeof LEGS[number]
export function legAt(place: Place): Leg {
  if (place === 'rv' || place === 'pulm') return 'ra'
  if (place === 'lv' || place === 'aorta') return 'la'
  return place
}

export type Circuit = { length: number; starts: Record<Place, number>; lungs: T.CatmullRomCurve3; body: T.CatmullRomCurve3; heart: Heart; roots: Record<Bed, Roots> }
const LUNG_LENGTH = 190, BODY_LENGTH = 380
const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
const end = (h: Heart, name: string, last: boolean) => { const p = h.routes[name].p, i = last ? p.length - 3 : 0; return v(p[i], p[i + 1], p[i + 2]) }
export function makeCircuit(heart: Heart): Circuit {
  const r = heart.routes.right_lower, l = heart.routes.left_b
  const lungs = new T.CatmullRomCurve3([end(heart, 'right_lower', true), v(-84, 32, -38), v(-108, 34, -26), v(-118, 18, -16), v(-104, 8, -14), v(-82, 22, -17), v(-66, 31, -17), v(-58, 31, -19), end(heart, 'left_b', false)])
  const body = new T.CatmullRomCurve3([end(heart, 'left_b', true), v(6.1, 47, -66), v(6.6, 20, -65), v(6, -40, -58), v(8, -84, -44), v(4, -128, -30), v(-16, -158, -22), v(-36, -132, -16), v(-37, -90, -12), end(heart, 'right_lower', false)])
  const s = LUNG_LENGTH + r.length, starts: Circuit['starts'] = { ra: 0, rv: r.inlet, pulm: r.outlet, lungs: r.length, la: s, lv: s + l.inlet, aorta: s + l.outlet, body: s + l.length }
  const roots = { lungs: rootsBetween(r, l), body: rootsBetween(l, r) }
  return { length: starts.body + BODY_LENGTH, starts, lungs, body, heart, roots }
}
export function placeAt(c: Circuit, at: number): Place { let p: Place = 'ra'; for (const k of PLACES) if (at >= c.starts[k]) p = k; return p }
export const wrap = (c: Circuit, at: number) => ((at % c.length) + c.length) % c.length
/** The last tick stands just before the return to the atrium. Keep all
 * other saved fractions exact, including across repeated re-sharing. */
export function restoreTrip(c: Pick<Circuit, 'length'>, share: number) {
  return Math.min(share, .9999) * c.length
}

/** Stop with the cell still in the picture, after it has gained or given up oxygen. */
export function endOfLeg(c: Pick<Circuit, 'starts' | 'length'>, leg: Leg): number {
  switch (leg) {
    case 'ra': return c.starts.lungs - 10
    case 'lungs': return c.starts.lungs + LUNG_LENGTH * .78
    case 'la': return c.starts.body - 1
    case 'body': return c.starts.body + BODY_LENGTH * .83
  }
}

/** Point `at` millimetres along a route, moved with the walls. Writes into `out`; returns the channel's half width there. */
export function pointOn(route: Route, at: number, pose: Pose, out: T.Vector3): number {
  let lo = 0, hi = route.at.length - 1
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (route.at[mid] <= at) lo = mid; else hi = mid }
  const f = T.MathUtils.clamp((at - route.at[lo]) / Math.max(1e-6, route.at[hi] - route.at[lo]), 0, 1), get = (c: number) => {
    const a = lo * 3 + c, b = hi * 3 + c
    return route.p[a] * (1 - f) + route.p[b] * f + (route.s[a] * (1 - f) + route.s[b] * f) * pose.squeeze + (route.k[a] * (1 - f) + route.k[b] * f) * pose.kick
  }
  out.set(get(0), get(1), get(2)); return route.r[lo] * (1 - f) + route.r[hi] * f
}

/** Where the cell is, in the moving heart. */
export function locate(c: Circuit, at: number, pose: Pose, out: T.Vector3): T.Vector3 {
  const { starts, heart } = c
  if (at < starts.lungs) pointOn(heart.routes.right_lower, at, pose, out)
  else if (at < starts.la) {
    const t = (at - starts.lungs) / LUNG_LENGTH
    moveRoot(c.lungs.getPointAt(t, out), c.roots.lungs, t, pose)
  } else if (at < starts.body) pointOn(heart.routes.left_b, at - starts.la, pose, out)
  else {
    const t = Math.min(1, (at - starts.body) / BODY_LENGTH)
    moveRoot(c.body.getPointAt(t, out), c.roots.body, t, pose)
  }
  return out
}
/** The aorta comes down behind the heart for this long. The cell shows through the wall there, as if it were still inside. */
const BEHIND_HEART = 95
/** Millimetres per millisecond. In the sketched parts it is steady: quick down the aorta, slow in the small vessels. */
export function paceAt(c: Circuit, at: number, pose: Pose): number {
  const { starts, heart } = c
  if (at < starts.lungs) return speedAt(at, heart.routes.right_lower, pose)
  if (at < starts.la) return .075
  if (at < starts.body) return speedAt(at - starts.la, heart.routes.left_b, pose)
  return at < starts.body + BEHIND_HEART ? .4 : .12
}
/** 0 carries little oxygen, 1 fully loaded. */
export function oxygenAt(c: Circuit, at: number): number {
  const { starts } = c
  return T.MathUtils.smoothstep(at, starts.lungs + 60, starts.lungs + 125) * (1 - T.MathUtils.smoothstep(at, starts.body + 200, starts.body + 280))
}
