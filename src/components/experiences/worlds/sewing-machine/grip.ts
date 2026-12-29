import * as T from 'three'
import { relief, type Dot } from './drawing'
import { CLOTH, SHAFT, WHEEL_X, WHEEL_R, clamp } from './model'
import { NUT } from './tension'
import type { Row } from './unpick'
import type { Pair } from './unpick'

const AXIS = new T.Vector3(WHEEL_X, SHAFT, 0)
export type Grab = {
	id: number
	start: Dot
	at: Dot
	before: number
	radius: number
	accumulated: number
	angle: number
	center?: Dot
	offset?: Dot
	row: Row
}
export const delta = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b))
export function circular(p: Dot, center: Dot) {
	const dx = p[0] - center[0],
		dy = p[1] - center[1]
	return { angle: Math.atan2(dy, dx), radius: Math.hypot(dx, dy) }
}

export class Surface {
	constructor(
		private readonly canvas: HTMLCanvasElement,
		private readonly camera: T.PerspectiveCamera,
	) {}
	local(e: PointerEvent): Dot {
		const r = this.canvas.getBoundingClientRect()
		return [e.clientX - r.left, e.clientY - r.top]
	}
	private ray([x, y]: Dot) {
		const r = this.canvas
		return new T.Vector3((x / r.clientWidth) * 2 - 1, 1 - (y / r.clientHeight) * 2, 0.25)
			.unproject(this.camera)
			.sub(this.camera.position)
	}
	project(v: T.Vector3): Dot {
		const q = v.clone().project(this.camera)
		return [(q.x + 1) * this.canvas.clientWidth * 0.5, (1 - q.y) * this.canvas.clientHeight * 0.5]
	}
	// Intersect the rim plane. The projected handwheel is an ellipse, and
	// measuring a screen-space angle would vary the gearing twice per turn.
	rim(point: Dot) {
		const v = this.ray(point),
			origin = this.camera.position
		v.multiplyScalar((AXIS.x + 4 - origin.x) / v.x)
			.add(origin)
			.sub(AXIS)
		const radius = Math.hypot(v.y, v.z)
		return { angle: Math.atan2(v.z, v.y), radius, inside: radius <= WHEEL_R * 1.23 }
	}
	dial(point: Dot) {
		const center = this.project(NUT)
		const edge = this.project(NUT.clone().add(new T.Vector3(0, 9.5, 0)))
		const r = Math.abs(center[1] - edge[1])
		const value = circular(point, center)
		return { ...value, center, linear: value.radius < 0.642 * r, inside: value.radius < Math.max(34, r * 1.52) }
	}
	yarn(point: Dot, pair: Pair) {
		const chain = this.project(pair.endOf('chain')),
			lock = this.project(pair.endOf('lock'))
		const next: Row = Math.abs(point[1] - chain[1]) < Math.abs(point[1] - lock[1]) ? 'chain' : 'lock'
		const chosen = next === 'chain' ? chain : lock
		const diff = Math.abs(chain[1] - lock[1])
		const inside =
			point[0] > chosen[0] - Math.max(50, diff * 0.98) && Math.abs(point[1] - chosen[1]) < Math.max(35, 0.504 * diff)
		return { inside, next, chosen }
	}
	slide(from: Dot, to: Dot): Dot {
		const table = (p: Dot) => {
			const v = this.ray(p),
				origin = this.camera.position
			return v.multiplyScalar((0.26 - origin.y) / v.y)
		}
		const d = table(to).sub(table(from))
		return [d.x, d.z]
	}
	cloth(point: Dot, size: { width: number; depth: number }, down = false): Dot | undefined {
		const v = this.ray(point),
			origin = this.camera.position
		// Two corrections for the nap of the denim. Keep the needle at
		// the pointer even at a shallow viewing angle near a corner.
		const q = new T.Vector3()
		let yHit = CLOTH
		for (let i = 0; i < 3; i++) {
			q.copy(v)
				.multiplyScalar((yHit - origin.y) / v.y)
				.add(origin)
			yHit = CLOTH + relief(q.x, q.z)
		}
		const x = q.x / size.width + 0.5,
			y = q.z / size.depth + 0.5
		if (down && (x < -0.084 || x > 1.084 || y < -0.091 || y > 1.091)) return
		return [clamp(x), clamp(y)]
	}
}
