/**
 * The one sun of the world (hub decision 1).
 *
 * Place: a school sports field ~2 km WSW of West Lake, Hangzhou, about 30.25° N, 120.12° E.
 * Time: 2026-10-15 10:30 China Standard Time (02:30 UTC).
 * Sun at the field: elevation 47.3°, azimuth 152.0° (from north through east: south-south-east).
 * Subsolar point: 8.48° S, 138.97° E.
 *
 * Every light, shadow, terminator and day side in the world uses this direction.
 */
import { convertDirection } from './relative'
import type { NodeId, ScaleGraph } from './scale-graph'
import type { Vec3 } from './math'

export const SUN_PLACE = { latDeg: 30.25, lonDeg: 120.12 } as const
export const SUN_TIME_UTC = '2026-10-15T02:30:00Z'
export const SUN_ELEVATION_DEG = 47.3
export const SUN_AZIMUTH_DEG = 152.0
export const SUBSOLAR = { latDeg: -8.48, lonDeg: 138.97 } as const

/** Unit vector toward the Sun in the field's local East-North-Up frame. */
export const SUN_DIR_ENU: Vec3 = [0.319, -0.599, 0.7345]

/** The node whose axes are East-North-Up at the field. */
export const ENU_NODE: NodeId = 'ground'

/** Direction toward the Sun expressed in any node's axes (via the scale graph, doubles). */
export function sunDirection(graph: ScaleGraph, node: NodeId): Vec3 {
  const d = convertDirection(graph, SUN_DIR_ENU, ENU_NODE, node)
  const n = Math.hypot(d[0], d[1], d[2])
  return [d[0] / n, d[1] / n, d[2] / n]
}
