import * as T from 'three'

type Vertex = { point: T.Vector3; normal: T.Vector3 }
type Half = { positions: number[]; normals: number[] }

function triangle(half: Half, a: Vertex, b: Vertex, c: Vertex) {
	for (const v of [a, b, c]) {
		half.positions.push(v.point.x, v.point.y, v.point.z)
		half.normals.push(v.normal.x, v.normal.y, v.normal.z)
	}
}

function halfGeometry(half: Half) {
	const g = new T.BufferGeometry()
	g.setAttribute('position', new T.Float32BufferAttribute(half.positions, 3))
	g.setAttribute('normal', new T.Float32BufferAttribute(half.normals, 3))
	g.computeBoundingBox()
	g.computeBoundingSphere()
	return g
}

/** The STEP export joins the rod and cap into a single solid. Split it at
 * the big-end centreline, interpolating the original surface normals. The
 * two cuts through this particular annulus are separate convex pads. */
export function splitBigEnd(source: T.BufferGeometry) {
	const positions = source.getAttribute('position'),
		normals = source.getAttribute('normal')
	const indices = source.index
	const vertices = Array.from({ length: positions.count }, (_, i) => {
		const point = new T.Vector3().fromBufferAttribute(positions, i)
		if (Math.abs(point.y) < 1e-7) point.y = 0
		return { point, normal: new T.Vector3().fromBufferAttribute(normals, i) }
	})
	const upper: Half = { positions: [], normals: [] }
	const lower: Half = { positions: [], normals: [] }
	const seam = new Map<string, T.Vector3>()
	const at = (i: number) => vertices[indices ? indices.getX(i) : i]
	for (let i = 0; i < (indices?.count ?? positions.count); i += 3) {
		const tri = [at(i), at(i + 1), at(i + 2)]
		const top: Vertex[] = [],
			bottom: Vertex[] = []
		for (let j = 0; j < 3; j++) {
			const a = tri[j],
				b = tri[(j + 1) % 3]
			if (a.point.y >= 0) top.push(a)
			if (a.point.y <= 0) bottom.push(a)
			if (a.point.y * b.point.y >= 0) continue
			const t = a.point.y / (a.point.y - b.point.y)
			const cut = {
				point: a.point.clone().lerp(b.point, t).setY(0),
				normal: a.normal.clone().lerp(b.normal, t).normalize(),
			}
			top.push(cut)
			bottom.push(cut)
		}
		for (const { point } of top) if (point.y === 0) seam.set(Math.round(point.x * 1e7) + '/' + Math.round(point.z * 1e7), point)
		for (let j = 2; j < top.length; j++) triangle(upper, top[0], top[j - 1], top[j])
		for (let j = 2; j < bottom.length; j++) triangle(lower, bottom[0], bottom[j - 1], bottom[j])
	}
	for (const side of [-1, 1]) {
		const pad = [...seam.values()].filter((p) => p.z * side > 0)
		if (pad.length < 3) throw new Error('Unexpected big-end section in the engine asset')
		const center = pad.reduce((v, p) => v.add(p), new T.Vector3()).multiplyScalar(1 / pad.length)
		const angle = (p: T.Vector3) => Math.atan2(p.z - center.z, p.x - center.x)
		pad.sort((a, b) => angle(a) - angle(b))
		const up = new T.Vector3(0, 1, 0),
			down = new T.Vector3(0, -1, 0)
		for (let i = 0; i < pad.length; i++) {
			const a = pad[i],
				b = pad[(i + 1) % pad.length]
			triangle(upper, { point: center, normal: down }, { point: a, normal: down }, { point: b, normal: down })
			triangle(lower, { point: center, normal: up }, { point: b, normal: up }, { point: a, normal: up })
		}
	}
	return { upper: halfGeometry(upper), lower: halfGeometry(lower) }
}
