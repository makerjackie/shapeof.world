import { describe, expect, it } from 'vitest'
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three'
import { indexParts, measureUnit } from './mesh-parts'
import { completeGlb, initialAssets, trackAssets, type AssetProgress } from './asset-config'

describe('cold links to selected parts', () => {
	it.each([0, 0.45, 1])('measures a crank before rendering with separation %s', (distance) => {
		const stand = new Group()
		const engine = new Group()
		const crank = new Group()
		const mesh = new Mesh(new BoxGeometry(0.588, 0.1, 0.1), new MeshStandardMaterial())
		crank.userData.teardownId = 'crankshaft'
		stand.add(engine)
		engine.add(crank)
		crank.add(mesh)
		const unit = indexParts(engine).get('crankshaft')!.units[0]
		const measured = new Vector3()
		// A URL can select the crank before Three has rendered the GLB even once.
		stand.position.y = 0.27 * distance
		engine.position.set(1.56, 0.305, 0)
		crank.rotation.x = Math.PI * 0.25
		crank.position.y = -0.225 * distance
		expect(measureUnit(unit, engine, measured, true)).toBeGreaterThan(0.588)
		expect(measured.x).toBeCloseTo(1.56, 8)
		expect(measured.y).toBeCloseTo(0.305 + 0.045 * distance, 8)
		expect(measured.z).toBeCloseTo(0, 8)
		// Reassembly and spin callbacks can write transforms after the previous render.
		stand.position.y = 0
		crank.position.y = 0
		measureUnit(unit, engine, measured, true)
		expect(measured.y).toBeCloseTo(0.305, 8)
		mesh.geometry.dispose()
		mesh.material.dispose()
	})
})

describe('independent asset loads', () => {
	it('rejects a truncated, corrupt or wrong-version GLB before starting the decoders', () => {
		const buffer = new ArrayBuffer(64)
		const header = new DataView(buffer)
		header.setUint32(0, 0x46546c67, true)
		header.setUint32(4, 2, true)
		header.setUint32(8, 64, true)
		expect(completeGlb(buffer)).toBe(true)
		expect(completeGlb(buffer.slice(0, 56))).toBe(false)
		expect(completeGlb(buffer.slice(0, 4))).toBe(false)
		header.setUint32(4, 1, true)
		expect(completeGlb(buffer)).toBe(false)
		header.setUint32(4, 2, true)
		header.setUint32(0, 0, true)
		expect(completeGlb(buffer)).toBe(false)
	})
	const event = (phase: AssetProgress['phase'], ready: boolean, error?: string) => ({ phase, loaded: 1, total: 2, ready, error })
	it('preserves a body error across environment chunks and engine completion', () => {
		const fail = trackAssets(initialAssets, event('body', false, 'coupe.glb: HTTP 503'))
		expect(trackAssets(fail, event('body', false))).toBe(fail)
		const end = trackAssets(fail, event('mechanisms', true))
		expect(end).toEqual({ body: 'failed', mechanisms: 'ready' })
	})
	it('keeps waiting for the engine even after the car and the lights arrive', () => {
		const start = trackAssets(initialAssets, event('mechanisms', false))
		const body = trackAssets(start, event('body', true))
		expect(body).toEqual({ body: 'ready', mechanisms: 'loading' })
		expect(trackAssets(body, event('mechanisms', true))).toEqual({ body: 'ready', mechanisms: 'ready' })
		expect(trackAssets(body, event('mechanisms', false, 'engine.glb: HTTP 503'))).toEqual({ body: 'ready', mechanisms: 'failed' })
	})
	it('never drops a failed engine request when the body finishes later', () => {
		const fail = trackAssets(initialAssets, event('mechanisms', false, 'engine.glb'))
		expect(trackAssets(fail, event('body', true))).toEqual({ body: 'ready', mechanisms: 'failed' })
	})
})
