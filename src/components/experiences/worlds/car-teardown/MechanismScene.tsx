import {useRoadPrograms} from './road-programs'
import {AnimationScope} from './animation'
import {guardHiddenGroup} from './visibility'
import {useGearSet} from './gear-set'
import {RollingWheel, SuspensionRig} from './RoadLab'
import {createBrakeState} from './brake-model'
import {EngineBayHardware, MountingFrames} from './AssemblyHardware'
import {FixtureMeshes} from './CombustionFittings'
import {descentStand} from './descent-stand'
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
import {Wheel, Wheels} from './Wheels'
import type {SceneProps} from './Scene'
import {systemOffset} from './parts'

/** Loaded after the first request to open the car; no CAD or chassis code on entry. */
export default function MechanismScene(p: SceneProps) {
	useRoadPrograms(p.place)
	const selected = p.selected
	const trainVisible = p.descentView !== 'disc'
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
				<group name="system-drivetrain" visible={trainVisible} onUpdate={guardHiddenGroup} position={selected ? [0, 0, 0] : systemOffset('drivetrain', p.explode)}>
					<AnimationScope.Provider value={trainVisible}>
						<Transmission
							train={train}
							view={p.place === 'gear' || p.place === 'shaft' || p.descent ? p.transmissionView : 'assembly'}
							ownFlywheel={selected === 'drivetrain' && p.place !== 'shaft' && !p.descent}
							stateRef={p.transmissionRef}
							xray={selected === 'drivetrain'}
							assembly={p.assembly?.id}
							steeringRef={p.mechanisms.steeringRef}
						/>
					</AnimationScope.Provider>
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
			{p.descent ? <DescentAxles p={p} spin={rearSpin} /> :
				selected === 'drivetrain' && p.transmissionView === 'path' && <Wheels axle="rear" rearSpinRef={rearSpin} driven walkRef={p.walkRef} />}
		</TeardownAssembly>
	)
}

/** Remove the two near wheels so the pads and iron stay in sight. The
 * opposite pair still rotates, driven by the very same measured travel. */
function DescentAxles({ p, spin }: { p: SceneProps; spin: { current: number } }) {
	const rig = useRef<T.Group>(null)
	const probe = useMemo(() => new T.Vector3(), [])
	const { frontAxleX, rearAxleX } = S.dimensions
	const { radius, frontTrack } = S.wheels
	const visible = p.descentView !== 'engine' && p.descentView !== 'axle'
	useFrame(({ camera, size: { width, height } }) => {
		const pins = p.descentPins.current
		if (!pins || !rig.current) return
		const place = (index: number, x: number, y: number, z: number) => {
			const pin = pins.children[index] as HTMLElement | undefined
			if (!pin) return
			probe.set(x, y, z).applyMatrix4(rig.current!.matrixWorld).project(camera)
			const u = (1 + probe.x) * width / 2
			const v = (1 - probe.y) * height / 2
			const off = probe.z > 1 || probe.z < 0 || u < 24 || u > width - 24 || v < 74 || v > height - 140
			pin.style.visibility = off ? 'hidden' : 'visible'
			pin.style.transform = 'translate(' + Math.round(u) + 'px,' + Math.round(v) + 'px)'
		}
		place(0, 1.56, .61, .04)
		place(1, frontAxleX - .08, radius, frontTrack / 2)
		place(2, rearAxleX, radius, 0)
	}, .42)
	return (
		<group name="descent-axles" ref={rig} visible={visible} onUpdate={guardHiddenGroup}>
			<AnimationScope.Provider value={visible}>
				<group name="descent-cradle" visible={p.descentView !== 'disc'} onUpdate={guardHiddenGroup}>
					<MountingFrames />
					<FixtureMeshes make={descentStand} />
					<Wheel axle="front" side={-1} spinRef={spin} />
					<Wheel axle="rear" side={-1} spinRef={spin} />
				</group>
				<BrakeMechanism stateRef={p.mechanisms.brakeRef} closeup={p.descentView === 'disc'} stand />
			</AnimationScope.Provider>
		</group>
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
