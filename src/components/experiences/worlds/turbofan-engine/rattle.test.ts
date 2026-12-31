import { describe, expect, it } from 'vitest'
import { recordings } from './recordings'
import { ROWS } from './model'
import { seat } from './rattle'

describe('the windmilling rotor', () => {
	it('passes a seat per blade in either direction, with no extra contacts', () => {
		let previous = seat(0)
		for (let i = 1; i <= 4096; i++) {
			const s = seat((i * Math.PI) / 2048)
			expect(s === previous || s === previous + 1).toBe(true)
			previous = s
		}
		expect(previous - seat(0)).toBe(ROWS.fanBlades)
		expect(seat(0.42) - seat(0.42 - Math.PI * 2)).toBe(ROWS.fanBlades)
	})
	it('keeps a separate forward spool-down and three blade seatings', () => {
		expect(recordings.blade).toHaveLength(3)
		expect(recordings.start.url).not.toBe(recordings.down.url)
		expect(recordings.start.cut[1]).toBeLessThan(8)
		expect(recordings.down.cut[1]).toBeGreaterThan(5)
	})
})
