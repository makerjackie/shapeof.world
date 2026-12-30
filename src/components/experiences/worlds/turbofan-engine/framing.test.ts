import * as T from 'three'
import { describe, expect, it } from 'vitest'
import { AXIS, BOOST, DIVIDER, OUTER, radius } from './airway'
import { atInlet, between, compose, fromInlet, parcelAt, portrait, pose, SHOTS } from './framing'
import { FAN_RADIUS, LENGTH } from './model'
import { hangingPoint, SHEETS } from './wake'
import { leverPath } from './throttle'

const sizes = [
	[1440, 900],
	[1280, 720],
	[1600, 900],
	[1024, 768],
	[768, 1024],
	[390, 844],
	[360, 640],
	[320, 568],
	[844, 390],
	[667, 375],
]
describe.each(sizes)('framing at %i × %i', (w, h) => {
	const camera = new T.PerspectiveCamera()
	const p = (x: number, y: number, z = 0) => {
		const c = new T.Vector3(x, y, z).project(camera)
		return { x: (w * (1 + c.x)) / 2, y: (h * (1 - c.y)) / 2, z: c.z }
	}
	const rail = h - (h <= 510 ? 51 : w <= 720 ? 74 : 60 + Math.max(14, 0.041 * h))
	it('keeps the entire working fan within reach above the controls', () => {
		compose(camera, pose('fan', w, h), w, h)
		for (let i = 0; i < 48; i++) {
			const a = (i * Math.PI) / 24
			const tip = p(0.67, FAN_RADIUS * Math.cos(a), FAN_RADIUS * Math.sin(a))
			expect(tip.x).toBeGreaterThan(0)
			expect(tip.x).toBeLessThan(w)
			expect(tip.y).toBeGreaterThan(h > w ? 0.27 * h : 48)
			expect(tip.y).toBeLessThan(rail)
		}
	})
	it('keeps the seed and both branches reachable at the local inlet', () => {
		compose(camera, pose('split', w, h), w, h)
		const close = +portrait(w, h)
		const inlet = [0.012, 0.047, 0.28, 0.978].map(share => {
			const src = atInlet(share, close)
			expect(fromInlet(src.y, close)).toBeCloseTo(share, 8)
			return p(src.x, src.y, src.z)
		})
		for (const q of inlet) {
			expect(q.x).toBeGreaterThan(w < h ? 16 : w * 0.291)
			expect(q.x).toBeLessThan(w * 0.44)
			expect(q.y).toBeGreaterThan(54)
			expect(q.y).toBeLessThan(rail)
		}
		expect(inlet[1].y).toBeGreaterThan(inlet[2].y + 15)
		const ring = p(DIVIDER, 0.775)
		expect(ring.x).toBeGreaterThan(inlet[0].x + 36)
		expect(ring.x).toBeLessThan(0.8 * w)
		if (close) {
			expect(p(1.63, 1.02).x).toBeLessThan(w)
			expect(p(1.63, 0.616).x).toBeLessThan(w)
		} else {
			expect(p(LENGTH, 0).x).toBeLessThan(w - 8)
			expect(p(-0.045, -AXIS, 1.419).y).toBeLessThan(rail)
		}
	})
	it('leaves space above the bar for the closest blade tips and the burner feed tubes', () => {
		const tip = BOOST[0] + 0.01
		for (const [shot, x, r] of [
			['press', tip, radius(OUTER, tip)],
			['fire', 3.526, 0.731],
		] as const) {
			compose(camera, pose(shot, w, h), w, h)
			let bottom = 0
			for (let i = 0; i < 120; i++) {
				const a = (Math.PI * i) / 60
				bottom = Math.max(bottom, p(x, r * Math.cos(a), r * Math.sin(a)).y)
			}
			expect(bottom).toBeLessThan(rail - 5)
		}
	})
	it('allows an unambiguous drag along the entire compressor', () => {
		compose(camera, pose('press', w, h), w, h)
		let x = 0
		for (let i = 0; i <= 96; i++) {
			const v = parcelAt(i / 96)
			const point = p(v.x, v.y, v.z)
			expect(point.x).toBeGreaterThan(x)
			expect(point.x).toBeLessThan(w - 22)
			expect(point.y).toBeGreaterThan(64)
			expect(point.y).toBeLessThan(rail - 22)
			x = point.x
		}
	})
	it('leaves the physical throttle within reach', () => {
		const { x, up, down, width } = leverPath(w, h)
		expect(x - width * 0.54).toBeGreaterThan(0)
		expect(up).toBeGreaterThan(0.41 * h)
		expect(down + 0.22 * width).toBeLessThan(rail)
		expect(down - up).toBeGreaterThan(60)
	})
	it('keeps the two flags distinct, raised or lowered', () => {
		compose(camera, pose('wake', w, h), w, h)
		for (const wind of [0, 0.5, 1]) {
			const spans = SHEETS.map(sheet => {
				const xs = []
				for (const s of [0, 0.25, 0.5, 0.75, 1])
					for (const b of [0, 0.5, 1]) {
						const v = p(...hangingPoint(sheet, s, b, wind, 1.68))
						expect(v.x).toBeGreaterThan(0)
						expect(v.x).toBeLessThan(w)
						expect(v.y).toBeLessThan(rail)
						xs.push(v.x)
					}
				return [Math.min(...xs), Math.max(...xs)]
			})
			expect(spans[0][1]).toBeLessThan(spans[1][0])
		}
	})
	it('keeps the optical target in the frustum on every move', () => {
		for (let j = 0; j < SHOTS.length; j++)
			for (let i = 0; i <= 20; i++) {
				const a = pose(SHOTS[j], w, h),
					b = pose(SHOTS[(j + 1) % SHOTS.length], w, h)
				const frame = between(a, b, i / 20)
				compose(camera, frame, w, h)
				const centre = p(frame.aim, frame.height, frame.depth)
				expect(Math.abs(centre.z)).toBeLessThan(1)
				expect(centre.x / w).toBeCloseTo(frame.centerX, 6)
				expect(centre.y / h).toBeCloseTo(frame.centerY, 6)
			}
	})
})
