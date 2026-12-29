import * as T from 'three'
import { describe, expect, it } from 'vitest'
import { AXIS, SEED, seedRadius } from './airway'
import { between, compose, pose, SHOTS } from './framing'
import { FAN_RADIUS, LENGTH } from './model'
import { SHEETS } from './wake'

const sizes = [
	[1440, 900],
	[1280, 720],
	[1600, 900],
	[1024, 768],
	[768, 1024],
	[390, 844],
	[360, 640],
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
	it('leaves the seed, both paths and the far end of the core in frame', () => {
		compose(camera, pose('split', w, h), w, h)
		const inlet = [0.012, 0.047, 0.28, 0.978].map(share => p(SEED, seedRadius(share), 0.08))
		for (const q of inlet) {
			expect(q.x).toBeGreaterThan(w < h ? 16 : w * 0.291)
			expect(q.x).toBeLessThan(w * 0.44)
			expect(q.y).toBeGreaterThan(54)
			expect(q.y).toBeLessThan(rail)
		}
		expect(inlet[1].y).toBeGreaterThan(inlet[2].y + 15)
		expect(p(LENGTH, 0).x).toBeLessThan(w - 8)
		expect(p(-0.045, -AXIS, 1.419).y).toBeLessThan(rail)
	})
	it('keeps both sheet anchors clear and the shaft in front of the camera during the move', () => {
		compose(camera, pose('wake', w, h), w, h)
		for (const { x, z } of SHEETS) {
			const anchor = p(x, -AXIS, z)
			expect(anchor.x).toBeGreaterThan(0)
			expect(anchor.x).toBeLessThan(w)
			expect(anchor.y).toBeLessThan(rail)
		}
		for (let j = 0; j < SHOTS.length; j++)
			for (let i = 0; i <= 20; i++) {
				const a = pose(SHOTS[j], w, h),
					b = pose(SHOTS[(j + 1) % SHOTS.length], w, h)
				compose(camera, between(a, b, i / 20), w, h)
				for (const x of [0, LENGTH]) expect(Math.abs(p(x, 0).z)).toBeLessThan(1)
			}
	})
})
