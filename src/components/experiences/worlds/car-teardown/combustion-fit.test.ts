import { describe, expect, it } from 'vitest'
import * as T from 'three'
import { splitBigEnd } from './combustion-rod'
import {
	CAM_SLEEVE,
	CRANK_ENVELOPE,
	DRIVE_FIT,
	bearingShell,
	camSleeves,
	drillCamBores,
	oilSeal,
	pulleyAdapter,
	relievedLiner,
	steppedCrank,
} from './combustion-shaft'

function points(g: T.BufferGeometry) {
	const position = g.getAttribute('position')
	return Array.from({ length: position.count }, (_, i) => new T.Vector3().fromBufferAttribute(position, i))
}

function volume(g: T.BufferGeometry) {
	const rows = points(g)
	const at = (i: number) => rows[g.index ? g.index.getX(i) : i]
	let total = 0
	for (let i = 0; i < (g.index?.count ?? rows.length); i += 3)
		total +=
			at(i).dot(
				at(i + 1)
					.clone()
					.cross(at(i + 2)),
			) / 6
	return total
}

function radii(g: T.BufferGeometry) {
	const list = points(g).map((v) => Math.hypot(v.y, v.z))
	return { inside: Math.min(...list), outside: Math.max(...list) }
}

describe('clearances in the demonstration engine', () => {
	it('parts a bored forging without adding or losing material', () => {
		const outer = new T.Shape(),
			bore = new T.Path()
		outer.absarc(0, 0, 0.029, 0, 2 * Math.PI, false)
		bore.absarc(0, 0, 0.021, 0, 2 * Math.PI, true)
		outer.holes.push(bore)
		const solid = new T.ExtrudeGeometry(outer, { depth: 0.016, bevelEnabled: false, curveSegments: 21 })
			.translate(0, 0, -0.008)
			.rotateZ(0.079)
			.rotateY(Math.PI / 2)
		const { upper, lower } = splitBigEnd(solid)
		expect(upper.boundingBox?.min.y).toBe(0)
		expect(lower.boundingBox?.max.y).toBe(0)
		expect(volume(lower)).toBeGreaterThan(0)
		expect(volume(upper) + volume(lower)).toBeCloseTo(volume(solid), 11)
		const upperShell = bearingShell(true),
			lowerShell = bearingShell(false)
		for (const shell of [upperShell, lowerShell]) {
			expect(radii(shell).inside * Math.cos(Math.PI / 112)).toBeGreaterThan(0.02)
			expect(radii(shell).outside).toBeLessThan(0.021)
		}
		for (const g of [solid, upper, lower, upperShell, lowerShell]) g.dispose()
	})

	it('keeps the original shaft length and fits the timing wheel, pulley and seal', () => {
		const cad = new T.CylinderGeometry(0.025, 0.025, 0.588, 42).rotateZ(Math.PI / 2).translate(0.006, 0, 0)
		cad.deleteAttribute('uv')
		const shaft = steppedCrank(cad)
		const adapter = pulleyAdapter(),
			seal = oilSeal()
		expect(shaft.boundingBox?.min.x).toBeCloseTo(-0.288, 7)
		expect(shaft.boundingBox?.max.x).toBeCloseTo(0.3, 7)
		expect(
			Math.max(
				...points(shaft)
					.filter((v) => v.x >= 0.242)
					.map((v) => Math.hypot(v.y, v.z)),
			),
		).toBeCloseTo(DRIVE_FIT.noseRadius, 7)
		// Include polygon chords and the small inward bevel on the wheels.
		const minBore = (r: number) => (r - 0.0001) * Math.cos(Math.PI / 36)
		expect(minBore(DRIVE_FIT.crankBore)).toBeGreaterThan(DRIVE_FIT.noseRadius)
		expect(minBore(DRIVE_FIT.camBore)).toBeGreaterThan(DRIVE_FIT.camRadius)
		expect(radii(adapter).inside * Math.cos(Math.PI / 52)).toBeGreaterThan(DRIVE_FIT.noseRadius)
		expect(radii(adapter).outside).toBeLessThan(0.025 * Math.cos(Math.PI / 42))
		expect(radii(seal).inside * Math.cos(Math.PI / 52)).toBeGreaterThan(0.025)
		expect(radii(seal).outside).toBeLessThan(0.027 * Math.cos(Math.PI / 42))
		for (const g of [cad, shaft, adapter, seal]) g.dispose()
	})

	it('opens both cam bores and keeps the sleeves and shafts concentric', () => {
		const input = new T.BoxGeometry(0.018, 0.166, 0.174).translate(0.235, 0.318, 0)
		const plate = drillCamBores(input),
			sleeves = camSleeves()
		const material = new T.MeshBasicMaterial({ side: T.DoubleSide })
		const panel = new T.Mesh(plate, material),
			bushings = new T.Mesh(sleeves, material)
		const { segments, hole, axisY, axisZ, inside, outside } = CAM_SLEEVE
		const removed = 2 * 0.018 * 0.5 * segments * hole ** 2 * Math.sin((2 * Math.PI) / segments)
		expect(volume(input) - volume(plate)).toBeCloseTo(removed, 10)
		expect(inside * Math.cos(Math.PI / segments)).toBeGreaterThan(DRIVE_FIT.camRadius)
		expect(hole * Math.cos(Math.PI / segments)).toBeGreaterThan(outside)
		for (const side of [-1, 1]) {
			const ray = (dy: number) => new T.Raycaster(new T.Vector3(0.3, axisY + dy, side * axisZ), new T.Vector3(-1, 0, 0))
			expect(ray(0.0095).intersectObject(panel)).toHaveLength(0)
			expect(ray(0.01).intersectObject(panel).length).toBeGreaterThan(0)
			expect(ray(DRIVE_FIT.camRadius).intersectObject(bushings)).toHaveLength(0)
			expect(ray(0.0073).intersectObject(bushings).length).toBeGreaterThan(0)
		}
		for (const g of [input, plate, sleeves]) g.dispose()
		material.dispose()
	})

	it('scallops the liner outside the rotating crank envelope without moving the deck', () => {
		const source = new T.CylinderGeometry(0.0445, 0.0445, 0.202, 48, 1, true).translate(0, 0.159, 0)
		for (const single of [false, true]) {
			const visible = relievedLiner(source, single)
			for (const v of points(visible)) expect(Math.hypot(v.y, single ? v.x : v.z)).toBeGreaterThan(CRANK_ENVELOPE - 1e-6)
			expect(visible.boundingBox?.max.y).toBeCloseTo(0.26, 7)
			visible.dispose()
		}
		expect(Math.min(...points(source).map((v) => v.y))).toBeCloseTo(0.058, 7)
		source.dispose()
	})
})
