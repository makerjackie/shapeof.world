import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Euler, Ray, Vector3 } from 'three'
import { knock, lastJoint } from './knock'
import { bell } from './atmosphere'
import { loadPath, contactUniforms } from './contacts'
import { Projection, firstSeat, revealSeat, setback } from './projection'
import { ready, wrongWay, joint, loose, landing, type Place } from './assembly'
import { screen } from './framing'
import { kit, kitLayer, slideFraction, maxSlip, swayAt, startPose } from './story'
import { beforeAll, describe, expect, it } from 'vitest'
import { decode, type Model } from './decode'
import {
	arm,
	begins,
	compact,
	revealEnd,
	course,
	dragPull,
	fen,
	fit,
	gaps,
	landings,
	last,
	lifts,
	pullDistance,
	section,
	spacer,
	type Part,
} from './model'

let data: Model
beforeAll(async () => {
	data = await decode(readFileSync(join(import.meta.dirname, 'art/w2.bin')))
})

type Triangle = ReturnType<typeof surface>[number]
function surface(part: Part, transform?: (v: Vector3) => void) {
	const tris = []
	for (let i = part.offset; i < part.offset + part.count; i += 3) {
		const corners = [0, 1, 2].map((j) => new Vector3().fromArray(data.position, 3 * data.index[i + j]))
		if (transform) corners.forEach(transform)
		const [a, b, c] = corners
		const normal = b.clone().sub(a).cross(c.clone().sub(a))
		tris.push({
			corners,
			normal,
			x0: Math.min(a.x, b.x, c.x),
			x1: Math.max(a.x, b.x, c.x),
			z0: Math.min(a.z, b.z, c.z),
			z1: Math.max(a.z, b.z, c.z),
		})
	}
	return tris
}

/** Clip the lower triangle by the vertical prism above the upper triangle's
 * footprint. Over this convex polygon, the height difference is affine:
 * its minimum is attained at a vertex. Includes edge-edge intersections,
 * not only timber vertices. Vertical walls bound the adjacent profiles. */
function clipped(a: Triangle, b: Triangle) {
	let poly = a.corners
	for (let i = 0; i < 3; i++) {
		const p = b.corners[i],
			q = b.corners[(i + 1) % 3]
		const side = (v: Vector3) => (q.x - p.x) * (v.z - p.z) - (q.z - p.z) * (v.x - p.x)
		const out = []
		for (let j = 0; j < poly.length; j++) {
			const left = poly[j],
				right = poly[(j + 1) % poly.length]
			const u = side(left),
				v = side(right)
			if (u >= 0) out.push(left)
			if ((u > 0 && v < 0) || (u < 0 && v > 0)) out.push(left.clone().lerp(right, u / (u - v)))
		}
		if (!out.length) return []
		poly = out
	}
	return poly
}
function clearance(a: Triangle, b: Triangle) {
	const poly = clipped(a, b)
	let min = Infinity
	const p = b.corners[0],
		n = b.normal
	for (const q of poly) min = Math.min(min, p.y - q.y - (n.x * (q.x - p.x) + n.z * (q.z - p.z)) / n.y)
	return min
}

function checkFit(parts: Part[]) {
	const sorted = parts
		.map((meta) => {
			const tris = surface(meta)
			return { meta, up: tris.filter((t) => t.normal.y > 0), down: tris.filter((t) => t.normal.y < 0) }
		})
		.sort((a, b) => a.meta.level - b.meta.level)
	const collisions: string[] = [],
		seats = new Set<string>()
	let count = 0
	for (const [i, lo] of sorted.entries())
		for (const hi of sorted.slice(i + 1)) {
			count++
			let gap = Infinity
			if (lo.meta.max[1] >= hi.meta.min[1] - 1) {
				for (const a of lo.up)
					for (const b of hi.down) {
						if (a.x0 > b.x1 || b.x0 > a.x1 || a.z0 > b.z1 || b.z0 > a.z1) continue
						gap = Math.min(gap, clearance(a, b))
					}
			}
			if (gap <= 0) collisions.push([lo.meta.id, hi.meta.id, gap].join(' / '))
			if (gap > 0 && gap <= 1) seats.add(hi.meta.id)
		}
	return { count, collisions, unsupported: parts.filter((p) => p.level && !seats.has(p.id)).map((p) => p.id) }
}

const part = (id: string) => data.parts.find((p) => p.id === id)!
const midpoint = (p: Part) => new Vector3(...p.min).lerp(new Vector3(...p.max), 0.5)

// Shoot a gauge through an assembled joint. Each ray exits the inserted
// solid before meeting the wall of the socket. The mesh already includes
// edge rounding and position quantization.
function gauge(inner: string, outer: string, centre: Vector3, axis: 'x' | 'y' | 'z', sign: number) {
	const dir = new Vector3()
	dir[axis] = sign
	const ray = new Ray(centre, dir),
		hit = new Vector3()
	function first(id: string) {
		let result = Infinity
		for (const {
			corners: [a, b, c],
		} of surface(part(id))) {
			if (ray.intersectTriangle(a, b, c, false, hit)) result = Math.min(result, hit.distanceTo(centre))
		}
		return result
	}
	const gap = first(outer) - first(inner)
	expect(Math.abs(gap - fit), inner + ' inside ' + outer + ' on ' + axis + sign + ' gap=' + gap).toBeLessThan(0.071)
}

describe('SY5-W2', () => {
	it('uses the fifth-storey 20/14 module and the reported rise of the great block', () => {
		expect(fen).toBeCloseTo(18.36)
		expect(arm).toBeCloseTo(257.04)
		expect(spacer).toBeCloseTo(110.16)
		expect(arm + spacer).toBeCloseTo(course)
		expect(course).toBeCloseTo(367.2)
		const { ear, waist, slope } = section.post
		expect(ear + waist + slope).toBeCloseTo(366.7)
		expect(2 * fit).toBeLessThan(1)
	})
	it('retains the measured extents after packing and bevels', () => {
		const sizes = Object.fromEntries(data.parts.map((p) => [p.id, p.max.map((x, i) => x - p.min[i])]))
		expect(sizes.nidao[0]).toBeCloseTo(1525.5)
		expect(sizes.hua[2]).toBeCloseTo(section.inside + section.out + section.block.shoe)
		expect(sizes.hua[1]).toBeCloseTo(course + fit)
		expect(sizes.ling[0]).toBeCloseTo(1047.1)
		expect(sizes.guazi[0]).toBeCloseTo(1039.8)
		expect(sizes['A-1'][1]).toBeCloseTo(150.96, 1)
		expect(sizes.B[1]).toBeCloseTo(151.13, 1)
		expect(sizes['D1'][0]).toBeCloseTo(36.58, 1)
	})
	it('ships separate watertight solids with consistent winding', () => {
		expect(data.parts.length).toBe(43)
		expect(new Set(data.parts.map((p) => p.id)).size).toBe(43)
		for (const p of data.parts) {
			const edges = new Map<string, number>()
			const lo = new Vector3(Infinity, Infinity, Infinity)
			const hi = new Vector3(-Infinity, -Infinity, -Infinity)
			let volume = 0
			for (const {
				corners: [a, b, c],
				normal,
			} of surface(p)) {
				if (normal.lengthSq() === 0) throw Error('Zero area in ' + p.id)
				volume += a.dot(normal) / 6
				lo.min(a).min(b).min(c)
				hi.max(a).max(b).max(c)
				for (const [v, w] of [
					[a, b],
					[b, c],
					[c, a],
				]) {
					const edge = v.toArray().join() + ':' + w.toArray().join()
					edges.set(edge, 1 + (edges.get(edge) || 0))
				}
			}
			expect(volume, p.id).toBeGreaterThan(0)
			expect(lo.distanceTo(new Vector3(...p.min)), p.id).toBeLessThan(0.0002)
			expect(hi.distanceTo(new Vector3(...p.max)), p.id).toBeLessThan(0.0002)
			for (const [edge, n] of edges) {
				if (n !== 1 || edges.get(edge.split(':').reverse().join(':')) !== 1)
					throw Error('Bad edge ' + p.id + ' ' + edge)
			}
		}
	})
	it('fits every pair and every moving timber has a seat within 1 mm', () => {
		expect(checkFit(data.parts)).toEqual({ count: 903, collisions: [], unsupported: [] })
	})
	it('has two blind sockets per pin, with four tight walls and a floor at each end', () => {
		const ends: [string, string, string][] = [['B', 'pupai', 'ludou']]
		for (const s of [-1, 1])
			ends.push(
				['A' + s, 'short-z', 'hua'],
				['F' + s, 'short-x', 'nidao'],
				['D' + s, 'nidao', 'foot-dou' + s],
				['E' + s, 'nidao', 'anqi' + s],
			)
		for (const [id, bottom, top] of ends) {
			const p = part(id),
				centre = midpoint(p)
			gauge(id, bottom, centre, 'y', -1)
			gauge(id, top, centre, 'y', 1)
			for (const sign of [-1, 1])
				for (const axis of ['x', 'z'] as const) {
					gauge(id, bottom, centre.clone().setY(p.min[1] + 15), axis, sign)
					gauge(id, top, centre.clone().setY(p.max[1] - 15), axis, sign)
				}
		}
	})
	it('checks the cheeks of the opposed laps and the seats between the ears of each block', () => {
		function lap(lower: string, upper: string, z: number, lo: number, hi: number) {
			const crosswise = part(lower).grain === 'x'
			for (const s of [-1, 1]) {
				gauge(lower, upper, new Vector3(0, lo, z), crosswise ? 'z' : 'x', s)
				gauge(upper, lower, new Vector3(0, hi, z), crosswise ? 'x' : 'z', s)
			}
		}
		lap('short-x', 'short-z', 0, 438, 503)
		lap('nidao', 'hua', 0, 586, 710)
		lap('guazi', 'rufu', -section.inside, 1021, 1118)
		lap('man', 'rufu', 0, 1021, 1118)
		lap('ling', 'rufu', section.out, 1021, 1118)
		lap('rufu', 'man-inner', -section.inside, 1295, 1348)
		lap('rufu', 'zhutou', 0, 1295, 1348)
		lap('luohan', 'cao', -section.inside, 1692, 1815)
		lap('chengchuan', 'cao', 0, 1692, 1815)
		const fills: Record<string, string> = {
			foot: 'man',
			guazi: 'man-inner',
			man: 'zhutou',
			ling: 'timu',
			qixin: 'timu',
			luohan: 'luohan',
			chengchuan: 'chengchuan',
		}
		for (const p of data.parts.filter((p) => p.id.includes('-dou') || p.id === 'qixin')) {
			const centre = midpoint(p).setY(p.max[1] - 35)
			for (const s of [-1, 1]) gauge(fills[p.id.split('-')[0]], p.id, centre, 'z', s)
		}
		for (const s of [-1, 1]) {
			gauge('short-x', 'ludou', new Vector3(161, 452, 0), 'z', s)
			gauge('short-z', 'ludou', new Vector3(0, 452, 161), 'x', s)
			// Both arms pass right between the four ears. An over-wide
			// beam sitting on top of the ears also fails these gauges.
			for (const side of [-1, 1]) {
				gauge('ling', 'jiaohu', new Vector3(side * 114, 942, section.out), 'z', s)
				gauge('rufu', 'jiaohu', new Vector3(0, 942, section.out + side * 110), 'x', s)
			}
		}
	})
	it('sits flush where the two short arms meet halfway through their depth', () => {
		const timber = part('short-x'),
			mate = part('short-z')
		const probe = new Ray(new Vector3(0, 480, 0), new Vector3(0, -1, 0))
		const height = (p: Part) => {
			const at = new Vector3()
			for (const {
				corners: [a, b, c],
			} of surface(p))
				if (probe.intersectTriangle(a, b, c, false, at) && Math.abs(at.y - 468) < 5) return at.y
			throw Error('No joint floor in ' + p.id)
		}
		expect(timber.max[1]).toBe(mate.max[1])
		const half = height(timber) - timber.min[1]
		expect(half).toBeCloseTo(68.7, 1)
		expect(half * 2).toBeCloseTo(timber.max[1] - timber.min[1], 1)
		expect(height(mate) - height(timber)).toBeCloseTo(fit, 1)
	})
	it('rests every wrong-way or out-of-order timber on a real contact without penetrating the socket', () => {
		const pose = startPose('fit')
		let trials = 0
		for (let k = 0; k < kit.length; k++) {
			pose.built = k
			const placed = data.parts.filter((p) => p.level <= [1, 2, 3, 5, 6][k])
			const top = placed.flatMap((p) => surface(p)).filter((t) => t.normal.y > 0)
			for (let i = k; i < kit.length; i++) {
				if (!wrongWay(i, pose, false)) continue
				trials++
				const timber = part(kit[i]),
					origin = midpoint(timber)
				const { at, angle, roll } = ready(timber, k, true)
				const tilt = new Euler(0, angle, roll, 'ZYX')
				const bottom = surface(timber, (v) => v.sub(origin).applyEuler(tilt).add(at)).filter(
					(t) => t.normal.y < 0,
				)
				let distance = Infinity
				for (const a of top)
					for (const b of bottom) {
						if (a.x1 < b.x0 || a.x0 > b.x1 || a.z1 < b.z0 || a.z0 > b.z1) continue
						distance = Math.min(distance, clearance(a, b))
					}
				expect(distance, kit[i] + ' after ' + k + ' placements').toBeCloseTo(fit, 1)
			}
			expect(part(kit[k]).level).toBe(kitLayer[k])
		}
		expect(trials).toBe(12)
	})
	// The automatic path includes picking up a wrong piece from either
	// layout, turning an arm where it is perched, and carrying it back.
	// Sample the actual cut surfaces, including the other loose timbers.
	it('clears both the stack and its neighbours during 96 bench movements', () => {
		const pose = startPose('fit')
		const tools = kit.map((id) => part(id))
		const place = (piece: Part, t: Place) => {
			const rotation = new Euler(0, t.angle, t.roll, 'ZYX'),
				origin = midpoint(piece)
			return surface(piece, (v) => v.sub(origin).applyEuler(rotation).add(t.at))
		}
		let trials = 0
		for (const view of [screen(1440, 900, 0, 0), screen(390, 844, 0, 0)]) {
			const start = tools.map((v, i) => loose(v, i, view, pose.yaw))
			const bench = tools.map((p, i) => place(p, start[i]))
			for (let n = 0; n < kit.length; n++) {
				pose.built = n
				const stack = data.parts.filter((p) => p.level <= [1, 2, 3, 5, 6][n]).flatMap((p) => surface(p))
				for (let k = n; k < kit.length; k++) {
					const timber = tools[k],
						to = joint(timber),
						tilt = ready(timber, n, true),
						high = ready(timber, n, false)
					const below = stack
						.concat(bench.flatMap((t, i) => (i >= n && i !== k ? t : [])))
						.filter((t) => t.normal.y > 1e-8)
					function sweep(from: Place, target: Place, valid: boolean, back = false) {
						trials++
						let minimum = Infinity
						for (let step = 0; step <= 12; step++) {
							const bottom = place(timber, landing(from, target, step / 12, valid, back)).filter(
								(t) => t.normal.y < -1e-8,
							)
							for (const a of below)
								for (const b of bottom) {
									if (a.x0 > b.x1 || b.x0 > a.x1 || a.z0 > b.z1 || b.z0 > a.z1) continue
									minimum = Math.min(minimum, clearance(a, b))
								}
						}
						expect(minimum, [view.w, n, timber.id, trials].join(' / ')).toBeGreaterThan(-0.01)
					}
					if (k === n) {
						sweep(start[k], to, true)
						sweep(high, to, true)
					}
					if (wrongWay(k, pose, false)) {
						sweep(start[k], tilt, false)
						sweep(high, tilt, false)
						sweep(tilt, start[k], false, true)
						if (k === n) sweep(tilt, to, true)
					}
				}
			}
		}
		expect(trials).toBe(96)
	})
	it('keeps the head bearing and both sliding beds clear through the entire enlarged sway', () => {
		const total = swayAt(-maxSlip)
		// Every member rocks together. The sole rises just enough that
		// the outermost point cannot rotate through the plate below it.
		for (const tilt of [total, swayAt(maxSlip)]) {
			expect(tilt.rise).toBeCloseTo(part('pupai').max[2] * Math.abs(Math.sin(tilt.angle)), 6)
			expect(Math.abs(tilt.travel + 2045.95 * Math.sin(tilt.angle))).toBeCloseTo(maxSlip, 6)
			expect(Math.abs(tilt.travel)).toBeLessThanOrEqual(Math.abs(total.travel))
		}
		const overlaps: string[] = []
		for (const a of data.parts)
			for (const b of data.parts) {
				if (a.level > b.level || (a.level === b.level && a.id >= b.id)) continue
				// Sweep the exact relative displacement in Z. The two sliding
				// groups travel in the same direction, with one common scale.
				const range = Math.abs(slideFraction(a) - slideFraction(b)) * Math.abs(total.travel)
				if (!range || a.min[0] > b.max[0] || a.max[0] < b.min[0]) continue
				if (a.min[2] > b.max[2] + range || a.max[2] < b.min[2] - range || b.min[1] - a.max[1] > 0.29) continue
				overlaps.push(a.id + ' / ' + b.id)
				// Where part bounds overlap at the beam's neck, every point on
				// a triangle lies below the block or beyond its swept extent.
				const clear = surface(a).every(
					(t) =>
						t.corners.every((v) => v.y < b.min[1] - 0.29) ||
						t.z1 < b.min[2] - range - 0.29 ||
						t.z0 > b.max[2] + range + 0.29 ||
						t.x1 < b.min[0] - 0.29 ||
						t.x0 > b.max[0] + 0.29,
				)
				expect.soft(clear, a.id + ' / ' + b.id).toBe(true)
			}
		expect(overlaps.sort()).toEqual(['rufu / qixin', 'rufu / timu'])
	})
	it('keeps the cutaway clear while extending the arm and when the outboard set first appears', () => {
		const projection = new Projection({ ...data })
		const original = data.position
		try {
			for (const travel of [0, 0.2, 0.4, 0.6, firstSeat, firstSeat + 0.005, 0.732, 0.84, 0.916, 1]) {
				projection.move(travel)
				const current = projection.position.array
				// Check the actual indexed triangles after the shader-independent
				// shortening, not just the positions of the two endpoints.
				data.position = new Float32Array(current)
				const visible = data.parts.filter((p) => p.min[2] <= 490 || revealSeat(travel) > 0.001)
				for (const p of visible) {
					if (p.min[2] <= 490) continue
					for (const i of new Set(data.index.subarray(p.offset, p.offset + p.count)))
						data.position[3 * i + 2] -= setback(travel)
				}
				expect(checkFit(visible).collisions, 'travel ' + travel).toEqual([])
			}
			expect(data.position.every((n, i) => n === original[i])).toBe(true)
		} finally {
			data.position = original
		}
	})
	it('rejects reversing the central joint', () => {
		const mud = part('nidao'),
			hua = part('hua')
		expect(checkFit([mud, { ...hua, level: mud.level - 1 }]).collisions).toHaveLength(1)
	})
	it('completely releases even the deepest lap before settling into the overview', () => {
		const y = lifts(revealEnd)
		for (let i = 1; i <= last; i++) {
			const below = data.parts.filter((p) => p.level === i - 1)
			const above = data.parts.filter((p) => p.level === i)
			const upper = Math.max(...below.map((p) => p.max[1])) + y[i - 1]
			const lower = Math.min(...above.map((p) => p.min[1])) + y[i]
			expect(lower - upper, 'between levels ' + (i - 1) + ' and ' + i).toBeGreaterThan(50)
		}
	})
	it('checks the real pockets, detecting a peg shifted into its wall', () => {
		const peg = data.parts.find((p) => p.id === 'B')!,
			base = data.parts.find((p) => p.id === 'pupai')!
		const original = data.position
		try {
			data.position = original.slice()
			for (const id of new Set(data.index.slice(peg.offset, peg.offset + peg.count))) data.position[3 * id] += 1
			expect(checkFit([base, peg]).collisions).toHaveLength(1)
		} finally {
			data.position = original
		}
	})
	it('seats the final timber when touch events on the return trip have different spacing', () => {
		for (const h of [375, 640, 844, 900, 1024]) {
			const y = h * 0.72,
				top = y - pullDistance(h)
			let open = 0
			const heard: number[] = []
			const trace = (a: number, b: number, n: number) => {
				let from = Math.fround(a)
				for (let i = 1; i <= n; i++) {
					const to = Math.fround(a + ((b - a) * i) / n)
					const after = dragPull(open, to - from, h)
					heard.push(...landings(open, after))
					open = after
					from = to
				}
			}
			trace(y, top, 40)
			expect(open).toBe(1)
			expect(heard).toHaveLength(0)
			trace(top, y, 66)
			expect(open).toBe(0)
			expect(heard).toEqual(Array.from({ length: last }, (_, i) => i + 1))
			expect(dragPull(0, -0.5, h)).toBeCloseTo(0.5 / pullDistance(h), 10)
		}
	})
	it('keeps short, non-clipped wood impacts at both common audio rates', () => {
		for (const rate of [44100, 48000])
			for (let i = 1; i <= last; i++) {
				const wave = knock(i, rate)
				const peak = wave.reduce((m, a) => Math.max(m, Math.abs(a)), 0)
				expect(peak).toBeGreaterThan(0.2)
				expect(peak).toBeLessThan(0.7)
				expect(Math.abs(wave.at(-1)!)).toBeLessThan(0.0001)
			}
	})
	it('adds only nonnegative relative Y to the clearance over the whole swept path', () => {
		// For every pair lo <= hi, the displacement difference is the sum
		// of nonnegative eased gaps lo+1 ... hi. No sampling assumption for
		// collision detection. Check the order and the release of each gap.
		expect(lifts(0)).toEqual(gaps.map(() => 0))
		expect(data.parts.every((p) => p.level >= 0 && p.level <= last)).toBe(true)
		const end = lifts(revealEnd)
		for (let i = 1; i <= last; i++) {
			expect(end[i] - end[i - 1]).toBeCloseTo(gaps[i])
			if (i < last) expect(begins(i + 1)).toBeLessThan(begins(i))
			const start = lifts(begins(i))
			expect(start[i]).toBeCloseTo(start[i - 1])
		}
		// Exercise the implementation between all release events as well.
		// All intervals open before they shorten to the compact display.
		expect(
			lifts(1)
				.slice(1)
				.every((y, i) => y - lifts(1)[i] === compact[i + 1]),
		).toBe(true)
		let previous = lifts(0)
		for (let k = 1; k <= 1000; k++) {
			const now = lifts(k / 1000)
			for (let i = 1; i <= last; i++) {
				if (
					now[i] < now[i - 1] ||
					(k / 1000 <= revealEnd ? 1 : -1) * (now[i] - now[i - 1] - previous[i] + previous[i - 1]) < -1e-8
				)
					throw Error('Gap ' + i + ' closed at ' + k / 1000)
			}
			previous = now
		}
		expect(landings(1, 0)).toEqual(Array.from({ length: last }, (_, i) => i + 1))
		expect(landings(0, 1)).toEqual([])
	})
})

// Check the actual shader footprints against a second construction:
// triangle clipping, independent of the renderer's rectangular grid.
describe('illuminated bearings', () => {
	it('follows only downward seats from the two purlins, including split seats around pins', () => {
		const shots = loadPath(data)
		const fromRoof = shots.filter((s) => s.high === 'rafters')
		expect(fromRoof.map((s) => s.low)).toEqual(['chengchuan', 'liaoyan'])
		expect(fromRoof.flatMap((s) => s.pads)).toHaveLength(12)
		const expected = new Set(fromRoof.map((s) => s.low))
		const faces = data.parts
			.filter((p) => p.grain !== 'y')
			.sort((a, b) => b.level - a.level)
			.map((p) => ({
				p,
				sides: surface(p).filter((t) => t.normal.x === 0 && t.normal.z === 0),
			}))
		const found = new Set<string>()
		const totals = new Map<string, { lit: number; actual: number }>()
		for (const high of faces) {
			if (!expected.has(high.p.id)) continue
			for (const low of faces) {
				if (high.p.level <= low.p.level) continue
				for (const a of low.sides)
					for (const b of high.sides) {
						if (
							a.normal.y < 0 ||
							b.normal.y > 0 ||
							a.x0 > b.x1 ||
							b.x0 > a.x1 ||
							a.z0 > b.z1 ||
							b.z0 > a.z1
						)
							continue
						const y = a.corners[0].y,
							gap = b.corners[0].y - y
						if (gap <= 0 || gap > 1) continue
						const poly = clipped(a, b)
						const area =
							Math.abs(
								poly.reduce((sum, p, i) => {
									const q = poly[(i + 1) % poly.length]
									return sum + p.x * q.z - q.x * p.z
								}, 0),
							) / 2
						if (area < 1e-5) continue
						const key = high.p.id + ' / ' + low.p.id
						expected.add(low.p.id)
						found.add(key)
						const patch = shots.find((s) => s.high === high.p.id && s.low === low.p.id && s.y === y)
						expect(patch, key).toBeDefined()
						const total = totals.get(key) ?? {
							actual: 0,
							lit: patch!.pads.reduce((q, r) => q + (r.x1 - r.x0) * (r.z1 - r.z0), 0),
						}
						total.actual += area
						totals.set(key, total)
					}
			}
		}
		expect(found.size).toBe(44)
		expect(shots.length).toBe(2 + found.size)
		for (const [name, area] of totals) expect(area.lit, name).toBeCloseTo(area.actual, 3)
		expect(expected.has('pupai')).toBe(true)
		for (const p of data.parts) {
			const u = contactUniforms(shots, p.id)
			expect(u.seatCount.value > 0, p.id).toBe(expected.has(p.id))
			expect(u.seatCount.value * 4).toBeLessThanOrEqual(u.seats.value.length)
			expect(u.atPost.value).toBe(Number(p.id === 'pupai'))
		}
		for (const id of ['cao', 'luohan', 'man-inner', 'B', 'D-1']) expect(expected.has(id)).toBe(false)
	})
	it.each([24000, 44100, 48000])(
		'lets the last timber and iron clapper ring out at %i Hz without clipping',
		(rate) => {
			for (const samples of [lastJoint(rate), bell(rate)]) {
				const peak = samples.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
				expect(peak).toBeLessThan(1)
				expect(peak).toBeGreaterThan(0.02)
				expect(Math.abs(samples.at(-1)!)).toBeLessThan(0.0001)
			}
		},
	)
})
