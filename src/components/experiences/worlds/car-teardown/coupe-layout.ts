import { systemProgress, type Point3, type SystemId } from './parts'
import { VEHICLE_SPEC as S } from './vehicle-spec'
import { ASSET_INSTALL } from './asset-config'

/** One transform per rigid assembly. Shared by the mesh, the labels and the
 * camera hand-off. Only the presentation changes, never a hinge or RPM. */
const { wheels, dimensions, explosion } = S
// Construction sections are in the original rig coordinates. Only the drawn
// stations are pulled in to the new fenders. The numerical model stays intact.
export const LATERAL = 0.836
export const track = { front: wheels.frontTrack * LATERAL, rear: wheels.rearTrack * LATERAL }
const shell = 3.113
const cabin = 1.53
const engine = 1.51
const arm = (t: number, start: number, end: number) => {
	const x = Math.max(0, Math.min(1, (t - start) / (end - start)))
	return x * x * (3 - 2 * x)
}

export function coupeSystem(name: string): SystemId {
	if (name.startsWith('Wheel') || name === 'Suspension') return 'chassis'
	if (name.startsWith('Disc')) return 'brakes'
	if (name === 'Transmission') return 'drivetrain'
	if (name === 'Mounts') return 'powertrain'
	if (name === 'Steering' || name === 'Handwheel') return 'steering'
	if (name === 'Electrical') return 'electrical'
	return 'body'
}

export function coupeOffset(name: string, amount: number): Point3 {
	const s = name.endsWith('L') ? -1 : 1
	const t = systemProgress(coupeSystem(name), amount)
	if (name.startsWith('Wheel')) return [0, 0, s * (explosion.wheelOutward + 0.26) * arm(amount, 0.08, 0.81)]
	if (name.startsWith('Disc')) return [0, 0, s * explosion.brakeOutward * t]
	switch (name) {
		case 'Suspension':
			return [0, 0, 0]
		case 'Electrical':
			return [0, 0.935 * t, 0.14 * t]
		case 'Handwheel':
		case 'Steering':
			return [0.612 * t, 0.233 * t, -0.28 * t]
		case 'Transmission':
			return [0, 0.193 * t, 0]
		// Let the loom and impact bar rise past the cam cover first.
		case 'Mounts':
			return [engine * t * arm(amount, 0.155, 0.45), 0, 0]
		case 'Cabin':
		case 'Underpan':
		case 'Seats':
		case 'FloorMats':
		case 'Dashboard':
		case 'BrakePedal':
		case 'Accelerator':
		case 'Cell':
			return [0, cabin * t, 0]
		case 'Hood':
			return [0, shell * t + 0.22 * arm(amount, 0.39, 1), 0]
		case 'Hatch':
			return [0, shell * t, 0]
		case 'MirrorR':
		case 'MirrorL':
		case 'DoorGlassR':
		case 'DoorGlassL':
		case 'DoorL':
		case 'DoorR':
			return [0, shell * t, 0.555 * s * arm(amount, 0.075, 0.9)]
		default:
			return [0, shell * t, 0]
	}
}

const anchors: Record<SystemId, [string, Point3]> = {
	body: ['DoorR', [-0.556, 0.753, 1.09]],
	electrical: ['Electrical', [...S.electrical.batteryPosition]],
	powertrain: ['Mounts', [ASSET_INSTALL.engineCenterX, 0.608, 0.176]],
	drivetrain: ['Transmission', [1.21, S.transmission.axisY + 0.023, 0.074]],
	steering: ['Steering', [0.067, 0.807, 0]],
	chassis: ['Suspension', [dimensions.rearAxleX + 0.13, 0.67, 0.5]],
	brakes: ['DiscFrontR', [dimensions.frontAxleX, wheels.radius, wheels.frontTrack / 2]],
}
export function coupeAnchor(id: SystemId, t: number): Point3 {
	const [part, p] = anchors[id]
	const [x, y, z] = coupeOffset(part, t)
	const scale = part === 'Mounts' || part === 'Transmission' ? 1 : LATERAL
	return [p[0] + x, p[1] + y, p[2] * scale + z]
}
