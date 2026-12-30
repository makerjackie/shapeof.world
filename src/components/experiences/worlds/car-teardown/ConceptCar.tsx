import { createContext, useContext, useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import { finishCoupe, type Finishes } from './coupe-model'
import { track as coupeTrack } from './coupe-layout'
import { retain } from './resource-lifetime'
import { primeMaterials } from './prime-materials'
import { useMeshPartInspection, type PartInspection } from './mesh-parts'
import { conceptBodyGroupOf } from './concept-body'
import { visibleInSection } from './cabin-view'
import { ROAD_TEARDOWN_SPEC } from './road-teardown-spec'
import { useTeardown } from './TeardownPart'
import { wheelRepresentative } from './part-hit'
import { useFrame } from '@react-three/fiber'
import * as T from 'three'
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'
import type { WheelPose } from './Wheels'
import { VEHICLE_SPEC as S } from './vehicle-spec'
import { carryForce, REACH } from './force'

export const CarAssetContext = createContext<GLTF | null>(null)
export const useCarAsset = () => useContext(CarAssetContext)
const smooth = (x: number) => {
	const t = T.MathUtils.clamp(x, 0, 1)
	return t * t * (3 - 2 * t)
}
export const layerProgress = (amount: number, start: number) => smooth((amount - start) / (1 - start))

/** The CAD mechanism shares geometry between views. */
export function cloneAsset<Node extends T.Object3D>(scene: Node, splitMaterials = false) {
	const result = scene.clone(true)
	const materials = new Map<T.Material, T.Material>()
	result.traverse((o) => {
		if (o instanceof T.Mesh) {
			const clone = (m: T.Material) => {
				if (splitMaterials) return m.clone()
				if (!materials.has(m)) materials.set(m, m.clone())
				return materials.get(m)!
			}
			o.material = Array.isArray(o.material) ? o.material.map(clone) : clone(o.material)
			o.castShadow = true
			o.receiveShadow = true
		}
	})
	return result
}
export function disposeAssetMaterials(scene: T.Object3D) {
	const seen = new Set<T.Material>()
	scene.traverse((o) => {
		if (o instanceof T.Mesh) for (const m of Array.isArray(o.material) ? o.material : [o.material]) seen.add(m)
	})
	seen.forEach((m) => m.dispose())
}
export function ConceptBody({
	asset,
	amount,
	hood,
	dive,
	inspection,
}: {
	asset: GLTF
	amount: number
	hood: boolean
	dive?: RefObject<number>
	inspection?: PartInspection
}) {
	// Keep the sweep attached. Adding a plane at the start of the dive
	// forces ANGLE to relink every paint, glass and trim variant in one frame.
	const sweep = useMemo(() => new T.Plane(new T.Vector3(-1, 0, 0), 20), [])
	const model = useMemo(() => {
		const root = new T.Group()
		const finishes: Finishes = {}
		const planes = [sweep]
		for (const part of asset.scene.children) {
			const name = part.name
			const id = conceptBodyGroupOf(name)
			if (!id && !(hood && name.startsWith('Disc'))) continue
			const piece = part.clone(true)
			finishCoupe(piece, finishes, planes)
			const node = new T.Group()
			node.name = name
			node.userData.teardownId = id
			node.userData.side = name.endsWith('L') ? -1 : 1
			node.userData.kind = /^Door|^Mirror/.test(name)
				? 'door'
				: name === 'Hood'
					? 'hood'
					: /^(Cabin|Cell|FloorMats|Seats|Dashboard|Handwheel|BrakePedal|Accelerator)$/.test(name)
						? 'interior'
						: 'body'
			// Keep the hinge on the curved leading edge, in model metres.
			if (name === 'Hood') {
				node.position.set(2.224, 0.753, 0)
				piece.position.sub(node.position)
			}
			node.userData.bindOrigin = node.position.toArray()
			node.add(piece)
			root.add(node)
		}
		return root
	}, [asset, sweep, hood])
	useLayoutEffect(() => retain(model, disposeAssetMaterials), [model])
	const prepared = useRef<T.Group | null>(null)
	useFrame(({ gl, camera, scene }) => {
		if (prepared.current === model) return
		prepared.current = model
		// The wheels are siblings, with their own materials and attributes.
		primeMaterials(gl, camera, scene, model.parent ?? model, false)
	}, 0.9)
	const handlers = useMeshPartInspection(model, inspection ?? { active: false, hovered: null, selected: null })
	useFrame((_, delta) => {
		sweep.constant = dive ? T.MathUtils.lerp(2.85, 0.54, T.MathUtils.smoothstep(dive.current, 0.09, 0.395)) : 20
		for (const node of model.children) {
			const { kind, bindOrigin } = node.userData
			node.visible = true
			if (inspection?.active && !visibleInSection(inspection.selected, node.userData.teardownId, node.name, kind)) node.visible = false
			node.position.fromArray(bindOrigin)
			if (kind === 'interior') node.position.y += layerProgress(amount, 0.2) * 1.26
			else if (node.name === 'Underpan') node.position.y += layerProgress(amount, 0.2) * 1.05
			else node.position.y += layerProgress(amount, 0) * S.explosion.body[1]
			if (kind === 'door') node.position.z += (node.userData.side ?? 1) * amount * 0.55
			if (kind === 'hood') node.rotation.z = T.MathUtils.damp(node.rotation.z, hood ? -1.04 : 0, 5, Math.min(delta, 0.06))
		}
	})
	return <primitive object={model} {...handlers} />
}

function loadRims(wheel: T.Object3D, axle: 'front' | 'rear') {
	const x = axle === 'front' ? S.dimensions.frontAxleX : S.dimensions.rearAxleX
	wheel.traverse((part) => {
		if (!(part instanceof T.Mesh)) return
		for (const m of Array.isArray(part.material) ? part.material : [part.material])
			if (m instanceof T.MeshStandardMaterial && /^(Rim|Machined)$/.test(m.name) && !m.userData.forceLoad)
				carryForce(m, { base: REACH.hub, hub: [x, S.wheels.radius], soft: 0.12 })
	})
}

export function ConceptWheel({
	asset,
	axle,
	side,
	explode = 0,
	poseRef,
	spinRef,
	rearSpinRef,
	inspectFinish = false,
	driven = false,
	walkRef,
}: {
	asset: GLTF
	axle: 'front' | 'rear'
	side: -1 | 1
	explode?: number
	poseRef?: RefObject<WheelPose>
	spinRef?: RefObject<number>
	rearSpinRef?: RefObject<number>
	inspectFinish?: boolean
	/** The rims turn red from the hub outward when the push arrives. */
	driven?: boolean
	/** On the walk to the road the wheels only appear once the push has reached the axle. */
	walkRef?: RefObject<number>
}) {
	const pose = useRef<T.Group>(null),
		spin = useRef<T.Group>(null)
	const key = `Wheel${axle === 'front' ? 'Front' : 'Rear'}${side < 0 ? 'L' : 'R'}`
	const model = useMemo(() => {
		const wheel = asset.scene.getObjectByName(key)!.clone(true)
		// The four corners are instances of one turned wheel. Retain the
		// mirrored local axes, replacing only the hub's world translation.
		wheel.position.set(0, 0, 0)
		finishCoupe(wheel, {})
		if (driven) loadRims(wheel, axle)
		for (const node of wheel.children) {
			const tyre = node instanceof T.Mesh && /^(Tyre|Tread)$/.test(node.material.name)
			node.userData.teardownId = tyre ? 'susp-tyres' : 'susp-rims'
			node.userData.baseZ = node.position.z
		}
		return wheel
	}, [asset, key, driven, axle])
	useLayoutEffect(() => retain(model, disposeAssetMaterials), [model])
	// Wheels inside a chassis teardown are inspectable like its procedural parts.
	const teardown = useTeardown()
	const inspecting = teardown.system === 'chassis' && teardown.parts.some((part) => part.id === 'susp-tyres')
	const handlers = useMeshPartInspection(model, {
		active: inspecting,
		hovered: teardown.hovered,
		selected: teardown.selected,
		// Four simultaneous writers made a stored tyre link focus one wheel
		// while the label jumped to whichever other corner rendered last.
		anchorsRef: wheelRepresentative(axle, side) ? teardown.anchorsRef : undefined,
		onHover: teardown.onHover,
		onSelect: teardown.onSelect,
	})
	// Standalone rigs keep their measured track and joint positions.
	const track = inspectFinish ? (axle === 'front' ? S.wheels.frontTrack : S.wheels.rearTrack) : coupeTrack[axle]
	const skins = useMemo(() => {
		const list = new Set<T.Material>()
		if (inspectFinish && walkRef)
			model.traverse((o) => {
				if (o instanceof T.Mesh) for (const m of Array.isArray(o.material) ? o.material : [o.material]) list.add(m)
			})
		// Always in the blended pass, so that the first and last frame of the fade compile nothing.
		for (const m of list) m.transparent = true
		return [...list]
	}, [model, inspectFinish, walkRef])
	useFrame(() => {
		if (walkRef && pose.current) {
			const presence = T.MathUtils.smoothstep(walkRef.current, 5.2, 5.9)
			pose.current.visible = presence > 0
			for (const m of skins) m.opacity = presence
		}
		if (pose.current) {
			pose.current.position.set(
				axle === 'front' ? S.dimensions.frontAxleX : S.dimensions.rearAxleX,
				S.wheels.radius + (poseRef?.current.heave ?? 0),
				side * (track / 2 + explode * S.explosion.wheelOutward),
			)
			pose.current.rotation.y = poseRef?.current.steer ?? 0
		}
		for (const piece of model.children) {
			const tyre = piece.userData.teardownId === 'susp-tyres'
			const distance = ROAD_TEARDOWN_SPEC.suspension[tyre ? 'tyres' : 'rims'][2]
			piece.position.z = piece.userData.baseZ + (inspecting ? (side * distance * teardown.amount) / model.scale.z : 0)
		}
		if (spin.current) spin.current.rotation.z = -((spinRef ?? (axle === 'rear' ? rearSpinRef : undefined))?.current ?? 0)
	})
	return (
		<group ref={pose}>
			<group ref={spin} name={key + '-spin'}>
				<primitive object={model} {...handlers} />
			</group>
		</group>
	)
}
