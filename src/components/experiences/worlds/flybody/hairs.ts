import * as T from 'three'

export function generator(seed: number) {
	return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}

/** Tapered, bent shafts. A single buffer per moving part, including the finest fringe. */
export class Hairs {
	private positions: number[] = []
	private details: number[] = []
	private indices: number[] = []

	grow(root: T.Vector3, axis: T.Vector3, bend: T.Vector3, radius: number, tint: number) {
		const a = new T.Vector3().crossVectors(axis, Math.abs(axis.y) < 0.9 * axis.length() ? Y : X).normalize()
		const b = new T.Vector3().crossVectors(axis, a).normalize()
		const start = this.positions.length / 3
		for (let j = 0; j < 2; j++) {
			const mid = root
				.clone()
				.addScaledVector(axis, j ? 0.55 : -0.042)
				.addScaledVector(bend, 0.24 * j)
			const r = radius * (j ? 0.57 : 1)
			for (let i = 0; i < 3; i++) {
				const p = mid
					.clone()
					.addScaledVector(a, r * COS[i])
					.addScaledVector(b, r * SIN[i])
				this.positions.push(p.x, p.y, p.z)
				this.details.push(j ? 0.82 : 0.48, 1, tint)
			}
		}
		const tip = root.clone().add(axis).add(bend)
		this.positions.push(tip.x, tip.y, tip.z)
		this.details.push(1, 1, tint)
		for (let j = 0; j < 3; j++) {
			const i = start + j,
				k = start + ((j + 1) % 3)
			this.indices.push(i, k, i + 3, k, k + 3, i + 3, i + 3, k + 3, start + 6)
		}
	}
	mesh() {
		const geometry = new T.BufferGeometry()
		geometry.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
		geometry.setAttribute('detail', new T.Float32BufferAttribute(this.details, 3))
		geometry.setIndex(this.indices)
		geometry.computeVertexNormals()
		return geometry
	}
}
const Y = new T.Vector3(0, 1, 0),
	X = new T.Vector3(1, 0, 0)
const COS = [1, -0.5, -0.5],
	SIN = [0, Math.sqrt(0.75), -Math.sqrt(0.75)]

/** Place roots by surface area, avoiding the undersides hidden inside the shell. */
export function bristles(g: T.BufferGeometry, kind: 'abdomen' | 'tibia' | 'femur' | 'thorax' | 'foot', random: () => number) {
	const ix = g.index!,
		p = g.getAttribute('position'),
		n = g.getAttribute('normal')
	const hairs = new Hairs()
	const abdomen = kind === 'abdomen',
		leg = !abdomen && kind !== 'thorax'
	const count = { abdomen: 225, thorax: 510, tibia: 87, femur: 92, foot: 19 }[kind]
	const areas: number[] = []
	let area = 0
	const a = new T.Vector3(),
		b = new T.Vector3(),
		c = new T.Vector3()
	for (let i = 0; i < ix.count; i += 3) {
		a.fromBufferAttribute(p, ix.getX(i))
		b.fromBufferAttribute(p, ix.getX(i + 1)).sub(a)
		c.fromBufferAttribute(p, ix.getX(i + 2)).sub(a)
		const normal = b.cross(c)
		if (leg || (normal.y > -0.3 * normal.length() && Math.abs(normal.x) < normal.length() * 0.8)) area += normal.length()
		areas.push(area)
	}
	for (let j = 0, f = 0; j < count; j++) {
		const d = ((j + random()) * area) / count
		while (f < areas.length - 1 && areas[f] <= d) f++
		const u = Math.sqrt(random()),
			v = random()
		const point = new T.Vector3(),
			normal = new T.Vector3()
		for (let i = 0; i < 3; i++) {
			const k = ix.getX(f * 3 + i),
				w = [1 - u, u * (1 - v), u * v][i]
			point.addScaledVector(a.fromBufferAttribute(p, k), w)
			normal.addScaledVector(a.fromBufferAttribute(n, k), w)
		}
		const long = random() ** 3
		const length = (leg ? 0.029 : 0.037) * (1 + long * 1.6) * (kind === 'foot' ? 0.56 : 1)
		const bend = leg ? new T.Vector3(0.05, -1, 0.35) : new T.Vector3(1, -0.22, 0.15 * (random() - 0.5))
		hairs.grow(
			point,
			normal.normalize().multiplyScalar(length * 0.81),
			bend.multiplyScalar(length * 0.67),
			(0.0025 + long * 0.0019) * (leg ? 0.76 : 1),
			random(),
		)
	}
	return hairs.mesh()
}
