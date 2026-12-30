import { cylinderState, ignitionAdvance, wrapDegrees } from './model'
import { VEHICLE_SPEC, type CylinderNumber } from './vehicle-spec'

const E = VEHICLE_SPEC.engine
const TAU = Math.PI * 2
const smooth = (a: number, b: number, value: number) => {
	const t = Math.min(1, Math.max(0, (value - a) / (b - a)))
	return t * t * (3 - 2 * t)
}

// CAD piston bounds are −24…+30 mm around its wrist pin. Gas volumes use
// the same equivalent flat roof as cylinderState, not the legacy procedural piston.
export const CROWN_HEIGHT = 0.03
export const GAS_ROOF = E.rodLength + E.crankRadius + CROWN_HEIGHT + E.stroke / (E.compressionRatio - 1)

export function chamberFrame(angle: number, cylinder: CylinderNumber, rpm: number, sweptDegrees = 0) {
	const s = cylinderState(angle, cylinder, rpm)
	const advance = ignitionAdvance(rpm)
	const age = wrapDegrees(s.cycleAngle + advance)
	// One exposure for a missed flash. Never replay a backlog, or invent sparks
	// on a scrub. A paused inspection reads the instantaneous 20° pulse only.
	// If a whole pulse fits between samples, hold a minimum exposure on
	// the first sample after ignition. Sampling 2° into a pulse was almost
	// as invisible as missing it entirely. Exclude the far end of the
	// interval so exact multiples of the period do not get two flashes.
	const crossed = sweptDegrees >= E.ignition.duration && sweptDegrees <= 240 && age < Math.min(sweptDegrees, 120)
	const flash = crossed ? Math.max(0.84, s.sparkIntensity) : s.sparkIntensity
	// These are visual envelopes for the flame front and gas colour, not a
	// prediction of combustion pressure, flame speed or exhaust temperature.
	const heat = smooth(1, 24, age) * (1 - smooth(37 + advance, 162 + advance, age))
	const fresh = smooth(346 + advance, 410 + advance, age) + (1 - smooth(15, 55, age))
	return {
		phase: s.cycleAngle,
		height: GAS_ROOF - s.pistonPosition - CROWN_HEIGHT,
		flash,
		heat,
		fresh,
		front: Math.min(1.7, age / (45 + 0.3 * advance)),
		intake: s.intakeLift / E.timing.intake.maxLift,
		exhaust: s.exhaustLift / E.timing.exhaust.maxLift,
	}
}

// The adjacent Z slice is an integer translation of the same noise tile.
// Pack it into G so one bilinear lookup filters both, including at the seam.
export const GAS_NOISE = { size: 128, sliceX: 37, sliceY: 17 } as const
export function gasNoiseRG() {
	const { size, sliceX, sliceY } = GAS_NOISE
	const pixels = new Uint8Array(size * size * 2)
	let seed = 38731
	for (let i = 0; i < pixels.length; i += 2) {
		seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
		pixels[i] = seed >>> 24
	}
	for (let y = 0; y < size; y++) {
		for (let x = 0; x < size; x++) {
			const next = ((y + sliceY) % size) * size + (x + sliceX) % size
			pixels[2 * (y * size + x) + 1] = pixels[2 * next]
		}
	}
	return pixels
}

export const ACCESSORY_RATIO = 0.078 / 0.038
export const CAM_Y = 0.355
export const CAM_Z = 0.023
export const CHAIN_LINKS = 260
export const ROLLER_RADIUS = 0.00074
export const TOOTH_BEVEL = 0.0001
export const TOOTH_PROFILE = [
	[-0.5, -0.00095],
	[-0.31, -0.0008],
	[-0.12, 0.00083],
	[0.12, 0.00083],
	[0.31, -0.0008],
] as const

// Alternate inner and outer plates. Scaling the transverse axis keeps
// roller centres, plate pitch and sprocket phasing unchanged.
export const linkWidthScale = (i: number) => (i % 2 ? 1.14 : 0.86)

// Symmetric external tangents. Distances run counterclockwise in the (z,y)
// plane starting at the bottom of the crank. An increasing +X crank angle
// drives links in the NEGATIVE path direction, with 20 pitches per revolution.
function timingLoop(radius: number) {
	const cam = (radius * E.timing.camSprocketTeeth) / E.timing.crankSprocketTeeth
	const distance = Math.hypot(CAM_Z, CAM_Y)
	const contact = Math.atan2(CAM_Z, CAM_Y) + Math.asin((cam - radius) / distance)
	const end = Math.PI / 2 - contact
	const lower = end * radius
	const run = Math.sqrt(distance ** 2 - (cam - radius) ** 2)
	const upper = (Math.PI - end) * cam
	const length = 2 * (lower + run + upper + CAM_Z)
	return { radius, cam, end, lower, run, upper, length, pitch: length / CHAIN_LINKS }
}

// Close the loop with an integer link count. The previous 10.5 mm estimate
// would have required 260.14 links. This is a pitch-circle teaching model.
function closedLoop() {
	let path = timingLoop(0.0105)
	for (let i = 0; i < 12; i++) path = timingLoop((path.pitch * E.timing.crankSprocketTeeth) / TAU)
	return path
}
export const TIMING = closedLoop()

export function linkOffset(crankDegrees: number) {
	return (-crankDegrees * E.timing.crankSprocketTeeth) / 360
}

export function linkPosition(index: number, target = { y: 0, z: 0 }) {
	const { radius, cam, end, lower, run, length, pitch } = TIMING
	const s = (((index % CHAIN_LINKS) + CHAIN_LINKS) % CHAIN_LINKS) * pitch
	const right = s <= length / 2
	const d = right ? s : length - s
	if (d < lower) {
		target.y = -radius * Math.cos(d / radius)
		target.z = radius * Math.sin(d / radius)
	} else if (d < lower + run) {
		target.y = -radius * Math.cos(end) + (d - lower) * Math.sin(end)
		target.z = radius * Math.sin(end) + (d - lower) * Math.cos(end)
	} else if (d < length / 2 - CAM_Z) {
		const a = end + (d - lower - run) / cam
		target.y = CAM_Y - cam * Math.cos(a)
		target.z = CAM_Z + cam * Math.sin(a)
	} else {
		target.y = CAM_Y + cam
		target.z = length / 2 - d
	}
	if (!right) target.z = -target.z
	return target
}

/** A tooth crest lies halfway between consecutive pins at the contact arc. */
export function toothPhase(side: -1 | 0 | 1) {
	if (side === 0) return Math.PI - Math.PI / E.timing.crankSprocketTeeth
	const top = TIMING.length / 2 - side * CAM_Z
	const p = top / TIMING.pitch
	return ((p - Math.floor(p) - 0.5) * TAU) / E.timing.camSprocketTeeth
}

/** CAD-specific display lanes, in metres from each installed position. Ends
 * follow measured node envelopes. The archived procedural engine uses its
 * own anchors in vehicle-spec.ts and has a different installed height. */
export const CAD_LANES = {
	'ignition-coils': [0, 0.73, 0, 0, 0.68],
	'cam-cover': [0, 0.558, 0, 0.02, 0.72],
	'intake-camshaft': [0, 0.522, -0.035, 0.07, 0.78],
	'exhaust-camshaft': [0, 0.522, 0.035, 0.07, 0.78],
	valves: [0, 0.498, 0, 0.13, 0.86],
	'valve-springs': [0, 0.498, 0, 0.13, 0.86],
	'cylinder-head': [0, 0.377, 0, 0.2, 0.91],
	'head-gasket': [0, 0.358, 0, 0.23, 0.97],
	'piston-assemblies': [0, 0.344, 0, 0.39, 1],
	'engine-block': [0, 0, 0, 0, 1],
	'main-bearing-caps': [0, -0.344, 0, 0.1, 0.82],
	'oil-pan': [0, -0.3, 0, 0.04, 0.7],
	crankshaft: [0, -0.225, 0, 0.2, 0.99],
	flywheel: [-0.19, 0, 0, 0, 0.16],
	'intake-manifold': [0, 0, -0.285, 0, 0.78],
	'exhaust-manifold': [0, 0, 0.295, 0, 0.78],
	'oil-filter': [0, -0.09, 0.26, 0.06, 0.89],
	'timing-cover': [0.079, 0, 0, 0.04, 0.2],
	'timing-chain': [0.132, 0, 0, 0.02, 0.18],
	'accessory-drive': [0.207, 0, 0, 0, 0.16],
} as const
type CADPart = keyof typeof CAD_LANES
export type CADLanes = Record<CADPart, [number, number, number]>

// Pull both end plates off the shaft before lowering the crank. The rear
// plate and its fasteners are catalogued with the block, not a separate part.
export function rearPlateOffset(amount: number) {
	return -0.079 * smooth(0.04, 0.2, amount)
}

export function displayLanes(amount: number): CADLanes {
	const lanes = {} as CADLanes
	for (const key of Object.keys(CAD_LANES) as CADPart[]) {
		const [x, y, z, from, to] = CAD_LANES[key]
		const t = smooth(from, to, amount)
		lanes[key] = [x * t, y * t, z * t]
	}
	return lanes
}

/** The cap releases along the rod before the crank drops. It stays under
 * its own crankpin on the display stand. All coordinates exclude the
 * crankshaft's separate group translation. */
export function rodCapPose(crank: number, amount: number) {
	const theta = (crank * Math.PI) / 180
	const pinZ = E.crankRadius * Math.sin(theta)
	const angle = Math.asin(-pinZ / E.rodLength)
	const withdrawal = 0.043 * smooth(0.09, 0.24, amount)
	return {
		z: pinZ - withdrawal * Math.sin(angle),
		y: E.crankRadius * Math.cos(theta) - withdrawal * Math.cos(angle),
		angle,
	}
}

/** While the crankpin still lies in the fork, both centres and the wrist
 * pin remain collinear. Swing the rod vertical only after the journal has
 * cleared, before the fork rises into the cylinder. */
export function detachedRod(crank: number, pinY: number, amount: number, lanes?: CADLanes) {
	const theta = (crank * Math.PI) / 180
	const pinZ = E.crankRadius * Math.sin(theta)
	const travel = lanes ?? displayLanes(amount)
	const gap = travel['piston-assemblies'][1] - travel.crankshaft[1]
	const distance = Math.hypot(pinZ, pinY - E.crankRadius * Math.cos(theta) + gap)
	const z = ((pinZ * E.rodLength) / distance) * (1 - smooth(0.027, 0.046, gap))
	const rise = Math.sqrt(E.rodLength ** 2 - z * z)
	return { z, y: pinY - rise, angle: Math.atan2(-z, rise) }
}
