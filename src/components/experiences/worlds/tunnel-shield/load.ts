import * as T from 'three'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'

const urls = import.meta.glob<string>('./art/*.bin', { eager: true, query: '?url', import: 'default' })

/** Inverse of scripts/tunnel-shield/build.mjs. The 24-byte header and two
 * meshopt streams are gzip-compressed together. Some servers already unpack it. */
export async function geometry(name: string, signal: AbortSignal) {
  const response = await fetch(urls['./art/' + name + '.bin'], { signal })
  if (!response.ok) throw new Error(name + ' ' + response.status)
  let bytes = new Uint8Array(await response.arrayBuffer())
  if (bytes[0] === 31 && bytes[1] === 139) {
    const plain = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
    bytes = new Uint8Array(await new Response(plain).arrayBuffer())
  }
  return unpack(bytes)
}

export async function unpack(bytes: Uint8Array) {
  await MeshoptDecoder.ready
  const [count, length, split, sx, sy, sz] = new Uint32Array(bytes.buffer, bytes.byteOffset, 6)
  const buffer = new Uint8Array(count * 16)
  const index = new Uint32Array(length)
  MeshoptDecoder.decodeVertexBuffer(buffer, count, 16, bytes.subarray(24, 24 + split))
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(index.buffer), length, 4, bytes.subarray(24 + split))
  const pos = new Float32Array(count * 3),
    n = new Int8Array(count * 3)
  const finish = new Uint8Array(count * 4),
    type = new Uint8Array(count)
  const scaled = new Int16Array(buffer.buffer)
  for (let k = 0; k < count; k++) {
    const a = k * 16
    pos[k * 3] = scaled[k * 8] / sx
    pos[k * 3 + 1] = scaled[k * 8 + 1] / sy
    pos[k * 3 + 2] = scaled[k * 8 + 2] / sz
    for (let j = 0; j < 3; j++) {
      n[k * 3 + j] = buffer[a + 6 + j]
      finish[k * 4 + j] = buffer[a + 10 + j]
    }
    finish[k * 4 + 3] = buffer[a + 9]
    type[k] = buffer[a + 13]
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(pos, 3))
  geo.setAttribute('normal', new T.BufferAttribute(n, 3, true))
  geo.setAttribute('finish', new T.BufferAttribute(finish, 4, true))
  geo.setAttribute('kind', new T.BufferAttribute(type, 1))
  geo.setIndex(new T.BufferAttribute(count < 65536 ? new Uint16Array(index) : index, 1))
  return geo
}

export function randomSequence(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}

/** A tile of fine grain, octave noise, and its two neighbouring samples.
 * Generated locally so every surface can have a different physical scale. */
export function grainMap() {
  const n = 512,
    length = n * n,
    rng = randomSequence(7131)
  const data = new Uint8Array(4 * length),
    tile = new Float32Array(length)
  const random = Float32Array.from({ length }, () => rng() - 0.5)
  const smooth = (x: number) => x * x * (3 - 2 * x)
  for (let step = 64, scale = 0.43; step >= 1; step >>= 1, scale *= 0.69) {
    const mask = n / step - 1
    for (let i = 0; i < length; i++) {
      const x = (i % n) / step,
        y = Math.floor(i / n) / step,
        ix = Math.floor(x),
        iy = Math.floor(y)
      const a = smooth(x - ix),
        b = smooth(y - iy)
      const at = (j: number, k: number) => random[((iy + k) & mask) * n + ((ix + j) & mask)]
      tile[i] += scale * ((1 - b) * ((1 - a) * at(0, 0) + a * at(1, 0)) + b * ((1 - a) * at(0, 1) + a * at(1, 1)))
    }
  }
  for (let i = 0; i < length; i++) {
    data[i * 4] = (random[i] + 0.5) * 255
    data[i * 4 + 1] = T.MathUtils.clamp(128 + tile[i] * 279, 0, 255)
    data[i * 4 + 2] = 128 + Math.round(623 * (tile[i] - tile[i % n === 0 ? i + n - 1 : i - 1]))
    data[i * 4 + 3] = 128 + Math.round(623 * (tile[i] - tile[(i + length - n) % length]))
  }
  const texture = new T.DataTexture(data, n, n)
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.magFilter = T.LinearFilter
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

export type MeshSource = (name: string, material: T.Material) => T.Mesh<T.BufferGeometry, T.Material>

export function repeat(geometry: T.BufferGeometry, mat: T.Material, poses: T.Matrix4[]) {
  const instance = new T.InstancedMesh(geometry, mat, poses.length)
  poses.forEach((m, i) => instance.setMatrixAt(i, m))
  return instance
}
export const xAxis = new T.Vector3(1, 0, 0)
export const zAxis = new T.Vector3(0, 0, 1)
