import * as T from 'three'
import {group} from './edrive-geometry'
import {inverter} from './edrive-inverter'
import {motor} from './edrive-motor'
import {transmission} from './edrive-transmission'
import type {DrivePose} from './edrive-kinematics'

export type {DrivePose} from './edrive-kinematics'

export function createDrive() {
	const root = new T.Group()
	root.name = 'Rear e-axle'
	const drawing = group(root, 'e-axle · mm')
	drawing.scale.setScalar(.001)
	const turnMotor = motor(drawing)
	const driveWheels = transmission(drawing)
	const switchPhases = inverter(drawing)
	function update(state: DrivePose) {
		turnMotor(state)
		driveWheels(state)
		switchPhases(state)
	}
	update({wheelAngle:0, motorAngle:0, power:0, torque:0, heat:0, cut:0, open:0, split:0, field:0})
	return {root,update}
}
