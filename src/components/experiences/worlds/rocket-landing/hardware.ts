import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

export function plate(x: number, y: number, z: number, radius = 0.025) {
	return mergeVertices(new RoundedBoxGeometry(x, y, z, 1, Math.min(radius, Math.min(x, y, z) * 0.32)))
}

/** Bake only rigid attachments in their parent's coordinates. Articulated parts
 * and individually lit engine liners retain their own transforms and materials. */
export function batchHardware(group: T.Group, moving: Set<T.Object3D>, keep: (geometry: T.BufferGeometry) => void) {
	const byFinish = new Map<string, T.Mesh[]>()
	group.updateMatrixWorld(true)
	function collect(item: T.Object3D) {
		if (moving.has(item)) return
		if (item instanceof T.Mesh && !Array.isArray(item.material)) {
			const key = item.material.uuid + Object.keys(item.geometry.attributes).sort().join()
			const list = byFinish.get(key) ?? []
			list.push(item)
			byFinish.set(key, list)
		}
		item.children.forEach(collect)
	}
	collect(group)
	for (const list of byFinish.values()) {
		if (list.length < 2) continue
		const parts = list.map((m) => {
			const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()
			m.removeFromParent()
			return g.applyMatrix4(m.matrixWorld)
		})
		const combined = mergeGeometries(parts)
		keep(combined)
		const mesh = new T.Mesh(combined, list[0].material)
		mesh.castShadow = list.some((m) => m.castShadow)
		mesh.receiveShadow = list.some((m) => m.receiveShadow)
		group.add(mesh)
		parts.forEach((g) => g.dispose())
	}
}
