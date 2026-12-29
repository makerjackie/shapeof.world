import * as T from 'three'
import type { Point } from './model'

/**
 * A rigid part is one indexed mesh. Machined edges, fasteners, blankets and
 * panels share a draw, including parts made from different materials. Keep
 * positions local so a hinge only needs to change its parent's transform.
 */
const paint = (type: number, rgb: number) => type * 0x1000000 + rgb
export const finish = {
  case: 0xeceae6, enamel: 0xc4c1b8, black: 0x292932, graphite: 0x15161b, gasket: 0x09090b,
  steel: paint(1, 0xc4c6c9), nickel: paint(1, 0x777981), dark: paint(1, 0x404048),
  aluminium: paint(1, 0xecf0f6), brass: paint(1, 0xf4b04f), copper: paint(1, 0xae693b),
  film: paint(2, 0xe6bccb), silver: paint(2, 0xdad6d7), kapton: paint(2, 0xe69b3e), wrap: paint(2, 0x403d41),
  carbon: paint(3, 0x25242a), liner: paint(4, 0x978775), cell: paint(5, 0x354562),
  mirror: paint(6, 0xffc14a), ribs: paint(7, 0x56565b), membrane: paint(8, 0xd4cbcd),
  pearl: paint(9, 0xe6e5e1), darkFoil: paint(2, 0x252427), trim: paint(1, 0xfad891),
}

export function point(a: Point, b: Point, t: number): Point {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}
export const offset = (a: Point, x: number, y: number, z: number): Point => [a[0] + x, a[1] + y, a[2] + z]
export const direction = (a: Point, b: Point): Point => [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
export const cross = (a: Point, b: Point): Point => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export function unit(a: Point): Point {
  const l = Math.hypot(...a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
export function normal(a: Point, b: Point, c: Point): Point {
  return unit(cross(direction(a, b), direction(a, c)))
}
export function around(a: Point, radius: number, phi: number, z = 0) {
  return offset(a, radius * Math.cos(phi), radius * Math.sin(phi), z)
}

export class Parts {
  private positions: number[] = []
  private normals: number[] = []
  private finishes: number[] = []
  private uvs: number[] = []
  private indices: number[] = []

  v(p: Point, n: Point, material: number, u = 0, v = 0) {
    const i = this.positions.length / 3
    this.positions.push(...p)
    this.normals.push(...n)
    this.uvs.push(u, v)
    this.finishes.push(((material >> 16) & 255) / 255, ((material >> 8) & 255) / 255, (material & 255) / 255, Math.floor(material / 0x1000000))
    return i
  }
  tri(a: number, b: number, c: number) { this.indices.push(a, b, c) }
  face(a: number, b: number, c: number, d: number) { this.indices.push(a, b, c, a, c, d) }
  quad(a: Point, b: Point, c: Point, d: Point, material: number) {
    const n = normal(a, b, c)
    this.face(this.v(a, n, material, 0, 0), this.v(b, n, material, 1, 0), this.v(c, n, material, 1, 1), this.v(d, n, material, 0, 1))
  }
  /** Convex XY cross-section, counterclockwise. Each band keeps its crisp normal. */
  plate(centre: Point, outline: [number, number][], depth: number, material: number, bevel = 0) {
    const d = depth / 2, b = Math.min(d * .92, bevel)
    const loop = (z: number, inset: number) => outline.map(([x, y]) => {
      const k = 1 - inset / Math.max(.00001, Math.hypot(x, y))
      return offset(centre, x * k, y * k, z)
    })
    const low = loop(-d, b), high = loop(d, b)
    const rings = b ? [low, loop(-d + b, 0), loop(d - b, 0), high] : [low, high]
    for (const ring of [low, high]) {
      const n: Point = [0, 0, ring === low ? -1 : 1]
      const vs = ring.map(p => this.v(p, n, material))
      for (let i = 1; i < vs.length - 1; i++) {
        if (ring === low) this.tri(vs[0], vs[i + 1], vs[i])
        else this.tri(vs[0], vs[i], vs[i + 1])
      }
    }
    for (let j = 1; j < rings.length; j++) {
      const last = rings[j - 1], next = rings[j]
      for (let i = 0; i < last.length; i++) {
        const k = (i + 1) % last.length
        this.quad(last[i], last[k], next[k], next[i], material)
      }
    }
  }
  box(c: Point, size: Point, material: number, bevel = 0) {
    const [x, y, z] = size.map(s => s / 2)
    const r = Math.min(x * .8, y * .8, z * .8, bevel)
    if (!r) {
      this.plate(c, [[-x, -y], [x, -y], [x, y], [-x, y]], z * 2, material)
      return
    }
    // Inset both XY coordinates on the end caps, including on long rails.
    const section = (a: number, b: number, d: number, h: number): Point[] => [
      [-a + d, -b], [a - d, -b], [a, -b + d], [a, b - d],
      [a - d, b], [-a + d, b], [-a, b - d], [-a, -b + d],
    ].map(([u, v]) => offset(c, u, v, h))
    const rings = [section(x - r, y - r, r * .38, -z), section(x, y, r, -z + r), section(x, y, r, z - r), section(x - r, y - r, r * .38, z)]
    for (let i = 0; i < 8; i++) {
      const k = (i + 1) % 8
      for (let j = 1; j < 4; j++) {
        const a = rings[j - 1], b = rings[j]
        this.quad(a[i], a[k], b[k], b[i], material)
      }
    }
    for (const side of [-1, 1]) {
      const n: Point = [0, 0, side], cap = (side < 0 ? rings[0].reverse() : rings[3]).map(p => this.v(p, n, material))
      for (let i = 1; i < 7; i++) this.tri(cap[0], cap[i], cap[i + 1])
    }
  }

  /** A tapered or cylindrical tube between two points. */
  tube(a: Point, b: Point, radius: number, mat: number, sides = 10, r2 = radius, capped = true) {
    const delta = direction(a, b), w = unit(delta)
    const u = unit(cross(w, Math.abs(w[1]) < .96 ? [0, 1, 0] : [1, 0, 0]))
    const v = cross(w, u), slope = (radius - r2) / (Math.hypot(...delta) || 1)
    const base: number[] = [], end: number[] = [], ca: number[] = [], cb: number[] = []
    for (let i = 0; i < sides; i++) {
      const phi = (i / sides) * Math.PI * 2
      const x = Math.cos(phi), y = Math.sin(phi)
      const radial: Point = [u[0] * x + v[0] * y, u[1] * x + v[1] * y, u[2] * x + v[2] * y]
      const wa = offset(a, radial[0] * radius, radial[1] * radius, radial[2] * radius)
      const wb = offset(b, radial[0] * r2, radial[1] * r2, radial[2] * r2)
      const n = slope ? unit(offset(radial, w[0] * slope, w[1] * slope, w[2] * slope)) : radial
      base.push(this.v(wa, n, mat, i / sides, 0))
      end.push(this.v(wb, n, mat, i / sides, 1))
      if (capped) {
        ca.push(this.v(wa, [-w[0], -w[1], -w[2]], mat))
        cb.push(this.v(wb, w, mat))
      }
    }
    for (let i = 0; i < sides; i++) {
      const k = (i + 1) % sides
      this.face(base[i], base[k], end[k], end[i])
      if (capped && i > 0 && k) {
        this.tri(ca[0], ca[k], ca[i])
        this.tri(cb[0], cb[i], cb[k])
      }
    }
  }
  cable(points: Point[], radius: number, material: number, sides = 6) {
    for (let i = 1; i < points.length; i++) this.tube(points[i - 1], points[i], radius, material, sides, radius, false)
  }
  bolt(x: number, y: number, z: number, r = .015, mat = finish.steel) {
    this.tube([x, y, z], [x, y, z + r * .58], r, mat, 6)
  }
  mesh(material: T.Material, name: string, parent: T.Object3D) {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('normal', new T.Float32BufferAttribute(this.normals, 3))
    geometry.setAttribute('uv', new T.Float32BufferAttribute(this.uvs, 2))
    geometry.setAttribute('finish', new T.Float32BufferAttribute(this.finishes, 4))
    geometry.setIndex(this.indices)
    const mesh = new T.Mesh(geometry, material)
    mesh.name = name
    parent.add(mesh)
    return mesh
  }
}

export function group(parent: T.Object3D, name: string, offset: Point = [0, 0, 0]) {
  const g = new T.Group()
  g.name = name
  g.position.set(...offset)
  parent.add(g)
  return g
}

/** A pin through the X axis. Unlike a general look-at transform this stays
 * continuous when the moving joint passes directly behind the root. */
export function between(part: T.Object3D, a: Point, b: Point) {
  part.position.set(...a)
  part.rotation.x = -Math.atan2(b[1]-a[1],b[2]-a[2])
}
