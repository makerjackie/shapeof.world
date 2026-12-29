import * as T from 'three'
import { MeshoptDecoder } from 'meshoptimizer/decoder'
import { FACE, SIDE, radial, shape } from './model'
import front from './art/front.bin?url'
import back from './art/back.bin?url'
import inside from './art/inside.bin?url'
import studs from './art/studs.bin?url'
import handle from './art/handle.bin?url'
import mallet from './art/mallet.bin?url'
import hall from './art/hall.webp?url'
import carving from './art/cast-height.webp?url'
import gold from './art/gold-mask.webp?url'

async function unpack(data: ArrayBuffer) {
  // A server can also have expanded the file on the way.
  const head = new Uint8Array(data, 0, 2)
  if (head[0] !== 0x1f || head[1] !== 0x8b) return data
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream).arrayBuffer()
}

/** Matches scripts/bianzhong/bake.mjs. Unpack once, including the two
 * modal displacement fields. No per-frame copies of geometry or normals. */
export async function decode(data: ArrayBuffer) {
  const [buf] = await Promise.all([unpack(data), MeshoptDecoder.ready])
  const [n, count, end] = new Uint32Array(buf, 0, 3)
  const bytes = new Uint8Array(n*20), indices = new Uint32Array(count)
  MeshoptDecoder.decodeVertexBuffer(bytes, n, 20, new Uint8Array(buf, 12, end))
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(indices.buffer), count, 4, new Uint8Array(buf, 12+end))
  const signed = new Int16Array(bytes.buffer), unsigned = new Uint16Array(bytes.buffer)
  const positions = new Float32Array(n*3), normals = new Float32Array(n*3)
  const uv = new Float32Array(n*2), surface = new Float32Array(n*4), bend = new Float32Array(n*4)
  for (let i=0; i<n; i++) {
    const s = i*10, b = i*20
    const units = bytes[b+6] === 7 ? 8192 : 15360
    for (let j=0; j<3; j++) positions[i*3+j] = signed[s+j]/units
    uv[i*2] = signed[s+4]/8192
    uv[i*2+1] = signed[s+5]/8192
    const oct = unsigned[s+8] + bytes[b+18]*65536
    let x = (oct & 4095)/2047.5-1, y = (oct >> 12)/2047.5-1
    const z = 1-Math.abs(x)-Math.abs(y)
    if (z<0) {
      const u = x
      x = Math.sign(u)*(1-Math.abs(y))
      y = Math.sign(y)*(1-Math.abs(u))
    }
    const length = Math.sqrt(x*x+y*y+z*z)
    normals[i*3] = x/length
    normals[i*3+1] = y/length
    normals[i*3+2] = z/length
    surface[i*4] = bytes[b+6]
    surface[i*4+1] = bytes[b+7]/255
    surface[i*4+2] = (bytes[b+19] >> 4)/15
    surface[i*4+3] = (bytes[b+19] & 15)/15
    if (unsigned[s+7] === 65535) continue
    const angle = unsigned[s+6]*2*Math.PI/65536, height = unsigned[s+7]/65535
    const { dx, dz } = radial(angle, height)
    const face = shape(FACE, angle), side = shape(SIDE, angle)
    bend[i*4] = face*dx
    bend[i*4+1] = face*dz
    bend[i*4+2] = side*dx
    bend[i*4+3] = side*dz
  }
  const geometry = new T.BufferGeometry()
  geometry.setIndex(new T.BufferAttribute(indices, 1))
  geometry.setAttribute('position', new T.BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new T.BufferAttribute(normals, 3))
  geometry.setAttribute('uv', new T.BufferAttribute(uv, 2))
  geometry.setAttribute('finish', new T.BufferAttribute(surface, 4))
  geometry.setAttribute('bend', new T.BufferAttribute(bend, 4))
  return geometry
}

export async function loadCasting(signal: AbortSignal) {
  const loader = new T.TextureLoader()
  async function part(url: string) {
    const res = await fetch(url, { signal })
    if (!res.ok) throw new Error(res.statusText)
    return decode(await res.arrayBuffer())
  }
  const [body, wood, room, depth, wire] = await Promise.all([
    Promise.all([front, back, inside, studs, handle].map(part)), part(mallet),
    loader.loadAsync(hall), loader.loadAsync(carving), loader.loadAsync(gold),
  ])
  depth.flipY = wire.flipY = false
  depth.anisotropy = wire.anisotropy = 4
  return {
    body, wood, room, depth, wire,
    dispose() {
      for (const mesh of body) mesh.dispose()
      wood.dispose()
      room.dispose()
      depth.dispose()
      wire.dispose()
    },
  }
}

export type Casting = Awaited<ReturnType<typeof loadCasting>>

