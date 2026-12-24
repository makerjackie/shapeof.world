import * as T from 'three'

export const BASE = '/assets/radio-spectrum/v1/'
/** One triangle that covers the picture. */
export function screen(material: T.ShaderMaterial) {
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
  const mesh = new T.Mesh(g, material); mesh.frustumCulled = false; return mesh
}
export const SCREEN = 'varying vec2 vAt; void main() { vAt = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }'

const pictures = new T.TextureLoader()
function picture(url: string, onReady: () => void) {
  const t = pictures.load(url, onReady); t.colorSpace = T.NoColorSpace; t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = T.LinearFilter; return t
}

export type Group = 'house' | 'cut' | 'router' | 'mirror' | 'tank' | 'door' | 'plate' | 'lid' | 'phone'
export const MATTER = ['concrete', 'brick', 'plaster', 'wood', 'cloth', 'glass', 'metal', 'water', 'flesh', 'bone', 'plastic', 'plant', 'ceramic', 'paper', 'screen', 'lamp', 'hair', 'soil', 'roof', 'mesh', 'food', 'cut', 'fur', 'rubber', 'dress', 'pyjama'] as const
type Head = { low: [number, number, number]; step: number; vertices: number; corners: number; bytes: [number, number]; mats: string[]; groups: { g: Group; m: number; at: number; n: number }[]; mids: number[][] }
export type Piece = { group: Group; matter: number; geometry: T.BufferGeometry }
export type Model = { pieces: Piece[]; low: T.Vector3; step: number; mids: T.DataTexture; light: T.Texture; extra: T.Texture; dispose(): void }

async function unpack(url: string): Promise<Uint8Array> {
  const response = await fetch(url); if (!response.ok) throw new Error(`${url}: ${response.status}`)
  const data = await response.arrayBuffer(), head = new Uint8Array(data, 0, 2)
  // Some servers undo the gzip on the way; then there is nothing left to do.
  return new Uint8Array(head[0] === 0x1f && head[1] === 0x8b ? await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : data)
}
export async function loadHouse(): Promise<Model> {
  let light!: T.Texture, extra!: T.Texture
  const wait = Promise.all([new Promise<void>(ok => { light = picture(`${BASE}light.webp`, () => ok()) }), new Promise<void>(ok => { extra = picture(`${BASE}extra.webp`, () => ok()) })])
  const [bytes, { MeshoptDecoder }] = await Promise.all([unpack(`${BASE}house.bin`), import('three/examples/jsm/libs/meshopt_decoder.module.js')]); await MeshoptDecoder.ready
  const size = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + size))) as Head, at = 4 + size, S = 28, n = h.vertices
  const raw = new Uint8Array(n * S), index = new Uint32Array(h.corners); MeshoptDecoder.decodeVertexBuffer(raw, n, S, bytes.subarray(at, at + h.bytes[0])); MeshoptDecoder.decodeIndexBuffer(new Uint8Array(index.buffer), h.corners, 4, bytes.subarray(at + h.bytes[0], at + h.bytes[0] + h.bytes[1]))
  const u16 = new Uint16Array(raw.buffer), i8 = new Int8Array(raw.buffer), place = new Uint16Array(n * 4), normal = new Int8Array(n * 4), tint = new Uint8Array(n * 4), uv = new Uint16Array(n * 2), la = new Uint8Array(n * 4), lb = new Uint8Array(n * 4)
  for (let i = 0; i < n; i++) { const b = i * S, w = b / 2; for (let k = 0; k < 4; k++) { place[i * 4 + k] = u16[w + k]; normal[i * 4 + k] = i8[b + 8 + k]; tint[i * 4 + k] = raw[b + 12 + k]; la[i * 4 + k] = raw[b + 20 + k]; lb[i * 4 + k] = raw[b + 24 + k] } uv[i * 2] = u16[w + 8]; uv[i * 2 + 1] = u16[w + 9] }
  const attributes = { position: new T.BufferAttribute(place, 4), normal: new T.BufferAttribute(normal, 4), tint: new T.BufferAttribute(tint, 4, true), spot: new T.BufferAttribute(uv, 2, true), lightA: new T.BufferAttribute(la, 4, true), lightB: new T.BufferAttribute(lb, 4, true) }, order = new T.BufferAttribute(index, 1), all = new T.Sphere(new T.Vector3(), 1e6)
  const pieces = h.groups.map(({ g, m, at, n }): Piece => { const geometry = new T.BufferGeometry(); for (const [k, a] of Object.entries(attributes)) geometry.setAttribute(k, a); geometry.setIndex(order); geometry.setDrawRange(at, n); geometry.boundingSphere = all; return { group: g, matter: m, geometry } })
  const wide = 64, mids = new Float32Array(wide * Math.ceil(h.mids.length / wide) * 4); h.mids.forEach((p, i) => mids.set(p, i * 4)); const middles = new T.DataTexture(mids, wide, mids.length / 4 / wide, T.RGBAFormat, T.FloatType); middles.needsUpdate = true
  await wait
  return { pieces, low: new T.Vector3(...h.low), step: h.step, mids: middles, light, extra, dispose() { for (const p of pieces) p.geometry.dispose(); middles.dispose(); light.dispose(); extra.dispose() } }
}
