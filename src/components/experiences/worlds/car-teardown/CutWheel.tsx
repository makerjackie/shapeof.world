import { retain, useOwnedResource } from './resource-lifetime'
import { useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import * as T from 'three'
import { useFrame } from './animation'
import { radialGeometry, mergeOwned } from './repeated-geometry'
import { staticSuspensionSag, type SuspensionState } from './suspension-model'
import { VEHICLE_SPEC as S } from './vehicle-spec'
import { createRubber } from './Wheels'

const R = S.wheels.radius
const recovery = staticSuspensionSag().tyre
const cut = 2.11
const full = Math.PI * 2
const alloy = { color: '#9eacbc', metalness: 0.78, roughness: 0.31 }
const enamel = { color: '#364757', metalness: 0.67, roughness: 0.38 }

function section(points: number[][]) {
	const p = points.map(([r, z]) => new T.Vector2(r, z))
	const shell = new T.LatheGeometry(p, 128, -cut, 2 * cut).rotateX(Math.PI / 2)
	const cap = new T.ShapeGeometry(new T.Shape(p)).rotateX(Math.PI / 2)
	return { shell, cap }
}

export function createSectionRubber(tread = { value: 0 }, flex = { value: 0 }) {
	const material = createRubber()
	const prepare = material.onBeforeCompile
	material.side = T.DoubleSide
	material.color.set('#353c44')
	material.roughness = 0.68
	material.onBeforeCompile = (shader, renderer) => {
		prepare.call(material, shader, renderer)
		shader.uniforms.deformation = flex
		shader.uniforms.phase = tread
		// Beads stay on the rigid rim. Only the lower contact patch follows
		// the vertical tyre compression determined by the road and hub.
		shader.vertexShader =
			'uniform float deformation;\n' +
			shader.vertexShader.replace(
				'vTyrePoint = position;',
				'vTyrePoint = position;\ntransformed.y -= smoothstep(.274,.3837,-position.y)*deformation;',
			)
		shader.fragmentShader =
			'uniform float phase;\n' +
			shader.fragmentShader.replace(
				'float around = atan(vTyrePoint.y, vTyrePoint.x) / 6.28318530718;',
				'float around = (atan(vTyrePoint.y,vTyrePoint.x)+phase)/6.28318530718;',
			)
	}
	material.customProgramCacheKey = () => 'car-tyre-section'
	return material
}

/** A physical bead and a stepped rim are retained at the cut, instead of
 * leaving a gap between a solid rubber ring and a floating brake rotor. */
function makeWheel() {
	const p = [
		[0.26, -0.106],
		[0.277, -0.111],
		[0.312, -0.124],
		[0.333, -0.125],
		[0.354, -0.118],
		[0.37, -0.104],
		[0.379, -0.091],
		[R, -0.075],
		[R, 0.075],
		[0.379, 0.091],
		[0.37, 0.104],
		[0.354, 0.118],
		[0.333, 0.125],
		[0.312, 0.124],
		[0.277, 0.111],
		[0.26, 0.106],
		[0.26, 0.093],
		[0.282, 0.101],
		[0.32, 0.115],
		[0.348, 0.109],
		[0.366, 0.092],
		[0.37, 0.075],
		[0.37, -0.075],
		[0.366, -0.092],
		[0.348, -0.109],
		[0.32, -0.115],
		[0.282, -0.101],
		[0.26, -0.093],
		[0.26, -0.106],
	]
	const rim = [
		[0.27, -0.111],
		[0.265, -0.105],
		[0.26, -0.105],
		[0.26, -0.08],
		[0.248, -0.055],
		[0.248, 0.035],
		[0.26, 0.064],
		[0.26, 0.106],
		[0.27, 0.109],
		[0.27, 0.115],
		[0.25, 0.115],
		[0.25, 0.07],
		[0.237, 0.043],
		[0.237, -0.062],
		[0.249, -0.087],
		[0.249, -0.116],
		[0.27, -0.116],
		[0.27, -0.111],
	]
	const tyre = section(p),
		barrel = section(rim)
	const tread = { value: 0 },
		flex = { value: 0 }
	const material = createSectionRubber(tread, flex)
	const radius = new T.Vector3(S.dimensions.frontAxleX, R, 0)
	const planes = [-1, 1].map((x) =>
		new T.Plane().setFromNormalAndCoplanarPoint(new T.Vector3(x * -Math.cos(cut), -Math.sin(cut), 0), radius),
	)
	const arm = (side: number) => {
		const profile = new T.Shape()
		profile.moveTo(-0.018, 0.049)
		profile.lineTo(0.018, 0.049)
		profile.quadraticCurveTo(0.019, 0.123, side * 0.053 + 0.009, 0.24)
		profile.lineTo(side * 0.053 - 0.009, 0.24)
		profile.quadraticCurveTo(-0.016, 0.128, -0.018, 0.049)
		profile.closePath()
		const g = new T.ExtrudeGeometry(profile, {
			depth: 0.016,
			curveSegments: 12,
			bevelEnabled: true,
			bevelSegments: 3,
			bevelThickness: 0.0024,
			bevelSize: 0.0025,
		})
		return radialGeometry(g, 5, 0)
	}
	const spokes = mergeOwned([arm(-1), arm(1)])
	const cord = new T.TubeGeometry(
		new T.CatmullRomCurve3(
			[
				[0.268, -0.1],
				[0.322, -0.12],
				[0.355, -0.112],
				[0.373, -0.082],
				[0.375, 0],
				[0.373, 0.082],
				[0.355, 0.112],
				[0.322, 0.12],
				[0.268, 0.1],
			].map(([r, z]) => new T.Vector3(r, 0, z)),
		),
		80,
		0.0019,
		8,
	)
	const beads = mergeOwned([-0.099, 0.099].map((z) => new T.CylinderGeometry(0.0046, 0.0046, 0.001, 16).translate(0.269, 0, z)))
	return { tyre, barrel, tread, flex, material, planes, spokes, cord, beads, radius }
}

export function WheelFace({ depth }: { depth: number }) {
	const bolts = useMemo(() => radialGeometry(new T.CylinderGeometry(0.009, 0.009, 0.018, 6).rotateX(Math.PI / 2), 5, 0.055), [])
	useOwnedResource(bolts)
	return (
		<group position-z={depth}>
			<mesh rotation-x={Math.PI / 2} position-z={-0.023}>
				<cylinderGeometry args={[0.064, 0.069, 0.046, 72]} />
				<meshStandardMaterial {...enamel} />
			</mesh>
			<mesh geometry={bolts}>
				<meshStandardMaterial color="#e7e4e0" roughness={0.24} metalness={0.82} />
			</mesh>
			<mesh rotation-x={Math.PI / 2} position-z={0.003}>
				<cylinderGeometry args={[0.033, 0.038, 0.012, 60]} />
				<meshStandardMaterial {...alloy} />
			</mesh>
			<mesh position-z={0.01}>
				<ringGeometry args={[0.004, 0.029, 60]} />
				<meshStandardMaterial color="#141d26" metalness={0.54} roughness={0.31} />
			</mesh>
			<mesh position-z={0.011}>
				<torusGeometry args={[0.022, 0.0014, 8, 48]} />
				<meshStandardMaterial {...alloy} />
			</mesh>
		</group>
	)
}

/** The cut stays fixed to the rig while the five pairs of spokes, brake
 * disc, hub and tread move through it at exactly the shared wheel angle. */
export function CutWheel({ spring }: { spring: RefObject<SuspensionState> }) {
	const a = useMemo(makeWheel, [])
	const spin = useRef<T.Group>(null)
	useLayoutEffect(
		() =>
			retain(a, (a) => {
				for (const g of [a.tyre.shell, a.tyre.cap, a.barrel.shell, a.barrel.cap, a.spokes, a.cord, a.beads, a.material]) g.dispose()
			}),
		[a],
	)
	useFrame(() => {
		const state = spring.current
		a.flex.value = Math.min(recovery, state.front.wheel - state.front.road)
		a.tread.value = state.wheelAngle % full
		if (spin.current) spin.current.rotation.z = -state.wheelAngle
		a.radius.y = R + state.front.wheel
		for (const p of a.planes) p.constant = -p.normal.dot(a.radius)
	})
	return (
		<group name="tyre-section">
			<mesh geometry={a.tyre.shell} material={a.material} castShadow />
			<mesh geometry={a.barrel.shell} castShadow>
				<meshStandardMaterial color="#576878" roughness={0.36} metalness={0.83} side={T.DoubleSide} />
			</mesh>
			{[-1, 1].map((side) => (
				<group key={side} rotation-z={-Math.PI / 2 + side * cut}>
					<mesh geometry={a.tyre.cap}>
						<meshStandardMaterial color="#99a1a3" roughness={0.83} side={T.DoubleSide} />
					</mesh>
					<mesh geometry={a.barrel.cap}>
						<meshStandardMaterial color="#d8c8ac" metalness={0.42} roughness={0.43} side={T.DoubleSide} />
					</mesh>
					<mesh geometry={a.cord}>
						<meshStandardMaterial color="#b87839" metalness={0.31} roughness={0.41} />
					</mesh>
					<mesh geometry={a.beads}>
						<meshStandardMaterial color="#db9b55" metalness={0.61} roughness={0.4} />
					</mesh>
				</group>
			))}
			{[-1, 1].map((side) => (
				<group key={side} rotation-z={-Math.PI / 2 - cut}>
					<mesh position-z={side * 0.114}>
						<torusGeometry args={[0.26, 0.005, 12, 110, 2 * cut]} />
						<meshStandardMaterial {...alloy} />
					</mesh>
					<mesh position-z={side * 0.124}>
						<ringGeometry args={[0.313, 0.317, 105, 1, 0, 2 * cut]} />
						<meshStandardMaterial color="#89959b" roughness={0.49} side={T.DoubleSide} />
					</mesh>
				</group>
			))}
			<group ref={spin}>
				<mesh geometry={a.spokes} position-z={0.071} castShadow>
					<meshStandardMaterial {...alloy} color="#748393" clipIntersection clipShadows clippingPlanes={a.planes} />
				</mesh>
				<mesh position-z={0.038} rotation-x={Math.PI / 2}>
					<cylinderGeometry args={[0.063, 0.068, 0.057, 60]} />
					<meshStandardMaterial {...enamel} />
				</mesh>
				<WheelFace depth={0.095} />
			</group>
		</group>
	)
}
