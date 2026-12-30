/** Separate flows, two coaxial spools. SI throughout. See SOURCES.md for
 * the distinction between published dimensions and this illustrative cycle. */
export const AIR = { cp: 1004.5, gamma: 1.4, R: 287 }
export const GAS = { cp: 1150, gamma: 1.33, R: (1150 * 0.33) / 1.33 }
export const FAN_RADIUS = (128 * 0.0254) / 2
export const LENGTH = 7.281
export const ROWS = { fanBlades: 22, booster: 4, compressor: 9, high: 2, low: 6, nozzlePairs: 30 }
export const REFERENCE = {
	bypass: 9,
	overall: 42,
	flow: 1641,
	burner: 1730,
	fan: 1.58,
	lowRpm: 2355,
	highRpm: 9332,
}
export const FUEL_HEAT = 42.8e6
export const BURN_EFFICIENCY = 0.99
export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x))
export const mix = (a: number, b: number, f: number) => a + (b - a) * f
export const smooth = (f: number) => clamp(f) ** 2 * (3 - 2 * clamp(f))

export type EngineSettings = {
	throttle: number
	altitude: number
	mach: number
	bypass: number
	compressorRatio: number
	compressorEfficiency: number
}
export const DEFAULT_SETTINGS: EngineSettings = {
	throttle: 1,
	altitude: 0,
	mach: 0,
	bypass: REFERENCE.bypass,
	compressorRatio: REFERENCE.overall / REFERENCE.fan,
	compressorEfficiency: 0.88,
}

export function atmosphere(altitude: number) {
	const h = clamp(altitude, 0, 12000)
	const temperature = h <= 11000 ? 288.15 - 0.0065 * h : 216.65
	const pressure =
		h <= 11000
			? 101325 * (temperature / 288.15) ** 5.25588
			: 22632.06 * Math.exp((-(h - 11000) * 9.80665) / (AIR.R * temperature))
	return { temperature, pressure, density: pressure / (AIR.R * temperature) }
}

/** Effective exit area follows mass flow. A choked convergent nozzle also
 * pushes via the pressure difference across its exit plane. */
export function nozzle(t: number, p: number, ambient: number, massFlow: number, gas = AIR) {
	if (p <= ambient || massFlow <= 0) return { speed: 0, pressure: ambient, area: 0, pressureThrust: 0, choked: false }
	const criticalRatio = ((gas.gamma + 1) / 2) ** (gas.gamma / (gas.gamma - 1))
	const choked = p / ambient >= criticalRatio
	const pressure = choked ? p / criticalRatio : ambient
	const ideal = t * (pressure / p) ** ((gas.gamma - 1) / gas.gamma)
	const speed = Math.sqrt(2 * 0.98 * gas.cp * (t - ideal))
	const staticTemperature = t - (speed * speed) / (2 * gas.cp)
	const density = pressure / (gas.R * staticTemperature)
	const area = massFlow / (density * speed)
	return { speed, pressure, area, pressureThrust: (pressure - ambient) * area, choked }
}

export function engineCycle(settings: EngineSettings) {
	const throttle = clamp(settings.throttle, 0.1, 1)
	const bpr = clamp(settings.bypass, 0, 12)
	const efficiency = clamp(settings.compressorEfficiency, 0.76, 0.94)
	const ambient = atmosphere(settings.altitude)
	const mach = clamp(settings.mach, 0, 0.85)
	const flightSpeed = mach * Math.sqrt(AIR.gamma * AIR.R * ambient.temperature)
	const ram = 1 + 0.5 * (AIR.gamma - 1) * mach ** 2
	const t2 = ambient.temperature * ram
	const p2 = ambient.pressure * ram ** (AIR.gamma / (AIR.gamma - 1)) * 0.995
	const spool = 0.3 + 0.7 * throttle
	const fanRatio = 1 + (REFERENCE.fan - 1) * spool ** 2
	const exponent = (AIR.gamma - 1) / AIR.gamma
	const t13 = t2 * (1 + (fanRatio ** exponent - 1) / 0.89)
	const p13 = p2 * fanRatio
	// The booster is mounted on the fan shaft. Allocate an intermediate
	// pressure, retaining the aggregate compressor efficiency from 13 to 3.
	const boosterRatio = 1 + 0.7 * spool ** 2
	const pressureRatio = 1 + (clamp(settings.compressorRatio, 8, 35) - 1) * spool ** 2
	const t25 = t13 * (1 + (boosterRatio ** exponent - 1) / efficiency)
	const p25 = p13 * boosterRatio
	const t3 = t13 * (1 + (pressureRatio ** exponent - 1) / efficiency)
	const p3 = p13 * pressureRatio
	const t4 = Math.max(t3 + 100, mix(850, REFERENCE.burner, throttle))
	const p4 = p3 * 0.95
	const fuelRatio = (GAS.cp * t4 - AIR.cp * t3) / (BURN_EFFICIENCY * FUEL_HEAT - GAS.cp * t4)
	const fanWork = AIR.cp * (t13 - t2)
	const boosterWork = AIR.cp * (t25 - t13)
	const compressorWork = AIR.cp * (t3 - t25)
	const t45 = t4 - compressorWork / ((1 + fuelRatio) * GAS.cp * 0.99)
	const p45 = p4 * Math.max(0.01, 1 - (t4 - t45) / (0.92 * t4)) ** (GAS.gamma / (GAS.gamma - 1))
	const t5 = t45 - (fanWork * (1 + bpr) + boosterWork) / ((1 + fuelRatio) * GAS.cp * 0.99)
	const p5 = p45 * Math.max(0.01, 1 - (t45 - t5) / (0.92 * t45)) ** (GAS.gamma / (GAS.gamma - 1))
	const coreFlow =
		(((REFERENCE.flow / (1 + REFERENCE.bypass)) * p2) / (101325 * 0.995)) * Math.sqrt(288.15 / t2) * spool
	const bypassFlow = coreFlow * bpr
	const coreNozzle = nozzle(t5, p5, ambient.pressure, coreFlow * (1 + fuelRatio), GAS)
	const fanNozzle = nozzle(t13, p13 * 0.98, ambient.pressure, bypassFlow)
	const coreThrust = coreFlow * ((1 + fuelRatio) * coreNozzle.speed - flightSpeed) + coreNozzle.pressureThrust
	const fanThrust = bypassFlow * (fanNozzle.speed - flightSpeed) + fanNozzle.pressureThrust
	const thrust = coreThrust + fanThrust
	const fuelFlow = coreFlow * fuelRatio
	const state = (temperature: number, pressure: number) => ({ temperature, pressure })
	const inlet = state(t2, p2),
		fan = state(t13, p13),
		booster = state(t25, p25)
	const compressor = state(t3, p3),
		burner = state(t4, p4),
		hpt = state(t45, p45),
		lpt = state(t5, p5)
	return {
		ambient,
		flightSpeed,
		fanRatio,
		pressureRatio,
		fuelRatio,
		coreFlow,
		bypassFlow,
		fuelFlow,
		coreThrust,
		fanThrust,
		thrust,
		inlet,
		fan,
		booster,
		compressor,
		burner,
		hpt,
		lpt,
		coreNozzle,
		fanNozzle,
		compressorPower: coreFlow * compressorWork,
		boosterPower: coreFlow * boosterWork,
		fanPower: coreFlow * (1 + bpr) * fanWork,
		hptPower: coreFlow * (1 + fuelRatio) * GAS.cp * (t4 - t45) * 0.99,
		lptPower: coreFlow * (1 + fuelRatio) * GAS.cp * (t45 - t5) * 0.99,
		lowRpm: REFERENCE.lowRpm * spool,
		highRpm: REFERENCE.highRpm * (0.46 + 0.54 * throttle),
		feasible: t5 > ambient.temperature && p5 > ambient.pressure && thrust > 0,
	}
}
export type Cycle = ReturnType<typeof engineCycle>
export const DESIGN = engineCycle(DEFAULT_SETTINGS)

/** Equal pressure steps on a logarithmic scale within each compressor.
 * The intermediate enthalpy curve meets both shaft balances exactly. */
export function compressorStages(cycle: Cycle) {
	const { fan, booster, compressor } = cycle
	const row = (start: Cycle['inlet'], end: Cycle['inlet'], count: number) => {
		const ratio = end.pressure / start.pressure
		const exponent = (AIR.gamma - 1) / AIR.gamma
		const fraction = (n: number) => (ratio ** ((exponent * n) / count) - 1) / (ratio ** exponent - 1)
		return Array.from({ length: count }, (_, i) => ({
			temperature: mix(start.temperature, end.temperature, fraction(i + 1)),
			pressure: start.pressure * ratio ** ((i + 1) / count),
			power: cycle.coreFlow * AIR.cp * (end.temperature - start.temperature) * (fraction(i + 1) - fraction(i)),
		}))
	}
	return [...row(fan, booster, ROWS.booster), ...row(booster, compressor, ROWS.compressor)]
}
