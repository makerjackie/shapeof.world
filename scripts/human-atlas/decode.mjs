// shared: read the published v1 files into per-part arrays (metres)
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { MeshoptDecoder } from 'meshoptimizer'
export async function decode(dir) {
  await MeshoptDecoder.ready; const atlas = JSON.parse(readFileSync(dir + '/atlas.json', 'utf8'))
  atlas.chunks.forEach((c, n) => {
    const b = gunzipSync(readFileSync(`${dir}/body-${n}.gz`)), [pb, nb] = c.streams, P = new Uint16Array(c.vertices * 4), N = new Int16Array(c.vertices * 4), I = new Uint32Array(c.indices)
    MeshoptDecoder.decodeVertexBuffer(new Uint8Array(P.buffer), c.vertices, 8, b.subarray(0, pb)); MeshoptDecoder.decodeVertexBuffer(new Uint8Array(N.buffer), c.vertices, 8, b.subarray(pb, pb + nb), 'OCTAHEDRAL'); MeshoptDecoder.decodeIndexBuffer(new Uint8Array(I.buffer), c.indices, 4, b.subarray(pb + nb))
    for (const p of atlas.parts) if (p.chunk === n) {
      p.p = new Float32Array(p.vertexCount * 3); p.n = new Float32Array(p.vertexCount * 3)
      for (let v = 0; v < p.vertexCount; v++) for (let a = 0; a < 3; a++) { p.p[v * 3 + a] = P[(p.firstVertex + v) * 4 + a] * p.step + p.bounds[0][a]; p.n[v * 3 + a] = N[(p.firstVertex + v) * 4 + a] / 32767 }
      p.i = I.slice(p.firstIndex, p.firstIndex + p.indexCount).map(x => x - p.firstVertex)
    }
  })
  return atlas
}
