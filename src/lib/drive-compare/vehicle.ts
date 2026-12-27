/**
 * Single-track longitudinal teaching model. All values are design choices for
 * this fictional car, not manufacturer specifications. Sources in electric-car/SOURCE.md:
 * DOE AFDC (energy path), MathWorks Vehicle Body 1DOF and Battery Equivalent
 * Circuit (force balance and Rint), Model 3 manual (blended brake example).
 * Size, power and capacity are illustrative values in the range of a family
 * EV. See the two Hyundai specification sheets in that file for scale. The
 * poles and slots follow the ORNL example, the tooth counts, cell string,
 * thermal masses, charge taper and current limits are our own design.
 */
const TAU = Math.PI * 2
const clamp = (x: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x))
const ramp = (x: number, a: number, b: number) => clamp((x - a) / (b - a))

export const CAR = {
	length: 4.8, width: 1.92, height: 1.54, wheelbase: 2.9, radius: .36,
	curbKg: 1870, cd: .245, area: 2.36, crr: .010, airDensity: 1.225,
	ratio: 9, gearEfficiency: .975, polePairs: 4, peakNm: 340, peakKW: 180,
	regenNm: 150, regenKW: 72, maxKmh: 190,
	modules: 12, cellsPerModule: 9, cellV: 3.7, cellAh: 188, dcMaxKW: 150,
} as const

const SERIES = CAR.modules * CAR.cellsPerModule
const NOMINAL = CAR.cellV * SERIES
const V_RANGE = .84 * SERIES
const V_EMPTY = NOMINAL - V_RANGE / 2
const CAPACITY_AS = CAR.cellAh * 3600
export const G = 9.81
export const MAX_BRAKE = 7.4 // m/s² at the wheels, before road loads
export const ROTORS_KJ_PER_K = 15
const AMBIENT = 23
const DRIVE = CAR.ratio / CAR.radius
const ETA = CAR.gearEfficiency
// Four 1.3 kg m² wheels and a .045 kg m² rotor referred to the road.
const ROTATING_KG = (4 * 1.3 + .045 * CAR.ratio ** 2) / CAR.radius ** 2

/** Translation plus wheels and motor referred to road speed, in watt-hours. */
export function kineticWh(massKg:number,speedKmh:number) {
	return .5 * (massKg + ROTATING_KG) * (speedKmh/3.6)**2 / 3600
}

export type DriveInput = {
	throttle?: number  // 0..1, positive torque
	brake?: number     // 0..1, takes priority over throttle
	regen?: number     // 0..1, lift-off strength. Foot braking still blends.
	grade?: number     // percent rise/run, e.g. 8
	loadKg?: number    // passengers and luggage
	cruiseKmh?: number // only when neither pedal is pressed
	charging?: boolean // DC inlet, interlocked to zero speed
}

type Initial = {speedKmh?: number; soc?: number; packC?: number; motorC?: number}

// Integrate the linear open-circuit voltage curve over charge. SOC is a
// fraction of available Ah. At 1 this is 108 × 3.7 V × 188 Ah = 75,124.8 Wh.
export function storedEnergyWh(soc: number) {
	return CAR.cellAh * soc * (V_EMPTY + .5 * V_RANGE * soc)
}

// Count completed percentage points. Rounding up would show 100% while
// current is still flowing during the slow final part of a DC charge.
export const chargePercent = (soc:number) => Math.floor((clamp(soc) + 1e-10) * 100)

/** Dissipation from the four rotors to the surroundings, in kW. */
export const rotorCoolingKW = (brakeC: number, speed: number) =>
	(brakeC - AMBIENT) * (.045 + .003 * speed)

const accepted = (temp:number) => ramp(temp, -8, 16) * ramp(temp, 55, 38)

/** Multipliers of the generator force. Expose the same limits to the
 * battery view so a changed condition can be inspected at the very same tick. */
export function recoveryFactors(soc:number, packC:number, motorC = 32) {
	return {
		charge: ramp(soc, .998, .90),
		temperature: accepted(packC),
		thermal: Math.min(ramp(motorC, 128, 98), ramp(packC, 60, 46)),
	}
}

/** Available DC power before the user-set charge limit is applied. */
export function chargeEnvelopeKW(soc:number, temp:number) {
	const taper=.05+.95*ramp(soc, 1, .8)**1.35
	return soc>=1-1e-12?0:CAR.dcMaxKW*taper*accepted(temp)
}

export function createCar({speedKmh = 0, soc = .62, packC = 26, motorC = 32}: Initial = {}): CarState {
	const speed = clamp(speedKmh, 0, CAR.maxKmh) / 3.6
	const state = {
		elapsed: 0, distance: 0, speed, speedKmh: speed * 3.6, acceleration: 0, mass: Number(CAR.curbKg),
		wheelAngle: 0, motorAngle: 0, electricalAngle: 0, phase: 0, frequency: 0, rpm: 0, torque: 0,
		gradeKW: 0, dragKW: 0, rollingKW: 0, wheelKW: 0, shaftKW: 0, acKW: 0, dcKW: 0,
		gearLossKW: 0, motorLossKW: 0, inverterLossKW: 0, packLossKW: 0, auxKW: 0, lossKW: 0,
		dragWh: 0, rollingWh: 0, conversionWh: 0, auxWh: 0,
		brake: 0, friction: 0, frictionWh: 0, frictionKW: 0, regenKW: 0, charging: false, chargeKW: 0,
		power: 0, voltage: NOMINAL, current: 0, soc: clamp(soc), storedWh: storedEnergyWh(clamp(soc)),
		chargeSeconds: 0, chargedWh: 0, consumedWh: 0, recoveredWh: 0, packC, motorC, brakeC: AMBIENT, cooling: 0, coolingKW: 0,
	}
	return stepCar(state, {cruiseKmh: state.speedKmh}, 0)
}

export type CarState = {
	/** Seconds, metres, m/s, km/h, m/s², loaded mass in kg. */
	elapsed: number; distance: number; speed: number; speedKmh: number; acceleration: number; mass: number
	/** Unwrapped wheel and motor angles. Phase of U current and rotor electrical angle in radians. */
	wheelAngle: number; motorAngle: number; electricalAngle: number; phase: number
	frequency: number; rpm: number; torque: number
	/** Signed power along the traction path, positive towards the wheels. */
	gradeKW: number; dragKW: number; rollingKW: number; wheelKW: number; shaftKW: number; acKW: number; dcKW: number
	/** Conversion losses exclude auxiliaries and friction brakes. */
	gearLossKW: number; motorLossKW: number; inverterLossKW: number; packLossKW: number; auxKW: number; lossKW: number
	/** Integrated independently, including the partial step at zero speed. */
	dragWh: number; rollingWh: number; conversionWh: number; auxWh: number
	/** Brake includes regeneration. Friction is only the mechanical clamp demand. */
	brake: number; friction: number; frictionWh: number; frictionKW: number; regenKW: number; charging: boolean; chargeKW: number
	/** Battery terminal kW, V and A. Positive discharge, negative charging. SOC in 0..1. */
	power: number; voltage: number; current: number; soc: number; storedWh: number
	chargeSeconds: number; chargedWh: number; consumedWh: number; recoveredWh: number
	/** Temperatures in °C. Cooling is a pump/fan request in 0..1. */
	packC: number; motorC: number; brakeC: number; cooling: number; coolingKW: number
}

/**
 * Pass simulated seconds, e.g. frameDelta * 120 for a labelled DC time-lapse.
 * Divide long steps for braking through zero and for the high-SOC taper. The
 * final zero-time read samples *instantaneous* powers at the displayed rpm.
 */
export function stepCar(s: CarState, input: DriveInput, dtSec: number): CarState {
	let remaining = Number.isFinite(dtSec) ? clamp(dtSec, 0, 86400) : 0
	while (remaining > 1e-10) {
		const dt = Math.min(remaining, s.speed === 0 && input.charging ? .5 : 1 / 90)
		evaluate(s, input, dt)
		remaining -= dt
	}
	evaluate(s, input, 0)
	return s
}

/** Wheel-side limit before temperature and charge restrictions. */
export function generatorForceN(speed: number) {
	const torque = Math.min(CAR.regenNm, CAR.regenKW * 1000 / Math.max(speed * DRIVE, 1))
	return torque * DRIVE / ETA * ramp(speed, .7, 3)
}

function evaluate(s: CarState, input: DriveInput, dt: number) {
	const speed = s.speed, mass = s.mass = CAR.curbKg + clamp(input.loadKg ?? 0, 0, 600)
	const inertia = mass + ROTATING_KG
	const slope = Math.atan(clamp(input.grade ?? 0, -20, 20) / 100)
	const hill = mass * G * Math.sin(slope)
	const roll = mass * G * CAR.crr * Math.cos(slope)
	const air = .5 * CAR.airDensity * CAR.cd * CAR.area * speed ** 2
	const road = roll + air + hill
	const plug = !!input.charging && speed === 0
	const throttle = clamp(input.throttle ?? 0)
	const pedal = clamp(input.brake ?? 0)
	const { charge, temperature, thermal } = recoveryFactors(s.soc, s.packC, s.motorC)
	const omega = speed * DRIVE
	const motoring = Math.min(CAR.peakNm, CAR.peakKW * 1000 / Math.max(omega, 1))
	const peak = motoring * DRIVE * ETA * thermal * ramp(s.soc, 0, .015)
	const lift = 1.35 * clamp(input.regen ?? 1)
	const footMax = MAX_BRAKE * mass
	let demand: number
	if (plug) demand = 0
	else if (pedal > 0) demand = -mass * (lift + (MAX_BRAKE - lift) * pedal)
	else if (throttle > 0) demand = throttle * peak
	else if (input.cruiseKmh != null) {
		const target = clamp(input.cruiseKmh, 0, CAR.maxKmh) / 3.6
		// With a zero target, proportional control alone would creep forever
		// and eventually use positive torque to cancel rolling resistance.
		// Let the brakes finish the last 0.54 km/h at 0.3 m/s². The normal
		// zero crossing below accounts for the remaining stopping distance.
		demand = target === 0
			? Math.min(0, road - inertia * clamp(speed * 2, .3, 3.5))
			: road + inertia * clamp((target - speed) * 2, -3.5, 3)
	} else demand = -mass * lift

	// Speed governor can ask for brakes downhill. On a slope below stall
	// torque, an ideal hill hold prevents rollback without driving the rotor.
	demand = Math.min(demand, peak, road + inertia * (CAR.maxKmh / 3.6 - speed) * 2)
	const hold = speed === 0 && (demand <= road || plug || input.cruiseKmh === 0 && !throttle)
	if (hold) demand = 0

	const regenMax = generatorForceN(speed) * charge * thermal * temperature
	const wheelForce = Math.max(demand, -regenMax)
	const pads = wheelForce - demand
	const a = hold ? 0 : (demand - road) / inertia
	const v1 = Math.max(0, speed + a * dt)
	const travelledTime = v1 === 0 && a < 0 ? Math.min(dt, speed / -a) : dt
	const dx = .5 * (speed + v1) * travelledTime
	// F·dx over the interval accounts for kinetic energy even below one
	// frame's stopping distance. All powers below are kW, forces N.
	const velocity = dt > 0 ? dx / dt : speed
	s.acceleration = a
	s.gradeKW = hill * velocity / 1000
	s.rollingKW = roll * velocity / 1000
	s.dragKW = air * velocity / 1000
	s.brake = Math.max(pedal, clamp(-demand / footMax))
	s.friction = Math.max(speed === 0 ? pedal : 0, pads / footMax)
	s.frictionKW = pads * velocity / 1000
	s.wheelKW = wheelForce * velocity / 1000
	const transmission = wheelForce > 0 ? 1 / ETA : ETA
	s.shaftKW = s.wheelKW * transmission
	s.gearLossKW = s.shaftKW - s.wheelKW
	s.torque = wheelForce / DRIVE * transmission
	s.rpm = omega * 60 / TAU
	s.frequency = s.rpm * CAR.polePairs / 60
	s.wheelAngle = s.distance / CAR.radius
	s.motorAngle = s.wheelAngle * CAR.ratio
	s.electricalAngle = (s.motorAngle * CAR.polePairs) % TAU
	s.phase = (s.electricalAngle + Math.sign(s.torque) * Math.PI / 2 + TAU) % TAU

	// Aggregate copper loss grows with torque². The remaining speed/load
	// losses and power-electronics efficiencies are illustrative curves.
	s.motorLossKW = 5.8 * (s.torque / CAR.peakNm) ** 2 + .019 * Math.abs(s.shaftKW)
	s.acKW = s.shaftKW + s.motorLossKW
	s.inverterLossKW = .018 * Math.abs(s.acKW)
	s.dcKW = s.acKW + s.inverterLossKW

	const ocv = V_EMPTY + V_RANGE * s.soc
	const resistance = .038 + .021 * ramp(s.packC, 20, -10)
	// An interval-average OCV gives exact chemical work for our linear
	// open-circuit curve even at accelerated charging time scales.
	const r = resistance + .5 * V_RANGE * dt / CAPACITY_AS
	const requested = plug ? chargeEnvelopeKW(s.soc,s.packC) : 0
	const aux = .42 + .95 * s.cooling ** 2
	if (requested > 0) {
		const headroomA = (1 - s.soc) * CAPACITY_AS / Math.max(dt, 1e-9)
		s.auxKW = Math.min(requested * .05, aux)
		s.chargeKW = Math.min(requested, headroomA * (ocv + r * headroomA) / 1000 + s.auxKW)
	} else {
		s.chargeKW = 0
		s.auxKW = speed > 0 || s.dcKW > 0 ? aux * ramp(s.soc, 0, .002) : 0
	}
	s.power = s.dcKW + s.auxKW - s.chargeKW
	s.charging = s.chargeKW > 0
	// Solve P = (Voc − I R) I using the small, numerically stable root.
	s.current = 2000 * s.power / (ocv + Math.sqrt(ocv ** 2 - 4000 * r * s.power))
	s.voltage = ocv - r * s.current
	s.packLossKW = resistance * s.current ** 2 / 1000
	s.lossKW = s.packLossKW + s.motorLossKW + s.gearLossKW + s.inverterLossKW
	s.regenKW = plug ? 0 : Math.max(0, -s.power - s.packLossKW)

	// Three lumped thermal masses. kW / (kJ/K) = K/s. Positive heat flow
	// leaves a warm component; a cold pack can passively warm to ambient.
	const driveHeat = s.motorLossKW + s.inverterLossKW + s.gearLossKW
	const packOut = (s.packC - AMBIENT) * (.018 + .34 * s.cooling)
	const driveOut = (s.motorC - AMBIENT) * (.015 + .22 * s.cooling)
	const brakeOut = rotorCoolingKW(s.brakeC, velocity)
	s.coolingKW = Math.max(0, packOut + driveOut)
	if (!dt) return

	const target = Math.max(ramp(s.packC, 29, 40), ramp(s.motorC, 47, 92), clamp((s.lossKW - .8) / 13))
	s.cooling += (target - s.cooling) * (1 - Math.exp(-dt / 1.1))
	s.packC += dt * (s.packLossKW - packOut) / 390
	s.motorC += dt * (driveHeat - driveOut) / 44
	s.brakeC += dt * (s.frictionKW - brakeOut) / ROTORS_KJ_PER_K
	s.rollingWh += roll * dx / 3600
	s.dragWh += air * dx / 3600
	s.conversionWh += s.lossKW * dt / 3.6
	s.auxWh += s.auxKW * dt / 3.6
	s.frictionWh += s.frictionKW * dt / 3.6
	if (s.charging) s.chargeSeconds += dt
	s.soc = clamp(s.soc - s.current * dt / CAPACITY_AS)
	const energy = storedEnergyWh(s.soc)
	const change = energy - s.storedWh
	if (change < 0) s.consumedWh -= change
	else if (plug) s.chargedWh += change
	else s.recoveredWh += change
	s.storedWh = energy
	s.distance += dx
	s.speed = v1
	s.speedKmh = v1 * 3.6
	s.elapsed += dt
}
