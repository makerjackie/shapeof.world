import {Box3, InstancedMesh, Matrix4, MeshStandardMaterial, Vector3} from 'three'
import {describe, expect, it} from 'vitest'
import {CAR} from './model'
import {createShell} from './shell'
import {belt, cap, capTop, deck, JOIN, POS, quarter, width} from './shellSections'
import {createWheels} from './wheels'

describe('Coachwork datum and articulation', () => {
	it('joins the glass, shoulder and closing panels on the same section curves', () => {
		let maxGap = 0
		for (const s of POS) {
			const x = s * JOIN, beam = width(x,belt(x))
			for (let i = 0; i <= 80; i++) {
				const t = i/80, q = (2*t-1)*JOIN
				const rail = new Vector3(...deck(q,s))
				maxGap = Math.max(maxGap,rail.distanceTo(new Vector3(...quarter(q,1,s))))
				for (const p of [deck(x,t),quarter(x,t,1)]) {
					const a = Math.asin(p[2]/beam)
					const edge = new Vector3(...cap(s,a,capTop(s,a)))
					maxGap = Math.max(maxGap,edge.distanceTo(new Vector3(...p)))
				}
			}
		}
		expect(maxGap).toBeLessThan(1e-6)
	})

	it('keeps the rear screen on the liftgate and returns both hinged panels to their stops', () => {
		const shell = createShell()
		const box = new Box3().setFromObject(shell.root,true)
		expect(box.max.x-box.min.x).toBeCloseTo(CAR.length,2)
		expect(2*width(1.49,.734)).toBeCloseTo(CAR.width,2) // excludes mirrors
		expect(box.max.y).toBeCloseTo(CAR.height,2)
		const lid = shell.root.getObjectByName('liftgate')!
		const glass = shell.root.getObjectByName('rear screen')!
		const flap = shell.root.getObjectByName('charge door')!
		const socket = shell.root.getObjectByName('charge inlet')!
		expect(socket.visible).toBe(false)
		shell.update(0,1,1)
		expect(socket.visible).toBe(true)
		expect(Math.abs(flap.rotation.y)).toBeGreaterThan(Math.PI/2)
		expect(glass.position.equals(lid.position)).toBe(true)
		expect(glass.rotation.z).toEqual(lid.rotation.z)
		expect(new Box3().setFromObject(lid,true).min.y).toBeGreaterThan(1.4)
		shell.update(0,0,0)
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
		let r0=Infinity, r1=0
		for (let i=0;i<positions.count;i++) {
			const r = Math.hypot(positions.getX(i),positions.getY(i))
			r0 = Math.min(r0,r)
			r1 = Math.max(r1,r)
		}
		expect(r0).toBeCloseTo(.102,5)
		expect(r1).toBeCloseTo(.185,5)
		const relief = part('countersinks and threads')
		const faces = material('rotors')
		const finish = ['hubs','calipers','pads'].map(name=>material(name))
		const original = finish.map(m=>[m.color.getHex(),m.emissive.getHex()])
		expect(relief.visible).toBe(false)
		wheels.update(.84,.6,1,1,23)
		const cold = faces.emissive.clone()
		wheels.update(.84,.6,1,1,73)
		expect(faces.emissive.r).toBeGreaterThan(cold.r)
		expect(faces.emissive.b).toBeLessThan(cold.b)
		expect(finish.map(m=>[m.color.getHex(),m.emissive.getHex()])).toEqual(original)
		expect(relief.visible).toBe(true)
		const m = new Matrix4()
		rotor.getMatrixAt(0,m)
		relief.updateMatrix()
		expect(m.elements.every((x,i)=>Math.abs(x-relief.matrix.elements[i])<1e-6)).toBe(true)
		expect(part('retainer and fasteners').rotation.z).toBe(0)
		wheels.update(0,0,0)
		expect(faces.emissive.getHex()).toBe(0)
		expect(relief.visible).toBe(false)
	})

	it('rotates disks with the wheels, keeps calipers still and separates the four wheel faces outwards', () => {
		const wheels = createWheels()
		const matrix = (name: string, i: number) => {
			const mesh = wheels.root.getObjectByName(name) as InstancedMesh
			const m = new Matrix4()
			mesh.getMatrixAt(i,m)
			return m
		}
		const centre = (m: Matrix4) => new Vector3().setFromMatrixPosition(m)
		const x = new Vector3(1,0,0), axis = new Vector3(0,0,1)
		for (let i = 0; i < 4; i++) {
			wheels.update(0,0,0)
			const wheel = matrix('tread',i), clamp = matrix('calipers',i), pad = centre(matrix('pads',i))
			const p = centre(wheel)
			expect(p.y).toBeCloseTo(CAR.radius)
			expect(p.x).toBeCloseTo(i<2 ? -CAR.wheelbase/2 : CAR.wheelbase/2)
			const expected = x.clone().transformDirection(wheel).applyAxisAngle(axis,Math.PI/2)
			wheels.update(Math.PI/2,1,0)
			expect(matrix('calipers',i).equals(clamp)).toBe(true)
			expect(centre(matrix('pads',i)).distanceTo(pad)).toBeCloseTo(.001,5)
			for (const part of ['tread','rotors','milled edges']) {
				expect(x.clone().transformDirection(matrix(part,i)).distanceTo(expected)).toBeLessThan(1e-5)
			}
			wheels.update(0,0,1)
			const travel = centre(matrix('tread',i)).sub(p)
			expect(travel.z).toBeCloseTo(.45*Math.sign(p.z))
			expect(travel.x).toBe(0)
			expect(travel.y).toBe(0)
		}
	})
})
