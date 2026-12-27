import { VEHICLE_SPEC as S, SUSPENSION_GEOMETRY as G } from './vehicle-spec'
import { suspensionBump } from './suspension-model'

/** Right side view. Points at the bottom have velocity −v relative to
 * the hub, exactly matching the road in this vehicle-fixed frame. */
export function tyreMark(angle: number) {
	const a = angle % (Math.PI * 2),
		r = S.wheels.radius
	return { x: r * Math.sin(a), y: r * (1 + Math.cos(a)), roadOffset: r * angle }
}
export function bumpAtX(x: number, distance: number, kmh: number, height: number) {
	return suspensionBump(x + distance - (G.firstContactTime * kmh) / 3.6, height)
}
