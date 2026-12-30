import { describe, it, expect } from 'vitest'
import { impacts, strike } from './sounds'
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
	it('preserves the fabric contact at low speed without accumulating DC', () => {
		for (const kind of ['shuttle', 'cloth', 'crank', 'pawl'] as const) {
			for (const variant of [0, 1, 2]) {
				const wave = strike(kind, 48000, variant)
				expect(Math.abs(wave.reduce((s, v) => s + v, 0) / wave.length)).toBeLessThan(1e-7)
				if (kind === 'cloth') expect(Math.max(...wave.map(Math.abs))).toBeGreaterThan(.24)
			}
		}
	})

	it('keeps each damped impact finite, short and quiet at the tail', () => {
		for (const rate of [44100, 48000])
			for (const kind of ['shuttle', 'cloth', 'crank', 'pawl'] as const) {
				const pulse = strike(kind, rate)
				expect(pulse.length / rate).toBeLessThan(0.14)
				const peak = Math.max(...pulse.map(Math.abs))
				expect(peak).toBeGreaterThan(0.1)
				expect(peak).toBeLessThan(1)
				expect(Math.max(...pulse.slice(-100).map(Math.abs))).toBeLessThan(0.006)
			}
	})
})
