/** Cabinet maker's coordinates (mm). X right, Y up, Z towards the room.
 * Solid pieces are welded across equal normals only, then meshopt packed. */
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { MeshoptEncoder } from 'meshoptimizer/encoder'
import { gzipSync } from 'node:zlib'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export const tau = 2 * Math.PI
export const samples = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n))
export const path = points => new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)))
export function block(w, h, d, b = 0.6, segments = 2) {
  return new RoundedBoxGeometry(w, h, d, segments, b)
}
export function relief(shape, d, b, smooth = 3) {
  return new T.ExtrudeGeometry(shape, {
    depth: d - 2 * b,
    steps: 1,
    bevelEnabled: !!b,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: smooth,
    curveSegments: 16,
  }).translate(0, 0, b - d / 2)
}
export function turned(section, n = 64) {
  return new T.LatheGeometry(
    section.map(([r, z]) => new T.Vector2(r, z)),
    n,
  ).rotateX(Math.PI / 2)
}
export function bead(r, t, n = 64) {
  return new T.TorusGeometry(r, t, 10, n)
}
export function ball(r) {
  return new T.SphereGeometry(r, 16, 10)
}
export function pipe(points, r, n = 8, sides = 8) {
  return new T.TubeGeometry(new T.CatmullRomCurve3(points.map(v => new T.Vector3(...v))), n, r, sides, false)
}
export function roundPlate(r, d, b, n = 64) {
  const h = d / 2
  return turned(
    [
      [0, -h],
      [r - b, -h],
      [r - b * 0.29, -h + 0.29 * b],
      [r, -h + b],
      [r, h - b],
      [r - b * 0.29, h - 0.29 * b],
      [r - b, h],
      [0, h],
    ],
    n,
  )
}
export class Work {
  constructor(precision = 20) {
    this.precision = precision
    this.vertices = []
    this.index = []
    this.keys = new Map()
    this.seed = 37
  }
  point(x, y, z, nx, ny, nz, finish, value) {
    const v = [
      x * this.precision,
      y * this.precision,
      z * this.precision,
      finish,
      nx * 511,
      ny * 511,
      nz * 511,
      value * 1024,
    ].map(Math.round)
    if (v.some(k => !Number.isFinite(k) || Math.abs(k) > 32767)) throw new Error('Bad vertex ' + v)
    const key = v.join('/')
    if (this.keys.has(key)) return this.keys.get(key)
    const id = this.vertices.length
    this.vertices.push(v)
    this.keys.set(key, id)
    return id
  }
  add(g, kind, x = 0, y = 0, z = 0, seed) {
    if (seed === undefined) {
      this.seed = (1664525 * this.seed + 1013904223) >>> 0
      seed = this.seed / 4294967296
    }
    g.normalizeNormals()
    const p = g.attributes.position,
      n = g.attributes.normal
    const ids = Array.from({ length: p.count }, (_, i) =>
      this.point(p.getX(i) + x, p.getY(i) + y, p.getZ(i) + z, n.getX(i), n.getY(i), n.getZ(i), kind, seed),
    )
    const count = g.index?.count ?? p.count
    for (let i = 0; i < count; i += 3) {
      const a = ids[g.index?.getX(i) ?? i],
        b = ids[g.index?.getX(i + 1) ?? i + 1],
        c = ids[g.index?.getX(i + 2) ?? i + 2]
      if (a !== b && a !== c && b !== c) this.index.push(a, b, c)
    }
  }
  pack(name) {
    const faces = Uint32Array.from(this.index)
    const [remap, count] = MeshoptEncoder.reorderMesh(faces, true, true)
    const packed = new Int16Array(count * 8)
    this.vertices.forEach((v, i) => {
      if (remap[i] < count) packed.set(v, 8 * remap[i])
    })
    const vb = MeshoptEncoder.encodeVertexBuffer(new Uint8Array(packed.buffer), count, 16)
    const ib = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(faces.buffer), faces.length, 4)
    return { entry: [name, this.precision, count, vb.length, faces.length, ib.length], data: [vb, ib] }
  }
}
export async function save(file, parts) {
  await MeshoptEncoder.ready
  const entries = [],
    bytes = []
  let triangles = 0
  for (const [name, value] of Object.entries(parts)) {
    const { entry, data } = value.pack(name)
    entries.push(entry)
    bytes.push(...data)
    triangles += entry[4] / 3
    console.log(name, entry[2], 'vertices', entry[4] / 3, 'triangles')
  }
  const compressed = gzipSync(Buffer.concat([Buffer.from(JSON.stringify(entries) + '\n'), ...bytes]), { level: 9 })
  console.log(file, triangles, 'triangles', compressed.length, 'bytes')
  writeFileSync(fileURLToPath(new URL('../../src/components/cabinet/art/' + file + '.bin', import.meta.url)), compressed)
}
