/** Run from the repository root with Node 24. Build steps in SOURCES.md. */
import { mkdirSync, writeFileSync } from 'node:fs'
import { Box3, Vector3 } from 'three'
import { MeshoptEncoder } from 'meshoptimizer/encoder'
import { unwrap, bake } from './atlas.mjs'
import { bracket } from './bracket.mjs'

const output = 'src/components/experiences/worlds/dougong/art'
mkdirSync(output, { recursive: true })
const atlas = unwrap(bracket)
await MeshoptEncoder.ready
const meta = [],
	vertices = [],
	indices = []
for (const { id, level, grain, triangles } of bracket) {
	const bounds = new Box3()
	const ids = new Map()
	const offset = indices.length
	for (const { p, n, wear, uv } of triangles) {
		const pos = p.toArray().map((x, i) => Math.round((i === 1 ? x - 1000 : x) * 20))
		if (pos.some((x) => Math.abs(x) > 32767)) throw Error('Vertex out of range')
		bounds.expandByPoint(new Vector3(pos[0] / 20, pos[1] / 20 + 1000, pos[2] / 20))
		const val = [...pos, ...n.toArray().map((x) => Math.round(x * 127)), Math.round(wear * 255), ...(uv || [0, 0])]
		const hash = val.join(',')
		if (!ids.has(hash)) {
			ids.set(hash, vertices.length)
			vertices.push(val)
		}
		indices.push(ids.get(hash))
	}
	meta.push({
		id,
		level,
		grain,
		min: bounds.min.toArray(),
		max: bounds.max.toArray(),
		offset,
		count: indices.length - offset,
	})
}
const description = Buffer.from(JSON.stringify(meta))
const data = Buffer.alloc(vertices.length * 16)
vertices.forEach((row, i) => {
	const offset = i * 16
	for (let k = 0; k < 3; k++) {
		data.writeInt16LE(row[k], offset + 2 * k)
		data.writeInt8(row[k + 3], offset + 6 + k)
	}
	data.writeUInt8(row[6], offset + 9)
	data.writeUInt16LE(row[7], offset + 10)
	data.writeUInt16LE(row[8], offset + 12)
})
const v = MeshoptEncoder.encodeVertexBufferLevel(data, vertices.length, 16, 3, 1)
const ind = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(new Uint32Array(indices).buffer), indices.length, 4)
const header = new Uint32Array([description.length, vertices.length, indices.length, v.length])
const file = Buffer.concat([new Uint8Array(header.buffer), description, v, ind])
writeFileSync(output + '/w2.bin', file)
console.log(
	meta.length +
		' timbers, ' +
		vertices.length +
		' vertices, ' +
		indices.length / 3 +
		' triangles, ' +
		file.length +
		' bytes',
)
if (!process.argv.includes('--mesh')) bake(bracket, atlas, output)
