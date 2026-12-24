/**
 * The way of the light through the machine, in the plane it is folded in (metres, x to the right, y up, floor at -0.45).
 * The order of the mirrors, the fold and the 6° at the mask follow the public schematics of a 0.33 NA system; the exact
 * places are ours, chosen so that every bounce obeys the law of reflection and no beam runs into a mirror.
 */
import { Vector2, Vector3 } from 'three'

export type Stop = { id: 'source' | 'focus' | 'field' | 'pupil' | 'relay' | 'mask' | 'shrink' | 'wafer'; x: number; y: number; /** Half the width of the light there. */ wide: number }
const stop = (id: Stop['id'], x: number, y: number, wide: number): Stop => ({ id, x, y, wide })
/** From the collector mirror to the wafer. All but the focus and the wafer are bounces. */
export const stops: readonly Stop[] = [
  stop('source', -3.224, 0.056, 0.3), stop('focus', -2.22, 1.55, 0.012),
  stop('field', -1.5, 2.62, 0.24), stop('pupil', -1.02, 1.42, 0.165), stop('relay', -0.52, 2.52, 0.15), stop('relay', -0.058, 1.66, 0.085),
  stop('mask', 0.06, 2.78, 0.052),
  stop('shrink', 0.172, 1.72, 0.09), stop('shrink', 0.5, 2.42, 0.165), stop('shrink', 0.92, 1.62, 0.085), stop('shrink', 1.36, 2.02, 0.13), stop('shrink', 0.83, 0.95, 0.08), stop('shrink', 0.62, 1.4, 0.235),
  stop('wafer', 0.6, 0.75, 0.012),
]
/** Index of the stop at which the count of bounces begins: the focus, where the light enters the scanner. */
export const entry = 1
/** The way out of the light source. */
export const sourceAxis = new Vector2(stops[1]!.x - stops[0]!.x, stops[1]!.y - stops[0]!.y).normalize()
/** Where the drops are hit: 20 cm in front of the bottom of the bowl. */
export const plasma = new Vector3(stops[0]!.x + sourceAxis.x * 0.2, stops[0]!.y + sourceAxis.y * 0.2, 0)

/** Which way a mirror faces: halfway between where the light comes from and where it goes. */
export function facing(i: number) {
  const here = stops[i]!, before = stops[i - 1], after = stops[i + 1]
  if (!before || i === entry) return sourceAxis.clone()
  if (!after) return new Vector2(0, 1)
  const from = new Vector2(before.x - here.x, before.y - here.y).normalize(), to = new Vector2(after.x - here.x, after.y - here.y).normalize()
  return from.add(to).normalize()
}
/** Angle between the light and the straight way into the mirror, degrees. */
export function incidence(i: number) {
  const here = stops[i]!, before = stops[i - 1]!, face = facing(i)
  return Math.acos(new Vector2(before.x - here.x, before.y - here.y).normalize().dot(face)) * 180 / Math.PI
}
export const legs = stops.slice(1).map((b, i) => Math.hypot(b.x - stops[i]!.x, b.y - stops[i]!.y))
export const wayLength = legs.reduce((sum, leg) => sum + leg, 0)
/** A point on the way: 0 at the collector, 1 at the focus, and so on to the wafer. */
export function along(p: number) {
  const i = Math.min(stops.length - 2, Math.max(0, Math.floor(p))), t = Math.min(1, Math.max(0, p - i)), a = stops[i]!, b = stops[i + 1]!
  return new Vector3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, 0)
}
/** Bounces the light has behind it at a point of the way, counted from the focus. */
export const bounced = (p: number) => Math.min(stops.length - 3, Math.max(0, Math.floor(p + 1e-4) - entry))
