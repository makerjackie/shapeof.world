/**
 * The drawing machine: every circle is a brass wheel that turns at one steady speed, and the next wheel is pinned to
 * its edge. The largest hangs from an arm on a rail, the smallest carries the pen. Wheels come in a few patterns and
 * are drawn many at a time.
 */
import * as T from 'three'
import { shade } from './light'
import { flatten, metal, soften, type Metal } from './metal'
import { Fill, target } from './stage'

const TAU = Math.PI * 2
/** The pen stands this high; the smallest wheel sits on top of it. */
export const PEN = 0.13
type Pattern = { teeth: number; outer: number; rim: number; spokes: number; hub: number; width: number; over: number }
/** From large to small; `over` is the smallest radius the pattern is used for. */
const PATTERNS: Pattern[] = [
  { teeth: 168, outer: 1.042, rim: 0.945, spokes: 5, hub: 0.08, width: 0.0125, over: 0.3 },
  { teeth: 96, outer: 1.09, rim: 0.88, spokes: 5, hub: 0.12, width: 0.024, over: 0.13 },
  { teeth: 60, outer: 1.14, rim: 0.82, spokes: 4, hub: 0.18, width: 0.04, over: 0.05 },
  { teeth: 36, outer: 1.22, rim: 0.74, spokes: 3, hub: 0.26, width: 0.07, over: 0.018 },
  { teeth: 0, outer: 1.3, rim: 0, spokes: 0, hub: 0, width: 0, over: 0 },
]
const arc = (r: number, a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => new T.Vector2(r * Math.cos(a + ((b - a) * i) / n), r * Math.sin(a + ((b - a) * i) / n)))
/** A flat piece with bevelled edges, 1 high. */
function plate(shape: T.Shape, bevel: number) { const g = new T.ExtrudeGeometry(shape, { depth: 0.56, bevelEnabled: true, bevelThickness: 0.22, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, steps: 1, curveSegments: 20 }); g.translate(0, 0, 0.22); return g }
function wheel(p: Pattern) {
  const edge: T.Vector2[] = []
  if (p.teeth) for (let i = 0; i < p.teeth; i++) { const a = (i / p.teeth) * TAU, s = TAU / p.teeth, root = p.outer - 1.9 * (p.outer - 1) * 0.36, tip = p.outer; for (const [d, r] of [[-0.29, root], [-0.15, tip], [0.15, tip], [0.29, root]]) edge.push(new T.Vector2(r * Math.cos(a + d * s), r * Math.sin(a + d * s))) }
  else edge.push(...arc(p.outer, 0, TAU, 20).slice(0, -1))
  const shape = new T.Shape(edge)
  for (let i = 0; i < p.spokes; i++) {
    const a = (i / p.spokes) * TAU, b = ((i + 1) / p.spokes) * TAU, o = (p.width * 0.75) / p.rim, h = Math.asin(Math.min(0.8, (p.width * 1.5) / p.hub))
    shape.holes.push(new T.Path([...arc(p.rim, a + o * 2.6, b - o * 2.6, 14), ...arc(p.rim * 0.955, b - o * 1.15, b - o * 1.1, 1), ...arc(p.hub, b - h, a + h, 5), ...arc(p.rim * 0.955, a + o * 1.1, a + o * 1.15, 1)]))
  }
  return plate(shape, p.teeth ? 0.0105 * (1.04 / (p.rim || 1)) : 0.12)
}
/** The blued hand from the middle of a wheel to its pin, 1 long. */
function hand(fine: boolean) {
  if (!fine) { const s = new T.Shape([[-0.12, -0.06], [0.2, -0.075], [1, -0.045], [1.05, 0], [1, 0.045], [0.2, 0.075], [-0.12, 0.06]].map(([x, y]) => new T.Vector2(x, y))); return plate(s, 0.016) }
  const s = new T.Shape(), eye = 0.72, R = 0.062
  s.moveTo(-0.2, 0); s.absarc(-0.2, 0, 0.034, Math.PI, 1.5 * Math.PI, false); s.lineTo(-0.04, -0.013); s.absarc(0, 0, 0.052, -2.6, -0.4, false); s.lineTo(eye - R + 0.004, -0.013); s.absarc(eye, 0, R, Math.PI + 0.2, TAU - 0.17, false); s.lineTo(1 - 0.034, -0.009); s.absarc(1, 0, 0.036, Math.PI + 0.3, 3 * Math.PI - 0.3, false); s.lineTo(eye + R - 0.002, 0.009); s.absarc(eye, 0, R, 0.17, Math.PI - 0.2, false); s.lineTo(0.05, 0.013); s.absarc(0, 0, 0.052, 0.4, 2.6, false); s.lineTo(-0.2, 0.034); s.absarc(-0.2, 0, 0.034, 0.5 * Math.PI, Math.PI, false)
  const hole = new T.Path(); hole.absarc(eye + 0.008, 0, R * 0.64, 0, TAU, true); s.holes.push(hole)
  return plate(s, 0.0055)
}
const turned = (profile: [number, number][], n = 28) => { const g = new T.LatheGeometry(profile.map(([x, y]) => new T.Vector2(x, y)), n); g.rotateX(Math.PI / 2); return g }
/** A button with a rounded edge, radius 1, height 1. */
const button = () => turned([[0, 0], [0.92, 0], [1, 0.12], [1, 0.62], [0.9, 0.86], [0.72, 1], [0, 1]], 24)

class Many {
  readonly mesh: T.InstancedMesh
  private n = 0
  private m = new T.Matrix4()
  constructor(g: T.BufferGeometry, m: Metal, most: number, into: T.Object3D) { this.mesh = new T.InstancedMesh(g, metal(m), most); this.mesh.frustumCulled = false; this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage); into.add(this.mesh) }
  begin() { this.n = 0 }
  put(x: number, y: number, z: number, turn: number, sx: number, sy = sx, sz = sx) { if (this.n >= this.mesh.instanceMatrix.count) return; const c = Math.cos(turn), s = Math.sin(turn); this.m.set(c * sx, -s * sy, 0, x, s * sx, c * sy, 0, y, 0, 0, sz, z, 0, 0, 0, 1); this.mesh.setMatrixAt(this.n++, this.m) }
  end() { this.mesh.count = this.n; this.mesh.visible = this.n > 0; this.mesh.instanceMatrix.needsUpdate = true }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as T.Material).dispose(); this.mesh.dispose() }
}

export type Rig = {
  hub: readonly [number, number]
  wheels: readonly { r: number }[]
  /** Angle of wheel i now, and how much of it is in place, 0 to 1. */
  angle: (i: number) => number
  amount: (i: number) => number
  /** Height of the rail on the sheet, and its ends. */
  rail: number
  /** Only the height counts: a cross bar carries it to a pen that slides on an upright at this x. */
  slide?: { x: number; low: number }
  /** 0 on the sheet, 1 swung away. */
  away: number
}
const thick = (r: number) => Math.max(0.0007, 0.056 * Math.pow(r, 0.8))

export class Machine {
  readonly group = new T.Group()
  private all: Many[] = []
  private wheels = PATTERNS.map((p, i) => this.many(wheel(p), 'brass', i < 3 ? 40 : 300))
  private hands = [this.many(hand(true), 'blue', 40), this.many(hand(false), 'blue', 300)]
  private rubies = this.many(button(), 'ruby', 60)
  private pins = this.many(button(), 'steel', 300)
  private brassPins = this.many(button(), 'polished', 60)
  private pinion = this.many(wheel({ teeth: 18, outer: 1.16, rim: 0.7, spokes: 3, hub: 0.3, width: 0.07, over: 0 }), 'steel', 2)
  private arm = this.many(this.armShape(), 'brass', 2)
  private rods = this.many(turned([[0, 0], [1, 0], [1, 1], [0, 1]], 20).rotateY(Math.PI / 2) as T.LatheGeometry, 'steel', 6)
  private blocks = this.many(plate(new T.Shape([[-1, -0.86], [-0.86, -1], [0.86, -1], [1, -0.86], [1, 0.86], [0.86, 1], [-0.86, 1], [-1, 0.86]].map(([x, y]) => new T.Vector2(x, y))), 0.05), 'polished', 6)
  private nib = this.many(turned([[0, 0], [0.004, 0.002], [0.0062, 0.016], [0.012, 0.034], [0.0125, 0.042]], 20), 'steel', 1)
  private barrel = this.many(turned([[0.0125, 0.042], [0.0165, 0.046], [0.0165, 0.098], [0.0125, 0.102]], 24), 'black', 1)
  private cap = this.many(turned([[0.0125, 0.102], [0.0185, 0.104], [0.0195, 0.108], [0.0195, 0.12], [0.017, 0.126], [0, 0.128]], 24), 'polished', 1)
  private flat = flatten()
  private dark = new T.Scene()
  private raw = target(2048, 1536)
  private half = target(1024, 768)
  private soft = target(1024, 768)
  private blur = new Fill(soften, { uFrom: { value: null }, uStep: { value: new T.Vector2() } })
  /** Where the pen is, and where the first wheel is and how large. */
  readonly pen = new T.Vector2()
  readonly first = { x: 0, y: 0, z: 0, r: 0 }

  private many(g: T.BufferGeometry, m: Metal, most: number) { const o = new Many(g, m, most, this.group); this.all.push(o); return o }
  /** From the hub up to the rail, 1 long, with two slots. */
  private armShape() {
    const s = new T.Shape([[-0.03, -0.045], [0.03, -0.045], [0.036, 0.0], [0.03, 0.1], [0.044, 1], [-0.044, 1], [-0.03, 0.1], [-0.036, 0.0]].map(([x, y]) => new T.Vector2(x, y)))
    for (const [a, b, w] of [[0.16, 0.5, 0.0165], [0.55, 0.92, 0.022]]) s.holes.push(new T.Path([[-w, a], [-w, b], [-w * 0.6, b + 0.012], [w * 0.6, b + 0.012], [w, b], [w, a], [w * 0.6, a - 0.012], [-w * 0.6, a - 0.012]].map(([x, y]) => new T.Vector2(x, y))))
    return plate(s, 0.004)
  }
  update({ hub, wheels, angle, amount, rail, slide, away }: Rig) {
    for (const m of this.all) m.begin()
    const n = wheels.length, X = new Float64Array(n + 1), Y = new Float64Array(n + 1), oy = away * 3.4, oz = away * 0.5; X[0] = hub[0]; Y[0] = hub[1] + oy
    for (let i = 0; i < n; i++) { const r = wheels[i].r * amount(i), a = angle(i); X[i + 1] = X[i] + r * Math.cos(a); Y[i + 1] = Y[i] + r * Math.sin(a) }
    let z = PEN + oz, top = z
    for (let i = n - 1; i >= 0; i--) {
      const w = amount(i); if (w < 0.002) continue
      const r = wheels[i].r * w, th = thick(wheels[i].r) * w, a = angle(i), k = PATTERNS.findIndex(p => wheels[i].r >= p.over); z += th * 0.18
      this.wheels[k].put(X[i], Y[i], z, a, r, r, th); z += th
      if (r > 0.006) this.hands[wheels[i].r > 0.075 ? 0 : 1].put(X[i], Y[i], z, a, r, r, th * 0.42)
      const next = i + 1 < n ? wheels[i + 1].r * amount(i + 1) : 0.012, j = Math.min(0.0135, Math.max(0.0022, next * 0.17), wheels[i].r * 0.3) * w
      if (r > 0.012) { if (j > 0.0046) { this.rubies.put(X[i + 1], Y[i + 1], z, 0, j * 1.45, j * 1.45, j * 0.75); this.pins.put(X[i + 1], Y[i + 1], z + j * 0.4, 0, j * 0.72, j * 0.72, j * 0.8) } else this.pins.put(X[i + 1], Y[i + 1], z, 0, j, j, j) }
      z += th * 0.42; top = z
    }
    const pen = slide ? [slide.x, Y[n]] : [X[n], Y[n]]; this.pen.set(pen[0], pen[1])
    for (const m of [this.nib, this.barrel, this.cap]) m.put(pen[0], pen[1], oz, 0, 1)
    // The arm, its bearing, and the small wheel that drives the first one: their teeth really meet.
    const big = wheels[0], w0 = big ? amount(0) : 0, r0 = big ? big.r : 0, kind = PATTERNS[Math.max(0, PATTERNS.findIndex(p => r0 >= p.over))]; Object.assign(this.first, { x: X[0], y: Y[0], z: top, r: r0 })
    const az = top + 0.012, long = rail + oy - Y[0]; this.arm.put(X[0], Y[0], az, 0, 1, long, 0.016)
    this.brassPins.put(X[0], Y[0], az + 0.012, 0, 0.03, 0.03, 0.012); this.rubies.put(X[0], Y[0], az + 0.022, 0, 0.0185, 0.0185, 0.008); this.pins.put(X[0], Y[0], az + 0.028, 0, 0.009, 0.009, 0.008); this.pins.put(X[0], Y[0], top - 0.004, 0, 0.012, 0.012, 0.02)
    if (kind.teeth && r0 > 0.05) {
      const pitch = (kind.outer + (kind.outer - 1.9 * (kind.outer - 1) * 0.36)) / 2 * r0, small = (pitch * 18) / kind.teeth, a = angle(0), th = thick(r0), turn = -(a - Math.PI / 2) * (kind.teeth / 18) - Math.PI / 2 + Math.PI / 18, y = Y[0] + pitch + small
      this.pinion.put(X[0], y, top - th * 1.42 - th * 0.1, turn, small, small, th * 1.25 * Math.max(0.02, w0)); this.brassPins.put(X[0], y, az + 0.012, 0, small * 0.62, small * 0.62, 0.02); this.pins.put(X[0], y, az + 0.03, 0, small * 0.24, small * 0.24, 0.01)
    }
    const yr = rail + oy, zr = az + 0.006; this.rods.put(X[0] - 8, yr, zr, 0, 16, 0.017, 0.017); this.blocks.put(X[0], yr, zr - 0.032, 0, 0.075, 0.046, 0.066)
    for (const q of [-0.045, 0.045]) this.pins.put(X[0] + q, yr, zr + 0.032, 0, 0.0095, 0.0095, 0.008)
    if (slide) {
      const y = Y[n], reach = X[0] + wheels.reduce((s, q, i) => s + q.r * amount(i), 0) + 0.05
      // Upright for the pen, and the bar that brings the height over from the last wheel.
      this.rods.put(slide.x - 0.036, slide.low + oy, 0.088 + oz, Math.PI / 2, yr - slide.low - oy, 0.0062, 0.0062); this.rods.put(slide.x + 0.036, slide.low + oy, 0.088 + oz, Math.PI / 2, yr - slide.low - oy, 0.0062, 0.0062)
      this.rods.put(slide.x, y, PEN - 0.012 + oz, 0, reach - slide.x, 0.006, 0.006); this.blocks.put(slide.x, y, 0.084 + oz, 0, 0.056, 0.024, 0.026); this.blocks.put(X[n], y, PEN - 0.026 + oz, 0, 0.022, 0.018, 0.024); this.blocks.put(slide.x, yr, zr - 0.032, 0, 0.07, 0.042, 0.06)
    }
    for (const m of this.all) m.end()
  }
  /** Throws the shadows; `also` are other things standing on the desk. */
  shadows(gl: T.WebGLRenderer, camera: T.Camera, also: readonly T.Object3D[] = []) {
    const { dark } = this, parents = [this.group, ...also].map(o => [o, o.parent] as const); dark.overrideMaterial = this.flat; for (const [o] of parents) dark.add(o)
    gl.setClearColor(0, 1); gl.setRenderTarget(this.raw); gl.clear(); gl.render(dark, camera); for (const [o, p] of parents) if (p) p.add(o); else dark.remove(o)
    const u = this.blur.material.uniforms; u.uFrom.value = this.raw.texture; u.uStep.value.set(0.75, 0); gl.setRenderTarget(this.half); this.blur.draw(gl); u.uFrom.value = this.half.texture; u.uStep.value.set(0, 1); gl.setRenderTarget(this.soft); this.blur.draw(gl); shade.value = this.soft.texture
  }
  dispose() { for (const m of this.all) m.dispose(); this.flat.dispose(); this.raw.dispose(); this.half.dispose(); this.soft.dispose(); this.blur.dispose() }
}
