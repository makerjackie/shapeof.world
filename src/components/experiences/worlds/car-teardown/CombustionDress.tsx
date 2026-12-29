import { memo, useEffect, useMemo } from 'react'
import * as T from 'three'
import { RoundedBox } from '@react-three/drei'
import { CYLINDERS, ENGINE_CENTER_X, cylinderX } from './engine-geometry'
import { mergeOwned } from './repeated-geometry'
import { FixtureMeshes } from './CombustionFittings'
import { exhaustHardware, intakeHardware, timingGuard } from './combustion-induction'
import type { CADLanes } from './combustion-model'
import { coverWells, filterHardware, headWells, plugAssemblies } from './combustion-ignition'

type Point = [number, number, number]
const hoseMaterial = { color: '#191817', roughness: 0.62, metalness: 0.06 }
const zinc = { color: '#c5c3c0', roughness: 0.29, metalness: 0.85 }
const ferrule = { color: '#895833', metalness: 0.72, roughness: 0.36 }

function tubing(path: Point[], radius: number) {
	return new T.TubeGeometry(new T.CatmullRomCurve3(path.map((p) => new T.Vector3(...p))), 28, radius, 9, false)
}

function ignitionLoom() {
	const branches = CYLINDERS.map((c) => {
		const x = cylinderX(c) - ENGINE_CENTER_X
		return tubing(
			[
				[x + 0.009, 0.424, -0.08],
				[x, 0.43, -0.064],
				[x, 0.428, -0.041],
				[x, 0.428, -0.016],
			],
			0.0035,
		)
	})
	return mergeOwned([
		...branches,
		tubing(
			[
				[-0.21, 0.414, -0.094],
				[-0.192, 0.423, -0.081],
				[0, 0.424, -0.08],
				[0.18, 0.424, -0.08],
				[0.203, 0.414, -0.101],
			],
			0.0063,
		),
	])
}

function loomClips() {
	return mergeOwned([
		...CYLINDERS.map((c) =>
			new T.CylinderGeometry(0.005, 0.005, 0.006, 16).rotateX(Math.PI / 2).translate(cylinderX(c) - ENGINE_CENTER_X, 0.428, -0.025),
		),
		...[-0.09, 0, 0.09].map((x) => new T.CylinderGeometry(0.007, 0.007, 0.006, 16).rotateZ(Math.PI / 2).translate(x, 0.424, -0.08)),
	])
}

const Loom = memo(function Loom() {
	const harness = useMemo(ignitionLoom, [])
	const clips = useMemo(loomClips, [])
	useEffect(
		() => () => {
			harness.dispose()
			clips.dispose()
		},
		[harness, clips],
	)
	return (
		<group userData={{ teardownId: 'ignition-coils' }}>
			<FixtureMeshes make={plugAssemblies} />
			<mesh geometry={harness}>
				<meshStandardMaterial {...hoseMaterial} />
			</mesh>
			<mesh geometry={clips}>
				<meshStandardMaterial {...zinc} />
			</mesh>
			{CYLINDERS.map((c) => (
				<group key={c} position={[cylinderX(c) - ENGINE_CENTER_X, 0.428, 0]}>
					<RoundedBox args={[0.036, 0.027, 0.039]} radius={0.005} smoothness={2}>
						<meshStandardMaterial color="#262422" roughness={0.44} />
					</RoundedBox>
					<mesh position-y={0.014}>
						<boxGeometry args={[0.02, 0.002, 0.024]} />
						<meshStandardMaterial color="#4e4b48" metalness={0.4} roughness={0.36} />
					</mesh>
					<mesh position-y={-0.0265}>
						<cylinderGeometry args={[0.009, 0.008, 0.03, 16]} />
						<meshStandardMaterial {...hoseMaterial} />
					</mesh>
					<mesh position-y={-0.04}>
						<cylinderGeometry args={[0.0088, 0.0088, 0.004, 16]} />
						<meshStandardMaterial {...ferrule} />
					</mesh>
				</group>
			))}
		</group>
	)
})

// The radiator and the hoses form one mounted assembly. Both hoses end at
// actual joints, and leave with the radiator in the isolated engine view.
const CoolantHoses = memo(function CoolantHoses() {
	const geometry = useMemo(
		() =>
			mergeOwned([
				tubing(
					[
						[0.242, 0.285, -0.09],
						[0.278, 0.285, -0.09],
						[0.344, 0.267, -0.149],
						[0.428, 0.235, -0.182],
						[0.495, 0.235, -0.182],
					],
					0.014,
				),
				tubing(
					[
						[0.242, 0.086, 0.089],
						[0.274, 0.086, 0.089],
						[0.354, 0.081, 0.17],
						[0.426, 0.064, 0.197],
						[0.495, 0.064, 0.197],
					],
					0.013,
				),
			]),
		[],
	)
	const clamps = useMemo(
		() =>
			mergeOwned(
				[
					[0.26, 0.285, -0.09, 0.015],
					[0.473, 0.235, -0.182, 0.015],
					[0.26, 0.086, 0.089, 0.014],
					[0.473, 0.064, 0.197, 0.014],
				].map(([x, y, z, r]) => new T.CylinderGeometry(r, r, 0.009, 20).rotateZ(Math.PI / 2).translate(x, y, z)),
			),
		[],
	)
	useEffect(
		() => () => {
			geometry.dispose()
			clamps.dispose()
		},
		[geometry, clamps],
	)
	return (
		<group userData={{ teardownId: 'engine-block' }}>
			<mesh geometry={geometry}>
				<meshStandardMaterial {...hoseMaterial} />
			</mesh>
			<mesh geometry={clamps}>
				<meshStandardMaterial {...zinc} />
			</mesh>
		</group>
	)
})

export function CombustionDress({ bay, offsets }: { bay: boolean; offsets: CADLanes }) {
	return (
		<group name="engine-hoses-and-wiring">
			<group position={offsets['ignition-coils']}>
				<Loom />
			</group>
			<group position={offsets['cam-cover']} userData={{ teardownId: 'cam-cover' }}>
				<FixtureMeshes make={coverWells} />
			</group>
			<group position={offsets['cylinder-head']} userData={{ teardownId: 'cylinder-head' }}>
				<FixtureMeshes make={headWells} />
			</group>
			<group position={offsets['oil-filter']} userData={{ teardownId: 'oil-filter' }}>
				<FixtureMeshes make={filterHardware} />
			</group>
			<group position={offsets['intake-manifold']} userData={{ teardownId: 'intake-manifold' }}>
				<FixtureMeshes make={intakeHardware} />
			</group>
			<group position={offsets['exhaust-manifold']} userData={{ teardownId: 'exhaust-manifold' }}>
				<FixtureMeshes make={exhaustHardware} />
			</group>
			{bay && (
				<>
					<CoolantHoses />
					<group userData={{ teardownId: 'timing-cover' }}>
						<FixtureMeshes make={timingGuard} />
					</group>
				</>
			)}
		</group>
	)
}
