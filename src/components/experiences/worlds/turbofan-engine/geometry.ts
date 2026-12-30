import * as T from 'three'
import type { Profile, Section } from './airway'

export const TAU = 2 * Math.PI
export type Point = [x: number, y: number, z: number]
// Shader variants are packed into attributes, so the many different
// materials of a stationary assembly can be drawn with a single call.
export const Finish = {
	plain: 0,
	lip: 1,
	paint: 2,
	liner: 3,
	carbon: 4,
	spinner: 5,
	compressor: 6,
	turbine: 7,
	nickel: 8,
	cut: 9,
	drum: 10,
	web: 11,
	strut: 12,
	turned: 13,
	hotBlade: 15,
} as const
export type Metal = { tint: T.Color; rough: number; metal: number; kind: number; ao: number }
export function finish(hex: string, rough: number, metal: number, kind: number = Finish.plain, ao = 1): Metal {
	return { tint: new T.Color(hex), rough, metal, kind, ao }
}
export function shade(surface: Metal, factor: number): Metal {
	return { ...surface, ao: surface.ao * factor }
}
export const radial = (x: number, r: number, a: number): Point => [x, r * Math.cos(a), r * Math.sin(a)]
export const add = (a: Point, b: Point): Point => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const scale = (a: Point, s: number): Point => [a[0] * s, a[1] * s, a[2] * s]
export function normal(a: Point): Point {
	return scale(a, 1 / (Math.hypot(...a) || 1))
}
export const cross = (a: Point, b: Point): Point => [
	a[1] * b[2] - a[2] * b[1],
	a[2] * b[0] - a[0] * b[2],
	a[0] * b[1] - a[1] * b[0],
]
const X: Point = [1, 0, 0],
	Y: Point = [0, 1, 0],
	Z: Point = [0, 0, 1]
function perpendicular(dir: Point) {
	return normal(cross(dir, Math.abs(dir[2]) > 0.95 ? X : Z))
}

/** Each batch shares one motion and one cut plane. Store surface normal
 * explicitly, including on the two sides of a chamfer. */
export class Batch {
	private pos: number[] = []
	private normals: number[] = []
	private uvs: number[] = []
	private paint: number[] = []
	private props: number[] = []
	private indices: number[] = []

	get count() {
		return this.pos.length / 3
	}
	vertex(point: Point, n: Point, mat: Metal, u = 0, v = 0, ao = 1) {
		const { tint, metal, rough, kind } = mat
		this.pos.push(...point)
		this.normals.push(...n)
		this.uvs.push(u, v)
		this.paint.push(tint.r, tint.g, tint.b, rough)
		this.props.push(metal, kind, mat.ao * ao)
	}
	tri(a: number, b: number, c: number) {
		this.indices.push(a, b, c)
	}
	join(a: number, b: number, c: number, d: number) {
		this.indices.push(a, b, c, b, d, c)
	}
	geometry() {
		const g = new T.BufferGeometry()
		g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3))
		g.setAttribute('normal', new T.Float32BufferAttribute(this.normals, 3))
		g.setAttribute('uv', new T.Float32BufferAttribute(this.uvs, 2))
		g.setAttribute('paint', new T.Float32BufferAttribute(this.paint, 4))
		g.setAttribute('props', new T.Float32BufferAttribute(this.props, 3))
		g.setIndex(this.indices)
		return g
	}

	/** Ordered in axial, radial coordinates. A profile running left to
	 * right faces outwards. Sharp corners deliberately split their normals. */
	lathe(profile: Profile, mat: Metal, sides = 96, crease = 0.8, start = 0, arc = TAU) {
		const normalAt = (a: Section, b: Section) => normal([a[1] - b[1], b[0] - a[0], 0])
		const smoothAt = (a: Point, b: Point) => (a[0] * b[0] + a[1] * b[1] > crease ? normal(add(a, b)) : b)
		let previous = -1
		let before: Point | null = null
		const ring = ([x, r]: Section, n: Point) => {
			const first = this.count
			for (let k = 0; k <= sides; k++) {
				const a = start + (k / sides) * arc
				this.vertex(radial(x, r, a), radial(n[0], n[1], a), mat, x, a)
			}
			return first
		}
		for (let j = 1; j < profile.length; j++) {
			const p = profile[j - 1],
				q = profile[j]
			const n = normalAt(p, q)
			const a = before ? smoothAt(before, n) : n
			const b = j + 1 < profile.length ? smoothAt(normalAt(q, profile[j + 1]), n) : n
			const l = !before || a === n ? ring(p, a) : previous
			const r = ring(q, b)
			for (let k = 0; k < sides; k++) this.join(l + k, l + k + 1, r + k, r + k + 1)
			previous = r
			before = n
		}
	}

	/** Face of the actual section, rather than a coloured line on glass. */
	cap(section: Profile, mat: Metal, z = 0, bevel = mat.kind === Finish.cut ? 0.009 : 0) {
		for (const sign of [-1, 1]) {
			const contour = section.map(([x, y]) => new T.Vector2(x, y * sign))
			if (bevel) {
				// A narrow ground edge. The miter limit also covers the acute
				// angles where the cowl and the splitter taper to sheet thickness.
				const sense = T.ShapeUtils.isClockWise(contour) ? -1 : 1
				const count = contour.length
				const at = this.count
				const normals = contour.map((p, i) => {
					const side = contour[(i + 1) % count].clone().sub(p).normalize()
					return new T.Vector2(side.y * sense, -side.x * sense)
				})
				for (let i = 0; i < count; i++) {
					const p = contour[i],
						outward = normals[i]
					const n = outward
						.clone()
						.add(normals[(i + count - 1) % count])
						.normalize()
					const adjust = bevel / Math.max(0.65, n.dot(outward))
					this.vertex([p.x, p.y, z - 0.00035], normal([n.x, n.y, 0.18]), mat, p.x, p.y, 0.59)
					p.addScaledVector(n, -adjust)
					this.vertex([p.x, p.y, z], normal([n.x * 0.54, n.y * 0.54, 1]), mat, p.x, p.y, 1.14)
					const next = (i + 1) % count
					this.join(at + 2 * i, at + 2 * i + 1, at + 2 * next, at + 2 * next + 1)
				}
			}
			const faces = T.ShapeUtils.triangulateShape(contour, [])
			const at = this.count
			for (const p of contour) this.vertex([p.x, p.y, z], Z, mat, p.x, p.y)
			for (const [i, j, k] of faces) this.tri(at + i, at + j, at + k)
		}
	}
	band(x: number, r: number, width: number, height: number, mat: Metal, n = 96) {
		const a = x - width / 2,
			b = x + width / 2,
			c = Math.min(width * 0.23, height * 0.32)
		this.lathe(
			[
				[a, r],
				[a, r + height - c],
				[a + c, r + height],
				[b - c, r + height],
				[b, r + height - c],
				[b, r],
			],
			mat,
			n,
			0.55,
		)
	}

	/** A beam between points. Radius rounds the twelve hard edges. */
	beam(a: Point, b: Point, width: number, depth: number, mat: Metal, radius = 0.006, guide?: Point) {
		const axis = sub(b, a),
			w = normal(axis)
		const v = guide ? normal(cross(w, guide)) : perpendicular(w)
		const u = cross(v, w)
		this.block(scale(add(a, b), 0.5), [width, depth, Math.hypot(...axis)], mat, radius, [u, v, w])
	}
	block(p: Point, size: Point, mat: Metal, radius = 0.006, axes: Point[] = [X, Y, Z]) {
		const r = Math.max(0, Math.min(radius, Math.min(...size) * 0.45))
		for (let axis = 0; axis < 3; axis++)
			for (const sign of [-1, 1]) {
				const i = (axis + 1) % 3,
					j = (axis + 2) % 3
				const u = axes[i],
					v = axes[j],
					w = scale(axes[axis], sign)
				const du = size[i] / 2,
					dv = size[j] / 2
				const top = add(p, scale(w, size[axis] / 2 - r))
				const steps = r ? [-1, 0, 0, 1] : [0, 0]
				const at = this.count,
					n = steps.length
				for (let y = 0; y < n; y++)
					for (let x = 0; x < n; x++) {
						const dir = normal(add(w, add(scale(u, steps[x]), scale(v, steps[y]))))
						const center = add(
							top,
							add(scale(u, (x < n / 2 ? -1 : 1) * (du - r)), scale(v, (y < n / 2 ? -1 : 1) * (dv - r))),
						)
						this.vertex(add(center, scale(dir, r)), dir, mat, x / (n - 1), y / (n - 1))
						const k = at + n * y + x
						if (x + 1 < n && y + 1 < n) this.join(k, k + 1, k + n, k + n + 1)
					}
			}
	}
	/** Axial run of a round stock profile. The axis need not be horizontal. */
	rod(a: Point, b: Point, r: number, mat: Metal, n = 12, cap = true, endRadius = r) {
		const w = normal(sub(b, a)),
			u = perpendicular(w),
			v = cross(w, u)
		const at = this.count
		for (let k = 0; k <= n; k++) {
			const d = add(scale(u, Math.cos((k * TAU) / n)), scale(v, Math.sin((k * TAU) / n)))
			this.vertex(add(a, scale(d, r)), d, mat)
			this.vertex(add(b, scale(d, endRadius)), d, mat)
			const j = at + k * 2
			if (k) this.join(j - 2, j, j - 1, j + 1)
		}
		if (cap)
			for (let i = 0; i < 2; i++) {
				const face = this.count
				for (let k = 0; k < n; k++) {
					const d = add(scale(u, Math.cos((k * TAU) / n)), scale(v, Math.sin((k * TAU) / n)))
					this.vertex(add(i ? b : a, scale(d, i ? endRadius : r)), i ? w : scale(w, -1), mat)
					if (k >= 2) this.tri(face, face + k - 1, face + k)
				}
			}
	}
	cable(points: Point[], r: number, mat: Metal, n = 6) {
		const curve = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)))
		const segments = (points.length - 1) * 4
		const frame = curve.computeFrenetFrames(segments, false)
		const at = this.count
		for (let j = 0; j <= segments; j++) {
			const p = curve.getPointAt(j / segments)
			for (let i = 0; i <= n; i++) {
				const t = (i / n) * TAU
				const normal = frame.normals[j]
					.clone()
					.multiplyScalar(Math.cos(t))
					.addScaledVector(frame.binormals[j], Math.sin(t))
				this.vertex(p.clone().addScaledVector(normal, r).toArray(), normal.toArray(), mat)
				const k = at + j * (n + 1) + i
				if (i && j) this.join(k - n - 2, k - n - 1, k - 1, k)
			}
		}
	}
}

export function aroundX(geometry: T.BufferGeometry, material: T.Material, number: number, phase = 0) {
	const mesh = new T.InstancedMesh(geometry, material, number)
	const m = new T.Matrix4()
	for (let j = 0; j < number; j++) mesh.setMatrixAt(j, m.makeRotationX((TAU * j) / number + phase))
	return mesh
}
