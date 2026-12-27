import { expect, test } from 'vitest'
import { Group, Vector3 } from 'three'
import { partHit, resolveHit, wheelRepresentative } from './part-hit'

test('selecting another corner with the same part id follows its own exploded transform', () => {
	const rig = new Group()
	rig.position.set(2, 0.2, 4)
	rig.rotation.y = 0.7
	const hits = []
	for (const x of [-1, 1])
		for (const z of [-1, 1]) {
			const wheel = new Group()
			wheel.userData.teardownId = 'susp-tyres'
			wheel.position.set(x, 0.335, z)
			wheel.rotation.z = Math.PI / 2
			rig.add(wheel)
			const point = wheel.localToWorld(new Vector3(0, 0.25, 0))
			const original = point.clone()
			const hit = partHit(wheel, point)
			hits.push(hit)
			expect(point.equals(original)).toBe(true)
			expect(resolveHit(hit, new Vector3()).distanceTo(original)).toBeLessThan(1e-9)
			wheel.position.z += z * 0.4
		}
	const locations = hits.map((hit) => rig.worldToLocal(resolveHit(hit, new Vector3())))
	expect(new Set(locations.map((p) => [Math.round(p.x), Math.round(p.z)].join(','))).size).toBe(4)
	for (const p of locations) expect(Math.abs(p.z)).toBeCloseTo(1.4)
})

test('only the front right wheel projects the shared tyre and rim menu target', () => {
	const representatives = []
	for (const axle of ['front', 'rear'] as const) {
		for (const side of [-1, 1] as const) {
			if (wheelRepresentative(axle, side)) representatives.push([axle, side])
		}
	}
	expect(representatives).toEqual([['front', 1]])
})
