import { Box3, BufferGeometry, Float32BufferAttribute, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { CAR } from './model'
import { createShell } from './shell'
import { sectionProfile, centreCuts } from './section-profile'
import { shellFixture } from './tools/shell-fixture'
import { halfRanges } from './sedan'
import { sedanBytes, sedanURL } from './asset-config'
import { createWheels } from './wheels'

describe('Coachwork datum and articulation', () => {
	it('uses a single compressed body, with continuous section curves from nose to tail', () => {
		expect(sedanURL).toMatch(/\/sedan\.glb$/)
		expect(sedanBytes).toBeGreaterThan(0)
		expect(sedanBytes).toBeLessThanOrEqual(3_000_000)
		const gap = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1])
		const [hood, windscreen, roof, back, deck, nose, tail] = sectionProfile
		for (const [a, b] of [
			[nose, hood],
			[hood, windscreen],
			[windscreen, roof],
			[roof, back],
			[back, deck],
		]) {
			expect(gap(a.at(-1)!, b[0])).toBeLessThan(0.0001)
		}
		expect(gap(deck.at(-1)!, tail.at(-1)!)).toBeLessThan(0.0001)
		expect(centreCuts.filter(([type]) => type === 'pad')).toHaveLength(5)
	})

	it('omits only the hidden triangles and restores both sides of a cut', () => {
		const model = shellFixture()
		const g = new BufferGeometry()
		const points = [-1, -1, -1, -1, 1, 1, 1, 1, 1, 0, 1, 1]
		g.setAttribute(
			'position',
			new Float32BufferAttribute(
				points.flatMap((z, i) => [i, 0, z]),
				3,
			),
		)
		g.setIndex(Array.from({ length: 40 }, () => points.map((_, i) => i)).flat())
		model.Room.add(new Mesh(g))
		const clip = halfRanges(model)
		for (const side of [1, -1, 0]) {
			clip(side)
			const { start, count } = g.drawRange
			const indices = g.index!.array.slice(start, start + count)
			expect(indices.length).toBe((side ? 9 : 12) * 40)
			for (let i = 0; i < points.length; i += 3) {
				const visible = !side || points.slice(i, i + 3).some((z) => z * side <= 0)
				expect(indices.filter((n) => n === i)).toHaveLength(visible ? 40 : 0)
			}
		}
	})

	it('never drops a triangle crossing the moving cut, including on a reverse seek', () => {
		const model = shellFixture()
		const g = new BufferGeometry()
		const depths = [-1.04, -.86, -.81, -.57, -.42, -.001, 0, .001, .35, .51, .61, .78, .82, 1.04]
		const faces = depths.flatMap((a) => depths.map((b) => [a, (a + b) * .5, b]))
		g.setAttribute('position', new Float32BufferAttribute(faces.flat().flatMap((z, i) => [i, 0, z]), 3))
		g.setIndex(Array.from({length: faces.length * 3}, (_, i) => i))
		model.Body.add(new Mesh(g))
		const cut = halfRanges(model)
		for (const side of [1, -1]) {
			for (const z of [1.24, .92, .71, .25, .001, 0, -.04, .52, 1.24]) {
				cut(side, z)
				const {start, count} = g.drawRange
				const indices = new Set(g.index!.array.slice(start, start + count))
				const needed = faces.filter((face) => face.some((d) => d * side <= z))
				for (const [i, face] of faces.entries()) {
					if (face.some((d) => d * side <= z)) expect(indices.has(i * 3)).toBe(true)
				}
				if (z > .1 && z < .93) expect(indices.size).toBeLessThan(faces.length * 3)
				if (z >= 1) expect(indices.size).toBe(needed.length * 3)
			}
		}
	})

	it('keeps the rear screen on the liftgate and returns both hinged panels to their stops', () => {
		const model = shellFixture()
		const shell = createShell(model)
		const lamps = (model.Gate as Mesh).material as MeshStandardMaterial
		const brakeOff = lamps.emissiveIntensity
		const box = new Box3().setFromObject(shell.root, true)
		expect(box.max.x - box.min.x).toBeCloseTo(CAR.length, 2)
		expect(box.max.z - box.min.z).toBeCloseTo(CAR.width, 2) // excludes mirrors
		expect(box.max.y).toBeCloseTo(CAR.height, 2)
		const lid = shell.root.getObjectByName('liftgate')!
		const glass = shell.root.getObjectByName('rear screen')!
		const flap = shell.root.getObjectByName('charge door')!
		const socket = shell.root.getObjectByName('charge inlet')!
		expect(socket.visible).toBe(false)
		shell.update(1, 1, 1)
		expect(lamps.emissiveIntensity).toBeGreaterThan(brakeOff)
		expect(socket.visible).toBe(true)
		expect(Math.abs(flap.rotation.y)).toBeGreaterThan(Math.PI / 2)
		expect(glass.position.equals(lid.position)).toBe(true)
		expect(glass.rotation.z).toEqual(lid.rotation.z)
		expect(new Box3().setFromObject(lid, true).min.y).toBeGreaterThan(1.4)
		shell.update(0, 0, 0)
		expect(lamps.emissiveIntensity).toBe(brakeOff)
		expect(lid.rotation.z).toBe(0)
		expect(flap.rotation.y).toBeCloseTo(0)
		expect(socket.visible).toBe(false)
	})

	it('isolates the thermal overlay to the two swept faces and moves their countersinks with the disk', () => {
		const wheels = createWheels()
		const part = (name: string) => wheels.root.getObjectByName(name)!
		const rotor = part('rotors') as InstancedMesh
		const material = (name: string) => (part(name) as InstancedMesh).material as MeshStandardMaterial
		const positions = rotor.geometry.getAttribute('position')
		let r0 = Infinity,
			r1 = 0
		for (let i = 0; i < positions.count; i++) {
			const r = Math.hypot(positions.getX(i), positions.getY(i))
			r0 = Math.min(r0, r)
			r1 = Math.max(r1, r)
		}
		expect(r0).toBeCloseTo(0.102, 5)
		expect(r1).toBeCloseTo(0.185, 5)
		const relief = part('countersinks and threads')
		const faces = material('rotors')
		const finish = ['hubs', 'calipers', 'pads'].map((name) => material(name))
		const original = finish.map((m) => [m.color.getHex(), m.emissive.getHex()])
		expect(relief.visible).toBe(false)
		wheels.update(0.84, 0.6, 1, 1, 23)
		const cold = faces.emissive.clone()
		wheels.update(0.84, 0.6, 1, 1, 73)
		expect(faces.emissive.r).toBeGreaterThan(cold.r)
		expect(faces.emissive.b).toBeLessThan(cold.b)
		expect(finish.map((m) => [m.color.getHex(), m.emissive.getHex()])).toEqual(original)
		expect(relief.visible).toBe(true)
		const m = new Matrix4()
		rotor.getMatrixAt(0, m)
		relief.updateMatrix()
		expect(m.elements.every((x, i) => Math.abs(x - relief.matrix.elements[i]) < 1e-6)).toBe(true)
		expect(part('retainer and fasteners').rotation.z).toBe(0)
		wheels.update(0, 0, 0)
		expect(faces.emissive.getHex()).toBe(0)
		expect(relief.visible).toBe(false)
	})

	it('rotates disks with the wheels, keeps calipers still and separates the four wheel faces outwards', () => {
		const wheels = createWheels()
		const matrix = (name: string, i: number) => {
			const mesh = wheels.root.getObjectByName(name) as InstancedMesh
			const m = new Matrix4()
			mesh.getMatrixAt(i, m)
			return m
		}
		const centre = (m: Matrix4) => new Vector3().setFromMatrixPosition(m)
		const x = new Vector3(1, 0, 0),
			axis = new Vector3(0, 0, 1)
		for (let i = 0; i < 4; i++) {
			wheels.update(0, 0, 0)
			const wheel = matrix('tread', i),
				clamp = matrix('calipers', i),
				pad = centre(matrix('pads', i))
			const p = centre(wheel)
			expect(p.y).toBeCloseTo(CAR.radius)
			expect(p.x).toBeCloseTo(i < 2 ? -CAR.wheelbase / 2 : CAR.wheelbase / 2)
			const expected = x
				.clone()
				.transformDirection(wheel)
				.applyAxisAngle(axis, Math.PI / 2)
			wheels.update(Math.PI / 2, 1, 0)
			expect(matrix('calipers', i).equals(clamp)).toBe(true)
			expect(centre(matrix('pads', i)).distanceTo(pad)).toBeCloseTo(0.001, 5)
			for (const part of ['tread', 'rotors', 'milled edges']) {
				expect(x.clone().transformDirection(matrix(part, i)).distanceTo(expected)).toBeLessThan(1e-5)
			}
			wheels.update(0, 0, 1)
			const travel = centre(matrix('tread', i)).sub(p)
			expect(travel.z).toBeCloseTo(0.45 * Math.sign(p.z))
			expect(travel.x).toBe(0)
			expect(travel.y).toBe(0)
		}
	})
})
