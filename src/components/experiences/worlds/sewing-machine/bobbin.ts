import { Batch, skin, type Surface } from './geometry'
import { AXLE, BOBBIN_R, TURN, mix, type Point } from './model'
import { CASE } from './cast'

const center: Point = [0, AXLE, 0]
const polar = (x: number, r: number, a: number): Point => [x, AXLE + r * Math.cos(a), r * Math.sin(a)]
function barrel(b: Batch, material: Surface, profile: [number, number][], start: number, end: number, n = 88) {
	const [x0, r0] = profile[0],
		[x1, r1] = profile.at(-1)!
	const count = profile.length - Number(x0 === x1 && r0 === r1)
	const xs = profile.map(p => p[0]),
		rs = profile.map(p => p[1])
	const cx = mix(Math.min(...xs), Math.max(...xs), 0.5)
	const cr = mix(Math.min(...rs), Math.max(...rs), 0.34)
	const edge = Math.min(0.0126, (end - start) * 0.047)
	const at = (a: number, j: number, scale = 1): Point => {
		const [x, r] = profile[j]
		return polar(mix(cx, x, scale), mix(cr, r, scale), a)
	}
	// Round the lip on the two cut faces without extending the bearing
	// outside its guard. The flat ends are dark, the rolled edge is polished.
	const bevel = [
		[0, 0.914],
		[0.193, 0.968],
		[0.526, 0.994],
		[1, 1],
	]
	b.add(
		skin(n + 6, count, (_, __, i, j) => {
			if (i >= 3 && i <= n + 3) return at(mix(start + edge, end - edge, (i - 3) / n), j)
			const [f, k] = bevel[Math.min(i, n + 6 - i)]
			return at(i < 3 ? start + edge * f : end - edge * f, j, k)
		}),
		material,
	)
	for (const angle of [start, end])
		b.add(
			skin(1, count, (k, _, __, j) => at(angle, j, k * bevel[0][1])),
			'iron',
		)
}
function bolt(b: Batch, p: Point, r: number, angle: number) {
	const [x, y, z] = p
	b.drum(p, 'x', r * 0.44, r, 'iron')
	b.drum([x + r * 0.21, y, z], 'x', r * 0.23, r * 0.83, 'nickel')
	b.box([x + r * 0.341, y, z], [r * 0.06, r * 1.37, r * 0.195], r * 0.028, 'black', angle, 'x')
}

// The near flange and cover are sectioned so the visitor can follow
// a strand all the way from a real winding to the case spring.
export function basket() {
	const b = new Batch(),
		R = CASE.radius
	b.turn(
		center,
		'x',
		[
			[CASE.back, 0],
			[CASE.back, 11.36],
			[-4.59, 11.7],
			[-4.2, 12.02],
			[-3.8, 12.1],
			[-3.66, 11.85],
			[-3.66, 0],
		],
		'satin',
		96,
	)
	// A full outer cylinder here would foul the needle at bottom dead
	// centre. Leave a milled passage on both sides of the needle plane.
	const cheek: [number, number][] = [
		[-3.7, 10.56],
		[-3.7, 11.1],
		[-3.25, 12.81],
		[-2.88, 13.29],
		[-2.65, R],
		[0.78, R],
		[0.98, R - 0.15],
		[1.06, 12.11],
		[1.6, 11.94],
		[3.62, 11.87],
		[3.88, 11.69],
		[3.94, 11.36],
		[3.94, 10.78],
		[3.82, 10.57],
		[3.68, 10.5],
		[-3.7, 10.56],
	]
	const notch = 0.107
	barrel(b, 'satin', cheek, 2.505, TURN - notch, 76)
	barrel(b, 'satin', cheek, notch, 0.393, 9)
	b.turn(
		center,
		'x',
		[
			[3.43, 10.17],
			[3.56, 11.08],
			[3.66, 11.41],
			[3.85, 11.46],
			[4.01, 11.3],
			[4.01, 10.49],
			[3.96, 10.24],
			[3.79, 10.14],
			[3.43, 10.17],
		],
		'nickel',
		98,
	)
	b.ring([3.54, AXLE, 0], 10.33, 0.111, 'iron')
	b.ring([3.942, AXLE, 0], 11.42, 0.093, 'nickel')
	b.ring([4, AXLE, 0], 10.71, 0.145, 'nickel')
	b.turn(
		center,
		'x',
		[
			[-3.45, 0],
			[-3.45, BOBBIN_R - 0.11],
			[3.24, BOBBIN_R - 0.11],
			[3.41, 9.9],
			[3.41, 2.44],
			[3.41, 0],
		],
		'winding',
		88,
	)
	// A single spiral, with a small changing pitch. No coincident flat rings.
	b.add(
		skin(1480, 7, (u, v) => {
			const a = TURN * 27 * u + 0.076 * Math.sin(u * TURN * 3),
				r = mix(2.58, 9.96, u)
			const x = 3.46 + 0.035 * Math.sin(7 * a) + 0.024 * Math.sin(3 * a + r * 0.63)
			return polar(x + 0.15 * Math.cos(TURN * v), r + 0.15 * Math.sin(TURN * v), a)
		}),
		'winding',
	)
	b.turn(
		center,
		'x',
		[
			[0.52, 0],
			[0.52, 2.56],
			[3.37, 2.56],
			[3.53, 2.68],
			[3.76, 2.83],
			[3.94, 2.83],
			[4.12, 2.64],
			[4.12, 1.76],
			[3.7, 1.71],
			[3.7, 0],
		],
		'nickel',
		64,
	)
	b.ring([4.04, AXLE, 0], 2.22, 0.12, 'brass')
	b.drum([3.89, AXLE, 0], 'x', 0.46, 1.67, 'black', 48)
	b.drum([4.037, AXLE, 0], 'x', 0.42, 1.03, 'satin', 36)
	b.drum([4.26, AXLE, 0], 'x', 0.09, 0.59, 'iron')
	// Wound courses exposed through the window on the side of the case.
	b.add(
		skin(963, 7, (u, v) => {
			const a = TURN * 25.4 * u
			const x = mix(-3.61, 3.33, u) + 0.11 * Math.sin(a * 1.13) + 0.045 * Math.cos(a * 1.83)
			return polar(
				x + 0.167 * Math.sin(TURN * v),
				BOBBIN_R - 0.112 + 0.142 * Math.cos(TURN * v) + 0.042 * Math.cos(6 * a),
				a,
			)
		}),
		'winding',
	)
	// The spring holds down the outgoing ivory strand.
	barrel(
		b,
		'nickel',
		[
			[3.99, 10.5],
			[4.06, 8.93],
			[4.18, 8.89],
			[4.27, 8.97],
			[4.35, 9.43],
			[4.34, 10.95],
			[4.17, 11.24],
			[4.06, 11.22],
		],
		-0.53,
		0.086,
		27,
	)
	bolt(b, polar(4.35, 10.028, -0.359), 0.756, -1.1)
	b.box([4.22, AXLE + 8.39, 0.54], [0.45, 3.31, 0.856], 0.177, 'satin', 0.11, 'x')
	b.box([4.24, AXLE + 6.34, 1.18], [0.44, 1.021, 1.78], 0.192, 'nickel', 0.42, 'x')
	bolt(b, polar(4.23, 11.07, 2.04), 0.79, 0.43)
	bolt(b, polar(4.23, 11.07, 3.3), 0.69, 2.76)
	barrel(
		b,
		'iron',
		[
			[3.9, 10.8],
			[4.16, 10.34],
			[4.34, 10.44],
			[4.34, 11.6],
			[4.27, 11.72],
			[3.87, 11.78],
		],
		2.06,
		3.27,
		35,
	)
	return b.build()
}

// Stationary cast race and its dark recess are behind the rear thread path.
// The saddle is open across the upper quadrant at the feed and needle slot.
export function shuttleBed() {
	const b = new Batch()
	b.drum([-11.2, AXLE, 0], 'x', 4.35, 22.7, 'race', 96)
	b.ring([-8.87, AXLE, 0], 19.77, 0.41, 'satin')
	b.ring([-9.07, AXLE, 0], 14.01, 0.6, 'iron')
	b.turn(
		center,
		'x',
		[
			[-9.43, 16.9],
			[-9.43, 19.16],
			[-8.66, 19.31],
			[-8.45, 19.12],
			[-8.45, 17.21],
			[-8.69, 17.09],
			[-9.43, 16.9],
		],
		'race',
		94,
	)
	barrel(
		b,
		'race',
		[
			[-10.24, 19.72],
			[-10.24, 23.44],
			[-8.87, 23.55],
			[-7.65, 23.45],
			[-6.64, 22.6],
			[-4.98, 21.85],
			[-3.45, 21.51],
			[-3.16, 21.22],
			[-3.16, 19.93],
			[-3.33, 19.65],
		],
		2.62,
		TURN - 0.65,
	)
	barrel(
		b,
		'satin',
		[
			[-3.41, 19.63],
			[-3.09, 19.74],
			[-2.97, 19.87],
			[-3.08, 20.1],
			[-3.41, 20.15],
		],
		2.64,
		TURN - 0.67,
	)
	for (const sign of [-1, 1]) {
		b.box([-14, -20, sign * 31.6], [7.45, 38.2, 18.76], 1.92, 'race')
		b.drum([sign > 0 ? -10.22 : -8.91, -20.2, sign * 28.43], 'x', sign > 0 ? 2.46 : 4.37, sign > 0 ? 3.26 : 4.41, 'iron')
		bolt(b, [sign > 0 ? -8.78 : -6.38, -20.2, sign * 28.43], sign > 0 ? 2.46 : 3.67, sign * 0.88)
		b.drum([-25, AXLE - 13, sign * 32.65], 'y', 23.2, 3.71, 'satin')
		b.drum([-26, -5, sign * 22], 'z', 47, 1.23, 'satin')
		b.drum([-24, -7.61, sign * 29], 'z', 39, 1.21, 'iron')
		for (const a of sign > 0 ? [2.84] : [0.91, 1.93, 2.69]) bolt(b, polar(-3.12, 20.86, a * sign), 0.64, a)
	}
	b.box([-11.9, AXLE - 21.54, 0], [9.21, 4.71, 76], 1.1, 'race')
	b.box([-30, -23, 0], [5.81, 52, 161], 2.06, 'race')
	b.box([-12, -52.8, 0], [63, 5.8, 205], 1, 'race')
	return b.build()
}
