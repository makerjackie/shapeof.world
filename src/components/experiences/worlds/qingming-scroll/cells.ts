import * as T from 'three'
import { Kind, type Builder } from './builder'

/** Sizes, in metres, below which pieces can be left out; closer together where most of the small things are. */
const STEPS = [0.05, 0.08, 0.12, 0.17, 0.24, 0.34, 0.48, 0.7, 1]
export type Part = { from: number; to: number; size: number; z: number; /** Cut out along a painted edge: signs and thin silk. */ holed: boolean }

const holed = (b: Builder, v: number) => { const k = b.kind[v * 4 + 2]; return k === Kind.Sign || k === Kind.Veil }
/** Does anything here need the paint that can leave holes? The other one is quicker: what lies behind it is never painted. */
export const hasHoles = (b: Builder) => { for (let v = 0; v < b.kind.length / 4; v++) if (holed(b, v)) return true; return false }
/** The pieces of a builder with their place and size. A long thin stick counts for less than its length. */
export function parts(b: Builder): Part[] {
  const out: Part[] = [], at = b.marks[0] === 0 ? b.marks : [0, ...b.marks]
  for (let k = 0; k < at.length; k++) {
    const from = at[k]!, to = at[k + 1] ?? b.idx.length; if (to <= from) continue
    let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9
    for (let i = from; i < to; i++) { const v = b.idx[i]! * 3, x = b.pos[v]!, y = b.pos[v + 1]!, z = b.pos[v + 2]!; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z }
    const w = x1 - x0, h = y1 - y0, d = z1 - z0; out.push({ from, to, size: Math.sqrt(Math.max(w * h, w * d, h * d)), z: (z0 + z1) / 2, holed: holed(b, b.idx[from]!) })
  }
  return out
}
/** One square of the town as one mesh, biggest pieces first, so that drawing can stop where they become too small to see. */
export class Cell {
  readonly mesh: T.Mesh; /** How much of the index is drawn: everything, then down to each of STEPS. */ readonly ends: readonly number[]; private box: T.Box3; private shade = Infinity; private seen: number
  constructor(b: Builder, list: Part[], material: T.Material, cast = true) {
    list.sort((p, q) => q.size - p.size); const n = list.reduce((s, p) => s + p.to - p.from, 0), order: number[] = [], to = new Map<number, number>(), index = new Uint32Array(n); let i = 0
    for (const p of list) for (let k = p.from; k < p.to; k++) { const v = b.idx[k]!; let at = to.get(v); if (at === undefined) { to.set(v, at = order.length); order.push(v) } index[i++] = at }
    this.ends = [n, ...STEPS.map(s => { let e = 0; for (const p of list) if (p.size >= s) e += p.to - p.from; else break; return e })]
    const m = order.length, pos = new Float32Array(m * 3), nor = new Int8Array(m * 3), col = new Uint8Array(m * 3), kind = new Float32Array(m * 4)
    order.forEach((v, j) => { for (let c = 0; c < 3; c++) { pos[j * 3 + c] = b.pos[v * 3 + c]!; nor[j * 3 + c] = Math.round(b.nor[v * 3 + c]! * 127); col[j * 3 + c] = Math.round(Math.min(1, Math.sqrt(b.col[v * 3 + c]!)) * 255) } for (let c = 0; c < 4; c++) kind[j * 4 + c] = b.kind[v * 4 + c]! })
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3, true)); g.setAttribute('color', new T.BufferAttribute(col, 3, true)); g.setAttribute('aKind', new T.BufferAttribute(kind, 4))
    g.setIndex(new T.BufferAttribute(m > 65535 ? index : new Uint16Array(index), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); this.box = g.boundingBox!; this.seen = n
    this.mesh = new T.Mesh(g, material); this.mesh.castShadow = cast; this.mesh.receiveShadow = true
    this.mesh.onBeforeShadow = () => { g.setDrawRange(0, this.shade) }; this.mesh.onAfterShadow = () => { g.setDrawRange(0, this.seen) }
  }
  private upTo(least: number): number { let k = 0; while (k < STEPS.length && STEPS[k]! <= least) k++; return this.ends[k]! }
  /** Before a picture is taken from `eye`: `per` is how much of a metre goes unseen at a metre's distance, more of it where the mist lies thicker, `shadow` how much goes unseen in the shadows. */
  look(eye: T.Vector3, per: number, reach: number, shadow: number): void { const d = this.box.distanceToPoint(eye); this.mesh.visible = d < reach; this.shade = this.upTo(shadow); this.seen = this.upTo(d * per * (1 + (d / 200) ** 2)); this.mesh.geometry.setDrawRange(0, this.seen) }
}
/** Cuts a strip of town across at the given places; what has holes in it goes into a mesh of its own. */
export function cut(b: Builder, across: readonly number[], material: T.Material, open: T.Material, cast = true): Cell[] {
  const rows: Part[][] = [...across, 0].map(() => []), cutout: Part[][] = rows.map(() => []); for (const p of parts(b)) (p.holed ? cutout : rows)[across.filter(z => p.z > z).length]!.push(p)
  return [...rows.map(r => [r, material] as const), ...cutout.map(r => [r, open] as const)].filter(([r]) => r.length).map(([r, m]) => new Cell(b, r, m, cast))
}
