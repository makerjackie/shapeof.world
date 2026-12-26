import {BufferGeometry, Color, Float32BufferAttribute, Vector3} from 'three'

export type XYZ = [number, number, number]
export const tau = Math.PI * 2
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export function ease(x: number, a: number, b: number) {
	const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
	return t * t * (3 - 2 * t)
}

/** Interpolate a design section without a kink at a control station. */
export function profile(knots: [number, number][]) {
	const last = knots.length - 1
	const slopes = knots.map(([x, y], i) => {
		const [x0, y0] = knots[i - 1] ?? [x, y]
		const [x1, y1] = knots[i + 1] ?? [x, y]
		if (i === 0 || i === last) return (y1 - y0) / (x1 - x0)
		const a = (y - y0) / (x - x0), b = (y1 - y) / (x1 - x)
		return a * b <= 0 ? 0 : (2 * a * b) / (a + b)
	})
	return (x: number) => {
		if (x <= knots[0][0]) return knots[0][1]
		if (x >= knots[last][0]) return knots[last][1]
		let i = 0
		while (knots[i + 1][0] < x) i++
		const [x0, y0] = knots[i], [x1, y1] = knots[i + 1]
		const h = x1 - x0, t = (x - x0) / h
		return lerp(y0, y1, t * t * (3 - 2 * t)) + h * t * (1 - t) * ((1 - t) * slopes[i] - t * slopes[i + 1])
	}
}

/** Bake the strips of one finish into a single indexed mesh. The car has no downloaded meshes or textures. */
export class Skin {
	private readonly positions: number[] = []
	private readonly uvs: number[] = []
	private readonly colors: number[] = []
	private readonly indices: number[] = []
	private readonly smoothSeams: [number, number][] = []
	private readonly localNormals: [number, XYZ][] = []

	patch(color: number, nx: number, ny: number, at: (u: number, v: number) => XYZ, periodic = false, localNormal?: (p: XYZ) => XYZ) {
		const start = this.positions.length / 3, rgb = new Color(color)
		for (let j = 0; j <= ny; j++) {
			for (let i = 0; i <= nx; i++) {
				const u = i / nx, v = j / ny
				const p = at(u, v)
				if (localNormal) this.localNormals.push([this.positions.length / 3, localNormal(p)])
				this.positions.push(...p)
				this.uvs.push(u, v)
				this.colors.push(rgb.r, rgb.g, rgb.b)
				if (i < nx && j < ny) {
					const a = start + j * (nx + 1) + i, b = a + 1, d = a + nx + 1, c = d + 1
					this.indices.push(a, b, d, b, c, d)
				}
			}
			if (periodic) {
				const a = start + j * (nx + 1)
				this.smoothSeams.push([a, a + nx])
			}
		}
	}

	/** Parallel-transported section. Avoids Frenet frame flips on long, almost straight trim. */
	tube(color: number, radius: number, n: number, at: (t: number) => XYZ, sides = 5) {
		const p = Array.from({length: n + 1}, (_, i) => new Vector3(...at(i / n)))
		const a: Vector3[] = [], b: Vector3[] = []
		for (let i = 0; i <= n; i++) {
			const t = p[Math.min(i + 1, n)].clone().sub(p[Math.max(0, i - 1)]).normalize()
			const hint = a[i - 1] ?? new Vector3(0, +(Math.abs(t.y) < .95), +(Math.abs(t.y) >= .95))
			b.push(t.clone().cross(hint).normalize())
			a.push(b[i].clone().cross(t))
		}
		this.patch(color, sides, n, (u, v) => {
			const i = Math.round(v * n)
			return p[i].clone().addScaledVector(a[i], radius * Math.cos(tau * u))
				.addScaledVector(b[i], radius * Math.sin(tau * u)).toArray()
		}, true)
	}

	geometry() {
		const g = new BufferGeometry()
		g.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
		g.setAttribute('uv', new Float32BufferAttribute(this.uvs, 2))
		g.setAttribute('color', new Float32BufferAttribute(this.colors, 3))
		g.setIndex(this.indices)
		g.computeVertexNormals()
		const normal = g.getAttribute('normal'), a = new Vector3(), b = new Vector3()
		for (const [i, j] of this.smoothSeams) {
			a.fromBufferAttribute(normal, i).add(b.fromBufferAttribute(normal, j)).normalize()
			normal.setXYZ(i, a.x, a.y, a.z)
			normal.setXYZ(j, a.x, a.y, a.z)
		}
		for (const [i, direction] of this.localNormals) {
			a.fromArray(direction).normalize()
			normal.setXYZ(i, a.x, a.y, a.z)
		}
		g.computeBoundingSphere()
		return g
	}
}
