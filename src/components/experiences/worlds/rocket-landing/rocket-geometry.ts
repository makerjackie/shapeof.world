/**
 * Dimensions of the procedural first stage, derived from vehicle-spec.ts. Pure numbers so
 * they can be tested without WebGL. Every length is in metres along the body axis from the
 * nozzle exit plane (y = 0) unless noted.
 */

import { GEOMETRY, MERLIN, MERLIN_DERIVED, STAGE1, UPPER_STACK } from './vehicle-spec'

const DEG = Math.PI / 180

export const BODY_RADIUS = STAGE1.diameter / 2
export const BOOSTER_LENGTH = STAGE1.lengthWithInterstage
export const ENGINE_BAY = STAGE1.engineBayLength
export const INTERSTAGE_BOTTOM = BOOSTER_LENGTH - STAGE1.interstageLength
/** Orbit target: the middle of the booster. */
export const CENTER_HEIGHT = BOOSTER_LENGTH / 2

export const NOZZLE_EXIT_RADIUS = MERLIN_DERIVED.exitDiameter / 2
export const NOZZLE_LENGTH = GEOMETRY.nozzleLength

/** Engine positions in the base plane (x, z): centre engine plus a ring of eight ([UG] §2.3). */
export const ENGINE_POSITIONS: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  ...Array.from({ length: MERLIN.outerRing }, (_, index) => {
    const angle = (index + 0.5) * ((2 * Math.PI) / MERLIN.outerRing)
    return [GEOMETRY.outerEngineRadius * Math.cos(angle), GEOMETRY.outerEngineRadius * Math.sin(angle)] as const
  }),
]

/** Which engines fire for a given count: 9 all, 3 the centre and two opposite, 1 the centre. 示意 */
export function firingEngines(count: number): ReadonlyArray<number> {
  if (count >= 9) return ENGINE_POSITIONS.map((_, index) => index)
  if (count >= 3) return [0, 1, 5]
  if (count >= 1) return [0]
  return []
}

/** Leg and fin stations around the body, radians. Legs and fins share the four stations. 示意 */
export const STATIONS = [0, 1, 2, 3].map((k) => (k * Math.PI) / 2 + Math.PI / 4)

export const LEG = {
  hingeRadius: BODY_RADIUS + 0.12,
  hingeHeight: GEOMETRY.leg.hingeHeight,
  length: GEOMETRY.leg.length,
  deployAngle: GEOMETRY.leg.deployAngle * DEG,
  /** Telescoping pusher: pivot on the body (height above the nozzle exit) and share along the leg. */
  strutBodyHeight: GEOMETRY.leg.hingeHeight + GEOMETRY.leg.strutBodyAbove,
  strutLegShare: GEOMETRY.leg.strutLegShare,
}

export const GRID_FIN = {
  hingeRadius: BODY_RADIUS + 0.23,
  /** Distance from pivot to inner face of the deployed frame. 示意 */
  root: 0.16,
  /** Height of the fin's hinge line (the middle of its depth when deployed). */
  hingeHeight: BOOSTER_LENGTH - GEOMETRY.gridFin.belowTop,
  span: GEOMETRY.gridFin.span,
  width: GEOMETRY.gridFin.height,
  depth: GEOMETRY.gridFin.depth,
}

/** Cold-gas thruster pods near the top of the interstage, between the fins. 示意 placement */
export const COLD_GAS = {
  stations: [0, Math.PI],
  height: BOOSTER_LENGTH - 0.55,
}

/** Rigid main beam, pivoting at the body as the telescoping strut retracts. */
export function legAngle(deploy: number, stroke = 0) {
  const angle = LEG.deployAngle * Math.min(1, Math.max(0, deploy))
  return stroke > 0 ? Math.acos(Math.min(1, Math.cos(angle) + stroke / LEG.length)) : angle
}

/** Foot position of a leg at a deploy fraction, in (radial, axial) metres. */
export function legFoot(deploy: number, stroke = 0): { radial: number; axial: number } {
  const angle = legAngle(deploy, stroke)
  return {
    radial: LEG.hingeRadius + LEG.length * Math.sin(angle),
    axial: LEG.hingeHeight + LEG.length * Math.cos(angle),
  }
}

/** How far the feet reach below the nozzle exit plane (0 while stowed), m. */
export function footDrop(deploy: number): number {
  return Math.max(0, -legFoot(deploy).axial)
}

/** Full leg span across opposite feet when deployed, m. */
export function legSpan(): number {
  return 2 * legFoot(1).radial
}

export const UPPER = {
  /** Second-stage barrel above the interstage, m. 示意 split of [UG] 70 m total height. */
  stageLength: UPPER_STACK.length - UPPER_STACK.fairingLength,
  fairingRadius: UPPER_STACK.fairingDiameter / 2,
  fairingLength: UPPER_STACK.fairingLength,
  /** Vacuum nozzle hidden inside the interstage until separation. 示意 */
  nozzleRadius: 1.5,
  nozzleLength: 2.6,
}

/** Total stack height with the upper stage on, m. */
export const STACK_HEIGHT = BOOSTER_LENGTH + UPPER_STACK.length
