import { MeshoptSimplifier } from 'meshoptimizer/simplifier'
import * as T from 'three'

// The floor blur spans centimetres. Save the silhouettes of the castings,
// tyres and panels once. Engraving and small shaft details stay in the model.
let available = false
const simplifierReady = MeshoptSimplifier.supported
	? MeshoptSimplifier.ready.then(() => { available = true }, () => { /* Keep the original silhouette. */ })
	: null
const cache = new WeakMap<T.BufferGeometry, Float32Array>()
const empty = new Float32Array()

function outline(g: T.BufferGeometry) {
	const saved = cache.get(g)
	if (saved) return saved
	const p = g.getAttribute('position')
	const count = g.index?.count ?? p?.count ?? 0
	if (!count || count % 3) return empty
	if (!g.boundingSphere) g.computeBoundingSphere()
	if (g.boundingSphere!.radius < 0.012) return empty
	const xyz = new Float32Array(3 * p.count)
	for (let i = 0; i < p.count; i++) {
		xyz[3 * i] = p.getX(i)
		xyz[3 * i + 1] = p.getY(i)
		xyz[3 * i + 2] = p.getZ(i)
	}
	let index: Uint32Array = new Uint32Array(count)
	if (g.index) index.set(g.index.array)
	else for (let i = 0; i < count; i++) index[i] = i
	if (count > 108 && available) {
		const target = 3 * Math.max(12, Math.floor(count / 96))
		const [simpler] = MeshoptSimplifier.simplifySloppy(index, xyz, 3, null, target, 0.24)
		if (simpler.length) index = simpler
	}
	const data = new Float32Array(3 * index.length)
	for (let i = 0; i < index.length; i++) {
		const at = index[i] * 3
		data[i * 3] = xyz[at]
		data[i * 3 + 1] = xyz[at + 1]
		data[i * 3 + 2] = xyz[at + 2]
	}
	if (available || !simplifierReady) cache.set(g, data)
	return data
}

/** The bank and gearbox come out together. Cache their reduced shadow
 * shapes in small slices while the visitor is still looking at the paint. */
export function prepareOutlines(root: T.Object3D) {
	if (!simplifierReady) return
	const pending = new Set<T.BufferGeometry>()
	root.traverse((node) => {
		if (node instanceof T.Mesh && !cache.has(node.geometry)) pending.add(node.geometry)
	})
	const shapes = Array.from(pending)
	let next = 0
	const work = () => {
		const until = performance.now() + 3
		while (next < shapes.length && performance.now() < until) outline(shapes[next++])
		if (next < shapes.length) frame = requestAnimationFrame(work)
	}
	let frame = 0, cancelled = false
	void simplifierReady.then(() => {
		if (!cancelled && available && shapes.length) frame = requestAnimationFrame(work)
	})
	return () => {
		cancelled = true
		cancelAnimationFrame(frame)
	}
}

/** One dynamic buffer for contact only and one for surfaces that also shade
 * neighbouring objects. Both live exclusively on the studio camera's layer. */
function projection(material: T.Material, casts: boolean) {
	const mesh = new T.Mesh(new T.BufferGeometry(), material)
	mesh.layers.set(3)
	mesh.frustumCulled = false
	mesh.matrixWorldAutoUpdate = false
	mesh.castShadow = casts
	let at = 0
	const make = (length: number) => {
		const attr = new T.BufferAttribute(new Float32Array(length), 3).setUsage(T.DynamicDrawUsage)
		mesh.geometry.setAttribute('position', attr)
		return attr
	}
	let position = make(9 * 18000)
	const point = new T.Vector3()
	return {
		mesh,
		append(data: Float32Array, matrix: T.Matrix4) {
			if (at + data.length > position.array.length) {
				const prev = position
				mesh.geometry.dispose()
				position = make(Math.max(at + data.length, 2 * prev.array.length))
				position.array.set(prev.array)
			}
			const flip = matrix.determinant() < 0
			for (let i = 0; i < data.length; i += 3) {
				const source = flip ? i + 6 - 2 * (i % 9) : i
				point.fromArray(data, source).applyMatrix4(matrix).toArray(position.array, at)
				at += 3
			}
		},
		flush() {
			mesh.visible = at > 0
			mesh.geometry.setDrawRange(0, at / 3)
			position.clearUpdateRanges()
			position.addUpdateRange(0, at)
			position.needsUpdate = true
			at = 0
		},
	}
}

export function shadowOutline(material: T.Material) {
	const solid = projection(material, true), soft = projection(material, false)
	const instance = new T.Matrix4()
	return {
		solid: solid.mesh,
		soft: soft.mesh,
		update(scene: T.Scene) {
			scene.updateMatrixWorld()
			scene.traverseVisible((node) => {
				if (!(node instanceof T.Mesh) || !node.layers.isEnabled(0) || node instanceof T.BatchedMesh) return
				const data = outline(node.geometry)
				if (!data.length) return
				const target = node.castShadow ? solid : soft
				if (node instanceof T.InstancedMesh) {
					for (let i = 0; i < node.count; i++) {
						node.getMatrixAt(i, instance)
						target.append(data, instance.premultiply(node.matrixWorld))
					}
				} else target.append(data, node.matrixWorld)
			})
			solid.flush()
			soft.flush()
		},
		dispose() {
			solid.mesh.geometry.dispose()
			soft.mesh.geometry.dispose()
		},
	}
}
