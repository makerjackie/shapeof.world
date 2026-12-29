import { Plane, Raycaster, Vector2, Vector3, type Mesh, type PerspectiveCamera } from 'three'
import { blend, clamp, ease, type Part } from './model'
import { kit, rotated, type Pose } from './story'
import type { Screen } from './framing'

export type Point = { x: number; y: number }
export type Place = { at: Vector3; angle: number; roll: number; free: number }
export type Carry = { index: number; place: Place }
export const up = new Vector3(0, 1, 0)
export const centreOf = (p: Part) => new Vector3(...p.min).add(new Vector3(...p.max)).multiplyScalar(0.5)
export const kitIndex = (id: string) => kit.indexOf(id as (typeof kit)[number])
export const joint = (p: Part): Place => ({ at: centreOf(p), angle: 0, roll: 0, free: 0 })

// x,z and bearing on the same table as the fixed plate, seen from above.
// In portrait keep each long arm on a separate strip within thumb reach.
const wide = [
	[-1174, 190, -0.326],
	[-775, 926, 0.272],
	[607, 930, -0.273],
	[-844, 1704, -0.133],
	[833, 1822, 0.179],
]
const tall = [
	[-654, 694, -0.342],
	[373, 812, 0.212],
	[-126, 1256, -0.177],
	[87, 1720, 0.095],
	[-99, 2296, -0.104],
]
export function loose(p: Part, i: number, s: Screen, yaw: number): Place {
	const [x, z, a] = (s.phone ? tall : wide)[i]
	const at = new Vector3(x, (p.max[1] - p.min[1]) * 0.5, z).applyAxisAngle(up, -yaw)
	return { at, angle: a - yaw - (p.grain === 'z' ? Math.PI / 2 : 0), roll: 0, free: 1 }
}
// Heights of the part centre at first contact for each possible
// incorrect placement, including the four exposed pins. Verified against
// the projected faces of the shipped meshes in model.test.ts.
const stops = [[], [326], [337.56, 671.7, 704.96], [412.35, 711.36, 758.08], [489.16, 779.29, 833.7, 877.66, 1113.96]]
const yawError = [0, 0.184, -0.066, 0.148, -0.063]
const lean = [0, -0.23, -0.29, -0.206, -0.245]
export function ready(p: Part, built: number, wrong: boolean): Place {
	const target = joint(p),
		half = (p.max[1] - p.min[1]) * 0.5
	const top = [260, 537.05, 537.4, 537.4, 795, 906][built]
	// An arm laid across the wrong shoulder bears on a corner, still
	// proud of the joint. It remains there, and can be picked up again.
	const i = kitIndex(p.id)
	target.at.y = wrong ? stops[i][built] : Math.max(top + half + 153, (stops[i][built] ?? 0) + 83)
	target.at.x = wrong ? 59 : 0
	target.at.z = wrong ? 23 : 0
	target.roll = wrong ? lean[i] : 0
	target.angle = (rotated(i) ? -Math.PI / 2 : 0) + (wrong ? yawError[i] : 0)
	target.free = 1
	return target
}
export const wrongWay = (i: number, p: Pose, turn: boolean) => i !== p.built || (!turn && rotated(i))
export function placeOf(p: Part, state: Pose, s: Screen, hand?: Carry): Place {
	const i = kitIndex(p.id)
	if (i >= 0) {
		if (hand?.index === i) return hand.place
		if (i === state.lean) return ready(p, state.built, true)
		if (i >= state.built) return loose(p, i, s, state.yaw)
	}
	return joint(p)
}
export function mixPlace(a: Place, b: Place, t: number): Place {
	const at = a.at.clone().lerp(b.at, t)
	return { at, angle: blend(a.angle, b.angle, t), roll: blend(a.roll, b.roll, t), free: blend(a.free, b.free, t) }
}
// A mistaken placement has to leave the joint before another timber can
// cross it. A tap can start its pickup while the first piece is descending.
// For a drag, raise the second piece a little under the finger immediately.
export const returnTime = 0.315
export const clearAfter = 0.225
export function pickupLimit(elapsed: number) {
	return 0.053 * clamp(elapsed / 0.074) + 0.947 * clamp((elapsed - 0.236) / 0.155)
}

// Raise the picked piece above the stock before the wrist turns. The
// first few pixels of a drag lift the piece, then the hand guides it.
export function pickup(from: Place, to: Place, t: number) {
	const item = mixPlace(from, to, ease((t - 0.37) / 0.63))
	item.at.y = blend(from.at.y, to.at.y, ease(t / 0.41))
	return item
}

function across(from: Place, to: Place, t: number, back = false) {
	const item = mixPlace(from, to, ease((t - 0.25) / (back ? 0.49 : 0.69)))
	const crest = Math.max(from.at.y + (back ? 165 : 75), to.at.y + (back ? 535 : 99))
	const y = blend(from.at.y, crest, ease(t / 0.34))
	item.at.y = blend(y, to.at.y, ease((t - 0.68) / 0.32))
	return item
}

/** Clear the cheeks before turning. A piece already hovering directly
 * over its seat can descend at once, without a second pickup. */
export function landing(from: Place, to: Place, t: number, good: boolean, returning = false) {
	if (returning) return across(from, to, t, true)
	if (
		good &&
		from.angle === 0 &&
		from.roll === 0 &&
		Math.hypot(from.at.x - to.at.x, from.at.z - to.at.z) < 12 &&
		from.at.y > to.at.y + 135
	) {
		const item = mixPlace(from, to, ease(t / 0.26))
		item.at.y = blend(from.at.y, to.at.y, clamp((t - 0.13) / 0.87) ** 2)
		return item
	}
	const high: Place = { at: to.at.clone(), angle: to.angle, roll: 0, free: 1 }
	high.at.y += good ? 399 : 126
	if (t < 0.62) return across(from, high, t / 0.62)
	const fall = clamp((t - 0.62) / 0.38)
	return mixPlace(high, to, fall * fall)
}

/** Project the centre of the picked timber onto the grab plane. The
 * offset is in CSS pixels so it works for a pen, a mouse and a finger. */
export class Bench {
	private ray = new Raycaster()
	private order: Part[]
	constructor(
		private camera: PerspectiveCamera,
		parts: Part[],
		private meshes: Mesh[],
	) {
		this.order = kit.map((id) => parts.find((p) => p.id === id)!)
	}
	part(i: number) {
		return this.order[i]
	}
	project(v: Vector3, s: Screen, yaw: number): Point {
		const a = v.clone().applyAxisAngle(up, yaw).project(this.camera)
		return { x: ((1 + a.x) * s.w) / 2, y: ((1 - a.y) * s.h) / 2 }
	}
	private aim(point: Point, s: Screen) {
		this.ray.setFromCamera(new Vector2((point.x * 2) / s.w - 1, 1 - (point.y * 2) / s.h), this.camera)
	}
	hit(point: Point, s: Screen, p: Pose, touch: boolean) {
		this.aim(point, s)
		const loose = this.meshes.filter((m) => kitIndex(m.name) >= p.built)
		const hit = this.ray.intersectObjects(loose, false)[0]
		if (hit) return kitIndex(hit.object.name)
		// Small screens: include a generous hit area along the whole piece,
		// bounded by the *nearest* centreline, not an oversized AABB.
		let score = touch ? 30 : 18,
			best = -1
		for (const m of loose) {
			const i = kitIndex(m.name),
				part = this.part(i)
			const c = centreOf(part)
			const dir = part.grain
			const axis = { x: 0, y: 1, z: 2 }[dir]
			const length = part.max[axis] - part.min[axis]
			for (let k = -6; k <= 6; k++) {
				const a = c.clone()
				a[dir] += (k * length) / 14
				const q = this.project(m.localToWorld(a), s, 0)
				const d = Math.hypot(q.x - point.x, q.y - point.y)
				if (d < score) {
					score = d
					best = i
				}
			}
		}
		return best
	}
	drag(i: number, p: Pose, s: Screen, point: Point, touch: boolean, turned: boolean) {
		const part = this.part(i)
		const target = this.project(centreOf(part), s, p.yaw)
		const dy = touch ? Math.min(s.h * 0.09, 62) : 0
		const centre = { x: point.x, y: point.y - dy }
		const near = ready(part, p.built, false)
		if (turned) near.angle = 0
		const socket = this.project(new Vector3(0, [180, 455, 475, 549, 677][p.built], 0), s, p.yaw)
		const distX = Math.abs(centre.x - target.x)
		// Accept a drop on the top of the stack as well as the empty
		// space above it. During touch the joint stays above the finger.
		const distY = Math.max(0, target.y - point.y - 14, centre.y - Math.max(socket.y, target.y))
		const r = Math.max(touch ? 54 : 57, Math.min(124, s.width * 0.152))
		const dist = Math.hypot(distX, distY * 0.87) / r
		this.aim(centre, s)
		const v = new Vector3()
		const height = near.at.y + clamp((point.y - target.y) * 0.13, 0, 104)
		if (!this.ray.ray.intersectPlane(new Plane(up, -height), v)) v.copy(near.at)
		v.applyAxisAngle(up, -p.yaw)
		const loose = { at: v, angle: near.angle, roll: 0.038, free: 1 }
		return { index: i, place: mixPlace(loose, near, ease((1.48 - dist) / 0.85)), near: dist < 1.02 }
	}
}
