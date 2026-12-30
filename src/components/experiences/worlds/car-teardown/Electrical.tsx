import { useRef, type ReactNode, type RefObject } from 'react'
import * as T from 'three'
import { useFrame } from './animation'
import { AUXILIARY_TEARDOWN_GEOMETRY as A, CHASSIS_GEOMETRY as G, VEHICLE_SPEC as S } from './vehicle-spec'
import { TeardownPart, useTeardown } from './TeardownPart'
import { BakedPart, ElectricalMeshes, useElectricalMeshes, type XYZ } from './ElectricalMeshes'
import { battery, ecu, fuseBox } from './electrical-modules'
import { alternator, alternatorPulley, ignitionCoil, starter } from './electrical-machines'
import { headlamp, taillamp } from './electrical-lamps'
import { harness } from './electrical-harness'
import { ELECTRICAL_INSTALL as I } from './electrical-install'

const E = A.electrical,
	M = S.engine.geometry
const halfPi = Math.PI / 2
const pose = (x: number, y: number, z: number) => new T.Quaternion().setFromEuler(new T.Euler(x, y, z))
const seated = new T.Quaternion()
const rearFacing = pose(0, Math.PI, 0)
const bench = {
	alternator: pose(0.35, -0.24, 0.72),
	starter: pose(0.28, -0.18, 0.37),
	coil: pose(-1.28, Math.PI, 0),
	lamp: pose(0.58, -halfPi, halfPi),
}

/** TeardownPart measures the final flat pose at layout. Only after that do
 * we turn a unit as it leaves the car. A zero slider retains the exact
 * vehicle orientation, including the rear-facing lamps and plug sockets. */
function BenchPose({
	position,
	installed = seated,
	laidOut,
	children,
}: {
	position: XYZ
	installed?: T.Quaternion
	laidOut: T.Quaternion
	children: ReactNode
}) {
	const group = useRef<T.Group>(null)
	const { assembly, amount } = useTeardown()
	const flat = assembly?.id === 'knolling'
	useFrame(() => {
		if (flat && group.current) group.current.quaternion.slerpQuaternions(installed, laidOut, T.MathUtils.smoothstep(amount, 0.08, 0.92))
	}, -1.6) // Update the silhouette before JourneyCamera samples it at -1.5.
	return (
		<group ref={group} position={position} quaternion={flat ? laidOut : installed}>
			{children}
		</group>
	)
}

export function Electrical({ angleRef, detailed = false }: { angleRef?: RefObject<number>; detailed?: boolean }) {
	return (
		<>
			<TeardownPart id="electrical-battery">
				<group position={S.electrical.batteryPosition} userData={{ partId: 'battery' }}>
					<ElectricalMeshes make={battery} />
				</group>
			</TeardownPart>
			<TeardownPart id="electrical-ecu">
				<group position={G.ecuPosition} userData={{ partId: 'ecu' }}>
					<ElectricalMeshes make={ecu} />
				</group>
			</TeardownPart>
			<TeardownPart id="electrical-fuse">
				<group position={G.fusePosition} userData={{ partId: 'fuse-box' }}>
					<ElectricalMeshes make={fuseBox} />
				</group>
			</TeardownPart>
			<TeardownPart id="electrical-harness">
				<group userData={{ partId: 'wiring-harness' }}>
					<ElectricalMeshes make={harness} />
				</group>
			</TeardownPart>
			{detailed && (
				<>
					<Accessories angleRef={angleRef} />
					<Coils />
					<Lamps front />
					<Lamps front={false} />
				</>
			)}
		</>
	)
}

function Accessories({ angleRef }: { angleRef?: RefObject<number> }) {
	const pulley = useRef<T.Group>(null)
	useFrame(() => {
		if (pulley.current && angleRef) pulley.current.rotation.x = T.MathUtils.degToRad(angleRef.current) * S.electrical.alternatorPulleyRatio
	})
	return (
		<>
			<TeardownPart id="electrical-alternator">
				<BenchPose position={I.alternator} laidOut={bench.alternator}>
					<group userData={{ partId: 'alternator' }}>
						<ElectricalMeshes make={alternator} />
						<group ref={pulley} position-x={I.shaftOffset} userData={{ partId: 'alternator-pulley' }}>
							<ElectricalMeshes make={alternatorPulley} />
						</group>
					</group>
				</BenchPose>
			</TeardownPart>
			<TeardownPart id="electrical-starter">
				<BenchPose position={I.starter} laidOut={bench.starter}>
					<group userData={{ partId: 'starter' }}>
						<ElectricalMeshes make={starter} />
					</group>
				</BenchPose>
			</TeardownPart>
		</>
	)
}

function Coils() {
	const batches = useElectricalMeshes(ignitionCoil)
	return (
		<TeardownPart id="electrical-coils">
			{I.coils.map(({ cylinder, center }) => (
				<BenchPose key={cylinder} position={center} laidOut={bench.coil}>
					<group position-y={-M.coilHeight / 2} userData={{ partId: `ignition-coil-${cylinder}` }}>
						<BakedPart batches={batches} />
					</group>
				</BenchPose>
			))}
		</TeardownPart>
	)
}

function Lamps({ front }: { front: boolean }) {
	const batches = useElectricalMeshes(front ? headlamp : taillamp)
	const x = front ? E.lampFrontX : E.lampRearX
	const offset = front ? E.frontLights : E.rearLights
	return (
		<>
			{[-1, 1].map((side, i) => (
				<TeardownPart
					key={side}
					id={front ? 'electrical-headlights' : 'electrical-taillights'}
					representative={side > 0}
					anchor={[x, E.lampY, side * E.lampZ]}
					offset={[offset[0], offset[1], side * offset[2]]}
				>
					<BenchPose position={[x, E.lampY, side * E.lampZ]} installed={front ? seated : rearFacing} laidOut={bench.lamp}>
						<group scale-z={front ? side : -side} userData={{ partId: `${front ? 'headlight' : 'taillight'}-${i + 1}` }}>
							<BakedPart batches={batches} />
						</group>
					</BenchPose>
				</TeardownPart>
			))}
		</>
	)
}
