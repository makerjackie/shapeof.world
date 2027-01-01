import { expect, it } from 'vitest'
import * as T from 'three'
import { bestFrame, compose, frameAt, halfPi, type Format } from './camera'
import { arranged, obstacles, type Layout } from './layout'

const screens: Format[] = [
	{ width: 1440, height: 900, clean: false },
	{ width: 390, height: 844, clean: false, top: 240, bottom: 717 },
	{ width: 320, height: 568, clean: false, top: 211, bottom: 444 },
	{ width: 667, height: 375, clean: false },
	{ width: 1080, height: 918, clean: true, card: true },
]

it('frames the whole layout, leaving room for the title, hint and bar', () => {
	const floor: Layout = { floor: { nutsFR: [3.2, 4], wheelFR: [4.2, 3.7], hood: [-4.9, -3.7] }, arranged: false }
	for (const screen of screens) for (const layout of [arranged(screen.width < screen.height), floor]) {
		const { width, height, top, bottom } = screen
		const cam = new T.PerspectiveCamera()
		const view = layout.arranged ? bestFrame(screen, layout) : compose(screen, layout, -.82, .48)
		if (layout.arranged) {
			expect(view.pitch).toBe(halfPi)
			expect(view.yaw).toBe(width < height ? halfPi : 0)
		}
		frameAt(view, width, height, cam)
		for (const box of obstacles(layout.floor)) {
			for (const dx of [-.5, .5]) for (const dz of [-.5, .5]) for (const y of [0, box.h]) {
				const v = new T.Vector3(box.x + dx * box.w, y, box.z + dz * box.d).project(cam)
				expect(Math.abs(v.x)).toBeLessThan(1)
				expect(Math.abs(v.z)).toBeLessThan(1)
				const pixel = (1 - v.y) * .5 * height
				expect(pixel).toBeGreaterThanOrEqual((top ?? 0) - .01)
				expect(pixel).toBeLessThanOrEqual((bottom ?? height) + .01)
			}
		}
	}
})
