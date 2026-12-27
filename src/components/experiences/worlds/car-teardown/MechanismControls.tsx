import {useRef} from 'react'
import type {Pose} from './share-pose'
import type {Setup} from './journey'

/** The scene, instruments and audio all observe the same mutable simulation. */
export function useMechanisms(s: Setup, restart: number, initial: Pose) {
	const steeringRef = useRef(initial.steer)
	const brakeRef = useRef(initial.brake)
	const suspensionRef = useRef(initial.spring)
	const steeringView = s.place === 'diff' ? 'differential' : s.place === 'turn' && !s.alternate ? 'top' : 'perspective'
	const brakeView = s.place === 'brake' && !s.alternate ? 'caliper' : 'overview'
	return {
		steeringRef, brakeRef, suspensionRef, steeringView, brakeView,
		wheelAngle: s.wheel, steeringSpeed: s.sspd, pedalForce: s.pedal, brakeSpeed: s.bspd, brakeRestart: restart,
		suspensionSpeed: s.vspd, bumpHeight: s.bump, damping: s.damp, suspensionRestart: restart,
	}
}
export type Mechanisms = ReturnType<typeof useMechanisms>
