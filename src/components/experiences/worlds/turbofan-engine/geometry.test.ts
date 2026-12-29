import { InstancedMesh, Mesh, MeshBasicMaterial } from 'three'
import { describe, expect, it } from 'vitest'
import { DUCT, radius } from './airway'
import { buildEngine } from './engine'
import { Finish } from './geometry'
import { FAN_RADIUS, ROWS } from './model'

describe('procedural cutaway', () => {
	const skin = new MeshBasicMaterial()
	const { engine, fan, low, high } = buildEngine(skin, skin)
	it('fits the swept blades inside the intake and reaches the reference tip diameter', () => {
		const rotor = fan.children.find(
			o => o instanceof InstancedMesh && o.geometry.getAttribute('props').getY(0) === Finish.carbon,
		)
		if (!(rotor instanceof InstancedMesh)) throw Error('missing fan')
		expect(rotor.count).toBe(22)
		const positions = rotor.geometry.getAttribute('position')
		let gap = Infinity,
			tip = 0
		for (let i = 0; i < positions.count; i++) {
			const r = Math.hypot(positions.getY(i), positions.getZ(i))
			tip = Math.max(tip, r)
			gap = Math.min(gap, radius(DUCT, positions.getX(i)) - r)
		}
		expect(tip).toBeCloseTo(FAN_RADIUS, 6)
		expect(gap).toBeGreaterThan(0)
	})
	it('attaches the turbine and compressor rows to the correct shafts', () => {
		const count = (group: typeof high, kind: number) =>
			group.children.filter(o => o instanceof InstancedMesh && o.geometry.getAttribute('props').getY(0) === kind).length
		expect(count(low, Finish.compressor)).toBe(ROWS.booster)
		expect(count(low, Finish.turbine)).toBe(ROWS.low)
		expect(count(high, Finish.compressor)).toBe(ROWS.compressor)
		expect(count(high, Finish.hotBlade)).toBe(ROWS.high)
	})
	it('builds complete, finite vertex attributes and valid triangles', () => {
		engine.traverse(o => {
			if (!(o instanceof Mesh)) return
			const g = o.geometry,
				n = g.getAttribute('position').count
			for (const key of ['position', 'normal', 'paint', 'props', 'uv']) {
				const attribute = g.getAttribute(key)
				expect(attribute.count).toBe(n)
				expect(attribute.array.every(Number.isFinite)).toBe(true)
			}
			expect(g.index?.count % 3).toBe(0)
			expect(g.index?.array.every((i: number) => i < n)).toBe(true)
		})
	})
})
