import * as T from 'three'
import type { Piece } from './layout'

type Surface = Piece | 'body'
type Split = Partial<Record<Surface, T.BufferGeometry>>

/** Re-index a portion of a Draco primitive. Bounding boxes, picking and
 * shadows then see only this piece, not the other three seats. Never change
 * the uploaded asset. Other chapters still refer to its original buffers. */
class Cut {
	private indices: number[] = []
	private ids = new Map<number, number>()
	private positions: number[] = []
	private normals: number[] = []
	private colors: number[] = []
	constructor(private g: T.BufferGeometry) {}
	vertex(i: number, j = i, t = 0) {
		const old = this.ids.get(i)
		if (old !== undefined && i === j) return old
		const slot = this.positions.length / 3
		if (i === j) this.ids.set(i, slot)
		const { position, normal, color } = this.g.attributes
		const add = (a: T.BufferAttribute | T.InterleavedBufferAttribute, to: number[]) => {
			to.push(T.MathUtils.lerp(a.getX(i), a.getX(j), t), T.MathUtils.lerp(a.getY(i), a.getY(j), t), T.MathUtils.lerp(a.getZ(i), a.getZ(j), t))
		}
		add(position, this.positions)
		add(normal, this.normals)
		if (color) add(color, this.colors)
		return slot
	}
	face(a: number, b: number, c: number) {
		this.indices.push(this.vertex(a), this.vertex(b), this.vertex(c))
	}
	/** Clip at the moulding joint, interpolating paint normals and AO at the
	 * exact crossings. Sending whole triangles to either side leaves sawteeth. */
	clip(indices: number[], distance: number[], sign: number) {
		const poly = []
		for (let i = 0; i < 3; i++) {
			const j = (i + 1) % 3, a = distance[i], b = distance[j]
			if (sign * a >= 0) poly.push(this.vertex(indices[i]))
			if (a * b < 0) poly.push(this.vertex(indices[i], indices[j], a / (a - b)))
		}
		for (let k = 2; k < poly.length; k++) this.indices.push(poly[0], poly[k - 1], poly[k])
	}
	mesh() {
		const next = new T.BufferGeometry()
		next.setIndex(this.indices)
		next.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
		next.setAttribute('normal', new T.Float32BufferAttribute(this.normals, 3))
		if (this.colors.length) next.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
		return next
	}
}

function split(g: T.BufferGeometry, visit: (get: (id: Surface) => Cut, a: number, b: number, c: number) => void): Split {
	const groups = new Map<Surface, Cut>()
	const get = (id: Surface) => {
		let target = groups.get(id)
		if (!target) groups.set(id, target = new Cut(g))
		return target
	}
	const ix = g.index!.array
	for (let i = 0; i < ix.length; i += 3) visit(get, ix[i], ix[i + 1], ix[i + 2])
	return Object.fromEntries(Array.from(groups, ([id, cut]) => [id, cut.mesh()]))
}

export function seats(g: T.BufferGeometry) {
	const p = g.attributes.position
	return split(g, (get, a, b, c) => {
		// v4: the driver and small rear passenger sit on the centreline.
		const z = p.getZ(a)
		get(z < -.22 ? 'seatL' : z > .22 ? 'seatR' : p.getX(a) < -.7 ? 'back' : 'driver').face(a, b, c)
	})
}

export function covers(g: T.BufferGeometry, finish: string) {
	const p = g.attributes.position
	// The arch opening leaves a gap between the rocker and the fascia.
	// Below each lamp the moulding rolls round to the wheel, not into it.
	const front = (i: number) => p.getY(i) - .551
	const rear = (i: number) => {
		const z = Math.abs(p.getZ(i))
		return p.getY(i) - .682 + .036 * T.MathUtils.smoothstep(z, .34, .67) + .019 * T.MathUtils.smoothstep(z, .71, .93)
	}
	return split(g, (get, a, b, c) => {
		const x = p.getX(a)
		if (Math.abs(x) < 1.66 || finish === 'Seal') return get('body').face(a, b, c)
		const distance = x > 0 ? front : rear
		const da = distance(a), db = distance(b), dc = distance(c)
		if (Math.min(da, db, dc) >= 0) return get('body').face(a, b, c)
		const bumper = get(x > 0 ? 'front' : 'rear')
		if (Math.max(da, db, dc) <= 0) return bumper.face(a, b, c)
		bumper.clip([a, b, c], [da, db, dc], -1)
		get('body').clip([a, b, c], [da, db, dc], 1)
	})
}

/** v4 has a solid turned centre behind the five bolt caps. Replace just
 * that lathe and the caps. Leave the forged forks, valve and recesses. */
export function openHub(g: T.BufferGeometry, finish: string) {
	const p = g.attributes.position
	const hub = new Uint8Array(p.count)
	for (let i = 0; i < p.count; i++) {
		const r = Math.hypot(p.getX(i), p.getY(i))
		hub[i] = Number(finish === 'Machined'
			? r > .04 && r < .07
			: [.064, .087, .088, .083, .066, .046, .036, .020].some(ring => Math.abs(ring - r) < .00004))
	}
	return split(g, (get, a, b, c) => {
		if (!hub[a] || !hub[b] || !hub[c]) get('body').face(a, b, c)
	}).body!
}

/** The original canopy has a single rolled window seal, painted strip and
 * sill liner running from nose to rear quarter. Clip the lower edge of each
 * main pane with its door. The roof rail and quarter windows stay in place. */
export function sills(g: T.BufferGeometry) {
	const p = g.attributes.position
	const edge = (i: number) => {
		const x = p.getX(i), y = p.getY(i), z = Math.abs(p.getZ(i))
		// Lower contour of the v4 frameless side glass, including a 10 mm bead.
		return Math.max(-.893 - x, x - .404, .655 - z, y - (.926 - .062 * x + .04 * x * x))
	}
	return split(g, (get, a, b, c) => {
		const da = edge(a), db = edge(b), dc = edge(c)
		if (Math.min(da, db, dc) >= 0) return get('body').face(a, b, c)
		const door = get(p.getZ(a) < 0 ? 'doorL' : 'doorR')
		if (Math.max(da, db, dc) <= 0) return door.face(a, b, c)
		door.clip([a, b, c], [da, db, dc], -1)
		get('body').clip([a, b, c], [da, db, dc], 1)
	})
}

/** The front top mount just breaks through the closed v4 hood at about
 * (1.35, .845, ±.664). Seat it under the inner pressing. The spring follows
 * the move above the knuckle. Keep both the hub and rear suspension fixed. */
export function seatStruts(g: T.BufferGeometry) {
	const next = g.clone(), { position: p, normal: n } = next.attributes
	const normal = new T.Vector3()
	for (let i = 0; i < p.count; i++) {
		if (p.getX(i) < 1.1 || p.getY(i) <= .58) continue
		const t = Math.min(1, (p.getY(i) - .58) / .18)
		p.setY(i, p.getY(i) - .046 * t * t * (3 - 2 * t))
		normal.fromBufferAttribute(n, i)
		normal.y /= 1 - .046 * 6 * t * (1 - t) / .18
		normal.normalize()
		n.setXYZ(i, normal.x, normal.y, normal.z)
	}
	next.computeBoundingBox()
	next.computeBoundingSphere()
	return next
}
