import * as T from 'three'
import { SPRING_TURNS } from './model'

/** Inside of the barrel, arbor to wall, and the room one coil takes. */
const R0 = .76, R1 = 4.56, PITCH = .2, HALF = .062, LOW = .68, HIGH = 1.2, STEPS = 1500
/** The coils fill half the barrel: that gives the most turns between slack and tight. */
const LENGTH = Math.PI * (R1 * R1 - R0 * R0) / 2 / PITCH, BLEND = 15
const inner = (s: number) => Math.sqrt(R0 * R0 + PITCH * s / Math.PI)
const outer = (s: number) => Math.sqrt(Math.max(0, R1 * R1 - PITCH * (LENGTH - s) / Math.PI))
/** Radius at s when the first `a` millimetres are packed round the arbor and the rest lies against the wall. */
function radius(s: number, a: number) {
  const t = Math.max(0, Math.min(1, (s - a + BLEND) / (2 * BLEND)))
  return inner(s) + (outer(s) - inner(s)) * t * t * (3 - 2 * t)
}
function turns(a: number) {
  let sum = 0; const n = 600
  for (let i = 0; i < n; i++) sum += 1 / radius((i + .5) / n * LENGTH, a)
  return sum * LENGTH / n / (Math.PI * 2)
}
const TABLE = Array.from({ length: 60 }, (_, i) => { const a = i / 59 * LENGTH; return { a, n: turns(a) } })
const SLACK = (TABLE[0].n + TABLE[59].n - SPRING_TURNS) / 2
/** How much is packed on the arbor for a given state of wind, so that full minus empty is exactly the turns of the ratchet. */
export function packed(reserve: number): number {
  const want = SLACK + SPRING_TURNS * reserve
  for (let i = 1; i < TABLE.length; i++) if (TABLE[i].n >= want) { const p = TABLE[i - 1], q = TABLE[i]; return p.a + (q.a - p.a) * (want - p.n) / (q.n - p.n) }
  return LENGTH
}

/** The mainspring, drawn in the barrel's own frame: its outer end is hooked to the wall, its inner end to the arbor. */
export class Mainspring {
  readonly mesh: T.Mesh
  private shown = -1
  private readonly position: T.BufferAttribute
  private readonly normal: T.BufferAttribute
  constructor(material: T.Material) {
    const geometry = new T.BufferGeometry(), index: number[] = []
    this.position = new T.BufferAttribute(new Float32Array((STEPS + 1) * 18), 3).setUsage(T.DynamicDrawUsage)
    this.normal = new T.BufferAttribute(new Float32Array((STEPS + 1) * 18), 3).setUsage(T.DynamicDrawUsage)
    for (let i = 0; i < STEPS; i++) for (let f = 0; f < 3; f++) { const a = i * 6 + f * 2, b = a + 6; index.push(a, b, a + 1, a + 1, b, b + 1) }
    geometry.setAttribute('position', this.position); geometry.setAttribute('normal', this.normal); geometry.setIndex(index)
    this.mesh = new T.Mesh(geometry, material); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true
  }
  set(reserve: number) {
    if (Math.abs(reserve - this.shown) < 2e-4) return
    this.shown = reserve
    const p = this.position.array as Float32Array, n = this.normal.array as Float32Array, a = packed(reserve), ds = LENGTH / STEPS
    let turn = 0
    for (let i = STEPS; i >= 0; i--) {
      const r = radius(i * ds, a), c = Math.cos(turn), s = Math.sin(turn), at = i * 18
      const put = (k: number, d: number, z: number, nr: number, nz: number) => { const o = at + k * 3; p[o] = c * (r + d); p[o + 1] = s * (r + d); p[o + 2] = z; n[o] = c * nr; n[o + 1] = s * nr; n[o + 2] = nz }
      put(0, HALF, LOW, 1, 0); put(1, HALF, HIGH, 1, 0); put(2, HALF, HIGH, 0, 1); put(3, -HALF, HIGH, 0, 1); put(4, -HALF, HIGH, -1, 0); put(5, -HALF, LOW, -1, 0)
      turn -= ds / radius((i - .5) * ds, a)
    }
    this.position.needsUpdate = true; this.normal.needsUpdate = true
  }
  dispose() { this.mesh.geometry.dispose() }
}
