import { describe, expect, it } from 'vitest'
import * as T from 'three'
import { clutchPose } from './clutch-model'
import { driveEnds } from './axle-hardware'
import { tyreMark, bumpAtX } from './rolling-model'
import { sparkCue } from './driveline'
import { ignitionAdvance, wrapDegrees } from './model'
import { advanceBrake, caliperTravel, createBrakeState } from './brake-model'
import { rackPinionQuaternion, createDifferentialResources } from './differential-geometry'
import { COLUMN_AXIS, RACK_NORMAL, RACK_PINION_RADIUS, steeringGeometry } from './steering-model'
import { speeds, restoreSetup } from './journey'
import { supportForce, quarterCarDerivative, staticSuspensionSag, suspensionRoad } from './suspension-model'
import { TRANSMISSION_GEOMETRY as G, STEERING_GEOMETRY as D, VEHICLE_SPEC as S } from './vehicle-spec'

describe('tour mechanical interfaces', () => {
	it('lands on the ignition with any throttle and a supported playback rate', () => {
		for (let rpm = 800; rpm <= 6500; rpm += 50) {
			const s = sparkCue(rpm)
			expect(speeds).toContain(s.slow)
			expect(speeds).toContain(Math.max(40, Math.min(100, s.slow / 2)))
			expect(wrapDegrees(s.crank + (1.88 * rpm * 6) / s.slow)).toBeCloseTo(720 - ignitionAdvance(rpm), 9)
		}
		for (const step of ['diff', 'turn']) expect(restoreSetup(new URLSearchParams({ step, sspd: '59' }), {}).sspd).toBe(15)
	})
	it('meets both clutch faces and moves the push bearing opposite the pressure plate', () => {
		const a = clutchPose(1)
		expect(a.disc + G.clutchThickness / 2).toBeCloseTo(G.flywheelFaceX, 12)
		expect(a.disc - G.clutchThickness / 2).toBeCloseTo(a.plate + G.pressurePlateThickness / 2, 12)
		for (const u of [0, 0.25, 0.5, 0.75]) {
			const p = clutchPose(u)
			expect(p.bearing).toBeGreaterThan(a.bearing)
			expect(p.plate).toBeLessThan(a.plate)
			expect(p.bearing + G.bearingWidth / 2).toBeCloseTo(p.fingerInner, 12)
			expect(p.fingerOuter).toBeCloseTo(p.plate - G.pressurePlateThickness / 2, 12)
			expect(p.pivot).toBeCloseTo(a.pivot, 12)
			expect(p.disc + G.clutchThickness / 2).toBeLessThan(G.flywheelFaceX)
			expect(p.disc - G.clutchThickness / 2).toBeGreaterThan(p.plate + G.pressurePlateThickness / 2)
		}
	})
	it('joins both conical gear bores to the represented shafts', () => {
		const g = createDifferentialResources(),
			{ input, axle } = driveEnds()
		g.pinion.computeBoundingBox()
		expect(g.pinion.boundingBox!.min.x).toBeCloseTo(input[0][1], 6)
		expect(g.pinion.boundingBox!.max.x).toBeCloseTo(input[2][1], 6)
		expect(input.at(-1)![1]).toBeGreaterThanOrEqual(D.axleHousingRadius)
		expect(g.side.boundingBox!.min.z).toBeCloseTo(axle[0][1], 6)
		expect(g.side.boundingBox!.max.z).toBeCloseTo(axle[2][1], 6)
		expect(axle.at(-1)![1]).toBe(D.carrierLength / 2)
		for (const part of Object.values(g)) part.dispose()
	})
	it('a positive turn moves the steering rim left and the rack right, behind the front axle', () => {
		const s = steeringGeometry(90)
		expect((s.leftAngle * 180) / Math.PI).toBeCloseTo(6, 9)
		const axis = new T.Vector3(...COLUMN_AXIS),
			radial = new T.Vector3(...RACK_NORMAL)
		const hand = radial.clone().applyAxisAngle(axis, -Math.PI / 2)
		expect(hand.z).toBeCloseTo(-1, 12)
		const pinionContact = radial.clone().multiplyScalar(-RACK_PINION_RADIUS)
		const rate = axis.clone().multiplyScalar(-s.pinionAngle).cross(pinionContact)
		expect(rate.z).toBeCloseTo(s.rackTravel, 10)
		expect(rate.z).toBeGreaterThan(0)
		expect(new T.Vector3(1, 0, 0).applyQuaternion(rackPinionQuaternion()).z).toBeCloseTo(-1, 10)
	})
	it('gives the bottom mark the same instantaneous speed as the road', () => {
		const a = tyreMark(Math.PI - 1e-5),
			b = tyreMark(Math.PI + 1e-5)
		expect(tyreMark(Math.PI).y).toBe(0)
		expect(b.x - a.x).toBeCloseTo(a.roadOffset - b.roadOffset, 11)
	})
	it('uses the rendered road height at the hub and never pulls down on an airborne tyre', () => {
		for (let i = 0; i < 100; i++) {
			const t = 0.45 + i * 0.002
			expect(bumpAtX(0, (t * 30) / 3.6, 30, 0.08)).toBeCloseTo(suspensionRoad(t, 'front', 30, 0.08), 10)
		}
		expect(supportForce(staticSuspensionSag().tyre, 0)).toBeCloseTo(0, 8)
		expect(supportForce(0.1, 0)).toBe(0)
		const a = quarterCarDerivative([0.1, 0, 0.1, 0], 0),
			m = S.suspension
		expect((a[1] * m.sprungMass + a[3] * m.unsprungMass) / (m.sprungMass + m.unsprungMass)).toBeCloseTo(-9.81, 9)
	})
	it('seats the pads on a deliberate paused pedal change without advancing time', () => {
		const s = advanceBrake(createBrakeState(40), { dt: 0.04, pedalForceN: 260, speedKmh: 40, paused: true, slowdown: 1, restartToken: 0 })
		expect(s.pressureBar).toBeGreaterThan(0)
		expect(caliperTravel(s).engagement).toBe(1)
		expect(s.distanceM).toBe(0)
		expect(s.speedKmh).toBe(40)
	})
})
