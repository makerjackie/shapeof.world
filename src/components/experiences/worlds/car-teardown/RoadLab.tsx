import { useEffect, useMemo, useRef, type RefObject } from 'react'
import * as T from 'three'
import { useFrame } from './animation'
import { Wheel } from './Wheels'
import type { SteeringState } from './steering-model'
import { CutWheel, WheelFace } from './CutWheel'
import { BrakeCorner } from './BrakeMechanism'
import { createBrakeState } from './brake-model'
import { type SuspensionState } from './suspension-model'
import { VEHICLE_SPEC as S, SUSPENSION_GEOMETRY as G } from './vehicle-spec'
import { bumpAtX, tyreMark } from './rolling-model'
import { FORCE } from './force'

const R = S.wheels.radius
const {
	dimensions: { frontAxleX, rearAxleX },
	wheels: { frontTrack, rearTrack },
} = S
type Test = { spring: RefObject<SuspensionState> } | { steer: RefObject<SteeringState> }

export function createRoadMaterial(distance = { value: 0 }) {
	const asphalt = new T.MeshStandardMaterial({ color: '#716e6a', roughness: 0.89, metalness: 0.02, side: T.DoubleSide, transparent: true })
	asphalt.onBeforeCompile = (shader) => {
		shader.uniforms.roadDistance = distance
		shader.vertexShader =
			'varying vec3 roadP;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nroadP=position;')
		shader.fragmentShader = [
			'varying vec3 roadP; uniform float roadDistance;',
			'float grain(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}',
			shader.fragmentShader,
		]
			.join('\n')
			.replace(
				'#include <color_fragment>',
				[
					'#include <color_fragment>',
					'vec2 p=vec2(roadP.x+roadDistance,roadP.y);',
					'float edge=abs(p.y);',
					'float noise=grain(floor(p*410.))*.48+grain(floor(p*142.))*.29+grain(floor(p*998.))*.23;',
					'vec3 asphalt=mix(vec3(.088,.086,.084),vec3(.142,.138,.134),noise);',
					'asphalt *= 1.-.26*(1.-smoothstep(.08,.16,edge));',
					'float mark=1.-smoothstep(.010,.013,abs(edge-.299));',
					'float tick=1.-smoothstep(.006,.01,abs(fract((p.x+.016)*5.)-.5)*.2);',
					'float faint=step(.319,edge)*step(edge,.371)*tick;',
					'float bump=smoothstep(.002,.012,roadP.z);',
					'asphalt=mix(asphalt,vec3(.62,.045,.012),bump*.72);',
					'asphalt=mix(asphalt,vec3(.93,.90,.85),(mark+faint)*(.27+noise*.52));',
					'float contact=exp(-75.69*roadP.x*roadP.x-25.*p.y*p.y);',
					'float fade=smoothstep(1.,2.4,abs(roadP.x));',
					'diffuseColor.rgb=asphalt*(1.-.8*contact);',
					'diffuseColor.a*=1.-fade;',
				].join('\n'),
			)
	}
	asphalt.customProgramCacheKey = () => 'car-road-lab-v3'
	return asphalt
}

/** The aggregate, road marks and the physical bump use the same travelled
 * distance as the wheel. Only the plane moves in this reference frame. */
function TestRoad(p: Test) {
	const road = useMemo(() => {
		const distance = { value: 0 }
		const surface = new T.PlaneGeometry(4.8, 0.86, 256, 1)
		const asphalt = createRoadMaterial(distance)
		return { surface, asphalt, distance }
	}, [])
	const last = useRef(NaN)
	useEffect(
		() => () => {
			road.surface.dispose()
			road.asphalt.dispose()
		},
		[road],
	)
	useFrame(() => {
		const spring = 'spring' in p
		if (!spring) {
			road.distance.value = tyreMark(p.steer.current.wheelAngles.rearRight).roadOffset % 100
			return
		}
		const s = p.spring.current
		road.distance.value = s.distance
		const end = (G.firstContactTime * s.parameters.speedKmh) / 3.6 + G.bumpWidth + 2.4
		if (last.current === s.distance || (last.current > end && s.distance > end)) return
		last.current = s.distance
		const v = road.surface.getAttribute('position')
		for (let i = 0; i < v.count; i++) v.setZ(i, bumpAtX(v.getX(i), s.distance, s.parameters.speedKmh, s.parameters.bumpHeight))
		v.needsUpdate = true
		road.surface.computeVertexNormals()
	})
	return <mesh rotation-x={-Math.PI / 2} geometry={road.surface} material={road.asphalt} receiveShadow />
}

/** A flat arrow on the road, pointing along +X from its own origin. */
function arrow(length: number) {
	const shape = new T.Shape()
	const half = 0.019,
		head = 0.052,
		neck = length - 0.12
	shape.moveTo(0, -half)
	shape.lineTo(neck, -half)
	shape.lineTo(neck, -head)
	shape.lineTo(length, 0)
	shape.lineTo(neck, head)
	shape.lineTo(neck, half)
	shape.lineTo(0, half)
	return new T.ExtrudeGeometry(shape, { depth: 0.012, bevelEnabled: false })
}
/** Action and reaction at the contact patch: the same length, the same line, opposite ways. */
function ContactForces() {
	const geometry = useMemo(() => arrow(0.42), [])
	useEffect(() => () => geometry.dispose(), [geometry])
	return (
		<group position={[0, 0.004, 0.212]} name="contact-forces">
			<mesh geometry={geometry} rotation-x={-Math.PI / 2} position-x={0.03}>
				<meshStandardMaterial color={FORCE} roughness={0.5} />
			</mesh>
			<mesh geometry={geometry} rotation={[-Math.PI / 2, 0, Math.PI]} position-x={-0.03}>
				<meshStandardMaterial color="#f4eee4" roughness={0.6} />
			</mesh>
		</group>
	)
}

export function RollingWheel({ steer }: { steer: RefObject<SteeringState> }) {
	const brake = useRef(createBrakeState(0)),
		spin = useRef(0),
		marker = useRef<T.Group>(null)
	useFrame(() => {
		spin.current = steer.current.wheelAngles.rearRight
		brake.current.wheelAngle = spin.current
		if (marker.current) marker.current.rotation.z = -spin.current
	}, -0.15)
	return (
		<>
			<Wheel axle="rear" side={1} spinRef={spin} />
			<group position={[rearAxleX, 0, rearTrack / 2]}>
				<TestRoad steer={steer} />
				<ContactForces />
				<group position={[0, R, 0.026]}>
					<BrakeCorner front={false} index={4} stateRef={brake} compact />
				</group>
				<group position-y={R} ref={marker} name="tyre-witness">
					<WheelFace depth={0.127} />
					<mesh rotation-x={Math.PI / 2} position-z={0.05}>
						<cylinderGeometry args={[0.052, 0.065, 0.068, 40]} />
						<meshStandardMaterial color="#575552" metalness={0.8} roughness={0.41} />
					</mesh>
					<mesh position-z={0.149}>
						<ringGeometry args={[0.328, 0.369, 8, 1, Math.PI / 2 - 0.067, 0.134]} />
						<meshStandardMaterial color="#d63a17" emissive="#d63a17" emissiveIntensity={0.25} roughness={0.8} side={T.DoubleSide} />
					</mesh>
					<mesh position={[0, R + 0.0007, 0]}>
						<boxGeometry args={[0.025, 0.0015, 0.236]} />
						<meshStandardMaterial color="#d63a17" emissive="#d63a17" emissiveIntensity={0.25} roughness={0.7} />
					</mesh>
				</group>
			</group>
		</>
	)
}

/** A fixed section through the sliding tread makes both the road input and
 * the strut seats visible. The disc, hub and tyre axis travel as one. */
export function SuspensionRig({ spring }: { spring: RefObject<SuspensionState> }) {
	const wheel = useRef<T.Group>(null),
		casting = useRef<T.Group>(null)
	useFrame(() => {
		const s = spring.current
		if (wheel.current) wheel.current.position.y = R + s.front.wheel
		if (casting.current) casting.current.position.y = G.front.strutTop[1] + s.front.body
	})
	return (
		<group position={[frontAxleX, 0, frontTrack / 2]}>
			<TestRoad spring={spring} />
			<group ref={wheel} position-y={R}>
				<CutWheel spring={spring} />
			</group>
			<group ref={casting} position={[G.front.strutTop[0], G.front.strutTop[1], G.front.strutTop[2] - frontTrack / 2]}>
				<mesh position-y={0.025} castShadow>
					<cylinderGeometry args={[0.091, 0.113, 0.04, 48]} />
					<meshStandardMaterial color="#63605d" metalness={0.78} roughness={0.46} />
				</mesh>
				{[0, 2.0944, 4.1888].map((a) => (
					<mesh key={a} position={[0.071 * Math.sin(a), 0.054, 0.071 * Math.cos(a)]}>
						<cylinderGeometry args={[0.009, 0.009, 0.021, 6]} />
						<meshStandardMaterial color="#cdc8b4" metalness={0.78} roughness={0.32} />
					</mesh>
				))}
				<mesh position={[0, 0.013, -0.241]} castShadow>
					<boxGeometry args={[0.15, 0.036, 0.38]} />
					<meshStandardMaterial color="#d9d3c9" metalness={0} roughness={0.9} />
				</mesh>
			</group>
		</group>
	)
}
