import * as T from 'three'
import { corners, type Piece } from './layout'
import type { Rig } from './rig'

type Target = { id: Piece; point: T.Vector3 }

export function project(r: Rig, p: T.Vector3) {
	const v = p.clone().project(r.camera)
	return new T.Vector2((v.x + 1) * r.format.width / 2, (1 - v.y) * r.format.height / 2)
}

export function rayFrom(r: Rig, screen: T.Vector2) {
	const rc = new T.Raycaster()
	rc.setFromCamera(new T.Vector2(2 * screen.x / r.format.width - 1, 1 - 2 * screen.y / r.format.height), r.camera)
	return rc
}

function assembly(o: T.Object3D) {
	let id: Piece | undefined
	for (let p: T.Object3D | null = o; p; p = p.parent) {
		if (!p.visible) return null
		if (p.userData.freePiece) id = p.userData.freePiece
	}
	return id
}

/** Only the visible assembly wins. A ray between spokes may meet the
 * stationary rotor instead. A bare rotor is never a handle. */
export function pick(r: Rig, screen: T.Vector2, touch: boolean): Target | undefined {
	const { parts, root } = r.model, floor = r.layout.floor
	root.updateMatrixWorld(true)
	const rc = rayFrom(r, screen)
	const hits = rc.intersectObject(root, true)
	let hit: Target | undefined, depth = Infinity
	for (const h of hits) {
		let id = assembly(h.object)
		if (id === null) continue
		if (!id && h.object.name === 'Glass') continue
		depth = h.distance
		const disc = /^Disc(Front|Rear)(L|R)$/.exec(h.object.parent?.name ?? '')
		if (disc) {
			const wheel: Piece = `wheel${disc[1] === 'Front' ? 'F' : 'R'}${disc[2] === 'L' ? 'L' : 'R'}`
			if (!floor[wheel]) id = wheel
		}
		if (id) hit = { id, point: h.point }
		break
	}
	// The centre is a single wrench gesture. Enlarge the *target* on
	// small screens without changing the bolt circle or picking through doors.
	let best = Infinity
	for (const c of corners) {
		const id = `nuts${c}` as const
		const anchor = parts[id].root.position
		if (floor[id]) {
			if (r.camera.position.distanceTo(anchor) > depth + .29) continue
			const left = project(r, anchor.clone().setX(anchor.x - .2))
			const right = project(r, anchor.clone().setX(anchor.x + .2)).sub(left)
			const d = screen.clone().sub(left)
			const distance = d.distanceTo(right.clone().multiplyScalar(T.MathUtils.clamp(d.dot(right) / Math.max(right.lengthSq(), .01), 0, 1)))
			if (distance < (touch ? 13 : 8) && distance < best) {
				best = distance
				hit = { id, point: anchor.clone() }
			}
		} else if (hit?.id === 'wheel' + c || !hit && r.camera.position.distanceTo(anchor) <= depth + .095) {
			const centre = project(r, anchor)
			const radius = project(r, anchor.clone().addScaledVector(new T.Vector3(1, 0, 0).applyQuaternion(r.camera.quaternion), .093)).distanceTo(centre)
			if (centre.distanceTo(screen) < Math.max(touch ? 13 : 7, radius)) return { id, point: anchor.clone() }
		}
	}
	return hit
}
