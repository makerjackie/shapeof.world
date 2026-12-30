import * as T from 'three'
import { BOOST, HPC, HPT, INNER, LPT, OUTER, radius, type Profile } from './airway'
import {
	Batch,
	Finish,
	add,
	aroundX,
	cross,
	finish,
	normal,
	radial,
	scale,
	shade,
	sub,
	TAU,
	type Metal,
	type Point,
} from './geometry'
import { FAN_RADIUS, mix, ROWS } from './model'

const carbon = finish('#303234', 0.35, 0.3, Finish.carbon)
const silver = finish('#b3b5b6', 0.29, 0.76, Finish.compressor)
const nozzle = finish('#87745a', 0.36, 0.81, Finish.turbine)
const hot = finish('#b4925a', 0.36, 0.75, Finish.hotBlade)
const guide = finish('#899292', 0.43, 0.64, Finish.strut, 0.69)
const lead: Profile = [
	[0, 0],
	[0.24, -0.012],
	[0.56, 0.125],
	[0.76, 0.174],
	[0.89, 0.128],
	[0.975, 0.014],
	[1, -0.083],
]
const sweep: Profile = [
	[0, 0.682],
	[0.35, 0.768],
	[0.58, 0.734],
	[0.78, 0.677],
	[0.93, 0.61],
	[1, 0.601],
]

/** Closed airfoil, lofted along the span. Cosine-spaced chord stations
 * concentrate triangles at the nose. Explicit derivatives keep the
 * thin rim smooth under the moving window reflection. */
type Foil = (s: number, u: number, side: number) => Point
export function blade(fn: Foil, mat: Metal, spans: number, chords: number) {
	const part = new Batch()
	const rows = spans + 1,
		columns = chords + 1
	for (const side of [1, -1]) {
		for (let j = 0; j <= spans; j++)
			for (let i = 0; i <= chords; i++) {
				const s = 0.5 - 0.5 * Math.cos((Math.PI * j) / spans)
				const u = 0.5 - 0.5 * Math.cos((Math.PI * i) / chords)
				const p = fn(s, u, side)
				const dy = sub(fn(Math.min(1, s + 0.001), u, side), fn(Math.max(0, s - 0.001), u, side))
				const du = sub(fn(s, Math.min(1, u + 0.0002), side), fn(s, Math.max(0, u - 0.0002), side))
				const n = normal(scale(cross(dy, du), side))
				const k = part.count
				part.vertex(p, n, mat, u, s)
				if (i && j) part.join(k - columns - 1, k - 1, k - columns, k)
			}
	}
	// A chord-wise ribbon closes each end. Both skins already meet at the nose and tail.
	const half = rows * columns
	for (const edge of [0, spans])
		for (let i = 0; i < chords; i++) {
			const k = columns * edge + i
			part.join(k, k + 1, half + k, half + k + 1)
		}
	return part.geometry()
}
export function thickness(u: number) {
	return 5 * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4)
}

export function fanPoint(s: number, u: number, side: number) {
	const r = mix(0.43, FAN_RADIUS, s)
	const pitch = mix(0.29, 1.145, Math.sqrt(s))
	const chord = 0.442 + s * 0.16 + Math.sin(s * Math.PI) * 0.016
	const camber = chord * (0.085 - 0.024 * s) * 4 * u * (1 - u)
	const offset = camber + side * thickness(u) * (0.064 - 0.035 * s)
	const x = radius(sweep, s) + Math.cos(pitch) * u * chord - Math.sin(pitch) * offset
	const tangent = radius(lead, s) + Math.sin(pitch) * u * chord + Math.cos(pitch) * offset
	return radial(x, r, tangent / r)
}

export function fanGeometry() {
	return blade(fanPoint, carbon, 26, 20)
}

export function outletGuides(material: T.Material) {
	const shape = blade(
		(s, u, side) => {
			const r = mix(0.819, 1.628, s)
			return radial(
				1.46 + 0.21 * s + 0.256 * u,
				r,
				(0.07 * s - 0.14 * u + 0.048 * Math.sin(Math.PI * u) + side * 0.028 * thickness(u)) / r,
			)
		},
		guide,
		4,
		7,
	)
	return aroundX(shape, material, 42, 0.014)
}

export function rows(low: T.Group, high: T.Group, fixed: T.Group, material: T.Material) {
	function stage(range: readonly [number, number], count: number, start: number, group: T.Group, turbine = false) {
		const width = (range[1] - range[0]) / count
		for (let j = 0; j < count; j++)
			for (const vane of [false, true]) {
				const blades = start + 2 * j + (vane ? 5 : 0)
				const x = range[0] + width * (j + (vane === turbine ? 0.25 : 0.75))
				const inner = radius(INNER, x),
					outer = radius(OUTER, x)
				const pitch = ((inner + outer) * Math.PI) / blades
				const tint = !turbine ? silver : range === HPT && !vane ? hot : nozzle
				const mat = shade(tint, (vane ? 0.65 : 1.12) * (1 + Math.sin(j * 4) * 0.06))
				const geometry = blade(
					(s, u, side) => {
						const sideLean = vane ? -1 : 1
						const axial = x + width * ((u - 0.5) * (0.44 - 0.085 * s) + (s - 0.5) * 0.036)
						const r = mix(radius(INNER, axial), radius(OUTER, axial), s)
						const z =
							sideLean * pitch * ((u - 0.5) * (0.52 + 0.41 * s) + (turbine ? 0.32 : 0.18) * Math.sin(Math.PI * u))
						return radial(axial, r, (z + side * pitch * 0.19 * thickness(u)) / r)
					},
					mat,
					3,
					5,
				)
				const obj = aroundX(geometry, material, blades, j * 0.82 + +vane * 0.043)
				;(vane ? fixed : group).add(obj)
			}
	}
	stage(BOOST, ROWS.booster, 32, low)
	stage(HPC, ROWS.compressor, 40, high)
	stage(HPT, ROWS.high, 49, high, true)
	stage(LPT, ROWS.low, 54, low, true)
}

/** The retaining ring, bolt heads and individual, slightly raised platforms
 * all run with the fan. */
export function spinnerHardware(material: T.Material) {
	const part = new Batch()
	const steel = finish('#999992', 0.26, 0.81)
	const rubber = finish('#1b1c1e', 0.57, 0.25)
	const dark = finish('#3a3939', 0.41, 0.52)
	const a = (-TAU / ROWS.fanBlades) * 0.5
	part.lathe(
		[
			[0.722, 0.452],
			[0.735, 0.456],
			[0.997, 0.498],
			[1.104, 0.51],
		],
		dark,
		6,
		0.45,
		a,
		TAU / ROWS.fanBlades - 0.006,
	)
	const c = radial(0.555, 0.421, a * 0.47),
		axis = normal(radial(-0.32, 1, a * 0.47))
	const at = (v: number) => add(c, scale(axis, v))
	part.rod(at(-0.01), at(0.007), 0.019, rubber, 12)
	part.rod(at(0.007), at(0.009), 0.015, steel, 12)
	part.rod(at(0.009), at(0.0099), 0.007, rubber, 6)
	return aroundX(part.geometry(), material, ROWS.fanBlades)
}
