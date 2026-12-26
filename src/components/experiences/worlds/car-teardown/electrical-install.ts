import { ASSET_INSTALL as I } from './asset-config'
import { TRANSMISSION_GEOMETRY as T, VEHICLE_SPEC as S } from './vehicle-spec'

const E = S.engine,
	M = E.geometry
type Point = [number, number, number]

/** All installation coordinates are metres in vehicle axes. The body and
 * terminal offsets belong to the exposed electrical models. The drive and
 * plug axes belong to the installed CAD engine. */
export const ALTERNATOR_IN_ENGINE = {
	// CAD parts 185 and 187. The belt runs halfway between x=265 and 279 mm.
	x: (0.265 + 0.279) / 2,
	y: 0.115,
	z: -0.17,
	radius: 0.038,
} as const
const a = ALTERNATOR_IN_ENGINE
const pulley: Point = [I.engineCenterX + a.x, E.crankY + a.y, a.z]
const shaftOffset = M.alternatorLength / 2 + M.timingThickness
const alternator: Point = [pulley[0] - shaftOffset, pulley[1], pulley[2]]
// The pinion is illustrated in the ring-gear plane. There is no simulated
// meshing, overrunning clutch or solenoid stroke in this view.
export const PINION_TOOTH = { count: 12, center: 0.01975, height: 0.0059, width: 0.0061 } as const
const pinionX = T.flywheelFaceX + M.flywheelThickness / 2
const starter: Point = [pinionX - (M.starterLength + M.flywheelThickness) / 2, M.starterY, M.starterZ]
const coilY = E.crankY + 0.428
const coils = [1, 2, 3, 4].map((cylinder) => {
	const x = E.cylinder1X - (cylinder - 1) * E.cylinderSpacing
	const center: Point = [x, coilY, 0]
	const socket: Point = [x, coilY, -0.035]
	return { cylinder, center, socket }
})
export const ELECTRICAL_INSTALL = {
	pulley,
	shaftOffset,
	alternator,
	starter,
	pinionX,
	coils,
	coilBank: [I.engineCenterX, coilY, 0] as Point,
	// Centres of the cable lugs on the rear-side studs.
	alternatorLug: [alternator[0] - 0.064, alternator[1] + 0.02, alternator[2] + 0.013] as Point,
	starterLug: [starter[0] - 0.044, starter[1] + 0.046, starter[2] + 0.008] as Point,
	coilLoomY: E.crankY + 0.424,
	coilLoomZ: -0.08,
	bootEndY: E.crankY + 0.309,
} as const
