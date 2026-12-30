// MaleCNS v1.0, CC BY 4.0. See public/assets/worlds/flybody/neural/SOURCES.md.
// Each row is a verified path in the directed, traced-only table. Preserve the
// full trees of both giant fibres, including the descending and thoracic parts.
import { writeFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import rows from './circuit.json' with { type: 'json' }
import { sources } from './fetch.mjs'

const ids = [...new Set(rows.flatMap((r) => r.ids))]
const url = 'https://storage.googleapis.com/flyem-male-cns/v1.0/segmentation/skeletons-malecns/skeletons-precomputed/'
const read = await sources('skeletons', url, ids)

function tree(bytes) {
	const n = bytes.readUInt32LE(0),
		count = bytes.readUInt32LE(4)
	if (8 + 12 * n + 8 * count !== bytes.length) throw Error('Unexpected skeleton size')
	const points = Array.from({ length: n }, (_, i) => [0, 1, 2].map((k) => bytes.readFloatLE(8 + i * 12 + k * 4) / 1000))
	const links = points.map(() => [])
	for (let i = 8 + 12 * n; i < bytes.length; i += 8) {
		const a = bytes.readUInt32LE(i),
			b = bytes.readUInt32LE(i + 4)
		links[a].push(b)
		links[b].push(a)
	}
	// A few cells also have detached fragments. Never bridge a break.
	const seen = new Set()
	let main = []
	for (let i = 0; i < n; i++) {
		if (seen.has(i)) continue
		const list = [i]
		seen.add(i)
		for (const a of list)
			for (const b of links[a])
				if (!seen.has(b)) {
					list.push(b)
					seen.add(b)
				}
		if (list.length > main.length) main = list
	}
	return { points, links, main }
}
const cells = new Map(await Promise.all(ids.map(async (id) => [id, tree(await read(id))])))
const d2 = (p, q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2
function nearby(a, b) {
	let best = Infinity,
		p,
		q
	for (const u of a.main)
		for (const v of b.main) {
			const d = d2(a.points[u], b.points[v])
			if (d < best) {
				best = d
				p = u
				q = v
			}
		}
	// Optical cue only. The connectome proves cell order, not these exact synapse locations.
	return [p, q]
}
function extreme(a, score) {
	return a.main.reduce((u, v) => (score(a.points[u]) > score(a.points[v]) ? u : v))
}

const data = [],
	index = []
for (const id of ids) {
	const cell = cells.get(id),
		{ points, links, main } = cell
	const row = rows.find((r) => r.ids.includes(id))
	const k = row.ids.indexOf(id)
	const entry =
		k === 0
			? extreme(cell, (p) => Math.abs(p[0] - 382))
			: k === 5
				? extreme(cell, (p) => Math.abs(p[0] - 388))
				: nearby(cells.get(row.ids[k - 1]), cell)[1]
	const exit = k === 6 ? extreme(cell, (p) => Math.abs(p[0] - 395) + 0.6 * p[1]) : nearby(cell, cells.get(row.ids[k + 1]))[0]
	const order = [entry],
		parent = new Map([[entry, -1]]),
		distance = new Map([[entry, 0]])
	for (const u of order) {
		for (const v of links[u])
			if (!parent.has(v)) {
				parent.set(v, u)
				distance.set(v, distance.get(u) + Math.sqrt(d2(points[u], points[v])))
				order.push(v)
			}
	}
	if (order.length !== main.length) throw Error('Disconnected tree')
	const trunk = new Set()
	for (let i = exit; i !== -1; i = parent.get(i)) trunk.add(i)
	const length = distance.get(exit) || Math.max(...distance.values())
	// Retain every original giant fibre edge. For the input arbors only
	// prune very small terminal twigs to limit the download.
	const keep = new Set(k >= 5 ? order : trunk)
	const longest = new Map()
	for (let i = order.length - 1; i >= 0; i--) {
		const a = order[i],
			b = parent.get(a)
		const far = Math.max(distance.get(a), longest.get(a) ?? 0)
		longest.set(b, Math.max(longest.get(b) ?? 0, far))
		if (far - distance.get(a) > 1.25) keep.add(a)
	}
	const lookup = new Map()
	for (const a of order)
		if (keep.has(a)) {
			const xyz = points[a].map((x) => Math.round(x * 8))
			if (xyz.some((x) => x < 0 || x > 65535)) throw Error('Bounds')
			lookup.set(a, lookup.size)
			const back = a === entry ? 0 : lookup.get(a) - lookup.get(parent.get(a))
			if (!Number.isFinite(back) || back > 32767) throw Error('Invalid parent')
			data.push(...xyz, back | (trunk.has(a) ? 32768 : 0), Math.min(65535, Math.round((distance.get(a) / length) * 65535)))
		}
	index.push([id, k, keep.size])
}
const paths = rows.map((r) => r.ids)
const header = Buffer.from(JSON.stringify({ paths, index }) + '\n')
// Store the five columns separately so gzip sees mostly small, repeated
// differences. The parent offset and trunk flag stay intact. Coordinates
// and the front's arrival time are exact modulo 2^16.
const n = data.length / 5
const columns = new Uint16Array(data.length)
for (let i = 0; i < n; i++) {
	const offset = i * 5
	const back = data[offset + 3] & 32767
	for (let j = 0; j < 5; j++) {
		const base = back && j !== 3 ? data[offset - 5 * back + j] : 0
		columns[j * n + i] = data[offset + j] - base
	}
}
const bytes = gzipSync(Buffer.concat([header, Buffer.from(columns.buffer)]), { level: 9 })
await writeFile('src/components/experiences/worlds/flybody/art/circuit.bin', bytes)
console.log({ cells: ids.length, nodes: data.length / 5, bytes: bytes.length })
