import { describe, it, expect } from 'vitest'
import { DEG, ENTERED, PITCH, distance, machine, type Point } from './model'
import { length, thread } from './thread'
import { CAPACITY, cutThreads, exposedShank, embroideryThread } from './fibres'
import { follow, seamLength } from './cloth'
import { lockSample } from './lock'
import { LOOPS, freeEnd, release } from './unpick'
import { densify } from './geometry'

describe('the actual yarns sent to the GPU', () => {
	it('fits every sweep, including the briefly doubled set of landmarks at capture', () => {
		const peak = { eye: 0, red: 0, cream: 0, coarse: 0 }
		for (let i = 0; i <= 1801; i++) {
			const p = machine(i === 1801 ? ENTERED + 1e-7 : i * 0.2 * DEG)
			const line = thread(p)
			peak.eye = Math.max(peak.eye, exposedShank(p, line).length)
			peak.coarse = Math.max(peak.coarse, line.path.length, embroideryThread(p, line, 0.4).length)
			for (const zoom of [0.55, 0.821, 1]) {
				const { red, cream } = cutThreads(p, line, zoom)
				peak.red = Math.max(peak.red, red.length)
				peak.cream = Math.max(peak.cream, cream.length)
			}
		}
		expect(peak.coarse).toBeGreaterThan(216)
		for (const k of Object.keys(peak) as (keyof typeof peak)[]) expect(peak[k], k).toBeLessThanOrEqual(CAPACITY[k])
	})
	it('does not stretch the stitch pitch at the two edges of the table', () => {
		let maxError = 0
		for (let start = 0; start <= seamLength - PITCH; start += PITCH) {
			const seam: Point[] = Array.from({ length: 37 }, (_, i) => {
				const { h, z } = follow(start + (i * PITCH) / 36)
				return [0, h, z]
			})
			maxError = Math.max(maxError, Math.abs(length(seam) - PITCH))
		}
		expect(seamLength).toBeGreaterThan(255)
		expect(follow(seamLength).h).toBeLessThan(-96)
		expect(maxError).toBeLessThan(0.012)
	})
	it('moves the interlock between the layers without passing the red thread through the white one', () => {
		let last = -Infinity
		let nearest = Infinity
		for (let n = -40; n <= 40; n++) {
			const { red, cream, seat } = lockSample(n / 40)
			expect(seat).toBeGreaterThan(last)
			if (n === -40) expect(seat).toBeLessThan(-1.06)
			if (n === 0) expect(seat).toBe(0)
			if (n === 40) expect(seat).toBeGreaterThan(1.06)
			last = seat
			const vicinity = (p: Point) => Math.abs(p[0]) < 0.64 && Math.abs(p[1] - seat) < 0.8
			const a = densify(red, 8, 0.038).filter(vicinity)
			const b = densify(cream, 8, 0.038).filter(vicinity)
			for (const x of a) for (const y of b) nearest = Math.min(nearest, distance(x, y))
		}
		expect(nearest).toBeGreaterThan(0.13 + 0.115)
		expect(nearest).toBeLessThan(0.266)
	})
	it('returns all the pulled yarn to the table and never stretches either sample', () => {
		const chain = length(freeEnd('chain', 0))
		const lock = length(freeEnd('lock', 0))
		let error = 0
		for (let i = 0; i <= 174; i++) {
			const t = i / 174
			error = Math.max(error, Math.abs(length(freeEnd('lock', t)) - lock))
			for (const hand of [undefined, { dx: 13, dz: 7.2 }, { dx: -6, dz: -15 }]) {
				const points = freeEnd('chain', t, hand)
				error = Math.max(error, Math.abs(length(points) - chain))
			}
		}
		expect(error).toBeLessThan(2e-6)
	})
	it('unlocks the chain from the finishing end while the other seam holds at its next stitch', () => {
		const lock = freeEnd('lock', 0)
		const fixed = 4 * (LOOPS - 1) + LOOPS - 1
		let left = LOOPS
		for (let i = 0; i <= 100; i++) {
			const t = i / 100
			const remaining = release('chain', t).left
			expect(remaining).toBeLessThanOrEqual(left)
			left = remaining
			expect(release('lock', t).whole).toBe(0)
			const tug = freeEnd('lock', t)
			expect(tug.slice(0, fixed)).toEqual(lock.slice(0, fixed))
			expect(densify(freeEnd('chain', t), 8, 0.097).length).toBeLessThan(2440)
		}
		expect(left).toBe(0)
		expect(freeEnd('chain', 1).every(p => p[0] > 5 || p[2] < -7)).toBe(true)
	})
})
