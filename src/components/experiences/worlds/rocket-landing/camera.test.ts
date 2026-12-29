import { PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { compose, frameCamera, type Shot } from './camera'
import { createDescent, MAX_MS, TURN_PREVIEW } from './descent'
import { BOOSTER_LENGTH } from './rocket-geometry'

const flight = createDescent()
const samples: Shot[] = []
for (let time = flight.start; time < flight.end; time += 0.1) {
	samples.push({ chapter: 'drop', run: flight.ideal, offset: 0, time })
}
for (const offset of [-MAX_MS, -100, -4, 0, 3, 100, MAX_MS]) {
	const run = flight.fly(offset)
	for (const dt of [-1.38, 0, run.stop ? TURN_PREVIEW : 0.16]) {
		samples.push({ chapter: 'burn', run, offset, time: run.outcomeTime + dt })
	}
}
samples.push({ chapter: 'home', run: flight.ideal, offset: 0, time: flight.end })

describe('the falling stage and the frame', () => {
	it.each([
		[1440, 900, 0.09, 0.82],
		[390, 844, 0.28, 0.86],
		[360, 640, 0.32, 0.86],
		[844, 390, 0.16, 0.82],
		[667, 375, 0.16, 0.82],
	])('keeps the top and deck clear of the controls at %d × %d', (width, height, top, bottom) => {
		const camera = new PerspectiveCamera(30, 1, 1, 8600)
		const p = new Vector3()
		let lowest = 0,
			highest = 1
		for (const shot of samples) {
			const view = compose(shot, width, height)
			frameCamera(camera, view, width, height)
			const y = (h: number) => (1 - p.set(0, h, 0).project(camera).y) / 2
			highest = Math.min(highest, y(view.altitude + BOOSTER_LENGTH))
			lowest = Math.max(lowest, y(shot.chapter === 'drop' ? view.altitude : 0))
		}
		expect(highest).toBeGreaterThan(top)
		expect(lowest).toBeLessThan(bottom)
	})
})
