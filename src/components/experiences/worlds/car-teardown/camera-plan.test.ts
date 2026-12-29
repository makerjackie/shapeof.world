import { describe, expect, it } from 'vitest'
import { PerspectiveCamera, Vector3 } from 'three'
import { momentCamera, planCamera, travel, type CameraRequest, type Lens } from './camera-plan'
import { journey, places, sequence, systems, type Place } from './journey'
import { STEERING_GEOMETRY as axle, TRANSMISSION_GEOMETRY as G, VEHICLE_SPEC as car } from './vehicle-spec'

function request(place: Place, width = 1440, height = 900): CameraRequest {
	return { place, width, height, selected: journey[place].system, separation: 0, wheel: 540, alternate: false, gear: 1, clean: false }
}
function position(lens: Lens) {
	return lens.target.clone().add(lens.offset)
}

describe('Inspection camera', () => {
	it('arrives on the projected subject without moving the optics to one side', () => {
		for (const [w, h] of [
			[320, 568],
			[390, 844],
			[844, 390],
			[1180, 820],
			[1440, 900],
			[2320, 960],
		]) {
			for (const place of places) {
				const req = request(place, w, h)
				const lens = planCamera(req)
				const camera = new PerspectiveCamera(36, w / h, 0.01, 100)
				camera.position.copy(position(lens))
				camera.lookAt(lens.target)
				camera.setViewOffset(w, h, w * (0.5 - lens.cx), h * (0.5 - lens.cy), w, h)
				camera.updateMatrixWorld()
				const centre = lens.target.clone().project(camera)
				expect((1 + centre.x) / 2).toBeCloseTo(lens.cx, 8)
				expect((1 - centre.y) / 2).toBeCloseTo(lens.cy, 8)
				expect(Math.abs(centre.z)).toBeLessThan(1)
			}
		}
	})
	it('keeps the far axle tube out of the differential instructions', () => {
		// Right and top of the copy in the two languages, in CSS pixels.
		for (const [w, h, right, top] of [[1440, 900, 428, 96], [1024, 768, 307, 96], [844, 390, 288, 64], [667, 375, 267, 72]]) {
			const lens = planCamera(request('diff', w, h))
			const camera = new PerspectiveCamera(36, w / h, 0.01, 100)
			camera.position.copy(position(lens))
			camera.lookAt(lens.target)
			camera.setViewOffset(w, h, w * (0.5 - lens.cx), h * (0.5 - lens.cy), w, h)
			camera.updateMatrixWorld()
			const end = car.wheels.rearTrack / 2 - axle.axleTubeInset
			let clearance = Infinity
			for (let z = axle.axleHousingLength; z <= end; z += 0.005) {
				for (let a = 0; a < Math.PI * 2; a += Math.PI / 12) {
					const x = car.dimensions.rearAxleX + axle.axleTubeRadius * Math.sin(a)
					const y = car.wheels.radius + axle.axleTubeRadius * Math.cos(a)
					const pt = new Vector3(x, y, z).project(camera)
					clearance = Math.min(clearance, Math.max((1 + pt.x) * w / 2 - right, top - (1 - pt.y) * h / 2))
				}
			}
			expect(clearance).toBeGreaterThan(8)
		}
	})
	it('holds the brake corner in view as the steering rig gives way on a narrow phone', () => {
		for (const [width, height] of [
			[320, 568],
			[390, 844],
			[360, 850],
			[844, 390],
			[1440, 900],
		]) {
			for (const wheel of [-540, 0, 540]) {
				const a = planCamera({ ...request('turn', width, height), wheel })
				const b = planCamera(request('brake', width, height))
				for (const t of [0.6, 0.64, 0.7, 0.75, 0.8, 0.85, 0.92]) {
					const f = travel(a, b, t)
					const camera = new PerspectiveCamera(36, width / height, 0.01, 100)
					camera.position.copy(position(f))
					camera.lookAt(f.target)
					camera.setViewOffset(width, height, width * (0.5 - f.cx), height * (0.5 - f.cy), width, height)
					camera.updateMatrixWorld()
					const pixel = b.target.clone().project(camera)
					expect(Math.abs(pixel.x)).toBeLessThan(0.91)
					expect(Math.abs(pixel.y)).toBeLessThan(0.8)
					expect(pixel.z).toBeLessThan(1)
				}
			}
		}
	})
	it('centres a share frame within the portrait crop without changing the live camera', () => {
		for (const [width, height] of [
			[390, 844],
			[844, 390],
			[1440, 900],
			[2520, 1080],
		]) {
			for (const place of places) {
				const req = request(place, width, height)
				const lens = planCamera(req)
				const live = new PerspectiveCamera(36, width / height, 0.01, 100)
				live.position.copy(position(lens))
				live.lookAt(lens.target)
				live.setViewOffset(width, height, width * (0.5 - lens.cx), height * (0.5 - lens.cy), width, height)
				live.updateMatrixWorld()
				const before = live.projectionMatrix.clone()
				const copy = momentCamera(live, req)
				copy.updateMatrixWorld()
				const centre = lens.target.clone().project(copy)
				const crop = Math.min(1, ((width / height) * 918) / 1080)
				expect(centre.x).toBeCloseTo(0, 7)
				expect(0.5 - centre.y / (2 * crop)).toBeCloseTo(0.448, 7)
				expect(copy.position.equals(live.position)).toBe(true)
				expect(copy.quaternion.equals(live.quaternion)).toBe(true)
				expect(live.projectionMatrix.equals(before)).toBe(true)
				const shown = (lens.offset.length() * crop) / copy.projectionMatrix.elements[5]
				const planned = planCamera({ ...req, width: 1080, height: 918, clean: true }).offset.length() * Math.tan(Math.PI / 10)
				expect(shown).toBeCloseTo(planned / 0.9, 6)
			}
		}
	})
	it('preserves the true endpoints, shortest turning arc and clearance during every cut', () => {
		for (const [width, height] of [
			[844, 390],
			[390, 844],
			[1440, 900],
		]) {
			let a = planCamera(request('whole', width, height))
			for (const step of sequence) {
				const b = planCamera(request(step, width, height))
				expect(position(travel(a, b, 0)).distanceTo(position(a))).toBeLessThan(1e-7)
				expect(position(travel(a, b, 1)).distanceTo(position(b))).toBeLessThan(1e-7)
				for (const t of [0.001, 0.25, 0.5, 0.75, 0.999]) {
					const f = travel(a, b, t)
					expect(Number.isFinite(position(f).length())).toBe(true)
					expect(f.offset.length()).toBeGreaterThan(0.09)
					expect(f.offset.y).toBeGreaterThan(0)
					if (t === 0.5) expect(f.offset.length()).toBeGreaterThanOrEqual(0.87 * a.target.distanceTo(b.target))
				}
				a = b
			}
		}
	})
	it('fits every system into the translated portrait window and yields it in clean mode', () => {
		for (const selected of systems) {
			const req = { ...request('workshop', 390, 844), selected, separation: 1, window: { cy: 0.567, fraction: 0.28 } }
			const phone = planCamera(req),
				hidden = planCamera({ ...req, clean: true })
			expect(phone.cy).toBeCloseTo(0.567)
			expect(hidden.cy).toBe(0.5)
			expect(hidden.cx).toBe(0.5)
			expect(phone.offset.length()).toBeGreaterThanOrEqual(hidden.offset.length())
		}
	})
	it('leaves room for the held crank handle along its whole orbit above the controls', () => {
		for (const [width, height, first, last] of [
			[1440, 900, 68, 734], [844, 390, 48, 270], [667, 375, 48, 255],
			[390, 844, 151, 668], [360, 640, 168, 467],
		]) {
			const window = width < height ? { cy: (first + last) / (2 * height), fraction: (last - first) / height } : undefined
			const lens = planCamera({ ...request('piston', width, height), window })
			const c = new PerspectiveCamera(36, width / height, .01, 200)
			c.position.copy(position(lens))
			c.lookAt(lens.target)
			c.setViewOffset(width, height, width * (.5 - lens.cx), height * (.5 - lens.cy), width, height)
			c.updateMatrixWorld()
			const screenY = (p: Vector3) => (1 - p.project(c).y) * height / 2
			expect(screenY(new Vector3(1.72, .678, 0))).toBeGreaterThan(first + 4)
			for (let a = 0; a < 2 * Math.PI; a += Math.PI / 36) {
				const r = .112 + .0155 * 1.18
				const point = new Vector3(1.736, .305 + r * Math.cos(a), r * Math.sin(a))
				expect(screenY(point)).toBeLessThan(last - 6)
			}
		}
	})
	it('moves the macro lens to the working sleeve even in direct or reverse drive', () => {
		for (const id of ['1-2', '3-4', '5-R'] as const) {
			const pair = G.sleeves[id]
			for (const gear of [pair.negative, pair.positive]) {
				const cam = planCamera({ ...request('gear'), gear, alternate: true })
				expect(cam.target.x).toBe(pair.x)
				expect(cam.offset.length()).toBeLessThan(planCamera(request('gear')).offset.length())
			}
		}
	})
})
