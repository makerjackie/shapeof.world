import { describe, expect, it } from 'vitest'
import { CASE, SET, bottomThread, carrier, between, junction } from './cast'
import {
	AXLE,
	DEG,
	ENTERED,
	HOOK_ARC,
	SHUTTLE_R,
	TURN,
	blade,
	clamp,
	distance,
	machine,
	slotWall,
	wrap,
	type Point,
} from './model'
import { loopGauge } from './fibres'
import { LOOSE_RADIUS, WORKING, THICKNESS, length, runs, thread } from './thread'

// The sphere swept by a yarn section fits in an expanded cylindrical
// guard. Intersect each *segment* with the axial slab before testing the
// radial distance. This also catches chords entering through a flange.
function clearance(a: Point, b: Point, guard = LOOSE_RADIUS) {
	const dx = b[0] - a[0],
		dy = b[1] - a[1],
		dz = b[2] - a[2]
	const left = CASE.back - guard,
		right = CASE.face + guard
	if (Math.max(a[0], b[0]) < left || Math.min(a[0], b[0]) > right) return Infinity
	let l = 0,
		h = 1
	if (dx !== 0) {
		const i = (left - a[0]) / dx,
			j = (right - a[0]) / dx
		l = Math.max(0, Math.min(i, j))
		h = Math.min(1, Math.max(i, j))
	}
	const y = a[1] - AXLE,
		z = a[2]
	const t = clamp(-(dy * y + dz * z) / (dy * dy + dz * dz || 1), l, h)
	return Math.hypot(y + t * dy, z + t * dz) - CASE.radius
}
function toBlade(pt: Point, phi: number) {
	const [x, y, z] = pt,
		r = Math.hypot(y - AXLE, z)
	let angle = wrap(Math.atan2(z, y - AXLE) - phi)
	if (angle > TURN - 0.1) angle -= TURN
	if (angle > HOOK_ARC + 0.1) return Infinity
	const { near, far, inner, outer } = blade(SHUTTLE_R * clamp(angle, 0, HOOK_ARC))
	return Math.max(-angle * r, (angle - HOOK_ARC) * r, near - x, x - far, r - outer, inner - r)
}
function toSegment(q: Point, a: Point, b: Point) {
	const dx = b[0] - a[0],
		dy = b[1] - a[1],
		dz = b[2] - a[2]
	const x = q[0] - a[0],
		y = q[1] - a[1],
		z = q[2] - a[2]
	const t = clamp((x * dx + y * dy + z * dz) / (dx * dx + dy * dy + dz * dz || 1))
	return (x - t * dx) ** 2 + (y - t * dy) ** 2 + (z - t * dz) ** 2
}
describe('casting a 301 loop over the bobbin case', () => {
	it('guards the entire case, including the backs of the flanges, over the complete pass', () => {
		let gap = Infinity,
			jump = 0,
			previous = 0,
			error = 0
		for (let i = 0; i <= 4200; i++) {
			const angle = ENTERED + ((SET - ENTERED) * i) / 4200
			const { strand, path } = thread(machine(angle))
			for (let k = 1; k < strand.length; k++) gap = Math.min(gap, clearance(strand[k - 1], strand[k]))
			const l = length(strand)
			if (i) jump = Math.max(jump, Math.abs(l - previous))
			previous = l
			error = Math.max(error, Math.abs(length(path) - WORKING))
		}
		expect(gap).toBeGreaterThan(LOOSE_RADIUS)
		expect(error).toBeLessThan(1e-6)
		expect(jump).toBeLessThan(0.24)
	})
	it('enlarges the free sides on phones without touching the case, hook or bobbin thread', () => {
		let spare = Infinity,
			side = 0
		for (let i = 0; i <= 500; i++) {
			const angle = (78 + i * 0.2) * DEG,
				p = machine(angle)
			const gauge = loopGauge(angle / DEG)
			if (typeof gauge === 'number') continue
			const { strand, tail } = runs(p)
			const white = bottomThread(angle, tail, p.feed.foot)
			for (let k = 1; k < strand.length; k++) {
				const a = strand[k - 1],
					b = strand[k]
				const n = Math.max(1, Math.ceil(distance(a, b) / 0.092))
				for (let j = 0; j < n; j++) {
					const q = between(a, b, j / n)
					const r = between(a, b, (j + 1) / n)
					if (Math.min(q[1], r[1]) >= -6.6) continue
					const radius = Math.max(gauge(q), gauge(r)) * 1.23
					const metal = Math.min(clearance(q, r, radius), toBlade(q, p.hook), toBlade(r, p.hook))
					spare = Math.min(spare, metal - radius)
					if (q[0] > 5)
						for (let m = 1; m < white.length; m++)
							spare = Math.min(spare, Math.sqrt(toSegment(q, white[m - 1], white[m])) - radius - 0.101)
					if (i === 285 && q[1] < AXLE - 9) side = Math.max(side, gauge(q))
				}
			}
		}
		expect(spare).toBeGreaterThan(0)
		expect(side).toBeGreaterThan(THICKNESS * 1.58)
		expect(loopGauge(0)).toBe(THICKNESS)
	})
	it('puts one leg in front and one behind, and the bend below the spool at six o’clock', () => {
		const a = 135 * DEG
		const { strand } = runs(machine(a))
		const cut: number[] = []
		for (let i = 1; i < strand.length; i++) {
			const p = strand[i - 1],
				q = strand[i]
			if ((p[1] - AXLE) * (q[1] - AXLE) < 0) cut.push(between(p, q, (AXLE - p[1]) / (q[1] - p[1]))[0])
		}
		expect(cut).toHaveLength(2)
		expect(cut[0]).toBeLessThan(CASE.back - LOOSE_RADIUS)
		expect(cut[1]).toBeGreaterThan(CASE.face + LOOSE_RADIUS)
		expect(carrier(a).angle).toBeCloseTo(Math.PI, 8)
		expect(Math.min(...strand.map(p => p[1]))).toBeLessThan(AXLE - CASE.radius - LOOSE_RADIUS)
		// Two descents to the bottom plus the rise of the eye, even before
		// accounting for the front-to-back crossing and curved shoulders.
		expect(length(strand)).toBeGreaterThan(machine(a).eye + 2 * (CASE.radius - AXLE))
		expect(length(runs(machine(SET)).strand)).toBeLessThan(19)
	})
	it('keeps both threads clear of the rotating steel, and catches the lower thread without crossing it', () => {
		let steel = Infinity,
			cream = Infinity,
			yarn = Infinity,
			plate = Infinity
		for (let i = 0; i <= 680; i++) {
			const angle = ENTERED + ((SET - ENTERED) * i) / 680
			const p = machine(angle),
				{ strand, tail } = runs(p)
			const lower = bottomThread(angle, tail, p.feed.foot)
			for (const line of [strand, lower])
				for (let k = 1; k < line.length; k++) {
					const a = line[k - 1],
						b = line[k],
						n = Math.ceil(distance(a, b) / 0.1)
					for (let j = 0; j <= n; j++) {
						const q = between(a, b, j / n)
						if (q[1] < 0.31 && q[1] > -1.4)
							plate = Math.min(plate, Math.max(q[0] - slotWall(q[2]), q[1] + 0.04, -0.956 - q[1]))
						if (q[1] < -3.9 && q[0] < 6.8 && q[0] > -0.15) {
							const gap = toBlade(q, p.hook)
							if (line === strand) steel = Math.min(steel, gap)
							else cream = Math.min(cream, gap)
						}
						if (line === strand && q[0] >= -0.34 && q[0] < 7 && q[1] < 2 && q[2] > 0 && q[2] < 8) {
							for (let m = 1; m < lower.length; m++) yarn = Math.min(yarn, toSegment(q, lower[m - 1], lower[m]))
						}
					}
				}
		}
		expect(plate).toBeGreaterThan(LOOSE_RADIUS + 0.05)
		expect(steel).toBeGreaterThan(LOOSE_RADIUS)
		expect(cream).toBeGreaterThan(0.107)
		expect(Math.sqrt(yarn)).toBeGreaterThan(0.23)
		expect(Math.sqrt(yarn)).toBeLessThan(0.26)
	})
	it('keeps the two sides of the freed loop apart as it clears the slot', () => {
		let nearest = Infinity
		// Ignore only neighbours within the same bend. Include every
		// round-off at the contact with the slot as the check spring returns.
		for (let i = 0; i <= 364; i++) {
			const { strand } = runs(machine((190 + i / 14) * DEG))
			let s = 0
			const points: { q: Point; s: number }[] = []
			for (let k = 1; k < strand.length; k++) {
				const a = strand[k - 1],
					b = strand[k],
					len = distance(a, b),
					n = Math.ceil(len / 0.069)
				for (let j = 1; j <= n; j++) {
					const q = between(a, b, j / n)
					s += len / n
					if (q[1] < -3.84 || q[1] > 2.41) continue
					for (const p of points) {
						if (s - p.s < 0.6 || Math.abs(q[0] - p.q[0]) > 0.42 || Math.abs(q[1] - p.q[1]) > 0.42) continue
						nearest = Math.min(nearest, distance(q, p.q))
					}
					points.push({ q, s })
				}
			}
		}
		expect(nearest).toBeGreaterThan(2 * LOOSE_RADIUS)
	})
	it('rotates the final U with the lower thread and sets it within the cloth', () => {
		const pose = machine(SET),
			{ strand, tail } = runs(pose)
		const { y, z, turn } = junction(SET / DEG, tail, pose.feed.foot)
		expect(turn).toBeCloseTo(Math.PI / 2)
		expect(z).toBeCloseTo(tail)
		expect(y).toBeGreaterThan(pose.feed.foot - 0.6)
		expect(y).toBeLessThan(pose.feed.foot - 0.36)
		const low = strand.reduce((a, b) => (a[1] < b[1] ? a : b))
		expect(low[0]).toBeCloseTo(0, 6)
		expect(y - low[1]).toBeCloseTo(0.251, 6)
	})
})
