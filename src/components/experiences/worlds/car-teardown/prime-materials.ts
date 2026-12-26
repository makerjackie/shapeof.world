import * as T from 'three'

/**
 * Submit a complete group of programs before the first draw makes the driver
 * synchronize on individual uniforms. The hidden bore is intentionally included.
 *
 * In r183, compile() reads the plane count left by the most recent render
 * instead of looking at each mesh's local planes. The last transparent panel
 * usually leaves one active. Seed each variant with an empty, non-clearing
 * pass and restore the caller's settings. No pixels or shadow maps are drawn.
 */
export function primeMaterials(gl: T.WebGLRenderer, camera: T.Camera, stage: T.Scene, root: T.Object3D, includeHidden = true) {
	const groups = new Map<number, { planes: T.Plane[]; objects: T.Group }>()
	const regular = new Set<T.Material>()
	const repeated = new Set<T.Material>()
	const visit = (object: T.Object3D) => {
		if (!(object instanceof T.Mesh) || !object.layers.test(camera.layers)) return
		const seen = object instanceof T.InstancedMesh ? repeated : regular
		for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
			if (seen.has(material)) continue
			seen.add(material)
			const planes = material.clippingPlanes ?? []
			let part = groups.get(planes.length)
			if (!part) {
				part = { planes, objects: new T.Group() }
				groups.set(planes.length, part)
			}
			// Borrow the actual materials so the linked programs stay alive
			// exactly until their owners dispose them. Never reparent the car.
			if (object instanceof T.InstancedMesh) {
				const copy = new T.InstancedMesh(object.geometry, material, 0)
				copy.instanceColor = object.instanceColor
				part.objects.add(copy)
			} else part.objects.add(new T.Mesh(object.geometry, material))
		}
	}
	if (includeHidden) root.traverse(visit)
	else root.traverseVisible(visit)
	if (!groups.size) return false
	const empty = new T.Scene()
	const clear = gl.autoClear
	const update = gl.shadowMap.needsUpdate
	const previous = gl.clippingPlanes
	try {
		gl.autoClear = false
		gl.shadowMap.needsUpdate = false
		for (const { planes, objects } of groups.values()) {
			gl.clippingPlanes = planes
			gl.render(empty, camera)
			gl.compile(objects, camera, stage)
		}
	} finally {
		gl.clippingPlanes = previous
		gl.autoClear = clear
		gl.shadowMap.needsUpdate = update
	}
	return true
}
