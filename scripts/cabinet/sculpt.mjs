import * as T from 'three'
import { MarchingCubes } from 'three/addons/objects/MarchingCubes.js'
import { Work } from './stock.mjs'

export const mix = (a, b, k) => a + (b - a) * k
export function join(a, b, k) {
  const t = Math.max(0, Math.min(1, 0.5 + (0.5 * (b - a)) / k))
  return mix(b, a, t) - k * t * (1 - t)
}
export function volume(n, rx, ry, rz, field) {
  const mc = new MarchingCubes(n, new T.MeshBasicMaterial(), false, false, 320000)
  mc.isolation = 0
  let i = 0
  for (let k = 0; k < n; k++)
    for (let j = 0; j < n; j++)
      for (let l = 0; l < n; l++) {
        mc.field[i++] = -field(rx * ((2 * l) / n - 1), ry * ((2 * j) / n - 1), rz * ((2 * k) / n - 1))
      }
  mc.update()
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(mc.positionArray.slice(0, mc.count * 3), 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(mc.normalArray.slice(0, mc.count * 3), 3))
  g.scale(rx, ry, rz)
  mc.material.dispose()
  mc.geometry.dispose()
  return g
}

// The z=0 plane is a slice of the sampling lattice, so the two sides
// share the same edge vertices, down to the integer quantisation step.
function section(g) {
  const front = new Work(3800),
    rear = new Work(3800)
  let p = g.attributes.position,
    n = g.attributes.normal
  const edges = new Map()
  for (let i = 0; i < p.count; i += 3) {
    const slice = p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2) > 0
    const side = slice ? front : rear
    const end = []
    for (let j = i; j < i + 3; j++) {
      const v = side.point(p.getX(j), p.getY(j), p.getZ(j), n.getX(j), n.getY(j), n.getZ(j), 170, 0)
      side.index.push(v)
      if (slice && Math.abs(p.getZ(j)) < 1e-6) end.push(v)
    }
    if (end.length === 2 && end[0] !== end[1]) {
      for (const k of [0, 1]) {
        const row = edges.get(end[k]) ?? new Set()
        row.add(end[1 - k])
        edges.set(end[k], row)
      }
    }
  }
  const start = edges.keys().next().value
  let point = start,
    prev = -1
  const ring = []
  do {
    ring.push(new T.Vector2(...front.vertices[point].slice(0, 2)).divideScalar(front.precision))
    const next = Array.from(edges.get(point)).find((i) => i !== prev)
    prev = point
    point = next
  } while (point !== start && point !== undefined && ring.length <= edges.size)
  if (ring.length !== edges.size) throw Error('Broken section ' + ring.length + '/' + edges.size)
  const cap = new T.ShapeGeometry(new T.Shape(ring))
  rear.add(cap, 171)
  const other = cap.clone()
  const indices = other.index.array
  for (let i = 0; i < indices.length; i += 3) {
    const v = indices[i]
    indices[i] = indices[i + 1]
    indices[i + 1] = v
  }
  other.computeVertexNormals()
  front.add(other, 171)
  return { front, rear }
}
export function tooth() {
  const sq = (x) => x * x
  const bump = (x, z) => Math.exp(-x * x - z * z)
  const c = (x, y, z) => {
    // Crown, cervical bulge and a narrow table of four cusps. Mesial
    // and distal cusps deliberately differ in footprint and height.
    const bulge = 0.36 * bump((y - 3.64) / 0.983, (x + 2) / 3.1)
    const crest =
      6.17 +
      (0.13 * x) / 3.6 +
      1.21 * bump((x + 1.934) / 1.38, (z + 1.43) / 0.958) +
      0.939 * bump((x - 1.624) / 1.176, (z + 1.279) / 1.227) +
      0.922 * bump((x + 1.756) / 1.735, (z - 1.367) / 1.207) +
      0.746 * bump((x - 1.99) / 1.427, (z - 1.375) / 1.294) -
      0.221 * bump(x * 0.241, (z + 0.065 * Math.sin(x * 3.21)) / 0.268) -
      0.135 * bump((x - 0.272 * z + 0.22 * Math.sin(z * 3.83)) / 0.246, z * 0.36) +
      0.059 * Math.sin(x * 6.043 + z) * Math.cos(z * 4.41)
    const level = Math.max(0, Math.min(1, (y - 1.49) / 2.13))
    const neck = 0.735 + 0.265 * level
    const taper = Math.max(0, y - 4.2)
    const width = Math.max(1, (3.88 + 0.18 * Math.sin(y * 1.98 + 0.28 * z) - 0.102 * taper * taper) * neck)
    const span = Math.max(1, (3.112 + 0.116 * Math.cos(x * 1.439) + bulge - 0.115 * taper * taper) * neck)
    const wall =
      2.9 *
      ((Math.abs((x - 0.091 * z) / width) ** 3.16 + Math.abs((z + 0.124 + 0.08 * x) / span) ** 3.16) ** (1 / 3.16) - 1)
    let crown = -join(-wall, -(y - crest), 0.318)
    crown = -join(-crown, y - 1.41, 0.761)
    for (const s of [-1, 1]) {
      const end = s < 0 ? -7.275 : -6.863
      const t = Math.min(1, Math.max(0, (1.432 - y) / (1.432 - end)))
      const a = 1.45 + 2.25 * t + 0.52 * Math.sin(t * Math.PI) + 0.141 * s * t
      const radius = 1.329 - 0.716 * t - 0.263 * t ** 3 + 0.019 * Math.sin(y * 1.5)
      const rz = (s < 0 ? 2.174 : 1.866) * (1 - 0.479 * t - 0.33 * t ** 4)
      const z0 = z - 0.12 * Math.sin(y * 1.31 + s) - 0.19 * t * s
      const d = radius * (Math.sqrt(sq((x - s * a) / radius) + sq(z0 / rz)) - 1)
      let root = -join(-d, y - end, 0.44)
      root = -join(-root, 3.61 - y, 0.46)
      crown = join(crown, root, 0.689)
    }
    return crown + 0.016 * Math.sin(y * 5.36 + x * 3.84) * Math.cos(z * 2.03 + x * 1.39)
  }
  const g = volume(64, 5, 8.2, 4.46, c)
  g.computeBoundingBox()
  const top = g.boundingBox.max.y,
    bottom = g.boundingBox.min.y
  const a = g.attributes.position
  for (let i = 0; i < a.count; i++) {
    const y = a.getY(i)
    a.setY(i, 2.405 + (y - 2.405) * (y > 2.405 ? 4.87 / (top - 2.405) : 9.68 / (2.405 - bottom)))
  }
  return section(g)
}
