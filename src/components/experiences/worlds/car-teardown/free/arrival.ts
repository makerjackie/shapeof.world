import * as T from 'three'
import { coupeOffset } from '../coupe-layout'
import type { FreeCar } from './model'
import { place, position, rollAngle } from './motion'
import { halfPi, smooth, type Frame } from './camera'
import { kind, pieces } from './inventory'

export function previousFrame(camera: T.PerspectiveCamera, distance: number): Frame {
	const direction = camera.getWorldDirection(new T.Vector3())
	const v = camera.view
	const s = new T.Spherical().setFromVector3(direction.clone().negate())
	const fov = camera.getEffectiveFOV()
	return {
		cx: v?.enabled ? .5 - v.offsetX/v.fullWidth : .5,
		cy: v?.enabled ? .5 - v.offsetY/v.fullHeight : .5,
		yaw: s.theta, pitch: halfPi-s.phi, fov, span: 2 * distance * Math.tan(fov * Math.PI / 360),
		centre: camera.position.clone().addScaledVector(direction, distance),
	}
}

// Match the installed crank centre at the exact frame where the last
// piston slides in. Bring the rolling chassis from behind the left edge
// of the lens and lower the outer skin after the mounts have seated.
const axle = new T.Vector3(0,0,1)
export function arrive(car: FreeCar, t: number, start: number, engine: boolean, distance: number) {
	const shift = engine ? -distance * (1 - smooth((t + .08) / .68)) : 0
	// Carry the raised panels in behind the axles. Keeping them just
	// above the roof stays clear of the top bar on a short screen.
	const trail = engine ? 2.4 * (1 - smooth((t - .08) / .49)) : 0
	const shell = 1.54 * (1 - smooth((t - .47) / .50))
	const carry = 1 - smooth((t - .095) / .58)
	const height = .71 * Math.sin(Math.PI * smooth(t / .74))
	car.body.position.set(shift,0,0)
	for (const id of pieces) {
		const part = car.parts[id]
		const pose = position(part, undefined, 0)
		pose.p.x += shift
		switch (kind(id)) {
			case 'engine':
				if (engine) {
					pose.p.x += coupeOffset('Mounts',start)[0] * carry - shift
					pose.p.y += height
				}
				break
			case 'wheel': case 'nuts': case 'rotor':
				pose.q.setFromAxisAngle(axle,rollAngle(shift))
				break
			case 'airbox': case 'cooler': case 'battery':
				pose.p.x -= trail
				pose.p.y += shell * (1 - smooth((t - .48) / .27))
				break
			case 'bumper': case 'hood': case 'hatch': case 'door': case 'mirror': case 'flank':
			case 'glass': case 'lamp': case 'roof': case 'wiper':
				pose.p.x -= trail
				pose.p.y += shell
				break
		}
		place(part,pose)
	}
	car.motor.visible = t < 1
}
