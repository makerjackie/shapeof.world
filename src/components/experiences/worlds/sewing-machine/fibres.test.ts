import { describe, it, expect } from 'vitest'
import { DEG, ENTERED, PITCH, distance, machine, type Point } from './model'
import { length, thread } from './thread'
import { CAPACITY, cutThreads, exposedShank, embroideryThread } from './fibres'
import { follow, seamLength } from './cloth'
import { lockSample, warp } from './lock'
import { between } from './cast'
import { band, height, pitch, weave } from './twill'
import { LOOPS, freeEnd, release } from './unpick'
import { densify, FINISH } from './geometry'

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
	it('binds every fourth pick one pick later on the next end of each ply', () => {
		for (const layer of [-1, 1]) {
			for (let end = 0; end < 4; end++) {
				const sequence = [0, 1, 2, 3].map(i => weave(i, end, layer))
				expect(sequence.filter(n => n === 1)).toHaveLength(3)
				expect(sequence.filter(n => n === -1)).toHaveLength(1)
				expect([1, 2, 3, 4].map(i => weave(i, end + 1, layer))).toEqual(sequence)
			}
		}
		for (let i = -30; i <= 30; i++) {
			const x = i * 0.1,
				top = height(x, 1, -0.488),
				bottom = height(x, -1, 0.488)
			expect(top).toBeGreaterThan(warp(x))
			expect(bottom).toBeLessThan(warp(x))
			expect((top + bottom) / 2).toBeCloseTo(warp(x), 10)
		}
	})
	it('leaves the seam open between the two rendered plies and keeps the cut fibres separate', () => {
		for (const layer of [-1, 1]) {
			const cloth = band(layer)
			const p = cloth.getAttribute('position')
			const finish = cloth.getAttribute('finish')
			const indices = cloth.getIndex()!
			let gap = Infinity
			let longest = 0
			for (let i = 0; i < p.count; i++) {
				const side = layer * (p.getY(i) - warp(p.getX(i)))
				gap = Math.min(gap, side)
			}
			// An index joining adjacent tufts would draw a long sliver of
			// cotton across a pick end. Inspect the actual triangle edges.
			for (let i = 0; i < indices.count; i += 3) {
				if (finish.getX(indices.getX(i)) !== FINISH.fiber) continue
				for (let j = 0; j < 3; j++) {
					const a = indices.getX(i + j)
					const b = indices.getX(i + ((j + 1) % 3))
					longest = Math.max(longest, Math.hypot(p.getX(b) - p.getX(a), p.getY(b) - p.getY(a), p.getZ(b) - p.getZ(a)))
				}
			}
			cloth.dispose()
			expect(gap).toBeGreaterThan(0)
			expect(longest).toBeGreaterThan(0)
			expect(longest).toBeLessThan(pitch / 4)
		}
	})
	it('passes white through red with two opposite crossings and the contact in the seam', () => {
		const { red, cream } = lockSample(0)
		const middle = (points: Point[]) => {
			const i = points.findIndex(p => p[0] >= 0)
			const a = points[i - 1],
				b = points[i]
			return between(a, b, -a[0] / (b[0] - a[0]))
		}
		const bend = middle(red),
			bridge = middle(cream)
		expect(bend[1]).toBeLessThan(0)
		expect(bridge[1]).toBeGreaterThan(0)
		expect((bend[1] + bridge[1]) / 2).toBeCloseTo(0, 2)
		expect(distance(bend, bridge)).toBeCloseTo(0.245, 2)
		// Intersect the polylines as seen from the cut face, then
		// recover depth to check which thread passes in front.
		const crossings: number[] = []
		for (let i = 1; i < red.length; i++) {
			const a = red[i - 1],
				b = red[i]
			if (Math.abs(a[0]) > 0.47) continue
			const dx = b[0] - a[0],
				dy = b[1] - a[1]
			for (let j = 1; j < cream.length; j++) {
				const c = cream[j - 1],
					d = cream[j]
				if (Math.abs(c[0]) > 0.47) continue
				const ex = d[0] - c[0],
					ey = d[1] - c[1]
				const det = dx * ey - dy * ex
				if (Math.abs(det) < 1e-10) continue
				const x = c[0] - a[0],
					y = c[1] - a[1]
				const t = (x * ey - y * ex) / det,
					u = (x * dy - y * dx) / det
				if (t >= 0 && t < 1 && u >= 0 && u < 1) crossings.push(between(a, b, t)[2] - between(c, d, u)[2])
			}
		}
		expect(crossings).toHaveLength(2)
		expect(crossings[0]).toBeGreaterThan(0.245)
		expect(crossings[1]).toBeLessThan(-0.245)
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
	it('settles the freed end into open bends without a knot on the table', () => {
		let nearest = Infinity
		for (let i = 0; i <= 120; i++) {
			const path = densify(freeEnd('chain', i / 120), 8, 0.097)
			const arc = [0]
			const grid = new Map<number, number[]>()
			for (let j = 0; j < path.length; j++) {
				const p = path[j]
				if (j) arc.push(arc[j - 1] + distance(p, path[j - 1]))
				// Skip the part still looped through the swatch. Two distant
				// parts of the return bend must clear one full yarn diameter.
				if (p[0] < 5 && p[2] > -7) continue
				const cell = Math.floor(p[0]) + 256 * Math.floor(p[2])
				for (let dx = -1; dx <= 1; dx++)
					for (let dz = -1; dz <= 1; dz++) {
						const adjacent = grid.get(cell + dx + 256 * dz)
						if (!adjacent) continue
						for (const k of adjacent) if (arc[j] - arc[k] > 1) nearest = Math.min(nearest, distance(p, path[k]))
					}
				const bucket = grid.get(cell)
				if (bucket) bucket.push(j)
				else grid.set(cell, [j])
			}
		}
		expect(nearest).toBeGreaterThan(2 * 0.212)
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
