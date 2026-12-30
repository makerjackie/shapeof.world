// node scripts/flybody/fly.mjs. HHMI Janelia and Google DeepMind, flybody, Apache-2.0.
// Build from the anatomical meshes, without policies, Figshare data or embedded textures.
import { sources } from './fetch.mjs'
import { Matrix4, Quaternion, Vector3 } from 'three'
import { MeshoptEncoder as encoder } from 'meshoptimizer'
import { writeFile } from 'node:fs/promises'
import { MeshoptSimplifier as simplifier } from 'meshoptimizer/simplifier'
import { gzipSync } from 'node:zlib'
import { bake } from './occlusion.mjs'

const base =
	'https://raw.githubusercontent.com/TuragaLab/flybody/d015e9bfe441bd90ae431bac24c55cb74bdbce26/flybody/fruitfly/assets/'
const xml = (await (await sources('body', base, ['fruitfly.xml']))('fruitfly.xml')).toString()
const files = new Map(Array.from(xml.matchAll(/<mesh name="(.*?)" file="(.*?)"/g), (m) => [m[1], m[2]]))
const read = await sources(
	'body',
	base,
	[...files.values()].filter((f) => !f.includes('_right')),
)
await encoder.ready

await simplifier.ready
const output = 'src/components/experiences/worlds/flybody/art/'
// MJCF poses are in cm, OBJ vertices in mm. New frame: y up, head towards -x.
function transform({ pos = '0 0 0', quat = '1 0 0 0' }) {
	const [w, x, y, z] = quat.split(' ').map(Number)
	return new Matrix4()
		.makeRotationFromQuaternion(new Quaternion(x, y, z, w).normalize())
		.setPosition(new Vector3().fromArray(pos.split(' ').map(Number)).multiplyScalar(10))
}
const frame = new Matrix4().set(-1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1)
const stack = [frame],
	parts = []
const budgets = {
	head: 8500,
	head_red: 6600,
	head_black: 8000,
	head_ocelli: 830,
	thorax: 11800,
	thorax_black: 12500,
	rostrum: 1750,
	'rostrum_bristle-brown': 1120,
	haustellum: 1360,
	haustellum_black: 700,
	antenna_left: 3000,
	antenna_left_black: 1100,
}
// The pinned OBJ export is a triangle soup. Weld identical corners before reduction.
async function geometry(name, file, matrix, joint) {
	const obj = (await read(file)).toString()
	const positions = [],
		remap = [],
		map = new Map(),
		indices = []
	for (const m of obj.matchAll(/^v (.+)$/gm)) {
		const p = new Vector3().fromArray(m[1].split(' ').map(Number)).applyMatrix4(matrix)
		const k = p
			.toArray()
			.map((x) => Math.round(x * 1e6))
			.join(',')
		if (!map.has(k)) {
			map.set(k, positions.length / 3)
			positions.push(...p.toArray())
		}
		remap.push(map.get(k))
	}
	for (const m of obj.matchAll(/^f (.+)$/gm)) {
		const [a, b, c] = m[1].split(' ').map((c) => remap[parseInt(c, 10) - 1])
		if (a !== b && a !== c && b !== c) indices.push(a, b, c)
	}
	const budget = budgets[name] || (/_T\d/.test(name) ? 1380 : 7200)
	const source = new Float32Array(positions)
	let ix = new Uint32Array(indices)
	if (indices.length > budget * 3) [ix] = simplifier.simplify(ix, source, 3, budget * 3, 0.005)
	const [order, size] = encoder.reorderMesh(ix, true, true)
	const xyz = new Float32Array(size * 3)
	order.forEach((id, i) => {
		if (id < size) xyz.set(source.subarray(i * 3, i * 3 + 3), id * 3)
	})
	const at = new Vector3()
		.setFromMatrixPosition(joint)
		.toArray()
		.map((x) => +x.toFixed(5))
	return { name: name.replace('_left', ''), at, xyz, ix, ao: new Uint8Array(size).fill(255) }
}
for (const m of xml.split('<worldbody>')[1].matchAll(/<(\/?body|geom)\b([^>]*)>/g)) {
	if (m[1] === '/body') {
		stack.pop()
		continue
	}
	const attrs = Object.fromEntries(Array.from(m[2].matchAll(/([\w-]+)="([^"]*)"/g), (x) => [x[1], x[2]]))
	const parent = stack.at(-1)
	const matrix = parent.clone().multiply(transform(attrs))
	if (m[1] === 'body') stack.push(matrix)
	else if (attrs.mesh && !attrs.name.includes('_right'))
		parts.push(await geometry(attrs.name, files.get(attrs.mesh), matrix, parent))
}

const onLimb = (p) => p.name.includes('_T') || p.name.startsWith('wing')
bake(parts.filter((p) => !onLimb(p)))
for (const [outputName, filter] of [
	['cuticle', (p) => !onLimb(p)],
	['limbs', onLimb],
]) {
	const data = [],
		header = []
	let triangles = 0
	for (const { name, at, xyz, ix, ao } of parts.filter(filter)) {
		const n = xyz.length / 3
		if (n > 65535 || xyz.some((x) => x < -4 || x >= 4)) throw Error('Mesh outside encoding range: ' + name)
		const vertices = new Int16Array(n * 4)
		for (let i = 0; i < n; i++) {
			for (let j = 0; j < 3; j++) vertices[4 * i + j] = Math.round(xyz[3 * i + j] * 8192)
			vertices[4 * i + 3] = ao[i]
		}
		const v = encoder.encodeVertexBuffer(new Uint8Array(vertices.buffer), n, 8)
		const ind = encoder.encodeIndexBuffer(new Uint8Array(new Uint16Array(ix).buffer), ix.length, 2)
		data.push(v, ind)
		header.push([name, at, n, ix.length, v.length, ind.length])
		triangles += ix.length / 3
	}
	const packed = gzipSync(Buffer.concat([Buffer.from(JSON.stringify(header) + '\n'), ...data]), { level: 9 })
	console.log(outputName, triangles, 'triangles,', packed.length, 'bytes')
	await writeFile(output + outputName + '.bin', packed)
}
