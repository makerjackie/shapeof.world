import { AIR, GAS, DESIGN, FAN_RADIUS, LENGTH, ROWS, clamp, mix, smooth, compressorStages } from './model.ts'

export const AXIS = 2.45
export const DIVIDER = 1.26
export const BYPASS_EXIT = 4.26
export const CORE_EXIT = 5.94
export const SEED = -1.511
export const SLOW = 120
export const FLOW = DESIGN.coreFlow + DESIGN.bypassFlow
export const CORE_SHARE = DESIGN.coreFlow / FLOW
export const SHROUD = FAN_RADIUS + 0.013
export const BOOST = [1.32, 2.02] as const
export const HPC = [2.32, 3.36] as const
export const BURN = [3.4, 3.99] as const
export const HPT = [4, 4.35] as const
export const LPT = [4.4, 5.43] as const

export type Section = [x: number, radius: number]
export type Profile = readonly Section[]
/** Shape-preserving Hermite interpolation avoids little bumps at the lip
 * and through the narrowest stages. The lathe and the flow use these same walls. */
export function radius(table: Profile, x: number): number {
	const last = table.length - 1
	if (x <= table[0][0]) return table[0][1]
	if (x >= table[last][0]) return table[last][1]
	let j = 1
	while (table[j][0] < x) j++
	const [x0, y0] = table[j - 1],
		[x1, y1] = table[j]
	const slope = (i: number) => (table[i][1] - table[i - 1][1]) / (table[i][0] - table[i - 1][0])
	const tangent = (i: number) => {
		if (i === 0 || i === last) return slope(i || 1)
		const a = slope(i),
			b = slope(i + 1)
		return a * b <= 0 ? 0 : (2 * a * b) / (a + b)
	}
	const f = (x - x0) / (x1 - x0)
	return mix(y0, y1, smooth(f)) + (x1 - x0) * f * (1 - f) * ((1 - f) * tangent(j - 1) - f * tangent(j))
}
export function sample(profile: Profile, from: number, to: number, n: number): Section[] {
	return Array.from({ length: n + 1 }, (_, i) => {
		const x = mix(from, to, i / n)
		return [x, radius(profile, x)]
	})
}

const annulus = (a: number, b: number) => Math.PI * (b * b - a * a)
const outer = (a: number, area: number) => Math.sqrt(a * a + area / Math.PI)
export const SPINNER: Profile = [
	[0, 0],
	[0.003, 0.036],
	[0.015, 0.078],
	[0.045, 0.137],
	[0.092, 0.192],
	[0.155, 0.248],
	[0.28, 0.323],
	[0.42, 0.382],
	[0.6, 0.43],
	[0.72, 0.45],
	[1, 0.495],
	[1.26, 0.535],
]
const hotLip = outer(0.465, DESIGN.coreNozzle.area)
export const OUTER_COWL: Profile = [
	[-0.775, 1.724],
	[-0.765, 1.762],
	[-0.73, 1.81],
	[-0.655, 1.854],
	[-0.495, 1.898],
	[-0.22, 1.932],
	[0.68, 1.961],
	[1.6, 1.941],
	[2.3, 1.871],
	[3.12, 1.728],
	[3.81, 1.58],
	[BYPASS_EXIT, outer(0.815, DESIGN.fanNozzle.area) + 0.03],
]
export const DUCT: Profile = [
	[-2.2, 2.14],
	[SEED, 1.935],
	[-0.775, 1.724],
	[-0.765, 1.693],
	[-0.728, 1.657],
	[-0.63, 1.623],
	[-0.465, 1.612],
	[0.13, 1.626],
	[0.61, SHROUD],
	[1.22, SHROUD],
	[1.62, 1.628],
	[2.39, 1.596],
	[3.22, 1.558],
	[3.9, 1.503],
	[BYPASS_EXIT, outer(0.815, DESIGN.fanNozzle.area)],
]
export const CASE: Profile = [
	[DIVIDER, 0.775],
	[1.275, 0.79],
	[1.34, 0.805],
	[1.9, 0.861],
	[2.52, 0.882],
	[3.29, 0.86],
	[3.95, 0.821],
	[BYPASS_EXIT, 0.815],
	[4.93, 0.872],
	[5.38, 0.869],
	[5.62, 0.815],
	[CORE_EXIT, hotLip + 0.021],
]
// The gooseneck between the booster and the high-pressure compressor
// brings air back towards the shaft. The hub grows again under the combustor.
export const INNER: Profile = [
	[DIVIDER, 0.535],
	[1.58, 0.565],
	[1.94, 0.526],
	[2.1, 0.45],
	[2.32, 0.322],
	[2.51, 0.344],
	[2.9, 0.394],
	[3.21, 0.418],
	[3.36, 0.422],
	[3.44, 0.384],
	[3.68, 0.319],
	[3.9, 0.364],
	[4.01, 0.397],
	[4.34, 0.406],
	[4.52, 0.409],
	[5.03, 0.467],
	[5.43, 0.494],
	[5.76, 0.486],
	[CORE_EXIT, 0.465],
	[6.3, 0.414],
	[6.63, 0.338],
	[7.04, 0.18],
	[LENGTH, 0.082],
]
export const OUTER: Profile = [
	[DIVIDER, 0.775],
	[1.28, 0.76],
	[1.67, 0.733],
	[1.94, 0.673],
	[2.12, 0.579],
	[2.32, 0.502],
	[2.62, 0.484],
	[3.04, 0.47],
	[3.36, 0.46],
	[3.5, 0.514],
	[3.66, 0.556],
	[3.91, 0.5],
	[4.01, 0.483],
	[4.34, 0.536],
	[4.53, 0.59],
	[5.02, 0.733],
	[5.43, 0.793],
	[5.68, 0.751],
	[CORE_EXIT, hotLip],
]

const stages = compressorStages(DESIGN)
const cycle = DESIGN
const taps = [
	{ x: 0.71, ...cycle.inlet },
	{ x: 1.16, ...cycle.fan },
	{ x: BOOST[0], ...cycle.fan },
	...stages.map((stage, i) => ({
		x: i < ROWS.booster ? mix(...BOOST, (i + 1) / ROWS.booster) : mix(...HPC, (i + 1 - ROWS.booster) / ROWS.compressor),
		...stage,
	})),
	{ x: BURN[0], ...cycle.compressor },
	{ x: BURN[1], ...cycle.burner },
	{ x: HPT[1], ...cycle.hpt },
	{ x: LPT[1], ...cycle.lpt },
]

/** Subsonic branch of the compressible mass-flow function.
 * Solve for the static state instead of using stagnation density for speed. */
export function subsonic(mass: number, area: number, t: number, p: number, gas = AIR) {
	const demand = mass / area,
		{ gamma, R } = gas
	const constant = p * Math.sqrt(gamma / (R * t))
	let a = 0,
		b = 1
	for (let j = 0; j < 28; j++) {
		const m = 0.5 * (a + b)
		const flux = constant * m * (1 + (gamma - 1) * m * m * 0.5) ** (-(gamma + 1) / (2 * (gamma - 1)))
		if (flux < demand) a = m
		else b = m
	}
	const mach = 0.5 * (a + b)
	const temperature = t / (1 + (gamma - 1) * mach * mach * 0.5)
	const density = (p * (temperature / t) ** (gamma / (gamma - 1))) / (R * temperature)
	return { speed: mach * Math.sqrt(gamma * R * temperature), density, mach }
}

/** Annuli just upstream of the splitter deform smoothly from equal
 * inlet mass flux into their respective ducts. No arbitrary path splines. */
export function walls(x: number, core: boolean) {
	if (x < DIVIDER) {
		const root = radius(SPINNER, x),
			tip = radius(DUCT, x)
		const from = outer(root, CORE_SHARE * annulus(root, tip))
		const middle = mix(from, OUTER[0][1], smooth((x - 0.78) / (DIVIDER - 0.78)))
		return core ? [root, middle] : [middle, tip]
	}
	if (core) {
		const hub = radius(INNER, x)
		return [hub, x < CORE_EXIT ? radius(OUTER, x) : outer(hub, cycle.coreNozzle.area)]
	}
	const cowl = radius(CASE, x)
	return [cowl, x < BYPASS_EXIT ? radius(DUCT, x) : outer(cowl, cycle.fanNozzle.area)]
}

export function flowAt(x: number, core: boolean) {
	const [inner, outer] = walls(x, core)
	const area = annulus(inner, outer)
	const burned = core ? smooth((x - BURN[0]) / (BURN[1] - BURN[0])) : 0
	const mass = core ? cycle.coreFlow + cycle.fuelFlow * burned : cycle.bypassFlow
	const { speed: exitSpeed } = core ? DESIGN.coreNozzle : DESIGN.fanNozzle
	const exit = core ? CORE_EXIT : BYPASS_EXIT
	if (x >= exit) return { inner, outer, area, mass, speed: exitSpeed, density: mass / (area * exitSpeed) }
	let i = 1
	while (i + 1 < taps.length && x > taps[i].x) i++
	const a = taps[i - 1],
		b = taps[i],
		k = clamp((x - a.x) / (b.x - a.x))
	const totalT = !core && x > DIVIDER ? cycle.fan.temperature : mix(a.temperature, b.temperature, k)
	// Downstream of the last rotor the total state stays constant, apart
	// from bypass duct loss and a small total pressure loss at each nozzle.
	const totalP =
		!core && x > DIVIDER
			? cycle.fan.pressure * (1 - 0.02 * smooth((x - DIVIDER) / (exit - DIVIDER)))
			: a.pressure * (b.pressure / a.pressure) ** k
	const gas = burned === 0 ? AIR : { ...GAS, R: mix(AIR.R, GAS.R, burned), gamma: mix(AIR.gamma, GAS.gamma, burned) }
	const { speed, density } = subsonic(mass, area, totalT, totalP, gas)
	return { inner, outer, area, mass, speed, density }
}

export const streamRadius = (near: number, far: number, share: number) => Math.sqrt(mix(near * near, far * far, share))
export const seedRadius = (share: number) => Math.sqrt(share) * radius(DUCT, SEED)
export const seedShare = (r: number) => clamp((r / radius(DUCT, SEED)) ** 2)

/** Pre-integrate parcel arrival times, including the slowdown, once per duct.
 * All particles in one cross-section share the local axial velocity. */
export function travel(core: boolean) {
	const start = -2.2,
		end = core ? 7.78 : 6.62
	const samples = 480,
		dx = (end - start) / samples
	const times: number[] = [],
		sections: ReturnType<typeof flowAt>[] = []
	for (let i = 0; i <= samples; i++) {
		const section = flowAt(start + i * dx, core)
		sections.push(section)
		times.push(i ? times[i - 1] + dx * SLOW * 0.5 * (1 / sections[i - 1].speed + 1 / section.speed) : 0)
	}
	return { start, dx, sections, times, duration: times[samples] }
}
