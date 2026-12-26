import { describe, expect, it } from 'vitest'
import * as T from 'three'
import { gearBlank } from './gear-web'
import { gearDimensions } from './gear-geometry'
import { createGearboxGear, GEARBOX_GEARS, LAYSHAFT_Y } from './transmission-geometry'
import { TRANSMISSION_GEOMETRY as G, VEHICLE_SPEC as S } from './vehicle-spec'

describe('Machined transmission blanks', () => {
	it('leaves a continuous tooth rim, a supported boss and ligaments between holes', () => {
		for (const gear of GEARBOX_GEARS) {
			const b = gearBlank(gear)
			if (!b.recessed) continue
			expect(b.hub).toBeGreaterThan(G.gearBore)
			expect(gearDimensions(gear).rootRadius - b.rim).toBeGreaterThan(0.003)
			if (gear.shaft === 'free' || gear.shaft === 'input') expect(b.hub).toBeGreaterThan(G.dogRadius)
			if (!b.count) continue
			expect(b.orbit - b.radius - b.hub).toBeGreaterThan(0.001)
			expect(b.rim - b.orbit - b.radius).toBeGreaterThan(0.001)
			expect(2 * b.orbit * Math.sin(Math.PI / b.count) - 2 * b.radius).toBeGreaterThan(0.002)
		}
	})
	it('cuts open axial bores through the recessed web, independent of helix', () => {
		const gear = GEARBOX_GEARS.find((g) => g.id === 'gearbox-free-1')!
		const b = gearBlank(gear)
		const shape = createGearboxGear(gear, 6)
		const probe = new T.Mesh(shape, new T.MeshBasicMaterial({ side: T.DoubleSide }))
		const hit = (r: number, angle: number) => {
			const origin = new T.Vector3(0.06, r * Math.sin(angle), -r * Math.cos(angle))
			return new T.Raycaster(origin, new T.Vector3(-1, 0, 0)).intersectObject(probe, false)[0]
		}
		expect(b.count).toBeGreaterThanOrEqual(6)
		expect(hit(0, 0)).toBeUndefined()
		for (let i = 0; i < b.count; i++) {
			expect(hit(b.orbit, (2 * Math.PI * i) / b.count)).toBeUndefined()
			const web = hit(b.orbit, (2 * Math.PI * (i + 0.5)) / b.count)
			expect(web).toBeDefined()
			expect(web.point.x).toBeGreaterThan(b.depth * 0.49)
			expect(web.point.x).toBeLessThan(G.gearWidth * 0.46)
		}
		expect(shape.attributes.color.count).toBe(shape.attributes.position.count)
		shape.dispose()
		probe.material.dispose()
	})
	it('clears the rail and guide from the rotating wheels and housing roof', () => {
		const y = S.transmission.axisY + G.forkRailY
		expect(G.forkRailY + 0.0054).toBeLessThan(G.caseTop - G.caseWall)
		for (const gear of GEARBOX_GEARS) {
			const d = Math.hypot(y - gear.y, G.forkRailZ - gear.z)
			expect(d - gearDimensions(gear).addendumRadius).toBeGreaterThan(0.0054)
		}
		expect(y - LAYSHAFT_Y).toBeGreaterThan(0.09)
	})
})
