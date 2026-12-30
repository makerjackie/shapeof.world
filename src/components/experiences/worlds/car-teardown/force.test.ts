import { describe, expect, it } from 'vitest'
import { MeshStandardMaterial } from 'three'
import { carryForce, forceFront, REACH, stationAt, stations, WALK_END } from './force'
import { planCamera, type CameraRequest } from './camera-plan'
import { VEHICLE_SPEC as S } from './vehicle-spec'
import { studioRadiance } from '~/components/experiences/automotive/studio-light'

describe('the walk from the piston to the road', () => {
	it('passes every stop once and in the order of the drive line', () => {
		expect(stations.map((_, i) => stationAt(i))).toEqual([...stations])
		expect(stationAt(WALK_END)).toBeUndefined()
		expect(stationAt(-3)).toBe('piston')
	})
	it('only ever lights more metal, and lights each part when its stop is reached', () => {
		let last = -1
		for (let walk = 0; walk <= WALK_END; walk += 0.05) {
			const front = forceFront(walk)
			expect(front).toBeGreaterThan(last)
			last = front
		}
		// The rod waits for its turn, and so do the shaft, the axle and the rims.
		expect(forceFront(0)).toBeLessThan(REACH.rod)
		expect(forceFront(1)).toBeGreaterThan(REACH.rod)
		expect(forceFront(1)).toBeLessThan(REACH.line(S.engine.cylinder1X))
		expect(forceFront(3)).toBeLessThan(REACH.line(S.transmission.driveshaftEndX))
		expect(forceFront(5)).toBeGreaterThan(REACH.line(S.dimensions.rearAxleX))
		expect(forceFront(6)).toBeLessThan(REACH.hub)
		expect(forceFront(WALK_END)).toBeGreaterThan(REACH.hub + S.wheels.radius)
	})
	it('moves the camera without a jump between stops, on a desk and on a phone', () => {
		for (const [width, height] of [
			[1440, 900],
			[390, 844],
			[844, 390],
		]) {
			const at = (walk: number) => {
				const lens = planCamera({ place: 'shaft', width, height, selected: 'drivetrain', alternate: false, separation: 0, wheel: 0, clean: false, walk } as CameraRequest)
				return lens.target.clone().add(lens.offset)
			}
			for (let i = 1; i < WALK_END; i++) expect(at(i - 1e-5).distanceTo(at(i + 1e-5))).toBeLessThan(1e-3)
		}
	})
	it('keeps the finish of a part until the push arrives', () => {
		const material = new MeshStandardMaterial({ color: '#888888', metalness: 0.9 })
		const load = carryForce(material, { base: REACH.rod })
		load.value = 0.4
		expect(material.userData.forceLoad).toBe(load)
		expect(material.color.getHexString()).toBe('888888')
		expect(material.customProgramCacheKey()).toContain('force')
	})
})

describe('the photo studio', () => {
	it('is a bright paper room with a softbox overhead and a warm cast', () => {
		const sample = (x: number, y: number, z: number) => {
			const out: [number, number, number] = [0, 0, 0]
			const n = Math.hypot(x, y, z)
			studioRadiance(x / n, y / n, z / n, out)
			return out
		}
		const wall = sample(0.4, 0.05, -1),
			top = sample(0, 1, 0)
		expect(Math.max(...top)).toBeGreaterThan(3 * Math.max(...wall))
		expect(wall[0]).toBeGreaterThan(wall[2])
	})
})
