import * as T from 'three'
import { MeshoptDecoder } from 'meshoptimizer/decoder'

/** Unpack the batches from scripts/cabinet. Shipping folded integer normals
 * and a material index lets the whole case share a draw and a shadow pass. */
export async function loadBytes(url: string, signal: AbortSignal) {
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error('Missing cabinet stock')
  let data = new Uint8Array(await response.arrayBuffer())
  if (data[0] === 31 && data[1] === 139) {
    const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))
    data = new Uint8Array(await new Response(reader).arrayBuffer())
  }
  return data
}

export async function loadStock(url: string, signal: AbortSignal) {
  return decodeStock(await loadBytes(url, signal))
}

export async function decodeStock(data: Uint8Array) {
  await MeshoptDecoder.ready
  let cursor = data.indexOf(10) + 1
  const parts: [string, number, number, number, number, number][] = JSON.parse(new TextDecoder().decode(data.subarray(0, cursor)))
  const output: Record<string, T.BufferGeometry> = {}
  for (const [name, precision, count, length, size, bytes] of parts) {
    const raw = new Int16Array(count * 8),
      index = new Uint32Array(size)
    MeshoptDecoder.decodeVertexBuffer(new Uint8Array(raw.buffer), count, 16, data.subarray(cursor, (cursor += length)))
    MeshoptDecoder.decodeIndexBuffer(new Uint8Array(index.buffer), size, 4, data.subarray(cursor, (cursor += bytes)))
    const v = new Float32Array(raw.length)
    for (let i = 0; i < v.length; i++) {
      const k = i % 8
      v[i] = raw[i] / (k < 3 ? precision : k === 3 ? 1 : k === 7 ? 1024 : 511)
    }
    const buffer = new T.InterleavedBuffer(v, 8),
      g = new T.BufferGeometry()
    g.setIndex(new T.BufferAttribute(index, 1))
    g.setAttribute('position', new T.InterleavedBufferAttribute(buffer, 3, 0))
    g.setAttribute('normal', new T.InterleavedBufferAttribute(buffer, 3, 4))
    g.setAttribute('finish', new T.InterleavedBufferAttribute(buffer, 1, 3))
    g.setAttribute('wear', new T.InterleavedBufferAttribute(buffer, 1, 7))
    output[name] = g
  }
  return output
}

export function finish(g: T.BufferGeometry, surface: number) {
  const count = g.attributes.position.count
  g.setAttribute('finish', new T.BufferAttribute(new Float32Array(count).fill(surface), 1))
  g.setAttribute('wear', new T.BufferAttribute(new Float32Array(count), 1))
  return g
}
