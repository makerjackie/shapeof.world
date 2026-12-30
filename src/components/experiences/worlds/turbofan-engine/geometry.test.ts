import { DepthTexture, InstancedMesh, Mesh, MeshBasicMaterial, Points } from 'three'
import { describe, expect, it } from 'vitest'
import { DUCT, radius } from './airway'
import { buildEngine } from './engine'
import { lighting } from './light'
import { compressor } from './compressor'
import { burner } from './burner'
import { airfoil, cooledBlade } from './cooling'
import { throttle } from './throttle'
import { fanBands, shutter } from './shutter'
import { turnsPerExposure } from './exposure'
import { fanPoint } from './blades'
import { Finish } from './geometry'
import { DESIGN, FAN_RADIUS, ROWS } from './model'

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
	it('sweeps the real leading edge and the carbon body over the same exposure', () => {
		const spacing = (2 * Math.PI) / ROWS.fanBlades
		expect(turnsPerExposure * 24).toBeCloseTo(DESIGN.lowRpm / 60, 10)
		for (let j = 0; j <= 48; j++) {
			const s = j / 48,
				section = fanBands(s)
			const [x, y, z] = fanPoint(s, 0, 1)
			expect(section.x).toBeCloseTo(x, 10)
			expect(section.r * Math.cos(spacing * section.lead)).toBeCloseTo(y, 10)
			expect(section.r * Math.sin(spacing * section.lead)).toBeCloseTo(z, 10)
			expect(section.cap).toBeGreaterThan(0)
			expect(section.cap).toBeLessThan(section.face)
			expect(section.face).toBeLessThanOrEqual(section.solid)
			expect(section.solid).toBeLessThanOrEqual(1)
		}
		expect(fanBands(1).r).toBeCloseTo(FAN_RADIUS, 10)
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

describe('close-up assemblies', () => {
	const lights = lighting(new DepthTexture(1, 1))
	it('has finite geometry, unit normals and bounded indices at every detail level', () => {
		for (const model of [
			compressor(lights).group,
			burner(lights).group,
			cooledBlade(lights).group,
			throttle(lights).group,
			shutter(lights),
		]) {
			let triangles = 0
			model.traverse(o => {
				if (!(o instanceof Mesh || o instanceof Points)) return
				const g = o.geometry
				const n = g.getAttribute('position').count
				for (const name of Object.keys(g.attributes)) {
					const attr = g.getAttribute(name)
					expect(attr.array.every(Number.isFinite)).toBe(true)
					expect(attr.count).toBe(n)
				}
				const indices = g.index
				if (indices) {
					expect(indices.count % 3).toBe(0)
					expect(indices.array.every((id: number) => id < n)).toBe(true)
					triangles += (indices.count * (o instanceof InstancedMesh ? o.count : 1)) / 3
				}
				const normal = g.getAttribute('normal')
				if (normal) {
					let err = 0
					for (let i = 0; i < normal.count; i++)
						err = Math.max(err, Math.abs(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)) - 1))
					expect(err).toBeLessThan(0.00002)
				}
			})
			expect(triangles).toBeGreaterThan(0)
			expect(triangles).toBeLessThan(240000)
		}
	})
	it('closes both skins at the leading and trailing edges of the twisted foil', () => {
		for (let i = 0; i <= 30; i++) {
			const s = i / 30
			for (const u of [0, 1]) {
				const a = airfoil(s, u, -1),
					b = airfoil(s, u, 1)
				for (let j = 0; j < 3; j++) expect(a[j]).toBeCloseTo(b[j], 10)
			}
			expect(airfoil(s, 0.32, -1)[2]).toBeGreaterThan(airfoil(s, 0.32, 1)[2])
		}
	})
})
