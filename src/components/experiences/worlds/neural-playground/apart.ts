/** The network taken apart: 64 patterns on a wall. A copy of each flies to the canvas and sinks into it, until the picture is there. */
import * as T from 'three'
import type { Act, Page } from './act'
import { Brush, sheet } from './brush'
import { fetched } from './engine'
import { openLand } from './land'
import { parts, WIDTH } from './net'
import { takeApart, type Pieces } from './pieces'
import { Fill, linear, smooth, type Stage } from './stage'
import type { Live } from './theatre'
import { clamp, corners, ease, mix, type View } from './view'

const ASPECT = 189 / 224, GAP = 0.075, NEW = 3
/** The first pieces take their time and grow large on the way; later ones come as a stream of small cards. */
const early = (i: number) => 1 - smoothstep(5, 18, i)
export class Apart implements Act {
  readonly scene = new T.Scene()
  readonly room = new Fill(/* glsl */`uniform vec2 uPool; uniform float uWide; varying vec2 vUv; void main() { vec2 p = (vUv - uPool) * vec2(uWide, 1.); vec3 c = mix(vec3(.0085, .0092, .0118), vec3(.0011, .0013, .0020), smoothstep(0., .9, length(p * vec2(.75, 1.)))); gl_FragColor = vec4(c, 1.); }`, { uPool: { value: new T.Vector2(0.62, 0.5) }, uWide: { value: 1.6 } })
  ready = false
  pieces: Pieces | null = null
  onPick: (piece: number) => void = () => {}
  /** How many pieces have arrived on the canvas. */
  landed = 0
  /** Follows the slider; a piece sets off when the count passes it. */
  private laid = 0
  private fly = new Float32Array(WIDTH)
  /** Seconds since a piece arrived. */
  private since = new Float32Array(WIDTH).fill(99)
  private rim = new Float32Array(WIDTH)
  private sum: Float32Array | null = null
  private numbers: Float32Array | null = null
  private brush: Brush | null = null
  private paint: T.WebGLRenderTarget | null = null
  private says: T.WebGLArrayRenderTarget | null = null
  private tiles: T.Mesh | null = null
  private canvas: T.Group | null = null
  private flat: T.ShaderMaterial | null = null
  /** First the 64 on the wall, then their 64 copies in the air. */
  private place = new T.InstancedBufferAttribute(new Float32Array(WIDTH * 8), 4)
  private mood = new T.InstancedBufferAttribute(new Float32Array(WIDTH * 8), 4)
  private shares = new Float32Array(WIDTH).fill(1)
  private raised = new Float32Array(WIDTH)
  private asked = false
  private closed = false
  private before = ''
  private trash: { dispose(): void }[] = []
  private narrow = false
  constructor(private stage: Stage, private url: string) {}
  enter() {
    this.laid = this.landed = 0; this.fly.fill(0); this.since.fill(99); this.before = ''; if (this.asked) return; this.asked = true
    void fetched(this.url).then(data => { if (this.closed) return; const land = openLand(data); this.numbers = land.nets[0]; this.sum = this.numbers.slice(); this.pieces = takeApart(this.numbers, land.places, land.colours); this.build(); this.ready = true }).catch(() => { this.asked = false })
  }
  leave() {}
  private build() {
    const gl = this.stage.gl, n = this.numbers!, o = parts(WIDTH), order = this.pieces!.order, keep = <X extends { dispose(): void }>(x: X) => { this.trash.push(x); return x }
    this.brush = new Brush(gl, WIDTH); this.paint = keep(sheet(gl, 189, 224)); this.says = keep(new T.WebGLArrayRenderTarget(118, 140, WIDTH / 4, { type: this.paint.texture.type, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false })); this.brush.load(n); this.brush.look(this.says)
    const g = keep(new T.InstancedBufferGeometry()), quad = new T.PlaneGeometry(1, 1); g.index = quad.index; g.setAttribute('position', quad.getAttribute('position')); g.setAttribute('uv', quad.getAttribute('uv')); g.instanceCount = WIDTH * 2
    this.place.setUsage(T.DynamicDrawUsage); this.mood.setUsage(T.DynamicDrawUsage); g.setAttribute('place', this.place); g.setAttribute('mood', this.mood)
    g.setAttribute('unit', new T.InstancedBufferAttribute(Float32Array.from([...order, ...order]), 1)); const tints = order.flatMap(k => [0, 1, 2].map(c => n[o.D + c * WIDTH + k])); g.setAttribute('tint', new T.InstancedBufferAttribute(Float32Array.from([...tints, ...tints]), 3))
    const m = keep(new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uSays: { value: this.says.texture } }, vertexShader: /* glsl */`attribute vec4 place, mood; attribute vec3 tint; attribute float unit; varying vec2 vUv; varying vec3 vTint; varying vec4 vMood; flat varying int vUnit; void main() { vUv = vec2(uv.x, 1. - uv.y); vTint = tint; vMood = mood; vUnit = int(unit + .5); gl_Position = projectionMatrix * modelViewMatrix * vec4(place.xyz + vec3(position.xy * vec2(${ASPECT.toFixed(5)}, 1.) * place.w, 0.), 1.); }`, fragmentShader: /* glsl */`precision highp sampler2DArray; uniform sampler2DArray uSays; varying vec2 vUv; varying vec3 vTint; varying vec4 vMood; flat varying int vUnit; ${linear}
void main() {
  float s = textureLod(uSays, vec3(vUv, float(vUnit / 4)), 0.)[vUnit % 4] * 2. - 1.; float most = max(abs(vTint.r), max(abs(vTint.g), abs(vTint.b)));
  // Cards show their pattern at full strength; on the canvas it has its real one.
  vec3 c = linear(.5 + .5 * s * vTint * .92 / most); vec2 e = min(vUv, 1. - vUv) * vec2(${ASPECT.toFixed(5)}, 1.); float d = min(e.x, e.y), a = smoothstep(.0, .012, d);
  // How warm the rim is, how bright the card, how solid, how strong the rim.
  c = mix(c * vMood.y, mix(vec3(1.3, 1.45, 1.6), vec3(1.7, 1.12, .46), vMood.x), vMood.w * smoothstep(.06, .04, d)); gl_FragColor = vec4(c, a * vMood.z);
}` })); this.tiles = new T.Mesh(g, m); this.tiles.frustumCulled = false; this.tiles.renderOrder = 3; this.scene.add(this.tiles)
    this.canvas = new T.Group(); this.flat = keep(new T.ShaderMaterial({ uniforms: { uPaint: { value: this.paint.texture }, uSays: { value: this.says.texture }, uNew: { value: Array.from({ length: NEW }, () => new T.Vector4()) }, uMean: { value: new Array(NEW).fill(0) } }, vertexShader: /* glsl */`varying vec2 vUv; void main() { vUv = vec2(uv.x, 1. - uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`, fragmentShader: /* glsl */`precision highp sampler2DArray; uniform sampler2D uPaint; uniform sampler2DArray uSays; uniform vec4 uNew[${NEW}]; uniform float uMean[${NEW}]; varying vec2 vUv; ${linear} ${smooth}
void main() {
  vec3 c = smoothly(uPaint, vUv).rgb;
  // What has just been laid on shows its pattern strongly for a moment, then settles to its real strength.
  for (int i = 0; i < ${NEW}; i++) if (uNew[i].a >= 0.) { int k = int(uNew[i].a + .5); c += uNew[i].rgb * (textureLod(uSays, vec3(vUv, float(k / 4)), 0.)[k % 4] * 2. - 1. - uMean[i]); }
  gl_FragColor = vec4(linear(c), 1.);
}` }))
    this.canvas.add(new T.Mesh(keep(new T.PlaneGeometry(ASPECT, 1)), this.flat)); const back = new T.Mesh(keep(new T.BoxGeometry(ASPECT + 0.02, 1.02, 0.03)), keep(new T.MeshBasicMaterial({ color: new T.Color(0.05, 0.055, 0.07) }))); back.position.z = -0.018; this.canvas.add(back); this.scene.add(this.canvas)
  }
  /** On a phone the wall goes below the canvas, unless the room left by the words is so low that both would shrink to stamps. */
  private stacked({ narrow, wide, tall, free: f }: Page) { const w = wide * 0.9, h = (f.bottom - f.top) * tall, below = Math.min(w / 1.52, h / 2.03), beside = Math.min(w / 1.97, h / 1.06); return narrow && below * (this.narrow ? 1.25 : 1) >= beside }
  /** The wall is 8 by 8 beside the canvas, or 11 by 6 below it on a phone. One unit is the height of the canvas. */
  private grid() { return this.narrow ? { across: 11, down: 6, high: 0.152, left: -(11 * 0.152 * ASPECT * (1 + GAP)) / 2, top: -0.56, x: 0, y: 0 } : { across: 8, down: 8, high: 0.1265, left: -1.03, top: 0.5, x: 0.52, y: 0 } }
  private slot(i: number) { const g = this.grid(), h = g.high, w = h * ASPECT, p = 1 + GAP; return new T.Vector3(g.left + ((i % g.across) + 0.5) * w * p + (this.narrow ? 0 : 0.012), g.top - (Math.floor(i / g.across) + 0.5) * h * (this.narrow ? 1.06 : 0.99), 0) }
  step(delta: number, live: Live, page: Page, stage: Stage) {
    if (!this.pieces || !this.brush) return true
    const below = this.stacked(page); if (this.narrow !== below) { this.narrow = below; this.before = '' } stage.glowing = 0.05; this.room.material.uniforms.uWide.value = page.wide / page.tall
    const want = Math.round(live.laid); this.laid = live.still ? want : Math.abs(want - this.laid) < 0.01 ? want : this.laid + clamp((want - this.laid) * (1 - Math.exp(-5 * delta)), -delta * 60, delta * 60)
    let moving = this.laid !== want; const last = live.pick < 0 && want < WIDTH ? want - 1 : -1
    const near = (from: Float32Array, i: number, to: number, speed: number) => { if (from[i] === to) return; from[i] = live.still || Math.abs(to - from[i]) < 0.01 ? to : mix(from[i], to, 1 - Math.exp(-speed * delta)); moving = true }
    for (let i = 0; i < WIDTH; i++) {
      const on = i + 0.5 <= this.laid, t = this.fly[i], to = on ? 1 : 0
      if (t !== to) { this.fly[i] = live.still ? to : clamp(t + (on ? delta : -1.6 * delta) / mix(0.62, 1.05, early(i))); this.since[i] = on && this.fly[i] >= 1 && !live.still ? 0 : 99; moving = true }
      else if (this.since[i] < 4) { this.since[i] += delta; moving = true }
      near(this.raised, i, live.pick === i ? 1 : 0, 9); near(this.rim, i, i === last || t > 0 && t < 1 ? 1 : 0, 3.5)
    }
    this.landed = this.fly.reduce((n, t) => n + (t > 0.85 ? 1 : 0), 0)
    const key = `${this.laid} ${this.narrow} ${live.pick}`; if (key === this.before && !moving) return false; this.before = key
    const g = this.grid(), to = new T.Vector3(g.x, g.y, 0.02), { order, mean } = this.pieces, n = this.numbers!, sum = this.sum!, o = parts(WIDTH), flash: { k: number; by: number }[] = []; this.canvas!.position.set(g.x, g.y, 0)
    for (let i = 0; i < WIDTH; i++) {
      const t = this.fly[i], slot = this.slot(i), up = this.raised[i], own = g.high * 0.96, k = order[i], first = early(i)
      this.place.setXYZW(i, slot.x, slot.y, 0.03 * up, own * (1 + 0.25 * up)); this.mood.setXYZW(i, 1 - up, mix(0.16, 1, smoothstep(0, 0.2, t)), 1, Math.max(up, this.rim[i] * (1 - up)))
      // The card flies up to the canvas, opens to its full size and melts into it.
      const way = ease(t / 0.68), open = ease((t - 0.62) / 0.38), p = slot.clone().lerp(to, way); p.z += Math.sin(Math.PI * way) * 0.34 + 0.02
      this.place.setXYZW(WIDTH + i, p.x, p.y, p.z, mix(mix(own, mix(0.24, 0.52, first), way), 1, open * first)); this.mood.setXYZW(WIDTH + i, 1, 1, t <= 0 || t >= 1 ? 0 : 1 - open, 1)
      this.shares[k] = smoothstep(0.66, 1, t) * (1 - up)
      const by = mix(0.07, 0.3, first) * (t >= 1 ? Math.exp(-2.1 * this.since[i]) : i + 0.5 <= this.laid ? open : 0) * (1 - up); if (by > 0.004) flash.push({ k, by })
    }
    // The even part of every piece that is not on yet belongs to the ground.
    for (let c = 0; c < 3; c++) { let s = n[o.d + c]; for (let k = 0; k < WIDTH; k++) s += (1 - this.shares[k]) * n[o.D + c * WIDTH + k] * mean[k]; sum[o.d + c] = s }
    flash.sort((a, b) => b.by - a.by); const u = this.flat!.uniforms
    for (let j = 0; j < NEW; j++) { const f = flash[j], v = u.uNew.value[j] as T.Vector4; if (!f) { v.set(0, 0, 0, -1); continue } const d = [0, 1, 2].map(c => n[o.D + c * WIDTH + f.k]), s = f.by / Math.max(...d.map(Math.abs)); v.set(d[0] * s, d[1] * s, d[2] * s, f.k); u.uMean.value[j] = mean[f.k] }
    this.place.needsUpdate = this.mood.needsUpdate = true; this.brush.load(sum, this.shares); this.brush.paint(this.paint!); return true
  }
  view(_: Live, page: Page): View {
    const f = page.free, h = 0.53
    return this.narrow ? { points: [...corners(0.76, 0.5), new T.Vector3(0, -0.56 - 6 * 0.152 * 1.06, 0)], yaw: 0, pitch: 0, fov: 24, room: [0.05, 0.95, f.top + 0.01, f.bottom], turn: [-0.3, 0.3, -0.25, 0.25] } : { points: corners(0.985, h, new T.Vector3(-0.045, 0, 0)), yaw: -6, pitch: 2, fov: 26, room: page.narrow ? [0.05, 0.95, f.top + 0.01, f.bottom] : [Math.max(0.335, f.left), Math.min(0.965, f.right), Math.max(0.12, f.top), Math.min(0.79, f.bottom)], turn: [-0.6, 0.6, -0.4, 0.4] }
  }
  private at(ray: T.Ray) { if (!this.pieces) return -1; const p = ray.intersectPlane(new T.Plane(new T.Vector3(0, 0, 1), 0), new T.Vector3()); if (!p) return -1; const h = this.grid().high * 0.56; for (let i = 0; i < WIDTH; i++) { const s = this.slot(i); if (Math.abs(p.x - s.x) < h * ASPECT && Math.abs(p.y - s.y) < h) return i } return -1 }
  lift(ray: T.Ray, live: Live, moved: number) { if (moved > 7) return; const i = this.at(ray); this.onPick(i === live.pick ? -1 : i) }
  cursor(ray: T.Ray) { return this.at(ray) >= 0 ? 'pointer' : null }
  dispose() { this.closed = true; this.trash.forEach(t => t.dispose()); this.brush?.dispose(); this.room.dispose() }
}
const smoothstep = (a: number, b: number, x: number) => ease((x - a) / (b - a))
