import * as T from 'three'

export type Point = [number, number, number]
export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
export const TAU = Math.PI * 2
export function seed(start: number) {
  return () => {
    start = (Math.imul(1664525, start) + 1013904223) >>> 0
    return start / 0x100000000
  }
}

/** Finishes share a shader, so a painted part and its fixings can share a draw call. */
export const finish = (rgb: number, rough = 0.5, metal = 0, texture = 0) => {
  const c = new T.Color(rgb)
  return { r: c.r, g: c.g, b: c.b, rough, metal, texture }
}
export type Finish = ReturnType<typeof finish>
export const steel = finish(0x9a9fa3, 0.29, 0.88, 3),
  iron = finish(0x44444a, 0.48, 0.54, 3)
export const nickel = finish(0xe6e6df, 0.17, 0.94, 3),
  brass = finish(0xffbd55, 0.24, 0.87, 3)
export const ivory = finish(0xfff2d4, 0.36, 0.08),
  cream = finish(0xffe0a5, 0.3, 0.25)
export const enamel = finish(0xff4230, 0.25, 0.16, 6),
  oxblood = finish(0x80201d, 0.43, 0.19)
export const pine = finish(0xd3a67a, 0.73, 0, 1),
  white = finish(0xf5e6ce, 0.56, 0, 1)
export const gold = finish(0xffb725, 0.187, 0.118, 10),
  bulb = finish(0xffd47e, 0.3, 0, 5)

const axis = (a: Point, b: Point) =>
  V(...b)
    .sub(V(...a))
    .normalize()

/** Indexed sweeps. A ring may be a circle, a rounded rectangle or an arbitrary car section. */
export class Batch {
  private pos: number[] = []
  private color: number[] = []
  private grain: number[] = []
  private surface: number[] = []
  private index: number[] = []
  get length() {
    return this.pos.length / 3
  }
  point(p: Point, f: Finish, ao = 1, uv?: Point) {
    this.pos.push(...p)
    if (f.texture === 11) this.grain.push(p[0], p[2], p[1])
    else if (uv) this.grain.push(...uv)
    else this.grain.push(p[0] + 0.34 * p[2], p[1] + 1.04 * p[2], 0)
    this.color.push(f.r * ao, f.g * ao, f.b * ao)
    this.surface.push(f.rough, f.metal, f.texture)
  }
  tri(a: number, b: number, c: number) {
    this.index.push(a, b, c)
  }
  quad(a: number, b: number, c: number, d: number) {
    this.index.push(a, b, d, b, c, d)
  }
  /** Connect two equal-length rows already in the buffer. */
  join(a: number, b: number, n: number, wrap = true) {
    for (let i = 0; i < (wrap ? n : n - 1); i++) {
      const j = (i + 1) % n
      this.quad(a + i, a + j, b + j, b + i)
    }
  }
  grid(rows: number, cols: number, make: (i: number, j: number) => void, wrap = true) {
    const first = this.length
    for (let i = 0; i < rows; i++) {
      const k = first + i * cols
      for (let j = 0; j < cols; j++) make(i, j)
      if (i) this.join(k - cols, k, cols, wrap)
    }
  }
  /** Spin an axial (distance, radius) cross-section, including rounded rim and hub. */
  lathe(origin: Point, direction: Point, profile: Point[] | [number, number][], f: Finish, n = 16) {
    const z = V(...direction).normalize()
    const x = z
      .clone()
      .cross(Math.abs(z.y) < 0.95 ? V(0, 1) : V(0, 0, 1))
      .normalize()
    const y = z.clone().cross(x)
    this.grid(profile.length, n, (i, j) => {
      const [d, r, shade] = profile[i],
        t = (TAU * j) / n
      const a = r * Math.cos(t),
        b = r * Math.sin(t)
      this.point(
        [origin[0] + d * z.x + a * x.x + b * y.x, origin[1] + d * z.y + a * x.y + b * y.y, origin[2] + d * z.z + a * x.z + b * y.z],
        f,
        shade,
      )
    })
  }
  rod(a: Point, b: Point, r: number, f: Finish, n = 8, cap = false) {
    const z = axis(a, b),
      d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    if (!d) return
    this.lathe(
      a,
      z.toArray(),
      cap
        ? [
            [0, 0],
            [0, r * 0.92],
            [r * 0.08, r],
            [d - r * 0.08, r],
            [d, r * 0.92],
            [d, 0],
          ]
        : [
            [0, r],
            [d, r],
          ],
      f,
      n,
    )
  }
  /** Parallel-transported tube. Keeping the cross section continuous prevents creases on bends. */
  tube(pts: Point[], r: number, f: Finish, n = 8, closed = false) {
    const first = this.length
    let normal = V(0, 0, 1)
    for (let i = 0; i < pts.length; i++) {
      const z = axis(pts[i - 1] ?? (closed ? pts[pts.length - 1] : pts[0]), pts[i + 1] ?? (closed ? pts[0] : pts[i]))
      if (Math.abs(z.dot(normal)) > 0.995) normal = V(0, 1)
      const x = normal.clone().cross(z).normalize()
      normal = z.clone().cross(x)
      const p = pts[i]
      for (let j = 0; j < n; j++) {
        const t = (TAU * j) / n,
          u = Math.cos(t) * r,
          v = Math.sin(t) * r
        this.point([p[0] + x.x * u + normal.x * v, p[1] + x.y * u + normal.y * v, p[2] + x.z * u + normal.z * v], f)
      }
      if (i) this.join(first + (i - 1) * n, first + i * n, n)
    }
    if (closed) this.join(first + (pts.length - 1) * n, first, n)
  }
  /** Timber, girders and boards. Per-face vertices keep the broad faces planar. */
  beam(a: Point, b: Point, width: number, depth: number, f: Finish, bevel = 0, up?: Point) {
    const z = axis(a, b),
      x = V(...(up ?? ((Math.abs(z.z) > 0.99 ? [0, 1, 0] : [0, 0, 1]) as Point)))
        .cross(z)
        .normalize()
    const y = z.clone().cross(x)
    const w = width / 2,
      h = depth / 2,
      r = Math.min(w * 0.85, h * 0.85, bevel)
    const corners = r
      ? [
          [w - r, h],
          [-w + r, h],
          [-w, h - r],
          [-w, -h + r],
          [-w + r, -h],
          [w - r, -h],
          [w, -h + r],
          [w, h - r],
        ]
      : [
          [w, h],
          [-w, h],
          [-w, -h],
          [w, -h],
        ]
    function vertex(o: Point, i: number): Point {
      const [p, q] = corners[i]
      return [o[0] + x.x * p + y.x * q, o[1] + x.y * p + y.y * q, o[2] + x.z * p + y.z * q]
    }
    const n = corners.length
    const length = V(...b).distanceTo(V(...a))
    const wood = f.texture === 1
    let perimeter = 0
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n,
        k = this.length
      const next = perimeter + Math.hypot(corners[i][0] - corners[j][0], corners[i][1] - corners[j][1])
      const grainAt = (along: number, across: number): Point | undefined =>
        wood ? [along, across + 0.36 * a[0] + 0.61 * a[1], length] : undefined
      this.point(vertex(a, i), f, 1, grainAt(0, perimeter))
      this.point(vertex(a, j), f, 1, grainAt(0, next))
      this.point(vertex(b, j), f, 1, grainAt(length, next))
      this.point(vertex(b, i), f, 1, grainAt(length, perimeter))
      perimeter = next
      this.quad(k, k + 1, k + 2, k + 3)
    }
    for (const o of [a, b]) {
      const k = this.length
      const end = wood ? { ...f, texture: 7 } : f
      for (let i = 0; i < n; i++) this.point(vertex(o, i), end, 0.88, wood ? [corners[i][0], corners[i][1], 0] : undefined)
      for (let j = 1; j < n - 1; j++) this.tri(k, k + j, k + j + 1)
    }
  }
  box([x, y, z]: Point, [w, h, d]: Point, f: Finish, bevel = 0) {
    this.beam([x - w / 2, y, z], [x + w / 2, y, z], h, d, f, bevel)
  }
  ball([x, y, z]: Point, [a, b, c]: Point, f: Finish, n = 12, h = 7) {
    this.grid(h + 1, n, (i, j) => {
      const t = (TAU * j) / n,
        p = Math.PI * (i / h - 0.5)
      this.point([x + a * Math.cos(p) * Math.cos(t), y + b * Math.sin(p), z + c * Math.cos(p) * Math.sin(t)], f)
    })
  }
  build() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('pattern', new T.Float32BufferAttribute(this.grain, 3))
    g.setAttribute('albedo', new T.Float32BufferAttribute(this.color, 3))
    g.setAttribute('surface', new T.Float32BufferAttribute(this.surface, 3))
    g.setIndex(this.index)
    g.computeVertexNormals()
    g.computeBoundingSphere()
    return g
  }
}

export function discard(root: T.Object3D) {
  const used = new Set<T.BufferGeometry>()
  root.traverse((child) => {
    if (child instanceof T.Mesh || child instanceof T.Points) used.add(child.geometry)
    if (child instanceof T.InstancedMesh) child.dispose()
  })
  for (const g of used) g.dispose()
}

export function mixColor(a: Finish, b: Finish, t: number): Finish {
  return { ...a, r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t }
}
