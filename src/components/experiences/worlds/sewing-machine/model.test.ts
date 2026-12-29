import { describe, expect, it } from 'vitest'
import {
	APPROACH,
	AXLE,
	BOBBIN_R,
	CATCH,
	CLOTH,
	D,
	DEG,
	ENTERED,
	GAP,
	HALF_EYE,
	HOOK_TOP,
	LOW_EYE,
	NEEDLE_RADIUS,
	PITCH,
	POINT,
	RISE,
	ROD,
	SHAFT,
	SHUTTLE_R,
	STROKE,
	TURN,
	back,
	blade,
	distance,
	hookPhase,
	hookPoint,
	machine,
	needleRise,
	takeUp,
	type Point,
} from './model'
import { HELD, LOOSE_RADIUS, THICKNESS, WORKING, length, loop, thread } from './thread'

describe('one shaft, one stitch', () => {
	it('returns the linkage, dog, presser and rotary hook after one turn in either direction', () => {
		for (const a of [-34.83, -0.68, 0, CATCH, 2.9, 4.8, 37.3])
			for (const sign of [-1, 1]) {
				const end = a + sign * TURN,
					p = machine(a),
					q = machine(end)
				expect(distance(q.slide, p.slide)).toBeLessThan(1e-10)
				expect(distance(q.lever.eye, p.lever.eye)).toBeLessThan(1e-10)
				expect(distance(hookPoint(a), hookPoint(end))).toBeLessThan(1e-10)
				expect(q.hook - p.hook).toBeCloseTo(-2 * sign * TURN, 10)
				expect(q.feed.y).toBeCloseTo(p.feed.y, 10)
				expect(q.feed.z).toBeCloseTo(p.feed.z, 10)
				expect(q.feed.foot).toBeCloseTo(p.feed.foot, 10)
				expect(q.feed.cloth - p.feed.cloth).toBeCloseTo(sign * PITCH, 10)
			}
	})
	it('closes the slider-crank and all four bars, with a short return stroke for the eyelet', () => {
		const a0: Point = [7.3, SHAFT, 0]
		let min = Infinity,
			max = -Infinity,
			low = 0,
			high = 0,
			error = 0
		for (let deg = 0; deg < 360; deg += 0.1) {
			const p = machine(deg * DEG),
				{ b, c, eye } = p.lever
			error = Math.max(
				error,
				Math.abs(distance(p.pin, p.slide) - ROD),
				Math.abs(distance(a0, b) - 14.5),
				Math.abs(distance(b, c) - 25),
				Math.abs(distance(c, D) - 29.3),
				Math.abs(distance(c, eye) - 35.5),
			)
			if (eye[1] < min) {
				min = eye[1]
				low = deg
			}
			if (eye[1] > max) {
				max = eye[1]
				high = deg
			}
		}
		expect(error).toBeLessThan(1e-10)
		expect(low).toBeCloseTo(135, 0)
		expect(high - low).toBeCloseTo(126, 0)
		expect(max - min).toBeCloseTo(59.28, 1)
		expect(takeUp(high * DEG).path - takeUp(low * DEG).path).toBeCloseTo(103.6, 0)
		expect(needleRise(Math.PI)).toBe(STROKE)
	})
	it('feeds only after the point has cleared the fabric and holds when the teeth are below the plate', () => {
		let last = 0,
			low = Infinity,
			slip = 0,
			max = 0
		for (let n = 1; n <= 3600; n++) {
			const { feed, eye } = machine((n / 3600) * TURN)
			if (feed.y > 0) low = Math.min(low, eye - POINT - feed.foot)
			if (feed.y < -0.005) slip = Math.max(slip, Math.abs(feed.cloth - last))
			max = Math.max(max, feed.foot)
			last = feed.cloth
		}
		expect(low).toBeGreaterThan(0)
		expect(slip).toBeLessThan(1e-10)
		expect(max).toBeCloseTo(CLOTH + 0.8, 8)
		expect(last).toBeCloseTo(PITCH, 10)
	})
})

describe('the hook catches on the way up', () => {
	it('comes level 0.6 mm above the upper edge of the eye at 1.8 mm rise, on its first pass only', () => {
		const p = machine(CATCH),
			[x, y, z] = hookPoint(CATCH)
		expect(p.lift).toBeCloseTo(RISE, 10)
		expect(z).toBeCloseTo(0)
		expect(y - p.eye - HALF_EYE).toBeCloseTo(0.6, 9)
		expect(x - back(y - p.eye)).toBeCloseTo(GAP, 10)
		expect(hookPoint(CATCH - DEG)[2]).toBeGreaterThan(0)
		expect(hookPoint(CATCH + DEG)[2]).toBeLessThan(0)
		expect(machine(CATCH + Math.PI).eye - POINT).toBeGreaterThan(0)
	})
	it('clears the entire blade sweep, not just the tip at the timing mark', () => {
		// Bound each section by its full rectangular envelope. For s >= 1.1
		// the inside face is already beyond the full radius of the shaft.
		// The varying scarf is monotone on either side of its flat, so the
		// larger endpoint bounds the needle over the whole vertical interval.
		let closest = Infinity
		for (let i = 0; i <= 7200; i++) {
			const a = (i * TURN) / 7200,
				eye = LOW_EYE + needleRise(a)
			for (let j = 0; j <= 110; j++) {
				const s = j * 0.01,
					{ near, inner, outer } = blade(s)
				const phi = hookPhase(a) + s / SHUTTLE_R
				const z = Math.abs(Math.sin(phi)) * inner
				const cap = (r: number) => back(AXLE + r * Math.cos(phi) - eye)
				const radial = Math.hypot(z, near) - NEEDLE_RADIUS
				const flat = near - Math.max(cap(inner), cap(outer))
				const below = eye - POINT - AXLE - Math.max(inner * Math.cos(phi), outer * Math.cos(phi))
				closest = Math.min(closest, Math.max(radial, flat, below))
			}
		}
		expect(blade(1.1).near - NEEDLE_RADIUS).toBeGreaterThan(0.1)
		expect(closest).toBeGreaterThanOrEqual(0.04)
		expect(closest).toBeLessThanOrEqual(0.05)
	})
	it('clears the bobbin even at bottom dead centre', () => {
		expect(LOW_EYE - POINT - (AXLE + BOBBIN_R)).toBeGreaterThan(1)
	})
	it('keeps the inner lip of the beak off the red yarn throughout the crossing', () => {
		// The captured leg is in z=0. Bound the portion of the blade within one
		// yarn radius either side of this plane, including the swept bevel.
		let min = Infinity
		for (let n = 0; n <= 300; n++) {
			const a = CATCH - DEG + ((ENTERED - CATCH + DEG) * n) / 300
			const s = -hookPhase(a) * SHUTTLE_R
			const reach = 0.2
			if (s < -reach) continue
			const left = blade(Math.max(0, s - reach)),
				right = blade(s + reach)
			const lo = AXLE + right.inner * Math.cos(reach / SHUTTLE_R),
				hi = AXLE + right.outer
			for (const [x, y] of loop(needleRise(a))) {
				min = Math.min(min, Math.hypot(Math.max(0, left.near - x, x - right.far), Math.max(0, lo - y, y - hi)))
			}
		}
		expect(min).toBeGreaterThan(LOOSE_RADIUS)
	})
	it('goes between the scarf and the free leg while the fabric keeps the loop end fixed', () => {
		const strand = loop(RISE)
		const atNose = strand.find(p => p[1] >= HOOK_TOP)!
		expect(atNose[0] - THICKNESS).toBeGreaterThan(hookPoint(CATCH)[0])
		expect(Math.max(...loop(0).map(p => p[0]))).toBeLessThan(0.65)
		expect(Math.max(...strand.map(p => p[0]))).toBeGreaterThan(2)
		expect(hookPoint(ENTERED)[2]).toBeLessThan(-1)
		expect(needleRise(APPROACH)).toBeGreaterThan(0)
	})
})

describe('inextensible upper thread', () => {
	it('keeps the final loop on the nose after arbitrary full turns in either direction', () => {
		const ref = thread(machine(ENTERED))
		let error = 0
		for (let n = -200; n <= 200; n++) {
			const { strand, under } = thread(machine(n * TURN + ENTERED))
			expect(under).toBe(0)
			expect(strand.length).toBe(ref.strand.length)
			for (let j = 0; j < strand.length; j++) error = Math.max(error, distance(strand[j], ref.strand[j]))
		}
		expect(error).toBeLessThan(1e-8)
	})
	it('does not jerk the upper run as the hook takes over the loop', () => {
		const before = thread(machine(ENTERED)),
			after = thread(machine(ENTERED + 1e-9))
		expect(after.under).toBeGreaterThan(0)
		let error = 0
		for (let i = 0; i < before.path.length - before.strand.length; i++) {
			error = Math.max(error, distance(before.path[i], after.path[i]))
		}
		expect(error).toBeLessThan(1e-6)
	})
	it('keeps the thread anchored to the fabric as the feed dog advances', () => {
		for (let i = 139; i <= 251; i += 0.5) {
			const p = machine(i * DEG),
				line = thread(p)
			expect(line.tail).toBeCloseTo(-p.feed.advance, 10)
			expect(line.path.at(-1)![2]).toBeCloseTo(-p.feed.advance, 10)
		}
	})
	it('preserves the actual 3D arc length of the trapped leg at every rise', () => {
		let error = 0
		for (let n = 0; n <= 240; n++) {
			const line = loop(needleRise((n / 240) * ENTERED))
			error = Math.max(error, Math.abs(length(line) - HELD))
		}
		expect(error).toBeLessThan(1e-6)
	})
	it('conserves the guide-to-stitch length, including the length held below the bed after pickup', () => {
		let error = 0,
			release = 0
		for (let n = -720; n <= 720; n++) {
			const line = thread(machine((n * TURN) / 720))
			error = Math.max(error, Math.abs(length(line.path) + line.under - WORKING))
			if (n >= 0 && (n * TURN) / 720 <= ENTERED) release += line.under
		}
		expect(release).toBe(0)
		expect(error).toBeLessThan(1e-6)
	})
})
