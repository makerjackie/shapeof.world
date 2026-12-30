import * as T from 'three'
import {
	BOOST,
	BYPASS_EXIT,
	CASE,
	CORE_EXIT,
	DIVIDER,
	DUCT,
	HPT,
	HPC,
	INNER,
	LPT,
	OUTER,
	OUTER_COWL,
	SPINNER,
	radius,
	sample,
	type Profile,
	type Section,
} from './airway'
import { fanGeometry, outletGuides, rows, spinnerHardware } from './blades'
import { Batch, Finish, TAU, add, aroundX, finish, radial, scale, shade, type Metal, type Point } from './geometry'
import { LENGTH, mix, ROWS } from './model'

const pearl = finish('#e2e1db', 0.245, 0.24, Finish.paint)
const aluminium = finish('#b9c3cc', 0.22, 0.982, Finish.lip)
const liner = finish('#585859', 0.55, 0.49, Finish.liner)
const nickel = finish('#998771', 0.32, 0.79, Finish.nickel)
const graphite = finish('#414141', 0.37, 0.69, Finish.drum)
const invar = finish('#9d9b91', 0.31, 0.8, Finish.drum)
const gasket = finish('#181818', 0.54, 0.22)
const silver = finish('#b3afaa', 0.29, 0.84)
const red = finish('#ae2c19', 0.43, 0.55, Finish.cut)
const iron = finish('#78716c', 0.32, 0.75, Finish.web)
const reverse = (a: Profile) => [...a].reverse()
const bend = (a: Profile, by: number): Section[] => a.map(([x, r]) => [x, r + by])

function cowl(fixed: Batch, face: Batch) {
	// Rounded, polished leading lip turns continuously into the acoustic liner.
	const throat = -0.407
	const outside = sample(OUTER_COWL, -0.737, throat, 8)
	const inside = sample(DUCT, -0.73, throat, 7)
	const nose: Profile = [
		...reverse(inside),
		[-0.75, 1.672],
		[-0.768, 1.699],
		[-0.774, 1.718],
		[-0.775, 1.73],
		[-0.771, 1.75],
		[-0.763, 1.77],
		[-0.752, 1.79],
		...outside,
	]
	fixed.lathe(nose, aluminium, 160, 0.55)

	for (const [a, b, col] of [
		[throat, 0.68, 1],
		[0.68, 1.894, 0.96],
		[1.894, 3.147, 1],
		[3.147, 4.187, 0.935],
		[4.187, BYPASS_EXIT, 0.84],
	]) {
		const r = radius(OUTER_COWL, a),
			t = radius(OUTER_COWL, b)
		fixed.lathe(
			[
				[a, r - 0.009],
				[a + 0.004, r - 0.003],
				...sample(OUTER_COWL, a + 0.011, b - 0.009, 6),
				[b - 0.003, t - 0.004],
				[b, t - 0.011],
			],
			shade(a > 4 ? aluminium : pearl, col),
			128,
			0.44,
		)
		fixed.lathe(
			[
				[a - 0.006, r - 0.008],
				[a + 0.007, r - 0.008],
			],
			gasket,
			128,
		)
	}
	fixed.lathe(
		[
			[BYPASS_EXIT, radius(OUTER_COWL, BYPASS_EXIT) - 0.011],
			[BYPASS_EXIT + 0.001, radius(DUCT, BYPASS_EXIT) + 0.003],
			[BYPASS_EXIT - 0.004, radius(DUCT, BYPASS_EXIT)],
		],
		aluminium,
		128,
	)
	for (const [a, b, col] of [
		[throat, 0.43, 1],
		[0.43, 0.53, 0.53],
		[0.53, 1.27, 0.47],
		[1.27, 1.56, 0.66],
		[1.56, 2.13, 0.44],
		[2.13, 3.88, 0.6],
		[3.88, BYPASS_EXIT, 1],
	]) {
		const mat = a === 0.43 || a === 3.88 ? aluminium : liner
		fixed.lathe(sample(DUCT, b, a, 8), shade(mat, col), 128)
	}
	for (const x of [0.43, 0.527, 1.258, 1.56, 2.133, 3.874]) {
		const r = radius(DUCT, x)
		fixed.lathe(
			[
				[x + 0.014, r + 0.002],
				[x + 0.01, r - 0.002],
				[x - 0.009, r - 0.002],
				[x - 0.014, r + 0.002],
			],
			x < 1 ? graphite : invar,
			128,
			0.6,
		)
	}

	// Section faces have a painted perimeter and a recessed honeycomb.
	face.cap(
		[...nose, ...sample(OUTER_COWL, throat + 0.002, BYPASS_EXIT, 40), ...sample(DUCT, BYPASS_EXIT, throat + 0.002, 40)],
		red,
	)
	for (const [a, b] of [
		[-0.59, 0.47],
		[0.565, 1.283],
		[1.4, 1.84],
		[1.95, 2.68],
		[2.77, 3.24],
		[3.33, 3.86],
	]) {
		const thick = a > 3 ? 0.026 : 0.043
		const p = bend(sample(OUTER_COWL, a, b, 12), -thick)
		const q = bend(sample(DUCT, b, a, 12), thick)
		face.cap([...p, ...q], shade(graphite, 0.55), 0.002)
		for (let i = 0; i < 12; i++) {
			const x = mix(a, b, (i + 0.5) / 12),
				h = mix(a, b, (i + 0.8) / 12)
			const left = radius(DUCT, x) + thick,
				right = radius(OUTER_COWL, h) - thick
			face.cap(
				[
					[x, left],
					[x + 0.007, left],
					[h + 0.007, right],
					[h, right],
				],
				iron,
				0.003,
			)
		}
	}
	// Narrow external sheet-metal hinges & flush inspection latches.
	for (const a of [-2.23, 2.23, Math.PI]) {
		const n = radial(0, 1, a),
			t = radial(0, 1, a + Math.PI / 2)
		const axes: Point[] = [[1, 0, 0], n, t]
		for (const x of [0.78, 1.04, 1.5, 1.79, 2.02, 2.92]) {
			const p = radial(x, radius(OUTER_COWL, x) + 0.002, a)
			fixed.block(p, [0.096, 0.018, 0.051], graphite, 0.004, axes)
			fixed.block(add(p, scale(n, 0.011)), [0.084, 0.009, 0.041], silver, 0.002, axes)
		}
	}
}

function noseCone(rotor: Batch, face: Batch) {
	const black = finish('#26262a', 0.325, 0.34, Finish.spinner)
	const cone = [...SPINNER.slice(0, 4), ...sample(SPINNER, 0.071, 0.47, 13)]
	rotor.lathe(cone, black, 128)
	rotor.lathe(
		[[0.47, 0.395], [0.478, 0.396], [0.484, 0.401], ...sample(SPINNER, 0.496, 0.63, 6)],
		shade(black, 0.98),
		128,
	)
	rotor.lathe([[0.626, 0.44], [0.635, 0.442], [0.641, 0.443], ...sample(SPINNER, 0.65, 1.26, 9)], graphite, 120)
	rotor.lathe(
		[
			[0.47, 0.392],
			[0.48, 0.394],
			[0.49, 0.396],
		],
		gasket,
		120,
	)
	face.cap([...SPINNER, [1.26, 0.025], [0, 0.001]], iron)
	face.cap(
		[
			[0.049, 0.018],
			[0.095, 0.138],
			[0.21, 0.237],
			[0.47, 0.343],
			[0.61, 0.344],
			[0.61, 0.018],
		],
		gasket,
		0.003,
	)
	face.cap(
		[
			[0.77, 0.179],
			[0.8, 0.319],
			[0.92, 0.42],
			[1.11, 0.45],
			[1.19, 0.23],
			[0.97, 0.137],
		],
		graphite,
		0.003,
	)
}

function fairing(outer: Batch, face: Batch) {
	const p = sample(CASE, DIVIDER + 0.05, CORE_EXIT, 42)
	const ring: Profile = [
		[1.312, 0.758],
		[1.281, 0.76],
		[1.267, 0.766],
		[DIVIDER, 0.775],
		[1.264, 0.783],
		[1.285, 0.795],
		...p,
	]
	outer.lathe(ring.slice(0, 11), aluminium, 96, 0.36)
	outer.lathe(ring.slice(10, 28), shade(invar, 0.68), 96)
	outer.lathe(ring.slice(27, 40), nickel, 96)
	outer.lathe(ring.slice(39), shade(nickel, 0.73), 96)
	const tail = sample(INNER, 5.43, LENGTH, 22)
	// Hollow centrebody, including the rolled rim and dark opening.
	tail.push([LENGTH + 0.001, 0.077], [LENGTH - 0.004, 0.072])
	outer.lathe(
		[
			[LENGTH - 0.004, 0.072],
			[LENGTH - 0.09, 0.071],
			[LENGTH - 0.16, 0.066],
			[LENGTH - 0.16, 0],
		],
		shade(gasket, 0.31),
		48,
	)
	outer.lathe(tail, shade(nickel, 0.72), 96, 0.68)
	for (const x of [1.93, 2.21, 2.81, 3.68, 4.16, 4.78, 5.51, 5.69]) {
		outer.band(x, radius(CASE, x) - 0.008, 0.038, 0.013, x < 4 ? graphite : invar, 96)
	}
	for (const x of [5.64, 6.05]) outer.band(x, radius(INNER, x) - 0.009, 0.036, 0.012, graphite, 80)
	const y = radius(OUTER, CORE_EXIT)
	outer.lathe(
		[
			[CORE_EXIT, y + 0.021],
			[CORE_EXIT + 0.006, y + 0.014],
			[CORE_EXIT + 0.005, y + 0.006],
			[CORE_EXIT, y],
		],
		silver,
		96,
		0.4,
	)
	face.cap([...ring, ...sample(OUTER, CORE_EXIT, DIVIDER + 0.056, 58)], red)
	// Slender wall round the core, opening onto its service bays.
	for (const [a, b] of [
		[1.77, 2.077],
		[2.155, 2.34],
		[2.431, 3.29],
		[3.38, 3.976],
		[4.066, 4.338],
		[4.448, 5.18],
	]) {
		face.cap(
			[...bend(sample(CASE, a, b, 15), -0.026), ...bend(sample(OUTER, b, a, 15), 0.031)],
			shade(graphite, 0.41),
			0.002,
		)
	}
	face.cap([...tail, [LENGTH - 0.245, 0.057], [LENGTH - 0.344, 0.001], [5.43, 0.001]], iron)
	face.cap(
		[
			[5.49, 0.042],
			[5.49, 0.43],
			[5.92, 0.435],
			[6.29, 0.386],
			[6.63, 0.312],
			[7.04, 0.152],
			[7.202, 0.092],
			[6.908, 0.044],
		],
		shade(graphite, 0.58),
		0.002,
	)
	face.cap(
		[
			[5.85, 0.04],
			[5.88, 0.055],
			[5.92, 0.43],
			[5.86, 0.432],
		],
		silver,
		0.004,
	)
}

function internals(casing: Batch, face: Batch, drum: Batch) {
	const path = sample(OUTER, DIVIDER, CORE_EXIT, 90)
	casing.lathe(reverse(path), shade(invar, 0.45), 64)
	const hub = sample(INNER, DIVIDER, 5.43, 84)
	drum.lathe(hub, shade(invar, 0.62), 64)
	face.cap([...hub, [5.43, 0.017], [DIVIDER, 0.017]], shade(graphite, 0.53))
	face.cap([...hub, ...bend(reverse(hub), -0.028)], silver, 0.002)

	// Turned disks taper to a narrow web and flare again at the blade root.
	for (const [range, count, turbine] of [
		[BOOST, ROWS.booster, false],
		[HPC, ROWS.compressor, false],
		[HPT, ROWS.high, true],
		[LPT, ROWS.low, true],
	] as const) {
		const step = (range[1] - range[0]) / count
		for (let j = 0; j < count; j++) {
			const x = range[0] + step * (j + (turbine ? 0.75 : 0.25)),
				w = step * 0.32
			const h = radius(INNER, x),
				rim = radius(OUTER, x)
			const r = range === HPC || range === HPT ? 0.158 : 0.096
			face.cap(
				[
					[x - w, r],
					[x - w * 1.1, r + 0.046],
					[x - w * 0.36, r + 0.088],
					[x - w * 0.29, h - 0.084],
					[x - w, h - 0.045],
					[x - w, h - 0.024],
					[x + w, h - 0.024],
					[x + w, h - 0.045],
					[x + w * 0.32, h - 0.084],
					[x + w * 0.44, r + 0.075],
					[x + w, r + 0.047],
					[x + w, r],
				],
				turbine ? nickel : iron,
				0.004,
				0.0046,
			)
			const mat = turbine ? shade(nickel, 0.83) : silver
			// Blade platforms and the small feet on the face of each disk.
			face.cap(
				[
					[x - w * 1.23, h - 0.052],
					[x - w * 0.78, h - 0.013],
					[x + w * 0.83, h - 0.013],
					[x + w * 1.21, h - 0.052],
				],
				mat,
				0.006,
				0.004,
			)
			face.cap(
				[
					[x - w * 0.69, h - 0.042],
					[x - w * 0.58, h - 0.02],
					[x + w * 0.6, h - 0.02],
					[x + w * 0.73, h - 0.042],
				],
				graphite,
				0.007,
			)
			face.cap(
				[
					[x - w * 0.74, r + 0.018],
					[x - w * 0.66, r + 0.03],
					[x + w * 0.66, r + 0.03],
					[x + w * 0.74, r + 0.018],
				],
				mat,
				0.008,
			)
			face.cap(
				[
					[x - w, rim + 0.012],
					[x - w, rim + 0.046],
					[x + w, rim + 0.046],
					[x + w, rim + 0.012],
				],
				mat,
				0.005,
			)
			const c = radius(CASE, x)
			if (c - rim > 0.17) {
				face.cap(
					[
						[x - w * 0.26, rim + 0.036],
						[x - w * 0.14, rim + 0.116],
						[x + w * 0.6, rim + 0.116],
						[x + w * 0.9, rim + 0.036],
					],
					iron,
					0.006,
				)
				// Housing studs are retained on the newly exposed face.
				for (const sign of [-1, 1]) {
					const y = (rim + 0.126) * sign
					face.rod([x, y, 0.006], [x, y, 0.044], 0.018, mat, 6)
					face.rod([x, y, 0.044], [x, y, 0.049], 0.011, graphite, 6)
					face.rod([x - w, y, 0.02], [x + w, y, 0.02], 0.011, mat, 8)
				}
			}
		}
	}
	// Cut plane through the concentric shafts and bearing races.
	const shaft = finish('#b7b9b9', 0.255, 0.91, Finish.turned)
	face.rod([0.631, 0, 0], [5.47, 0, 0], 0.041, shade(graphite, 0.76), 16)
	for (const [a, b, r, t] of [
		[0.64, 5.47, 0.085, 0.042],
		[2.25, 4.39, 0.145, 0.042],
	]) {
		face.cap(
			[
				[a, r],
				[a + 0.035, r + 0.015],
				[b - 0.04, r + 0.015],
				[b, r],
				[b, r - t],
				[a, r - t],
			],
			shaft,
			0.011,
			0.008,
		)
		face.cap(
			[
				[a + 0.11, r - 0.004],
				[b - 0.136, r - 0.004],
				[b - 0.136, r + 0.005],
				[a + 0.11, r + 0.005],
			],
			iron,
			0.012,
		)
		for (const sign of [-1, 1])
			face.rod([a + 0.024, sign * (r - t + 0.009), 0.012], [b - 0.025, sign * (r - t + 0.009), 0.012], 0.009, shaft, 8)
	}
	for (const x of [1.192, 2.135, 4.388, 5.4]) {
		face.cap(
			[
				[x - 0.053, 0.092],
				[x - 0.053, 0.217],
				[x + 0.055, 0.217],
				[x + 0.055, 0.092],
			],
			iron,
			0.015,
		)
		for (const side of [1, -1]) {
			for (const j of [-1, 1]) {
				const y = side * (0.156 + j * 0.058)
				face.rod([x - 0.062, y, 0.024], [x + 0.062, y, 0.024], 0.011, shaft, 8)
			}
		}
		for (const side of [1, -1])
			for (let i = 0; i < 2; i++) {
				const y = (0.126 + 0.051 * i) * side
				face.rod([x, y, 0.016], [x, y, 0.035], 0.025, gasket, 12)
				face.rod([x, y, 0.035], [x, y, 0.05], 0.021, shaft, 12, true, 0.014)
				face.rod([x, y, 0.05], [x, y, 0.052], 0.009, graphite, 6)
			}
	}
	// Outer service pipes in the exposed jacket.
	for (const sign of [1, -1])
		for (let k = 0; k < 3; k++) {
			const y = sign * (0.715 + 0.029 * k)
			face.cable(
				[
					[1.94, y, -0.02],
					[2.14, y, 0.036],
					[2.42, y - sign * 0.047, 0.062],
					[2.81, y, 0.055],
					[3.24, y, 0.045],
					[3.45, y + sign * 0.011, 0.055],
					[3.93, y, 0.051],
					[4.41, y, 0.042],
					[4.76, y + 0.02 * sign, 0.02],
				],
				0.009,
				[invar, graphite, nickel][k],
			)
			for (const x of [2.79, 3.29, 3.87]) face.rod([x - 0.013, y, 0.05], [x + 0.013, y, 0.05], 0.015, silver, 8)
		}
	// Annular liner, individual shrouded swirler cups and the fuel manifold.
	for (const sign of [1, -1]) {
		const s = (r: number) => r * sign
		// Front frame, manifold elbows, split-line clamps and oil returns.
		for (const [x, a, b] of [
			[2.09, 0.61, 0.81],
			[2.38, 0.53, 0.82],
			[3.36, 0.496, 0.81],
			[4.03, 0.508, 0.79],
			[4.41, 0.59, 0.798],
		]) {
			const y = s(b)
			face.rod([x, s(a), 0.019], [x, y, 0.019], 0.016, graphite, 8)
			face.rod([x, s(a + 0.034), 0.019], [x, s(a + 0.053), 0.019], 0.024, silver, 8)
			face.rod([x, y, 0.016], [x, y, 0.046], 0.034, invar, 8)
			face.rod([x, y, 0.046], [x, y, 0.054], 0.017, gasket, 6)
		}
		face.cable(
			[
				[2.123, s(0.682), 0.037],
				[2.43, s(0.65), 0.043],
				[2.718, s(0.659), 0.059],
				[2.875, s(0.633), 0.074],
				[3.04, s(0.642), 0.082],
				[3.29, s(0.664), 0.078],
				[3.41, s(0.644), 0.065],
				[3.42, s(0.563), 0.036],
			],
			0.016,
			nickel,
			8,
		)
		face.cable(
			[
				[3.48, s(0.65), 0.028],
				[3.6, s(0.682), 0.036],
				[3.95, s(0.654), 0.062],
				[4.12, s(0.671), 0.053],
				[4.44, s(0.73), 0.065],
				[4.89, s(0.778), 0.054],
				[5.14, s(0.808), 0.022],
			],
			0.013,
			invar,
		)
		for (const x of [1.22, 1.65, 2.13, 4.19, 4.424, 5.12, 5.44]) {
			face.rod([x - 0.029, s(0.105), 0.019], [x + 0.029, s(0.105), 0.019], 0.013, shaft, 8)
		}
		if (sign === 1)
			face.cap(
				[
					[3.478, 0.414],
					[3.52, 0.35],
					[3.62, 0.332],
					[3.81, 0.363],
					[3.99, 0.395],
					[3.99, 0.407],
					[3.79, 0.381],
					[3.64, 0.351],
					[3.54, 0.378],
					[3.507, 0.429],
				],
				nickel,
				0.009,
			)
		if (sign === 1)
			face.cap(
				[
					[3.49, 0.466],
					[3.507, 0.451],
					[3.58, 0.505],
					[3.68, 0.53],
					[3.82, 0.514],
					[3.982, 0.469],
					[3.982, 0.486],
					[3.78, 0.542],
					[3.62, 0.545],
					[3.56, 0.526],
				],
				nickel,
				0.009,
			)
		face.rod([3.455, s(0.41), 0.019], [3.455, s(0.472), 0.019], 0.013, silver, 9)
		face.cable(
			[
				[3.46, s(0.469), 0.024],
				[3.458, s(0.572), 0.025],
				[3.494, s(0.613), 0.029],
				[3.782, s(0.615), 0.03],
			],
			0.016,
			nickel,
		)
		for (const r of [0.41, 0.474]) {
			face.rod([3.457, s(r), 0.019], [3.567, s(r), 0.019], 0.016, silver, 9, true, 0.029)
			face.rod([3.567, s(r), 0.019], [3.59, s(r), 0.019], 0.021, graphite, 9)
		}
	}
	casing.lathe(
		[
			[3.447, 0.444],
			[3.515, 0.505],
			[3.61, 0.539],
			[3.724, 0.544],
			[3.89, 0.503],
			[3.977, 0.476],
		],
		shade(nickel, 0.75),
		72,
	)
	// Each station has two swirler cups. The pair on the section plane
	// is drawn above. Keep the others back inside the jacket.
	for (let k = 1; k < ROWS.nozzlePairs; k++) {
		if (2 * k === ROWS.nozzlePairs) continue
		const a = (TAU * k) / ROWS.nozzlePairs
		for (const r of [0.41, 0.474]) {
			casing.rod(radial(3.454, r, a), radial(3.567, r, a), 0.016, nickel, 9, true, 0.029)
			casing.rod(radial(3.567, r, a), radial(3.59, r, a), 0.021, graphite, 9)
		}
	}
}

export function buildEngine(skin: T.Material, section: T.Material) {
	const engine = new T.Group(),
		details = new T.Group()
	const fan = new T.Group(),
		low = new T.Group(),
		high = new T.Group()
	const outside = new Batch(),
		spin = new Batch(),
		casing = new Batch(),
		disks = new Batch(),
		cut = new Batch()
	cowl(outside, cut)
	fairing(outside, cut)
	noseCone(spin, cut)
	internals(casing, cut, disks)
	const stators = new T.Group()
	details.add(stators)
	rows(low, high, stators, skin)
	const rotor = aroundX(fanGeometry(), skin, ROWS.fanBlades)
	const fasteners = spinnerHardware(skin)
	fan.add(new T.Mesh(spin.geometry(), skin), fasteners, rotor)
	const shell = new T.Mesh(outside.geometry(), skin)
	const guides = outletGuides(skin)
	low.add(new T.Mesh(disks.geometry(), skin))
	details.add(low, high, new T.Mesh(casing.geometry(), skin), new T.Mesh(cut.geometry(), section))
	engine.add(shell, guides, fan, details)
	return { engine, shell, fan, low, high, details, guides, stators, rotor, fasteners }
}
