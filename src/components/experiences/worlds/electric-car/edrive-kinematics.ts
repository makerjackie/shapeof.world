// Design choices for the demonstrator, millimetres and radians. 8-pole,
// 48-slot winding layout as in ORNL's FY 2011 Progress Report, p. 88.
export const POLE_PAIRS = 4
export const SLOT_COUNT = 48
// The SVG scope, ceramic phase collars and moving AC tracers share one key.
export const PHASE_COLORS = ['#ffab68','#75e8da','#a6baff'] as const
export const MOTOR = {x: 1725, y: 320, z: 20}
export const AXLE = {x: 1450, y: 360}
const HELIX = Math.PI / 9
const NORMAL_PRESSURE = Math.PI / 9

export type DrivePose = {
	wheelAngle: number
	motorAngle: number
	torque: number
	power: number
	heat: number
	motorC?: number
	temperatureMap?: number
	measureGap?: boolean
	recovery?: number
	split: number
	open: number
	cut: number
	field: number
}

/** A visual level, compressed for legibility. Only net chemical input
 * lights the descent probe. A stopped shaft and a full pack are both dark. */
export const recoveryLevel = (kw: number) => Math.sqrt(Math.max(0,Math.min(1,kw/60)))

export function electricalPhase(angle: number, torque: number) {
	// Ideal quadrature current. Negative torque reverses the current vector,
	// not the shaft or the direction of the rotating field.
	return POLE_PAIRS * angle + Math.sign(torque) * Math.PI / 2
}

export function phaseCurrent(phase: number, leg: number) {
	return Math.cos(phase - leg * (2 * Math.PI / 3))
}

/** Compress only the brightness of the field drawing. It must switch off at
 * zero current but remain legible during the very light load of steady travel.
 * Phase, current ratios, torque and power use the unscaled physical state. */
export function fieldGain(torque: number) {
	const load=Math.abs(torque)
	return .68*(1-Math.exp(-load/1.8)) + .32*Math.sqrt(Math.min(1, load/340))
}

function stage(module: number, z: number, width: number) {
	const transverse = module / Math.cos(HELIX)
	const small = 20, large = 60
	return {
		small, large, module, z, width,
		centre: (small + large) * transverse / 2,
		transverse, helix: HELIX,
		pressure: Math.atan(Math.tan(NORMAL_PRESSURE) / Math.cos(HELIX)),
	}
}
export const FIRST = stage(3.25, -198, 31)
export const FINAL = stage(3.50, -252, 37)
export type Stage = typeof FIRST
export const RATIO = FIRST.large / FIRST.small * FINAL.large / FINAL.small

// Intersection of the two centre-distance circles. The lower intersection
// leaves room for the DC-link capacitors and the three output terminals.
function countershaft() {
	const dx = MOTOR.x - AXLE.x, dy = MOTOR.y - AXLE.y, d = Math.hypot(dx, dy)
	const along = (FINAL.centre**2 - FIRST.centre**2 + d**2)/(2*d)
	const down = Math.sqrt(FINAL.centre**2 - along**2)
	return {x: AXLE.x + (dx*along + dy*down)/d, y: AXLE.y + (dy*along - dx*down)/d}
}
export const COUNTER = countershaft()
export const FIRST_LINE = Math.atan2(COUNTER.y - MOTOR.y, COUNTER.x - MOTOR.x)
export const FINAL_LINE = Math.atan2(AXLE.y - COUNTER.y, AXLE.x - COUNTER.x)

// Phasing is baked into each pinion or wheel profile before mounting both
// intermediate-shaft gears on the same rigid carrier.
export function toothPhase(line: number, stage: Stage, pinion: boolean) {
	return pinion ? line : line + Math.PI - Math.PI/stage.large
}

export function gearProfile(stage: Stage, pinion: boolean) {
	const teeth = pinion ? stage.small : stage.large
	const pitch = teeth * stage.transverse / 2
	const base = pitch * Math.cos(stage.pressure)
	const gap = .05 // half-backlash in mm at the pitch circle
	const inv = Math.tan(stage.pressure) - stage.pressure
	return {
		teeth, pitch, base,
		tip: pitch + stage.module,
		root: pitch - 1.25 * stage.module,
		halfAngle(radius: number) {
			const a = Math.acos(Math.min(1, base / radius))
			return Math.PI/(2*teeth) + inv - (Math.tan(a) - a) - gap/pitch
		},
		twist(axial: number) {
			return (pinion ? 1 : -1) * Math.tan(stage.helix) * axial / pitch
		},
	}
}
