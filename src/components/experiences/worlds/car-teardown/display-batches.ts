import * as T from 'three'
import { carryForce, forceReach } from './force'

type Part = T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
const scratch = new T.Matrix4()
const mirror = new T.Matrix4().makeScale(1, 1, -1)
const tint = new T.Vector4()

/** Pack like finishes together for the wide shots. Only the GPU representation
 * changes. All joints, selection targets and part anchors remain independent. */
function groupFor(part: Part) {
	const { geometry: g, material: m } = part
	if (part.layers.mask !== 1 || part.customDepthMaterial || part.morphTargetInfluences || g.drawRange.count !== Infinity ||
		m.transparent || m.wireframe || m.flatShading || !g.attributes.normal || !m.visible) return
	const reach = forceReach.get(m)
	if (!reach && m.onBeforeCompile !== T.Material.prototype.onBeforeCompile) return
	// Textured, clipped and clear-coated pieces may only share their original material.
	const exact = m.type !== 'MeshStandardMaterial' || m.map || m.normalMap || m.roughnessMap || m.metalnessMap ||
		m.aoMap || m.envMap || m.clippingPlanes?.length || m.emissive.getHex() || m.polygonOffset
	if (exact && reach) return
	const finish = exact ? m.uuid : [m.side, m.envMapIntensity, m.vertexColors, reach, reach && [m.metalness, m.roughness]]
	const attrs = Object.keys(g.attributes).filter((a) => exact || a === 'position' || a === 'normal' || (a === 'color' && m.vertexColors))
	const layout = attrs.sort().map((key) => {
		const a = g.attributes[key]
		return [key, a.itemSize, a.normalized, a.array.constructor.name]
	})
	const flip = part.matrixWorld.determinant() < 0
	const key = JSON.stringify([finish, !!g.index, layout, flip, part.castShadow, part.receiveShadow, part.renderOrder])
	return { key, attrs, flip, exact: !!exact }
}

type Group = NonNullable<ReturnType<typeof groupFor>> & { parts: Part[] }

function build(scene: T.Scene, { parts, flip, attrs, exact }: Group, parked: boolean) {
	const first = parts[0]
	const original = first.material
	const material = exact ? original : original.clone()
	const reach = forceReach.get(original)
	if (!exact) {
		material.color.set(0xffffff)
		if (reach) carryForce(material, reach)
		else material.onBeforeCompile = (shader) => {
			const varying = 'varying vec2 surfaceMR;\n'
			shader.vertexShader = varying + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nsurfaceMR = uv;')
			shader.fragmentShader = varying + shader.fragmentShader
				.replace('#include <metalnessmap_fragment>', 'float metalnessFactor = surfaceMR.x;')
				.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = surfaceMR.y;')
		}
	}
	let vertices = 0, indices = 0
	// The untextured parts store their original finish in the unused UV channel.
	const bake = !exact && !reach
	const shape = (part: Part) => bake ? [part.geometry.id, part.material.metalness, part.material.roughness].join('/') : part.geometry.id
	const views = new Map<string | number, { geometry: T.BufferGeometry; id: number }>()
	for (const part of parts) {
		const key = shape(part)
		if (views.has(key)) continue
		const g = part.geometry
		const view = new T.BufferGeometry().setIndex(g.index)
		for (const a of attrs) view.setAttribute(a, g.attributes[a])
		if (bake) {
			const mr = new T.Float32BufferAttribute(new Float32Array(2 * g.attributes.position.count), 2)
			for (let i = 0; i < mr.count; i++) mr.setXY(i, part.material.metalness, part.material.roughness)
			view.setAttribute('uv', mr)
		}
		vertices += g.attributes.position.count
		indices += g.index?.count ?? 0
		views.set(key, { geometry: view, id: -1 })
	}
	const batch = new T.BatchedMesh(parts.length, vertices, indices, material)
	batch.frustumCulled = false // Three tests each instance against the current camera instead.
	batch.sortObjects = false
	batch.castShadow = first.castShadow
	batch.receiveShadow = first.receiveShadow
	batch.renderOrder = first.renderOrder
	batch.visible = false
	if (flip) batch.scale.z = -1
	for (const shape of views.values()) shape.id = batch.addGeometry(shape.geometry)
	const entries = parts.map((part) => ({
		part, original: part.material, geometry: part.geometry, id: batch.addInstance(views.get(shape(part))!.id),
	}))
	// Allocate the colour texture even if every instance is still inside
	// the closed car. Otherwise the first visible frame relinks the shader.
	if (parked && !exact) batch.setColorAt(0, tint.set(1, 1, 1, 1))
	scene.add(batch)
	return {
		begin() {
			batch.visible = true
			for (const { part, original, geometry, id } of entries) {
				// The part inspector replaces a material on hover. Let the original
				// draw its highlight. Never pick up a detached or hidden assembly.
				let parent: T.Object3D | null = part
				while (parent && parent.visible && parent !== scene) parent = parent.parent
				const active = parent === scene && part.material === original && part.geometry === geometry && original.visible
				batch.setVisibleAt(id, active)
				if (!active) continue
				part.layers.mask = 0
				batch.setMatrixAt(id, flip ? scratch.multiplyMatrices(mirror, part.matrixWorld) : part.matrixWorld)
				if (!exact) {
					const { r, g, b } = original.color
					batch.setColorAt(id, tint.set(r, g, b, original.userData.forceLoad?.value ?? 1))
				}
			}
		},
		end() {
			batch.visible = false
			for (const { part } of entries) part.layers.mask = 1
		},
		dispose() {
			scene.remove(batch)
			batch.dispose()
			if (!exact) material.dispose()
		},
	}
}

export function displayBatches(scene: T.Scene, root: T.Object3D, parked = false) {
	const groups = new Map<string, Group>()
	const collect = (node: T.Object3D) => {
		if (!(node instanceof T.Mesh) || node instanceof T.InstancedMesh || node instanceof T.SkinnedMesh ||
			!(node.material instanceof T.MeshStandardMaterial)) return
		const spec = groupFor(node)
		if (!spec) return
		const group = groups.get(spec.key) ?? { ...spec, parts: [] }
		group.parts.push(node)
		groups.set(spec.key, group)
	}
	// The overview has one rigid set of fixtures across the full slider
	// range. Build their buffers once. begin() checks every parent per draw.
	if (parked) root.traverse(collect)
	else root.traverseVisible(collect)
	const batches = [...groups.values()].filter(g => g.parts.length > 1).map(g => build(scene, g, parked))
	return {
		draw(render: () => void) {
			const auto = scene.matrixWorldAutoUpdate
			if (auto) scene.updateMatrixWorld()
			scene.matrixWorldAutoUpdate = false
			try {
				for (const b of batches) b.begin()
				render()
			} finally {
				for (const b of batches) b.end()
				scene.matrixWorldAutoUpdate = auto
			}
		},
		dispose() { for (const b of batches) b.dispose() },
	}
}
