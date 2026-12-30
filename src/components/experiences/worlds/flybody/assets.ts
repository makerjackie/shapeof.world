import * as T from 'three'
import { MeshoptDecoder } from 'meshoptimizer/decoder'
import bodyUrl from './art/cuticle.bin?url'
import legsUrl from './art/limbs.bin?url'

export type Part = { name: string; at: T.Vector3; geometry: T.BufferGeometry }

export async function bytes(url: string, signal: AbortSignal) {
	const r = await fetch(url, { signal })
	if (!r.ok) throw new Error(`flybody ${r.status}: ${url}`)
	const data = new Uint8Array(await r.arrayBuffer())
	if (data[0] !== 31 || data[1] !== 139) return data
	return new Uint8Array(
		await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(),
	)
}

// The file header is a single JSON line. All coordinates are relative to the
// thorax and include rest rotations. The fourth word holds baked sky visibility.
type Record = [string, [number, number, number], number, number, number, number]
export function decode(data: Uint8Array): Part[] {
	let cursor = data.indexOf(10) + 1
	const header: Record[] = JSON.parse(new TextDecoder().decode(data.subarray(0, cursor)))
	return header.map(([name, pivot, vertices, indices, vSize, iSize]) => {
		const packed = new Int16Array(vertices * 4),
			index = new Uint16Array(indices)
		MeshoptDecoder.decodeVertexBuffer(new Uint8Array(packed.buffer), vertices, 8, data.subarray(cursor, cursor + vSize))
		cursor += vSize
		MeshoptDecoder.decodeIndexBuffer(new Uint8Array(index.buffer), indices, 2, data.subarray(cursor, cursor + iSize))
		cursor += iSize
		const geometry = new T.BufferGeometry(),
			pos = new Float32Array(vertices * 3),
			info = new Float32Array(vertices * 3)
		for (let v = 0; v < vertices; v++) {
			for (let i = 0; i < 3; i++) pos[v * 3 + i] = packed[v * 4 + i] / 8192
			info[v * 3] = packed[v * 4 + 3] / 255
		}
		geometry.setAttribute('position', new T.BufferAttribute(pos, 3))
		geometry.setAttribute('detail', new T.BufferAttribute(info, 3))
		geometry.setIndex(new T.BufferAttribute(index, 1))
		geometry.computeVertexNormals()
		return { name, at: new T.Vector3(...pivot), geometry }
	})
}

export async function loadFly(signal: AbortSignal) {
	const [body, legs] = await Promise.all([bytes(bodyUrl, signal), bytes(legsUrl, signal), MeshoptDecoder.ready])
	return [...decode(body), ...decode(legs)]
}

export function dispose(root: T.Object3D) {
	const used = new Set<T.BufferGeometry | T.Material>()
	root.traverse((o) => {
		if (o instanceof T.Mesh || o instanceof T.Points || o instanceof T.Line) {
			used.add(o.geometry)
			if (Array.isArray(o.material)) o.material.forEach((m) => used.add(m))
			else used.add(o.material)
		}
	})
	used.forEach((o) => o.dispose())
}
