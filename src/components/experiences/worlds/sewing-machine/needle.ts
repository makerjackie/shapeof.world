import { Batch, skin } from './geometry'
import {
	AXLE,
	BOBBIN_R,
	EYE_WIDTH,
	HALF_EYE,
	NEEDLE_RADIUS,
	POINT,
	SHUTTLE_R,
	back,
	blade,
	clamp,
	ease,
	mix,
	type Point,
} from './model'

/** Sections through a needle with a pierced eye. Each cheek has a rolled
 * lip at the opening and an inner wall. The negative-x side carries the
 * long groove, the positive-x side is ground flat behind the eye. */
export function needle() {
	const b = new Batch()
	const rows = [
		-POINT,
		-3.32,
		-3.15,
		-2.88,
		-2.43,
		-2,
		-1.5,
		-1.15,
		-0.94,
		-0.79,
		-0.73,
		...Array.from({ length: 41 }, (_, i) => -HALF_EYE * Math.cos((Math.PI * i) / 40)),
		0.737,
		0.78,
		0.835,
		0.88,
		0.935,
		0.975,
		1.02,
		1.14,
		1.36,
		1.65,
		1.95,
		2.2,
		2.4,
		2.6,
		2.8,
		3,
		3.2,
		3.3,
		3.5,
		4.2,
		6,
		9,
		12,
		15,
		16,
		17.5,
		18.4,
		19.2,
		19.6,
		20,
		20.6,
		21.4,
		22,
		25,
	]
	function section(y: number, j: number, sign: number): Point {
		const r =
			NEEDLE_RADIUS * (0.009 + 0.991 * Math.sin((Math.PI / 2) * clamp((y + POINT) / 2.32))) + 0.5 * ease((y - 17) / 4.5)
		const eye = (EYE_WIDTH / 2) * Math.sqrt(Math.max(0, 1 - (y / HALF_EYE) ** 4))
		const lip = 0.067 * ease((HALF_EYE + 0.064 - Math.abs(y)) / 0.09)
		const fall = Math.asin((eye + lip) / r)
		const a = mix(fall, Math.PI - fall, clamp(j / 52))
		let x = -r * Math.cos(a),
			z = r * Math.sin(a)
		const recess = 0.218 * ease((y - 0.28) / 0.37) * ease((19 - y) / 3)
		const groove = recess * (1 - ease((z - 0.086) / 0.115))
		if (x < 0) x += groove
		else if (y > HALF_EYE && y < 3.4) {
			const edge = back(y)
			// Rounded shoulders where the relief meets the unground blade.
			const k = Math.max(0, 0.045 - Math.abs(x - edge))
			x = Math.min(x, edge) - (k * k) / (4 * 0.045)
		}
		if (j > 52) {
			const bound = Math.sqrt(r * r - (eye + lip) ** 2)
			const face = bound - lip
			if (j === 53 || j === 57) {
				x = (bound - 0.27 * lip) * (j === 53 ? 1 : -1)
				z = eye + 0.3 * lip
			} else {
				x = face * (55 - j)
				z = eye
			}
		}
		return [x, y, z * sign]
	}
	for (const sign of [-1, 1]) {
		// Only close the inside walls across the eye itself.
		b.add(
			skin(rows.length - 1, 52, (_, __, i, j) => section(rows[i], j, sign), false),
			'needle',
		)
		const eyeRows = rows.filter(y => Math.abs(y) <= HALF_EYE + 0.035)
		b.add(
			skin(
				eyeRows.length - 1,
				6,
				(_, __, i, j) => (j === 6 ? section(eyeRows[i], 0, sign) : section(eyeRows[i], 52 + j, sign)),
				false,
			),
			'eye',
		)
	}
	return b.build()
}

// The honed point is a swept, bevelled wedge. A cylindrical nose with a
// triangular decal would obscure which side of the thread it passes on.
export function hook() {
	const b = new Batch()
	const rim = [
		[0, 0.14],
		[0.047, 0.042],
		[0.14, 0],
		[0.84, 0],
		[0.962, 0.04],
		[1, 0.13],
		[1, 0.84],
		[0.96, 0.964],
		[0.86, 1],
		[0.23, 1],
		[0.06, 0.95],
		[0, 0.84],
	]
	const root = 16.4,
		extent = 3.48
	const tail = blade(root)
	// Continue the same sections into the rotating carrier, which is
	// exposed by cutting away the fixed housing at the back of the bed.
	function profile(s: number, j: number, amount = 1): Point {
		const [z, d] = rim[j]
		const e = Math.max(0, s - root),
			end = Math.tanh(e / 5)
		const section =
			e > 0
				? {
						near: tail.near + 0.17 * ease(e / 5),
						far: tail.far + 0.95 * end,
						inner: tail.inner - 0.38 * end - 1.08 * ease(e / 4),
						outer: tail.outer - 0.09 * end,
					}
				: blade(s)
		const { near, far, inner, outer } = section
		const r = mix(outer, inner, mix(0.5, d, amount)),
			a = s / SHUTTLE_R
		return [mix(near, far, mix(0.5, z, amount)), r * Math.cos(a), r * Math.sin(a)]
	}
	const n = 112,
		count = n + 143
	b.add(
		skin(count, rim.length, (_, __, i, j) => {
			const s = i <= n ? root * (i / n) ** 1.48 : mix(root, extent * SHUTTLE_R, (i - n) / (count - n))
			return profile(s, j)
		}),
		'blade',
	)
	b.add(
		skin(1, rim.length, (u, _, __, j) => profile(extent * SHUTTLE_R, j, u)),
		'iron',
	)
	for (const a of [1.39, 2.6, 3.21]) {
		const y = Math.cos(a) * 16.57,
			z = Math.sin(a) * 16.57
		b.drum([5.81, y, z], 'x', 0.38, 1.18, 'nickel')
		b.box([6.01, y, z], [0.082, 1.78, 0.182], 0.03, 'black', a + 0.3, 'x')
	}
	return b.build()
}

/** The bobbin case stays put as the hook passes. The cut on the upper left
 * exposes some of the ivory thread wound between the flanges. */
export function basket() {
	const b = new Batch()
	b.drum([2, AXLE, 0], 'x', 10.3, BOBBIN_R - 0.21, 'bobbin', 84)
	for (let i = 0; i < 18; i++) b.ring([-3 + i * 0.42, AXLE, 0], BOBBIN_R - 0.21, 0.21, 'bobbin')
	b.turn(
		[0, AXLE, 0],
		'x',
		[
			[-4.5, 8.7],
			[-4.5, 10.4],
			[-4.4, 10.6],
			[-3.8, 10.6],
			[-3.73, 10.52],
			[-3.73, 8.7],
		],
		'nickel',
		72,
	)
	b.drum([-4.3, AXLE, 0], 'x', 0.4, 9.12, 'iron', 72)
	const edge = [
		[-4.7, 10.92],
		[-4.6, 10.77],
		[1.25, 10.77],
		[1.4, 11],
		[1.4, 13.2],
		[1.27, 13.34],
		[0.89, 13.45],
		[-2.6, 13.43],
		[-4.62, 11.95],
		[-4.7, 11.8],
	]
	b.add(
		skin(74, edge.length, (u, _, __, j) => {
			const a = 0.71 + u * 4.92,
				[x, r] = edge[j]
			return [x, AXLE + r * Math.cos(a), r * Math.sin(a)]
		}),
		'satin',
	)
	b.drum([-4.9, AXLE, 0], 'x', 1.1, 4.5, 'satin')
	b.drum([-5.54, AXLE, 0], 'x', 0.68, 3, 'iron')
	b.box([-5.9, AXLE, 1.3], [1.2, 3.1, 13], 0.53, 'nickel', 0.3, 'x')
	b.drum([-4.53, AXLE + 6.61, -5.18], 'x', 1.1, 1.72, 'brass')
	return b.build()
}

export function bar() {
	const b = new Batch()
	b.turn(
		[0, 0, 0],
		'y',
		[
			[20.9, 0],
			[21, 3.49],
			[21.6, 4.46],
			[22, 4.59],
			[33, 4.59],
			[34, 4.21],
			[129, 4.21],
			[129, 0],
		],
		'nickel',
	)
	b.box([1.19, 25.35, 0], [13.4, 9.3, 10.28], 2.1, 'satin')
	b.drum([8.3, 25.32, 0], 'x', 4.3, 2.36, 'iron')
	b.drum([11.41, 25.32, 0], 'x', 3.14, 4.94, 'nickel')
	b.box([12.98, 25.32, 0], [0.22, 8.33, 0.82], 0.1, 'black', 0.4, 'x')
	b.drum([0, 32, 0], 'y', 2.5, 4.84, 'iron')
	b.ring([-3.1, 23.5, 2], 2.1, 0.57, 'nickel', 'y')
	b.wire(
		[
			[-4, 22.7, 3],
			[-4, 19.4, 3],
			[-2, 19.3, 1],
		],
		0.42,
		'satin',
	)
	return b.build()
}
export function presser() {
	const b = new Batch()
	b.drum([0, 78, -14.5], 'y', 133, 4.6, 'satin')
	b.drum([0, 36, -14.5], 'y', 6, 5.5, 'iron')
	b.box([0, 13, -14.5], [9.6, 18.2, 8], 1.6, 'satin')
	b.drum([5.8, 13.1, -14.5], 'x', 3.7, 4.66, 'nickel')
	b.box([7.63, 13.1, -14.5], [0.26, 7.49, 0.87], 0.11, 'black', -0.9, 'x')
	b.box([0, 2.28, -12], [14, 4.56, 12.58], 1.18, 'satin')
	const steps = [
		[-10, 0, 4.1],
		[-8, 0, 3.62],
		[-3, 0, 2.62],
		[1, 0, 2.42],
		[5, 0, 2.58],
		[8, 0.1, 3],
		[10, 0.83, 3.7],
		[12, 2.64, 5.5],
		[13.2, 4.26, 6.5],
		[13.8, 5.3, 6.22],
	]
	const contour = [
		[-2.3, 0.12],
		[-1.99, 0],
		[1.99, 0],
		[2.3, 0.12],
		[2.3, 0.72],
		[1.91, 0.92],
		[1.52, 1],
		[-1.52, 1],
		[-1.91, 0.92],
		[-2.3, 0.72],
	]
	for (const x of [-4.41, 4.41])
		b.add(
			skin(steps.length - 1, contour.length, (_, __, i, j) => {
				const [z, y, h] = steps[i],
					[d, u] = contour[j]
				return [x + d, y + (h - y) * u, z]
			}),
			'nickel',
		)
	return b.build()
}
export function teeth() {
	const b = new Batch()
	for (const side of [-1, 1]) {
		const x = side * 5.9
		b.box([x, -1.69, 0], [3.5, 1.68, 20.2], 0.16, 'iron')
		for (let i = 0; i < 12; i++) b.box([x, -0.67, i * 1.65 - 9.1], [3.48, 1.09, 1.05], 0.12, 'satin', 0.46, 'x')
	}
	return b.build()
}
