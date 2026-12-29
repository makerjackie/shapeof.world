import { MeshoptDecoder } from 'meshoptimizer/decoder'
import type { Part } from './model'

/** The tests read exactly the same indexed surfaces as the renderer.
 * Positions are quantized to 1/20 mm relative to a 1 m vertical datum. */
export async function decode(bytes: Uint8Array) {
	await MeshoptDecoder.ready
	const header = new DataView(bytes.buffer, bytes.byteOffset)
	const start = 16 + header.getUint32(0, true),
		count = header.getUint32(4, true)
	const index = new Uint32Array(header.getUint32(8, true)),
		end = start + header.getUint32(12, true)
	const parts: Part[] = JSON.parse(new TextDecoder().decode(bytes.subarray(16, start)))
	const raw = new Uint8Array(count * 16),
		data = new DataView(raw.buffer)
	MeshoptDecoder.decodeVertexBuffer(raw, count, 16, bytes.subarray(start, end))
	MeshoptDecoder.decodeIndexBuffer(new Uint8Array(index.buffer), index.length, 4, bytes.subarray(end))
	const position = new Float32Array(3 * count),
		normal = new Int8Array(3 * count)
	const wear = new Uint8Array(count),
		uv = new Uint16Array(2 * count)
	for (let i = 0; i < count; i++) {
		const at = i * 16
		for (let j = 0; j < 3; j++) {
			position[i * 3 + j] = data.getInt16(at + j * 2, true) / 20 + (j === 1 ? 1000 : 0)
			normal[i * 3 + j] = data.getInt8(at + 6 + j)
		}
		wear[i] = raw[at + 9]
		uv[2 * i] = data.getUint16(at + 10, true)
		uv[2 * i + 1] = data.getUint16(at + 12, true)
	}
	return { parts, position, normal, wear, uv, index }
}
export type Model = Awaited<ReturnType<typeof decode>>
