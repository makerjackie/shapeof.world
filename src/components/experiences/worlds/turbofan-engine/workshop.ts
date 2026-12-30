import * as T from 'three'
import { AXIS, OUTER_COWL, radius } from './airway'
import { Batch, add, finish, scale, shade, type Point } from './geometry'

const yellow = finish('#be811b', 0.435, 0.51)
const ochre = finish('#895113', 0.52, 0.37)
const rubber = finish('#272420', 0.76, 0.06)
const steel = finish('#8d9292', 0.36, 0.77)
const bright = finish('#dbdcd4', 0.294, 0.82)
const black = finish('#302e2b', 0.34, 0.6)
const tire = finish('#171615', 0.61, 0.08)

export const CASTER_X = [-0.045, 3.71]
export const TRACK = 1.419
export const LADDER: Point = [0.58, 0, -3.49]
export const TOOLS: Point = [0.66, 0, -4.86]

function caster(b: Batch, x: number, z: number, angle: number, size = 1) {
	const w: Point = [Math.sin(angle), 0, Math.cos(angle)]
	const u: Point = [w[2], 0, -w[0]]
	const p = (a: number, h: number, c: number) => add([x, h * size, z], add(scale(u, a * size), scale(w, c * size)))
	const beam = (l: number, r: number, radius: number, mat = steel, sides = 16) =>
		b.rod(p(0.032, 0.12, l), p(0.032, 0.12, r), radius * size, mat, sides)
	for (const s of [-1, 1]) {
		const a = s * 0.062
		beam(a - 0.046, a + 0.046, 0.12, tire, 24)
		beam(a - 0.048, a + 0.048, 0.091, rubber, 24)
		beam(a - 0.05, a + 0.05, 0.066, steel)
		beam(a - 0.053, a + 0.053, 0.044, shade(black, 0.67))
		b.beam(p(-0.013, 0.249, s * 0.121), p(0.032, 0.119, s * 0.121), 0.094 * size, 0.017 * size, black, 0.005 * size, u)
	}
	beam(-0.14, 0.14, 0.029, bright, 6)
	b.rod(p(0, 0.242, 0), p(0, 0.292, 0), 0.091 * size, black, 16)
	b.block(p(0, 0.3, 0), [0.25 * size, 0.025 * size, 0.28 * size], steel, 0.003)
}

function cradle(b: Batch) {
	for (const x of CASTER_X) {
		for (const side of [-1, 1]) caster(b, x, side * TRACK, (x < 1 ? -0.44 : 0.19) * side)
		b.block([x, 0.379, 0], [0.19, 0.132, 2 * TRACK + 0.21], yellow, 0.012)
	}
	for (const side of [-1, 1]) {
		const z = TRACK * side
		b.block([1.86, 0.391, z], [4.37, 0.166, 0.195], yellow, 0.013)
		for (const x of [-0.33, 4.054]) b.block([x, 0.391, z], [0.032, 0.139, 0.168], shade(black, 0.48), 0.006)
		b.block([1.84, 0.332, z * 0.58], [4.05, 0.11, 0.11], ochre, 0.009)
		for (const x of CASTER_X) {
			b.block([x, 0.482, z], [0.35, 0.022, 0.224], ochre, 0.003)
			b.rod([x, 0.49, z], [x, 0.536, z], 0.081, steel, 16)
			for (const i of [-1, 1])
				for (const j of [-1, 1]) {
					b.rod([x + 0.135 * i, 0.487, z + 0.077 * j], [x + 0.135 * i, 0.518, z + 0.077 * j], 0.019, black, 6)
				}
			for (const t of [-1, 1])
				b.rod([x + 0.119 * t, 0.398, z + side * 0.096], [x + 0.119 * t, 0.398, z + side * 0.112], 0.021, steel, 6)
		}
		for (const x of [0.73, 3.03]) {
			const R = radius(OUTER_COWL, x)
			const top = AXIS - R * 0.62
			const foot = side * (R * 0.79 + 0.11)
			const plate = (angle: number, offset: number): Point => [
				x,
				AXIS - (R + offset) * Math.cos(angle),
				side * (R + offset) * Math.sin(angle),
			]
			const axis: Point = [1, 0, 0]
			for (let j = 0; j < 5; j++) {
				const a = j * 0.18,
					c = a + 0.18
				b.beam(plate(a, 0.091), plate(c, 0.091), 0.2, 0.108, yellow, 0.009, axis)
				b.beam(plate(a, 0.02), plate(c, 0.02), 0.216, 0.046, rubber, 0.003, axis)
			}
			b.beam([x, 0.444, z], [x, top - 0.045, foot], 0.17, 0.14, yellow, 0.009, axis)
			b.beam([x + (x < 1 ? -0.52 : 0.59), 0.469, z], [x, top - 0.164, foot], 0.114, 0.127, yellow, 0.007)
			b.block([x, 0.48, z], [0.47, 0.031, 0.262], ochre)
			b.block([x, top - 0.084, foot], [0.254, 0.239, 0.193], yellow, 0.011)
			b.rod([x - 0.164, top - 0.085, foot], [x + 0.163, top - 0.085, foot], 0.063, black, 16)
			b.rod([x - 0.177, top - 0.085, foot], [x + 0.177, top - 0.085, foot], 0.043, bright, 8)
			for (const i of [-1, 1])
				b.rod(
					[x + 0.086 * i, top - 0.159, foot + 0.093 * side],
					[x + 0.086 * i, top - 0.159, foot + 0.11 * side],
					0.023,
					steel,
					6,
				)
		}
		b.beam([0.18, 0.33, z], [0.57, 0.33, z * 0.61], 0.08, 0.1, ochre)
		b.beam([3.64, 0.33, z], [3.08, 0.33, z * 0.61], 0.08, 0.1, ochre)
	}
	for (const x of [0.73, 3.03]) b.block([x, 0.366, 0], [0.2, 0.126, 3.09], yellow, 0.013)
	// Tow eye and a plugged socket on the front rail.
	b.block([-0.184, 0.374, 0], [0.124, 0.102, 0.382], ochre, 0.008)
	b.rod([-0.288, 0.374, 0], [-0.205, 0.374, 0], 0.073, black, 16)
	b.rod([-0.292, 0.374, 0], [-0.287, 0.374, 0], 0.05, tire, 16)
}

function ladder(b: Batch) {
	// A folding maintenance platform. Each tread ends inside the channel section.
	const a = -0.125,
		right: Point = [Math.sin(a), 0, Math.cos(a)],
		forward: Point = [Math.cos(a), 0, -Math.sin(a)]
	const p = (x: number, h: number, z: number) => add(add(LADDER, [0, h, 0]), add(scale(right, x), scale(forward, z)))
	const axes: Point[] = [right, [0, 1, 0], forward]
	for (const s of [-1, 1]) {
		const x = 0.317 * s
		for (const f of [-1, 1]) {
			b.beam(p(x, 0.035, f * 0.574), p(x, 1.585, f * 0.062), 0.047, 0.078, steel, 0.003, right)
			b.block(p(x, 0.042, f * 0.57), [0.068, 0.084, 0.113], rubber, 0.007, axes)
		}
		b.block(p(x, 1.565, 0), [0.062, 0.101, 0.258], black, 0.004, axes)
		b.rod(p(x, 1.571, 0), p(x + 0.045 * s, 1.571, 0), 0.026, bright, 10)
		const hand: Point[] = [
			p(x, 0.97, -0.27),
			p(x, 1.35, -0.26),
			p(x, 2.064, -0.24),
			p(x, 2.128, -0.18),
			p(x, 2.13, 0.203),
			p(x, 2.06, 0.261),
			p(x, 1.3, 0.173),
			p(x, 1, 0.267),
		]
		b.cable(hand, 0.018, bright, 8)
		b.beam(p(x, 0.69, -0.34), p(x, 0.69, 0.34), 0.019, 0.042, black, 0.004, right)
		b.beam(p(x, 0.69, 0.317), p(x, 1.264, -0.164), 0.018, 0.032, steel, 0.002, right)
		for (const d of [-0.34, 0, 0.34]) b.rod(p(x, 0.69, d), p(x + 0.03 * s, 0.69, d), 0.021, bright, 10)
	}
	for (let j = 1; j <= 6; j++) {
		const h = 0.26 * j,
			z = -0.584 + 0.33 * h,
			d = j === 6 ? 0.5 : 0.15
		b.block(p(0, h, z), [0.62, 0.041, d], bright, 0.004, axes)
		b.block(p(0, h + 0.022, z), [0.575, 0.006, d * 0.78], rubber, 0.001, axes)
		if (j % 2 === 1) b.block(p(0, h, -z), [0.59, 0.028, 0.041], steel, 0.003, axes)
		for (const x of [-0.34, 0.34]) b.rod(p(x, h, z), p(x * 1.018, h, z), 0.012, black, 8)
	}
	b.rod(p(-0.32, 2.13, 0.191), p(0.32, 2.13, 0.191), 0.018, steel)
}

function cart(b: Batch) {
	const [x, , z] = TOOLS
	const enamel = finish('#773320', 0.36, 0.44)
	for (const s of [-1, 1]) for (const t of [-1, 1]) caster(b, x + 0.157 * s, z + 0.306 * t, 0.41 * s, 0.43)
	b.block([x, 0.53, z], [0.489, 0.794, 0.794], enamel, 0.018)
	b.block([x, 0.929, z], [0.527, 0.045, 0.822], rubber, 0.009)
	b.block([x - 0.246, 0.545, z], [0.021, 0.71, 0.741], black, 0.003)
	for (let j = 0; j < 6; j++) {
		const y = j < 2 ? 0.274 + 0.156 * j : 0.574 + 0.09 * (j - 2)
		b.block([x - 0.269, y, z], [0.035, j < 2 ? 0.144 : 0.081, 0.718], enamel, 0.004)
		b.block([x - 0.297, y + (j < 2 ? 0.052 : 0.022), z], [0.029, 0.019, 0.66], bright, 0.003)
	}
	b.cable(
		[
			[x - 0.15, 0.86, z - 0.394],
			[x - 0.15, 0.86, z - 0.497],
			[x - 0.107, 0.86, z - 0.535],
			[x + 0.102, 0.86, z - 0.535],
			[x + 0.15, 0.86, z - 0.497],
			[x + 0.15, 0.86, z - 0.394],
		],
		0.014,
		steel,
	)
	b.block([x, 0.99, z + 0.08], [0.315, 0.092, 0.498], shade(black, 0.69), 0.014)
	b.block([x, 1.048, z + 0.08], [0.31, 0.035, 0.49], steel, 0.007)
	for (const s of [-1, 1]) b.block([x - 0.163, 1.018, z + 0.08 + s * 0.146], [0.018, 0.051, 0.039], bright, 0.003)
}

export function workshop(mat: T.Material) {
	const base = new Batch(),
		props = new Batch()
	cradle(base)
	ladder(props)
	cart(props)
	const stand = new T.Mesh(base.geometry(), mat),
		tools = new T.Mesh(props.geometry(), mat)
	const floor = new T.Group()
	floor.add(stand, tools)
	floor.position.y = -AXIS
	return { floor, stand, tools }
}
