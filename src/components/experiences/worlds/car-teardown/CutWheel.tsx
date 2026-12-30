import { retain } from './resource-lifetime'
import { useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import * as T from 'three'
import { useFrame } from './animation'
import { mergeOwned } from './repeated-geometry'
import { staticSuspensionSag, type SuspensionState } from './suspension-model'
import { VEHICLE_SPEC as S } from './vehicle-spec'
import { createRubber } from './Wheels'
import { useCarAsset } from './ConceptCar'
import { finishCoupe, type Finishes } from './coupe-model'
import { LATERAL } from './coupe-layout'
import { useOwnedGroup } from './resource-lifetime'

const R = S.wheels.radius
const recovery = staticSuspensionSag().tyre
const cut = 2.11
const full = Math.PI * 2
const alloy = { color: '#b0adaa', metalness: 0.78, roughness: 0.31 }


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
	material.color.set('#2b2e33')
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
	// Same stations as the barrel in scripts/cars/wheels.py, here
	// sampled only for the flat face left by the cut.
	const rim = [
		[.266,-.137],[.273,-.134],[.277,-.126],[.268,-.09],[.268,.105],
		[.276,.121],[.276,.132],[.272,.136],[.266,.136],[.26,.128],
		[.257,.104],[.247,.092],[.247,-.07],[.257,-.099],[.257,-.127],[.261,-.136],
	].map(([r,z])=>new T.Vector2(r,z*LATERAL))
	const tyre = section(p)
	const barrel = new T.ShapeGeometry(new T.Shape(rim)).rotateX(Math.PI/2)
	const tread = { value: 0 },
		flex = { value: 0 }
	const material = createSectionRubber(tread, flex)
	const radius = new T.Vector3(S.dimensions.frontAxleX, R, 0)
	const planes = [-1, 1].map((x) =>
		new T.Plane().setFromNormalAndCoplanarPoint(new T.Vector3(x * -Math.cos(cut), -Math.sin(cut), 0), radius),
	)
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
	return { tyre, barrel, tread, flex, material, planes, cord, beads, radius }
}

function CutRim({planes}:{planes:T.Plane[]}) {
	const asset=useCarAsset()
	const {rim,finishes}=useMemo(()=>{
		const finishes:Finishes={}
		const rim=asset?.scene.getObjectByName('WheelFrontR')?.clone(true)
		if (rim) {
			rim.position.set(0,0,0)
			for (const part of [...rim.children]) {
				if (part instanceof T.Mesh && /^(Tread|Tyre)$/.test(part.material.name)) part.removeFromParent()
			}
			finishCoupe(rim, finishes, planes)
			for (const m of Object.values(finishes)) m.clipIntersection = true
		}
		return {rim,finishes}
	},[asset,planes])
	useOwnedGroup(finishes)
	return rim ? <primitive object={rim} dispose={null} /> : null
}

/** The cut stays fixed to the rig while the five pairs of spokes, brake
 * disc, hub and tread move through it at exactly the shared wheel angle. */
export function CutWheel({ spring }: { spring: RefObject<SuspensionState> }) {
	const a = useMemo(makeWheel, [])
	const spin = useRef<T.Group>(null)
	useLayoutEffect(
		() =>
			retain(a, (a) => {
				for (const g of [a.tyre.shell, a.tyre.cap, a.barrel, a.cord, a.beads, a.material]) g.dispose()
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
			{[-1, 1].map((side) => (
				<group key={side} rotation-z={-Math.PI / 2 + side * cut}>
					<mesh geometry={a.tyre.cap}>
						<meshStandardMaterial color="#a19e9b" roughness={0.83} side={T.DoubleSide} />
					</mesh>
					<mesh geometry={a.barrel}>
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
						<meshStandardMaterial color="#96928e" roughness={0.49} side={T.DoubleSide} />
					</mesh>
				</group>
			))}
			<group ref={spin}>
				<CutRim planes={a.planes} />
			</group>
		</group>
	)
}
