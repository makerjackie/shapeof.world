import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { MeshoptDecoder } from 'meshoptimizer/decoder'
import arm from './art/arm.bin?url'
import wheel from './art/wheel.bin?url'
import fittings from './art/fittings.bin?url'
import bed from './art/bed.bin?url'
import { TURN, distance, mix, type Point } from './model'

export const FINISH = {
	enamel: 0,
	nickel: 1,
	brass: 2,
	iron: 3,
	leaf: 4,
	walnut: 5,
	maple: 6,
	spool: 7,
	satin: 8,
	black: 9,
	oak: 10,
	denim: 11,
	upper: 12,
	bobbin: 13,
	needle: 14,
	blade: 15,
	plate: 16,
	selvage: 17,
	eye: 18,
	winding: 19,
	race: 20,
	fiber: 21,
	cut: 22,
	dialMark: 23,
	warp: 24,
	weft: 25,
} as const
export type Surface = keyof typeof FINISH

/** Packed by scripts/sewing-machine/tools.mjs. Positions are 10 µm units.
 * Normals keep all 16 bits so that the reflection does not break into facets. */
async function unpack(url: string, signal: AbortSignal) {
	const response = await fetch(url, { signal })
	if (!response.ok) throw new Error('Could not load the sewing machine casting')
	const raw = await response.arrayBuffer()
	const buf =
		new Uint8Array(raw)[0] === 31
			? await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
			: raw
	const [n, count, size, stride] = new Uint32Array(buf, 0, 4)
	const verts = new Int16Array((n * stride) / 2),
		index = new Uint32Array(count)
	await MeshoptDecoder.ready
	MeshoptDecoder.decodeVertexBuffer(new Uint8Array(verts.buffer), n, stride, new Uint8Array(buf, 16, size))
	MeshoptDecoder.decodeIndexBuffer(new Uint8Array(index.buffer), count, 4, new Uint8Array(buf, 16 + size))
	const p = new Float32Array(n * 3),
		normals = new Int16Array(n * 3),
		finish = new Uint8Array(n)
	for (let i = 0; i < n; i++) {
		for (let a = 0; a < 3; a++) {
			p[i * 3 + a] = verts[i * 8 + a] / 100 + (a ? 0 : 120)
			normals[i * 3 + a] = verts[i * 8 + a + 3]
		}
		finish[i] = verts[i * 8 + 6]
	}
	const g = new T.BufferGeometry()
	g.setAttribute('position', new T.BufferAttribute(p, 3))
	g.setAttribute('normal', new T.BufferAttribute(normals, 3, true))
	g.setAttribute('finish', new T.BufferAttribute(finish, 1))
	g.setIndex(new T.BufferAttribute(index, 1))
	return g
}
export function castings(signal: AbortSignal) {
	return Promise.all([arm, wheel, fittings, bed].map(url => unpack(url, signal)))
}

export function surface(g: T.BufferGeometry, finish: Surface) {
	g.setAttribute('finish', new T.BufferAttribute(new Uint8Array(g.getAttribute('position').count).fill(FINISH[finish]), 1))
	return g
}

export function skin(
	rows: number,
	cols: number,
	point: (u: number, v: number, i: number, j: number, piece: number) => Point,
	closed = true,
	pieces = 1,
) {
	const stride = closed ? cols : cols + 1
	const count = (rows + 1) * stride * pieces
	const pos = new Float32Array(count * 3)
	const uv = new Float32Array(count * 2)
	const Index = count > 65535 ? Uint32Array : Uint16Array
	const tri = new Index(rows * cols * 6 * pieces)
	let next = 0
	// Several unconnected pieces can share one allocation. Restart the
	// index strip at each piece so adjacent tufts have no shared normals.
	for (let row = 0; row < (rows + 1) * pieces; row++) {
		const i = row % (rows + 1)
		const piece = (row - i) / (rows + 1)
		for (let j = 0; j < stride; j++) {
			const u = i / rows,
				v = j / cols
			const k = row * stride + j
			const p = point(u, v, i, j, piece)
			pos[k * 3] = p[0]
			pos[k * 3 + 1] = p[1]
			pos[k * 3 + 2] = p[2]
			uv[k * 2] = u
			uv[k * 2 + 1] = v
			if (i === 0 || j === cols) continue
			const a = k - stride
			const b = (row - 1) * stride + ((j + 1) % stride)
			tri[next++] = a
			tri[next++] = b
			tri[next++] = k
			tri[next++] = k
			tri[next++] = b
			tri[next++] = b + stride
		}
	}
	const g = new T.BufferGeometry()
	g.setAttribute('position', new T.BufferAttribute(pos, 3))
	g.setAttribute('uv', new T.BufferAttribute(uv, 2))
	g.setIndex(new T.BufferAttribute(tri, 1))
	g.computeVertexNormals()
	return g
}

export const vec = (p: Point) => new T.Vector3(...p)
export class Batch {
	pieces: T.BufferGeometry[] = []

	add(g: T.BufferGeometry, finish: Surface) {
		if (!g.index) g.setIndex(Array.from({ length: g.getAttribute('position').count }, (_, i) => i))
		this.pieces.push(surface(g, finish))
	}
	box(p: Point, size: Point, r: number, finish: Surface, angle = 0, axis: 'x' | 'y' | 'z' = 'z') {
		const g = new RoundedBoxGeometry(...size, 1, r)
		if (angle !== 0) {
			if (axis === 'x') g.rotateX(angle)
			else if (axis === 'y') g.rotateY(angle)
			else g.rotateZ(angle)
		}
		this.add(g.translate(...p), finish)
	}
	turn(p: Point, axis: 'x' | 'y' | 'z', profile: [number, number][], finish: Surface, n = 32) {
		const g = new T.LatheGeometry(
			profile.map(([d, r]) => new T.Vector2(r, d)),
			n,
		)
		if (axis === 'x') g.rotateZ(-Math.PI / 2)
		if (axis === 'z') g.rotateX(Math.PI / 2)
		this.add(g.translate(...p), finish)
	}
	drum(p: Point, axis: 'x' | 'y' | 'z', h: number, r: number, finish: Surface, n = 28) {
		const d = h / 2,
			b = Math.min(h * 0.17, r * 0.15, 0.48)
		this.turn(
			p,
			axis,
			[
				[-d, 0],
				[-d, r - b],
				[-d + b * 0.25, r - b * 0.24],
				[-d + b, r],
				[d - b, r],
				[d - b * 0.25, r - b * 0.24],
				[d, r - b],
				[d, 0],
			],
			finish,
			n,
		)
	}
	ring(p: Point, r: number, radius: number, finish: Surface, axis: 'x' | 'y' | 'z' = 'x') {
		const g = new T.TorusGeometry(r, radius, 8, 36)
		if (axis === 'x') g.rotateY(Math.PI / 2)
		if (axis === 'y') g.rotateX(Math.PI / 2)
		this.add(g.translate(...p), finish)
	}
	wire(path: Point[], r: number, finish: Surface, n = 6, smooth = 4) {
		const curve = new T.CatmullRomCurve3(path.map(vec))
		this.add(new T.TubeGeometry(curve, smooth * (path.length - 1), r, n), finish)
	}
	build() {
		return mergeGeometries(this.pieces)
	}
}

// Long, straight runs still need sections for the twist. Subdivision is
// linear, so it leaves the measured length and the bend in the eye intact.
export function densify(points: Point[], limit: number, spacing: number) {
	const result = [points[0]]
	for (let i = 1; i < points.length; i++) {
		const a = points[i - 1],
			b = points[i]
		if (Math.min(a[1], b[1]) < limit) {
			const n = Math.ceil(distance(a, b) / spacing)
			for (let j = 1; j < n; j++) result.push([mix(a[0], b[0], j / n), mix(a[1], b[1], j / n), mix(a[2], b[2], j / n)])
		}
		result.push(b)
	}
	return result
}

// A constant topology swept along a moving polyline. Parallel transport keeps
// the plies from flipping where the centreline straightens or reverses.
export class Yarn extends T.BufferGeometry {
	private readonly pos: T.BufferAttribute
	private readonly normals: T.BufferAttribute
	private readonly tex: T.BufferAttribute
	private readonly sides: number
	private readonly radius: number
	private readonly hairs: number
	private readonly stride: number
	private readonly rim: { x: number; y: number; cos3: number; sin3: number; cos11: number; sin11: number }[]

	constructor(finish: 'upper' | 'bobbin', radius: number, limit: number, sides = 14) {
		super()
		this.sides = sides
		this.radius = radius
		this.hairs = sides >= 24 ? 8 : 0
		this.stride = sides + 1 + 2 * this.hairs
		// The section is constant. Rotate its three plies and its eleven
		// finer ridges once per ring instead of taking five trig functions
		// at each vertex of a moving strand.
		this.rim = Array.from({ length: sides + 1 }, (_, i) => {
			const a = (TURN * i) / sides
			return {
				x: Math.cos(a),
				y: Math.sin(a),
				cos3: Math.cos(3 * a),
				sin3: Math.sin(3 * a),
				cos11: Math.cos(11 * a),
				sin11: Math.sin(11 * a),
			}
		})
		const n = this.stride * limit
		const attr = (size: number) => new T.BufferAttribute(new Float32Array(n * size), size).setUsage(T.DynamicDrawUsage)
		this.pos = attr(3)
		this.normals = attr(3)
		this.tex = attr(2)
		this.setAttribute('position', this.pos)
		this.setAttribute('normal', this.normals)
		this.setAttribute('uv', this.tex)
		surface(this, finish)
		const Index = n > 65535 ? Uint32Array : Uint16Array
		const tri = new Index((limit - 1) * (sides + this.hairs) * 6)
		let offset = 0
		for (let i = 1; i < limit; i++)
			for (let j = 0; j < sides + this.hairs; j++) {
				const k = j < sides ? j : sides + 1 + (j - sides) * 2
				const a = (i - 1) * this.stride + k,
					b = a + this.stride
				tri[offset++] = a
				tri[offset++] = a + 1
				tri[offset++] = b
				tri[offset++] = b
				tri[offset++] = a + 1
				tri[offset++] = b + 1
			}
		this.setIndex(new T.BufferAttribute(tri, 1))
	}

	sweep(points: Point[], offset = 0, gauge: number | ((p: Point) => number) = this.radius) {
		const n = this.sides,
			normal = new T.Vector3(0, 0, 1),
			tangent = new T.Vector3()
		const side = new T.Vector3(),
			axis = new T.Vector3(),
			next = new T.Vector3(),
			prev = new T.Vector3()
		const position = this.pos.array,
			normals = this.normals.array,
			uv = this.tex.array
		const fringeCos = Math.cos(0.0275),
			fringeSin = Math.sin(0.0275)
		const spun = this.sides >= 18
		const rings = points.length * this.stride
		if (rings > this.pos.count) throw new RangeError('Thread longer than its sweep buffer')
		let length = offset
		for (let i = 0; i < points.length; i++) {
			const p = points[i]
			const radius = typeof gauge === 'number' ? gauge : gauge(p)
			prev.fromArray(p).sub(axis.fromArray(points[i - 1] ?? p))
			if (i) length += prev.length()
			next.fromArray(points[i + 1] ?? p).sub(axis.fromArray(p))
			tangent.copy(prev.normalize()).add(next.normalize()).normalize()
			if (Math.abs(normal.dot(tangent)) > 0.999) {
				if (Math.abs(tangent.x) < 0.87) normal.set(1, 0, 0)
				else normal.set(0, 1, 0)
			}
			normal.addScaledVector(tangent, -normal.dot(tangent)).normalize()
			side.crossVectors(tangent, normal)
			// Three lobes with narrow valleys. The normal includes the slope
			// both around and along the yarn, which catches light as it bends.
			const spin = spun ? 0.075 * Math.sin(length * 8.7) + 0.041 * Math.sin(length * 23) - length * 5.73 : 0
			const c3 = Math.cos(3 * spin),
				s3 = Math.sin(3 * spin)
			const c11 = spun ? Math.cos(11 * spin + length * 12) : 0,
				s11 = spun ? Math.sin(11 * spin + length * 12) : 0
			for (let j = 0; j <= n; j++) {
				const ring = this.rim[j]
				const a = ring.x,
					b = ring.y
				const ix = i * this.stride + j
				const c = ring.cos3 * c3 - ring.sin3 * s3,
					s = ring.sin3 * c3 + ring.cos3 * s3
				const r = spun
					? radius * (0.941 - 0.097 * c - 0.061 * c * c + 0.012 * (ring.sin11 * c11 + ring.cos11 * s11))
					: radius
				const slope = spun ? radius * 3 * s * (0.086 + 0.108 * c) : 0
				// Write the three streams together. The close shot can carry
				// 80,000 moving vertices on the upper thread alone.
				let x = normal.x * a + side.x * b,
					y = normal.y * a + side.y * b,
					z = normal.z * a + side.z * b
				const v = ix * 3
				position[v] = p[0] + r * x
				position[v + 1] = p[1] + r * y
				position[v + 2] = p[2] + r * z
				if (spun) {
					const rise = 5.73 * slope,
						fall = slope / r
					const u = b * fall,
						w = -a * fall
					x = x + tangent.x * rise + normal.x * u + side.x * w
					y = y + tangent.y * rise + normal.y * u + side.y * w
					z = z + tangent.z * rise + normal.z * u + side.z * w
					const unit = 1 / (Math.sqrt(x * x + y * y + z * z) || 1)
					x *= unit
					y *= unit
					z *= unit
				}
				normals[v] = x
				normals[v + 1] = y
				normals[v + 2] = z
				uv[2 * ix] = length
				uv[2 * ix + 1] = j / n
			}
			// Fine ends that rise away from the plies. They lie down where the
			// yarn is pressed into the needle groove and against the opening.
			const fluffy = Math.max(0, Math.min(1, (p[0] - 0.68) * 2)) * (p[1] > -12 && p[1] < 14 ? 1 : 0)
			for (let j = 0; j < this.hairs; j++) {
				const twist = length * 5.73 + j * 2.368 + 0.24 * Math.sin(3.81 * length + j * 3.8)
				const loose = Math.max(0, Math.cos(length * (4 + 0.25 * j) + j * 7.9))
				const r = radius * (0.835 + loose * loose * (0.106 + fluffy * 0.287))
				const x = Math.cos(twist),
					y = Math.sin(twist)
				for (let k = 0; k < 2; k++) {
					const angle = twist + (k - 0.5) * 0.055
					const ix = i * this.stride + n + 1 + 2 * j + k
					const sn = k === 0 ? -fringeSin : fringeSin
					const a = x * fringeCos - y * sn,
						b = y * fringeCos + x * sn
					const v = ix * 3
					const nx = normal.x * a + side.x * b,
						ny = normal.y * a + side.y * b,
						nz = normal.z * a + side.z * b
					position[v] = p[0] + r * nx
					position[v + 1] = p[1] + r * ny
					position[v + 2] = p[2] + r * nz
					normals[v] = nx
					normals[v + 1] = ny
					normals[v + 2] = nz
					uv[ix * 2] = length
					uv[ix * 2 + 1] = angle / TURN + 1024
				}
			}
		}
		this.setDrawRange(0, (points.length - 1) * 6 * (n + this.hairs))
		for (const a of [this.pos, this.normals, this.tex]) {
			a.clearUpdateRanges()
			a.addUpdateRange(0, rings * a.itemSize)
			a.needsUpdate = true
		}
	}
}
