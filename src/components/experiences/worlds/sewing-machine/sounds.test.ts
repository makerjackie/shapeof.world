import { describe, it, expect } from 'vitest'
import { impacts } from './sounds'
import { recordings } from './recordings'
import { CLOTH, DEG, POINT, TURN, machine } from './model'

describe('crank-synchronised sound', () => {
	it('makes contact on descent and sounds once per crossing, regardless of frame rate', () => {
		const hits = impacts(0, TURN)
		const cloth = hits.filter(i => i.voice === 'cloth')
		expect(cloth).toHaveLength(1)
		const angle = cloth[0].when * TURN
		expect(angle).toBeGreaterThan(Math.PI)
		expect(machine(angle).eye - POINT).toBeCloseTo(CLOTH, 6)
		for (const count of [2, 24, 360]) {
			const all = Array.from({ length: count }, (_, i) => impacts((TURN * i) / count, (TURN * (i + 1)) / count)).flat()
			expect(all.map(i => i.voice)).toEqual(hits.map(i => i.voice))
		}
		expect(impacts(TURN, TURN)).toEqual([])
	})
	it('plays the contacts in reverse on the way back and limits discontinuities', () => {
		const a = -85 * DEG,
			b = 215 * DEG
		expect(impacts(b, a).map(i => i.voice)).toEqual(
			impacts(a, b)
				.map(i => i.voice)
				.reverse(),
		)
		expect(impacts(0, 1000)).toHaveLength(14)
		expect(impacts(0, Infinity)).toHaveLength(0)
	})
	it('keeps three separate needle and shuttle contacts shorter than a turn at sewing speed', () => {
		for (const takes of Object.values(recordings)) {
			expect(takes).toHaveLength(3)
			for (const { cut: [from, to] } of takes) {
				expect(from).toBeGreaterThan(0)
				expect(to - from).toBeGreaterThan(.03)
				expect(to - from).toBeLessThan(.15)
			}
		}
	})
})
