import { Euler, PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { compose, frameCamera, type Shot } from './camera'
import { createDescent } from './descent'
import { attempt, HEADING, trialSetup, TRIES } from './practice'
import { footDrop, legFoot, STATIONS } from './rocket-geometry'
import { touchdown } from './touchdown'

const { ideal } = createDescent()

describe('touchdown after the engine cuts out', () => {
	it('compresses, rebounds and settles, with the deck then the camera following', () => {
		for (const speed of [0, 1.25, 3]) {
			const pose = (t: number) => touchdown(t, speed)
			const still = { stroke: 0, sink: 0, dip: 0 }
			expect(pose(-1)).toEqual(still)
			expect(pose(0)).toEqual(still)
			expect(pose(0.00001).stroke / 0.00001).toBeCloseTo(speed, 2)
			expect(pose(0.184).stroke).toBeGreaterThan(0.2)
			expect(pose(0.46).stroke).toBeCloseTo(0)
			expect(pose(0.63).stroke).toBeGreaterThan(0)
			expect(pose(0.63).stroke).toBeLessThan(pose(0.184).stroke / 5)
			expect(pose(0.264).sink).toBeGreaterThan(pose(0.184).sink)
			expect(pose(0.303).dip).toBeGreaterThan(pose(0.264).dip)
			expect(pose(1.6)).toEqual(still)
			for (let t = 0; t < 1.6; t += 0.01) {
				const { stroke } = pose(t)
				expect(stroke).toBeGreaterThanOrEqual(0)
				expect(stroke).toBeLessThan(footDrop(1))
				expect(legFoot(1, stroke).axial).toBeCloseTo(-footDrop(1) + stroke, 10)
			}
		}
	})

	it.each(Array.from({ length: TRIES }, (_, i) => i + 1))('keeps the feet on the moving deck in trial %d', (trial) => {
		const setup = trialSetup(trial)
		const landing = attempt(setup, setup.aim)
		expect(landing.outcome).toBe('landed')
		const shot: Shot = { chapter: 'fire', attempt: landing, time: 0, run: ideal, offset: 0 }
		const normal = new Vector3(), p = new Vector3(), rot = new Euler()
		for (let i = 0; i <= 200; i++) {
			shot.time = landing.time + i / 100
			const v = compose(shot, 1440, 900)
			expect(v.light).toBe(0)
			normal.set(0, 1, 0).applyEuler(rot.set(v.pitch, 0, v.roll))
			const { radial, axial } = legFoot(v.legs, v.stroke)
			const gaps = STATIONS.map((a) => {
				p.set(radial * Math.cos(a - HEADING), axial, radial * Math.sin(a - HEADING))
				p.applyEuler(rot.set(v.pitch * v.drift, 0, v.roll * v.drift))
				p.y += v.altitude - v.heave
				return normal.dot(p)
			})
			expect(Math.min(...gaps)).toBeCloseTo(0, 8)
			if (i >= 32) expect(Math.max(...gaps)).toBeCloseTo(0, 8)
		}
	})

	it('omits the camera impulse with reduced motion, retaining the same stance', () => {
		const shot: Shot = { chapter: 'home', run: ideal, time: ideal.outcomeTime + 0.303, offset: 0, returnProgress: 0.2 }
		const view = compose(shot, 390, 844)
		const normal = new PerspectiveCamera(), still = new PerspectiveCamera()
		frameCamera(normal, view, 390, 844)
		frameCamera(still, view, 390, 844, true)
		expect(still.position.y - normal.position.y).toBeCloseTo(view.dip, 9)
		expect(still.position.y).toBeGreaterThan(normal.position.y)
		expect(still.projectionMatrix.equals(normal.projectionMatrix)).toBe(true)
		expect(view.altitude - view.heave).toBeCloseTo(footDrop(1) - view.stroke, 10)
	})

	it('never applies a soft landing to an impact or a climb', () => {
		const setup = trialSetup(3)
		for (const time of [1.6, 4.7, null]) {
			const a = attempt(setup, time)
			expect(a.outcome).not.toBe('landed')
			const v = compose({ chapter: 'fire', run: ideal, time: a.time + 0.184, attempt: a, offset: 0 }, 390, 844)
			expect(v.dip + v.stroke).toBe(0)
			expect(v.heave).toBeCloseTo(a.sample(a.time + 0.184).deck.y)
		}
	})
})
