import * as T from 'three'

export type V = [number, number, number]
export const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k]
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (v: V) => mul(v, 1 / (Math.hypot(...v) || 1))
export function tint(n: number, k = 1): V {
  return [((n >> 16) * k) / 255, (((n >> 8) & 255) * k) / 255, ((n & 255) * k) / 255]
}

export const SURFACE = {
  stone: 0,
  tile: 1,
  wood: 2,
  zinc: 3,
  glass: 4,
  leaf: 5,
  grass: 6,
  linen: 7,
  window: 8,
  brick: 9,
  terminal: 10,
  canvas: 11,
  enamel: 12,
} as const
export type Kind = (typeof SURFACE)[keyof typeof SURFACE]
const { stone, wood, zinc } = SURFACE

/** One indexed batch per rigid group. Colour is the material in daylight,
 * before the storm lighting, window spill, weathering and aerial perspective. */
export class Batch {
  private pos: number[] = []
  private norm: number[] = []
  private col: number[] = []
  private uv: number[] = []
  private idx: number[] = []
  vertex(p: V, n: V, c: V, kind: Kind, u = 0, v = 0) {
    const i = this.pos.length / 3
    this.pos.push(...p)
    this.norm.push(...n)
    this.col.push(...c, kind)
    this.uv.push(u, v)
    return i
  }
  tri(a: number, b: number, c: number) {
    this.idx.push(a, b, c)
  }
  quad(a: number, b: number, c: number, d: number) {
    this.idx.push(a, b, d, b, c, d)
  }
  plane(a: V, b: V, c: V, d: V, color: V, kind: Kind = stone, normal?: V) {
    const n = normal ?? unit(cross(add(b, mul(a, -1)), add(d, mul(a, -1))))
    const i = this.vertex(a, n, color, kind)
    this.vertex(b, n, color, kind, 1, 0)
    this.vertex(c, n, color, kind, 1, 1)
    this.vertex(d, n, color, kind, 0, 1)
    this.quad(i, i + 1, i + 2, i + 3)
  }
  box(p: V, size: V, color: V, kind: Kind = stone, closed = true) {
    const [x, y, z] = p,
      [u, v, w] = mul(size, 0.5)
    const a = x - u,
      b = x + u,
      d = y - v,
      t = y + v,
      f = z + w,
      r = z - w
    this.plane([a, d, f], [b, d, f], [b, t, f], [a, t, f], color, kind)
    this.plane([b, d, r], [a, d, r], [a, t, r], [b, t, r], color, kind)
    this.plane([b, d, f], [b, d, r], [b, t, r], [b, t, f], color, kind)
    this.plane([a, d, r], [a, d, f], [a, t, f], [a, t, r], color, kind)
    this.plane([a, t, f], [b, t, f], [b, t, r], [a, t, r], color, kind)
    if (closed) this.plane([a, d, r], [b, d, r], [b, d, f], [a, d, f], color, kind)
  }
  /** Tapered, with shared normals. */
  pole(p: V, q: V, r: number, t: number, color: V, kind: Kind = wood, sides = 5) {
    const axis = unit(add(q, mul(p, -1)))
    const v = unit(cross(axis, Math.abs(axis[2]) < 0.96 ? [0, 0, 1] : [1, 0, 0]))
    const w = cross(v, axis)
    const base = this.pos.length / 3
    for (let i = 0; i < sides; i++) {
      const a = (2 * Math.PI * i) / sides,
        n = add(mul(v, Math.cos(a)), mul(w, Math.sin(a)))
      const j = this.vertex(add(p, mul(n, r)), n, color, kind)
      this.vertex(add(q, mul(n, t)), n, color, kind, 0, 1)
      const k = i + 1 === sides ? base : j + 2
      this.quad(j, j + 1, k + 1, k)
    }
  }
  cable(p: V, q: V, sag: number, r: number, color: V, segments = 12) {
    let a = p
    for (let i = 1; i <= segments; i++) {
      const f = i / segments
      const b = add(add(mul(p, 1 - f), mul(q, f)), [0, -4 * f * (1 - f) * sag, 0])
      this.pole(a, b, r, r, color, zinc, 3)
      a = b
    }
  }
  /** Turn a section in (height,radius) around the vertical axis. */
  lathe(x: number, z: number, profile: [number, number][], color: V, kind: Kind = stone, segments = 36) {
    for (let j = 1; j < profile.length; j++) {
      const [a, r] = profile[j - 1],
        [b, t] = profile[j]
      for (let i = 0; i <= segments; i++) {
        const h = (2 * Math.PI * i) / segments,
          s = Math.sin(h),
          c = Math.cos(h)
        const n = unit([s * (b - a), r - t, c * (b - a)])
        const k = this.vertex([x + r * s, a, z + r * c], n, color, kind, i / segments, a)
        this.vertex([x + t * s, b, z + t * c], n, color, kind, i / segments, b)
        if (i) this.quad(k - 2, k, k + 1, k - 1)
      }
    }
  }
  geometry() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(this.norm, 3))
    g.setAttribute('pigment', new T.Float32BufferAttribute(this.col, 4))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    g.setIndex(this.idx)
    return g
  }
}
