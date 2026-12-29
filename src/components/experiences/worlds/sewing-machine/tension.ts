import * as T from 'three'
import { Batch, Yarn, skin, densify } from './geometry'
import { TURN } from './model'
import { lockSample } from './lock'
import { band } from './twill'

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
	// A recessed screwdriver slot. Pack more samples into the two
	// narrow ends so the rolled rim survives the close-up.
	const lip = [
		[58.09, 4.46],
		[58.22, 4.576],
		[58.784, 4.58],
		[58.911, 4.549],
		[58.984, 4.429],
		[58.995, 4.33],
		[58.995, 0, 0.114],
		[58.969, 0, 0.06],
		[58.894, 0, 0.017],
		[58.84, 0, 0],
		[58.328, 0, 0],
	]
	b.add(
		skin(lip.length - 1, 136, (_, v, i) => {
			const [z, outer, round] = lip[i]
			const a = TURN * v - 0.362 * Math.sin(2 * TURN * v)
			const r = outer || ((Math.cos(a) / (3.52 + round)) ** 12 + (Math.sin(a) / (0.417 + round)) ** 12) ** (-1 / 12)
			return [r * Math.cos(a + 0.32), r * Math.sin(a + 0.32), z]
		}),
		'satin',
	)
	b.drum([0, 0, 58.118], 'z', 0.496, 4.48, 'black', 48)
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
		this.position.set(tall ? 35.15 : 33.8, tall ? 102.53 : 102.94, 74.4)
		this.rotation.y = tall ? -0.164 : 0.04
		this.scale.setScalar(tall ? 6.99 : 6.22)
		this.tilting.rotation.x = -0.152 + (tall ? 0.19 : 0.259) * balance
		if (this.last === balance) return
		this.last = balance
		const { red, cream } = lockSample(balance)
		this.red.sweep(densify(red, 3, 0.083))
		this.cream.sweep(densify(cream, 3, 0.085))
	}
}
