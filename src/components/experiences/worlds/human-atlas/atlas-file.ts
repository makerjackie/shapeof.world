import { assetUrl } from '~/lib/asset-host'
import type { SystemId } from './anatomy'

/** Files written by scripts/human-atlas/pack.mjs. */
export const FOLDER = '/assets/human-atlas/v2'
type MeshInfo = { step: number; vertices: number; corners: number; bytes: [number, number]; counts: number[]; triangles: number[] }
type FirstHead = { low: [number, number, number]; systems: SystemId[]; sizes: Record<string, number>; meshes: Record<string, MeshInfo>; parts: { id: string[]; name: string[]; concept: string[]; system: number[]; box: number[][]; grain: number[][] } }
/** One system as a mesh in metres. `firstTriangle` says where each of its pieces begins. */
export type Surface = { positions: Float32Array; normals: Int8Array; index: Uint32Array; owner: Float32Array; firstPart: number; firstTriangle: Uint32Array }
export type Piece = { index: number; id: string; name: string; conceptId: string; system: SystemId; low: [number, number, number]; high: [number, number, number]; center: [number, number, number]; size: number; grain: number[] }
export type Atlas = { pieces: Piece[]; surfaces: Record<SystemId, Surface>; sizes: Record<string, number>; low: [number, number, number] }
export type Concept = { id: string; name: string; pieces: number[] }

/** Splits a file into its header and its data. */
export async function unpack(source: ArrayBuffer): Promise<{ head: unknown; data: Uint8Array }> {
  let bytes = new Uint8Array(source)
  // Some servers undo the gzip on the way.
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) bytes = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
  const size = bytes.length < 4 ? 0 : new DataView(bytes.buffer).getUint32(0, true)
  if (size <= 0 || size + 4 > bytes.length) throw new Error('anatomy-file-incomplete')
  return { head: JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + size))), data: bytes.subarray(4 + size) }
}
async function open(name: string, signal?: AbortSignal) {
  const response = await fetch(assetUrl(`${FOLDER}/${name}.bin`), { signal })
  if (!response.ok) throw new Error('anatomy-file-failed')
  return unpack(await response.arrayBuffer())
}
async function build(info: MeshInfo, data: Uint8Array, low: number[], firstPart: number): Promise<Surface> {
  const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js'); await MeshoptDecoder.ready
  const steps = new Uint16Array(info.vertices * 4), index = new Uint32Array(info.corners), [a, b] = info.bytes
  if (data.length < a + b) throw new Error('anatomy-file-incomplete')
  MeshoptDecoder.decodeVertexBuffer(new Uint8Array(steps.buffer), info.vertices, 8, data.subarray(0, a)); MeshoptDecoder.decodeIndexBuffer(new Uint8Array(index.buffer), info.corners, 4, data.subarray(a, a + b))
  const positions = new Float32Array(info.vertices * 3), owner = new Float32Array(info.vertices), firstTriangle = new Uint32Array(info.triangles.length + 1)
  for (let v = 0; v < info.vertices; v++) for (let k = 0; k < 3; k++) positions[v * 3 + k] = steps[v * 4 + k] * info.step + low[k]
  let at = 0; info.counts.forEach((n, i) => { owner.fill(firstPart + i, at, at + n); at += n; firstTriangle[i + 1] = firstTriangle[i] + info.triangles[i] })
  return { positions, normals: normalsOf(positions, index), index, owner, firstPart, firstTriangle }
}
/** Smooth normals, larger triangles counting for more. */
export function normalsOf(p: Float32Array, index: Uint32Array): Int8Array {
  const n = new Float32Array(p.length)
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t] * 3, b = index[t + 1] * 3, c = index[t + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx
    n[a] += x; n[a + 1] += y; n[a + 2] += z; n[b] += x; n[b + 1] += y; n[b + 2] += z; n[c] += x; n[c + 1] += y; n[c + 2] += z
  }
  const out = new Int8Array(p.length / 3 * 4)
  for (let v = 0, o = 0; v < n.length; v += 3, o += 4) { const l = Math.hypot(n[v], n[v + 1], n[v + 2]) || 1; for (let k = 0; k < 3; k++) out[o + k] = Math.round(n[v + k] / l * 127) }
  return out
}
export async function readFirst(file: { head: unknown; data: Uint8Array }): Promise<Atlas> {
  const h = file.head as FirstHead, t = h.parts
  const pieces = t.id.map((id, index): Piece => {
    const b = t.box[index].map(x => x / 1e4)
    return { index, id, name: t.name[index], conceptId: t.concept[index], system: h.systems[t.system[index]], low: [b[0], b[1], b[2]], high: [b[3], b[4], b[5]], center: [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2], size: Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]), grain: t.grain[index] }
  })
  const surfaces = {} as Atlas['surfaces']; let at = 0, part = 0
  for (const s of h.systems) { const m = h.meshes[s], size = m.bytes[0] + m.bytes[1]; surfaces[s] = await build(m, file.data.subarray(at, at + size), h.low, part); at += size; part += m.counts.length }
  return { pieces, surfaces, sizes: h.sizes, low: h.low }
}
export const loadFirst = async (signal?: AbortSignal) => readFirst(await open('first', signal))
/** The same system in full detail. */
export async function loadFine(system: SystemId, atlas: Atlas, signal?: AbortSignal): Promise<Surface> { const { head, data } = await open(system, signal); return build((head as { mesh: MeshInfo }).mesh, data, atlas.low, atlas.surfaces[system].firstPart) }
export async function loadConcepts(signal?: AbortSignal): Promise<Concept[]> { const { head } = await open('concepts', signal); return (head as { concepts: [string, string, number[]][] }).concepts.map(([id, name, pieces]) => ({ id, name, pieces })) }
