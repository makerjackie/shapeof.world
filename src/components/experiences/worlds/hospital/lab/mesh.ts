import * as T from 'three'
import { quiet } from '../quiet'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export type XYZ = [number, number, number]
type Axis = 'x' | 'y' | 'z'
type Profile = [height: number, radius: number, faceColor?: number]

const unit = new T.BoxGeometry()
const bevel = new RoundedBoxGeometry(1, 1, 1, 1, 0.15)
const smooth = new RoundedBoxGeometry(1, 1, 1, 2, 0.15)

/**
 * One indexed mesh per finish per rigid body. The three reusable box templates
 * keep bevel radii in real units even on very long guide rails. No per-frame
 * geometry construction, material groups, labels using system fonts, or textures.
 */
export class Batch {
  private positions: number[] = []
  private normals: number[] = []
  private colors: number[] = []
  private indices: number[] = []
  private tint = new T.Color()
  private rotation = new T.Quaternion()
  private angles = new T.Euler()
  private point = new T.Vector3()
  private normal = new T.Vector3()

  private vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number) {
    this.positions.push(x, y, z)
    this.normals.push(nx, ny, nz)
    this.colors.push(this.tint.r, this.tint.g, this.tint.b)
  }

  /** Rotations are radians about local x, y, z, in XYZ order. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, radius = 0, rx = 0, ry = 0, rz = 0) {
    const r = Math.min(radius, w / 2, h / 2, d / 2)
    const source = r > 0.029 ? smooth : r > 0 ? bevel : unit
    const offset = this.positions.length / 3
    const points = source.attributes.position
    const normals = source.attributes.normal
    quiet(this.tint.setHex(color))
    this.rotation.setFromEuler(this.angles.set(rx, ry, rz))
    for (let i = 0; i < points.count; i++) {
      const n = this.normal.fromBufferAttribute(normals, i)
      const v = this.point.set(
        Math.sign(points.getX(i)) * (w / 2 - r) + n.x * r,
        Math.sign(points.getY(i)) * (h / 2 - r) + n.y * r,
        Math.sign(points.getZ(i)) * (d / 2 - r) + n.z * r,
      )
      v.applyQuaternion(this.rotation)
      n.applyQuaternion(this.rotation)
      this.vertex(x + v.x, y + v.y, z + v.z, n.x, n.y, n.z)
    }
    if (source.index) {
      for (const idx of source.index.array) this.indices.push(offset + idx)
    } else {
      for (let i = 0; i < points.count; i++) this.indices.push(offset + i)
    }
  }

  quad(a: XYZ, b: XYZ, c: XYZ, d: XYZ, color: number) {
    const i = this.positions.length / 3
    const u = this.point.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const v = this.normal.set(c[0] - a[0], c[1] - a[1], c[2] - a[2])
    const n = u.cross(v).normalize()
    quiet(this.tint.setHex(color))
    for (const p of [a, b, c, d]) this.vertex(p[0], p[1], p[2], n.x, n.y, n.z)
    this.indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }

  /** A lathed profile. Each point's colour applies to the segment leading into it. */
  turn(x: number, y: number, z: number, profile: Profile[], n: number, axis: Axis = 'y') {
    for (let j = 1; j < profile.length; j++) {
      const [lo, r0] = profile[j - 1]
      const [hi, r1, shade] = profile[j]
      const h = hi - lo, dr = r1 - r0, length = Math.hypot(h, dr)
      if (!(length > 0) || (!r0 && !r1)) continue
      const offset = this.positions.length / 3
      quiet(this.tint.setHex(shade ?? 0xffffff))
      for (let k = 0; k < n; k++) {
        const angle = k * Math.PI * 2 / n
        const s = Math.sin(angle), c = Math.cos(angle)
        const nx = h * s / length, ny = -dr / length, nz = h * c / length
        const add = (u: number, r: number) => {
          if (axis === 'x') this.vertex(x + u, y - r * s, z + r * c, ny, -nx, nz)
          else if (axis === 'z') this.vertex(x + r * s, y - r * c, z + u, nx, -nz, ny)
          else this.vertex(x + r * s, y + u, z + r * c, nx, ny, nz)
        }
        add(lo, r0)
        add(hi, r1)
        const a = offset + k * 2, b = offset + ((k + 1) % n) * 2
        if (r0) this.indices.push(a, b, b + 1)
        if (r1) this.indices.push(a, b + 1, a + 1)
      }
    }
  }

  disc(x: number, y: number, z: number, radius: number, depth: number, color: number, n = 16, axis: Axis = 'y') {
    const h = depth / 2
    this.turn(x, y, z, [[-h, 0], [-h, radius, color], [h, radius, color], [h, 0, color]], n, axis)
  }

  ring(x: number, y: number, z: number, outer: number, inner: number, color: number, n = 32, axis: Axis = 'y') {
    this.turn(x, y, z, [[0, outer], [0, inner, color]], n, axis)
  }

  finish(parent: T.Group, material: T.Material, name: string) {
    const geometry = new T.BufferGeometry()
    geometry.setIndex(this.indices)
    geometry.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('normal', new T.Float32BufferAttribute(this.normals, 3))
    geometry.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    geometry.computeBoundingSphere()
    const mesh = new T.Mesh(geometry, material)
    mesh.name = name
    parent.add(mesh)
    return mesh
  }
}

export function ceramic() {
  return new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.13 })
}

export function stainless() {
  return new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.27, metalness: 0.6 })
}

export function light() {
  return new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
}

export function glazing(opacity: number) {
  const material = new T.MeshStandardMaterial({
    vertexColors: true, roughness: 0.12, metalness: 0.17,
    transparent: true, opacity, depthWrite: false, side: T.DoubleSide,
  })
  material.forceSinglePass = true
  return material
}

export const colors = {
  snow: 0xf4f9f9, white: 0xe0ecf0, shell: 0xc4d6df, rail: 0xafc3ce, chrome: 0xd2e6ef,
  shade: 0x7f97a6, bezel: 0x405763, graphite: 0x213442, black: 0x122331, rubber: 0x172634,
  sea: 0x017e82, mint: 0x49f9d0, aqua: 0x91fff0, amber: 0xffba52, coral: 0xfa6145,
}

/** Printed ID used on both the curved sample label and the receiving display. */
export function identity(batch: Batch, color: number, map: (x: number, y: number) => XYZ) {
  const stroke = (x0: number, y0: number, x1: number, y1: number, width = 0.142) => {
    const d = 0.5 * width / Math.hypot(x1 - x0, y1 - y0)
    const dx = (y1 - y0) * d, dy = (x0 - x1) * d
    // Subdivide long strokes so the ink follows the tube even near its edge.
    const steps = Math.max(1, Math.ceil(Math.abs(x1 - x0) * 12))
    const edge = (i: number, s: number) => map(x0 + (x1 - x0) * (i / steps) + s * dx, y0 + (y1 - y0) * (i / steps) + s * dy)
    for (let i = 0; i < steps; i++) batch.quad(edge(i, 1), edge(i + 1, 1), edge(i + 1, -1), edge(i, -1), color)
  }
  stroke(-1.16, 0, -0.83, 0.94)
  stroke(-0.86, 0.94, -0.53, 0)
  stroke(-0.94, 0.91, -0.75, 0.91)
  stroke(-1.048, 0.295, -0.642, 0.295)
  stroke(-0.278, 0.733, -0.028, 0.928)
  stroke(-0.016, 0.962, -0.016, 0.046)
  stroke(-0.247, 0.072, 0.22, 0.072)
  stroke(0.428, 0.918, 1.129, 0.918)
  stroke(1.077, 0.911, 0.633, 0.026)
}
