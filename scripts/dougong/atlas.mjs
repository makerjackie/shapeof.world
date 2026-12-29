/** Make one chart per connected, axis-projectable patch, including the
 * roundovers. Only ambient visibility uses this UV set. Wood is volumetric. */
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { Vector3 } from 'three'
const pos = (t) =>
	t.p
		.toArray()
		.map((n) => Math.round(n * 1e3))
		.join(',')
const axes = ['x', 'y', 'z']

function charts(part) {
	// Seats at a chart seam need distinct UVs even if the normal is smooth.
	part.triangles = part.triangles.map((t) => ({ ...t }))
	const ts = part.triangles,
		edges = new Map(),
		faces = []
	for (let i = 0; i < ts.length; i += 3) {
		const vs = ts.slice(i, i + 3)
		const [a, b, c] = vs.map((t) => t.p)
		const n = new Vector3().subVectors(b, a).cross(c.clone().sub(a)).normalize()
		const axis = axes.reduce((u, v) => (Math.abs(n[u]) > Math.abs(n[v]) ? u : v))
		const label = axis + Math.sign(n[axis])
		const face = { label, axis, vs, links: [] }
		faces.push(face)
		for (let j = 0; j < 3; j++) {
			const first = pos(vs[j]),
				last = pos(vs[(j + 1) % 3]),
				other = edges.get(last + '>' + first)
			if (other && other.label === label) {
				other.links.push(face)
				face.links.push(other)
			}
			edges.set(first + '>' + last, face)
		}
	}
	const groups = []
	for (const start of faces) {
		if (start.seen) continue
		const group = new Set([start]),
			points = []
		for (const f of group) {
			f.seen = true
			for (const other of f.links) group.add(other)
			points.push(...f.vs)
		}
		const coord = axes
			.filter((a) => a !== start.axis)
			.map((a) => {
				const vals = points.map((t) => t.p[a]),
					lo = Math.min(...vals)
				return { a, lo, span: Math.max(...vals) - lo }
			})
			.sort((a, b) => b.span - a.span)
		groups.push({ coord, points })
	}
	return groups
}

export function unwrap(bracket) {
	const groups = bracket.flatMap(charts)
	const width = 1536
	let scale = 5.6,
		height = 0
	for (;;) {
		for (const g of groups) {
			const [w, h] = g.coord.map(({ span }) => Math.ceil(span / scale))
			g.w = w + 5
			g.h = h + 5
		}
		groups.sort((a, b) => b.h - a.h || b.w - a.w)
		let x = 0,
			y = 0,
			row = 0
		for (const g of groups) {
			if (x + g.w > width) {
				x = 0
				y += row
				row = 0
			}
			g.left = x
			g.top = y
			x += g.w
			row = Math.max(g.h, row)
		}
		height = Math.ceil((y + row) / 4) * 4
		if (height <= 1536) break
		scale += 0.25
	}
	groups.forEach(({ coord, points, left, top, w, h }) => {
		for (const t of points) {
			const [u, v] = coord.map(({ a, lo, span }, i) => ((t.p[a] - lo) / span) * ((i ? h : w) - 5))
			t.uv = [(left + 2.5 + u) / width, (top + 2.5 + v) / height].map((n) => Math.round(n * 65535))
		}
	})
	console.log(
		groups.length + ' ambient charts on ' + width + '×' + height + ' at ' + scale.toFixed(1) + ' mm per texel',
	)
	return { width, height }
}

export function bake(bracket, { width, height }, output) {
	mkdirSync('out', { recursive: true })
	const input = []
	for (const { level, triangles } of bracket)
		for (const t of triangles) input.push(...t.p.toArray(), ...t.n.toArray(), ...t.uv, level)
	const dir = mkdtempSync('out/dougong-')
	try {
		writeFileSync(dir + '/dg-light.bin', Buffer.from(new Float32Array(input).buffer))
		execFileSync('c++', [
			'-std=c++17',
			'-O3',
			'-ffast-math',
			'-pthread',
			'scripts/dougong/light.cpp',
			'-o',
			dir + '/dg-light',
		])
		execFileSync(resolve(dir, 'dg-light'), [String(width), String(height), String(input.length / 27)], {
			cwd: dir,
			stdio: 'inherit',
		})
		execFileSync('cwebp', ['-quiet', '-m', '6', '-q', '85', '-o', output + '/ao.webp', '--', dir + '/dg-light.ppm'])
	} finally {
		rmSync(dir, { recursive: true, force: true })
	}
}
