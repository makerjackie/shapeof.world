import { startTransition, useContext, useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { AnimationScope, useFrame } from './animation'
import { guardHiddenGroup } from './visibility'
import { useOwnedResource } from './resource-lifetime'
import { primeMaterials } from './prime-materials'
import * as T from 'three'
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { cloneAsset, disposeAssetMaterials } from './ConceptCar'
import { cylinderState, cycleAngle, valveLift, camLobeRadius } from './model'
import { VEHICLE_SPEC as S, type CylinderNumber, type ValveType } from './vehicle-spec'
import { ASSET_INSTALL as I } from './asset-config'
import { Combustion } from './Combustion'
import { CombustionCasting } from './CombustionCasting'
import { CombustionDrive } from './CombustionDrive'
import { ACCESSORY_RATIO, CAM_Y, CAM_Z, displayLanes, detachedRod, rodCapPose, rearPlateOffset, type CADLanes } from './combustion-model'
import { addMachinedHardware, finishCadPart } from './combustion-hardware'
import { CombustionDress } from './CombustionDress'
import { cylinderX, ENGINE_CENTER_X } from './engine-geometry'
import { carryForce, REACH } from './force'
import type { TransmissionState } from './transmission-model'
import { engineGroupOf, useMeshPartInspection, type PartInspection } from './mesh-parts'
const cylinders = [1, 2, 3, 4] as const
const firstCylinder = [1] as const
const firstX = I.cylinder1X - I.engineCenterX
const rearPair = [-0.017]
const bothPairs = [-0.017, 0.017]
const steel = { color: '#9e9b97', metalness: 0.85, roughness: 0.28 }
type Mode = 'bay' | 'section' | 'assembly'
/** Who is doing the pushing: each cylinder on its power stroke, or the wheels with the fuel cut. */
type Push = 'stroke' | 'driven'
const ramp = (a: number, b: number, x: number) => T.MathUtils.smoothstep(x, a, b)
/** The gas pushes from firing until the exhaust valve opens near the bottom. Degrees of this cylinder's own cycle. */
export const strokePush = (cycle: number) => ramp(0, 9, cycle) * (1 - ramp(158, 178, cycle))

/** Pistons, rods and the crank learn to carry the red. Rings, bolts and bearings keep their own finish. */
function loadPath(scene: T.Group) {
	for (const node of scene.children) {
		const { kind } = node.userData
		if (kind === 'piston' && /ring/i.test(node.name)) continue
		if (!['piston', 'rod', 'rod-cap', 'crank'].includes(kind)) continue
		const loads: { value: number }[] = []
		node.traverse((o) => {
			if (!(o instanceof T.Mesh) || o.name === 'machined-detail') return
			for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
				if (!(m instanceof T.MeshStandardMaterial)) continue
				const load =
					m.userData.forceLoad ??
					carryForce(m, kind === 'crank' ? { base: REACH.line(0), axis: [-1, 0, 0] } : { base: kind === 'piston' ? REACH.piston : REACH.rod })
				load.value = 0
				loads.push(load)
			}
		})
		node.userData.loads = loads
	}
}

export function camGeometry(cylinder: CylinderNumber, valve: ValveType) {
	const shape = new T.Shape()
	for (let i = 0; i <= 120; i++) {
		const a = (i / 120) * Math.PI * 2,
			r = camLobeRadius(180 - (a * 180) / Math.PI, cylinder, valve)
		const x = Math.sin(a) * r,
			y = Math.cos(a) * r
		i ? shape.lineTo(x, y) : shape.moveTo(x, y)
	}
	const g = new T.ExtrudeGeometry(shape, {
		depth: 0.009,
		bevelEnabled: true,
		bevelSegments: 2,
		bevelSize: 0.0003,
		bevelThickness: 0.0003,
		steps: 1,
	})
	g.translate(0, 0, -0.0045)
	g.rotateY(Math.PI / 2)
	return g
}
function Cam({ side, angleRef, section }: { side: -1 | 1; angleRef: RefObject<number>; section: boolean }) {
	const group = useRef<T.Group>(null)
	const visible = section ? firstCylinder : cylinders
	const lobes = useMemo(() => visible.map((c) => camGeometry(c, side < 0 ? 'intake' : 'exhaust')), [side, visible])
	useEffect(() => () => lobes.forEach((g) => g.dispose()), [lobes])
	useFrame(() => {
		if (group.current) group.current.rotation.x = (angleRef.current * Math.PI) / 360
	})
	return (
		<group
			ref={group}
			position={[0, CAM_Y, side * CAM_Z]}
			name={`cam-${side}`}
			userData={{ teardownId: side < 0 ? 'intake-camshaft' : 'exhaust-camshaft' }}
		>
			<mesh position-x={section ? firstX - 0.024 : 0} rotation-z={Math.PI / 2}>
				<cylinderGeometry args={[0.009, 0.009, section ? 0.048 : 0.426, 32]} />
				<meshStandardMaterial {...steel} />
			</mesh>
			{section && (
				<group position-x={firstX + 0.0006}>
					<mesh rotation-y={Math.PI / 2}>
						<torusGeometry args={[0.0077, 0.00075, 6, 32]} />
						<meshStandardMaterial color="#af8756" metalness={0.64} roughness={0.31} />
					</mesh>
					<mesh rotation-z={Math.PI / 2}>
						<cylinderGeometry args={[0.0045, 0.0045, 0.003, 6]} />
						<meshStandardMaterial color="#bbb9b6" metalness={0.68} roughness={0.32} />
					</mesh>
				</group>
			)}
			{visible.flatMap((c) =>
				(section ? rearPair : bothPairs).map((dx) => (
					<mesh key={`${c}/${dx}`} position={[cylinderX(c) - ENGINE_CENTER_X + dx, 0, 0]} geometry={lobes[c - 1]}>
						<meshStandardMaterial {...steel} />
					</mesh>
				)),
			)}
		</group>
	)
}
function ValveSpring({
	cylinder,
	side,
	dx,
	angleRef,
}: {
	cylinder: CylinderNumber
	side: -1 | 1
	dx: number
	angleRef: RefObject<number>
}) {
	const mesh = useRef<T.Mesh>(null)
	const material = useMemo(() => {
		const m = new T.MeshStandardMaterial({ ...steel, roughness: 0.38 })
		m.onBeforeCompile = (s) => {
			s.uniforms.coilHeight = { value: 0.025 }
			m.userData.height = s.uniforms.coilHeight
			s.vertexShader = 'uniform float coilHeight;\n' + s.vertexShader
			s.vertexShader = s.vertexShader.replace(
				'#include <begin_vertex>',
				'#include <begin_vertex>\ntransformed.y += uv.x * (coilHeight - 0.025);',
			)
		}
		m.customProgramCacheKey = () => 'cad-valve-spring'
		m.userData.noHighlight = true
		return m
	}, [])
	const geometry = useMemo(() => {
		const pts = Array.from({ length: 121 }, (_, i) => {
			const t = i / 120,
				a = t * Math.PI * 12
			return new T.Vector3(0.0075 * Math.cos(a), t * 0.025, 0.0075 * Math.sin(a))
		})
		return new T.TubeGeometry(new T.CatmullRomCurve3(pts), 120, 0.001, 6, false)
	}, [])
	useOwnedResource(geometry)
	useOwnedResource(material)
	useFrame(() => {
		const lift = valveLift(cycleAngle(angleRef.current, cylinder), side < 0 ? 'intake' : 'exhaust')
		if (material.userData.height) material.userData.height.value = 0.025 - lift
	})
	return (
		<mesh
			ref={mesh}
			geometry={geometry}
			material={material}
			position={[cylinderX(cylinder) - ENGINE_CENTER_X + dx, 0.305, side * CAM_Z]}
			userData={{ teardownId: 'valve-springs' }}
		/>
	)
}
function CrankPinFace({ angleRef }: { angleRef: RefObject<number> }) {
	const face = useRef<T.Group>(null)
	useFrame(() => {
		if (face.current) face.current.rotation.x = (angleRef.current * Math.PI) / 180
	})
	return (
		<group ref={face} position-x={firstX + 0.01} userData={{ teardownId: 'crankshaft' }}>
			<mesh position-x={-0.0247} rotation-z={Math.PI / 2}>
				<cylinderGeometry args={[0.021, 0.021, 0.005, 48]} />
				<meshStandardMaterial color="#817d79" metalness={0.67} roughness={0.36} />
			</mesh>
			<mesh position-x={-0.0221} rotation-y={Math.PI / 2}>
				<torusGeometry args={[0.0178, 0.0011, 8, 48]} />
				<meshStandardMaterial color="#bfbdbb" roughness={0.29} metalness={0.75} />
			</mesh>
			<mesh position-x={-0.0217} rotation-z={Math.PI / 2}>
				<cylinderGeometry args={[0.008, 0.008, 0.002, 6]} />
				<meshStandardMaterial color="#4c4a47" roughness={0.4} metalness={0.62} />
			</mesh>
			<mesh position-y={S.engine.crankRadius} rotation-z={Math.PI / 2}>
				<cylinderGeometry args={[0.02, 0.02, 0.0011, 48]} />
				<meshStandardMaterial color="#aba8a4" roughness={0.26} metalness={0.83} />
			</mesh>
			<mesh position={[0.00065, S.engine.crankRadius, 0]} rotation-y={Math.PI / 2}>
				<torusGeometry args={[0.0187, 0.00065, 7, 48]} />
				<meshStandardMaterial color="#c68e53" roughness={0.31} metalness={0.84} />
			</mesh>
			<mesh position={[0.00075, S.engine.crankRadius, 0]} rotation-y={Math.PI / 2}>
				<torusGeometry args={[0.0147, 0.00048, 6, 40]} />
				<meshStandardMaterial color="#726e6a" roughness={0.3} metalness={0.73} />
			</mesh>
			<mesh position={[0.00065, S.engine.crankRadius, 0.007]} rotation-z={Math.PI / 2}>
				<cylinderGeometry args={[0.0027, 0.0027, 0.0006, 16]} />
				<meshStandardMaterial color="#2d2b29" roughness={0.45} />
			</mesh>
		</group>
	)
}

/** Preserve the CAD motion pieces. Replace only obstructing housings with
 * closed, machined teaching sections. From +X we see the rear pair of valves
 * at x=127 mm, so intake and exhaust both remain visible above the piston. */
function inSection(node: T.Object3D, single: boolean) {
	const p = node.userData
	if (p.cylinder && single && p.cylinder !== 1) return false
	if (p.kind === 'piston' || p.kind === 'rod' || p.kind === 'rod-cap') return true
	if (p.kind === 'crank') return p.teardownId === 'crankshaft' || (!single && p.teardownId === 'flywheel')
	if (p.kind === 'valve' || p.teardownId === 'valve-springs') return !single || /_17_/.test(node.name)
	return false
}

// These parts sit inside the closed block and valve cover on the seven-system overview.
const concealed = new Set(['piston-assemblies', 'crankshaft', 'main-bearing-caps', 'valves', 'valve-springs'])

export function CadEngine({
	asset,
	flash,
	angleRef,
	unwrappedAngleRef,
	pausedRef,
	fuelCut = false,
	push = 'stroke',
	stateRef,
	cutaway = 'single',
	enclosed = false,
	layersPhase,
	rpm,
	mode,
	explode = 0,
	inspection,
}: {
	asset: GLTF
	flash: T.PointLight
	angleRef: RefObject<number>
	unwrappedAngleRef?: RefObject<number>
	pausedRef?: RefObject<boolean>
	fuelCut?: boolean
	push?: Push
	stateRef?: RefObject<TransmissionState>
	cutaway?: 'single' | 'bank'
	enclosed?: boolean
	layersPhase?: RefObject<number>
	rpm: number
	mode: Mode
	explode?: number
	inspection?: PartInspection
}) {
	const active = useContext(AnimationScope)
	const section = mode === 'section'
	const single = section && cutaway === 'single'
	const [ready, setReady] = useState(false)
	const preview = ready && !!layersPhase && enclosed
	const narrow = single || preview
	const oneBore = narrow || mode === 'bay'
	const travel = mode === 'assembly' ? explode : 0
	const offsets = useMemo(() => displayLanes(travel), [travel])
	const { scene, disposeDetails, planes } = useMemo(() => {
		const clone = cloneAsset(asset.scene, true)
		// Every CAD node belongs to one inspectable engine group (engine-parts.ts).
		for (const node of clone.children) {
			node.userData.teardownId = engineGroupOf(node.name) ?? undefined
			node.userData.rearPlate = /Closed.timing.or.rear.end.housing.1$|End.housing.bolt.1./.test(node.name)
			finishCadPart(node)
		}
		const disposeDetails = addMachinedHardware(clone)
		loadPath(clone)
		// The bay and inspection views share this crank. Only the position
		// of its two cut planes changes when the camera enters cylinder one.
		const planes = [new T.Plane(new T.Vector3(-1, 0, 0), 20), new T.Plane(new T.Vector3(1, 0, 0), 20)]
		clone.traverse((o) => {
			if (!(o instanceof T.Mesh) || o.parent?.userData.teardownId !== 'crankshaft') return
			for (const material of Array.isArray(o.material) ? o.material : [o.material]) {
				material.clippingPlanes = planes
				material.clipShadows = true
			}
		})
		return { scene: clone, disposeDetails, planes }
	}, [asset])
	const frame = useRef<T.Group>(null)
	const [root, setRoot] = useState<T.Group | null>(null)
	const bindRoot = useCallback((group: T.Group | null) => {
		frame.current = group
		setRoot(group)
	}, [])
	// The tour goes straight from the exploded car into the cylinder. Once
	// the layers settle, build the hidden cut and compile its real materials
	// before the camera flies in. The closed car still pays none of this cost.
	const requested = useRef(false)
	const prepared = useRef(false)
	useFrame(({ gl, camera, scene: stage }) => {
		if (layersPhase?.current === 1 && !requested.current) {
			requested.current = true
			startTransition(() => setReady(true))
		}
		if (prepared.current || !frame.current || (mode !== 'bay' && !preview)) return
		prepared.current = primeMaterials(gl, camera, stage, frame.current)
	}, 0.9)
	useEffect(
		() => () => {
			disposeDetails()
			disposeAssetMaterials(scene)
		},
		[scene, disposeDetails],
	)
	const handlers = useMeshPartInspection(root, inspection ?? { active: false, hovered: null, selected: null }, mode + cutaway)
	useFrame(() => {
		if (single && frame.current) {
			planes[0].setFromNormalAndCoplanarPoint(
				new T.Vector3(-1, 0, 0).transformDirection(frame.current.matrixWorld),
				frame.current.localToWorld(new T.Vector3(firstX + 0.01, 0, 0)),
			)
			planes[1].setFromNormalAndCoplanarPoint(
				new T.Vector3(1, 0, 0).transformDirection(frame.current.matrixWorld),
				frame.current.localToWorld(new T.Vector3(0.096, 0, 0)),
			)
		} else {
			planes[0].constant = planes[1].constant = 20
		}
		const states = cylinders.map((c) => cylinderState(angleRef.current, c, rpm))
		const engaged = stateRef?.current.clutchEngagement ?? 1
		const pushes = states.map((state) =>
			!section ? 0 : push === 'driven' ? engaged : strokePush(state.cycleAngle),
		)
		// Between two pushes the flywheel keeps the shaft going, so the bank's crank stays lit.
		const shaft = !section ? 0 : push === 'driven' ? engaged : single ? pushes[0] : 1
		for (const node of scene.children) {
			const p = node.userData
			const v = p.bindOrigin ?? [0, 0, 0]
			node.position.fromArray(v)
			node.rotation.set(0, 0, 0)
			node.visible = enclosed ? !concealed.has(p.teardownId) : !section || inSection(node, single)
			const state = states[(p.cylinder || 1) - 1]
			if (p.loads) for (const load of p.loads) load.value = p.kind === 'crank' ? shaft : pushes[(p.cylinder || 1) - 1]
			if (p.kind === 'crank') node.rotation.x = (angleRef.current * Math.PI) / 180
			if (p.kind === 'piston') {
				node.position.y = state.pistonPosition
				node.userData.renderedPinY = node.position.y
			}
			if (p.kind === 'rod' || p.kind === 'rod-cap') {
				const rod =
					p.kind === 'rod' ? detachedRod(state.crankAngle, state.pistonPosition, travel, offsets) : rodCapPose(state.crankAngle, travel)
				node.position.y = rod.y
				node.position.z = rod.z
				node.rotation.x = rod.angle
			}
			if (p.kind === 'valve') node.position.y = -(p.side < 0 ? state.intakeLift : state.exhaustLift)
			if (p.kind === 'alternator') node.rotation.x = (((unwrappedAngleRef ?? angleRef).current * Math.PI) / 180) * ACCESSORY_RATIO
			const move = p.kind === 'rod-cap' ? offsets.crankshaft : offsets[p.teardownId as keyof CADLanes]
			if (travel && move) {
				node.position.x += p.rearPlate ? rearPlateOffset(travel) : move[0]
				node.position.y += move[1]
				node.position.z += move[2]
			}
		}
		scene.userData.crankAngle = angleRef.current
	})
	return (
		<group ref={bindRoot} name="cad-engine" position={[I.engineCenterX, S.engine.crankY, 0]} {...handlers}>
			<primitive object={scene} />
			{(!enclosed || preview) && (
				<group visible={!enclosed} onUpdate={guardHiddenGroup}>
					<AnimationScope.Provider value={active && !enclosed}>
						{([-1, 1] as const).map((side) => (
							<group key={side} position={offsets[side < 0 ? 'intake-camshaft' : 'exhaust-camshaft']}>
								<Cam side={side} section={narrow} angleRef={angleRef} />
							</group>
						))}
						<group position={offsets['valve-springs']}>
							{(narrow ? firstCylinder : cylinders).flatMap((c) =>
								([-1, 1] as const).flatMap((side) =>
									(narrow ? rearPair : bothPairs).map((dx) => (
										<ValveSpring key={`${c}/${side}/${dx}`} cylinder={c} side={side} dx={dx} angleRef={angleRef} />
									)),
								),
							)}
						</group>
						{narrow && <CrankPinFace angleRef={angleRef} />}
					</AnimationScope.Provider>
				</group>
			)}
			{!section && (
				<>
					<CombustionDress bay={mode === 'bay'} offsets={offsets} />
					<CombustionDrive
						angleRef={unwrappedAngleRef ?? angleRef}
						chainOffset={offsets['timing-chain'][0]}
						beltOffset={offsets['accessory-drive'][0]}
					/>
				</>
			)}
			{(mode !== 'assembly' || preview) && (
				<AnimationScope.Provider value={active && section}>
					<group
						visible={section}
						onUpdate={guardHiddenGroup}
						position-x={oneBore ? firstX : 0}
						rotation-y={oneBore ? Math.PI / 2 : 0}
					>
						<CombustionCasting single={oneBore} />
						{!fuelCut && (oneBore ? firstCylinder : cylinders).map((c) => (
							<group key={c} position-x={oneBore ? 0 : cylinderX(c) - ENGINE_CENTER_X}>
								<Combustion
									{...{ angleRef, unwrappedAngleRef, pausedRef, rpm }}
									single={oneBore}
									flash={single ? flash : undefined}
									cylinder={c}
								/>
							</group>
						))}
					</group>
				</AnimationScope.Provider>
			)}
		</group>
	)
}
