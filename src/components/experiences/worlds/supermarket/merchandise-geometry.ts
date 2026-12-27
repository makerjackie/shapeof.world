import * as THREE from 'three'

export type Point = [number, number, number]
export type Quad = [Point, Point, Point, Point]
/** UV edges, with the lower-left corner first. */
export type Swatch = [number, number, number, number]
export type Ring = [y: number, rx: number, rz: number, x?: number, z?: number, light?: number]
export const plain: Swatch = [0.988, 0.012, 0.988, 0.012]
export const white = '#ffffff'
const pi = Math.PI

export function randomStream(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

export function strip(rect: Swatch, from: number, to: number): Swatch {
  const [u, v, right, top] = rect
  return [u + (right - u) * from, v, u + (right - u) * to, top]
}

/** One indexed batch per fixture. UV swatches and a white corner let stock,
 * wood, enamel, price rails and printed packages share a single material. */
export class Batch {
  private positions: number[] = []
  private normals: number[] = []
  private shades: number[] = []
  private uvs: number[] = []
  private indices: number[] = []
  private colors = new Map<string, THREE.Color>()
  private transform = new THREE.Matrix4()
  private vertex = new THREE.Vector3()
  private normal = new THREE.Vector3()
  private edge = new THREE.Vector3()

  place(x: number, y: number, z: number, yaw: number, draw: () => void, pitch = 0, roll = 0) {
    const before = this.transform
    const local = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ'))
    this.transform = local.setPosition(x, y, z).premultiply(before)
    draw()
    this.transform = before
  }

  private color(tint: string) {
    let rgb = this.colors.get(tint)
    if (!rgb) {
      rgb = new THREE.Color(tint)
      this.colors.set(tint, rgb)
    }
    return rgb
  }

  private push(p: Point, n: THREE.Vector3, rgb: THREE.Color, light: number, u: number, v: number) {
    const pos = this.vertex.fromArray(p).applyMatrix4(this.transform)
    this.positions.push(pos.x, pos.y, pos.z)
    this.normals.push(Math.round(n.x * 32767), Math.round(n.y * 32767), Math.round(n.z * 32767))
    const k = 65535 * light
    this.shades.push(Math.min(rgb.r * k, 65535), Math.min(rgb.g * k, 65535), Math.min(rgb.b * k, 65535))
    this.uvs.push(u, v)
  }

  private surface(a: Point, b: Point, c: Point) {
    const n = this.normal.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    this.edge.set(c[0] - a[0], c[1] - a[1], c[2] - a[2])
    return n.cross(this.edge).transformDirection(this.transform)
  }

  quad(a: Point, b: Point, c: Point, d: Point, tint: string, uv = plain, lower = 1, upper = lower, smooth?: Quad) {
    const start = this.positions.length / 3
    const normal = this.surface(a, b, c)
    const rgb = this.color(tint)
    const [u, v, r, t] = uv
    if (smooth) normal.fromArray(smooth[0]).transformDirection(this.transform)
    this.push(a, normal, rgb, lower, u, v)
    if (smooth) normal.fromArray(smooth[1]).transformDirection(this.transform)
    this.push(b, normal, rgb, lower, r, v)
    if (smooth) normal.fromArray(smooth[2]).transformDirection(this.transform)
    this.push(c, normal, rgb, upper, r, t)
    if (smooth) normal.fromArray(smooth[3]).transformDirection(this.transform)
    this.push(d, normal, rgb, upper, u, t)
    this.indices.push(start, start + 1, start + 2, start, start + 2, start + 3)
  }

  tri(a: Point, b: Point, c: Point, tint: string, uv = plain, light = 1) {
    const start = this.positions.length / 3
    const normal = this.surface(a, b, c)
    const rgb = this.color(tint)
    this.push(a, normal, rgb, light, uv[0], uv[1])
    this.push(b, normal, rgb, light, uv[2], uv[1])
    this.push(c, normal, rgb, light, (uv[0] + uv[2]) / 2, uv[3])
    this.indices.push(start, start + 1, start + 2)
  }

  /** Placard on the plane facing the customer. */
  face(x: number, y: number, z: number, w: number, h: number, uv: Swatch, tint = white, lower = 1, upper = lower) {
    const l = x - w / 2,
      r = x + w / 2,
      b = y - h / 2,
      t = y + h / 2
    this.quad([l, b, z], [r, b, z], [r, t, z], [l, t, z], tint, uv, lower, upper)
  }

  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    tint: string,
    uv = plain,
    lower = 0.82,
    upper = 1,
    bottom = true,
  ) {
    const l = x - w / 2,
      r = x + w / 2,
      b = y - h / 2,
      t = y + h / 2,
      f = z + d / 2,
      k = z - d / 2
    this.quad([l, b, f], [r, b, f], [r, t, f], [l, t, f], tint, uv, lower, upper)
    this.quad([r, b, k], [l, b, k], [l, t, k], [r, t, k], tint, uv, lower, upper)
    this.quad([l, b, k], [l, b, f], [l, t, f], [l, t, k], tint, plain, lower, upper)
    this.quad([r, b, f], [r, b, k], [r, t, k], [r, t, f], tint, plain, lower, upper)
    this.quad([l, t, f], [r, t, f], [r, t, k], [l, t, k], tint, uv, upper)
    if (bottom) this.quad([l, b, k], [r, b, k], [r, b, f], [l, b, f], tint, plain, lower)
  }

  /** A set of elliptical rings. The front half of the chosen band receives
   * one whole label, so lettering does not wrap out of sight. */
  turned(
    sides: number,
    rings: Ring[],
    tint: string,
    label?: Swatch,
    band = 0,
    closeTop = true,
    smooth = true,
    lid?: Swatch,
  ) {
    const dirs: Point[] = []
    for (let i = 0; i <= sides; i++) {
      const angle = pi * ((2 * i) / sides - 0.5)
      dirs.push([Math.sin(angle), 0, Math.cos(angle)])
    }
    const points = rings.map(([y, w, d, x = 0, z = 0]) => dirs.map<Point>(([dx, , dz]) => [x + w * dx, y, z + d * dz]))
    const normals = smooth
      ? rings.map((r, j) => {
          const lo = rings[Math.max(j - 1, 0)],
            hi = rings[Math.min(j + 1, rings.length - 1)]
          const rise = Math.max(0.00001, hi[0] - lo[0])
          return dirs.map<Point>(([dx, , dz]) => {
            const bend = (lo[1] - hi[1]) * dx * dx + (lo[2] - hi[2]) * dz * dz
            return [dx, bend / rise, (dz * r[1]) / Math.max(r[2], 0.00001)]
          })
        })
      : undefined
    for (let j = 0; j < rings.length - 1; j++) {
      const a = points[j],
        b = points[j + 1]
      for (let i = 0; i < sides; i++) {
        const uv = label && j === band && i < sides / 2 ? strip(label, (2 * i) / sides, (2 * (i + 1)) / sides) : plain
        const ns: Quad | undefined = normals && [
          normals[j][i],
          normals[j][i + 1],
          normals[j + 1][i + 1],
          normals[j + 1][i],
        ]
        this.quad(
          a[i],
          a[i + 1],
          b[i + 1],
          b[i],
          uv === plain ? tint : white,
          uv,
          rings[j][5] ?? 1,
          rings[j + 1][5] ?? 1,
          ns,
        )
      }
    }
    if (closeTop) {
      const top = points[points.length - 1]
      const start = this.positions.length / 3
      const up = this.normal.set(0, 1, 0).transformDirection(this.transform)
      const rgb = this.color(lid ? white : tint),
        shade = rings[rings.length - 1][5] ?? 1
      const [u, v, right, high] = lid ?? plain
      for (let i = 0; i < sides; i++) {
        const [dx, , dz] = dirs[i]
        this.push(top[i], up, rgb, shade, u + (dx + 1) * 0.5 * (right - u), v + (1 - dz) * 0.5 * (high - v))
      }
      for (let i = 1; i < sides - 1; i++) this.indices.push(start, start + i, start + i + 1)
    }
  }

  geometry() {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('normal', new THREE.Int16BufferAttribute(this.normals, 3, true))
    geometry.setAttribute('color', new THREE.Uint16BufferAttribute(this.shades, 3, true))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2))
    geometry.setIndex(this.indices)
    geometry.computeBoundingSphere()
    return geometry
  }

  add(parent: THREE.Object3D, material: THREE.Material, cast = true, receive = true) {
    const mesh = new THREE.Mesh(this.geometry(), material)
    mesh.castShadow = cast
    mesh.receiveShadow = receive
    parent.add(mesh)
    return mesh
  }
}

export function named(name: string) {
  const group = new THREE.Group()
  group.name = name
  return group
}
