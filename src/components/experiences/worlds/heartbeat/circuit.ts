/** One red cell's way round: heart, lungs, heart, body. The heart part follows the model; lungs and body are drawn as a sketch. */
import * as T from 'three'
import { pointOn } from './Heart'
import type { Heart } from './load'
import { speedAt, type Pose } from './model'

export const PLACES = ['ra', 'rv', 'pulm', 'lungs', 'la', 'lv', 'aorta', 'body'] as const
export type Place = (typeof PLACES)[number]
export type Circuit = { length: number; starts: Record<Place, number>; lungs: T.CatmullRomCurve3; body: T.CatmullRomCurve3; heart: Heart }
const LUNG_LENGTH = 190, BODY_LENGTH = 380
const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
const end = (h: Heart, name: string, last: boolean) => { const p = h.routes[name].p, i = last ? p.length - 3 : 0; return v(p[i], p[i + 1], p[i + 2]) }
export function makeCircuit(heart: Heart): Circuit {
  const r = heart.routes.right_lower, l = heart.routes.left_b
  const lungs = new T.CatmullRomCurve3([end(heart, 'right_lower', true), v(-84, 32, -38), v(-108, 34, -26), v(-118, 18, -16), v(-104, 8, -14), v(-80, 18, -18), end(heart, 'left_b', false)])
  const body = new T.CatmullRomCurve3([end(heart, 'left_b', true), v(5, 20, -64), v(6, -40, -58), v(8, -84, -44), v(4, -128, -30), v(-16, -158, -22), v(-36, -132, -16), v(-37, -90, -12), end(heart, 'right_lower', false)])
  const s = LUNG_LENGTH + r.length, starts: Circuit['starts'] = { ra: 0, rv: r.inlet, pulm: r.outlet, lungs: r.length, la: s, lv: s + l.inlet, aorta: s + l.outlet, body: s + l.length }
  return { length: starts.body + BODY_LENGTH, starts, lungs, body, heart }
}
export function placeAt(c: Circuit, at: number): Place { let p: Place = 'ra'; for (const k of PLACES) if (at >= c.starts[k]) p = k; return p }
export const wrap = (c: Circuit, at: number) => ((at % c.length) + c.length) % c.length
/** Where the cell is, in the moving heart. */
export function locate(c: Circuit, at: number, pose: Pose, out: T.Vector3): T.Vector3 {
  const { starts, heart } = c
  if (at < starts.lungs) pointOn(heart.routes.right_lower, at, pose, out)
  else if (at < starts.la) c.lungs.getPointAt((at - starts.lungs) / LUNG_LENGTH, out)
  else if (at < starts.body) pointOn(heart.routes.left_b, at - starts.la, pose, out)
  else c.body.getPointAt(Math.min(1, (at - starts.body) / BODY_LENGTH), out)
  return out
}
/** Millimetres per millisecond. In the sketched parts it is simply steady. */
export function paceAt(c: Circuit, at: number, pose: Pose): number {
  const { starts, heart } = c
  if (at < starts.lungs) return speedAt(at, heart.routes.right_lower, pose)
  if (at < starts.la) return .075
  if (at < starts.body) return speedAt(at - starts.la, heart.routes.left_b, pose)
  return .12
}
/** 0 carries little oxygen, 1 fully loaded. */
export function oxygenAt(c: Circuit, at: number): number {
  const { starts } = c
  return T.MathUtils.smoothstep(at, starts.lungs + 60, starts.lungs + 125) * (1 - T.MathUtils.smoothstep(at, starts.body + 200, starts.body + 280))
}
/** Fine vessels between an artery and a vein: many strands that fan out and gather again. */
export function strands(curve: T.CatmullRomCurve3, from: number, to: number, count: number, spread: number): T.CatmullRomCurve3[] {
  const rand = (n: number) => { const x = Math.sin(n * 91.7 + from * 17) * 43758.5453; return x - Math.floor(x) }
  return Array.from({ length: count }, (_, i) => {
    const a = i * 2.39996, r = Math.sqrt((i + .5) / count) * spread, pts: T.Vector3[] = []
    for (let k = 0; k <= 8; k++) { const f = k / 8, bulge = Math.sin(f * Math.PI) ** .8, p = curve.getPointAt(from + (to - from) * f), w = 1 + (rand(i * 9 + k) - .5) * .5; pts.push(p.add(v(Math.cos(a) * r * bulge * w * .8, Math.sin(a) * r * bulge * w, Math.sin(a * 1.7) * r * bulge * w * .8))) }
    return new T.CatmullRomCurve3(pts)
  })
}
