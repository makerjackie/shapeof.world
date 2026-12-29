// The moulds, turned profiles and pinstriping are specified in millimetres.
// Meshes are batched by rigid motion, irrespective of their finishes.
import * as T from 'three'
import { gzipSync } from 'node:zlib'
import { MeshoptEncoder } from 'meshoptimizer/encoder'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export const PI = Math.PI, TAU = 2 * PI, sin = Math.sin, cos = Math.cos
export const paint = 0, nickel = 1, brass = 2, iron = 3, leaf = 4, walnut = 5, maple = 6, scarlet = 7, satin = 8, black = 9
const out = fileURLToPath(new URL('../../src/components/experiences/worlds/sewing-machine/art/', import.meta.url))
const v3 = p => new T.Vector3(...p)
let solids = []

export function add(finish, geo) {
  if (!geo.index) geo.setIndex(Array.from({ length: geo.getAttribute('position').count }, (_, i) => i))
  for (const k of Object.keys(geo.attributes)) if (!['position', 'normal'].includes(k)) geo.deleteAttribute(k)
  geo.setAttribute('finish', new T.BufferAttribute(new Uint8Array(geo.attributes.position.count).fill(finish), 1))
  solids.push(geo)
}
function cubic(t, a, b, c, d) {
  return b + t * 0.5 * ((c - a) + t * ((2*a - 5*b + 4*c - d) + t * (3*(b-c) - a+d)))
}
export function spline(keys, u) {
  const a = Math.min(keys.length - 2, Math.floor(u)), f = u - a
  return keys[a].map((p, i) => cubic(f,
    keys[Math.max(a - 1, 0)][i], p, keys[a + 1][i], keys[Math.min(keys.length - 1, a + 2)][i]))
}

// Shared vertices at the join keep an uninterrupted reflection.
export function skin(finish, rows, cols, at, loop = true, flip = false) {
  const pos = [], tri = [], stride = loop ? cols : cols + 1
  for (let i = 0; i <= rows; i++) for (let j = 0; j < stride; j++) {
    pos.push(...at(i / rows, j / cols, i, j))
    if (!i || j >= cols) continue
    const a = (i - 1) * stride + j, b = (i - 1) * stride + (j + 1) % stride
    if (flip) tri.push(a, a + stride, b, b, a + stride, b + stride)
    else tri.push(a, b, a + stride, b, b + stride, a + stride)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setIndex(tri)
  g.computeVertexNormals()
  add(finish, g)
}
export function box(finish, xyz, dims, radius, theta = 0, axis = 'z') {
  const g = new RoundedBoxGeometry(...dims, 1, radius)
  g['rotate' + axis.toUpperCase()](theta)
  add(finish, g.translate(...xyz))
}
export function wire(finish, points, r, n = 6, close = false, smooth = 1) {
  const curve = new T.CatmullRomCurve3(points.map(v3), close)
  add(finish, new T.TubeGeometry(curve, Math.max(2, Math.round((points.length - 1) * smooth)), r, n, close))
}
export const trace = (steps, f, closed = false) => Array.from({ length: steps + (closed ? 0 : 1) }, (_, i) => f(i / steps))
export function turn(finish, [x, y, z], axis, profile, n = 48, flute = 0) {
  // profile pairs are [axial distance, radius]
  skin(finish, profile.length - 1, n, (_, v, i, j) => {
    let [d, r] = profile[i]
    if (flute && j % 2) r = Math.max(0, r - flute)
    const b = cos(v * TAU) * r, c = sin(v * TAU) * r
    return axis === 'x' ? [x + d, y + b, z + c] : axis === 'y' ? [x + c, y + d, z + b] : [x + b, y + c, z + d]
  })
}
export function drum(finish, center, axis, h, r, bevel = 0.35, n = 40, flute = 0) {
  const q = h / 2, b = Math.min(bevel, q * 0.94, r * 0.8)
  turn(finish, center, axis, [[-q, 0], [-q, r - b], [-q + 0.22 * b, r - 0.33 * b],
    [-q + b, r], [q - b, r], [q - 0.22 * b, r - 0.33 * b], [q, r - b], [q, 0]], n, flute)
}
export function ring(finish, center, axis, r, tube, n = 56, count = 8) {
  turn(finish, center, axis, trace(count, t => [tube * sin(t * TAU), r + tube * cos(t * TAU)]), n)
}
export function screw([x, y, z], axis, r, theta, finish = nickel) {
  drum(iron, [x, y, z], axis, r * 0.14, r * 1.12, 0.08, 20)
  drum(finish, [x, y, z], axis, r * 0.46, r, 0.16 * r, 24)
  const slot = axis === 'x' ? [r * 0.13, r * 1.63, r * 0.19] : axis === 'y' ? [r * 1.63, r * 0.13, r * 0.19] : [r * 1.63, r * 0.19, r * 0.13]
  const p = [x, y, z]
  p['xyz'.indexOf(axis)] += r * 0.215
  add(black, new T.BoxGeometry(...slot)['rotate' + axis.toUpperCase()](theta).translate(...p))
}

export function rounded(w, d, r, n = 12) {
  const corners = []
  for (let i = 0; i < 4; i++) {
    const a = (i + 0.5) * PI / 2, x = Math.sign(cos(a)) * (w / 2 - r), z = Math.sign(sin(a)) * (d / 2 - r)
    for (let j = 0; j <= n; j++) {
      const k = (i + j / n) * PI / 2
      corners.push([x + r * cos(k), z + r * sin(k)])
    }
  }
  return corners
}
export function board(finish, [cx, cy, cz], width, depth, radius, steps, n = 12) {
  const pieces = steps.map(([y, inset]) => rounded(width - inset * 2, depth - inset * 2, radius - inset, n).map(([x,z]) => [cx+x, cy+y, cz+z]))
  skin(finish, steps.length - 1, pieces[0].length, (_, __, i, j) => pieces[i][j], true, true)
  const cap = pieces.at(-1)
  skin(finish, 1, cap.length, (k, _, __, j) => k ? [cx, cap[j][1], cz] : cap[j], true, true)
}

// Delta compression benefits from ordering the vertices on the cutter path.
// 10 µm coordinates, signed 16 bit unit normals, one material index.
export async function pack(name) {
  await MeshoptEncoder.ready
  await mkdir(out, { recursive: true })
  const g = mergeGeometries(solids)
  solids = []
  const pos = g.getAttribute('position'), nor = g.getAttribute('normal')
  const material = g.getAttribute('finish'), n = pos.count, stride = 16
  const data = new Int16Array(n * stride / 2)
  for (let i = 0; i < n; i++) {
    for (let a = 0; a < 3; a++) {
      const value = Math.round(100 * (pos.getComponent(i, a) - (a === 0 ? 120 : 0)))
      if (!Number.isFinite(value) || Math.abs(value) > 32767) throw new Error(name + ': invalid position ' + value)
      data[i * 8 + a] = value
      data[i * 8 + 3 + a] = Math.round(32767 * nor.getComponent(i, a))
    }
    data[i * 8 + 6] = material.getX(i)
  }
  const tri = new Uint32Array(g.index.array)
  const v = MeshoptEncoder.encodeVertexBuffer(new Uint8Array(data.buffer), n, stride)
  const e = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(tri.buffer), tri.length, 4)
  const bytes = Buffer.concat([new Uint8Array(new Uint32Array([n, tri.length, v.length, stride]).buffer), v, e])
  const packed = gzipSync(bytes, { level: 9 })
  if (packed.length > 300000) throw new Error(name + ': ' + packed.length + ' bytes, split at a joint')
  await writeFile(out + name + '.bin', packed)
  console.log(name, n, 'vertices', tri.length / 3, 'triangles', packed.length, 'bytes')
}
