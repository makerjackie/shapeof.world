/**
 * ONE sun for the whole world (hub decision 1). Place and time are fixed:
 *
 * - The person lies on a (fictional, schematic) school sports field about 2 km west-southwest
 *   of West Lake, Hangzhou, China: 30.25° N, 120.12° E.
 * - Time: 2026-10-15 10:30 China Standard Time = 02:30 UTC.
 * - Sun in the local East-North-Up frame at the field: (0.3190, −0.5990, 0.7345), i.e.
 *   elevation 47.3°, azimuth 152.0° (south-south-east). Subsolar point 8.48° S, 138.97° E.
 *
 * The values are the hub's and are not recomputed here. The scale graph places the Earth on
 * its orbit and turns it so that the graph's own Sun reproduces them (spike-graph.ts solves
 * the Earth's orbital longitude from the subsolar latitude and its rotation angle from the
 * subsolar longitude); `sun.test.ts` checks that the Sun direction read back through the graph
 * equals SUN_ENU. Day side, terminator, shadows and every lit surface then agree by
 * construction, because the renderer lights each object from the Sun node's position.
 */
import { DEG, type Vec3 } from './math'
import { convertDirection, nodeTransform, type View } from './relative'
import type { NodeId, ScaleGraph } from './scale-graph'

export const FIELD_LAT_DEG = 30.25
export const FIELD_LON_DEG = 120.12
/** 2026-10-15 10:30 CST. */
export const EPOCH_UTC_MS = Date.UTC(2026, 9, 15, 2, 30, 0)
/** Julian date of the epoch (UT). */
export const EPOCH_JD = EPOCH_UTC_MS / 86_400_000 + 2_440_587.5

/** Unit vector toward the Sun in East-North-Up at the field. */
export const SUN_ENU: Readonly<Vec3> = [0.319, -0.599, 0.7345]
export const SUN_ELEVATION_DEG = 47.3
export const SUN_AZIMUTH_DEG = 152.0
export const SUBSOLAR_LAT_DEG = -8.48
export const SUBSOLAR_LON_DEG = 138.97

/** The frame SUN_ENU is expressed in: the ground patch (x east, y north, z up). */
export const SUN_ENU_FRAME: NodeId = 'ground'

/** Unit vector toward the Sun from the subsolar point's definition, in Earth-fixed axes (x: 0° E on the equator, z: north pole). */
export function subsolarEarthFixed(): Vec3 {
  const p = SUBSOLAR_LAT_DEG * DEG
  const l = SUBSOLAR_LON_DEG * DEG
  return [Math.cos(p) * Math.cos(l), Math.cos(p) * Math.sin(l), Math.sin(p)]
}

/**
 * Direction toward the Sun, as a unit vector in the axes of any node of the graph
 * (the same parallel direction everywhere near the Earth; the Sun is 1 au away).
 */
export function sunDirectionIn(graph: ScaleGraph, id: NodeId): Vec3 {
  const d = convertDirection(graph, SUN_ENU, SUN_ENU_FRAME, id)
  const n = Math.hypot(d[0], d[1], d[2]) || 1
  return [d[0] / n, d[1] / n, d[2] / n]
}

// ---------------------------------------------------------------------------------------------
// The same API the human lane wrote for this module (lane-core/soe-human fc59f18), so code from
// either lane compiles against this file when the lanes merge. Values are identical.

export const SUN_SITE = { latDeg: FIELD_LAT_DEG, lonDeg: FIELD_LON_DEG } as const
export const SUN_TIME_UTC = '2026-10-15T02:30:00Z'
export const SUBSOLAR = { latDeg: SUBSOLAR_LAT_DEG, lonDeg: SUBSOLAR_LON_DEG } as const

function unit(v: Vec3): Vec3 {
  const n = Math.hypot(v[0], v[1], v[2]) || 1
  return [v[0] / n, v[1] / n, v[2] / n]
}

/** Elevation/azimuth (degrees, azimuth clockwise from north) → ENU unit vector. */
export function enuFromElevationAzimuth(elevationDeg: number, azimuthDeg: number): Vec3 {
  const e = elevationDeg * DEG
  const a = azimuthDeg * DEG
  return [Math.cos(e) * Math.sin(a), Math.cos(e) * Math.cos(a), Math.sin(e)]
}

/**
 * The Earth's pose that puts the Sun overhead at the subsolar point: heliocentric ecliptic
 * longitude of the Earth and Greenwich sidereal angle θ (earth-fixed → ecliptic is
 * RotX(−ε)·RotZ(θ)). λ☉ from sin δ = sin λ · sin ε (the October root), α from λ, θ = α − lon.
 */
export function earthPoseForSun(obliquityRad: number): { orbitAngleRad: number; siderealAngleRad: number } {
  const sinLam = Math.sin(SUBSOLAR_LAT_DEG * DEG) / Math.sin(obliquityRad)
  const lam = Math.PI - Math.asin(sinLam)
  const ra = Math.atan2(Math.sin(lam) * Math.cos(obliquityRad), Math.cos(lam))
  const theta = ra - SUBSOLAR_LON_DEG * DEG
  const wrap = (a: number) => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)
  return { orbitAngleRad: wrap(lam - Math.PI), siderealAngleRad: wrap(theta) }
}

/** Direction to the Sun in camera (view) axes for this frame: what a shader's light uniform wants. */
export function sunDirectionInView(graph: ScaleGraph, view: View): Vec3 {
  const R = nodeTransform(graph, view, SUN_ENU_FRAME).R
  const d = SUN_ENU
  return unit([R[0] * d[0] + R[1] * d[1] + R[2] * d[2], R[3] * d[0] + R[4] * d[1] + R[5] * d[2], R[6] * d[0] + R[7] * d[1] + R[8] * d[2]])
}
