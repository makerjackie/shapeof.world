import { useRef, type RefObject } from 'react'
import * as T from 'three'
import { useFrame } from './animation'
import { BRAKE_GEOMETRY as B, VEHICLE_SPEC as S } from './vehicle-spec'
import { caliperTravel, type BrakeState } from './brake-model'
import { caliperLayout } from './brake-geometry'

const paint = { color: '#bb4423', metalness: 0.38, roughness: 0.33 }
const machined = { color: '#c3b4a4', metalness: 0.65, roughness: 0.42 }
const cut = [new T.Plane(new T.Vector3(0, -1, 0), S.wheels.radius)]
type State = { stateRef: RefObject<BrakeState> }

/** The ghost above the mid-plane shows the continuous bridge. Below it
 * keep the solid casting. Cut faces follow the same section dimensions
 * as the cup, saddle and arched bridge in floatingCaliperBody. */
export function BrakeSection({ geometry, front, stateRef }: State & { geometry: T.BufferGeometry; front: boolean }) {
	const spec = front ? S.brakes.front : S.brakes.rear
	const { innerFace, backZ, fluidZ, pistonBack } = caliperLayout(front)
	const edge = spec.diameter / 2,
		wall = B.caliperWall
	const side = spec.pistonDiameter / 2
	const fluid = useRef<T.Mesh<T.CylinderGeometry, T.MeshStandardMaterial>>(null)
	useFrame(() => {
		if (!fluid.current) return
		const { piston, engagement } = caliperTravel(stateRef.current)
		const depth = pistonBack + piston - fluidZ
		fluid.current.scale.y = depth
		fluid.current.position.z = fluidZ + depth / 2
		fluid.current.material.emissiveIntensity = 0.05 + engagement * Math.min(1.2, stateRef.current.pressureBar / 80)
	})
	const face = (r0: number, r1: number, z0: number, z1: number) => (
		<mesh position={[-(r0 + r1) / 2, 0.00002, (z0 + z1) / 2]} rotation-x={-Math.PI / 2}>
			<planeGeometry args={[r1 - r0, z1 - z0]} />
			<meshStandardMaterial {...machined} side={T.DoubleSide} />
		</mesh>
	)
	const bore = side + B.pistonWall / 2
	return (
		<>
			<mesh geometry={geometry} castShadow>
				<meshStandardMaterial {...paint} clippingPlanes={cut} clipShadows side={T.DoubleSide} />
			</mesh>
			{face(edge + 0.8 * wall, edge + 3.3 * wall, backZ, -innerFace)}
			{face(edge * 0.56, edge + 2.4 * wall, backZ - wall, fluidZ)}
			{face(B.caliperRadialPosition - side - wall, B.caliperRadialPosition - bore, fluidZ, innerFace)}
			{face(B.caliperRadialPosition + bore, B.caliperRadialPosition + side + wall, fluidZ, innerFace)}
			<mesh ref={fluid} position-x={-B.caliperRadialPosition} rotation-x={Math.PI / 2}>
				<cylinderGeometry args={[side, side, 1, 48]} />
				<meshStandardMaterial color="#98491a" emissive="#ff840e" roughness={0.32} />
			</mesh>
		</>
	)
}

/** Force directions in the local rotor frame, visible only as the pads meet. */
export function PadForces({ stateRef, front }: State & { front: boolean }) {
	const arrows = useRef<T.Group>(null)
	const spec = front ? S.brakes.front : S.brakes.rear
	const padZ = spec.thickness / 2 + B.padThickness
	useFrame(() => {
		const exposure = caliperTravel(stateRef.current).engagement
		if (arrows.current) {
			arrows.current.visible = exposure > 0.001
			arrows.current.scale.y = 0.66 + 0.34 * exposure
		}
	})
	return (
		<group ref={arrows} position={[-spec.diameter / 2 - 0.031, 0.032, 0]}>
			{[-1, 1].map((side) => (
				<group key={side} position-z={side * padZ} rotation-x={(-side * Math.PI) / 2}>
					<mesh position-y={-0.034}>
						<cylinderGeometry args={[0.0024, 0.0024, 0.039, 20]} />
						<meshBasicMaterial color="#f8bd78" toneMapped={false} />
					</mesh>
					<mesh position-y={-0.008}>
						<coneGeometry args={[0.0072, 0.016, 24]} />
						<meshBasicMaterial color="#ffc97b" toneMapped={false} />
					</mesh>
				</group>
			))}
		</group>
	)
}
