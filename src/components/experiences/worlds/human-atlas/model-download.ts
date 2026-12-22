import type {AtlasChunk} from './anatomy'

export interface ChunkData {
  /** Four numbers per vertex: x, y, z in steps, and one unused. */
  positions: Uint16Array
  /** Four numbers per vertex: x, y, z as signed fractions, and one unused. */
  normals: Int16Array
  indices: Uint32Array
}

/** Reads what tools/pack-models.mjs wrote. */
export async function unpackChunk(response: Response, chunk: AtlasChunk): Promise<ChunkData> {
  if (!response.ok) throw new Error('anatomy-file-failed')
  let bytes = new Uint8Array(await response.arrayBuffer())
  // Some servers unpack .gz files on the way, so look at the data itself.
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
    bytes = new Uint8Array(await new Response(stream).arrayBuffer())
  }
  const [positionBytes, normalBytes, indexBytes] = chunk.streams
  if (bytes.length !== positionBytes + normalBytes + indexBytes) throw new Error('anatomy-file-incomplete')
  const {MeshoptDecoder} = await import('three/examples/jsm/libs/meshopt_decoder.module.js')
  await MeshoptDecoder.ready
  const data = {
    positions: new Uint16Array(chunk.vertices * 4),
    normals: new Int16Array(chunk.vertices * 4),
    indices: new Uint32Array(chunk.indices),
  }
  MeshoptDecoder.decodeVertexBuffer(new Uint8Array(data.positions.buffer), chunk.vertices, 8, bytes.subarray(0, positionBytes))
  MeshoptDecoder.decodeVertexBuffer(new Uint8Array(data.normals.buffer), chunk.vertices, 8, bytes.subarray(positionBytes, positionBytes + normalBytes), 'OCTAHEDRAL')
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(data.indices.buffer), chunk.indices, 4, bytes.subarray(positionBytes + normalBytes))
  return data
}
