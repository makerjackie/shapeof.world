/** The network taken apart: 64 patterns on a wall, laid one over another until the picture is there. */
import * as T from 'three'
import type { Act, Page } from './act'
import { Brush, sheet } from './brush'
import { openLand } from './land'
import { parts, WIDTH } from './net'
import { takeApart, type Pieces } from './pieces'
import { Fill, linear, smooth, type Stage } from './stage'
import type { Live } from './theatre'
import { clamp, corners, ease, mix, type View } from './view'

const ASPECT = 189 / 224, GAP = 0.075
export class Apart implements Act {
  readonly scene = new T.Scene()
  readonly room = new Fill(/* glsl */`uniform vec2 uPool; uniform float uWide; varying vec2 vUv; void main() { vec2 p = (vUv - uPool) * vec2(uWide, 1.); vec3 c = mix(vec3(.0150, .0185, .0270), vec3(.0018, .0023, .0038), smoothstep(0., .9, length(p * vec2(.75, 1.)))); gl_FragColor = vec4(c, 1.); }`, { uPool: { value: new T.Vector2(0.62, 0.5) }, uWide: { value: 1.6 } })
  ready = false
  pieces: Pieces | null = null
  onPick: (piece: number) => void = () => {}
  /** How many pieces lie on the canvas now; follows the slider with a short flight. */
  private laid = 0
  private numbers: Float32Array | null = null
  private brush: Brush | null = null
  private paint: T.WebGLRenderTarget | null = null
  private says: T.WebGLArrayRenderTarget | null = null
  private tiles: T.Mesh | null = null
  private canvas: T.Group | null = null
  private flat: T.ShaderMaterial | null = null
  private place = new T.InstancedBufferAttribute(new Float32Array(WIDTH * 4), 4)
  private mood = new T.InstancedBufferAttribute(new Float32Array(WIDTH * 3), 3)
  private shares = new Float32Array(WIDTH).fill(1)
  private raised = new Float32Array(WIDTH)
  private asked = false
  private closed = false
  private before = ''
  private trash: { dispose(): void }[] = []
  private narrow = false
  constructor(private stage: Stage, private url: string) {}
  enter() {
    this.laid = 0; this.before = ''; if (this.asked) return; this.asked = true
    void fetch(this.url).then(a => a.ok ? a.arrayBuffer() : Promise.reject(new Error('hill'))).then(data => { if (this.closed) return; const land = openLand(data); this.numbers = land.nets[0]; this.pieces = takeApart(this.numbers, land.places, land.colours); this.build(); this.ready = true }).catch(() => { this.asked = false })
  }
  leave() {}
  private build() {
    const gl = this.stage.gl, n = this.numbers!, o = parts(WIDTH), order = this.pieces!.order, keep = <X extends { dispose(): void }>(x: X) => { this.trash.push(x); return x }
    this.brush = new Brush(gl, WIDTH); this.paint = keep(sheet(gl, 189, 224)); this.says = keep(new T.WebGLArrayRenderTarget(118, 140, WIDTH / 4, { type: this.paint.texture.type, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false })); this.brush.load(n); this.brush.look(this.says)
    const g = keep(new T.InstancedBufferGeometry()), quad = new T.PlaneGeometry(1, 1); g.index = quad.index; g.setAttribute('position', quad.getAttribute('position')); g.setAttribute('uv', quad.getAttribute('uv')); g.instanceCount = WIDTH
    this.place.setUsage(T.DynamicDrawUsage); this.mood.setUsage(T.DynamicDrawUsage); g.setAttribute('place', this.place); g.setAttribute('mood', this.mood)
    g.setAttribute('unit', new T.InstancedBufferAttribute(Float32Array.from(order), 1)); g.setAttribute('tint', new T.InstancedBufferAttribute(Float32Array.from(order.flatMap(k => [0, 1, 2].map(c => n[o.D + c * WIDTH + k]))), 3))
    const m = keep(new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uSays: { value: this.says.texture } }, vertexShader: /* glsl */`attribute vec4 place; attribute vec3 mood, tint; attribute float unit; varying vec2 vUv; varying vec3 vTint, vMood; flat varying int vUnit; void main() { vUv = vec2(uv.x, 1. - uv.y); vTint = tint; vMood = mood; vUnit = int(unit + .5); gl_Position = projectionMatrix * modelViewMatrix * vec4(place.xyz + vec3(position.xy * vec2(${ASPECT.toFixed(5)}, 1.) * place.w, 0.), 1.); }`, fragmentShader: /* glsl */`precision highp sampler2DArray; uniform sampler2DArray uSays; varying vec2 vUv; varying vec3 vTint, vMood; flat varying int vUnit; ${linear}
void main() {
  float s = textureLod(uSays, vec3(vUv, float(vUnit / 4)), 0.)[vUnit % 4] * 2. - 1.; float most = max(abs(vTint.r), max(abs(vTint.g), abs(vTint.b)));
  // On the wall each pattern is shown at full strength; on the way to the canvas it returns to its real one.
  vec3 c = linear(.5 + .5 * s * vTint * mix(.92 / most, 1., vMood.x)); vec2 e = min(vUv, 1. - vUv) * vec2(${ASPECT.toFixed(5)}, 1.); float d = min(e.x, e.y), a = smoothstep(.0, .012, d);
  c = mix(c, vec3(1.3, 1.45, 1.6), vMood.z * smoothstep(.045, .03, d)); gl_FragColor = vec4(c * mix(1., .16, vMood.z < 0. ? 1. : 0.), a * vMood.y);
}` })); this.tiles = new T.Mesh(g, m); this.tiles.frustumCulled = false; this.tiles.renderOrder = 3; this.scene.add(this.tiles)
    this.canvas = new T.Group(); this.flat = keep(new T.ShaderMaterial({ uniforms: { uPaint: { value: this.paint.texture } }, vertexShader: /* glsl */`varying vec2 vUv; void main() { vUv = vec2(uv.x, 1. - uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`, fragmentShader: /* glsl */`uniform sampler2D uPaint; varying vec2 vUv; ${linear} ${smooth} void main() { gl_FragColor = vec4(linear(smoothly(uPaint, vUv).rgb), 1.); }` }))
    this.canvas.add(new T.Mesh(keep(new T.PlaneGeometry(ASPECT, 1)), this.flat)); const back = new T.Mesh(keep(new T.BoxGeometry(ASPECT + 0.02, 1.02, 0.03)), keep(new T.MeshBasicMaterial({ color: new T.Color(0.05, 0.055, 0.07) }))); back.position.z = -0.018; this.canvas.add(back); this.scene.add(this.canvas)
  }
  /** The wall is 8 by 8 beside the canvas, or 11 by 6 below it on a phone. One unit is the height of the canvas. */
  private grid() { return this.narrow ? { across: 11, down: 6, high: 0.152, left: -(11 * 0.152 * ASPECT * (1 + GAP)) / 2, top: -0.56, x: 0, y: 0 } : { across: 8, down: 8, high: 0.1265, left: -1.03, top: 0.5, x: 0.52, y: 0 } }
  private slot(i: number) { const g = this.grid(), h = g.high, w = h * ASPECT, p = 1 + GAP; return new T.Vector3(g.left + ((i % g.across) + 0.5) * w * p + (this.narrow ? 0 : 0.012), g.top - (Math.floor(i / g.across) + 0.5) * h * (this.narrow ? 1.06 : 0.99), 0) }
  step(delta: number, live: Live, page: Page, stage: Stage) {
    if (!this.pieces || !this.brush) return true
    if (this.narrow !== page.narrow) { this.narrow = page.narrow; this.before = '' } stage.glowing = 0.05; this.room.material.uniforms.uWide.value = page.wide / page.tall
    const want = live.laid; this.laid = live.still ? want : Math.abs(want - this.laid) < 0.01 ? want : this.laid + clamp((want - this.laid) * (1 - Math.exp(-5 * delta)), -delta * 60, delta * 60)
    let moving = this.laid !== want; for (let i = 0; i < WIDTH; i++) { const to = live.pick === i ? 1 : 0; if (this.raised[i] !== to) { this.raised[i] = live.still || Math.abs(to - this.raised[i]) < 0.01 ? to : mix(this.raised[i], to, 1 - Math.exp(-9 * delta)); moving = true } }
    const key = `${this.laid} ${this.narrow} ${live.pick}`; if (key === this.before && !moving) return false; this.before = key
    const g = this.grid(), to = new T.Vector3(g.x, g.y, 0.02); this.canvas!.position.set(g.x, g.y, 0)
    for (let i = 0; i < WIDTH; i++) {
      // Each piece flies while the count passes over it; a handful are on the way at the same time.
      const t = clamp((this.laid - i) / (this.laid < 63.99 ? 5 : 1) + (want >= 64 && this.laid > 59 ? (this.laid - 59) / 5 : 0)), u = ease(t), from = this.slot(i), p = from.clone().lerp(to, u); p.z += Math.sin(Math.PI * u) * 0.42 + 0.03 * this.raised[i]
      const gone = t >= 1, s = mix(g.high * 0.96, 1, u * u); this.shares[this.pieces.order[i]] = smoothstep(0.72, 1, t) * (1 - this.raised[i])
      if (gone) { this.place.setXYZW(i, from.x, from.y, 0.03 * this.raised[i], g.high * 0.96 * (1 + 0.25 * this.raised[i])); this.mood.setXYZ(i, 0, 1, this.raised[i]) }
      else { this.place.setXYZW(i, p.x, p.y, p.z, s); this.mood.setXYZ(i, smoothstep(0.3, 0.85, t), t > 0.72 ? 1 - smoothstep(0.72, 1, t) : 1, 0) }
      if (t <= 0) this.mood.setXYZ(i, 0, 0.34, 0)
    }
    this.place.needsUpdate = this.mood.needsUpdate = true; this.brush.load(this.numbers!, this.shares); this.brush.paint(this.paint!); return true
  }
  view(_: Live, page: Page): View {
    const f = page.free, h = 0.53
    return page.narrow ? { points: [...corners(0.76, 0.5), new T.Vector3(0, -0.56 - 6 * 0.152 * 1.06, 0)], yaw: 0, pitch: 0, fov: 24, room: [0.05, 0.95, f.top + 0.01, f.bottom], turn: [-0.3, 0.3, -0.25, 0.25] } : { points: corners(0.985, h, new T.Vector3(-0.045, 0, 0)), yaw: -6, pitch: 2, fov: 26, room: [Math.max(0.335, f.left), Math.min(0.965, f.right), Math.max(0.12, f.top), Math.min(0.79, f.bottom)], turn: [-0.6, 0.6, -0.4, 0.4] }
  }
  private at(ray: T.Ray) { if (!this.pieces) return -1; const p = ray.intersectPlane(new T.Plane(new T.Vector3(0, 0, 1), 0), new T.Vector3()); if (!p) return -1; const h = this.grid().high * 0.56; for (let i = 0; i < WIDTH; i++) { const s = this.slot(i); if (Math.abs(p.x - s.x) < h * ASPECT && Math.abs(p.y - s.y) < h) return i } return -1 }
  lift(ray: T.Ray, live: Live, moved: number) { if (moved > 7) return; const i = this.at(ray); this.onPick(i === live.pick ? -1 : i) }
  cursor(ray: T.Ray) { return this.at(ray) >= 0 ? 'pointer' : null }
  dispose() { this.closed = true; this.trash.forEach(t => t.dispose()); this.brush?.dispose(); this.room.dispose() }
}
const smoothstep = (a: number, b: number, x: number) => ease((x - a) / (b - a))
