import { HILL, HZ, readInputs, runDescent, shareInputs, type DriveFrame } from '~/lib/drive-compare'
import { readBoolean, readNumber, readOption, type ShareState } from '~/lib/share-state'
import { brakeForces, createBrakeState, type BrakeState } from './brake-model'
import { atCrank, revsForRoad, straightAxle, torqueFactor } from './driveline'
import { wrapDegrees } from './model'
import { createSteeringState } from './steering-model'
import { VEHICLE_SPEC as S } from './vehicle-spec'

export const views = ['axle', 'engine', 'disc', 'energy'] as const
export type DescentView = (typeof views)[number]

export function readDescentView(incoming: Record<string, string>): DescentView | undefined {
	return readOption(incoming, 'look', views, '') || undefined
}

const degrees = 180 / Math.PI
const radius = S.wheels.radius
const pedalGain = brakeForces(1).totalTorqueNm / radius

/** Wheel work entering the EV's regeneration path includes conversion
 * losses and auxiliaries. Propulsion is zero throughout the shared run.
 * Keep the disc difference independent of that calculation. */
export function compareBrakes(f: DriveFrame) {
	return {
		heatGapWh: f.ice.frictionWh - f.frictionWh,
		electricWorkWh: Math.max(0, f.recoveredWh - f.consumedWh + f.conversionWh + f.auxWh),
	}
}

/** Find a genuine speed cutoff under one held demand. A simultaneous
 * pedal change, a coast or a final stop is not a controlled comparison.
 * Use the solver's engagement decision instead of a rounded display rpm. */
export function clutchCutoff(frames: readonly DriveFrame[]) {
	for (let i = 1; i < frames.length; i++) {
		const before = frames[i - 1], after = frames[i]
		if (before.ice.engaged && !after.ice.engaged && after.pedal === before.pedal &&
			after.result === 'rolling' && after.speedKmh > 0 && after.ice.frictionN > 0) {
			return { before, after }
		}
	}
}

/** The matched descent uses the same loaded mass and road load as the EV.
 * The coupe's bare 1,550 kg brake bench is a separate experiment. Use its
 * calliper geometry to turn the actual force at the tyres into oil pressure. */
export function descentPose(frame: DriveFrame, next?: DriveFrame, seconds = frame.time) {
	const { ice } = frame
	let { metres, speedKmh } = frame
	let { crankAngle, brakeC } = ice
	if (next && next.metres > metres && seconds > frame.time) {
		// Constant acceleration between solver ticks. At 1/400 speed a
		// single tick lasts 4.44 screen seconds. Interpolate distance, not
		// wrapped angles. The last stop can use only part of a physics tick.
		const delta = next.metres - metres
		const sum = speedKmh + next.speedKmh
		const moving = 7.2 * delta / sum
		const fraction = Math.min(1, (seconds - frame.time) / moving)
		const dv = (next.speedKmh - speedKmh) * fraction
		const progress = fraction * (2 * speedKmh + dv) / sum
		metres += delta * progress
		speedKmh += dv
		crankAngle += (next.ice.crankAngle - crankAngle) * progress
		brakeC += (next.ice.brakeC - brakeC) * fraction
	}
	const shaftAngle = metres / radius * torqueFactor(4)
	// Fourth locks the gearbox shafts together. With the clutch open the
	// wheels still spin that train, while the simulated engine is stopped.
	const drive = atCrank(4, shaftAngle * degrees, revsForRoad(speedKmh, 4))
	drive.clutchEngagement = Number(ice.engaged)
	drive.engineAngle = crankAngle
	const steering = straightAxle(createSteeringState(), drive)
	const brake: BrakeState = {
		...createBrakeState(HILL.speedKmh),
		...brakeForces(ice.frictionN / pedalGain),
		speedKmh,
		speedMps: speedKmh / 3.6,
		wheelAngle: drive.wheelAngle,
		distanceM: metres,
		braking: ice.frictionN > 0,
		pressureFrontProgress: Number(ice.frictionN > 0),
		decelerationMps2: ice.frictionN / HILL.massKg,
		uncappedDecelerationMps2: ice.frictionN / HILL.massKg,
		absActive: false,
		discC: brakeC,
		request: frame.pedal,
	}
	const angle = crankAngle * degrees
	return { drive, steering, brake, angle, phase: wrapDegrees(angle) }
}

/** Only choices and a cursor travel between worlds. Energies, temperatures and
 * angles are recomputed together. Seeking backwards never integrates a
 * second time and cannot retain any of the later heat or recovered work. */
export class Descent {
	readonly input: number[]
	readonly near: boolean
	readonly full: boolean
	readonly startSoc: number
	readonly run: ReturnType<typeof runDescent>
	readonly cutoff: ReturnType<typeof clutchCutoff>
	time = 0
	frame: DriveFrame
	pose: ReturnType<typeof descentPose>

	constructor(incoming: Record<string, string>, restoreTime = true) {
		this.input = readInputs(incoming)
		this.near = readBoolean(incoming, 'near', false)
		// Links from the original comparison used 98% for near. Only new full runs start at 100%.
		this.full = readBoolean(incoming, 'full', false)
		this.startSoc = this.near ? (this.full ? 1 : HILL.near) : HILL.soc
		this.run = runDescent(this.input, { soc: this.startSoc })
		this.cutoff = clutchCutoff(this.run.frames)
		this.frame = this.run.frames[0]
		this.pose = descentPose(this.frame)
		if (restoreTime) {
			const t = readNumber(incoming, 'at', 0, { min: 0, max: this.end })
			// URL precision can put a saved frame just before an input
			// edge. Only snap here, never while advancing in slow motion.
			const nearest = Math.round(t * HZ) / HZ
			// The last crossing at 210 m need not be on the clock grid.
			this.seek(t >= this.end - 5.1e-6 ? this.end : Math.abs(t - nearest) <= 5.1e-6 ? nearest : t)
		}
	}

	get end() {
		return this.run.last.time
	}

	get ended() {
		return this.time >= this.end
	}

	seek(seconds: number) {
		this.time = Number.isFinite(seconds) ? Math.min(this.end, Math.max(0, seconds)) : 0
		const index = this.ended ? this.run.frames.length - 1 : Math.floor(this.time * HZ + 1e-9)
		this.frame = this.run.frames[index]
		this.pose = descentPose(this.frame, this.run.frames[index + 1], this.time)
	}

	share(shown: boolean, slow: number, view?: DescentView): ShareState {
		return {
			step: 'descent',
			...shareInputs(this.input),
			...(this.near ? { near: true } : {}),
			...(this.full ? { full: true } : {}),
			// All measurement links open still. Round the end upward before
			// packing, so finite URL precision cannot un-finish a stop.
			at: this.ended ? Math.ceil(this.end * 1e5) / 1e5 : this.time,
			paused: true,
			done: shown,
			slow,
			...(view ? { look: view } : {}),
		}
	}
}
