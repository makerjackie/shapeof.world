import { readBoolean, readNumber, readOption, type ShareState } from '~/lib/share-state'
import { gears, restoreSetup, systemAt, type Setup } from './journey'
import { advanceTransmission, type TransmissionState } from './transmission-model'
import { createSteeringState, type SteeringState } from './steering-model'
import { createBrakeState, brakeForces, type BrakeState } from './brake-model'
import { advanceSuspension, createSuspensionState, type SuspensionState } from './suspension-model'
import { atCrank } from './driveline'
import { TRANSMISSION_GEOMETRY as G, SUSPENSION_GEOMETRY as V } from './vehicle-spec'

export type Pose = {
	brake: BrakeState
	spring: SuspensionState
	steer: SteeringState
	drive: TransmissionState
}

/** A running link replays the experiment. A paused link reopens the actual
 * measured instant, including coasting after release and a half shift.
 * Never trust a shared velocity derivative or arbitrary simulation matrix. */
export function extraPose(s: Setup, pose: Pose): ShareState {
	if (!s.paused) return {}
	const { brake, spring, steer, drive } = pose
	const turns = Math.round(((drive.inputAngle * 180) / Math.PI - s.crank) / 720)
	switch (systemAt(s)) {
		case 'brakes':
			if (s.bspd !== brake.initialSpeedKmh) return {}
			return {
				leftKmh: brake.speedKmh,
				measured: brake.distanceM,
				rotor: brake.wheelAngle,
				started: brake.braking,
				pressure: s.pedal !== brake.pedalForceN ? Number(s.pedal > 0) : brake.pressureFrontProgress,
			}
		case 'chassis':
			if (s.vspd !== spring.parameters.speedKmh || s.damp !== spring.parameters.damping || s.bump !== spring.parameters.bumpHeight)
				return {}
			return { ticks: spring.stepCount }
		case 'steering': {
			const a = steer.wheelAngles
			return { fl: a.frontLeft, fr: a.frontRight, rl: a.rearLeft, rr: a.rearRight }
		}
		case 'drivetrain':
			return { turns, out: drive.outputAngle, shift: drive.shiftElapsed, from: drive.fromGear, to: drive.targetGear }
		default:
			return { turns }
	}
}

/** An explicit zero is top dead centre. Only an absent or invalid crank
 * angle should fall back to a still of the expanding flame. A packed
 * share takes precedence over the older, individual query fields. */
export function readDriveLink(incoming: Record<string, string>, query: URLSearchParams, reduced: boolean) {
	const fields = Object.fromEntries(query)
	const s = restoreSetup(query, incoming)
	s.paused ||= reduced
	if (s.paused && s.place === 'spark') {
		const range = { min: 0, max: 720 }
		const fallback = readNumber(fields, 'crank', 18, range)
		s.crank = readNumber(incoming, 'crank', fallback, range)
	}
	const source = { ...fields, ...incoming }
	return { s, source, capture: readBoolean(fields, 'capture', false), pose: poseFromLink(s, source) }
}

export function poseFromLink(s: Setup, src: Record<string, string>): Pose {
	const pose = {
		drive: atCrank(s.gear, s.crank, s.rpm),
		brake: createBrakeState(s.bspd),
		steer: createSteeringState(),
		spring: createSuspensionState({ speedKmh: s.vspd, damping: s.damp, bumpHeight: s.bump }),
	}
	if (!s.paused) return pose
	const turns = Math.round(readNumber(src, 'turns', 0, { min: -1e6, max: 1e6 }))
	pose.drive = atCrank(s.gear, s.crank + turns * 720, s.rpm)
	const angle = (key: string, fallback = 0) => readNumber(src, key, fallback, { min: -1e7, max: 1e7 })
	switch (systemAt(s)) {
		case 'brakes': {
			const kmh = readNumber(src, 'leftKmh', s.bspd, { min: 0, max: s.bspd })
			Object.assign(pose.brake, brakeForces(s.pedal), {
				speedKmh: kmh,
				speedMps: kmh / 3.6,
				wheelAngle: angle('rotor') % (2 * Math.PI),
				braking: readBoolean(src, 'started', s.pedal > 0),
				pressureFrontProgress: readNumber(src, 'pressure', Number(s.pedal > 0), { min: 0, max: 1 }),
				distanceM: readNumber(src, 'measured', 0, { min: 0, max: 1e6 }),
			})
			break
		}
		case 'chassis': {
			// RK4 is reproducible from just the integer sample. A malicious
			// link can at most request one complete, bounded suspension run.
			const ticks = Math.floor(readNumber(src, 'ticks', 0, { min: 0, max: Math.ceil(18 / V.fixedStep) }))
			advanceSuspension(pose.spring, {
				dt: ticks * V.fixedStep,
				slowdown: 1,
				paused: false,
				damping: s.damp,
				speedKmh: s.vspd,
				bumpHeight: s.bump,
			})
			break
		}
		case 'steering':
			pose.steer.wheelAngles = { frontLeft: angle('fl'), frontRight: angle('fr'), rearLeft: angle('rl'), rearRight: angle('rr') }
			break
		case 'drivetrain': {
			const d = pose.drive
			d.outputAngle = angle('out', d.outputAngle)
			d.shiftElapsed = readNumber(src, 'shift', G.shiftDuration, { min: 0, max: G.shiftDuration })
			if (d.shiftElapsed < G.shiftDuration) {
				const readGear = (key: string) => {
					const value = readOption(src, key, gears.map(String), String(s.gear))
					return gears.find((g) => String(g) === value) ?? s.gear
				}
				d.fromGear = readGear('from')
				d.targetGear = readGear('to')
				d.gear = d.fromGear
			}
			pose.drive = advanceTransmission(d, { requestedGear: s.gear, paused: true, dt: 0, rpm: s.rpm, slowdown: s.slow })
			break
		}
	}
	return pose
}
