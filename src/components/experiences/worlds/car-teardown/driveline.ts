import { advanceTransmission, createTransmissionState, type TransmissionState } from './transmission-model'
import { advanceSteering, type SteeringState } from './steering-model'
import { ignitionAdvance, finalDriveRatio, gearRatio, wrapDegrees } from './model'
import { VEHICLE_SPEC as S, type Gear } from './vehicle-spec'

const DEG = Math.PI / 180

/** Arrange for the plug to fire 360 ms after the 1.52 s dolly. Keep the
 * throttle setting and choose a slowdown that shows the compression stroke. */
export function sparkCue(rpm: number) {
	const slow = rpm <= 900 ? 40 : rpm <= 1400 ? 80 : rpm <= 2200 ? 100 : rpm <= 4400 ? 200 : 400
	return { rpm, slow, crank: 720 - ignitionAdvance(rpm) - (1.88 * rpm * 6) / slow }
}

/** A parked teaching rig has no road inertia. Match positions, not just RPM:
 * angular travel through a half-completed shift is integrated by the gearbox. */
export function atCrank(gear: Gear, degrees: number, rpm: number) {
	const state = createTransmissionState(gear)
	state.inputAngle = degrees * DEG
	const ratio = gearRatio(gear)
	state.outputAngle = ratio ? state.inputAngle / ratio : 0
	return advanceTransmission(state, { dt: 0, rpm, slowdown: 1, requestedGear: gear })
}

/** A scrub through 720° must also move the clutch, every meshed pair and
 * both rear wheels. Use actual knob displacement, never a wrapped shortcut. */
export function scrubTransmission(previous: TransmissionState, deltaDegrees: number) {
	const delta = deltaDegrees * DEG
	const ratio = gearRatio(previous.gear)
	const state = { ...previous, inputAngle: previous.inputAngle + delta, outputAngle: previous.outputAngle + (ratio ? delta / ratio : 0) }
	return advanceTransmission(state, { dt: 0, rpm: state.inputRpm, slowdown: 1, requestedGear: state.requestedGear, paused: true })
}

export function crankPhase(drive: TransmissionState) {
	return wrapDegrees(drive.inputAngle / DEG)
}

/** On the straight drive stand the pinion follows the prop shaft exactly.
 * On the turning stand each wheel actually travels its own arc. */
export function straightAxle(previous: SteeringState, drive: TransmissionState) {
	const state = advanceSteering(previous, { dt: 0, paused: true, drivetrain: true, slowdown: 1, wheelAngle: 0, speedKmh: drive.speedKmh })
	const a = drive.wheelAngle
	state.wheelAngles = { frontLeft: a, frontRight: a, rearLeft: a, rearRight: a }
	state.carrierAngle = a
	state.planetSpinAngle = 0
	state.drivePinionAngle = drive.outputAngle
	return state
}

export function torqueFactor(gear: Gear) {
	const ratio = gearRatio(gear)
	return ratio === null ? 0 : Math.abs(ratio * finalDriveRatio())
}

export function revsForRoad(speedKmh: number, gear: Gear) {
	return (Math.abs(speedKmh) / 3.6 / (2 * Math.PI * S.wheels.radius)) * 60 * torqueFactor(gear)
}
