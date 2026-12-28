import { useOwnedResource } from './resource-lifetime'
import { useEffect, useMemo, useRef, type RefObject } from 'react'
import * as T from 'three'
import { useFrame } from './animation'
import { createPitchLoop, createRibbonLoop } from './engine-geometry'
import {
	CAM_Y,
	CAM_Z,
	CHAIN_LINKS,
	ROLLER_RADIUS,
	TIMING,
	TOOTH_BEVEL,
	TOOTH_PROFILE,
	linkOffset,
	linkPosition,
	linkWidthScale,
	toothPhase,
} from './combustion-model'
import { VEHICLE_SPEC } from './vehicle-spec'
import { mergeOwned } from './repeated-geometry'
import { DRIVE_FIT } from './combustion-shaft'
import { ALTERNATOR_IN_ENGINE } from './electrical-install'

const X = 0.248
const shaft = { color: '#989490', roughness: 0.3, metalness: 0.81 }
const hub = { color: '#af845b', roughness: 0.33, metalness: 0.76 }
const timing = VEHICLE_SPEC.engine.timing

function toothedWheel(cam: boolean) {
	const teeth = cam ? timing.camSprocketTeeth : timing.crankSprocketTeeth
	const radius = cam ? TIMING.cam : TIMING.radius
	const profile = new T.Shape()
	for (let tooth = 0; tooth < teeth; tooth++) {
		for (const [offset, height] of TOOTH_PROFILE) {
			const angle = ((tooth + offset) * Math.PI * 2) / teeth
			const x = -Math.sin(angle) * (radius + height),
				y = Math.cos(angle) * (radius + height)
			if (tooth === 0 && offset === -0.5) profile.moveTo(x, y)
			else profile.lineTo(x, y)
		}
	}
	profile.closePath()
	const bore = new T.Path()
	bore.absarc(0, 0, cam ? DRIVE_FIT.camBore : DRIVE_FIT.crankBore, 0, Math.PI * 2, true)
	profile.holes.push(bore)
	if (cam)
		for (let i = 0; i < 6; i++) {
			const aperture = new T.Path(),
				angle = (i * Math.PI) / 3
			aperture.absarc(0.014 * Math.cos(angle), 0.014 * Math.sin(angle), 0.0037, 0, Math.PI * 2, true)
			profile.holes.push(aperture)
		}
	return new T.ExtrudeGeometry(profile, {
		depth: 0.0024,
		bevelEnabled: true,
		bevelThickness: 0.00013,
		bevelSize: TOOTH_BEVEL,
		bevelSegments: 1,
		curveSegments: 18,
	})
		.translate(0, 0, -0.0012)
		.rotateY(Math.PI / 2)
}

function Sprocket({ side, angleRef }: { side: -1 | 0 | 1; angleRef: RefObject<number> }) {
	const wheel = useRef<T.Group>(null)
	const shape = useMemo(() => toothedWheel(side !== 0), [side])
	useOwnedResource(shape)
	useFrame(() => {
		if (wheel.current) wheel.current.rotation.x = toothPhase(side) + (angleRef.current * Math.PI) / (side ? 360 : 180)
	})
	return (
		<group ref={wheel} position={[X, side ? CAM_Y : 0, side * CAM_Z]}>
			<mesh geometry={shape}>
				<meshStandardMaterial {...shaft} />
			</mesh>
			{side ? (
				<>
					<mesh rotation-z={Math.PI / 2} position-x={-0.015875}>
						<cylinderGeometry args={[DRIVE_FIT.camRadius, DRIVE_FIT.camRadius, 0.03825, 32]} />
						<meshStandardMaterial {...shaft} />
					</mesh>
					<mesh rotation-z={Math.PI / 2} position-x={0.0045}>
						<cylinderGeometry args={[0.0043, 0.0043, 0.0025, 6]} />
						<meshStandardMaterial {...hub} />
					</mesh>
				</>
			) : (
				<mesh rotation-y={Math.PI / 2} position-x={0.0017}>
					<torusGeometry args={[0.00912, 0.00037, 8, 48]} />
					<meshStandardMaterial {...hub} />
				</mesh>
			)}
		</group>
	)
}

function rollerLink() {
	return mergeOwned([
		new T.CylinderGeometry(ROLLER_RADIUS, ROLLER_RADIUS, 0.0049, 9).rotateZ(Math.PI / 2),
		...[-1, 1].map((side) => new T.BoxGeometry(0.00045, TIMING.pitch * 1.27, 0.00172).translate(side * 0.0018, TIMING.pitch / 2, 0)),
	])
}

/** The absolute input survives a wrapped four-stroke cycle, including for the
 * crank/alternator belt. Each linkage is indexed by its own pin, not time. */
export function CombustionDrive({
	angleRef,
	chainOffset,
	beltOffset,
}: {
	angleRef: RefObject<number>
	chainOffset: number
	beltOffset: number
}) {
	const chain = useRef<T.InstancedMesh>(null)
	const previous = useRef<number | undefined>(undefined)
	const assets = useMemo(() => {
		// The narrower alternator pulley spans x=265..279 mm. Its centre
		// keeps the whole 14 mm belt on both pulleys.
		const a = ALTERNATOR_IN_ENGINE
		const path = createPitchLoop(
			[
				{ y: 0, z: 0, radius: 0.078 },
				{ y: a.y, z: a.z, radius: a.radius },
			],
			a.x,
		)
		const belt = createRibbonLoop(path, 0.014, 0.0025)
		const count = belt.getAttribute('position').count
		const distance = new Float32Array(count)
		for (let i = 0; i < count; i++) distance[i] = Math.floor(i / 4) / (count / 4 - 1)
		belt.setAttribute('travel', new T.BufferAttribute(distance, 1))
		const phase = { value: 0 }
		const rubber = new T.MeshStandardMaterial({ color: '#22201e', roughness: 0.74 })
		rubber.userData.noHighlight = true
		rubber.onBeforeCompile = (shader) => {
			shader.uniforms.beltPhase = phase
			shader.vertexShader =
				'attribute float travel; varying float beltT;\n' +
				shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nbeltT=travel;')
			shader.fragmentShader =
				'uniform float beltPhase; varying float beltT;\n' +
				shader.fragmentShader.replace(
					'#include <roughnessmap_fragment>',
					`#include <roughnessmap_fragment>
				float track = fract(beltT+beltPhase);
				float marks = track*678.584;
				roughnessFactor+=.12*cos(marks)*(1.-smoothstep(.55,2.8,fwidth(beltT)*678.584));
				diffuseColor.rgb *= 1.+3.*(1.-smoothstep(.001,.004,abs(track-.72)));`,
				)
		}
		rubber.customProgramCacheKey = () => 'cad-moving-rubber'
		return {
			belt,
			rubber,
			phase,
			length: path.getLength(),
			link: rollerLink(),
			matrix: new T.Matrix4(),
			a: { y: 0, z: 0 },
			b: { y: 0, z: 0 },
		}
	}, [])
	useEffect(
		() => () => {
			assets.belt.dispose()
			assets.rubber.dispose()
			assets.link.dispose()
		},
		[assets],
	)
	useFrame(() => {
		if (!chain.current || previous.current === angleRef.current) return
		previous.current = angleRef.current
		assets.phase.value = ((((angleRef.current * Math.PI) / 180) * 0.078) / assets.length) % 1
		const offset = linkOffset(angleRef.current)
		const { a, b, matrix } = assets
		linkPosition(offset, a)
		for (let i = 0; i < CHAIN_LINKS; i++) {
			linkPosition(i + 1 + offset, b)
			matrix.makeRotationX(Math.atan2(b.z - a.z, b.y - a.y))
			matrix.elements[0] = linkWidthScale(i)
			matrix.setPosition(X, a.y, a.z)
			chain.current.setMatrixAt(i, matrix)
			a.y = b.y
			a.z = b.z
		}
		chain.current.instanceMatrix.needsUpdate = true
	})
	return (
		<group name="timing-chain-and-accessory-belt">
			<mesh position-x={beltOffset} geometry={assets.belt} material={assets.rubber} userData={{ teardownId: 'accessory-drive' }} />
			<group position-x={chainOffset} userData={{ teardownId: 'timing-chain' }}>
				<instancedMesh ref={chain} args={[assets.link, undefined, CHAIN_LINKS]} frustumCulled={false}>
					<meshStandardMaterial color="#c2b4a4" metalness={0.83} roughness={0.3} />
				</instancedMesh>
				{([0, -1, 1] as const).map((side) => (
					<Sprocket key={side} side={side} angleRef={angleRef} />
				))}
			</group>
		</group>
	)
}
