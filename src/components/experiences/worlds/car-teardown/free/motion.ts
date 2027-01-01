import * as T from 'three'
import { halfPi, smooth } from './camera'
import { carriedBy, heavy, kind, type Layout, type Piece, type Spot } from './layout'
import { returnTime } from './choreography'
import { positionNuts } from './hardware'
import type { Part } from './model'
import { VEHICLE_SPEC } from '../vehicle-spec'

const radius = VEHICLE_SPEC.wheels.radius
const lengthAxis = new T.Vector3(1, 0, 0), up = new T.Vector3(0, 1, 0), axle = new T.Vector3(0, 0, 1)
const identity = new T.Quaternion()
export type Pose = { p: T.Vector3; q: T.Quaternion; spread: number; tidy?: number; fall?: number }
export type Move = 'set' | 'slide' | 'fit' | 'resist' | 'tip' | 'display' | 'collect'
export type Flight = {
	from: Pose; to: Pose; mode: Move; elapsed: number; time: number; roll: number; hit: boolean; landed: boolean
}

export const supportHeight = .072
export function raised(layout: Layout) {
	return Object.keys(layout.floor).some(id => id.startsWith('nuts')) ? supportHeight : 0
}

export function position(part: Part, spot: Spot | undefined, lift: number, tidy = false): Pose {
	if (!spot) return { p: part.home.clone().addScaledVector(up, lift), q: identity.clone(), spread: 0 }
	const door = kind(part.id) === 'door'
	const q = part.flat.clone()
	// Rest on the lower hem and keep the fitted pane above the floor.
	if (door) q.premultiply(new T.Quaternion().setFromAxisAngle(lengthAxis, .026 * part.outward.z))
	q.premultiply(new T.Quaternion().setFromAxisAngle(up, (spot[2] ?? 0) * halfPi))
	const p = new T.Vector3(spot[0], part.half.y + (door ? .012 : .002), spot[1])
	return { p, q, spread: 1, tidy: +tidy, fall: 1 }
}
export function current(part: Part): Pose {
	return { p: part.root.position.clone(), q: part.root.quaternion.clone(), spread: part.root.userData.spread ?? 0,
		tidy: part.root.userData.tidy ?? 0, fall: part.root.userData.fall ?? 1 }
}
export function place(part: Part, pose: Pose) {
	if (part.loom) {
		const out = pose.spread > .27
		part.loom.loose.visible = out
		part.loom.fitted.visible = !out
		const u = smooth((pose.spread - .27) / .73) * smooth(((pose.fall ?? 1) - .23) / .77)
		part.loom.loose.scale.set(.79+.21*u,1,.57+.43*u)
	}
	part.root.position.copy(pose.p)
	part.root.quaternion.copy(pose.q)
	const data = part.root.userData
	if (part.nuts && (data.spread !== pose.spread || data.tidy !== pose.tidy || data.fall !== pose.fall)) {
		positionNuts(part.nuts, pose.spread, 0, pose.tidy, pose.fall)
		data.tidy = pose.tidy
		data.fall = pose.fall
	}
	data.spread = pose.spread
}
export function blend(a: Pose, b: Pose, t: number): Pose {
	return { p: a.p.clone().lerp(b.p, t), q: a.q.clone().slerp(b.q, t), spread: T.MathUtils.lerp(a.spread, b.spread, t),
		tidy: T.MathUtils.lerp(a.tidy ?? 0, b.tidy ?? 0, t), fall: T.MathUtils.lerp(a.fall ?? 1, b.fall ?? 1, t) }
}

/** A rigid attachment to a moving parent, in the original v4 coordinates. */
export function carried(parent: Part, pose: Pose, part: Part): Pose {
	const p = part.home.clone().sub(parent.home).applyQuaternion(pose.q).add(pose.p)
	return { p, q: pose.q.clone(), spread: pose.spread }
}

export function onHinge(part: Part, pose: Pose, angle: number) {
	const side = part.outward.z
	const pivot = new T.Vector3(.556, pose.p.y, side * .765)
	const q = new T.Quaternion().setFromAxisAngle(up, angle * side)
	return { ...pose, p: pose.p.clone().sub(pivot).applyQuaternion(q).add(pivot), q }
}

export function contact(id: Piece) {
	return heavy(id) ? .67 : kind(id) === 'glass' ? .88 : kind(id) === 'nuts' ? .38 : .6
}
// The wheel pivots on the rounded shoulder. The shoulder stations here are
// mirrored around the tread, already including the transverse v4 scale.
export function rollingHeight(radians: number) {
	const c = Math.abs(Math.cos(radians)), s = Math.abs(Math.sin(radians))
	return Math.max(radius * c + .084 * s, .38 * c + .09865 * s, .374 * c + .1062 * s,
		.358 * c + .1146 * s, .338 * c + .1187 * s, .312 * c + .11955 * s)
}

export function rollAngle(displacement: number) { return -displacement / radius }

/** Move the seat upright through the side aperture. Its back clears the
 * roof before it tilts. Outside, go around the rear quarter to reach the
 * two pairs beside the rear wheels. The return follows precisely the same path. */
function throughDoor(part: Part, home: Pose, away: Pose, t: number) {
	const sign = part.id === 'seatL' ? -1 : part.id === 'seatR' ? 1 : Math.sign(away.p.z) || 1
	const reach = smooth((t - .19) / .46)
	const slide = smooth((t - .05) / .21)
	const turn = smooth((t - .43) / .41)
	const settle = smooth((t - .76) / .24)
	const pose = blend(home, away, smooth((t - .39) / .5))
	const h = home.p, v = away.p
	const side = h.z + (sign * .445 - h.z) * smooth(t / .14)
	const aisle = sign * (1.52 + (part.id === 'back' || part.id === 'driver' ? .05 : .52))
	pose.p.set(
		T.MathUtils.lerp(T.MathUtils.lerp(h.x, -.25, slide), v.x, turn),
		T.MathUtils.lerp(h.y, .747, slide) + .65 * Math.sin(Math.PI * smooth((t - .36) / .64)) + (v.y - .747) * settle,
		T.MathUtils.lerp(T.MathUtils.lerp(side, aisle, reach), v.z, settle),
	)
	return pose
}

/** Align with the actual retaining axis before a wheel, door or bumper
 * can turn over. Keep the roof intact while the other parts come free. */
function present(part: Part, home: Pose, away: Pose, t: number) {
	const layer = kind(part.id)
	if (layer === 'seat') return throughDoor(part, home, away, t)
	const panel = layer === 'hood'
	const travel = smooth((t - .16) / .71), lift = Math.sin(Math.PI * t)
	const pose = blend(home, away, smooth((t - .29) / .61))
	pose.p.lerpVectors(home.p, away.p, travel)
	if (panel) {
		pose.p.y = home.p.y + 1.02 * lift + (away.p.y - home.p.y) * smooth((t - .64) / .36)
	} else {
		const axis = part.outward
		const distance = layer === 'nuts' ? .22 : layer === 'wheel' ? .37 : layer === 'bumper' ? .45 : .74
		pose.p.addScaledVector(axis, distance * smooth(t / .34) * (1 - travel))
		pose.p.y = T.MathUtils.lerp(home.p.y, away.p.y, smooth((t - .61) / .39))
		pose.p.y += (layer === 'nuts' ? .28 : .32) * lift
		if (layer === 'door') {
			const swivel = axis.z * .3 * Math.sin(Math.PI * smooth(t / .58))
			pose.q.premultiply(new T.Quaternion().setFromAxisAngle(up, swivel))
		}
	}
	return pose
}

export function animate(part: Part, f: Flight): Pose {
	const { from, to, mode, elapsed, time } = f
	const t = T.MathUtils.clamp(elapsed / time, 0, 1)
	if (t === 0) return from
	if (t === 1) return to
	if (mode === 'collect') {
		const layer = kind(part.id)
		if (carriedBy(part.id)) {
			const pose = blend(from, to, smooth(t))
			pose.p.y += .37 * Math.sin(Math.PI * t)
			return pose
		}
		if (layer === 'door') {
			const ajar = onHinge(part, to, .42)
			if (t >= .68) return onHinge(part, to, .42 * (1 - smooth((t - .68) / .32)))
			return present(part, ajar, from, 1 - t / .68)
		}
		const pose = present(part, to, from, 1 - t)
		if (layer === 'wheel') {
			const angle = (1 - smooth(t)) * 2 * Math.PI * part.outward.z
			pose.q.multiply(new T.Quaternion().setFromAxisAngle(axle, angle))
		}
		return pose
	}
	if (mode === 'display' && from.spread === 0) return present(part, from, to, t)
	// Only a loaded joint springs back. A released part travels to its
	// last safe location without overshooting its neighbours.
	if (mode === 'resist' && from.p.distanceTo(to.p) < .12) return blend(from, to, 1 - Math.cos(t * 6) * (1 - t) ** 3)
	const pose = blend(from, to, smooth(t))
	const wave = Math.sin(Math.PI * t)
	if (mode === 'tip') {
		// Roll briefly on the tread, then fall over the inboard shoulder.
		const rolling = 1 - (1 - t) ** 3
		const phase = smooth((t - .29) / .52)
		const angle = halfPi * phase - .077 * Math.sin(Math.PI * smooth((t - .81) / .19))
		pose.q.identity().slerp(part.flat, angle / halfPi)
		const spin = rollAngle(f.roll) * rolling
		pose.q.multiply(new T.Quaternion().setFromAxisAngle(axle, spin))
		pose.p.x = T.MathUtils.lerp(from.p.x, to.p.x - f.roll, smooth(t / .42)) + f.roll * rolling
		pose.p.z = T.MathUtils.lerp(from.p.z, to.p.z + part.outward.z * .21, smooth(t / .43)) - part.outward.z * .21 * phase
		pose.p.y = rollingHeight(angle) + .002 + Math.max(0, from.p.y - radius) * Math.max(0, 1 - (t / .28) ** 2)
		return pose
	}
	if (mode === 'set') {
		const end = contact(part.id)
		const fall = Math.min(1, t / end)
		const bounce = Math.max(0, (t - end) / (1 - end))
		const height = Math.max(0, from.p.y - to.p.y)
		const light = kind(part.id) === 'glass'
		const spring = heavy(part.id) ? .003 : light ? .001 : part.nuts ? 0 : part.loom ? .008 : .049
		pose.p.lerpVectors(from.p, to.p, smooth(t / end))
		pose.p.y = to.p.y + height * (1 - (light ? smooth(fall) : fall * fall))
			+ Math.min(height * .2, spring) * Math.abs(Math.sin(bounce * 2 * Math.PI)) * (1 - bounce) ** 2
		if (part.loom || part.nuts) pose.fall = t
		pose.q.slerp(to.q, fall)
		return pose
	}
	if ((mode === 'fit' || mode === 'resist') && from.p.distanceTo(to.p) > .28) {
		pose.p.addScaledVector(part.outward, .23 * wave)
		pose.p.y += wave * .16
	} else if (mode === 'display') {
		// Previously placed pieces can start on either side of the body.
		const crossing = from.p.z * to.p.z < 0 || from.p.x * to.p.x < 0
		pose.p.y += wave * (crossing ? 1.74 : .41)
	}
	return pose
}

export function flight(part: Part, to: Pose, mode: Move, delay = 0, roll = 0): Flight {
	const from = current(part)
	if (mode === 'tip') to.q.multiply(new T.Quaternion().setFromAxisAngle(axle, rollAngle(roll)))
	const fall = Math.sqrt(2 * Math.max(.1, from.p.y - to.p.y) / 9.81)
	const set = part.nuts ? .82 : kind(part.id) === 'glass' ? .59 : part.loom ? .52 : T.MathUtils.clamp(fall / contact(part.id), .29, .68)
	const time = { set, slide: .42, tip: .82, fit: .38, resist: .29, display: 1.08, collect: returnTime(part.id) }[mode]
	return { from, to, mode, elapsed: -delay, time, roll, hit: false, landed: false }
}
