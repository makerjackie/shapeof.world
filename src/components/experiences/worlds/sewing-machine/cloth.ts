import * as T from 'three'
import { Batch, skin, surface } from './geometry'
import { CLOTH, PITCH, ease, type Point } from './model'

const edge = (z: number) => 16 + 4.24 * Math.sin(z * 0.014) + 0.00106 * z * z
const WIDTH = 74,
	DEPTH = 166
const side = [
	[0, 0],
	[0.34, -0.103],
	[0.54, -0.431],
	[0.46, -0.763],
	[0.213, -0.913],
	[-0.38, -0.994],
]

/** A stiff strip of cotton twill. The folds drape over the rounded case.
 * The feed dog only deforms a small, flat patch under the two toes. */
function drape(x: number, z: number) {
	const dx = -x - 100,
		dz = Math.abs(z + 10) - 100
	const bend = Math.hypot(Math.max(0, dx), Math.max(0, dz)) + Math.min(0, Math.max(dx, dz))
	const drop = ease((bend + 4) / 68)
	const amplitude = ease((Math.hypot(x * 1.7, z) - 32) / 125)
	const ripples =
		3.2 * Math.sin(0.103 * x + 0.026 * z) + 4.2 * Math.cos(0.056 * x - 0.019 * z) + 3.3 * Math.sin(0.09 * x + 0.01 * z)
	const wave = (0.59 * ripples + 0.81 * Math.hypot(ripples, 1.12)) * amplitude
	const fold = 12.6 * ease((37 - Math.abs(x + 79 + 0.118 * z)) / 34) * ease((Math.abs(z) - 3) / 132)
	const curl = 0.9 * ease((x - edge(z) + 11) / 11) * (1.12 + Math.cos(z * 0.076))
	const settle = 1 - 0.76 * ease((z - 171) / 101)
	return CLOTH - 58.82 * drop + (wave + fold) * settle + curl
}

export class Cotton {
	readonly cloth: T.BufferGeometry
	readonly seam: T.BufferGeometry
	private readonly uv: Float32Array
	private readonly pos: Float32Array
	private readonly stitch: Float32Array

	constructor() {
		this.cloth = surface(
			skin(
				DEPTH + 5,
				WIDTH + 5,
				(_, __, i, j) => {
					const u = Math.min(i, DEPTH) / DEPTH,
						v = Math.min(j, WIDTH) / WIDTH
					const z = u * 551 - 284
					const edgeAt = edge(z)
					const x = edgeAt - 211 * (1 - v) ** 1.68
					const lift = Math.sin(0.033 * z + 3.6 * v) * 12 * ease((-x - 100) / 52)
					const [sx, sy] = side[Math.max(0, j - WIDTH)],
						[sz, fy] = side[Math.max(0, i - DEPTH)]
					return [x + lift + sx, drape(x + lift, z) + Math.min(sy, fy), z + sz]
				},
				false,
			),
			'denim',
		)
		this.pos = new Float32Array(this.cloth.getAttribute('position').array)
		this.uv = new Float32Array((this.pos.length * 2) / 3)
		for (let i = 0; i < this.pos.length / 3; i++) {
			const z = this.pos[3 * i + 2],
				d = z + 10
			this.uv[2 * i] = this.pos[3 * i] - edge(z)
			this.uv[2 * i + 1] = z + Math.min(Math.max(Math.abs(d) - 101, 0) / 63, 1) * Math.sign(d) * 22
		}
		this.cloth.setAttribute('uv', new T.BufferAttribute(this.uv.slice(), 2).setUsage(T.DynamicDrawUsage))

		const b = new Batch()
		for (let i = 0; i < 78; i++) {
			const z = -i * PITCH,
				h = 0.138 * Math.sin(i * 0.85)
			const path: Point[] = [
				[h, -0.73, z],
				[h, 0.133, z - 0.58],
				[h, 0.42, z - PITCH * 0.5],
				[h, 0.132, z - PITCH + 0.58],
				[h, -0.73, z - PITCH],
			]
			b.wire(path, 0.507, 'upper', 6, 2)
		}
		this.seam = b.build()
		this.stitch = new Float32Array(this.seam.getAttribute('position').array)
	}
	update(travel: number, rise: number, tail: number, tension: number) {
		// Let the weave and the selvedge move past the foot while the table
		// supports the large-scale folds at the same positions.
		const pos = this.cloth.getAttribute('position'),
			yarn = this.cloth.getAttribute('uv')
		for (let i = 0; i < pos.count; i++) {
			const x = this.pos[3 * i],
				z = this.pos[3 * i + 2],
				height = this.pos[3 * i + 1]
			const t = this.uv[2 * i + 1] + travel,
				u = this.uv[2 * i]
			yarn.setY(i, t)
			let y = height
			if (u > -12) {
				const f = ease(1 + u / 12)
				pos.setX(i, x + f * (0.94 * Math.sin(0.105 * t) + 0.51 * Math.sin(0.257 * t)))
				y += 0.14 * f * Math.sin(0.17 * t)
			}
			if (Math.abs(x) < 18 && Math.abs(z) < 28) {
				const f = ease((18 - Math.abs(x)) / 10) * ease((28 - Math.abs(z)) / 16)
				y += f * rise
			}
			if (z < 2 && Math.abs(x) < 5) y += tension * ease(1 - Math.abs(x) / 5) * (0.18 * Math.cos(1.7453 * t) - 0.16)
			pos.setY(i, y)
		}
		pos.needsUpdate = yarn.needsUpdate = true
		const stitch = this.seam.getAttribute('position')
		const step = travel - PITCH * Math.floor(travel / PITCH)
		for (let i = 0; i < stitch.count; i++) {
			const x = this.stitch[3 * i]
			let z = this.stitch[i * 3 + 2] - step
			if (step < 1e-7 && z > -PITCH) z += tail * (1 + z / PITCH)
			const h = drape(x, z) + rise * ease((28 - Math.abs(z)) / 16)
			stitch.setXYZ(i, x, h + this.stitch[3 * i + 1] - 0.1 * tension, z)
		}
		stitch.needsUpdate = true
	}
}

/** At the cut, expose individual warp and weft strands. Leave the light
 * through the needle hole, and the space in which the loop can form. */
export function underside() {
	const b = new Batch()
	// Cut the plate across the hole. The cloth extends back past the last
	// completed stitch, so the ends of both threads are buried in the weave.
	const at = (across: number, y: number, depth: number): Point => [
		0.489 * across + 0.872 * depth,
		y,
		0.872 * across - 0.489 * depth,
	]
	const arc = (x: number, r: number) => Math.sqrt(Math.max(0, r * r - x * x))
	const rim = [
		[46, -0.058],
		[46, -0.795],
		[0.3, -0.795],
		[0.128, -0.781],
		[0.05, -0.735],
		[0.008, -0.67],
		[0, -0.58],
		[0, -0.186],
		[0.022, -0.105],
		[0.077, -0.058],
		[0.165, -0.041],
	]
	b.add(
		skin(200, rim.length, (_, __, i, j) => {
			const x = Math.sinh((i - 100) * 0.043)
			const [off, y] = rim[j]
			return at(x, y, -off - arc(x, 1.42))
		}),
		'plate',
	)
	// In section the interwoven yarns have rounded ends, not a sawn edge.
	b.add(
		skin(142, 6, (_, __, i, j) => {
			const x = Math.sinh((i - 71) * 0.064)
			const [y, z] = [
				[0.028, 2.97],
				[0.028, -21],
				[1.025, -21],
				[1.025, 3.05],
				[0.956, 3.11],
				[0.112, 3.08],
			][j]
			return at(x, y, z)
		}),
		'denim',
	)
	for (let i = -61; i <= 61; i++) {
		const x = i * 0.326
		const y = (Math.abs(i) % 2 ? 0.68 : 0.255) + 0.033 * Math.cos(84 * i)
		const d = 3.3 + 0.092 * Math.cos(i * 215)
		b.wire([at(x, y, 1.57), at(x, y + 0.047, 2.86), at(x, y, d), at(x + 0.046, y + 0.05, d + 0.048)], 0.167, 'selvage', 8, 2)
	}
	for (let j = 0; j < 3; j++) {
		const strand = Array.from({ length: 131 }, (_, i): Point => {
			const x = (i - 65) * 0.326
			return at(
				x,
				0.151 + 0.333 * j + 0.045 * Math.cos(i * Math.PI + j),
				3.29 + 0.085 * Math.sin(i * 1.598) + 0.026 * Math.cos(i * 54),
			)
		})
		b.wire(strand, 0.149, 'selvage', 8, 3)
	}
	return b.build()
}
