/**
 * Small solid modeller for the bracket set. Coordinates stay in full-size mm.
 * Build closed oriented shells, merge coplanar patches (including pocket mouths),
 * roll the arrises, then triangulate the faces. No runtime boolean operations.
 */
import { ShapeUtils, Vector2, Vector3 } from 'three'

const v = (x, y, z) => new Vector3(x, y, z)
const key = (p) =>
	p
		.toArray()
		.map((a) => Math.round(a * 1e5))
		.join(',')
const delta = (a, b) => a.clone().sub(b)
const EPS = 1e-5
const cross = (a, b) => new Vector3().crossVectors(a, b)
const around = (loop, i) => loop[(i + loop.length) % loop.length]
const normal = (loop) => loop.reduce((n, p, i) => n.add(cross(p, around(loop, i + 1))), v(0, 0, 0)).normalize()
const flat = (points, n) => {
	const u = cross(n, Math.abs(n.y) > 0.8 ? v(1, 0, 0) : v(0, 1, 0)).normalize()
	const t = cross(n, u)
	return points.map((p) => new Vector2(p.dot(u), p.dot(t)))
}
function inside(p, loop) {
	let state = false
	loop.forEach((q, i) => {
		const t = around(loop, i + 1)
		if (q.y > p.y !== t.y > p.y && p.x < q.x + ((t.x - q.x) * (p.y - q.y)) / (t.y - q.y)) state = !state
	})
	return state
}

/** Combine adjacent patches, removing all seams. An oppositely wound loop
 * on the same plane becomes a real opening into a blind pocket. */
function faces(patches) {
	const planes = new Map()
	for (const { points, n } of patches) {
		const k = key(n) + ':' + Math.round(points[0].dot(n) * 1e4)
		if (!planes.has(k)) planes.set(k, { n, items: [] })
		planes.get(k).items.push(points)
	}
	const result = []
	for (const { n, items } of planes.values()) {
		const edges = new Map(),
			vertices = [...new Map(items.flat().map((p) => [key(p), p])).values()]
		for (const loop of items)
			loop.forEach((a, i) => {
				const b = around(loop, i + 1),
					d = delta(b, a),
					l = d.lengthSq()
				const split = vertices
					.filter((p) => {
						const dist = delta(p, a)
						return dist.dot(d) > EPS && dist.dot(d) < l - EPS && cross(dist, d).lengthSq() < l * EPS * EPS
					})
					.sort((p, q) => d.dot(p) - d.dot(q))
				let first = a
				for (const last of [...split, b]) {
					if (!edges.delete(key(last) + '>' + key(first))) edges.set(key(first) + '>' + key(last), [first, last])
					first = last
				}
			})
		const next = new Map()
		for (const [a, b] of edges.values()) {
			if (next.has(key(a))) throw Error('Overlapping faces at ' + key(a))
			next.set(key(a), b)
		}
		const outs = [],
			holes = []
		while (next.size) {
			const start = next.keys().next().value,
				loop = []
			let k = start
			do {
				const p = next.get(k)
				if (!p) throw Error('Open contour at ' + k)
				next.delete(k)
				loop.push(p)
				k = key(p)
			} while (k !== start)
			const points = loop.filter(
				(p, i) => cross(delta(p, around(loop, i - 1)), delta(around(loop, i + 1), p)).length() > EPS,
			)
			if (normal(points).dot(n) < 0) holes.push(points)
			else outs.push({ n, outer: points, holes: [] })
		}
		for (const h of holes) {
			const group = outs.find((f) => inside(flat([h[0]], n)[0], flat(f.outer, n)))
			if (!group) throw Error('Pocket mouth outside face at ' + key(h[0]))
			group.holes.push(h)
		}
		result.push(...outs)
	}
	return result
}

/** A corner is shared by three planes. Keep the bottom of an inside
 * shoulder square so it cannot invade the mating piece. */
function roundEdges(planes, radius) {
	const edges = new Map(),
		corners = new Map()
	const all = []
	for (const { n, outer, holes } of planes) {
		const loops = [outer, ...holes].map((loop) =>
			loop.map((a, i) => {
				const b = around(loop, i + 1),
					d = delta(b, a).normalize()
				const e = { a, b, n, d, k: key(a), other: null }
				const back = edges.get(key(b) + '>' + e.k)
				if (back) {
					back.other = e
					e.other = back
					const angle = Math.acos(Math.min(1, Math.max(-1, n.dot(back.n))))
					const convex = cross(n, back.n).dot(d) > 0
					e.r = back.r = convex ? radius : 0
					e.inset = back.inset = e.r * Math.tan(angle / 2)
				}
				edges.set(e.k + '>' + key(b), e)
				if (!corners.has(e.k)) corners.set(e.k, [])
				corners.get(e.k).push(e)
				return e
			}),
		)
		all.push({ loops, n })
	}
	for (const { loops } of all)
		for (const loop of loops)
			loop.forEach((e, i) => {
				if (!e.other) throw Error('Unpaired edge ' + e.k + ' → ' + key(e.b))
				const before = around(loop, i - 1)
				e.next = around(loop, i + 1)
				const den = cross(before.d, e.d).dot(e.n)
				e.p = e.a
					.clone()
					.addScaledVector(e.d, before.inset / den)
					.addScaledVector(before.d, -e.inset / den)
			})

	for (const es of corners.values()) {
		const sharp = es.filter((h) => !h.r)
		if (es.length > 3 || sharp.length === 1) {
			// Both roundovers must reach a re-entrant seam at the same point,
			// including where the adjoining sides have different slopes.
			for (const a of sharp) {
				const b = a.other.next
				a.p.lerp(b.p, 0.5)
				b.p.copy(a.p)
			}
		}
		if (es.length === 3 && sharp.length === 2) {
			// One arris ends in a flat face. Insert its two endpoints in that
			// face's boundary rather than leaving a sliver of duplicate surface.
			const side = es.find((h) => h.r)
			const base = sharp.find((e) => e.other.next === side)
			base.trim = [side.other.next.p, side.p]
		}
	}
	const mesh = []
	const vert = (p, n, wear = 0) => ({ p, n, wear })
	function tri(a, b, c) {
		const norm = cross(delta(b.p, a.p), delta(c.p, a.p))
		if (norm.lengthSq() < 1e-12) return
		mesh.push(a, b, c)
	}
	for (const { loops, n } of all) {
		const rings = loops.map((loop) => loop.flatMap((e) => e.trim || [e.p]))
		const polygons = rings.map((ring) => flat(ring, n))
		const pts = rings.flat().map((p) => vert(p, n))
		// Earcut can bridge two exactly aligned holes with a T-junction.
		function fill(a, b, c) {
			for (const [i, j, k] of [
				[a, b, c],
				[b, c, a],
				[c, a, b],
			]) {
				const d = delta(pts[j].p, pts[i].p),
					len = d.lengthSq()
				const s = pts.findIndex(({ p }, id) => {
					if (id === i || id === j || id === k) return false
					const t = delta(p, pts[i].p)
					return d.dot(t) > EPS && d.dot(t) < len - EPS && cross(d, t).lengthSq() < EPS * EPS * len
				})
				if (s >= 0) {
					fill(i, s, k)
					fill(s, j, k)
					return
				}
			}
			tri(pts[a], pts[b], pts[c])
		}
		for (const t of ShapeUtils.triangulateShape(polygons[0], polygons.slice(1))) fill(...t)
	}
	// Quadratic fillet with a smooth normal. Where two fillets end at a
	// re-entrant corner their common boundary is a single straight diagonal.
	for (const es of corners.values()) {
		for (const e of es) {
			const end = e.other.next
			const arc = [vert(e.p, e.n)]
			if (e.r > 0 && !es.some((h) => h.trim)) {
				const m = e.p.clone().lerp(end.p, 0.5)
				const n = e.n.clone().add(end.n).normalize()
				const mixed = es.some((h) => !h.r)
				if (!mixed) m.addScaledVector(n, e.r * (1 - Math.sqrt((1 + e.n.dot(end.n)) * 0.5)))
				arc.push(vert(m, n, 1))
			}
			arc.push(vert(end.p, end.n))
			e.arc = arc
		}
	}
	for (const e of edges.values()) {
		if (e.k > key(e.b)) continue
		if (!e.r) continue
		const a = e.arc,
			b = e.other.arc.slice().reverse()
		if (a.length === 2 && b.length === 3) {
			tri(a[0], a[1], b[1])
			tri(a[1], b[2], b[1])
			tri(a[0], b[1], b[0])
			continue
		}
		if (b.length === 2 && a.length === 3) {
			tri(a[1], b[1], b[0])
			tri(a[0], a[1], b[0])
			tri(a[1], a[2], b[1])
			continue
		}
		for (let j = 1; j < a.length; j++) {
			tri(a[j - 1], a[j], b[j])
			tri(a[j - 1], b[j], b[j - 1])
		}
	}
	for (const es of corners.values()) {
		if (es.some((h) => !h.r)) continue
		const points = []
		let e = es[0]
		do {
			points.push(...e.arc.slice(0, -1))
			e = e.other.next
		} while (e !== es[0])
		const center = v(0, 0, 0),
			n = v(0, 0, 0)
		for (const t of points) {
			center.add(t.p)
			n.add(t.n)
		}
		center.divideScalar(points.length)
		n.normalize()
		if (es.every((h) => h.r)) {
			const sphere = es[0].p.clone().addScaledVector(es[0].n, -radius)
			center.copy(sphere).addScaledVector(n, radius)
		}
		const c = vert(center, n, 1)
		points.forEach((p, i) => tri(c, around(points, i + 1), p))
	}
	return mesh
}

// Looking down, a rectangle winds anticlockwise about +Y.
const rect = (cx, y, cz, w, d) => [
	v(cx - w / 2, y, cz + d / 2),
	v(cx + w / 2, y, cz + d / 2),
	v(cx + w / 2, y, cz - d / 2),
	v(cx - w / 2, y, cz - d / 2),
]
export class Blank {
	patches = []
	face(points, direction, hole = false) {
		if (direction && normal(points).dot(direction) < 0) points = points.slice().reverse()
		this.patches.push({ points, n: normal(points).multiplyScalar(hole ? -1 : 1) })
	}
	skin(a, b) {
		a.forEach((p, i) => this.face([p, around(a, i + 1), around(b, i + 1), b[i]]))
	}
	/** Loft from the lower rectangle to the upper. */
	loft(x, z, levels, cap = true) {
		const rings = levels.map(([y, w, d]) => rect(x, y, z, w, d))
		this.face(rings[0].slice().reverse())
		for (let i = 1; i < rings.length; i++) this.skin(rings[i - 1], rings[i])
		if (cap) this.face(rings.at(-1))
	}
	/** Blind, potentially tapered, socket. Sign of depth points into the stock. */
	pocket(x, y, z, w, d, depth, wEnd = w, dEnd = d) {
		const a = rect(x, y, z, w, d),
			b = rect(x, y + depth, z, wEnd, dEnd)
		if (depth < 0) {
			a.reverse()
			b.reverse()
		}
		this.face(a, null, true)
		this.skin(b, a)
		this.face(b.slice().reverse())
	}
	/** Extrusion in X or Z with a scroll-cut underside and open lap(s).
	 * The optional tongue has recessed cheeks in the middle of the arm. */
	timber(axis, offset, width, outline, tongue) {
		const point = (s, h, a) => (axis === 'x' ? v(s, h, offset + a) : v(offset - a, h, s))
		const loop = ShapeUtils.area(outline.map(([s, h]) => new Vector2(s, h))) > 0 ? outline : outline.slice().reverse()
		const section = (polygon, cut) => {
			const a = polygon.map(([s, h]) => point(s, h, -width / 2)),
				b = polygon.map(([s, h]) => point(s, h, width / 2))
			this.face(a.slice().reverse())
			this.face(b)
			polygon.forEach(([s], i) => {
				if (s !== cut || around(polygon, i + 1)[0] !== cut) this.face([a[i], around(a, i + 1), around(b, i + 1), b[i]])
			})
		}
		if (!tongue) {
			section(loop)
			return
		}
		const [half, bottom, top, thick] = tongue
		// The wings meet a narrower tenon. Each shoulder is one U-shaped face.
		for (const side of [-1, 1]) {
			const cut = side * half
			const wing = loop.filter(([s]) => s * side >= half)
			section(wing, cut)
			const low = Math.min(...wing.filter(([s]) => s === cut).map(([, y]) => y))
			const shape = [
				[-width / 2, low],
				[-width / 2, top],
				[-thick / 2, top],
				[-thick / 2, bottom],
				[thick / 2, bottom],
				[thick / 2, top],
				[width / 2, top],
				[width / 2, low],
			]
			this.face(
				shape.map(([l, y]) => point(cut, y, l)),
				delta(point(-side, 0, 0), point(0, 0, 0)),
			)
		}
		const end = (s) =>
			[
				[bottom, -thick / 2],
				[top, -thick / 2],
				[top, thick / 2],
				[bottom, thick / 2],
			].map(([y, l]) => point(s, y, l))
		this.skin(end(-half), end(half))
	}
	finish(radius) {
		return roundEdges(faces(this.patches), radius)
	}
}
