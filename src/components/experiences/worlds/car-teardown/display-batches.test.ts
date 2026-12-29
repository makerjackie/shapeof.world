import { describe, expect, it } from 'vitest'
import * as T from 'three'
import { displayBatches } from './display-batches'
import { carryForce, REACH } from './force'

function parts(carry = false) {
	const scene = new T.Scene(), block = new T.Group(), g = new T.BoxGeometry()
	const pair = [0, 1].map(i => {
		const m = new T.MeshStandardMaterial({ metalness: carry ? 0.7 : i, roughness: carry ? 0.6 : 1 - i })
		if (carry) carryForce(m, { base: REACH.rod }).value = i
		const part = new T.Mesh(g, m)
		part.position.x = i
		return part
	})
	scene.add(block)
	block.add(...pair)
	block.scale.z = -1
	scene.updateMatrixWorld()
	const display = displayBatches(scene, block)
	const batch = scene.children.find((obj): obj is T.BatchedMesh => obj instanceof T.BatchedMesh)!
	return { scene, pair, block, display, batch, g }
}

describe('multi-draw on the wide car shots', () => {
	it('preserves each surface finish and the world transform of a mirrored part on each frame', () => {
		const { pair, display, batch, g } = parts()
		for (const x of [1, 2]) {
			pair[1].position.x = x
			display.draw(() => {
				const uv = batch.geometry.attributes.uv
				expect([uv.getX(0), uv.getY(0)]).toEqual([0, 1])
				expect([uv.getX(uv.count - 1), uv.getY(uv.count - 1)]).toEqual([1, 0])
				const local = new T.Matrix4()
				batch.getMatrixAt(1, local)
				expect(local.premultiply(batch.matrixWorld).equals(pair[1].matrixWorld)).toBe(true)
			})
		}
		expect(g.attributes.uv.count).toBe(24)
		display.dispose()
		expect(batch.parent).toBeNull()
	})

	it('keeps a separate load on every rod as the next cylinder fires', () => {
		const { pair, display, batch } = parts(true)
		for (const fired of [1, 0, 1]) {
			pair.forEach((p, i) => { p.material.userData.forceLoad.value = Number(i === fired) })
			display.draw(() => {
				for (const i of [0, 1]) {
					const tint = new T.Vector4()
					batch.getColorAt(i, tint)
					expect(tint.w).toBe(Number(i === fired))
				}
			})
		}
		display.dispose()
	})

	it('defers to the inspector and always restores hit targets, even after an interrupted render', () => {
		const { scene, pair, display, batch } = parts()
		pair[0].material = new T.MeshStandardMaterial({ emissive: '#ff2233' })
		expect(() => display.draw(() => {
			expect(batch.getVisibleAt(0)).toBe(false)
			expect(pair[0].layers.mask).toBe(1)
			expect(pair[1].layers.mask).toBe(0)
			throw Error('context lost')
		})).toThrow('context lost')
		expect(pair[1].layers.mask).toBe(1)
		expect(scene.matrixWorldAutoUpdate).toBe(true)
		expect(batch.visible).toBe(false)
		display.dispose()
	})
})
