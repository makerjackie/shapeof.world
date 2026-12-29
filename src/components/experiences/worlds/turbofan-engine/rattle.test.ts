import { describe, expect, it } from 'vitest'
import { ROWS } from './model'
import { imprint, seat } from './rattle'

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
	it('limits every impact and lets the ring decay before the buffer ends', () => {
		for (const rate of [44100, 48000])
			for (let i = 0; i < 5; i++) {
				const data = new Float32Array(Math.ceil(rate * 0.313))
				imprint(data, rate, i)
				const peak = (a: Float32Array) => a.reduce((m, x) => Math.max(m, Math.abs(x)), 0)
				expect(peak(data)).toBeLessThan(0.119)
				expect(peak(data.subarray(0, 512))).toBeGreaterThan(0.043)
				expect(peak(data.subarray(-512))).toBeLessThan(0.005)
			}
	})
})
