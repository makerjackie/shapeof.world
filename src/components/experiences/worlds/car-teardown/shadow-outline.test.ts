import { describe, expect, it } from 'vitest'
import * as T from 'three'
import { MeshoptSimplifier } from 'meshoptimizer/simplifier'
import { shadowOutline } from './shadow-outline'
import { floatingCaliperBody } from './brake-geometry'

describe('shadows in the wide shots', () => {
	it('transforms instances individually, preserves winding and hides dismantled parts', () => {
		const stage = new T.Scene(), material = new T.MeshDepthMaterial(), project = shadowOutline(material)
		const g = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([0, 0, 0, 2, 0, 0, 0, 1, 0], 3))
		const pair = new T.InstancedMesh(g, material, 2)
		pair.castShadow = true
		pair.setMatrixAt(0, new T.Matrix4().makeTranslation(2, 0, 0))
		pair.setMatrixAt(1, new T.Matrix4().makeScale(-1, 1, 1))
		pair.position.set(-1, 0, 3)
		const contact = new T.Mesh(g, material)
		stage.add(pair, contact, project.solid, project.soft)
		project.update(stage)
		const pos = project.solid.geometry.getAttribute('position')
		expect(Array.from(pos.array.slice(0, 18))).toEqual([1, 0, 3, 3, 0, 3, 1, 1, 3, -1, 1, 3, -3, 0, 3, -1, 0, 3])
		expect(project.solid.geometry.drawRange.count).toBe(6)
		expect(project.soft.geometry.drawRange.count).toBe(3)
		expect(project.solid.layers.isEnabled(0)).toBe(false)
		expect(project.solid.layers.isEnabled(3)).toBe(true)
		pair.visible = false
		contact.layers.set(2)
		project.update(stage)
		expect(project.solid.visible).toBe(false)
		expect(project.soft.visible).toBe(false)
		project.dispose()
		g.dispose()
		pair.dispose()
		material.dispose()
	})

	it.each([true, false])('preserves both sides of the caliper and drops fine detail only at distance (front=%s)', async front => {
		await MeshoptSimplifier.ready
		const near = floatingCaliperBody(front), far = floatingCaliperBody(front, true)
		near.computeBoundingBox()
		far.computeBoundingBox()
		expect(far.boundingBox!.min.distanceTo(near.boundingBox!.min)).toBeLessThan(0.002)
		expect(far.boundingBox!.max.distanceTo(near.boundingBox!.max)).toBeLessThan(0.002)
		expect(far.getAttribute('position').count).toBeLessThan(near.getAttribute('position').count / 4)
		const stage = new T.Scene(), material = new T.MeshDepthMaterial(), project = shadowOutline(material)
		const mesh = new T.Mesh(far, material)
		mesh.castShadow = true
		stage.add(mesh)
		project.update(stage)
		expect(project.solid.geometry.drawRange.count).toBeGreaterThan(0)
		expect(project.solid.geometry.drawRange.count).toBeLessThan(far.getAttribute('position').count / 4)
		project.dispose()
		far.dispose()
		near.dispose()
		material.dispose()
	})
})
