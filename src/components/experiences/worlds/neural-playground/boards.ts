/** Two boards side by side: what the network may look at, and what it paints. Used to test it and to teach it something new. */
import * as T from 'three'
import type { Act, Page } from './act'
import { Brush, sheet } from './brush'
import type { Engine } from './engine'
import type { Learner } from './learner'
import { off, place, SIZES, type Picture } from './net'
import { read, whole } from './pictures'
import { Fill, linear, smooth, type Stage } from './stage'
import { BOARD, COLOURS, draw, type Stroke } from './strokes'
import type { Live } from './theatre'
import { clamp, corners, ease, type View } from './view'

/** Rows of a drawing as the network sees it, and how much finer it is drawn for people. */
const ROWS = 160, FINE = 3, MASK = 224
export const SHOWN = 0.02
/** What gets covered: an ellipse, in heights of the painting from its middle. */
export const HIDDEN = { eye: { x: -0.0385, y: -0.105, r: 0.055 }, pearl: { x: 0.101, y: 0.055, r: 0.047 } } as const
/** The same few places every time: an even sprinkle over the picture. */
export function few(wide: number, high: number, share = SHOWN) { const s = new Set<number>(), n = Math.round(wide * high * share); for (let i = 1; s.size < n; i++) s.add(Math.floor(((0.7548776662 * i) % 1) * wide) + wide * Math.floor(((0.569840291 * i) % 1) * high)); return s }

const look = /* glsl */`uniform sampler2D uPicture, uMask; uniform float uDots, uRing, uMirror, uShape, uSource; varying vec2 vUv; ${linear} ${smooth}
void main() {
  vec2 uv = vUv; vec3 c;
  if (uMirror > .5) {
    // The floor is dull, so the picture in it blurs with the depth.
    float k = .004 + .05 * (1. - uv.y); c = vec3(0.); for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) c += texture2D(uPicture, clamp(uv + vec2(float(i) / uShape, float(j)) * k, .003, .997)).rgb; c /= 25.;
    if (uDots > .5) c *= .06; gl_FragColor = vec4(linear(c) * .3 * smoothstep(.52, 1., uv.y) * smoothstep(.5, 1., uv.y), 1.); return;
  }
  c = linear(uSource > .5 ? texture2D(uPicture, uv).rgb : smoothly(uPicture, uv).rgb); float m = texture2D(uMask, uv).r, w = max(fwidth(m), 1e-4);
  if (uDots > .5) {
    vec2 s = vec2(textureSize(uMask, 0)), p = uv * s, q = floor(p); float dot = 0.; vec3 from = c;
    for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) { vec2 o = q + vec2(i, j); float hidden = texelFetch(uMask, ivec2(clamp(o, vec2(0.), s - 1.)), 0).r; float d = smoothstep(1.5, 1.05, length(p - o - .5)) * step(hidden, .5); if (d > dot) { dot = d; from = linear(texture2D(uPicture, (o + .5) / s).rgb); } }
    c = mix(vec3(.006, .007, .010), from * 1.1, dot);
  } else {
    float inside = smoothstep(.5 - w, .5 + w, m), line = smoothstep(2.6 * w, 1.2 * w, abs(m - .5));
    if (uSource > .5) { float stripe = smoothstep(.42, .5, abs(fract((uv.x * uShape + uv.y) * 34.) - .5)); c = mix(c, mix(vec3(.020, .024, .034), vec3(.085, .1, .13), stripe), inside); c = mix(c, vec3(.62, .72, .85), line * step(.003, m)); }
    else c = mix(c, vec3(1.25, 1.12, .82), line * uRing);
  }
  gl_FragColor = vec4(c, 1.);
}`
const vertex = /* glsl */`uniform float uMirror; varying vec2 vUv; void main() { vUv = vec2(uv.x, 1. - uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`
type Board = { group: T.Group; look: T.ShaderMaterial; mirror: T.ShaderMaterial; quads: T.Mesh[]; back: T.Mesh }

export class Boards implements Act {
  readonly scene = new T.Scene()
  readonly room = new Fill(/* glsl */`uniform float uFloor, uWide; varying vec2 vUv; void main() { float d = vUv.y - uFloor; vec2 p = vec2((vUv.x - .62) * uWide, vUv.y - .62); vec3 wall = mix(vec3(.017, .020, .029), vec3(.0022, .0027, .0042), smoothstep(0., .85, length(p * vec2(.7, 1.)))); vec3 ground = mix(vec3(.0085, .0100, .0140), vec3(.0012, .0015, .0024), smoothstep(0., .22, -d)) * mix(1., .35, smoothstep(.1, .8, abs(p.x))); gl_FragColor = vec4(mix(ground, wall, smoothstep(-.012, .012, d)), 1.); }`, { uFloor: { value: 0.25 }, uWide: { value: 1.6 } })
  ready = false
  /** How far off it is where it could look, and where it could not. */
  seen = 0
  unseen = 0
  /** Where the names of the boards belong: their lower left corners. */
  readonly names = [new T.Vector3(), new T.Vector3()]
  strokes: Stroke[] = []
  paper = 0
  cover: Stroke[] = []
  /** Set by the page: which colour and brush the finger holds. */
  colour = 2
  size = 1
  onStroke: () => void = () => {}
  private left = this.board(true)
  private right = this.board(false)
  private brushes = new Map<number, Brush>()
  private paint: T.WebGLRenderTarget | null = null
  private source: T.CanvasTexture | null = null
  private mask: T.CanvasTexture
  private maskBoard = document.createElement('canvas')
  private paperBoard = document.createElement('canvas')
  private smallBoard = document.createElement('canvas')
  private sparks: T.Points
  private spots = new T.BufferAttribute(new Float32Array(1024 * 3), 3)
  private fresh = -1
  private shape = 1
  private picture: Picture | null = null
  private engine: Engine | null = null
  private asked = ''
  private open = false
  private closed = false
  private wait = 0
  private since = 0
  private stale = false
  private stroke: Stroke | null = null
  private stacked = false
  private ring = 0
  private checks: { places: Float32Array; colours: Float32Array; n: number }[] = []
  private dirty = 0

  constructor(private stage: Stage, private learner: Learner, engine: Promise<Engine>, private kind: 'test' | 'play') {
    this.maskBoard.width = this.maskBoard.height = 4; this.mask = new T.CanvasTexture(this.maskBoard); this.paperBoard.width = ROWS * BOARD * FINE; this.paperBoard.height = ROWS * FINE; this.smallBoard.width = ROWS * BOARD; this.smallBoard.height = ROWS
    engine.then(e => { this.engine = e }).catch(() => {})
    const g = new T.BufferGeometry(); this.spots.setUsage(T.DynamicDrawUsage); g.setAttribute('position', this.spots)
    this.sparks = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending, uniforms: { uSize: { value: 4 }, uPower: { value: 0 } }, vertexShader: 'uniform float uSize; void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_PointSize = uSize; }', fragmentShader: 'uniform float uPower; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(1.5, 1.2, .7) * uPower * smoothstep(1., .2, d), 1.); }' })); this.sparks.frustumCulled = false; this.sparks.renderOrder = 4; this.left.group.add(this.sparks)
    this.scene.add(this.left.group, this.right.group)
  }
  private board(source: boolean): Board {
    const quad = new T.PlaneGeometry(1, 1), make = (mirror: number) => new T.ShaderMaterial({ transparent: mirror > 0, blending: mirror ? T.AdditiveBlending : T.NormalBlending, depthWrite: !mirror, uniforms: { uPicture: { value: null }, uMask: { value: null }, uDots: { value: 0 }, uRing: { value: 0 }, uMirror: { value: mirror }, uShape: { value: 1 }, uSource: { value: source ? 1 : 0 } }, vertexShader: vertex, fragmentShader: look })
    const group = new T.Group(), front = make(0), mirror = make(1), a = new T.Mesh(quad, front), b = new T.Mesh(quad, mirror), back = new T.Mesh(new T.BoxGeometry(1, 1, 0.035), new T.MeshBasicMaterial({ color: new T.Color(0.075, 0.082, 0.1) })); back.position.z = -0.019; b.scale.y = -1; group.add(a, b, back); return { group, look: front, mirror, quads: [a, b], back }
  }
  enter(live: Live) { this.open = true; this.asked = ''; this.follow(live) }
  leave() { this.open = false; this.asked = '' }
  get mine() { return this.kind === 'play' && this.asked.startsWith('mine') }
  /** Begins whatever lesson the page asks for now. */
  private follow(live: Live) {
    const key = this.kind === 'test' ? `${live.hide}` : `${live.copy} ${live.size}`; if (key === this.asked || !this.open) return; this.asked = key; this.stale = false
    if (this.kind === 'play' && live.copy === 'mine') { this.scribble(); this.lay(this.paperBoard, this.learned()); this.begin(live); return }
    void whole(this.kind === 'test' ? 'girl' : live.copy as Exclude<Live['copy'], 'mine'>).then(c => { if (this.closed || this.asked !== key) return; this.lay(c, read(c)); this.begin(live) }).catch(() => { this.asked = '' })
  }
  private scribble() { const { paperBoard: b } = this, g = b.getContext('2d')!; g.fillStyle = COLOURS[this.paper]; g.fillRect(0, 0, b.width, b.height); for (const s of this.strokes) draw(g, s); if (this.stroke) draw(g, this.stroke) }
  private learned() { const g = this.smallBoard.getContext('2d', { willReadFrequently: true })!; g.imageSmoothingQuality = 'high'; g.drawImage(this.paperBoard, 0, 0, this.smallBoard.width, this.smallBoard.height); return read(this.smallBoard) }
  private lay(c: HTMLCanvasElement, picture: Picture) {
    const gl = this.stage.gl; this.source?.dispose(); this.source = new T.CanvasTexture(c); Object.assign(this.source, { flipY: false, colorSpace: T.NoColorSpace, generateMipmaps: false, minFilter: T.LinearFilter })
    this.shape = c.width / c.height; this.picture = picture; const high = Math.max(MASK, Math.round(picture.high * 1.25)); this.paint?.dispose(); this.paint = sheet(gl, Math.round(high * this.shape), high)
    this.left.look.uniforms.uPicture.value = this.left.mirror.uniforms.uPicture.value = this.source; this.right.look.uniforms.uPicture.value = this.right.mirror.uniforms.uPicture.value = this.paint.texture
    this.maskBoard.width = picture.wide; this.maskBoard.height = picture.high; this.mask.dispose(); this.mask = new T.CanvasTexture(this.maskBoard); Object.assign(this.mask, { flipY: false, colorSpace: T.NoColorSpace, generateMipmaps: false, minFilter: T.LinearFilter })
    for (const b of [this.left, this.right]) { for (const m of [b.look, b.mirror]) { m.uniforms.uMask.value = this.mask; m.uniforms.uShape.value = this.shape } b.quads[0].scale.set(this.shape, 1, 1); b.quads[1].scale.set(this.shape, -1, 1); b.quads[1].position.y = -1.03; b.back.scale.set(this.shape + 0.022, 1.022, 1) }
  }
  /** Paints what is hidden into the mask and returns the places that are not, or nothing if all are free. */
  private hide(live: Live): Uint32Array | undefined {
    const { maskBoard: b } = this, g = b.getContext('2d', { willReadFrequently: true })!, w = b.width, h = b.height; g.fillStyle = '#000'; g.fillRect(0, 0, w, h); const dots = this.kind === 'test' && live.hide === 'few'
    for (const x of [this.left, this.right]) { x.look.uniforms.uDots.value = x === this.left && dots ? 1 : 0; x.mirror.uniforms.uDots.value = x === this.left && dots ? 1 : 0 }
    if (this.kind === 'play') { this.mask.needsUpdate = true; return undefined }
    if (dots) { const s = few(w, h), d = g.createImageData(w, h); for (let i = 0; i < w * h; i++) { d.data.fill(s.has(i) ? 0 : 255, 4 * i, 4 * i + 3); d.data[4 * i + 3] = 255 } g.putImageData(d, 0, 0); this.mask.needsUpdate = true; return Uint32Array.from(s) }
    if (live.hide === 'mine') for (const s of this.stroke ? [...this.cover, this.stroke] : this.cover) draw(g, s, '#fff')
    else { const o = HIDDEN[live.hide as 'eye' | 'pearl']; g.fillStyle = '#fff'; g.beginPath(); g.ellipse(w / 2 + o.x * h, h / 2 + o.y * h, o.r * h, o.r * h, 0, 0, 7); g.fill() }
    this.mask.needsUpdate = true; const d = g.getImageData(0, 0, w, h).data, free: number[] = []; for (let i = 0; i < w * h; i++) if (d[4 * i] < 128) free.push(i); return free.length >= 64 && free.length < w * h ? Uint32Array.from(free) : undefined
  }
  begin(live: Live) {
    const p = this.picture; if (!p) return; const allowed = this.hide(live), w = this.kind === 'test' ? SIZES.middle : SIZES[live.size]; this.ring = 0; this.seen = this.unseen = 0; this.checks = []
    if (allowed) { const free = new Set(allowed), rest: number[] = []; for (let i = 0; i < p.wide * p.high; i++) if (!free.has(i)) rest.push(i); this.checks = [this.check(p, allowed), this.check(p, rest)] } else this.checks = [this.check(p, Array.from({ length: p.wide * p.high }, (_, i) => i))]
    this.learner.begin({ width: w, picture: p, finest: 12, seed: 3, ...(allowed ? { allowed } : {}) }, this.mine); this.learner.playing = live.playing || live.still; this.ready = true
  }
  private check(p: Picture, from: ArrayLike<number>) { const n = Math.min(700, from.length), places = new Float32Array(n * 2), colours = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const at = from[Math.floor(((i + 0.5) * from.length) / n)]; places.set(place(p, at), 2 * i); for (let c = 0; c < 3; c++) colours[3 * i + c] = p.rgb[3 * at + c] } return { places, colours, n } }
  private judge() {
    const { engine: e, learner } = this, m = learner.moment; if (!e || !m) return; if (e.width !== learner.width) e.begin(learner.width, 1); e.numbers.set(m.numbers)
    const [a, b] = this.checks.map(c => { e.fix(c.places, c.colours); return off(e.measure(c.n)) }); this.seen = a ?? 0; this.unseen = b ?? 0
  }
  step(delta: number, live: Live, page: Page, stage: Stage) {
    this.follow(live); const { learner, paint } = this; if (!this.ready || !paint) return true
    if (this.stale && (this.dirty -= delta) <= 0) { this.stale = false; this.dirty = 0.07; if (this.mine) { this.scribble(); this.source!.needsUpdate = true; this.picture = this.learned(); this.learner.swap(this.picture); this.checks = [this.check(this.picture, Array.from({ length: this.picture.wide * this.picture.high }, (_, i) => i))] } else { this.hide(live) } }
    let busy = false
    if (learner.fresh !== this.fresh && learner.moment && (this.since += delta) > page.pace * (learner.width > 64 ? 3 : 1) && !(live.still && learner.hurrying)) { this.since = 0
      let b = this.brushes.get(learner.width); if (!b) { b = new Brush(stage.gl, learner.width); this.brushes.set(learner.width, b) }
      b.load(learner.moment.numbers); b.paint(paint); this.fresh = learner.fresh; busy = true; this.wait -= delta; if (this.wait <= 0 || learner.done || learner.looking) { this.wait = 0.3; this.judge() }
    }
    else if (live.still && learner.hurrying && (this.wait -= delta) <= 0) { this.wait = 0.3; this.judge() }
    const lit = this.kind === 'test' && live.hide !== 'few' && learner.done && !learner.looking ? 1 : 0; if (this.ring !== lit) { this.ring = live.still || Math.abs(this.ring - lit) < 0.01 ? lit : this.ring + (lit - this.ring) * (1 - Math.exp(-3 * delta)); busy = true } this.right.look.uniforms.uRing.value = ease(this.ring)
    this.settle(page); stage.glowing = 0.06
    const m = this.sparks.material as T.ShaderMaterial, on = !live.still && !learner.looking && !learner.done && learner.playing && (learner.moment?.step ?? 0) > 2 && !(this.mine && learner.resting); m.uniforms.uPower.value = on ? 0.5 : 0; m.uniforms.uSize.value = Math.max(2.6, page.tall * stage.gl.getPixelRatio() * (page.narrow ? 0.0026 : 0.0055)); this.sparks.visible = on
    if (on && learner.looked && busy) { const l = learner.looked, a = this.spots.array as Float32Array; for (let i = 0; i < 256; i++) { a[3 * i] = l[2 * i] / 2; a[3 * i + 1] = -l[2 * i + 1] / 2; a[3 * i + 2] = 0.004 } this.sparks.geometry.setDrawRange(0, 256); this.spots.needsUpdate = true }
    return busy || on
  }
  /** Side by side, or one above the other where that gives larger boards. */
  private settle(page: Page) {
    const r = this.box(page), a = ((r[1] - r[0]) * page.wide) / ((r[3] - r[2]) * page.tall), s = this.shape, gap = 0.1, beside = Math.min(1 / 1.0, a / (2 * s + gap)), above = Math.min(1 / 2.2, a / s); this.stacked = above > beside * 1.04
    const x = this.stacked ? 0 : (s + gap) / 2, y = this.stacked ? 0.6 : 0; this.left.group.position.set(-x, y, 0); this.right.group.position.set(x, -y, 0); this.left.group.rotation.y = this.stacked ? 0 : 0.07; this.right.group.rotation.y = this.stacked ? 0 : -0.07
    this.left.quads[1].visible = !this.stacked; this.right.quads[1].visible = true
    ;[this.left, this.right].forEach((b, i) => { b.group.updateMatrixWorld(); this.names[i].set(-s / 2, 0.5, 0.01).applyMatrix4(b.group.matrixWorld) })
    const f = this.room.material.uniforms; f.uFloor.value = page.narrow ? -1 : 1 - r[3] - 0.012; f.uWide.value = page.wide / page.tall
  }
  private box(page: Page): [number, number, number, number] { const f = page.free, name = 26 / page.tall; return page.narrow ? [0.045, 0.955, f.top + name, f.bottom - 0.012] : [Math.max(0.35, f.left + 0.02), Math.min(0.965, f.right), Math.max(0.15, 80 / page.tall, f.top + name), Math.min(0.775, f.bottom - 0.02)] }
  view(_: Live, page: Page): View { this.settle(page); const s = this.shape; return { points: this.stacked ? corners(s / 2, 1.1) : corners(s + 0.05, 0.5), yaw: 0, pitch: 0, fov: 26, room: this.box(page), turn: [-0.35, 0.35, -0.12, 0.3] } }

  private at(ray: T.Ray) { const m = this.left.group.matrixWorld, plane = new T.Plane().setFromNormalAndCoplanarPoint(new T.Vector3(0, 0, 1).transformDirection(m), this.left.group.position), p = ray.intersectPlane(plane, new T.Vector3()); if (!p) return null; p.applyMatrix4(m.clone().invert()); return { x: p.x + this.shape / 2, y: 0.5 - p.y } }
  private free(live: Live) { return this.kind === 'play' ? live.copy === 'mine' : live.hide === 'mine' }
  private over(ray: T.Ray) { const p = this.at(ray); return p && p.x >= 0 && p.x <= this.shape && p.y >= 0 && p.y <= 1 ? p : null }
  press(ray: T.Ray, live: Live) { const p = this.free(live) && this.ready ? this.over(ray) : null; if (!p) return false; this.stroke = { colour: this.kind === 'play' ? this.colour : 0, size: this.kind === 'play' ? this.size : 1, points: [[p.x, p.y]] }; this.stale = true; return true }
  drag(ray: T.Ray) { const p = this.at(ray), s = this.stroke; if (!p || !s) return; const x = clamp(p.x, 0, this.shape), y = clamp(p.y), l = s.points[s.points.length - 1]; if (Math.hypot(x - l[0], y - l[1]) > 0.006) { s.points.push([x, y]); this.stale = true } }
  lift(_: T.Ray, live: Live) { const s = this.stroke; if (!s) return; this.stroke = null; if (this.kind === 'play') this.strokes.push(s); else { this.cover.push(s); this.begin(live) } this.stale = this.kind === 'play'; this.dirty = 0; this.onStroke() }
  cursor(ray: T.Ray, live: Live) { return this.free(live) && this.over(ray) ? 'crosshair' : null }
  /** The page changed the strokes itself: undo, wipe. */
  redraw(live: Live) { if (this.kind === 'play') { this.stale = true; this.dirty = 0 } else this.begin(live) }
  dispose() { this.closed = true; for (const b of this.brushes.values()) b.dispose(); this.paint?.dispose(); this.source?.dispose(); this.mask.dispose(); this.sparks.geometry.dispose(); (this.sparks.material as T.Material).dispose(); for (const b of [this.left, this.right]) { b.look.dispose(); b.mirror.dispose(); b.quads[0].geometry.dispose(); b.back.geometry.dispose(); (b.back.material as T.Material).dispose() } this.room.dispose() }
}
