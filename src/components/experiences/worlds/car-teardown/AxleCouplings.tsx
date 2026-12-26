import { useOwnedResource } from './resource-lifetime'
import { useMemo } from 'react'
import * as T from 'three'
import { driveEnds } from './axle-hardware'
import { radialGeometry } from './repeated-geometry'
import { STEERING_GEOMETRY as G } from './vehicle-spec'

const ends = driveEnds()
const brushed = { metalness: 0.79, roughness: 0.32 }

/** Mounted below the turning half-shaft, including on the exploded bench. */
export function SplinedEnd({ side }: { side: number }) {
	const profile = useMemo(() => ends.axle.map(([r, x]) => new T.Vector2(r, x)), [])
	const splines = useMemo(() => radialGeometry(new T.BoxGeometry(0.0021, 0.0017, 0.012), 20, 0.0114), [])
	useOwnedResource(splines)
	return (
		<group rotation-y={side < 0 ? Math.PI : 0}>
			<mesh rotation-x={Math.PI / 2} castShadow>
				<latheGeometry args={[profile, 52]} />
				<meshStandardMaterial {...brushed} color="#8c9aab" />
			</mesh>
			<mesh geometry={splines} position-z={G.carrierLength / 2 - 0.01}>
				<meshStandardMaterial {...brushed} color="#c4c2b9" />
			</mesh>
			<mesh position-z={G.carrierLength / 2 + 0.004}>
				<torusGeometry args={[G.halfshaftRadius, 0.0012, 8, 44]} />
				<meshStandardMaterial {...brushed} color="#bd8a4e" />
			</mesh>
		</group>
	)
}
export function PinionEnd() {
	const profile = useMemo(() => ends.input.map(([r, x]) => new T.Vector2(r, x)), [])
	return (
		<mesh rotation-z={-Math.PI / 2} castShadow>
			<latheGeometry args={[profile, 48]} />
			<meshStandardMaterial {...brushed} color="#b9aa8a" />
		</mesh>
	)
}

/** Clamped annulus between the ring gear and the two carrier webs. */
export function RingFlange() {
	const a = G.carrierRadius,
		z = 0.022
	const outline = useMemo(
		() =>
			[
				[a - 0.0045, z - 0.0024],
				[a + 0.007, z - 0.0024],
				[a + 0.009, z - 0.001],
				[a + 0.009, z + 0.003],
				[a + 0.008, z + 0.004],
				[a - 0.003, z + 0.004],
				[a - 0.0045, z + 0.0027],
				[a - 0.0045, z - 0.0024],
			].map(([r, x]) => new T.Vector2(r, x)),
		[a],
	)
	const bolts = useMemo(() => radialGeometry(new T.CylinderGeometry(0.0032, 0.0032, 0.004, 6).rotateX(Math.PI / 2), 12, a + 0.003), [a])
	useOwnedResource(bolts)
	return (
		<group>
			<mesh rotation-x={Math.PI / 2} castShadow>
				<latheGeometry args={[outline, 80]} />
				<meshStandardMaterial {...brushed} color="#687583" side={T.DoubleSide} />
			</mesh>
			<mesh geometry={bolts} position-z={z + 0.006}>
				<meshStandardMaterial {...brushed} color="#d5d1bf" />
			</mesh>
		</group>
	)
}

/** An axial bridge in each side of the rotating carrier. Both receive
 * the radial cross-pin in drilled bosses, on the same ±Y line as the
 * two planet bores. Dimensions are shared by all three views. */
export function CarrierWeb({ side }: { side: number }) {
	const web = useMemo(() => {
		const w = G.carrierWall,
			z = G.carrierLength / 2
		const s = new T.Shape()
		s.moveTo(-1.65 * w, -z)
		s.lineTo(1.65 * w, -z)
		s.lineTo(1.65 * w, -0.013)
		s.quadraticCurveTo(2.5 * w, 0, 1.65 * w, 0.013)
		s.lineTo(1.65 * w, z)
		s.lineTo(-1.65 * w, z)
		s.lineTo(-1.65 * w, 0.013)
		s.quadraticCurveTo(-2.5 * w, 0, -1.65 * w, -0.013)
		s.closePath()
		const bore = new T.Path()
		bore.absarc(0, 0, G.planetAxleRadius + 0.00015, 0, Math.PI * 2, true)
		s.holes.push(bore)
		return new T.ExtrudeGeometry(s, {
			depth: w - 0.0007,
			curveSegments: 18,
			bevelEnabled: true,
			bevelThickness: 0.00035,
			bevelSize: 0.00029,
			bevelSegments: 2,
		})
			.translate(0, 0, -(w - 0.0007) / 2)
			.rotateX(Math.PI / 2)
	}, [])
	useOwnedResource(web)
	return (
		<group position-y={side * (G.carrierRadius - G.carrierWall / 2)}>
			<mesh geometry={web} castShadow>
				<meshStandardMaterial {...brushed} color="#798796" />
			</mesh>
			<mesh rotation-x={Math.PI / 2} position-y={(side * G.carrierWall) / 2}>
				<torusGeometry args={[G.planetAxleRadius + 0.0011, 0.00063, 8, 40]} />
				<meshStandardMaterial {...brushed} color="#c9b083" />
			</mesh>
		</group>
	)
}

export function AxleWitness({ side, end }: { side: number; end: number }) {
	const ring = G.halfshaftRadius
	const color = side < 0 ? '#73c5f1' : '#ffb468'
	const splines = useMemo(() => radialGeometry(new T.BoxGeometry(0.00126, 0.0012, 0.023), 28, ring), [ring])
	useOwnedResource(splines)
	return (
		<group rotation-y={side < 0 ? Math.PI : 0}>
			<mesh geometry={splines} position-z={end - 0.013}>
				<meshStandardMaterial {...brushed} color="#a7aeb4" />
			</mesh>
			<mesh position-z={end - 0.03}>
				<torusGeometry args={[ring, 0.0016, 10, 56]} />
				<meshStandardMaterial {...brushed} color="#555e69" />
			</mesh>
			<mesh position-z={end - 0.034}>
				<torusGeometry args={[ring, 0.0013, 10, 56]} />
				<meshStandardMaterial color={color} roughness={0.51} emissive={color} emissiveIntensity={0.22} />
			</mesh>
			<mesh position-z={end + 0.0002}>
				<ringGeometry args={[0.004, ring * 0.91, 48]} />
				<meshStandardMaterial {...brushed} color="#788897" />
			</mesh>
			<mesh position={[ring, 0.0001, (end + 0.012) / 2]}>
				<boxGeometry args={[0.00043, 0.0038, end - 0.09]} />
				<meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.35} roughness={0.45} />
			</mesh>
		</group>
	)
}
