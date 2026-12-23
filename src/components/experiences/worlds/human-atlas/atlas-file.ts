import { assetUrl } from '~/lib/asset-host'
import type { SystemId } from './anatomy'

/** Files written by scripts/human-atlas/pack.mjs. */
export const FOLDER = '/assets/human-atlas/v3'
export type Who = 'her' | 'him'
/**
 * Where the shape of a piece comes from.
 * own: this body's own published model. moved: the same, turned into the standing pose. mirrored: her other side.
 * bent: taken from another body and fitted to this one. drawn: made for this page.
 */
export type Origin = 'own' | 'moved' | 'mirrored' | 'bent' | 'drawn'
export const ORIGINS: readonly Origin[] = ['own', 'moved', 'mirrored', 'bent', 'drawn']
type MeshInfo = { step: number; vertices: number; corners: number; bytes: [number, number]; counts: number[]; triangles: number[]; /** at the end of a piece's triangles: how many only close it for a cut and are never drawn */ lids?: Record<string, number> }
type Some = Record<string, string>
type FirstHead = { low: [number, number, number]; systems: SystemId[]; sizes: Record<string, number>; meshes: Record<string, MeshInfo>; parts: { id: string[]; name: string[]; concept: (string | 0)[]; system: number[]; box: number[][]; grain: number[][]; origin: string; zh?: Some; tint?: Some; group?: Some } }
/** One system as a mesh in metres. `firstTriangle` says where each of its pieces begins. `extra`: skin 1 = under the clothes; vessels: way from the heart, 1 = 2 m. */
export type Surface = { positions: Float32Array; normals: Int8Array; index: Uint32Array; owner: Float32Array; extra: Float32Array; firstPart: number; firstTriangle: Uint32Array; /** what is drawn: the index without the lids */ drawn: Uint32Array; lids: Uint32Array }
export type Point = [number, number, number]
export type Piece = { index: number; id: string; name: string; zh?: string; conceptId: string; system: SystemId; origin: Origin; tint?: string; group?: string; low: Point; high: Point; center: Point; size: number; grain: number[] }
export type Atlas = { file: string; pieces: Piece[]; surfaces: Partial<Record<SystemId, Surface>>; sizes: Record<string, number>; low: Point; box: { low: Point; high: Point } }
export type Concept = { id: string; name: string; zh?: string; her: number[]; him: number[] }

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
  const positions = new Float32Array(info.vertices * 3), owner = new Float32Array(info.vertices), extra = new Float32Array(info.vertices), firstTriangle = new Uint32Array(info.triangles.length + 1)
  for (let v = 0; v < info.vertices; v++) { for (let k = 0; k < 3; k++) positions[v * 3 + k] = steps[v * 4 + k] * info.step + low[k]; extra[v] = steps[v * 4 + 3] / 65535 }
  let at = 0; info.counts.forEach((n, i) => { owner.fill(firstPart + i, at, at + n); at += n; firstTriangle[i + 1] = firstTriangle[i] + info.triangles[i] })
  const lids = new Uint32Array(info.triangles.length); let drawn = index
  if (info.lids) { let kept = 0; info.triangles.forEach((n, i) => { lids[i] = info.lids![i] ?? 0; kept += n - lids[i] }); drawn = new Uint32Array(kept * 3); let to = 0; info.triangles.forEach((n, i) => { const part = index.subarray(firstTriangle[i] * 3, (firstTriangle[i] + n - lids[i]) * 3); drawn.set(part, to); to += part.length }) }
  return { positions, normals: normalsOf(positions, drawn), index, owner, extra, firstPart, firstTriangle, drawn, lids }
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
export async function readFirst(name: string, file: { head: unknown; data: Uint8Array }): Promise<Atlas> {
  const h = file.head as FirstHead, t = h.parts, low: Point = [9, 9, 9], high: Point = [-9, -9, -9]
  const pieces = t.id.map((id, index): Piece => {
    const b = t.box[index].map(x => x / 1e5); for (let k = 0; k < 3; k++) { low[k] = Math.min(low[k], b[k]); high[k] = Math.max(high[k], b[k + 3]) }
    return { index, id, name: t.name[index], zh: t.zh?.[index], conceptId: t.concept[index] || id, system: h.systems[t.system[index]], origin: ORIGINS[+t.origin[index]], tint: t.tint?.[index], group: t.group?.[index], low: [b[0], b[1], b[2]], high: [b[3], b[4], b[5]], center: [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2], size: Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]), grain: t.grain[index] }
  })
  const surfaces: Atlas['surfaces'] = {}; let at = 0, part = 0
  for (const s of h.systems) { const m = h.meshes[s], size = m.bytes[0] + m.bytes[1]; surfaces[s] = await build(m, file.data.subarray(at, at + size), h.low, part); at += size; part += m.counts.length }
  return { file: name, pieces, surfaces, sizes: h.sizes, low: h.low, box: { low, high } }
}
/** A whole body ('her', 'him') or a close-up ('ch-heart' …). */
export const loadFirst = async (name: string, signal?: AbortSignal) => readFirst(name, await open(name, signal))
/** The same system in full detail. */
export async function loadFine(system: SystemId, atlas: Atlas, signal?: AbortSignal): Promise<Surface> { const { head, data } = await open(`${atlas.file}-${system}`, signal); return build((head as { mesh: MeshInfo }).mesh, data, atlas.low, atlas.surfaces[system]!.firstPart) }
export async function loadConcepts(signal?: AbortSignal): Promise<Concept[]> { const { head } = await open('concepts', signal); return (head as { concepts: [string, string, number[], number[], string?][] }).concepts.map(([id, name, him, her, zh]) => ({ id, name, him, her, zh })) }
