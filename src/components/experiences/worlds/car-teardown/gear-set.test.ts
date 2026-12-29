import { describe, expect, it, vi } from 'vitest'
import { GearSet } from './gear-set'
import { createGearboxGear, GEARBOX_GEARS } from './transmission-geometry'

describe('the gearbox on the continuous engine-to-shaft shot', () => {
	it('makes at most one part per idle callback and reuses teeth at close-up resolution', () => {
		const train = new GearSet()
		const count = GEARBOX_GEARS.length
		expect(count).toBe(13)
		for (let i = 0; i < count; i++) expect(train.prepareOne()).toBe(true)
		expect(train.prepareOne()).toBe(false)
		expect(train.prepareOne()).toBe(false)
		const wheels = GEARBOX_GEARS.map((node) => train.gear(node))
		expect(new Set(wheels).size).toBe(count)
		for (const [i, node] of GEARBOX_GEARS.entries()) {
			expect(train.gear(node)).toBe(wheels[i])
			expect(wheels[i].getAttribute('color').count).toBe(wheels[i].getAttribute('position').count)
		}
		const original = createGearboxGear(GEARBOX_GEARS[0], 8)
		expect(wheels[0].getAttribute('position').count).toBe(original.getAttribute('position').count)
		original.dispose()
		const dogs = train.coupling()
		expect(train.coupling()).toBe(dogs)
		const freed = vi.fn()
		for (const g of [...wheels, dogs.ring, dogs.teeth]) g.addEventListener('dispose', freed)
		train.dispose()
		train.dispose()
		expect(freed).toHaveBeenCalledTimes(count + 2)
	})
	it('keeps the same dimensions with fewer tooth samples on the downhill rig', () => {
		const normal = new GearSet(), far = new GearSet(5)
		let savings = 0
		for (const node of GEARBOX_GEARS) {
			const a = normal.gear(node), b = far.gear(node)
			a.computeBoundingBox()
			b.computeBoundingBox()
			expect(a.boundingBox!.min.distanceTo(b.boundingBox!.min)).toBeLessThan(.0002)
			expect(a.boundingBox!.max.distanceTo(b.boundingBox!.max)).toBeLessThan(.0002)
			savings += ((a.index?.count ?? a.attributes.position.count) - (b.index?.count ?? b.attributes.position.count)) / 3
		}
		expect(savings).toBeGreaterThan(25000)
		normal.dispose()
		far.dispose()
	})
	it('can jump to a gear before preparation finishes and release a partial train', () => {
		const train = new GearSet()
		const node = GEARBOX_GEARS[GEARBOX_GEARS.length - 1]
		const quick = train.gear(node)
		expect(train.prepareOne()).toBe(true)
		expect(train.gear(node)).toBe(quick)
		const freed = vi.fn()
		quick.addEventListener('dispose', freed)
		train.dispose()
		expect(freed).toHaveBeenCalledOnce()
		expect(train.gear(node)).not.toBe(quick)
		train.dispose()
	})
})
