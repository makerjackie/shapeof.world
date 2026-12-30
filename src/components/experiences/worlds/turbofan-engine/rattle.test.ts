import { describe, expect, it } from 'vitest'
import { ROWS } from './model'
import { decaySeconds, imprint, seat } from './rattle'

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
	it('keeps a quiet room tail after the strike and rolls off the highest modes', () => {
		const rate = 48000
		for (let variant = 0; variant < 5; variant++) {
			const samples = new Float32Array(Math.ceil(rate * decaySeconds))
			imprint(samples, rate, variant)
			const rms = (a: number, b: number) => {
				const part = samples.subarray(a * rate, b * rate)
				return Math.sqrt(part.reduce((n, s) => n + s * s, 0) / part.length)
			}
			const tail = rms(0.35, 0.45)
			expect(tail).toBeGreaterThan(0.00015)
			expect(tail).toBeLessThan(rms(0, 0.1) * 0.08)
			expect(rms(0.54, 0.62)).toBeLessThan(tail)
			// Compare energy around each of the two upper resonances
			// with the two midrange ones, including their tuning offsets.
			const amplitude = (hz: number) => {
				const w = (2 * Math.PI * hz * (1 + 0.048 * Math.sin(hz * variant))) / rate
				let x = 0,
					y = 0
				for (let i = 0; i < 0.1 * rate; i++) {
					x += samples[i] * Math.sin(w * i)
					y += samples[i] * Math.cos(w * i)
				}
				return Math.hypot(x, y)
			}
			expect(amplitude(2253) + amplitude(3889)).toBeLessThan((amplitude(369) + amplitude(817)) * 0.33)
		}
	})
	it('limits every impact and lets the ring decay before the buffer ends', () => {
		for (const rate of [44100, 48000])
			for (let i = 0; i < 5; i++) {
				const data = new Float32Array(Math.ceil(rate * decaySeconds))
				imprint(data, rate, i)
				const peak = (a: Float32Array) => a.reduce((m, x) => Math.max(m, Math.abs(x)), 0)
				expect(peak(data)).toBeLessThan(0.119)
				expect(peak(data.subarray(0, 512))).toBeGreaterThan(0.043)
				expect(peak(data.subarray(-512))).toBeLessThan(0.005)
			}
	})
})
