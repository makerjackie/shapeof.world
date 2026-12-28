import { createContext, useContext, useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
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

/** Clone materials only: geometry and KTX2 textures stay shared across views. */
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
export function disposeAssetMaterials(scene: T.Group) {
	const seen = new Set<T.Material>()
	scene.traverse((o) => {
		if (o instanceof T.Mesh) for (const m of Array.isArray(o.material) ? o.material : [o.material]) seen.add(m)
	})
	seen.forEach((m) => m.dispose())
}
/** Clear-coated signal red on the exterior panels, the same red as the page. The dark sill trim is retained. */
const STAGE_PAINT = { color: '#c22a0a', metalness: 0.36, roughness: 0.3 }
/** The source trim is almost pure black, which leaves a hole in a photograph on pale paper. Graphite,
 * felt and saddle leather keep their shape, and leave red to the paint and to the parts under load. */
const TRIM: Record<string, { color: string; metalness: number; roughness: number }> = {
	Mechanical: { color: '#8a837a', metalness: 0.12, roughness: 0.72 },
	Panel: { color: '#4b4743', metalness: 0, roughness: 0.62 },
	'Panel Sides': { color: '#7d766d', metalness: 0, roughness: 0.7 },
	Floormat: { color: '#6a635b', metalness: 0, roughness: 0.92 },
	'Paint 2 Carmine': { color: '#3a3836', metalness: 0.6, roughness: 0.34 },
	'Interior 1': { color: '#6f6860', metalness: 0, roughness: 0.66 },
	'Interior 2': { color: '#5f5851', metalness: 0, roughness: 0.7 },
	'Interior 3 Carmine': { color: '#a26a41', metalness: 0, roughness: 0.56 },
}
function stagePaint(model: T.Object3D) {
	model.traverse((o) => {
		if (!(o instanceof T.Mesh)) return
		for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
			if (!(m instanceof T.MeshStandardMaterial)) continue
			if (m.name.startsWith('Paint 1')) {
				m.color.set(STAGE_PAINT.color)
				m.metalness = STAGE_PAINT.metalness
				m.roughness = STAGE_PAINT.roughness
				if (m instanceof T.MeshPhysicalMaterial) {
					m.clearcoat = 1
					m.clearcoatRoughness = .045
				}
			} else if (TRIM[m.name]) {
				// The baked normals and seams stay in place, only the finish changes.
				m.color.set(TRIM[m.name].color)
				m.metalness = TRIM[m.name].metalness
				m.roughness = TRIM[m.name].roughness
			}
		}
	})
}
/** CarConcept glazing is one double-sided `transmission = 1` material. In Three r183 any transmissive
 * material makes every frame render all opaque objects again into a multisampled half-float target
 * (twice for double-sided glass, again inside the floor-reflection pass): the whole-car view sat at
 * about 11 fps on an M1. Tinted, environment-reflecting transparent glass keeps the cabin readable
 * without the extra pass. Glass does not cast shadows, so the cabin is lit through it. */
const STAGE_GLASS = { color: '#15181a', opacity: 0.46, roughness: 0.04, envMapIntensity: 1.6 }
export function stageGlass(model: T.Object3D) {
	const replaced = new Map<T.Material, T.Material>()
	model.traverse((o) => {
		if (!(o instanceof T.Mesh)) return
		let glass = false
		const swap = (m: T.Material) => {
			if (!(m instanceof T.MeshPhysicalMaterial) || m.transmission <= 0) return m
			glass = true
			if (!replaced.has(m)) {
				const pane = new T.MeshPhysicalMaterial({
					name: m.name,
					color: STAGE_GLASS.color,
					roughness: STAGE_GLASS.roughness,
					metalness: 0,
					ior: 1.5,
					envMapIntensity: STAGE_GLASS.envMapIntensity,
					transparent: true,
					opacity: STAGE_GLASS.opacity,
					depthWrite: false,
					side: T.DoubleSide,
				})
				// One sorted pass per pane; the thin panes do not need back-then-front ordering.
				pane.forceSinglePass = true
				replaced.set(m, pane)
				m.dispose()
			}
			return replaced.get(m)!
		}
		o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material)
		if (glass) {
			o.castShadow = false
			o.userData.glass = true
		}
	})
}
export function ConceptBody({
	asset,
	amount,
	hood,
	dive,
	bodyOnly = false,
	inspection,
}: {
	asset: GLTF
	amount: number
	hood: boolean
	dive?: RefObject<number>
	bodyOnly?: boolean
	inspection?: PartInspection
}) {
	// Keep the sweep attached. Adding a plane at the start of the dive
	// forces ANGLE to relink every paint, glass and trim variant in one frame.
	const sweep = useMemo(() => new T.Plane(new T.Vector3(-1, 0, 0), 20), [])
	const model = useMemo(() => {
		const clone = cloneAsset(asset.scene)
		stagePaint(clone)
		stageGlass(clone)
		const planes = [sweep]
		clone.traverse((o) => {
			if (!(o instanceof T.Mesh)) return
			for (const material of Array.isArray(o.material) ? o.material : [o.material]) {
				material.clippingPlanes = planes
				material.clipShadows = true
			}
		})
		for (const node of clone.children) node.userData.teardownId = conceptBodyGroupOf(node.name) ?? undefined
		// Door travel direction is fixed by the bind pose; measuring bounds every frame cost a traversal per door node.
		for (const node of clone.children)
			if (node.userData.kind === 'door') node.userData.side = Math.sign(new T.Box3().setFromObject(node).getCenter(new T.Vector3()).z) || 1
		return clone
	}, [asset, sweep])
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
			const { kind, bindOrigin = [0, 0, 0] } = node.userData
			node.visible = kind !== 'wheel' && (!bodyOnly || kind === 'body' || kind === 'door' || kind === 'hood' || kind === 'hatch')
			if (inspection?.active && !visibleInSection(inspection.selected, node.userData.teardownId, node.name, kind)) node.visible = false
			// Remove the canopy glazing only in the inspection view; it overhangs the engine.
			if (hood && /BodyWindshield/.test(node.name)) node.visible = false
			node.position.fromArray(bindOrigin)
			if (kind === 'interior') node.position.y += layerProgress(amount, 0.2) * 1.26
			else if (node.name === 'BodyUnderside') node.position.y += layerProgress(amount, 0.2) * 1.05
			else node.position.y += layerProgress(amount, 0) * S.explosion.body[1]
			if (kind === 'door') node.position.z += (node.userData.side ?? 1) * amount * 0.55
			if (kind === 'hood') node.rotation.z = T.MathUtils.damp(node.rotation.z, hood ? -1.04 : 0, 5, Math.min(delta, 0.06))
		}
	})
	return <primitive object={model} {...handlers} />
}

/** The close views look into the wheel from its unlit side. Keep the
 * imported grooves, replace the over-dark sidewall response and retain
 * separate broad rubber and narrow machined highlights. */
function wheelFinish(wheel: T.Object3D) {
	wheel.traverse((part) => {
		if (!(part instanceof T.Mesh)) return
		for (const m of Array.isArray(part.material) ? part.material : [part.material]) {
			if (!(m instanceof T.MeshStandardMaterial)) continue
			if (m.name === 'Tireside' || m.name === 'Tiretread') {
				m.color.set(m.name === 'Tireside' ? '#34322f' : '#2b2927')
				m.metalness = .015
				m.roughness = m.name === 'Tireside' ? .62 : .77
			} else if (m.name === 'Rim1' || m.name === 'Rim2') {
				m.color.set(m.name === 'Rim1' ? '#a3a09b' : '#dcd9d3')
				m.metalness = .9
				m.roughness = m.name === 'Rim1' ? .34 : .2
				m.envMapIntensity = 1.24
			}
		}
	})
}

function loadRims(wheel: T.Object3D, axle: 'front' | 'rear') {
	const x = axle === 'front' ? S.dimensions.frontAxleX : S.dimensions.rearAxleX
	wheel.traverse((part) => {
		if (!(part instanceof T.Mesh)) return
		for (const m of Array.isArray(part.material) ? part.material : [part.material])
			if (m instanceof T.MeshStandardMaterial && /^Rim/.test(m.name) && !m.userData.forceLoad)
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
		const group = new T.Group()
		for (const node of asset.scene.children)
			if (node.userData.key === key) {
				const wheel = inspectFinish ? cloneAsset(node) : node.clone(true)
				// Without a copy of its own this is the shared wheel, and finishing it twice changes nothing.
				wheelFinish(wheel)
				if (inspectFinish && driven) loadRims(wheel, axle)
				wheel.userData.teardownId = /-tire$/.test(node.name) ? 'susp-tyres' : 'susp-rims'
				wheel.userData.baseZ = wheel.position.z
				group.add(wheel)
			}
		return group
	}, [asset, key, inspectFinish, driven, axle])
	useLayoutEffect(() => inspectFinish ? retain(model, disposeAssetMaterials) : undefined, [model, inspectFinish])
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
	const track = axle === 'front' ? S.wheels.frontTrack : S.wheels.rearTrack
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
			piece.position.z = piece.userData.baseZ + (inspecting ? side * distance * teardown.amount : 0)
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
