import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three'

type V = Vector3
export const vec = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)
export const tau = Math.PI * 2
export type Dye = [number, number, number, number]
export const stain = (color: number, kind = 0, m = 1): Dye => [
	(((color >> 16) & 255) / 255) * m,
	(((color >> 8) & 255) / 255) * m,
	((color & 255) / 255) * m,
	kind,
]
export const tint = (a: Dye, k: number): Dye => [a[0] * k, a[1] * k, a[2] * k, a[3]]
export const finish = { wood: 1, tile: 2, metal: 3, stone: 4, wall: 5, ground: 6, cedar: 7, lattice: 8, leaf: 9 }

/** One indexed surface per material pass. The last vertex attribute keeps
 * grain coordinates in the frame of each beam, even after batching. */
export class Carve {
	private pos: number[] = []
	private normals: number[] = []
	private color: number[] = []
	private stock: number[] = []
	private indices: number[] = []
	private seed = 72159
	random() {
		return (this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0) / 4294967296
	}
	vertex(p: V, n: V, d: Dye, q = p) {
		this.pos.push(p.x, p.y, p.z)
		this.normals.push(n.x, n.y, n.z)
		this.color.push(...d)
		this.stock.push(q.x, q.y, q.z)
		return this.pos.length / 3 - 1
	}
	triangle(a: number, b: number, c: number) {
		this.indices.push(a, b, c)
	}
	join(a: number, b: number, c: number, d: number) {
		this.indices.push(a, b, c, a, c, d)
	}
	quad(a: V, b: V, c: V, d: V, ink: Dye, grain?: V[]) {
		const n = b.clone().sub(a).cross(d.clone().sub(a)).normalize()
		const j = this.vertex(a, n, ink, grain?.[0])
		this.vertex(b, n, ink, grain?.[1])
		this.vertex(c, n, ink, grain?.[2])
		this.vertex(d, n, ink, grain?.[3])
		this.join(j, j + 1, j + 2, j + 3)
	}
	/** Rectangular stock from end to end, with an optional broken edge.
	 * The width runs across the face. Up is the depth of cut. */
	beam(a: V, b: V, w: number, h: number, ink: Dye, bevel = 0, top = vec(0, 1, 0)) {
		const along = b.clone().sub(a)
		const length = along.length()
		if (length < 1e-5) return
		along.normalize()
		const side = along.clone().cross(top).normalize()
		if (side.lengthSq() < 1e-8) side.set(1, 0, 0)
		const ortho = side.clone().cross(along).normalize()
		const x = w / 2,
			y = h / 2,
			r = Math.min(x * 0.6, y * 0.6, bevel)
		const corners = r
			? [
					[x - r, -y],
					[x, -y + r],
					[x, y - r],
					[x - r, y],
					[-x + r, y],
					[-x, y - r],
					[-x, -y + r],
					[-x + r, -y],
				]
			: [
					[x, -y],
					[x, y],
					[-x, y],
					[-x, -y],
				]
		const cap = (p: V) => corners.map(([u, v]) => p.clone().addScaledVector(side, u).addScaledVector(ortho, v))
		const base = cap(a),
			end = cap(b)
		const g = this.random() * 2750
		const q = corners.map(([u, v]) => vec(g, u, v)),
			e = q.map((p) => vec(p.x + length, p.y, p.z))
		for (let j = 0; j < corners.length; j++) {
			const i = (j + 1) % corners.length
			this.quad(base[j], base[i], end[i], end[j], r && j % 2 === 0 ? tint(ink, 1.135) : ink, [
				q[j],
				q[i],
				e[i],
				e[j],
			])
		}
		this.cap(base, along.clone().negate(), tint(ink, 0.84), q)
		this.cap(end, along, tint(ink, 0.89), e)
	}
	cap(points: V[], n: V, ink: Dye, grain?: V[]) {
		let first = 0
		points.forEach((p, i) => {
			const j = this.vertex(p, n, ink, grain?.[i])
			if (i === 0) first = j
			if (i > 1) this.triangle(first, j - 1, j)
		})
	}
	box(x: number, y: number, z: number, w: number, h: number, d: number, ink: Dye, r = 0) {
		if (w >= h && w >= d) this.beam(vec(x - w * 0.5, y, z), vec(x + w * 0.5, y, z), d, h, ink, r)
		else if (d >= h) this.beam(vec(x, y, z - d * 0.5), vec(x, y, z + d * 0.5), w, h, ink, r)
		else this.beam(vec(x, y - h * 0.5, z), vec(x, y + h * 0.5, z), w, d, ink, r)
	}
	/** Sections normal to an arbitrary axis. Stations are distance and
	 * radius. Used for the turned post base, the bells and the finial. */
	lathe(a: V, b: V, profile: number[][], ink: Dye, n = 16, caps = true, phase = 0) {
		const axis = b.clone().sub(a).normalize()
		const u = axis
			.clone()
			.cross(Math.abs(axis.y) > 0.95 ? vec(0, 0, 1) : vec(0, 1))
			.normalize()
		const v = axis.clone().cross(u)
		const basis = Array.from({ length: n }, (_, i) => {
			const t = (tau * i) / n + phase
			return u.clone().multiplyScalar(Math.cos(t)).addScaledVector(v, Math.sin(t))
		})
		const base = this.random() * 700
		const ring = (d: number, r: number) =>
			basis.map((o) => a.clone().addScaledVector(axis, d).addScaledVector(o, r))
		let lo = ring(profile[0][0], profile[0][1])
		// Use exactly the same annual-ring coordinates on the cap as on
		// the barrel. The axis of the cut is the local stock X direction.
		const endWood = ([distance, radius]: number[]) =>
			basis.map((_, i) => {
				const angle = (tau * i) / n
				return vec(base + distance, Math.cos(angle) * radius, Math.sin(angle) * radius)
			})
		if (caps) this.cap(lo, axis.clone().negate(), tint(ink, 0.76), endWood(profile[0]))
		for (let j = 1; j < profile.length; j++) {
			const [d, r] = profile[j],
				[before, r0] = profile[j - 1]
			const hi = ring(d, r)
			for (let i = 0; i < n; i++) {
				const normal = basis[i]
					.clone()
					.multiplyScalar(d - before)
					.addScaledVector(axis, r0 - r)
					.normalize()
				const g = (tau * i) / n
				const grain = (l: number, radius: number) => vec(l + base, Math.cos(g) * radius, Math.sin(g) * radius)
				const index = this.vertex(lo[i], normal, ink, grain(before, r0))
				this.vertex(hi[i], normal, ink, grain(d, r))
				const next = index + (i === n - 1 ? 2 - 2 * n : 2)
				this.join(index, next, next + 1, index + 1)
			}
			lo = hi
		}
		if (caps) this.cap(lo, axis, tint(ink, 0.88), endWood(profile[profile.length - 1]))
	}
	rod(a: V, b: V, r: number, d: Dye, n = 12, end = r) {
		this.lathe(
			a,
			b,
			[
				[0, r],
				[a.distanceTo(b), end],
			],
			d,
			n,
		)
	}
	geometry() {
		const g = new BufferGeometry()
		g.setAttribute('position', new Float32BufferAttribute(this.pos, 3))
		g.setAttribute('normal', new Float32BufferAttribute(this.normals, 3))
		g.setAttribute('dye', new Float32BufferAttribute(this.color, 4))
		g.setAttribute('stock', new Float32BufferAttribute(this.stock, 3))
		g.setIndex(this.indices)
		g.computeBoundingSphere()
		return g
	}
}

// An outer arm has the two broken slopes at the tip, not a rectangular
// stack. At the further rows the two tiny ears share the upper block.
export function outerArm(
	c: Carve,
	x: number,
	y: number,
	z: number,
	width: number,
	h: number,
	d: number,
	ink: Dye,
	detail = true,
) {
	const a = width * 0.5,
		b = d * 0.5
	const r = Math.min(a * 0.41, h * 0.97)
	const edge = detail
		? [
				[-a + r, 0],
				[a - r, 0],
				[a - r * 0.55, h * 0.124],
				[a - r * 0.16, h * 0.381],
				[a, h * 0.68],
				[a, h],
				[-a, h],
				[-a, h * 0.68],
				[-a + r * 0.16, h * 0.381],
				[-a + r * 0.55, h * 0.124],
			]
		: [
				[-a + r, 0],
				[a - r, 0],
				[a, h * 0.59],
				[a, h],
				[-a, h],
				[-a, h * 0.59],
			]
	const points = (s: number) => edge.map(([u, v]) => vec(x + u, y + v, z + s * b))
	const pos = points(1),
		neg = points(-1)
	c.cap(pos, vec(0, 0, 1), ink)
	c.cap(neg, vec(0, 0, -1), ink)
	for (let j = 0; j < pos.length; j++) {
		const k = (j + 1) % pos.length
		c.quad(pos[j], pos[k], neg[k], neg[j], tint(ink, j ? 1.035 : 0.89))
	}
}
