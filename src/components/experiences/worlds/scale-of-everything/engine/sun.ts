/**
 * The one Sun of the world (hub decision C1-1). Every lit surface takes its light from here.
 *
 * Place: a (fictional, schematic) school sports field about 2 km west-southwest of West Lake,
 * Hangzhou, China, at about 30.25° N, 120.12° E. Time: 2026-10-15 10:30 China Standard Time
 * (02:30 UTC). The sun's direction there, in the local East-North-Up frame (the scale graph's
 * `ground` frame: x east, y north, z up), is elevation 47.3°, azimuth 152.0° (south-south-east).
 * The subsolar point at that instant is 8.48° S, 138.97° E. Earth's day side, its terminator and
 * the person's shadows must all agree with these numbers.
 *
 * A direction in any other node's axes comes from the scale graph (doubles, via the lowest
 * common ancestor), so it is exact wherever the graph puts that node.
 */
import { DEG, type Vec3 } from './math'
import { convertDirection, nodeTransform, type View } from './relative'
import type { NodeId, ScaleGraph } from './scale-graph'

export const SUN_SITE = { latDeg: 30.25, lonDeg: 120.12 } as const
export const SUN_TIME_UTC = '2026-10-15T02:30:00Z'
export const SUN_ELEVATION_DEG = 47.3
/** Clockwise from north. */
export const SUN_AZIMUTH_DEG = 152.0
export const SUBSOLAR = { latDeg: -8.48, lonDeg: 138.97 } as const
/** Unit vector toward the Sun in the ground (East-North-Up) frame. */
export const SUN_ENU: Readonly<Vec3> = [0.319, -0.599, 0.7345]
/** The node whose axes are East-North-Up at the site. */
export const SUN_ENU_FRAME: NodeId = 'ground'

function unit(v: Vec3): Vec3 {
  const n = Math.hypot(v[0], v[1], v[2]) || 1
  return [v[0] / n, v[1] / n, v[2] / n]
}

/** Elevation/azimuth (degrees) → ENU unit vector; the constants above agree to 1e-3. */
export function enuFromElevationAzimuth(elevationDeg: number, azimuthDeg: number): Vec3 {
  const e = elevationDeg * DEG
  const a = azimuthDeg * DEG
  return [Math.cos(e) * Math.sin(a), Math.cos(e) * Math.cos(a), Math.sin(e)]
}

/**
 * The Earth's pose that puts the Sun overhead at SUBSOLAR, for the scale graph's conventions:
 * the Earth sits at heliocentric ecliptic longitude `orbitAngleRad` (Sun frame = ecliptic), and its
 * rotation earth-fixed → ecliptic is RotX(−ε)·RotZ(`siderealAngleRad`) (θ = Greenwich sidereal angle).
 * The Sun's geocentric ecliptic longitude λ follows from sin δ = sin λ · sin ε (the October root,
 * λ ≈ 201.8°), its right ascension α from λ, and θ = α − subsolar longitude (≈ 61.1°, which is
 * also the GMST at 2026-10-15 02:30 UTC).
 */
export function earthPoseForSun(obliquityRad: number): { orbitAngleRad: number; siderealAngleRad: number } {
  const dec = SUBSOLAR.latDeg * DEG
  const sinLam = Math.sin(dec) / Math.sin(obliquityRad)
  const lam = Math.PI - Math.asin(sinLam) // the root in the second half of the year (λ in (90°, 270°))
  const ra = Math.atan2(Math.sin(lam) * Math.cos(obliquityRad), Math.cos(lam))
  const theta = ra - SUBSOLAR.lonDeg * DEG
  const wrap = (a: number) => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)
  return { orbitAngleRad: wrap(lam - Math.PI), siderealAngleRad: wrap(theta) }
}

/** Direction to the Sun in `nodeId`'s axes. */
export function sunDirectionIn(graph: ScaleGraph, nodeId: NodeId): Vec3 {
  return unit(convertDirection(graph, SUN_ENU as Vec3, SUN_ENU_FRAME, nodeId))
}

/** Direction to the Sun in camera (view) axes for this frame: what a shader's light uniform wants. */
export function sunDirectionInView(graph: ScaleGraph, view: View): Vec3 {
  const R = nodeTransform(graph, view, SUN_ENU_FRAME).R
  const d = SUN_ENU
  return unit([R[0] * d[0] + R[1] * d[1] + R[2] * d[2], R[3] * d[0] + R[4] * d[1] + R[5] * d[2], R[6] * d[0] + R[7] * d[1] + R[8] * d[2]])
}
