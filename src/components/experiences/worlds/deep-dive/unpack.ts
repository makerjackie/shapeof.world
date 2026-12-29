import { MeshoptDecoder } from 'meshoptimizer/decoder'
import { BufferAttribute, BufferGeometry } from 'three'

/** Counterpart of scripts/deep-dive/build.mjs. Positions in fifths of a millimetre. */
export async function unpack(bytes: Uint8Array<ArrayBuffer>) {
  await MeshoptDecoder.ready
  const header = new DataView(bytes.buffer, bytes.byteOffset)
  const count = header.getUint32(0, true), indices = header.getUint32(4, true), boundary = 12 + header.getUint32(8, true)
  const source = new Uint8Array(12 * count), index = new Uint32Array(indices)
  MeshoptDecoder.decodeVertexBuffer(source, count, 12, bytes.subarray(12, boundary))
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(index.buffer), indices, 4, bytes.subarray(boundary))
  const packed = new DataView(source.buffer)
  const positions = new Float32Array(3 * count), normals = new Float32Array(3 * count), detail = new Uint8Array(3 * count)
  for (let i = 0; i < count; i++) {
    const j = 12 * i
    for (let k = 0; k < 3; k++) {
      positions[3 * i + k] = packed.getInt16(j + 2 * k, true) / 5000
      detail[3 * i + k] = source[j + 8 + k]
    }
    let x = packed.getInt8(j + 6) / 127, y = packed.getInt8(j + 7) / 127
    const z = 1 - Math.abs(x) - Math.abs(y), t = Math.max(0, -z)
    x += x < 0 ? t : -t
    y += y < 0 ? t : -t
    const r = 1 / Math.hypot(x, y, z)
    normals[3 * i] = x * r; normals[3 * i + 1] = y * r; normals[3 * i + 2] = z * r
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(positions, 3))
  g.setAttribute('normal', new BufferAttribute(normals, 3))
  g.setAttribute('detail', new BufferAttribute(detail, 3))
  g.setIndex(new BufferAttribute(index, 1))
  return g
}

export async function readAsset(url: string, signal: AbortSignal) {
  const response = await fetch(url,{ signal })
  if (!response.ok) throw new Error('Dive asset '+response.status)
  const data = new Uint8Array(await response.arrayBuffer())
  return data[0] === 31 && data[1] === 139
    ? new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
    : data
}
