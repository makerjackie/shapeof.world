import * as T from 'three'
import { MeshoptDecoder } from 'meshoptimizer/decoder'
import { FACE, SIDE, circularPoint, profile, radial, shape } from './model'
import front from './art/front.bin?url'
import back from './art/back.bin?url'
import inside from './art/inside.bin?url'
import studs from './art/studs.bin?url'
import handle from './art/handle.bin?url'
import mallet from './art/mallet.bin?url'
import niu from './art/niu.bin?url'
import short from './art/short.bin?url'
import plain from './art/plain.bin?url'
import long from './art/long.bin?url'
import large from './art/large.bin?url'
import bo from './art/bo.bin?url'
import solo from './art/solo.bin?url'
import bearer from './art/bearer.bin?url'
import foot from './art/foot.bin?url'
import rails from './art/rails.bin?url'
import timber from './art/room.bin?url'
import lacquer from './art/lacquer.webp?url'
import clay from './art/clay.bin?url'
import foundry from './art/foundry.webp?url'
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
export async function decode(data: ArrayBuffer, fixedUnits=0) {
  const [buf] = await Promise.all([unpack(data), MeshoptDecoder.ready])
  const [n, count, end] = new Uint32Array(buf, 0, 3)
  const bytes = new Uint8Array(n*20), indices = new Uint32Array(count)
  MeshoptDecoder.decodeVertexBuffer(bytes, n, 20, new Uint8Array(buf, 12, end))
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(indices.buffer), count, 4, new Uint8Array(buf, 12+end))
  const signed = new Int16Array(bytes.buffer), unsigned = new Uint16Array(bytes.buffer)
  const positions = new Float32Array(n*3), normals = new Float32Array(n*3)
  const uv = new Float32Array(n*2), surface = new Float32Array(n*4), bend = new Float32Array(n*4)
  const circle = new Float32Array(n*3)
  for (let i=0; i<n; i++) {
    const s = i*10, b = i*20
    const units = fixedUnits || (bytes[b+6]===7 ? 8192 : 15360)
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
    if (fixedUnits) continue
    const kind = bytes[b+6], fixed = unsigned[s+7] === 65535
    if (fixed && kind>2) continue
    const px = positions[i*3], pz = positions[i*3+2]
    const cap = fixed && kind>0
    const height = cap && kind===1 ? .983 : unsigned[s+7]/65535
    const offset = cap ? (kind===1 ? -.019 : -.0052) : 0
    const angle = cap ? Math.atan2(px/(.3+offset*1.28),pz/(.2+offset)) : unsigned[s+6]*2*Math.PI/65536
    const outer = profile(angle,height,offset)
    // Move each stud as a unit. The rim fillet and inner grooves retain
    // their small offsets from the neutral section during the morph.
    const dist = Math.hypot(px,pz), radius = Math.hypot(outer.x,outer.z)
    const ratio = cap ? dist/radius : 1
    const delta = kind===5 || cap ? 0 : dist-radius
    const [cx,cy,cz] = circularPoint(angle,height,offset+delta)
    circle[i*3] = cx*ratio-(kind===5 ? outer.x : px)
    circle[i*3+1] = cy-outer.y
    circle[i*3+2] = cz*ratio-(kind===5 ? outer.z : pz)
    if (fixed) continue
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
  if (fixedUnits) return geometry
  geometry.setAttribute('circle', new T.BufferAttribute(circle, 3))
  geometry.setAttribute('bend', new T.BufferAttribute(bend, 4))
  return geometry
}

export async function loadCasting(signal: AbortSignal) {
  const loader = new T.TextureLoader()
  async function part(url: string, units=0) {
    const res = await fetch(url, { signal })
    if (!res.ok) throw new Error(res.statusText)
    return decode(await res.arrayBuffer(),units)
  }
  const [body, wood, room, depth, wire] = await Promise.all([
    Promise.all([front, back, inside, studs, handle].map(url=>part(url))), part(mallet),
    loader.loadAsync(hall), loader.loadAsync(carving), loader.loadAsync(gold),
  ])
  depth.flipY = wire.flipY = false
  depth.anisotropy = wire.anisotropy = 4

  // The opening needs only the close-up. A direct link to the performance
  // also bypasses all 126 mould pieces.
  async function loadRack() {
    const pieces = {niu,short,plain,long,large,bo,solo,bearer,foot,rails,timber}
    const ensemble = {} as Record<keyof typeof pieces,T.BufferGeometry>
    const assembled = Promise.all((Object.keys(pieces) as (keyof typeof pieces)[]).map(async key=>{
      ensemble[key] = await part(pieces[key],key==='timber' ? 2048 : key==='rails' ? 8192 : 15360)
    }))
    const [paint] = await Promise.all([loader.loadAsync(lacquer),assembled])
    paint.anisotropy = 4
    return {
      ensemble, paint, depth, wire,
      dispose() {
        paint.dispose()
        for (const g of Object.values(ensemble)) g.dispose()
      },
    }
  }

  return {
    body, wood, room, depth, wire, loadRack, loadMould:()=>Promise.all([part(clay),loader.loadAsync(foundry)]),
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
export type RackArt = Awaited<ReturnType<Casting['loadRack']>>
