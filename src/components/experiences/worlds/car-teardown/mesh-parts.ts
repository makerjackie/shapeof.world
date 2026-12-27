import { partHit, type PartHit } from './part-hit'
import { bodySubject } from './cabin-view'
import { useEffect, useMemo, useRef, type RefObject } from 'react'
import { useThree, type ThreeEvent } from '@react-three/fiber'
import * as T from 'three'
import { useFrame } from './animation'
import type { PartAnchors } from './EnginePartsUI'

/** Part inspection for imported assets (CAD engine, CarConcept body and wheels). Their meshes cannot be
 * wrapped one by one in TeardownPart, so each mesh (or an ancestor) carries `userData.teardownId` and one
 * handler on the asset root resolves the hit. Picking runs through `inspectionEvents` (no raycasts while
 * orbiting, 4 mm line tolerance, nearest hit per object), so restoring inspection does not bring back the
 * per-move hit lists that the old X-ray scene produced. */
export type PartInspection = {
	active: boolean
	hovered: string | null
	selected: string | null
	anchorsRef?: RefObject<PartAnchors>
	onHover?: (id: string | null, hit?: PartHit) => void
	onSelect?: (id: string, hit?: PartHit) => void
}
export function teardownIdOf(object: T.Object3D | null, root: T.Object3D | null): string | null {
	for (let o = object; o; o = o.parent) {
		if (typeof o.userData.teardownId === 'string') return o.userData.teardownId
		if (o === root) break
	}
	return null
}
function shownBelow(object: T.Object3D, root: T.Object3D) {
	for (let o: T.Object3D | null = object; o; o = o.parent) {
		if (!o.visible) return false
		if (o === root) return true
	}
	return true
}
/** Same lift as TeardownPart, so procedural and imported parts highlight alike. Clipping planes stay
 * shared with the original, because the cylinder section moves them every frame. */
export function highlightMaterial(original: T.Material, lift = .16) {
	// Materials that hand per-frame uniforms to their own onBeforeCompile (the deforming valve springs)
	// cannot be cloned without stealing those uniforms; they stay as they are.
	if (!(original instanceof T.MeshStandardMaterial) || original.userData.noHighlight) return original
	const copy = original.clone()
	copy.onBeforeCompile = original.onBeforeCompile
	copy.customProgramCacheKey = original.customProgramCacheKey.bind(original)
	copy.clippingPlanes = original.clippingPlanes
	copy.emissive.add(new T.Color('#9fb4c8').multiplyScalar(lift))
	copy.emissiveIntensity = Math.max(copy.emissiveIntensity, 0.55)
	copy.roughness = Math.max(0.2, copy.roughness * 0.85)
	return copy
}
/** A unit is the tagged node (a CAD part, a CarConcept node, a procedural group). Paired and repeated
 * parts (two doors, sixteen valves) are separate units; the label goes to the nearest large one, not to
 * the empty space between them. */
type Unit = { name?: string; meshes: T.Mesh[]; corners: T.Vector3[][] }
type Entry = { meshes: T.Mesh[]; units: Unit[] }
function taggedNode(object: T.Object3D, root: T.Object3D) {
	for (let o: T.Object3D | null = object; o; o = o.parent) {
		if (typeof o.userData.teardownId === 'string') return o
		if (o === root) break
	}
	return object
}
export function indexParts(root: T.Object3D | null) {
	const groups = new Map<string, Entry>()
	const units = new Map<T.Object3D, Unit>()
	root?.traverse((o) => {
		if (!(o instanceof T.Mesh)) return
		const id = teardownIdOf(o, root)
		if (!id) return
		if (!o.geometry.boundingBox) o.geometry.computeBoundingBox()
		const box = o.geometry.boundingBox!
		const corners = [0, 1, 2, 3, 4, 5, 6, 7].map(
			(i) => new T.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z),
		)
		const entry = groups.get(id) ?? { meshes: [], units: [] }
		const node = taggedNode(o, root)
		let unit = units.get(node)
		if (!unit) {
			unit = { name: node.name, meshes: [], corners: [] }
			units.set(node, unit)
			entry.units.push(unit)
		}
		unit.meshes.push(o)
		unit.corners.push(corners)
		entry.meshes.push(o)
		groups.set(id, entry)
	})
	return groups
}
const corner = new T.Vector3(),
	low = new T.Vector3(),
	high = new T.Vector3()
/** World-space centre and size of a unit's visible meshes. Corners cut away by a section plane are moved
 * onto the plane, so a clipped casting is labelled where it is still drawn. */
export function measureUnit(unit: Unit, root: T.Object3D, center: T.Vector3, selected: boolean) {
	let n = 0
	low.set(Infinity, Infinity, Infinity)
	high.set(-Infinity, -Infinity, -Infinity)
	center.set(0, 0, 0)
	unit.meshes.forEach((mesh, i) => {
		if (!shownBelow(mesh, root)) return
		// Projection runs at +0.4, before the renderer refreshes world matrices
		// at +1. On direct links the first measurement becomes the fixed lens
		// target. Update only the selected meshes and their ancestor chains.
		if (selected) mesh.updateWorldMatrix(true, false)
		const material = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as T.Material | undefined
		const planes = material?.clippingPlanes ?? null
		for (const local of unit.corners[i]) {
			corner.copy(local).applyMatrix4(mesh.matrixWorld)
			if (planes)
				for (const plane of planes) {
					const d = plane.distanceToPoint(corner)
					if (d < 0) corner.addScaledVector(plane.normal, -d)
				}
			center.add(corner)
			low.min(corner)
			high.max(corner)
			n++
		}
	})
	if (!n) return 0
	center.divideScalar(n)
	return low.distanceTo(high)
}
/** `revision` must change whenever the meshes below `root` change. The index is rebuilt after commit,
 * so conditional children of the new view are included. */
export function useMeshPartInspection(root: T.Object3D | null, inspection: PartInspection, revision = '') {
	const { camera, size } = useThree()
	const indexRef = useRef(new Map<string, Entry>())
	const { active, hovered, selected, anchorsRef } = inspection
	useEffect(() => {
		// The guided camera does not use the hundreds of pick bounds.
		if (!active) return
		const entries = (indexRef.current = indexParts(root))
		return () => {
			if (anchorsRef) for (const id of entries.keys()) if (anchorsRef.current[id]) anchorsRef.current[id].visible = false
			entries.clear()
		}
	}, [active, root, revision, anchorsRef])
	useEffect(() => {
		if (!active || (!hovered && !selected)) return
		const index = indexRef.current
		const restores: (() => void)[] = []
		for (const id of new Set([hovered, selected])) {
			if (!id) continue
			for (const mesh of index.get(id)?.meshes ?? []) {
				const old = mesh.material
				// Preserve the weave and the dark red trim in cabin close-ups.
				const lift = id === 'body-seats' || id === 'body-steering-wheel' ? .048 : .16
				const copies = (Array.isArray(old) ? old : [old]).map((m) => highlightMaterial(m, lift))
				mesh.material = Array.isArray(old) ? copies : copies[0]
				restores.push(() => {
					mesh.material = old
					copies.forEach((m, i) => m !== (Array.isArray(old) ? old[i] : old) && m.dispose())
				})
			}
		}
		return () => restores.forEach((restore) => restore())
	}, [root, revision, active, hovered, selected])
	const next = useRef(0)
	const point = useMemo(() => new T.Vector3(), []),
		sum = useMemo(() => new T.Vector3(), [])
	const sizes = useRef<number[]>([]),
		centers = useRef<T.Vector3[]>([])
	useFrame(({ clock }) => {
		if (!root || !active || !anchorsRef) return
		const sampleAll = clock.elapsedTime >= next.current
		if (!sampleAll && !selected) return
		if (sampleAll) next.current = clock.elapsedTime + 1 / 30
		if (selected) camera.updateMatrixWorld()
		for (const [id, entry] of indexRef.current) {
			if (!sampleAll && selected !== id) continue
			let largest = 0
			entry.units.forEach((unit, i) => {
				centers.current[i] ??= new T.Vector3()
				sizes.current[i] = measureUnit(unit, root, centers.current[i], selected === id)
				largest = Math.max(largest, sizes.current[i])
			})
			const anchor = (anchorsRef.current[id] ??= { x: 0, y: 0, visible: false })
			if (!largest) {
				anchor.visible = false
				continue
			}
			const representative = bodySubject(id)?.node
			let best = Infinity
			entry.units.forEach((unit, i) => {
				if (representative && unit.name === representative && sizes.current[i] > 0) {
					sum.copy(centers.current[i])
					best = -1
					return
				}
				if (sizes.current[i] < largest * 0.5) return
				const distance = centers.current[i].distanceTo(camera.position)
				if (distance < best) {
					best = distance
					sum.copy(centers.current[i])
				}
			})
			point.copy(sum)
			anchor.world ??= new T.Vector3()
			anchor.world.copy(point)
			anchor.span = largest
			sum.project(camera)
			anchor.x = ((sum.x + 1) / 2) * size.width
			anchor.y = ((1 - sum.y) / 2) * size.height
			anchor.visible = sum.z < 1 && sum.z > -1
		}
	}, 0.4)
	if (!active) return {}
	return {
		onPointerMove: (event: ThreeEvent<PointerEvent>) => {
			const id = teardownIdOf(event.object, root)
			if (!id) return
			event.stopPropagation()
			if (!selected && id !== hovered) inspection.onHover?.(id, partHit(event.object, event.point))
		},
		onPointerOut: () => inspection.onHover?.(null),
		onClick: (event: ThreeEvent<MouseEvent>) => {
			const id = teardownIdOf(event.object, root)
			if (!id || event.delta > 5) return
			event.stopPropagation()
			inspection.onSelect?.(id, partHit(event.object, event.point))
		},
	}
}
/** Engine CAD node names → engine part groups (registry ids in engine-parts.ts). */
const ENGINE_NODE_GROUPS: [RegExp, string][] = [
	[/Hollow twin cam valve cover|Valve cover seated fastener|Oil filler/, 'cam-cover'],
	[/Poppet valve/, 'valves'],
	[/Valve spring (lower seat|retainer)/, 'valve-springs'],
	[/Ported sixteen valve cylinder head|Camshaft bearing bridge|Cam bearing fastener/, 'cylinder-head'],
	[/Cylinder head sealing gasket/, 'head-gasket'],
	[/Connecting rod|Piston ring|Hollow skirted piston|Piston wrist pin/, 'piston-assemblies'],
	[/Cylinder block|Cylinder liner|Engine mounting ear/, 'engine-block'],
	[/Crankshaft journals/, 'crankshaft'],
	[/Main bearing (bridge|bolt)/, 'main-bearing-caps'],
	[/Hollow cast oil sump|Sump flange fastener|Oil drain/, 'oil-pan'],
	[/Curved intake runner|Intake plenum|Throttle inlet|Manifold (port flange|flange bolt) -1 /, 'intake-manifold'],
	[/Curved exhaust runner|Exhaust collector|Exhaust outlet|Manifold (port flange|flange bolt) 1 /, 'exhaust-manifold'],
	// Measured: end housing "-1" sits at x = +226…+244 mm (front, timing side); "1" at the flywheel end.
	[/Closed timing or rear end housing -1$|End housing bolt -1 /, 'timing-cover'],
	[/Closed timing or rear end housing 1$|End housing bolt 1 /, 'engine-block'],
	[/Flywheel/, 'flywheel'],
	[/crank accessory pulley|Crank pulley|[Aa]lternator/, 'accessory-drive'],
	[/[Oo]il filter/, 'oil-filter'],
]
export function engineGroupOf(nodeName: string) {
	// GLTFLoader sanitizes node names (spaces become underscores); match the source part names.
	const name = nodeName.replace(/^\d{3}_/, '').replace(/_/g, ' ')
	return ENGINE_NODE_GROUPS.find(([pattern]) => pattern.test(name))?.[1] ?? null
}
