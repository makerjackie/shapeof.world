import { describe, expect, it } from 'vitest'
import * as T from 'three'
import { ASSET_INSTALL, CAR_ASSET_BASE, CAR_ASSET_BYTES, COUPE_ASSET_BASE, carAssetUrl } from './asset-config'
import { coupeAnchor, coupeOffset, coupeSystem, track } from './coupe-layout'
import { displayBatches } from './display-batches'
import { SYSTEMS } from './parts'
import { VEHICLE_SPEC as S } from './vehicle-spec'

const groups = [
	'Shell',
	'Liners',
	'Hood',
	'Hatch',
	'DoorL',
	'DoorR',
	'Canopy',
	'Pillars',
	'Windshield',
	'Backlight',
	'QuarterGlass',
	'FloorMats',
	'Underpan',
	'Dashboard',
	'Seats',
	'BrakePedal',
	'Accelerator',
	'Handwheel',
	...['DoorGlass', 'Mirror', 'Headlamp', 'Taillamp', 'Wiper'].flatMap((n) => [n + 'L', n + 'R']),
	'Cell',
	'Cabin',
	'Electrical',
	'Mounts',
	'Transmission',
	'Steering',
	'Suspension',
	...['FrontL', 'FrontR', 'RearL', 'RearR'].flatMap((corner) => ['Wheel' + corner, 'Disc' + corner]),
]
const amounts = Array.from({ length: 101 }, (_, n) => n / 100)

describe('original FR coupe throughout the journey', () => {
	it('uses one body throughout the journey and a separate CAD mechanism', () => {
		expect(carAssetUrl('coupe.glb')).toBe(COUPE_ASSET_BASE + '/coupe.glb')
		for (const file of ['engine.glb', 'decoders/draco/gltf/']) {
			expect(carAssetUrl(file)).toBe(CAR_ASSET_BASE + '/' + file)
		}
		expect(Object.keys(CAR_ASSET_BYTES).sort()).toEqual(['coupe.glb', 'engine.glb'])
		expect(CAR_ASSET_BYTES['coupe.glb'] + CAR_ASSET_BYTES['engine.glb']).toBeLessThanOrEqual(3_000_000)
	})

	it('starts assembled and exposes all seven pick targets without reversing any part', () => {
		expect(new Set(groups.map(coupeSystem))).toEqual(new Set(SYSTEMS.map((s) => s.id)))
		for (const group of groups) {
			const distance = amounts.map((t) => Math.hypot(...coupeOffset(group, t)))
			expect(distance[0]).toBe(0)
			expect(distance.every((n, i) => Number.isFinite(n) && (i === 0 || n >= distance[i - 1]))).toBe(true)
		}
		for (const t of amounts) {
			for (const name of ['Cabin', 'Seats', 'Dashboard', 'FloorMats', 'Underpan', 'BrakePedal', 'Accelerator'])
				expect(coupeOffset('Cell', t)).toEqual(coupeOffset(name, t))
			for (const side of ['R', 'L']) {
				expect(coupeOffset('Door' + side, t)).toEqual(coupeOffset('Mirror' + side, t))
				expect(coupeOffset('Door' + side, t)).toEqual(coupeOffset('DoorGlass' + side, t))
			}
			expect(coupeOffset('Steering', t)).toEqual(coupeOffset('Handwheel', t))
			expect(coupeOffset('Shell', t)[1]).toBeGreaterThanOrEqual(coupeOffset('Cell', t)[1])
			expect(coupeOffset('Hood', t)[1]).toBeGreaterThanOrEqual(coupeOffset('Shell', t)[1])
		}
	})

	it('withdraws the engine along the crank axis once the front loom and crossmember clear the cam cover', () => {
		const { engineCenterX, crankY } = ASSET_INSTALL
		expect(crankY).toBe(S.transmission.axisY)
		for (const t of amounts) {
			const [dx, dy, dz] = coupeOffset('Mounts', t)
			expect(Math.hypot(dy, dz)).toBe(0)
			expect(coupeAnchor('powertrain', t)[0]).toBeCloseTo(engineCenterX + dx)
			// Conservative centreline envelopes from systems.py, structure.py and the installed v2 CAD.
			const nose = 1.82 + dx,
				cover = 0.721
			if (nose >= 1.978) expect(0.516 + coupeOffset('Electrical', t)[1]).toBeGreaterThan(cover + 0.02)
			if (nose >= 2.14) expect(0.34 + coupeOffset('Cell', t)[1]).toBeGreaterThan(cover + 0.02)
		}
		expect(engineCenterX + coupeOffset('Mounts', 1)[0]).toBeGreaterThan(2.463)
	})

	it('pulls both rims clear of each rotor before separating the brakes', () => {
		for (const t of amounts) {
			for (const part of ['Door', 'DiscFront', 'DiscRear', 'WheelFront', 'WheelRear']) {
				const [x, y, z] = coupeOffset(part + 'R', t)
				const [a, b, c] = coupeOffset(part + 'L', t)
				expect(Math.hypot(a - x, b - y, c + z)).toBe(0)
			}
			for (const end of ['Front', 'Rear']) {
				const rim = coupeOffset('Wheel' + end + 'R', t)[2]
				const disc = coupeOffset('Disc' + end + 'R', t)[2]
				// Check the original 143 mm half-width too, for a conservative limit.
				if (disc > 0) expect(rim - 0.143).toBeGreaterThan(disc + 0.018)
				expect(rim).toBeGreaterThanOrEqual(disc)
			}
			const brake = coupeAnchor('brakes', t)
			expect(brake).toEqual([S.dimensions.frontAxleX, S.wheels.radius, track.front / 2 + coupeOffset('DiscFrontR', t)[2]])
		}
	})

	it('reuses the parked batch across zero, skipping hidden or detached subtrees', () => {
		const scene = new T.Scene()
		const outer = new T.Group(),
			hidden = new T.Group()
		const shell = new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial())
		const casting = shell.clone()
		hidden.add(casting)
		hidden.visible = false
		outer.add(shell, hidden)
		scene.add(outer)
		const batches = displayBatches(scene, outer, true)
		const batch = scene.children.find((o): o is T.BatchedMesh => o instanceof T.BatchedMesh)!
		const displayed = () => {
			let shown = false
			batches.draw(() => {
				expect(batch.getVisibleAt(0)).toBe(true)
				shown = batch.getVisibleAt(1)
			})
			expect(casting.layers.mask).toBe(1)
			return shown
		}
		expect(displayed()).toBe(false)
		hidden.visible = true
		expect(displayed()).toBe(true)
		hidden.removeFromParent()
		expect(displayed()).toBe(false)
		batches.dispose()
		shell.geometry.dispose()
		shell.material.dispose()
	})
})
