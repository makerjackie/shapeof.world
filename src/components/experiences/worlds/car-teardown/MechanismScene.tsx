import {useRoadPrograms} from './road-programs'
import {useGearSet} from './gear-set'
import {RollingWheel, SuspensionRig} from './RoadLab'
import {createBrakeState} from './brake-model'
import {EngineBayHardware} from './AssemblyHardware'
import {useFrame} from '@react-three/fiber'
import {useMemo, useRef} from 'react'
import {benchParts} from './subassemblies'
import * as T from 'three'
import {SuspensionMechanism} from './SuspensionMechanism'
import {SteeringMechanism} from './SteeringMechanism'
import {BrakeMechanism} from './BrakeMechanism'
import {Transmission} from './Transmission'
import {Chassis, Brakes, Steering, Electrical as ElectricalOverview} from './Systems'
import {Electrical} from './Electrical'
import {TeardownAssembly} from './TeardownPart'
import {BrakeCorner} from './BrakeMechanism'
import {VEHICLE_SPEC as S} from './vehicle-spec'
import {Wheels} from './Wheels'
import type {SceneProps} from './Scene'
import {systemOffset} from './parts'

/** Loaded after the first request to open the car; no CAD or chassis code on entry. */
export default function MechanismScene(p: SceneProps) {
	useRoadPrograms(p.place)
	const selected = p.selected
	const train = useGearSet(p.place,selected === 'drivetrain')
	const parts = useMemo(() => p.place === 'workshop' ? benchParts(selected,p.assembly) : [],[p.place,p.assembly,selected])
	const rearSpin = useRef(0)
	useFrame(() => { rearSpin.current = p.transmissionRef.current.wheelAngle }, -1)
	return (
		<TeardownAssembly
			system={p.selected}
			amount={p.partsExplode}
			parts={parts}
			assembly={p.assembly}
			hovered={p.hoveredPart}
			selected={p.selectedPart}
			anchorsRef={p.partAnchorsRef}
			onHover={p.onHoverPart}
			onSelect={p.onSelectPart}
		>
			{selected === 'powertrain' && p.engineView === 'bay' && <EngineBayHardware />}
			{(!selected || selected === 'drivetrain') && (
				<group name="system-drivetrain" position={selected ? [0, 0, 0] : systemOffset('drivetrain', p.explode)}>
					<Transmission
						train={train}
						view={p.place === 'gear' || p.place === 'shaft' ? p.transmissionView : 'assembly'}
						ownFlywheel={selected === 'drivetrain' && p.place !== 'shaft'}
						stateRef={p.transmissionRef}
						xray={selected === 'drivetrain'}
						assembly={p.assembly?.id}
						steeringRef={p.mechanisms.steeringRef}
					/>
				</group>
			)}
			{(!selected || selected === 'chassis') && (
				<group name="system-chassis">
					{selected === 'chassis' ? (
						<SuspensionMechanism corner={p.place === 'spring'} stateRef={p.mechanisms.suspensionRef} assembly={p.assembly?.id} />
					) : (
						<Chassis />
					)}
					{p.place === 'spring' && <><SuspensionBrake p={p} /><SuspensionRig spring={p.mechanisms.suspensionRef}/></>}
				</group>
			)}
			{!selected && (
				<group name="system-steering" position={systemOffset('steering',p.explode)}>
					<Steering />
				</group>
			)}
			{!selected && (
				<group name="system-electrical" position={systemOffset('electrical',p.explode)}>
					<ElectricalOverview />
				</group>
			)}
			{p.place === 'tyre' && <RollingWheel steer={p.mechanisms.steeringRef}/>}
			{selected === 'steering' && p.place !== 'tyre' && (
				<group name="system-steering">
					<SteeringMechanism
						inspection={p.place === 'workshop'}
						stateRef={p.mechanisms.steeringRef}
						showConstruction={p.mechanisms.steeringView === 'top'}
						closeup={p.mechanisms.steeringView === 'differential'}
						assembly={p.assembly?.id}
					/>
				</group>
			)}
			{(!selected || selected === 'brakes') && (
				<group name="system-brakes">
					{selected === 'brakes' ? (
						<BrakeMechanism stateRef={p.mechanisms.brakeRef} closeup={p.mechanisms.brakeView === 'caliper'} assembly={p.assembly?.id} />
					) : (
						<Brakes explode={p.explode} />
					)}
				</group>
			)}
			{selected === 'electrical' && (
				<group name="system-electrical">
					<Electrical detailed angleRef={p.unwrappedAngleRef} />
				</group>
			)}
			{selected === 'drivetrain' && p.transmissionView === 'path' && <Wheels axle="rear" rearSpinRef={rearSpin} />}
		</TeardownAssembly>
	)
}

function SuspensionBrake({p}: {p: SceneProps}) {
	const ref = useRef<T.Group>(null)
	const free = useRef(createBrakeState(0))
	useFrame(() => {
		free.current.wheelAngle = p.mechanisms.suspensionRef.current.wheelAngle
		if (ref.current) ref.current.position.y = S.wheels.radius + p.mechanisms.suspensionRef.current.front.wheel
	})
	return (
		<group ref={ref} position={[S.dimensions.frontAxleX, S.wheels.radius, S.wheels.frontTrack / 2]}>
			<BrakeCorner front stateRef={free} index={2} compact />
		</group>
	)
}
