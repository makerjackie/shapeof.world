import * as T from 'three'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import buildingUrl from './building.bin?url'
import middleUrl from './middle.bin?url'
import wardsUrl from './wards.bin?url'
import lightUrl from './light.webp?url'

/** The building was modelled and lit in Blender (scripts/hospital). Three files hold packed meshes, 16 bytes a corner:
 * everything up to the ground floor with the people, then the laboratory and theatre, then the wards. */
const names = ['shell', 'man', 'woman', 'staff', 'elder', 'lying', 'trolley', 'lower'] as const
export type Shape = typeof names[number] | 'middle' | 'upper'
export type Building = { shapes: Record<Shape, T.BufferGeometry>; light: T.Texture }

type Field = [name: string, at: number, size: number, kind: 'u8' | 'i8' | 'u16', normalized: boolean]
const world: Field = ['position', 0, 3, 'u16', true]
const fields: Record<Shape, Field[]> = {
  shell: [world, ['uv', 6, 2, 'u16', true], ['tint', 10, 3, 'u8', true], ['tag', 13, 2, 'u8', false]],
  lower: [], middle: [], upper: [], man: [], woman: [], staff: [], elder: [], lying: [],
  trolley: [world, ['tint', 6, 3, 'u8', true], ['normal', 10, 3, 'i8', true]],
}
fields.lower = fields.middle = fields.upper = [world, ['lit', 6, 3, 'u8', true], ['lamp', 9, 1, 'u8', false], ['tint', 10, 3, 'u8', true], ['tag', 13, 1, 'u8', false]]
for (const id of ['man', 'woman', 'staff', 'elder', 'lying'] as const) {
  fields[id] = [world, ['limb', 6, 1, 'u8', false], ['bend', 7, 3, 'u8', true], ['normal', 10, 3, 'i8', true], ['part', 13, 1, 'u8', false]]
}

function geometry(id: Shape, bytes: Uint8Array, count: number, index: Uint32Array) {
  const g = new T.BufferGeometry(), view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  for (const [name, at, size, kind, normalized] of fields[id]) {
    // Four components keep every attribute on a four-byte boundary, which some phones insist on.
    const width = size === 3 ? 4 : size, n = count * width
    const out = kind === 'u16' ? new Uint16Array(n) : kind === 'i8' ? new Int8Array(n) : new Uint8Array(n)
    for (let i = 0; i < count; i++) for (let k = 0; k < size; k++) {
      const o = i * 16 + at + (kind === 'u16' ? k * 2 : k)
      out[i * width + k] = kind === 'u16' ? view.getUint16(o, true) : kind === 'i8' ? view.getInt8(o) : view.getUint8(o)
    }
    g.setAttribute(name, new T.BufferAttribute(out, width, normalized))
  }
  g.setIndex(new T.BufferAttribute(count < 65536 ? new Uint16Array(index) : index, 1))
  g.boundingSphere = new T.Sphere(new T.Vector3(), 200)
  return g
}

async function bytesOf(url: string, signal?: AbortSignal) {
  const answer = await fetch(url, { signal })
  if (!answer.ok) throw new Error('The hospital did not load (' + answer.status + ')')
  return answer.arrayBuffer()
}

function unpack(data: ArrayBuffer, ids: readonly Shape[], shapes: Building['shapes']) {
  let at = 0
  for (const id of ids) {
    const [count, indices, vertexBytes, indexBytes] = new Uint32Array(data.slice(at, at + 16)); at += 16
    const corners = new Uint8Array(count * 16), index = new Uint8Array(indices * 4)
    MeshoptDecoder.decodeVertexBuffer(corners, count, 16, new Uint8Array(data, at, vertexBytes)); at += vertexBytes
    MeshoptDecoder.decodeIndexBuffer(index, indices, 4, new Uint8Array(data, at, indexBytes)); at += indexBytes
    shapes[id] = geometry(id, corners, count, new Uint32Array(index.buffer))
  }
}

export async function loadBuilding(signal?: AbortSignal): Promise<Building> {
  const [ground, middle, wards, image] = await Promise.all([bytesOf(buildingUrl, signal), bytesOf(middleUrl, signal), bytesOf(wardsUrl, signal), bytesOf(lightUrl, signal), MeshoptDecoder.ready])
  const shapes = {} as Building['shapes']
  unpack(ground, names, shapes); unpack(middle, ['middle'], shapes); unpack(wards, ['upper'], shapes)
  const bitmap = await createImageBitmap(new Blob([image], { type: 'image/webp' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
  const light = new T.Texture(bitmap as unknown as HTMLImageElement)
  light.flipY = false; light.colorSpace = T.NoColorSpace; light.generateMipmaps = true
  light.minFilter = T.LinearMipmapLinearFilter; light.anisotropy = 4; light.needsUpdate = true
  return { shapes, light }
}
