import { BufferAttribute } from 'three'
import type { Model } from './decode'
import { clamp, ease, section } from './model'

/** The no-jump view is a comparative section. Preserve the four pins in
 * the body of the bracket. Introduce the entire outer seat only when the
 * straight length between the furthest pocket and the notch has cleared.
 * No wooden block is ever pushed through its neighbour. */
const pocket = 303,
	cheek = 509,
	free = cheek - pocket - 15
export const firstSeat = 1 - free / section.out
export const setback = (travel: number) => (1 - clamp(travel)) * section.out
export const revealSeat = (travel: number) => ease((travel - firstSeat) / 0.179)

export function reachZ(z: number, travel: number) {
	const along = clamp((z - pocket) / (cheek - pocket))
	const offset = Math.min(free, setback(travel))
	const shorten = (1 - ease(travel / firstSeat)) * 0.881
	return z - along * offset - Math.max(0, z - cheek) * shorten
}

/** Update only the vertices belonging to the three longitudinal timbers.
 * Share the same positions with the depth pass, so wet silhouettes and
 * cast shadows follow each other. A second copy holds the original cut. */
export class Projection {
	readonly position: BufferAttribute
	private readonly movable: Uint32Array
	private min = Infinity
	private max = 0
	private last = 1
	constructor(private model: Model) {
		const affected = new Set<number>()
		for (const p of model.parts) {
			if (p.id !== 'hua' && p.id !== 'rufu' && p.id !== 'cao') continue
			for (const index of model.index.subarray(p.offset, p.offset + p.count)) {
				const z = index * 3 + 2
				if (model.position[z] <= pocket) continue
				affected.add(z)
				this.min = Math.min(this.min, z)
				this.max = Math.max(this.max, z)
			}
		}
		this.position = new BufferAttribute(model.position.slice(), 3)
		this.movable = Uint32Array.from(affected)
	}
	move(travel: number) {
		if (travel === this.last) return
		for (const z of this.movable) this.position.array[z] = reachZ(this.model.position[z], travel)
		this.position.clearUpdateRanges()
		this.position.addUpdateRange(this.min, this.max - this.min + 1)
		this.position.needsUpdate = true
		this.last = travel
	}
}
