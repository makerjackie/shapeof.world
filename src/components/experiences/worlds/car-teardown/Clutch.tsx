import { retain } from './resource-lifetime'
import { useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import * as T from 'three'
import { useFrame } from './animation'
import { TeardownPart } from './TeardownPart'
import { clutchPose } from './clutch-model'
import { createAnnulus } from './transmission-geometry'
import { type TransmissionState } from './transmission-model'
import { useTorqueMaterial } from './torque-material'
import { radialGeometry } from './repeated-geometry'
import { TRANSMISSION_GEOMETRY as G, VEHICLE_SPEC as S } from './vehicle-spec'

const { flywheelRadius, flywheelThickness, flywheelBodyRadius, flywheelRingTeeth } = S.engine.geometry
const steel = { metalness: 0.78, roughness: 0.31 }
const y = S.transmission.axisY

function usePieces() {
	const pieces = useMemo(() => {
		const finger = new T.BoxGeometry(1, 0.059, 0.0049)
		// The steel finger cassette is a single draw. Store the side and end
		// of every vertex to bend the whole ring about a fixed fulcrum.
		const fingers = radialGeometry(finger, 18, 0.044, 'x')
		const pos = fingers.getAttribute('position')
		const shape = Array.from({ length: pos.count }, (_, i) => ({
			r: (Math.hypot(pos.getY(i), pos.getZ(i)) - 0.0145) / 0.059,
			edge: pos.getX(i) * 0.0021,
		}))
		return {
			shape,
			fingers,
			flywheel: createAnnulus(flywheelBodyRadius, 0.011, flywheelThickness),
			teeth: radialGeometry(
				new T.BoxGeometry(0.022, flywheelRadius - flywheelBodyRadius + 0.001, 0.007),
				flywheelRingTeeth,
				(flywheelRadius + flywheelBodyRadius - 0.001) / 2,
				'x',
			),
			rivets: radialGeometry(new T.CylinderGeometry(0.0022, 0.0022, 0.014, 10).rotateZ(Math.PI / 2), 16, 0.094, 'x'),
			dowels: radialGeometry(new T.CylinderGeometry(0.0044, 0.0044, 0.008, 6).rotateZ(Math.PI / 2), 8, 0.105, 'x'),
			ring: createAnnulus(flywheelBodyRadius + 0.0001, flywheelBodyRadius - 0.002, 0.004),
			lining: createAnnulus(G.clutchRadius, 0.069, G.clutchThickness),
			disc: createAnnulus(0.076, 0.021, 0.0035),
			hub: createAnnulus(0.025, G.shaftRadius, 0.012),
			web: radialGeometry(new T.BoxGeometry(0.005, 0.034, 0.013), 6, 0.047, 'x'),
			bearing: createAnnulus(0.024, G.shaftRadius * 1.2, G.bearingWidth),
			plate: createAnnulus(G.pressurePlateRadius, 0.066, G.pressurePlateThickness),
			fulcrum: createAnnulus(0.047, 0.043, 0.0035),
		}
	}, [])
	useLayoutEffect(
		() =>
			retain(pieces, (p) => {
				for (const g of Object.values(p)) if (g instanceof T.BufferGeometry) g.dispose()
			}),
		[pieces],
	)
	return pieces
}

export function Clutch({ stateRef, ownFlywheel }: { stateRef: RefObject<TransmissionState>; ownFlywheel: boolean }) {
	const flywheel = useRef<T.Group>(null),
		plate = useRef<T.Group>(null)
	const pivot = useRef<T.Mesh>(null)
	const bearing = useRef<T.Group>(null),
		disc = useRef<T.Group>(null)
	const metal = useTorqueMaterial('clutch-pressure-plate', stateRef)
	const lining = useTorqueMaterial('clutch-disc', stateRef, true)
	const g = usePieces(),
		last = useRef(NaN)
	useFrame(() => {
		const { inputAngle, engineAngle = inputAngle, clutchEngagement } = stateRef.current,
			p = clutchPose(clutchEngagement)
		if (flywheel.current) flywheel.current.rotation.x = engineAngle
		if (disc.current) {
			disc.current.rotation.x = inputAngle
			disc.current.position.x = p.disc
		}
		if (plate.current) {
			plate.current.rotation.x = engineAngle
			plate.current.position.x = p.plate
		}
		if (bearing.current) bearing.current.position.x = p.bearing
		if (pivot.current) pivot.current.position.x = p.pivot - p.plate - 0.002
		if (last.current === clutchEngagement) return
		last.current = clutchEngagement
		const v = g.fingers.getAttribute('position')
		for (const [i, { r, edge }] of g.shape.entries()) v.setX(i, T.MathUtils.lerp(p.fingerInner, p.fingerOuter, r) - p.plate + edge)
		v.needsUpdate = true
		g.fingers.computeVertexNormals()
		g.fingers.computeBoundingSphere()
	})
	return (
		<>
			{ownFlywheel && (
				<TeardownPart id="drive-flywheel">
					<group ref={flywheel} position={[G.flywheelFaceX + flywheelThickness / 2, y, 0]} userData={{ partId: 'clutch-flywheel' }}>
						<mesh geometry={g.flywheel} material={metal} castShadow />
						<mesh geometry={g.teeth}>
							<meshStandardMaterial {...steel} color="#979490" roughness={0.37} />
						</mesh>
						<mesh geometry={g.dowels} position-x={flywheelThickness / 2 - 0.001}>
							<meshStandardMaterial {...steel} color="#adaea9" />
						</mesh>
						<mesh geometry={g.ring} position-x={0.006}>
							<meshStandardMaterial {...steel} color="#65625e" />
						</mesh>
					</group>
				</TeardownPart>
			)}
			<TeardownPart id="drive-disc">
				<group ref={disc} position={[G.clutchDiscX, y, 0]} userData={{ partId: 'clutch-disc' }}>
					<mesh geometry={g.lining} material={lining} castShadow />
					<mesh geometry={g.rivets}>
						<meshStandardMaterial {...steel} color="#716451" />
					</mesh>
					<mesh geometry={g.disc}>
						<meshStandardMaterial {...steel} color="#797570" />
					</mesh>
					<mesh geometry={g.hub} position-x={-0.015} material={metal} />
					<mesh geometry={g.web} position-x={-0.015} material={metal} />
					<mesh geometry={g.web} position-x={-0.0075} scale-x={3.7} material={metal} />
				</group>
			</TeardownPart>
			<TeardownPart id="drive-release">
				<group ref={bearing} position-y={y} userData={{ partId: 'clutch-release-bearing' }}>
					<mesh geometry={g.bearing} material={metal} />
					<mesh rotation-z={Math.PI / 2} position-x={-0.013}>
						<cylinderGeometry args={[0.012, 0.012, 0.019, 36]} />
						<meshStandardMaterial {...steel} color="#4e4b48" />
					</mesh>
				</group>
			</TeardownPart>
			<TeardownPart id="drive-pressure">
				<group ref={plate} position-y={y} userData={{ partId: 'clutch-pressure-plate' }}>
					<mesh geometry={g.plate} material={metal} castShadow />
					<mesh ref={pivot} geometry={g.fulcrum} material={metal} />
					<mesh geometry={g.fingers}>
						<meshStandardMaterial {...steel} color="#afadaa" />
					</mesh>
				</group>
			</TeardownPart>
		</>
	)
}
