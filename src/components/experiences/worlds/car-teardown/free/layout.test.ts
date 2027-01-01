import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import {
	access, arranged, blocker, bounds, car, corners, footprint, initial, obstacles, overlaps,
	pieces, portrait, publish, readLayout, rect, settle, type Floor, type Piece,
} from './layout'

describe('Free teardown', () => {
	it('retains wheels with their own five nuts and permits either door for the centre seats', () => {
		for (const corner of corners) {
			const wheel = `wheel${corner}` as const, nuts = `nuts${corner}` as const
			expect(blocker({}, wheel)).toBe(nuts)
			expect(blocker({ [nuts]: [0, 0] }, wheel)).toBeUndefined()
			expect(blocker({ [nuts]: [0, 0], [wheel]: [0, 0] }, nuts)).toBe(wheel)
		}
		const throughRight: Floor = { doorR: [0, 0], seatR: [0, 0], driver: [0, 0] }
		expect(blocker(throughRight, 'back')).toBeUndefined()
		expect(blocker(throughRight, 'seatR')).toBe('driver')
		expect(blocker({ ...throughRight, doorL: [0, 0], seatL: [0, 0] }, 'seatR')).toBeUndefined()
		expect(blocker({}, 'back', -1)).toBe('doorL')
	})
	it('reaches both endpoints from every admissible configuration, by one legal grab at a time', () => {
		// Every edge is reversible. Search the whole graph from each end,
		// and independently enumerate valid states using the clearance table.
		const bit = (p: Piece) => 1 << pieces.indexOf(p)
		const all = 2 ** pieces.length - 1
		const valid = (n: number) => pieces.every(p => !(n & bit(p)) || !access[p] || access[p]!.some(q => n & bit(q)))
		const reached = new Uint8Array(all + 1)
		for (const dir of [0, 1]) {
			const queue = [dir ? all : 0]
			reached[queue[0]] |= 1 << dir
			for (const n of queue) {
				const floor: Floor = {}
				for (const p of pieces) if (n & bit(p)) floor[p] = portrait[p]
				for (const p of pieces) {
					const next = n ^ bit(p)
					const ok = !blocker(floor, p)
					if (ok !== valid(next)) throw new Error(`bad edge ${n} at ${p}`)
					if (!ok || !!(n & bit(p)) !== !!dir || (reached[next] & (1 << dir))) continue
					reached[next] |= 1 << dir
					queue.push(next)
				}
			}
		}
		let count = 0
		for (let n = 0; n <= all; n++) if (valid(n)) {
			if (reached[n] !== 3) throw new Error(`stranded at ${n}`)
			count++
		}
		expect(count).toBe(3 ** 4 * (4 + 5 * 4) * 2 ** 3)
	})
	it('leaves daylight between the entire set and within the studio', () => {
		const boxes = obstacles(portrait)
		expect(boxes).toHaveLength(pieces.length + 1)
		for (const [i, a] of boxes.entries()) {
			expect(Math.abs(a.x) + a.w / 2).toBeLessThan(bounds.x)
			expect(Math.abs(a.z) + a.d / 2).toBeLessThan(bounds.z)
			for (const b of boxes.slice(i + 1)) expect(overlaps(a, b)).toBe(false)
		}
	})
	it('lands as close as the neighbouring parts allow, even for identical releases', () => {
		expect(settle('hood', {}, [1, 3])).toEqual([1, 3])
		for (const point of [[0, 0], [19, -7], [-2, 2], [4, 2], [0, 4]] as const) {
			const floor: Floor = {}
			for (const id of pieces) {
				const at = settle(id, floor, point)
				const [w, d] = footprint(id)
				expect(Math.abs(at[0]) + w / 2).toBeLessThanOrEqual(bounds.x)
				expect(Math.abs(at[1]) + d / 2).toBeLessThanOrEqual(bounds.z)
				const box = rect(id, at)
				expect(overlaps(box, car)).toBe(false)
				expect(obstacles(floor).some(b => overlaps(b, box))).toBe(false)
				floor[id] = at
				const saved = encodeShareState(publish({ floor, arranged: false }))
				expect(readLayout(decodeShareState(saved)).floor).toEqual(floor)
			}
		}
	})
	it('round trips a photograph and rejects forged or trapped placements', () => {
		expect(readLayout(decodeShareState(encodeShareState(publish(arranged()))))).toEqual(arranged())
		expect(readLayout({ loose: '~~~~~' })).toEqual(initial())
		expect(readLayout({ loose: '4aaaa' })).toEqual(initial())
		expect(readLayout({ loose: '0zzzz' }).floor.nutsFL![0]).toBeLessThan(bounds.x)
	})
})
