import { BufferAttribute, BufferGeometry } from 'three'
import { MeshoptDecoder } from 'meshoptimizer/decoder'

/** Inverse of scripts/ear/mesh.mjs. Each mesh has millimetre coordinates and four light channels. */
export async function scan(url: string, scale: number, parts = 1) {
  const response = await fetch(url)
  if (!response.ok) throw new Error('Ear model unavailable (' + response.status + ')')
  const source = await response.arrayBuffer()
  const bytes = new Uint8Array(source)
  const buffer =
    bytes[0] === 31 && bytes[1] === 139
      ? await new Response(new Blob([source]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
      : source
  await MeshoptDecoder.ready
  const header = new DataView(buffer)
  let offset = 0
  return Array.from({ length: parts }, (_, index) => {
    const end = parts === 1 ? buffer.byteLength : (offset += 4) + header.getUint32(offset - 4, true)
    const count = header.getUint32(offset, true),
      size = header.getUint32(offset + 4, true),
      length = header.getUint32(offset + 8, true)
    const raw = new Uint8Array(count * 12),
      mm = new Int16Array(raw.buffer),
      indices = new Uint32Array(size)
    MeshoptDecoder.decodeVertexBuffer(raw, count, 12, new Uint8Array(buffer, offset + 12, length))
    MeshoptDecoder.decodeIndexBuffer(
      new Uint8Array(indices.buffer),
      size,
      4,
      new Uint8Array(buffer, offset + 12 + length, end - offset - 12 - length),
    )
    offset = end
    const xyz = new Float32Array(3 * count),
      light = new Uint8Array(4 * count)
    for (let i = 0; i < count; i++) {
      for (let k = 0; k < 3; k++) xyz[3 * i + k] = mm[6 * i + k] / scale
      light.set(raw.subarray(12 * i + 8, 12 * i + 12), 4 * i)
    }
    const g = new BufferGeometry()
    g.name = 'scan-' + index
    g.setAttribute('position', new BufferAttribute(xyz, 3))
    g.setAttribute('illumination', new BufferAttribute(light, 4, true))
    g.setIndex(new BufferAttribute(indices, 1))
    g.computeVertexNormals()
    return g
  })
}
