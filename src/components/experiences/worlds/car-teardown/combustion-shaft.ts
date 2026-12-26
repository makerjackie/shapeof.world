import * as T from 'three'
import { mergeOwned } from './repeated-geometry'

/** Metres in the CAD crank frame. The source shaft is Ø50 all the way
 * to its nose, too large for the illustrative 20-tooth sprocket. Preserve
 * the rear and main journals, the seal land, the 588 mm overall length and
 * the end recess. A separate adapter stays with the Ø50 pulley bore. */
export const DRIVE_FIT = {
	noseRadius: 0.0085,
	crankBore: 0.00882,
	camBore: 0.00707,
	camRadius: 0.0068,
	adapterBore: 0.00868,
	adapterRadius: 0.02484,
	sealInside: 0.0252,
	sealOutside: 0.02687,
} as const

function turn(profile: [number, number][], segments = 52) {
	return new T.LatheGeometry(
		profile.map(([r, x]) => new T.Vector2(r, x)),
		segments,
	).rotateZ(-Math.PI / 2)
}

/** The only original vertices beyond x=198 mm are the end face at 300
 * and the bottom of its axial hole at 285. Shorten this straight length,
 * then seat the turned extension against its end face. */
export function steppedCrank(source: T.BufferGeometry) {
	const shaft = source.clone()
	const positions = shaft.getAttribute('position')
	for (let i = 0; i < positions.count; i++) {
		const x = positions.getX(i)
		if (x > 0.28) positions.setX(i, x > 0.29 ? 0.22 : 0.217)
	}
	const r = DRIVE_FIT.noseRadius
	const extension = turn([
		[0, 0.22],
		[0.0249, 0.22],
		[0.0249, 0.237],
		[0.0246, 0.2375],
		[0.0227, 0.238],
		[0.0227, 0.2395],
		[0.022, 0.24],
		[0.012, 0.24],
		[0.009, 0.241],
		[r, 0.242],
		[r, 0.2994],
		[0.00795, 0.3],
		[0.00655, 0.3],
		[0.00645, 0.29975],
		[0.00645, 0.2867],
		[0.0061, 0.286],
		[0.0061, 0.285],
		[0, 0.285],
	])
	// The imported CAD carries position and normal only.
	extension.deleteAttribute('uv')
	const result = mergeOwned([shaft, extension])
	result.computeBoundingBox()
	result.computeBoundingSphere()
	return result
}

export function pulleyAdapter() {
	const a = DRIVE_FIT.adapterRadius,
		b = DRIVE_FIT.adapterBore
	return turn([
		[a - 0.0005, 0.261],
		[a, 0.2615],
		[a, 0.2995],
		[a - 0.0005, 0.3],
		[b + 0.0005, 0.3],
		[b, 0.2995],
		[b, 0.2615],
		[b + 0.0005, 0.261],
		[a - 0.0005, 0.261],
	])
}

export function oilSeal() {
	const a = DRIVE_FIT.sealOutside,
		b = DRIVE_FIT.sealInside
	return turn([
		[a - 0.0004, 0.228],
		[a, 0.2285],
		[a, 0.236],
		[a - 0.0004, 0.2366],
		[b + 0.00025, 0.2366],
		[b, 0.2362],
		[b + 0.00045, 0.232],
		[b, 0.2286],
		[b + 0.00025, 0.228],
		[a - 0.0004, 0.228],
	])
}

/** Journal OD 40 mm, big-end ID 42 mm in the imported assembly. The
 * bronze-coloured shell is split with the cap, with radial clearance. */
export function bearingShell(upper: boolean) {
	const start = upper ? 0 : Math.PI
	const face = new T.Shape()
	face.absarc(0, 0, 0.02092, start, start + Math.PI, false)
	face.absarc(0, 0, 0.02018, start + Math.PI, start, true)
	face.closePath()
	return new T.ExtrudeGeometry(face, {
		curveSegments: 28,
		bevelEnabled: false,
		steps: 1,
		depth: 0.0159,
	})
		.translate(0, 0, -0.00795)
		.rotateY(Math.PI / 2)
}

/** Lower liner scallop follows the swept 80 mm web plus 1 mm of space.
 * In the transverse section local X points along the original negative Z. */
export const CRANK_ENVELOPE = 0.081
export function relievedLiner(source: T.BufferGeometry, transverse = false) {
	const g = source.clone()
	const position = g.getAttribute('position')
	for (let i = 0; i < position.count; i++) {
		const y = position.getY(i)
		if (y > 0.06) continue
		const z = transverse ? position.getX(i) : position.getZ(i)
		const cut = Math.sqrt(Math.max(0, CRANK_ENVELOPE ** 2 - z * z))
		position.setY(i, y + Math.max(0, cut - 0.058))
	}
	g.computeVertexNormals()
	g.computeBoundingBox()
	g.computeBoundingSphere()
	return g
}

// The supplied plate has one crank opening. Re-triangulate just the two
// flat upper faces with actual through-bores for the two cam extensions.
// Retain the original lower face, bevels, fastening surfaces and shaft seal.
export const CAM_SLEEVE = {
	axisY: 0.355,
	axisZ: 0.023,
	hole: 0.0097,
	inside: 0.00698,
	outside: 0.00958,
	segments: 40,
} as const

export function drillCamBores(source: T.BufferGeometry) {
	const p = source.getAttribute('position'),
		n = source.getAttribute('normal')
	const positions: number[] = [],
		normals: number[] = [],
		indices: number[] = []
	const vertex = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => {
		normals.push(nx, ny, nz)
		return positions.push(x, y, z) / 3 - 1
	}
	for (let i = 0; i < p.count; i++) vertex(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i))
	const at = (i: number) => (source.index ? source.index.getX(i) : i)
	const faces = [
		{ x: 0.226, normal: -1, outer: new Map<string, number>() },
		{ x: 0.244, normal: 1, outer: new Map<string, number>() },
	]
	for (let i = 0; i < (source.index?.count ?? p.count); i += 3) {
		const tri = [at(i), at(i + 1), at(i + 2)]
		const upper = tri.some((j) => p.getY(j) > 0.3)
		const face = upper && faces.find((f) => tri.every((j) => Math.abs(p.getX(j) - f.x) < 0.00001))
		if (!face) indices.push(...tri)
		else for (const j of tri) face.outer.set(p.getY(j) + '/' + p.getZ(j), j)
	}
	const { axisY, axisZ, hole, segments } = CAM_SLEEVE
	const circle = Array.from({ length: segments }, (_, i) => {
		const theta = (i * 2 * Math.PI) / segments
		return new T.Vector2(Math.cos(theta), Math.sin(theta))
	})
	const holes = [-1, 1].map((side) => circle.map((v) => new T.Vector2(axisY + v.x * hole, side * axisZ + v.y * hole)))
	for (const face of faces) {
		const ids = [...face.outer.values()]
		if (ids.length < 4) throw new Error('Missing timing plate face')
		face.x = p.getX(ids[0])
		// The six-vertex top panel is convex. Only its outer perimeter is
		// ordered here. The triangulator keeps both inner loops open.
		const angle = (i: number) => Math.atan2(p.getZ(i), p.getY(i) - 0.33)
		ids.sort((a, b) => angle(a) - angle(b))
		const outline = ids.map((i) => new T.Vector2(p.getY(i), p.getZ(i)))
		for (const ring of holes) for (const v of ring) ids.push(vertex(face.x, v.x, v.y, face.normal, 0, 0))
		for (const [i, j, k] of T.ShapeUtils.triangulateShape(outline, holes)) {
			const a = ids[i],
				b = ids[j],
				c = ids[k]
			const y = (q: number) => positions[3 * q + 1],
				z = (q: number) => positions[3 * q + 2]
			const sense = (y(b) - y(a)) * (z(c) - z(a)) - (z(b) - z(a)) * (y(c) - y(a))
			if (sense * face.normal > 0) indices.push(a, b, c)
			else indices.push(a, c, b)
		}
	}
	for (const ring of holes) {
		const wall = faces.map((f) => ring.map((v, i) => vertex(f.x, v.x, v.y, 0, -circle[i].x, -circle[i].y)))
		for (let i = 0; i < segments; i++) {
			const j = (i + 1) % segments
			indices.push(wall[0][i], wall[1][i], wall[1][j], wall[0][i], wall[1][j], wall[0][j])
		}
	}
	const result = new T.BufferGeometry()
	result.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
	result.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
	result.setIndex(indices)
	result.computeBoundingBox()
	result.computeBoundingSphere()
	return result
}

export function camSleeves() {
	const { axisY, axisZ, inside: a, outside: b, segments } = CAM_SLEEVE
	return mergeOwned(
		[-1, 1].map((side) =>
			turn(
				[
					[b - 0.00025, 0.226],
					[b, 0.2265],
					[b, 0.244],
					[0.0112, 0.244],
					[0.0112, 0.2453],
					[0.0108, 0.2457],
					[a + 0.00025, 0.2457],
					[a, 0.24545],
					[a, 0.2263],
					[a + 0.00025, 0.226],
					[b - 0.00025, 0.226],
				],
				segments,
			).translate(0, axisY, side * axisZ),
		),
	)
}
