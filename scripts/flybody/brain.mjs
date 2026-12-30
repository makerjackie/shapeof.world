// Run from the repository root with node scripts/flybody/brain.mjs.
// Morphology © FlyEM / HHMI Janelia, Cambridge, MRC LMB & Google Research, CC BY 4.0.
// MaleCNS v1.0 identifiers from the earlier atlas, stratified by region. See SOURCES.md.
import ids from './neurons.json' with { type: 'json' }
import { sources } from './fetch.mjs'
import { writeFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'

const url = 'https://storage.googleapis.com/flyem-male-cns/v1.0/segmentation/skeletons-malecns/skeletons-precomputed/'
const read = await sources('skeletons', url, Object.values(ids).flat())

const dest = 'src/components/experiences/worlds/flybody/art/'
// Keep the brain and the starts of the descending processes. Distances below are µm.
const CROP = 384
function paths(bytes) {
	const n = bytes.readUInt32LE(0),
		count = bytes.readUInt32LE(4)
	if (8 + 12 * n + 8 * count !== bytes.length) throw Error('Unexpected skeleton size')
	const p = Array.from({ length: n }, (_, i) => [0, 1, 2].map((k) => bytes.readFloatLE(8 + i * 12 + k * 4) / 1000))
	const neighbors = p.map(() => [])
	for (let i = 8 + 12 * n; i < bytes.length; i += 8) {
		const a = bytes.readUInt32LE(i),
			b = bytes.readUInt32LE(i + 4)
		if (p[a][2] >= CROP || p[b][2] >= CROP) continue
		neighbors[a].push(b)
		neighbors[b].push(a)
	}
	const dist = (u, v) => Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2])
	// Continue down the longest remaining branch. A side branch starts
	// at the original fork, even if the simplified trunk passes slightly to one side.
	const seen = new Set(),
		lines = []
	for (let i = 0; i < n; i++) {
		if (seen.has(i) || !neighbors[i].length) continue
		const parent = new Map([[i, -1]]),
			queue = [i]
		for (const a of queue) {
			seen.add(a)
			for (const b of neighbors[a])
				if (!parent.has(b)) {
					queue.push(b)
					parent.set(b, a)
				}
		}
		const long = new Map()
		for (const a of queue.reverse()) {
			let branch = { length: 0, points: [p[a]] }
			for (const b of neighbors[a])
				if (parent.get(b) === a) {
					const next = long.get(b)
					next.points.push(p[a])
					next.length += dist(p[a], p[b])
					if (next.length > branch.length) {
						if (branch.length) lines.push(branch)
						branch = next
					} else lines.push(next)
				}
			long.set(a, branch)
		}
		lines.push(long.get(i))
	}
	return lines.sort((a, b) => b.length - a.length)
}
function simplify(points, tolerance) {
	const out = [points[0]]
	function visit(start, end) {
		const [x, y, z] = points[start],
			dx = points[end][0] - x,
			dy = points[end][1] - y,
			dz = points[end][2] - z
		let far = tolerance * tolerance,
			at = -1
		for (let j = start + 1; j < end; j++) {
			const [u, v, w] = points[j]
			const t = Math.min(1, Math.max(0, ((u - x) * dx + (v - y) * dy + (w - z) * dz) / (dx * dx + dy * dy + dz * dz || 1)))
			const d = (u - x - t * dx) ** 2 + (v - y - t * dy) ** 2 + (w - z - t * dz) ** 2
			if (d > far) {
				far = d
				at = j
			}
		}
		if (at >= 0) {
			visit(start, at)
			visit(at, end)
		} else out.push(points[end])
	}
	visit(0, points.length - 1)
	return out
}

for (const [file, classes] of [
	['optic', ['medulla', 'projection']],
	['central', ['central', 'descending']],
]) {
	const words = []
	let cells = 0,
		edges = 0
	for (const region of classes)
		for (const id of ids[region]) {
			const lines = paths(await read(id))
			if (!lines.length) throw Error('No points in brain for ' + id)
			// One header per neuron. Coordinates use 0.8 µm steps, flag 1 starts a
			// trunk and 2 starts a side branch. Deltas keep the gzip dictionary small.
			words.push(0xc0000000 | Object.keys(ids).indexOf(region))
			cells++
			let drawn = 0
			for (const { points, length } of lines) {
				if (drawn && (length < 5 || drawn >= 115)) break
				let flag = drawn ? 2 : 1,
					last = [0, 0, 0]
				for (const p of simplify(points, 1.18)) {
					const q = p.map((x) => Math.round(x / 0.8))
					if (q.some((x) => x < 0 || x > 1023)) throw Error('Outside EM volume')
					if (!flag && q.some((v, i) => v - last[i] < -512 || v - last[i] > 511)) throw Error('Delta overflow for ' + id)
					const [x, y, z] = q.map((x, i) => (x - last[i]) & 1023)
					if (!flag && !x && !y && !z) continue
					words.push((flag << 30) | (x << 20) | (y << 10) | z)
					if (!flag) edges++
					drawn++
					flag = 0
					last = q
				}
			}
		}
	const bytes = gzipSync(new Uint8Array(new Uint32Array(words).buffer), { level: 9 })
	await writeFile(dest + file + '.bin', bytes)
	console.log({ file, cells, edges, bytes: bytes.length })
}
