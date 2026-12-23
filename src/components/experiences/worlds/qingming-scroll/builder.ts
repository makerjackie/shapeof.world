import * as T from 'three'

/** What the brush does on a surface; read by the shader in paint.ts. */
export const enum Kind { Plain, Tile, Wood, Plaster, Mat, Lattice, Brick, Sign, Cloth, Glow, Bark, Oilpaper, Ground, Hatch, Skin, /** The painted side of clothes, and faces: both read from a sheet. */ Drawn, Face, Hair, Patch, Gauze, /** Thin silk one can see through. */ Veil, /** One squared trunk, with checks along the grain. */ Timber, /** Thin boards laid close, a dark gap under each. */ Slats }

export const seeded = (seed: number) => () => { seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
const shades = new Map<string, [number, number, number]>()
const rgb = (hex: string): [number, number, number] => {
  let c = shades.get(hex); if (!c) { const v = new T.Color(hex); shades.set(hex, c = [v.r, v.g, v.b]) } return c
}
export type XYZ = readonly [number, number, number]
const v = new T.Vector3(), nm = new T.Matrix3(), a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3()

/** Collects painted shapes into one mesh. */
export class Builder {
  pos: number[] = []; nor: number[] = []; col: number[] = []; kind: number[] = []; idx: number[] = []
  /** Where in `idx` each separate piece begins: a wall, a post, a jar. cells.ts sorts them by size. */
  marks: number[] = []; private inside = 0; private ended = false
  /** Moving limbs: swing, height of the joint, phase, and how much of the figure's own colour to take. */
  limb: number[] = []
  private stack: T.Matrix4[] = []; private at = new T.Matrix4(); private flips = false
  private tone: [number, number, number] = [1, 1, 1]; private what = Kind.Plain; private part = 0; private uv: [number, number] = [0, 0]
  swing: [number, number, number, number] = [0, 0, 0, 0]
  /** `coarse` halves the sides of round things: for figures seen from far away. */
  constructor(private readonly figure = false, private readonly coarse = false) {}
  /** A new outline starts here. */
  ink(color: string, kind: Kind = Kind.Plain, shade = 1): this { const [r, g, bl] = rgb(color); this.tone = [r * shade, g * shade, bl * shade]; this.what = kind; this.part = (this.part + 0.618034) % 1; this.mark(); return this }
  private mark(): void { if (this.marks[this.marks.length - 1] !== this.idx.length) this.marks.push(this.idx.length); this.ended = false }
  private whole(draw: () => void): void { if (!this.inside) this.mark(); this.inside++; draw(); this.inside--; if (!this.inside) this.ended = true }
  place(x: number, y: number, z: number, turn: number, draw: () => void, scale = 1, tip = 0, roll = 0): void {
    this.stack.push(this.at.clone())
    this.at.multiply(new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(tip, turn, roll, 'YXZ')), new T.Vector3(scale, scale, scale)))
    draw(); this.at = this.stack.pop()!
  }
  world(x: number, y: number, z: number): T.Vector3 { return new T.Vector3(x, y, z).applyMatrix4(this.at) }
  heading(turn = 0): number { const e = this.at.elements; return Math.atan2(e[8]!, e[10]!) + turn }
  vertex(p: XYZ, n: XYZ, u = 0, w = 0, shade = 1): number {
    v.set(p[0], p[1], p[2]).applyMatrix4(this.at); this.pos.push(v.x, v.y, v.z)
    v.set(n[0], n[1], n[2]).applyMatrix3(nm.getNormalMatrix(this.at)).normalize(); this.nor.push(v.x, v.y, v.z)
    this.col.push(this.tone[0] * shade, this.tone[1] * shade, this.tone[2] * shade)
    this.kind.push(u + this.uv[0], w + this.uv[1], this.what, this.part)
    if (this.figure) this.limb.push(...this.swing)
    return this.pos.length / 3 - 1
  }
  quad(p: XYZ, q: XYZ, r: XYZ, s: XYZ, uv?: readonly [number, number, number, number], shade: readonly number[] = [1, 1, 1, 1]): void {
    if (this.ended && !this.inside) this.mark()
    a.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]); b.set(s[0] - p[0], s[1] - p[1], s[2] - p[2]); const w = a.length(), h = b.length(); c.crossVectors(a, b).normalize()
    const n: XYZ = [c.x, c.y, c.z], [u0, v0, u1, v1] = uv ?? [0, 0, w, h]
    const i = this.vertex(p, n, u0, v0, shade[0]); this.vertex(q, n, u1, v0, shade[1]); this.vertex(r, n, u1, v1, shade[2]); this.vertex(s, n, u0, v1, shade[3])
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  /** Centre, then size. Leaves out the bottom unless asked. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, base = false): void {
    const X = w / 2, Y = h / 2, Z = d / 2, low = 0.82, p = (i: number, j: number, k: number): XYZ => [x + i * X, y + j * Y, z + k * Z]
    this.whole(() => {
      this.quad(p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1), undefined, [low, low, 1, 1]); this.quad(p(1, -1, -1), p(-1, -1, -1), p(-1, 1, -1), p(1, 1, -1), undefined, [low, low, 1, 1])
      this.quad(p(1, -1, 1), p(1, -1, -1), p(1, 1, -1), p(1, 1, 1), undefined, [low, low, 1, 1]); this.quad(p(-1, -1, -1), p(-1, -1, 1), p(-1, 1, 1), p(-1, 1, -1), undefined, [low, low, 1, 1])
      this.quad(p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1)); if (base) this.quad(p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1), undefined, [0.6, 0.6, 0.6, 0.6])
    })
  }
  /** A squared timber from p to q. */
  beam(p: XYZ, q: XYZ, w: number, h = w): void {
    const from = new T.Vector3(...p), to = new T.Vector3(...q), dir = to.clone().sub(from), len = dir.length(); if (len < 1e-4) return
    dir.divideScalar(len); const up = Math.abs(dir.y) > 0.95 ? new T.Vector3(0, 0, 1) : new T.Vector3(0, 1, 0), side = new T.Vector3().crossVectors(dir, up).normalize(); up.crossVectors(side, dir)
    const o = this.at.clone(); this.at.multiply(new T.Matrix4().makeBasis(dir, up, side).setPosition(from.add(to).multiplyScalar(0.5)))
    const X = len / 2, Y = h / 2, Z = w / 2, c8: XYZ[] = [[-X, -Y, Z], [X, -Y, Z], [X, Y, Z], [-X, Y, Z], [X, -Y, -Z], [-X, -Y, -Z], [-X, Y, -Z], [X, Y, -Z]]
    const f = (i: number, j: number, k: number, l: number) => this.quad(c8[i]!, c8[j]!, c8[k]!, c8[l]!)
    this.whole(() => { f(0, 1, 2, 3); f(4, 5, 6, 7); f(3, 2, 7, 6); f(5, 4, 1, 0); f(1, 4, 7, 2); f(5, 0, 3, 6) }); this.at = o
  }
  /** Rings of points joined into a skin. fn(u, w) with u round and w along, both 0..1. */
  skin(nu: number, nw: number, fn: (u: number, w: number) => XYZ, uv: (u: number, w: number) => readonly [number, number] = (u, w) => [u, w], shade: (u: number, w: number) => number = () => 1, closed = false): void {
    if (this.coarse && closed) nu = Math.max(4, Math.round(nu * 0.52))
    const P: XYZ[] = [], at = (i: number, j: number) => P[Math.min(nw, Math.max(0, j)) * (nu + 1) + (closed ? (i + nu) % nu : Math.min(nu, Math.max(0, i)))]!, start = this.pos.length / 3
    for (let j = 0; j <= nw; j++) for (let i = 0; i <= nu; i++) P.push(fn(i / nu, j / nw))
    for (let j = 0; j <= nw; j++) for (let i = 0; i <= nu; i++) {
      const l = at(i - 1, j), r = at(i + 1, j), d = at(i, j - 1), t = at(i, j + 1)
      a.set(r[0] - l[0], r[1] - l[1], r[2] - l[2]); b.set(t[0] - d[0], t[1] - d[1], t[2] - d[2]); c.crossVectors(a, b); if (c.lengthSq() < 1e-14) c.set(0, 1, 0); c.normalize()
      this.vertex(P[j * (nu + 1) + i]!, [c.x, c.y, c.z], ...uv(i / nu, j / nw), shade(i / nu, j / nw))
    }
    this.whole(() => { for (let j = 0; j < nw; j++) for (let i = 0; i < nu; i++) { const k = start + j * (nu + 1) + i; this.idx.push(k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1) } })
  }
  /** A round stick through points, thinning from r0 to r1. */
  tube(path: readonly XYZ[], r0: number, r1 = r0, sides = 6): void {
    const n = path.length - 1, pts = path.map(p => new T.Vector3(...p)), frames = pts.map((_, i) => {
      const d = pts[Math.min(n, i + 1)]!.clone().sub(pts[Math.max(0, i - 1)]!).normalize(), x = new T.Vector3().crossVectors(Math.abs(d.y) > 0.92 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 1, 0), d).normalize()
      return { x, y: new T.Vector3().crossVectors(d, x) }
    })
    let run = 0; const along = pts.map((p, i) => i ? run += p.distanceTo(pts[i - 1]!) : 0)
    this.skin(sides, n, (u, w) => { const i = Math.round(w * n), r = r0 + (r1 - r0) * w, t = u * Math.PI * 2, f = frames[i]!, p = pts[i]!, cx = Math.cos(t) * r, sy = Math.sin(t) * r; return [p.x + f.x.x * cx + f.y.x * sy, p.y + f.x.y * cx + f.y.y * sy, p.z + f.x.z * cx + f.y.z * sy] }, (u, w) => [u * r0 * 6.28, along[Math.round(w * n)]!], undefined, true)
  }
  /** Stacked ovals: [height, radius x, radius z, shift x, shift z]. */
  loft(rings: readonly (readonly [number, number, number, number?, number?])[], sides = 8, close = false): void {
    const n = rings.length - 1; const lid = this.coarse ? Math.max(4, Math.round(sides * 0.52)) : sides
    this.skin(sides, n, (u, w) => { const r = rings[Math.round(w * n)]!, t = -u * Math.PI * 2; return [Math.cos(t) * r[1] + (r[3] ?? 0), r[0], Math.sin(t) * r[2] + (r[4] ?? 0)] }, (u, w) => [u, w], undefined, true)
    if (close) { const r = rings[n]!, i = this.vertex([r[3] ?? 0, r[0], r[4] ?? 0], [0, 1, 0]); let first = -1; for (let k = 0; k <= lid; k++) { const t = -k / lid * Math.PI * 2, j = this.vertex([Math.cos(t) * r[1] + (r[3] ?? 0), r[0], Math.sin(t) * r[2] + (r[4] ?? 0)], [0, 1, 0], Math.cos(t), Math.sin(t)); if (first >= 0) this.idx.push(i, first, j); first = j } }
  }
  cone(x: number, y: number, z: number, r: number, h: number, sides = 14, droop = 0): void {
    this.skin(sides, 2, (u, w) => { const t = -u * Math.PI * 2, k = 1 - w; return [x + Math.cos(t) * r * k, y + h * (w + droop * w * (1 - w)), z + Math.sin(t) * r * k] }, (u, w) => [u * sides, w], undefined, true)
  }
  /** A flat picture from the sign sheet, seen from both sides. */
  sign(x: number, y: number, z: number, w: number, h: number, cell: readonly [number, number, number, number], turn = 0, both = true): void {
    this.place(x, y, z, turn, () => { this.quad([-w / 2, -h / 2, 0.02], [w / 2, -h / 2, 0.02], [w / 2, h / 2, 0.02], [-w / 2, h / 2, 0.02], cell); if (both) this.quad([w / 2, -h / 2, -0.02], [-w / 2, -h / 2, -0.02], [-w / 2, h / 2, -0.02], [w / 2, h / 2, -0.02], cell) })
  }
  get size(): number { return this.idx.length / 3 }
  geometry(): T.BufferGeometry {
    const g = new T.BufferGeometry(), n = this.pos.length / 3
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(this.pos), 3)); g.setAttribute('normal', new T.BufferAttribute(new Int8Array(this.nor.map(x => Math.round(x * 127))), 3, true))
    g.setAttribute('color', new T.BufferAttribute(new Uint8Array(this.col.map(x => Math.round(Math.min(1, Math.sqrt(x)) * 255))), 3, true)); g.setAttribute('aKind', new T.BufferAttribute(new Float32Array(this.kind), 4))
    if (this.figure) g.setAttribute('aLimb', new T.BufferAttribute(new Float32Array(this.limb), 4))
    g.setIndex(new T.BufferAttribute(n > 65535 ? new Uint32Array(this.idx) : new Uint16Array(this.idx), 1)); g.computeBoundingSphere(); return g
  }
}
