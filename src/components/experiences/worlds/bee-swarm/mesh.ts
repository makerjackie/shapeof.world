import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three'
import { clamp, mix, PI } from './model'

export type XYZ = [number, number, number]
export type Pigment = [number, number, number]
export const vec = (...p: XYZ) => new Vector3(...p)
export const tone = (a: number, b = a, f = 0, scale = 1): Pigment => {
  const channel = (shift: number) => mix((a >> shift) & 255, (b >> shift) & 255, clamp(f)) * scale / 255
  return [channel(16), channel(8), channel(0)]
}
export const enum Surface { Shell, Eye, Hair, Leg, Thorax, Glass, Vein, Wing, Down }
export type Sample = (u: number, v: number) => Vector3

/** One indexed mesh for all the opaque parts, a second for the two pairs of wings.
 * Positions are millimetres. Each joint keeps its own vertex weights for walking. */
export class Skin {
  private coordinates: number[] = []
  private normals: number[] = []
  private finish: number[] = []
  private pigment: number[] = []
  private indices: number[] = []

  vertex(p: Vector3, n: Vector3, c: Pigment, kind: Surface, joint = 0, u = 0, v = 0) {
    const index = this.coordinates.length / 3
    this.coordinates.push(p.x, p.y, p.z)
    this.normals.push(n.x, n.y, n.z)
    this.pigment.push(...c)
    this.finish.push(u, v, kind, joint)
    return index
  }
  grid(cols: number, rows: number, sample: Sample, color: (u: number, v: number) => Pigment, kind: Surface, joint = 0) {
    const start = this.coordinates.length / 3
    const p: Vector3[] = []
    for (let y = 0; y <= rows; y++) for (let x = 0; x <= cols; x++) p.push(sample(x / cols, y / rows))
    for (let y = 0; y <= rows; y++) for (let x = 0; x <= cols; x++) {
      const i = y * (cols + 1) + x, a = i + start, u = x / cols, v = y / rows
      const dy = p[y < rows ? i + cols + 1 : i].clone().sub(p[y ? i - cols - 1 : i])
      const dx = p[x < cols ? i + 1 : i].clone().sub(p[x ? i - 1 : i])
      this.vertex(p[i], dy.cross(dx).normalize(), color(u, v), kind, joint, u, v)
      if (x < cols && y < rows) this.indices.push(a, a + cols + 1, a + 1, a + 1, a + cols + 1, a + cols + 2)
    }
  }

  /** Tapered chitin along a joint, flagellum or claw. The frame is transported
   * along the spine to keep the narrow faces of each flattened leg in register. */
  tube(path: [number, number, number, number][], color: number, joint: number, sides: number, flat = 1, kind = Surface.Leg) {
    const points = path.map(([x, y, z]) => vec(x, y, z))
    let across = vec(0, 0, 1)
    for (const [i, p] of points.entries()) {
      const axis = points[Math.min(i + 1, points.length - 1)].clone().sub(points[Math.max(0, i - 1)]).normalize()
      if (Math.abs(axis.dot(across)) > .97) across = Math.abs(axis.y) > .9 ? vec(1, 0, 0) : vec(0, 1, 0)
      const b = axis.clone().cross(across).normalize()
      across = b.clone().cross(axis)
      const colorAt = tone(color, 0, i === 0 ? .42 : i === path.length - 1 ? .22 : 0)
      for (let j = 0; j < sides; j++) {
        const angle = j * PI * 2 / sides, c = Math.cos(angle), s = Math.sin(angle)
        const direction = across.clone().multiplyScalar(c * flat).addScaledVector(b, s)
        const n = across.clone().multiplyScalar(c / flat).addScaledVector(b, s).normalize()
        const a = this.vertex(direction.multiplyScalar(path[i][3]).add(p), n, colorAt, kind, joint)
        if (i > 0) {
          const f = j + 1 < sides ? a + 1 : a + 1 - sides
          this.indices.push(a - sides, f - sides, a, f - sides, f, a)
        }
      }
    }
  }

  /** A taper with a bend towards the tip, rooted just below the cuticle. */
  seta(p: Vector3, n: Vector3, dir: Vector3, width: number, c: Pigment, joint: number, curved: boolean, pale = false) {
    const side = vec(dir.y, -dir.x, 0).normalize().multiplyScalar(width)
    const q = p.clone().add(dir), kind = pale ? Surface.Down : Surface.Hair
    const a = this.vertex(p.clone().sub(side), n, c, kind, joint, 0)
    this.vertex(p.clone().add(side), n, c, kind, joint, 0)
    if (curved) {
      const bend = p.clone().lerp(q, .43).addScaledVector(n, dir.length() * .11)
      side.multiplyScalar(.62)
      this.vertex(bend.clone().sub(side), n, c, kind, joint, .48)
      this.vertex(bend.add(side), n, c, kind, joint, .48)
      this.vertex(q, n, c, kind, joint, 1)
      this.indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2, a + 2, a + 3, a + 4)
    } else {
      this.vertex(q, n, c, kind, joint, 1)
      this.indices.push(a, a + 1, a + 2)
    }
  }

  mesh() {
    const geo = new BufferGeometry()
    geo.setAttribute('position', new Float32BufferAttribute(this.coordinates, 3))
    geo.setAttribute('normal', new Float32BufferAttribute(this.normals, 3))
    geo.setAttribute('tint', new Float32BufferAttribute(this.pigment, 3))
    geo.setAttribute('finish', new Float32BufferAttribute(this.finish, 4))
    geo.setIndex(this.indices)
    return geo
  }
}

export function oval(x: number, y: number, z: number, rx: number, ry: number, rz: number, tilt = 0): Sample {
  return (u, v) => {
    const a = (u - .5) * 2 * PI, b = mix(.005, PI - .005, v)
    const px = Math.sin(a) * Math.sin(b) * rx, py = Math.cos(b) * ry
    return vec(x + px * Math.cos(tilt) + py * Math.sin(tilt), y + py * Math.cos(tilt) - px * Math.sin(tilt), z + Math.cos(a) * Math.sin(b) * rz)
  }
}

export function useNormal(sample: Sample, u: number, v: number) {
  return sample(u, v + .001).sub(sample(u, v - .001)).cross(sample(u + .001, v).sub(sample(u - .001, v))).normalize()
}
