import {
	AIR,
	DEFAULT_SETTINGS,
	DESIGN,
	FAN_RADIUS,
	ROWS,
	clamp,
	compressorStages,
	engineCycle,
	mix,
	smooth,
} from './model.ts'

// State at the fan inlet, fan exit, four booster and nine HP rotor exits.
// A fixed mass of air has V proportional to T/p. Progress is measured in
// stages. The short distance up to the booster includes the upstream fan.
export const compression = [DESIGN.inlet, DESIGN.fan, ...compressorStages(DESIGN)]
export const INITIAL_DIAMETER = 0.24
export function parcel(at: number) {
	const pos = clamp(at) * (compression.length - 1)
	const j = Math.min(Math.floor(pos), compression.length - 2)
	const a = compression[j],
		b = compression[j + 1],
		f = pos - j
	const pressure = a.pressure * (b.pressure / a.pressure) ** f
	const temperature = mix(a.temperature, b.temperature, f)
	const volume = temperature / DESIGN.inlet.temperature / (pressure / DESIGN.inlet.pressure)
	return { pressure, temperature, volume, diameter: INITIAL_DIAMETER * Math.cbrt(volume) }
}

export const OUTSIDE = DESIGN.fanThrust / DESIGN.thrust

// Local adiabatic wall temperature with a cooling film. The dimensionless
// coverage curve and the short time constants only illustrate the response.
export function wallTemperature(effectiveness: number) {
	return mix(DESIGN.burner.temperature, DESIGN.compressor.temperature, clamp(effectiveness))
}
export function soak(value: number, target: number, dt: number) {
	return value + (target - value) * -Math.expm1(-dt / (target > value ? 0.64 : 0.42))
}
export function clothAngle(share: number, drive: number) {
	// Equal pieces of canvas. This comparison is of integrated thrust,
	// not of dynamic pressure measured at two local points of the jet.
	return Math.PI * 0.5 * clamp(share) * clamp(drive)
}

// The control has an idle detent. Below it the engine winds down.
// A first-order rotor response prevents the full-size fan starting instantly.
export const IDLE = 0.3
export function command(throttle: number) {
	return throttle <= 0 ? 0 : mix(IDLE, 1, clamp(throttle))
}
export function runUp(now: number, target: number, dt: number) {
	const speed = now + (target - now) * -Math.expm1(-dt / (target > now ? 0.46 : 0.64))
	return Math.abs(speed - target) < 0.001 ? target : speed
}
const soundSpeed = Math.sqrt(AIR.gamma * AIR.R * DESIGN.ambient.temperature)
export function pitch(low: number) {
	const shaft = (DESIGN.lowRpm * clamp(low)) / 60
	const mach = (2 * Math.PI * FAN_RADIUS * shaft) / soundSpeed
	return { shaft, passage: shaft * ROWS.fanBlades, mach, buzz: smooth((mach - 0.965) / 0.17) }
}

export function fuelSetting(power: number) {
	const level = clamp(power)
	const engine = engineCycle({ ...DEFAULT_SETTINGS, throttle: mix(0.32, 1, level) })
	// The pilot and main zones are staged. The split is illustrative.
	const main = smooth((level - 0.29) / 0.39)
	const inner = engine.fuelFlow * main * 0.53
	return { pilot: engine.fuelFlow - inner, inner, main, high: engine.highRpm, temperature: engine.burner.temperature }
}
