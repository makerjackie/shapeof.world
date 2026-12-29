import type { BufferGeometry } from 'three'
import { describe, expect, it } from 'vitest'
import { basket, shuttleBed } from './bobbin'
import { throatPlate } from './cloth'
import { CASE } from './cast'
import { AXLE, LOW_EYE, NEEDLE_RADIUS, POINT } from './model'

// The full cylinder enclosing the tapered point at its lowest position
// covers all earlier and later needle positions in the shuttle compartment.
// A distance to a triangle's AABB is a conservative lower bound: it also
// catches wide faces across the slot whose vertices are all far away.
function toNeedle(g: BufferGeometry) {
	const v = g.getAttribute('position'),
		tri = g.getIndex()!
	const nearest = (a: number, b: number, c: number) => Math.max(0, Math.min(a, b, c), -Math.max(a, b, c))
	let gap = Infinity
	for (let i = 0; i < tri.count; i += 3) {
		const a = tri.getX(i),
			b = tri.getX(i + 1),
			c = tri.getX(i + 2)
		const x = nearest(v.getX(a), v.getX(b), v.getX(c))
		const z = nearest(v.getZ(a), v.getZ(b), v.getZ(c))
		const y = Math.max(0, LOW_EYE - POINT - Math.max(v.getY(a), v.getY(b), v.getY(c)))
		gap = Math.min(gap, Math.hypot(x, y, z) - NEEDLE_RADIUS)
	}
	return gap
}

describe('the solids used for the actual cutaway', () => {
	it('leaves the needle passage open through the plate, race and top of the bobbin case', () => {
		for (const solid of [basket, shuttleBed, throatPlate]) {
			const g = solid()
			expect(toNeedle(g), solid.name).toBeGreaterThan(0.5)
			g.dispose()
		}
	})
	it('fits every vertex of the cutaway, winding and fasteners inside the tested cylindrical guard', () => {
		const g = basket(),
			v = g.getAttribute('position')
		let excess = -Infinity
		for (let i = 0; i < v.count; i++) {
			const x = v.getX(i),
				r = Math.hypot(v.getY(i) - AXLE, v.getZ(i))
			excess = Math.max(excess, CASE.back - x, x - CASE.face, r - CASE.radius)
		}
		expect(excess).toBeLessThan(3e-6) // Float32 rounding of the outer ring
		g.dispose()
	})
})
