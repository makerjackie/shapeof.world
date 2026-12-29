import { Euler, PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { compose, dissolve, frameCamera, type Shot } from './camera'
import { createDescent, LEAD, MAX_MS, TURN_PREVIEW } from './descent'
import { BOOSTER_LENGTH, CENTER_HEIGHT, GRID_FIN } from './rocket-geometry'
import { attempt, HEADING, trialSetup } from './practice'

const flight = createDescent()
const samples: Shot[] = []
samples.push({ chapter: 'drop', run: flight.ideal, offset: 0, time: flight.start })
for (let time = flight.ideal.ignition; time < flight.end; time += 0.1) samples.push({ chapter: 'drop', run: flight.ideal, offset: 0, time })
const setup = trialSetup(1)
for (const ignition of [0, 2.02, 3.02, setup.aim, 4.82, null]) {
	const practice = attempt(setup, ignition)
	const end = practice.outcome === 'crash' ? practice.time : practice.end
	for (let time = 0; time <= end; time += 0.04) samples.push({ chapter: 'fire', run: flight.ideal, offset: 0, time, attempt: practice })
}
for (const offset of [-MAX_MS, -100, -4, 0, 3, 100, MAX_MS]) {
	const run = flight.fly(offset)
	for (const dt of [-1.38, 0, run.stop ? TURN_PREVIEW : 0.16]) {
		samples.push({ chapter: 'burn', run, offset, time: run.outcomeTime + dt })
	}
}
for (const lead of [1, 0]) {
	const start = flight.ideal.outcomeTime - lead
	for (let i = 0; i <= 120; i++) {
		const returnProgress = i / 120
		samples.push({ chapter: 'home', run: flight.ideal, offset: 0, returnProgress, time: start + (flight.end - start) * returnProgress })
	}
}

describe('the falling stage and the frame', () => {
	it.each([
		[390, 844, 224],
		[360, 640, 206],
		[320, 568, 197],
		[412, 732, 225],
		[768, 1024, 253],
	])('keeps the crown and open fins below the measured title at %d × %d', (width, height, bottom) => {
		const camera = new PerspectiveCamera(30, 1, 1, 8600)
		const titleFloor = (bottom + 12) / height
		const ring = new Vector3(), rotation = new Euler()
		let top = 1
		for (let i = 0; i <= Math.round(LEAD * 120); i++) {
			const shot: Shot = { chapter: 'drop', run: flight.ideal, time: flight.start + i / 120, offset: 0, titleFloor }
			const v = compose(shot, width, height)
			frameCamera(camera, v, width, height)
			rotation.set(0, HEADING, v.lean, 'YXZ')
			for (const [h, r] of [[BOOSTER_LENGTH, 2.14], [GRID_FIN.hingeHeight + 0.21, GRID_FIN.hingeRadius + GRID_FIN.root + GRID_FIN.span + 0.05]]) {
				for (let j = 0; j < 16; j++) {
					const a = (j * Math.PI) / 8
					ring.set(r * Math.cos(a), h, r * Math.sin(a)).applyEuler(rotation)
					ring.y += v.altitude
					top = Math.min(top, (1 - ring.project(camera).y) / 2)
				}
			}
		}
		expect(top).toBeGreaterThan(titleFloor)
	})

	it.each([
		[1440, 900], [390, 844], [360, 640], [844, 390], [667, 375], [1024, 1024],
	])('keeps both ends accessible throughout a full turn at %d × %d', (width, height) => {
		const camera = new PerspectiveCamera(30, 1, 1, 8600)
		const end = new Vector3(), rotation = new Euler()
		let left = 1, top = 1, right = 0, bottom = 0
		for (let i = 0; i < 360; i++) {
			const angle = (i * Math.PI) / 180
			const v = compose({ chapter: 'flip', run: flight.ideal, time: 0, offset: 0, angle }, width, height)
			frameCamera(camera, v, width, height)
			rotation.set(0, v.yaw, angle, 'YXZ')
			for (const h of [-CENTER_HEIGHT, CENTER_HEIGHT]) {
				for (const side of [-2.16, 2.16]) {
					end.set(side, h, 0).applyEuler(rotation)
					end.y += v.altitude + CENTER_HEIGHT
					end.project(camera)
					left = Math.min(left, (1 + end.x) * 0.5)
					right = Math.max(right, (1 + end.x) * 0.5)
					top = Math.min(top, (1 - end.y) * 0.5)
					bottom = Math.max(bottom, (1 - end.y) * 0.5)
				}
			}
		}
		expect(left).toBeGreaterThan(0.01)
		expect(right).toBeLessThan(0.99)
		expect(top).toBeGreaterThan(width < height ? 0.275 : 0.075)
		expect(bottom).toBeLessThan(0.85)
	})

	it('does not rewind a sunken stage through the hull on the way to a successful landing', () => {
		const failed = attempt(setup, 4.75)
		const a = compose({ chapter: 'fire', run: flight.ideal, offset: 0, time: failed.end, attempt: failed }, 390, 844)
		const b = compose({ chapter: 'home', run: flight.ideal, offset: 0, time: flight.ideal.outcomeTime - 1, returnProgress: 0 }, 390, 844)
		expect(a.altitude).toBeLessThan(-5.5)
		expect(dissolve(a, b, 0)).toEqual(a)
		let prior = Infinity
		for (let frame = 1; frame <= 100; frame++) {
			const v = dissolve(a, b, frame / 100)
			expect(v.altitude).toBeLessThan(prior)
			expect(v.altitude).toBeGreaterThanOrEqual(b.altitude)
			expect(v.bend + v.gear + v.x + v.fire + v.spray).toBe(0)
			prior = v.altitude
		}
		expect(dissolve(a, b, 1)).toEqual(b)
	})
	it('shows no one on deck until after touchdown, cutoff and securing the stage', () => {
		const sequence = samples.filter((s) => s.chapter === 'home')
		for (const shot of sequence) {
			const v = compose(shot, 1440, 900)
			if (v.crew <= 0.98) continue
			expect(v.legs).toBe(1)
			expect(v.light).toBe(0)
			expect(v.since).toBeGreaterThan(0)
			expect(v.lock).toBe(1)
		}
		expect(compose(sequence.at(-1)!, 1440, 900).crew).toBe(1)
	})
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
			lowest = Math.max(lowest, y(shot.chapter === 'drop' ? view.altitude : view.heave))
		}
		expect(highest).toBeGreaterThan(top)
		expect(lowest).toBeLessThan(bottom)
	})
	it.each([
		[1440, 900],
		[390, 844],
		[360, 640],
		[844, 390],
		[667, 375],
	])('passes close before ignition but keeps real hull in frame at %d × %d', (w, h) => {
		const camera = new PerspectiveCamera(30, 1, 1, 8600)
		const p = new Vector3()
		let least = Infinity,
			nearest = Infinity,
			detail = 0
		for (let t = 0; t < LEAD; t += 0.02) {
			const v = compose({ chapter: 'drop', run: flight.ideal, time: flight.start + t, offset: 0 }, w, h)
			frameCamera(camera, v, w, h)
			let visible = 0
			for (let y = 0; y <= BOOSTER_LENGTH; y += 0.25) {
				p.set(-Math.sin(v.lean) * y * Math.cos(HEADING), v.altitude + Math.cos(v.lean) * y, Math.sin(v.lean) * y * Math.sin(HEADING))
				nearest = Math.min(nearest, p.distanceTo(camera.position))
				p.project(camera)
				if (p.z > -1 && p.z < 1 && Math.abs(p.x) < 0.93 && Math.abs(p.y) < 0.73) visible++
			}
			least = Math.min(least, visible)
			detail = Math.max(detail, BOOSTER_LENGTH / v.span)
			expect(v.light).toBe(0)
		}
		expect(least).toBeGreaterThan(8)
		expect(nearest).toBeGreaterThan(4)
		expect(detail).toBeGreaterThan(3)
	})
})
