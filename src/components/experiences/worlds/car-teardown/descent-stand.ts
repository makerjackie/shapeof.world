import type { Fittings, Point } from './CombustionFittings'
import { BRAKE_GEOMETRY as B, CHASSIS_GEOMETRY as C, VEHICLE_SPEC as S } from './vehicle-spec'

/** A static cradle in the same pale plaster as the cut castings, so that only working parts look
 * like metal. It holds the cutaway, using the existing axle centres and
 * suspension hard points. No driven front axle. The uprights pick up the
 * backs of the two exposed hubs, leaving the friction faces unobstructed. */
export function descentStand(p: Fittings) {
	const { rail, armRadius } = C
	const { frontAxleX: front, rearAxleX: rear } = S.dimensions
	const { radius: y } = S.wheels
	for (const side of [-1, 1]) {
		const z = side * rail.z
		p.box('plaster', [0, rail.y, z], [rail.length, rail.height, rail.width], .013)
		p.box('plaster', [0, rail.y - rail.height / 2, z], [rail.length, .009, rail.width + .014], .003)
		for (const x of [front, rear]) {
			const isFront = x === front
			const top = isFront ? C.frontTop : C.rearTop
			const wheel = side * (isFront ? S.wheels.frontTrack : S.wheels.rearTrack) / 2
			const back = wheel - side * B.rotorHatDepth * 1.6
			const upright = back - side * .024
			p.cap('plaster', [x, y, upright], 'z', .05, .033)
			p.box('plaster', [x, y, upright], [.06, .17, .034], .009)
			const strut: Point = [x, y + .055, upright]
			const mount: Point = [x, top.y, side * top.z]
			// The tower and lower wishbone share the same two mounting feet.
			for (const sign of [-1, 1]) {
				const foot: Point = [x + .18 * sign, rail.y, z]
				p.span('plaster', foot, mount, .018)
				p.span('plaster', foot, [x, y - .07, upright], armRadius)
				p.cap('plaster', foot, 'x', .034, .076)
				p.cap('plaster', [foot[0], rail.y + .047, z], 'y', .016, .012, 6)
				if (!isFront) p.span('plaster', [foot[0], rail.y + .036, z], strut, .013)
			}
			p.cap('plaster', mount, 'y', .075, .021)
			p.cap('plaster', [x, top.y + .016, mount[2]], 'y', .047, .016)
			p.cap('plaster', [x, top.y + .025, mount[2]], 'y', .021, .014, 6)
			const along = (t: number): Point => [x, strut[1] + (top.y - strut[1]) * t, upright + (mount[2] - upright) * t]
			p.span('plaster', strut, along(.58), C.damperRadius)
			p.span('plaster', along(.58), mount, .012)
			// Tilt the coil with the damper. Its visual scale stays fixed in
			// this experiment because pitch and load transfer are omitted.
			const rise = top.y - strut[1], width = mount[2] - upright
			const length = Math.hypot(rise, width)
			const coil: Point[] = []
			const turns = isFront ? 6 : 5
			for (let j = 0; j <= turns * 14; j++) {
				const t = j / (turns * 14)
				const a = t * Math.PI * 2 * turns
				const at = along(.21 + .75 * t)
				const dz = Math.cos(a) * C.springRadius / length
				coil.push([x + Math.sin(a) * C.springRadius, at[1] - dz * width, at[2] + dz * rise])
			}
			p.hose('plaster', coil, C.springWire, 0, coil.length)
			for (const t of [.21, .96]) p.span('plaster', along(t - .016), along(t + .016), .063)
		}
		for (const x of [rear - .18, rear + .18, front - .18, front + .18]) {
			p.span('plaster', [x, rail.y, z], [x, .19, .36 * side], .025)
		}
	}
	// Tie the open tunnel together below the shaft, leaving its travel clear.
	for (const x of [-.76, .46]) p.box('plaster', [x, .214, 0], [.093, .052, rail.z * 2], .009)
	const [bx, by, bz] = B.boosterPosition
	const [ax, ay, az] = B.absPosition
	p.span('plaster', [bx - .05, rail.y, -rail.z], [bx - .05, by, bz], .026)
	p.box('plaster', [bx - .047, by, bz], [.016, .143, .15], .007)
	p.span('plaster', [B.pedalPivot[0], B.pedalPivot[1], bz], [bx, by, bz], .012)
	p.box('plaster', [ax, rail.y + .04, az], [.136, .035, .12], .009)
	p.span('plaster', [ax, rail.y + .04, az], [ax, ay, az], .032)
}
