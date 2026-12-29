import * as T from 'three'
import { Batch, Yarn, skin, densify } from './geometry'
import { TURN, ease, mix, type Point } from './model'
import { gauge, lockSample, warp } from './lock'

export const NUT = new T.Vector3(33, 124, 58.1)
export const SWING = Math.PI * 0.806

export function regulator() {
	const b = new Batch()
	const profile = [
		[51.5, 0],
		[51.5, 8.3],
		[51.81, 8.9],
		[52.2, 9.49],
		[55.68, 9.49],
		[56.21, 9.22],
		[56.44, 8.97],
		[56.46, 0],
	]
	b.add(
		skin(profile.length - 1, 288, (_, v, i) => {
			const [z, r] = profile[i]
			const a = v * TURN
			const d = r > 0.1 ? r - 0.25 * (0.5 + 0.5 * Math.cos(a * 72)) : r
			return [d * Math.cos(a), d * Math.sin(a), z]
		}),
		'brass',
	)
	b.drum([0, 0, 56.72], 'z', 1.71, 7.91, 'nickel', 88)
	b.ring([0, 0, 57.53], 7.17, 0.124, 'iron', 'z')
	b.drum([0, 0, 57.93], 'z', 1.07, 5.14, 'iron', 64)
	b.drum([0, 0, 58.44], 'z', 1.11, 4.58, 'satin', 72)
	b.box([0, 0, 58.995], [7.17, 0.89, 0.122], 0.061, 'black', 0.32)
	b.box([0, 6.36, 57.615], [0.72, 2.34, 0.13], 0.065, 'black')
	b.box([0, 6.41, 57.68], [0.44, 2.17, 0.104], 0.052, 'dialMark')
	b.drum([0, 8.36, 56.53], 'z', 0.18, 0.43, 'black')
	return b.build()
}

// A small stationary witness above the knurl gives the engraved line
// on the adjusting nut a fixed reference, even at phone scale.
export function witness() {
	const b = new Batch()
	b.box([33, 135.6, 46.18], [3.05, 1.27, 9.56], 0.42, 'iron')
	b.box([33, 135.21, 52.78], [3.87, 1.48, 6.75], 0.49, 'satin')
	b.box([33, 135.16, 55.89], [3.5, 1.47, 1.51], 0.41, 'iron')
	b.box([33, 134.77, 56.53], [0.434, 1.58, 0.217], 0.107, 'brass')
	b.drum([33, 135.91, 53.55], 'y', 0.26, 0.77, 'brass', 24)
	return b.build()
}

const dip = (x: number) => ease(1 - Math.abs(x / gauge - Math.round(x / gauge)) * 4.1)

function band(layer: number) {
	const b = new Batch()
	const base = layer * 0.525
	function height(x: number, dy: number) {
		return warp(x) + base + dy - 0.08 * layer * dip(x)
	}
	const section = [
		[-3.7, -0.504],
		[-0.88, -0.504],
		[-0.65, -0.462],
		[-0.57, -0.34],
		[-0.57, 0.37],
		[-0.636, 0.494],
		[-0.76, 0.518],
		[-3.7, 0.518],
	]
	const g = skin(200, section.length, (u, _, __, j) => {
		const x = mix(-25, 25, u),
			[z, y] = section[j]
		return [x, height(x, y), z + 0.069 * Math.cos(4.7 * x)]
	})
	const uv = g.getAttribute('uv'),
		p = g.getAttribute('position')
	for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i), p.getZ(i) + p.getY(i) * 0.31)
	b.add(g, 'cut')
	for (let j = 0; j < 3; j++) {
		const at = (i: number): Point => {
			const x = i * 0.158 - 25
			return [
				x,
				height(x, -0.329 + 0.316 * j + 0.066 * Math.sin(i * 1.56 + j)),
				-0.52 + 0.088 * Math.sin(i * 1.6 + j * 2) + 0.054 * Math.cos(4.7 * x),
			]
		}
		b.wire(
			Array.from({ length: 317 }, (_, i) => at(i)),
			0.143,
			'selvage',
			6,
			1,
		)
	}
	for (let i = 0; i < 121; i++) {
		const x = -20 + 0.331 * i,
			y = height(x, 0.25 * Math.cos(i * Math.PI))
		b.wire(
			[
				[x, y, -1.12],
				[x, y, -0.573],
				[x + 0.067, y + 0.113, -0.37 + 0.07 * Math.cos(i * 2)],
			],
			0.14,
			'selvage',
			6,
			1,
		)
		const fluff = 0.078 * (1 + Math.sin(i * 83.74))
		b.wire(
			[
				[x, y, -0.5],
				[x - 0.086, y + 0.117, -0.31],
				[x + 0.21 * Math.cos(i * 61), y - 0.165 * Math.sin(94 * i), -0.262 + fluff],
			],
			0.016,
			'fiber',
			3,
			1,
		)
	}
	return b.build()
}

export class Section extends T.Group {
	private readonly red = new Yarn('upper', 0.13, 2240, 18)
	private readonly cream = new Yarn('bobbin', 0.115, 2240, 18)
	private readonly tilting = new T.Group()
	private last = NaN

	constructor(mat: T.Material) {
		super()
		this.add(this.tilting)
		for (const g of [band(1), band(-1), this.red, this.cream]) {
			const m = new T.Mesh(g, mat)
			m.frustumCulled = false
			this.tilting.add(m)
		}
		this.scale.setScalar(5.89)
		this.position.set(32.2, 100.2, 74.4)
	}
	pose(balance: number, tall: boolean) {
		this.position.y = tall ? 101.4 : 100.2
		this.rotation.y = tall ? 0.054 : -0.093
		this.scale.setScalar(tall ? 6.86 : 5.89)
		this.tilting.rotation.x = -0.031 + (tall ? 0.168 : 0.247) * balance
		if (this.last === balance) return
		this.last = balance
		const { red, cream } = lockSample(balance)
		this.red.sweep(densify(red, 3, 0.083))
		this.cream.sweep(densify(cream, 3, 0.085))
	}
}
