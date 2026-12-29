import * as T from 'three'
import { weave } from './twill'
import { Batch, skin, surface } from './geometry'
import { CLOTH, PITCH, clamp, ease, mix, slotWall, type Point } from './model'

// Warp running toward the operator. Spread the drop over the rounded box
// edge and let several folds converge, change width and die on the table.
const FRONT = 208
// Ogee along the front of the worktop. The rolled corner carries the
// weight of the hanging cloth and picks up a thin stripe of window light.
export function worktop() {
	const edge = [
		[-591, 0],
		[-32, 0],
		[-6, 0],
		[-2, -0.23],
		[0, -0.85],
		[1.38, -1.94],
		[2.28, -3.36],
		[2.78, -5.51],
		[2.89, -6.72],
		[2.66, -8.94],
		[1.48, -10.58],
		[-0.41, -11.73],
		[-1.75, -11.76],
		[-1.75, -14.22],
		[-1.19, -15.14],
		[-0.41, -15.46],
		[-0.33, -17.36],
		[-1.38, -18.4],
		[-3.47, -18.46],
		[-3.65, -34],
		[-6.7, -36],
		[-33, -36],
		[-35, -343],
	]
	return surface(
		skin(edge.length - 1, 16, (_, v, i) => [(v - 0.5) * 3350, -59 + edge[i][1], FRONT + edge[i][0]], false),
		'oak',
	)
}
const edge = (z: number) => 18.1 + 3.71 * Math.sin(z * 0.021) + 0.00026 * z * z
const threadPhase = (t: number) => 0.73 * Math.sin(0.113 * t) + 0.35 * Math.sin(0.33 * t)
const WIDTH = 82,
	DEPTH = 172
const lip = [
	[0, 0],
	[0.42, -0.135],
	[0.58, -0.45],
	[0.42, -0.95],
	[0.11, -1.15],
	[-0.46, -1.17],
]
// Signed distance to the rounded 427 × 206 mm enamel bed. The
// moulding below it projects a little farther than the casting.
function roll(x: number, z: number) {
	const side = Math.abs(x - 117) - 190.5
	const front = Math.abs(z + 10) - 80
	return Math.hypot(Math.max(0, side), Math.max(0, front)) + Math.min(0, Math.max(side, front)) - 23
}
function drape(x: number, z: number) {
	const fall = roll(x, z)
	const drop = ease((fall + 1.5) / 61.5)
	// On the iron bed the work lies flat all the way to the left-hand
	// edge. Folds build beyond it and over the front of the table.
	const lift = ease((Math.hypot(x * 1.4, z) - 26) / 75) * (1 - 0.951 * ease((-x - 5) / 19) * (1 - ease((fall + 2) / 30)))
	const shelf = ease((z - 56) / 85)
	const run = (z - 144) * 0.13 + 0.061 * Math.max(-x - 120, 0) + 0.00086 * (z - 154) ** 2
	const cross = x + run * (1 + Math.sin(x * 0.055))
	const flare = 1 + 0.39 * ease((z - 81) / 132)
	const k = (cross + 32 + 7 * Math.sin(0.023 * z)) / flare
	const flutes =
		5.9 * Math.exp(-((k + 27) ** 2) / 187) + 11.7 * Math.exp(-((k + 51) ** 2) / 305) + 6.2 * Math.exp(-((k - 2) ** 2) / 109)
	const rib =
		1.7 * Math.cos(0.159 * cross + 0.034 * z) +
		1.65 * Math.cos(0.085 * cross - 0.047 * z) +
		1.13 * Math.sin(0.053 * cross - 0.053 * z)
	const hanging = (4.14 + rib + flutes) * (0.3 + 0.76 * ease((fall + 30) / 42)) * (1 - 0.91 * ease((fall - 30) / 150))
	const hem = ease((x - edge(z) + 11) / 12) * (1.19 + 1.09 * Math.cos(z * 0.068 + 0.4))
	const contact = 1.06 * ease((fall - 60) / 12)
	const lip = ease((z - FRONT) / 21)
	const over = lip * (1.497 * (z - FRONT) + 1.47 * rib + 0.46 * flutes + 2.86 * Math.cos(0.173 * x - 0.054 * z))
	return CLOTH + contact - 58.8 * drop + lift * (0.361 * (rib + 2.8) + hanging * (0.31 + 0.72 * shelf)) + hem - over
}

// Parameterise the seam by distance along the draped cotton, not the
// projection on the desk. A stitch keeps its pitch as it rolls over both edges.
function track() {
	const points = [{ z: 0, h: drape(0, 0), s: 0, slope: 0 }]
	for (let i = 1; i <= 244 * 4; i++) {
		const prev = points[i - 1],
			z = i / 4,
			h = drape(0, z),
			dy = h - prev.h
		points.push({ z, h, s: prev.s + Math.hypot(dy, 0.25), slope: 4 * dy })
	}
	return points
}
const guide = track()
export const seamLength = guide.at(-1)!.s
export function follow(s: number) {
	let a = 0,
		b = guide.length - 1
	while (b - a > 1) {
		const i = (a + b) >> 1
		if (guide[i].s <= s) a = i
		else b = i
	}
	const p = guide[a],
		q = guide[b],
		k = clamp((s - p.s) / (q.s - p.s))
	return { z: mix(p.z, q.z, k), h: mix(p.h, q.h, k), slope: mix(p.slope, q.slope, k) }
}

function fringe() {
	const b = new Batch()
	// Cut wefts and a few loose indigo warp ends, kept short at the foot.
	for (let i = 0; i < 517; i++) {
		const z = -193 + i * 0.864 + 0.15 * Math.cos(i * 47)
		const x = edge(z),
			h = drape(x, z)
		const long = (1 + Math.sin(i * 83.1)) ** 2 * 0.93
		const away = ease(Math.abs(z) / 56)
		const w = (0.082 + 0.061 * Math.sin(i * 4.35) ** 2) * mix(0.144, 1, away)
		const d = mix(0.68, 0.45, away) + long * away
		const k = 0.28 * Math.sin(i * 8.13)
		b.wire(
			[
				[x - 0.44, h - 0.33, z],
				[x + 0.35, h - 0.27 + k, z + 0.12],
				[x + d, h - 0.55 + k, z + 0.56 * d * Math.sin(i * 5.4)],
			],
			w,
			'fiber',
			3,
			1,
		)
	}
	for (let i = 0; i < 221; i++) {
		const z = 244 + Math.sin(i * 35.61) * 0.052
		const x = edge(z) - (213 * i) / 220
		const y = drape(x, z)
		const f = 3.41 + 1.82 * Math.sin(i * 26.843) + 1.29 * Math.cos(i * 7.47)
		b.wire(
			[
				[x, y + 0.34, z - 0.35],
				[x - 0.252, y - 0.79, z + 0.52],
				[x + Math.sin(i * 3), y - f, z + f * 0.48],
			],
			0.163,
			'fiber',
			3,
			1,
		)
	}
	return b.build()
}

export class Cotton {
	readonly cloth: T.BufferGeometry
	readonly seam: T.BufferGeometry
	readonly fuzz = fringe()
	private readonly uv: Float32Array
	private readonly pos: Float32Array
	private readonly stitch: Float32Array
	private readonly seamNormals: Float32Array
	private last?: { travel: number; rise: number; tail: number; tension: number; scale: number }
	private readonly flocks = new Float32Array(this.fuzz.getAttribute('position').array)

	constructor() {
		this.cloth = surface(
			skin(
				DEPTH + 5,
				WIDTH + 5,
				(_, __, i, j) => {
					const u = Math.min(i, DEPTH) / DEPTH,
						v = Math.min(j, WIDTH) / WIDTH
					const z = u * 477 - 233
					const x = edge(z) - 222 * (1 - v) ** 1.43
					const tuck = (10 * Math.sin(0.026 * z + 2.4 * v) + 4.8 * Math.cos(0.052 * z)) * ease((-x - 96) / 58)
					const [sx, sy] = lip[Math.max(0, j - WIDTH)],
						[sz, fy] = lip[Math.max(0, i - DEPTH)]
					return [x + tuck + sx, drape(x + tuck, z) + Math.min(sy, fy), z + sz]
				},
				false,
			),
			'denim',
		)
		this.pos = new Float32Array(this.cloth.getAttribute('position').array)
		this.uv = new Float32Array((this.pos.length * 2) / 3)
		for (let i = 0; i < this.pos.length / 3; i++) {
			const z = this.pos[3 * i + 2],
				d = z + 12
			this.uv[2 * i] = this.pos[3 * i] - edge(z)
			this.uv[2 * i + 1] = z + ease((Math.abs(d) - 95) / 65) * Math.sign(d) * 25.4 + Math.max(0, z - FRONT) * 0.815
		}
		this.cloth.setAttribute('uv', new T.BufferAttribute(this.uv.slice(), 2).setUsage(T.DynamicDrawUsage))
		const b = new Batch()
		for (let i = 0; i < Math.ceil(seamLength / PITCH); i++) {
			const z = i * PITCH,
				h = 0.082 * Math.sin(2 * i)
			b.wire(
				[
					[h, -0.68, z],
					[h, 0.194, z + 0.55],
					[h, 0.493, z + PITCH * 0.51],
					[h, 0.205, z + PITCH - 0.52],
					[h, -0.68, z + PITCH],
				],
				0.643,
				'upper',
				7,
				2,
			)
		}
		this.seam = b.build()
		this.stitch = new Float32Array(this.seam.getAttribute('position').array)
		this.seamNormals = new Float32Array(this.seam.getAttribute('normal').array)
	}

	update(travel: number, rise: number, tail: number, tension: number, scale = 1) {
		// While the needle is below the surface, neither the presser nor
		// the feed dog transports the cotton. Reuse those GPU buffers.
		const previous = this.last
		const still = travel === previous?.travel
		if (
			still &&
			previous.rise === rise &&
			previous.tail === tail &&
			previous.scale === scale &&
			previous.tension === tension
		)
			return
		this.last = { travel, rise, tail, tension, scale }
		const pos = this.cloth.getAttribute('position'),
			uv = this.cloth.getAttribute('uv')
		for (let i = 0; i < pos.count; i++) {
			const x = this.pos[3 * i],
				z = this.pos[3 * i + 2],
				u = this.uv[2 * i],
				t = this.uv[2 * i + 1] - travel
			let y = this.pos[3 * i + 1]
			if (!still) uv.setY(i, t)
			if (u > -12) {
				const f = ease(1 + u / 12)
				if (!still) pos.setX(i, x + f * threadPhase(t))
				y += 0.14 * f * Math.sin(0.17 * t)
			}
			if (Math.abs(x) < 18 && Math.abs(z) < 28) y += ease((18 - Math.abs(x)) / 10) * ease((28 - Math.abs(z)) / 16) * rise
			if (z > -0.5 && Math.abs(x) < 5)
				y += tension * ease(1 - Math.abs(x) / 5) * (0.179 * Math.cos(1.7453 * (z - travel)) - 0.16)
			pos.setY(i, y)
		}
		pos.needsUpdate = true
		if (!still) {
			const fuzz = this.fuzz.getAttribute('position')
			for (let i = 0; i < fuzz.count; i++) {
				const z = this.flocks[3 * i + 2],
					d = z + 12
				fuzz.setX(
					i,
					this.flocks[3 * i] +
						threadPhase(z + ease((Math.abs(d) - 95) / 65) * Math.sign(d) * 25.4 + Math.max(0, z - FRONT) * 0.815 - travel),
				)
			}
			fuzz.needsUpdate = uv.needsUpdate = true
		}
		const stitch = this.seam.getAttribute('position'),
			normal = this.seam.getAttribute('normal')
		const step = travel - PITCH * Math.floor(travel / PITCH)
		for (let i = 0; i < stitch.count; i++) {
			const x = this.stitch[3 * i]
			let s = this.stitch[i * 3 + 2] + step
			if (step < 1e-7 && s < PITCH) s += tail * (1 - s / PITCH)
			const { z, h, slope } = follow(s)
			const up = 1 / Math.hypot(1, slope),
				k = scale * (1 - ease((s - seamLength + 0.8) / 0.81))
			const r = (this.stitch[i * 3 + 1] - 0.077 * tension) * k * up
			stitch.setXYZ(i, x * k, h + rise * ease((28 - z) / 16) + r, z - slope * r)
			const ny = this.seamNormals[i * 3 + 1],
				nz = this.seamNormals[i * 3 + 2]
			normal.setXYZ(i, this.seamNormals[i * 3], (ny + slope * nz) * up, (nz - ny * slope) * up)
		}
		normal.needsUpdate = stitch.needsUpdate = true
	}
}

/** A section into the needle slot with a radiused lip. The shank descends
 * through the open centre. The cut behind it leaves the previous hole in view. */
export function throatPlate() {
	const b = new Batch()
	const rim = [
		[-44, -0.04],
		[-44, -0.956],
		[-0.29, -0.956],
		[-0.14, -0.936],
		[-0.053, -0.87],
		[0, -0.785],
		[0, -0.14],
		[-0.047, -0.063],
		[-0.12, -0.041],
	]
	b.add(
		skin(178, rim.length, (_, __, i, j) => {
			const z = Math.sinh((i - 89) * 0.055)
			return [rim[j][0] + slotWall(z), rim[j][1], z]
		}),
		'plate',
	)
	for (const sign of [-1, 1]) {
		b.box([-3.3, -1.22, sign * 23.1], [5.3, 0.56, 20], 0.214, 'iron')
		b.drum([-3.22, -1.47, sign * 17.4], 'y', 0.69, 1.47, 'nickel')
	}
	return b.build()
}

export function underside() {
	const b = new Batch()
	const at = (z: number, y: number, x: number): Point => [x + 0.128 * z, y, z]
	const section = [
		[0.018, 2.08],
		[0.018, -42],
		[CLOTH, -42],
		[CLOTH, 2.08],
		[0.954, 2.19],
		[0.132, 2.17],
	]
	const stock = skin(128, section.length, (_, __, i, j) => at(i - 64, section[j][0], section[j][1]))
	const uv = stock.getAttribute('uv'),
		pos = stock.getAttribute('position')
	for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i), pos.getZ(i))
	b.add(stock, 'cut')
	// The same one-up, three-down repeat seen from the underside.
	// Only the two exposed warp ends need to be resolved here.
	const pitch = 0.566
	for (let k = -46; k <= 46; k++) {
		const z = k * pitch,
			h = 0.526 - 0.068 * weave(k, 0, 1)
		const face = 2.614 + 0.041 * Math.sin(k * 7.91)
		const g = skin(4, 9, (_, v, i) => {
			const [x, r] = [
				[1.94, 1],
				[face - 0.171, 1],
				[face - 0.031, 0.97],
				[face, 0.72],
				[face + 0.04, 0.015],
			][i]
			const a = v * Math.PI * 2
			return at(z + 0.176 * r * Math.cos(a), h + 0.197 * r * Math.sin(a), x)
		})
		b.add(g, 'weft')
	}
	for (let end = 0; end < 2; end++) {
		const g = skin(439, 8, (u, v) => {
			const z = (u - 0.5) * 52.6,
				a = v * Math.PI * 2
			const h = 0.527 + 0.292 * weave(z / pitch, end, 1) + 0.014 * Math.sin(z * 6.1)
			return at(z, h + 0.156 * Math.cos(a), 2.452 - 0.279 * end + 0.141 * Math.sin(a))
		})
		const uv = g.getAttribute('uv')
		for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 72)
		b.add(g, 'warp')
	}
	return b.build()
}
