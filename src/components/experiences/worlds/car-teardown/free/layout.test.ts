import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import {
	arranged, blocker, bounds, bundle, clear, corners, either, initial, inside, obstacles, overlaps,
	pieces, portrait, putDown, required, type Floor, type Piece,
} from './layout'

import { publish, readLayout } from './codec'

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
	it('unlocks a single reachable joint instead of suggesting a hidden assembly', () => {
		expect(blocker({ nutsFR: [0,0] }, 'caliperFR')).toBe('wheelFR')
		expect(blocker({}, 'glassL')).toBe('doorL')
		expect(blocker({}, 'engine')).toBe('hood')
		expect(blocker({ wiperL: [0,0], wiperR: [0,0], screen: [0,0], handwheel: [0,0] }, 'steering')).toBe('dash')
		expect(blocker({ doorR: [0,0], glassR: [1,2] }, 'doorR')).toBe('glassR')
		expect(blocker({ doorR: [0,0], glassR: [1,2] }, 'doorR', 1, true)).toBeUndefined()
	})

	// Count even the alternatives as edges. In any legal partial floor
	// the first remaining vertex of a topological order can be removed.
	// Conversely the last removed vertex in that order has no outstanding
	// dependants. Induction works in either direction, also for the quotient
	// graph and a partly populated group shared between screen sizes.
	for (const compact of [false, true]) {
		const head = (p: Piece) => bundle({}, p, compact)[0]
		const ids = [...new Set(pieces.map(head))]
		const members = new Map(ids.map(id => [id, bundle({}, id, compact)]))
		const parents = (id: Piece) => new Set(members.get(id)!.flatMap(p =>
			[...(required[p] ?? []), ...(either[p] ?? [])].map(head).filter(q => q !== id)))
		const edges = new Map(ids.map(id => [id, [...parents(id)]]))
		it('is acyclic for ' + ids.length + ' handles, including alternative exits', () => {
			expect(pieces).toHaveLength(65)
			expect(ids).toHaveLength(compact ? 33 : 65)
			const sorted = new Set<Piece>()
			while (sorted.size < ids.length) {
				const next = ids.find(p => !sorted.has(p) && edges.get(p)!.every(q => sorted.has(q)))
				if (!next) throw new Error('Cycle through ' + ids.filter(p => !sorted.has(p)).join(', '))
				sorted.add(next)
			}
			expect(sorted.size).toBe(ids.length)
		})
		it('walks 15,000 shuffled orders out and back with ' + ids.length + ' handles', () => {
			let state = 4858
			const pick = (n: number) => {
				state = (Math.imul(state, 1664525) + 1013904223) >>> 0
				return Math.floor((state / 4294967296) * n)
			}
			const rows = ids.map(id => ({ id, members: members.get(id)!, links: [] as number[], count: edges.get(id)!.length }))
			for (const [i, row] of rows.entries()) for (const parent of edges.get(row.id)!) rows[ids.indexOf(parent)].links.push(i)
			const start = rows.map(row => row.count)
			for (let walk = 0; walk < 15000; walk++) {
				const waiting = [...start]
				const open: number[] = [], path: number[] = []
				const floor: Floor = {}
				for (let i = 0; i < rows.length; i++) if (!waiting[i]) open.push(i)
				while (open.length) {
					const at = pick(open.length), index = open[at], row = rows[index]
					open[at] = open[open.length - 1]
					open.pop()
					if (blocker(floor, row.id, 1, compact)) throw new Error('Cannot remove ' + row.id)
					for (const p of row.members) floor[p] = portrait[p]
					for (const child of row.links) if (!--waiting[child]) open.push(child)
					path.push(index)
				}
				if (path.length !== rows.length) throw new Error('Stranded on path ' + walk)
				for (const i of path.reverse()) {
					const { id, members } = rows[i]
					if (blocker(floor, id, 1, compact)) throw new Error('Cannot return ' + id)
					for (const p of members) delete floor[p]
				}
				if (Object.keys(floor).length) throw new Error('Parts left over')
			}
		}, 15000)
	}

	it('finishes in either direction from mixed desktop and touch states, using either exit', () => {
		let seed = 4858
		const pick = (n: number) => {
			seed = (Math.imul(16807, seed) + 101) >>> 0
			return Math.floor(seed / 4294967296 * n)
		}
		// Let the visitor change device, pick a different handle or change
		// direction mid-task. A hint must always be immediately actionable.
		const step = (floor: Floor, id: Piece) => {
			const compact = !!pick(2), side = pick(2) ? 1 : -1
			const fitting = !!floor[id]
			const next = blocker(floor, id, side, compact) ?? id
			if (!!floor[next] !== fitting || blocker(floor, next, side, compact)) throw new Error('Unreachable hint for ' + id)
			for (const q of bundle(floor, next, compact)) {
				if (fitting) delete floor[q]
				else floor[q] = portrait[q]
			}
			if (pieces.some(p => floor[p] && !clear(p, q => !!floor[q]))) throw new Error('Broken group at ' + next)
		}
		for (let trial = 0; trial < 512; trial++) {
			const partial: Floor = trial % 2 ? arranged().floor : {}
			for (let j = 0; j < 45; j++) step(partial, pieces[pick(pieces.length)])
			for (const fitting of [false, true]) {
				const floor = { ...partial }
				for (let j = 0; j < pieces.length; j++) {
					const candidates = pieces.filter(p => !!floor[p] === fitting)
					if (!candidates.length) break
					step(floor, candidates[pick(candidates.length)])
				}
				expect(Object.keys(floor)).toHaveLength(fitting ? 0 : pieces.length)
			}
		}
	})

	function verify(floor: Floor) {
		const boxes = obstacles(floor)
		for (const [i, a] of boxes.entries()) {
			if (!inside(a) || boxes.slice(i + 1).some(b => overlaps(a, b))) throw new Error('Collision at ' + JSON.stringify(a))
		}
	}
	it('leaves daylight around both full-size compositions and keeps four seats together', () => {
		for (const vertical of [false,true]) {
			const { floor } = arranged(vertical)
			expect(Object.keys(floor)).toHaveLength(pieces.length)
			verify(floor)
			expect(new Set([floor.driver, floor.seatL, floor.seatR, floor.back].map(p => p![0])).size).toBe(1)
		}
	})
	it('makes small parts give way on a phone and leaves room when fitting the glass back into a loose door', () => {
		const near: Floor = { nutsFR: [0, 2.55], nutsFL: [1.23, 3.3] }
		const compact = putDown(near, 'hood', ['hood'], [0, 2.55], true)
		expect(compact.hood).toEqual([0, 2.55])
		expect(compact.nutsFR).not.toEqual(near.nutsFR)
		expect(compact.nutsFL).toBe(near.nutsFL)
		verify(compact)
		const full = putDown(near, 'hood', ['hood'], [0, 2.55], false)
		expect(full.nutsFR).toBe(near.nutsFR)
		verify(full)
		const parts: Floor = { doorR: [0, 1.58], glassR: [2, 3.7], hood: [0, 2.86] }
		verify(parts)
		const fitted = putDown(parts, 'glassR', ['glassR'], undefined, false)
		expect(fitted.glassR).toBeUndefined()
		expect(fitted.doorR).not.toEqual(parts.doorR)
		verify(fitted)
	})
	it('lands as close as neighbours allow and round trips every crowded floor', () => {
		expect(putDown({}, 'hood', ['hood'], [1, 3], false).hood).toEqual([1, 3])
		for (const compact of [false,true]) for (const point of [[0,0], [19,-7], [-2,2], [4,2], [0,4]] as const) {
			let floor: Floor = {}
			while (Object.keys(floor).length < pieces.length) {
				const candidate = pieces.find(p => !floor[p])!
				const id = blocker(floor, candidate, 1, compact) ?? candidate
				floor = putDown(floor, id, bundle(floor, id, compact), point, compact)
				verify(floor)
				const saved = encodeShareState(publish({ floor, arranged: false }))
				expect(saved.length).toBeLessThan(310)
				expect(readLayout(decodeShareState(saved)).floor).toEqual(floor)
			}
		}
	})
	it('round trips the photo in either orientation and falls back to the whole car on damaged or trapped links', () => {
		for (const tall of [false, true]) {
			const shot = arranged(tall)
			const link = encodeShareState(publish(shot))
			expect(link).toBe('step:free,laid:1')
			expect(readLayout(decodeShareState(link), tall)).toEqual(shot)
			shot.arranged = false
			const full = encodeShareState(publish(shot))
			expect(readLayout(decodeShareState(full)).floor).toEqual(shot.floor)
			expect(readLayout(decodeShareState(full.slice(0,-2)))).toEqual(initial())
			const changed = decodeShareState(full)
			changed.p1 = (changed.p1[0] === 'a' ? 'f' : 'a') + changed.p1.slice(1)
			expect(readLayout(changed)).toEqual(initial())
		}
		for (const floor of [{wheelFR: [2,4]}, {doorL:[0,0]}, {hood:[0,4],front:[0,4]}] as Floor[]) {
			expect(readLayout(decodeShareState(encodeShareState(publish({floor,arranged:false}))))).toEqual(initial())
		}
		expect(readLayout({ laid: '1', p: 'bad' })).toEqual(initial())
		expect(readLayout({ laid: 'bad', loose: '0zzzz' })).toEqual(initial())
		expect(readLayout({ more: '0zzzz' })).toEqual(initial())
		expect(readLayout({ loose: '~~~~~' })).toEqual(initial())
		expect(readLayout({ loose: '4aaaa' })).toEqual(initial())
		expect(readLayout({ loose: '0zzzz' }).floor.nutsFL![0]).toBeLessThan(bounds.x)
	})
})
