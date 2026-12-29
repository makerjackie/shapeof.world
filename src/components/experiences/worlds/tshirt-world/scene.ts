/**
 * The tablecloth and the shirt. The shirt was simulated and rendered once in Blender (see SOURCE.md): `light-a` is the
 * cloth under the main window, `light-b` under a weaker one from the other side, `mask` its outline. Here the two
 * lights are mixed, the cloth gets its colour and its knit, is cut along straight lines and casts its shadow.
 */
import { worldPrefersReducedMotion } from '~/lib/world-motion'
import { isWorldPaused } from '~/lib/world-playback'
import { HEM, holds, SEAM, sleeveCut, type Cut, type Point } from './cloth'
import { back, cameraOf, centreOf, handleOf, hangOf, piecesOf, poseOf, shapeOf, TAPE, toScreen, toTable, transform, type Camera, type Hang, type Piece, type PieceId, type Pose, type Shape } from './layout'
import { PRICE } from './model'
import lightA from './art/light-a.webp'
import lightB from './art/light-b.webp'
import maskUrl from './art/mask.webp'
import type { State } from './state'

/** The renders cover this part of the pattern, in centimetres. */
const X0 = -44, Y0 = -40, WIDE = 88, HIGH = 80

const QUAD = `#version 300 es
in vec2 q; out vec2 p;
uniform vec4 uTurn; uniform vec4 uMove; uniform vec3 uCam; uniform vec2 uSize;
void main(){
  p = vec2(${X0}., ${Y0}.) + q * vec2(${WIDE}., ${HIGH}.);
  vec2 d = (p - uMove.xy) * uTurn.z;
  vec2 t = vec2(uTurn.x * d.x - uTurn.y * d.y, uTurn.y * d.x + uTurn.x * d.y) + uMove.xy * uTurn.z + uMove.zw;
  vec2 s = vec2(uCam.y + t.x * uCam.x, uCam.z - t.y * uCam.x);
  gl_Position = vec4(s.x / uSize.x * 2. - 1., 1. - s.y / uSize.y * 2., 0., 1.);
}`

const HEAD = `#version 300 es
precision highp float; precision highp sampler2D;
in vec2 p; out vec4 color;
uniform sampler2D uA, uB, uMask, uKnit; uniform vec4 uLow, uHigh; uniform vec3 uTint, uSleeve; uniform vec4 uLook, uChalk;
vec2 at(vec2 v){ return vec2((v.x - (${X0}.)) / ${WIDE}., 1. - (v.y - (${Y0}.)) / ${HIGH}.); }
// Distance to a cut, with the teeth of pinking shears.
// A cut that belongs to the sleeve ends at the seam under the arm.
float seam(vec2 v){ return dot(v, vec2(${SEAM.x}, ${SEAM.y})) - ${SEAM.c}; }
float edge(vec4 cut, float sleeve, vec2 v){ float along = dot(v, vec2(-cut.y, cut.x)), e = cut.z - dot(v, cut.xy) + cut.w * (abs(fract(along / .92) * 2. - 1.) - .5); return sleeve > .5 ? min(e, seam(v)) : e; }
float high(vec2 v){ return edge(uHigh, uSleeve.x, v); }
float low(vec2 v){ return -edge(uLow, uSleeve.y, v); }
`
const CLOTH = `${HEAD}
void main(){
  float px = uLook.y, a = high(p), b = low(p);
  if (min(a, b) < -px) discard;
  float m = smoothstep(.2, .8, texture(uMask, at(p)).r);
  m *= clamp(a / px + .5, 0., 1.) * clamp(b / px + .5, 0., 1.);
  if (m < .004) discard;
  float la = pow(texture(uA, at(p)).r, 2.2) * 1.3, lb = pow(texture(uB, at(p)).r, 2.2) * 1.3, l = mix(la, lb, uLook.x);
  l = pow(l / .8, 1.25) * .8;
  l *= 1. + (texture(uKnit, p / 3.1).r - .5) * .42;
  float raw = (1. - smoothstep(0., .22, min(a, b))) * uLook.w;
  // The woven label inside the collar is never dyed.
  vec3 dye = abs(p.x) < 2.28 && abs(p.y - 29.65) < 1.43 ? vec3(.86, .80, .68) : uTint;
  vec3 c = dye * l; c = mix(c, dye * l * .8 + .1, raw * .55);
  // Cotton scatters: the darkest folds stay coloured, the brightest go a little pale.
  c = mix(c, vec3(dot(c, vec3(.3, .55, .15))) * vec3(1.06, 1.02, .96), .07 + .1 * smoothstep(.7, 1.1, l));
  // Tailor's chalk: it catches on the ribs of the knit and skips between them.
  if (uChalk.w > .003 && (uSleeve.z < .5 || seam(p) > -.4)) {
    float grain = texture(uKnit, p / 3.1).r, patch_ = texture(uKnit, p.yx / 17. + .3).r, wide = max(.2, px * 1.5);
    float away = abs(dot(p, uChalk.xy) - uChalk.z + (patch_ - .4) * .12), along = fract(dot(p, vec2(-uChalk.y, uChalk.x)) / 2.6);
    float dash = smoothstep(.0, .06, along) * smoothstep(.74, .66, along);
    float dust = (1. - smoothstep(wide * .55, wide * 1.15, away)) * smoothstep(.12, .42, grain + patch_ * .25) + .16 * (1. - smoothstep(wide, wide * 4., away));
    c = mix(c, vec3(.90, .89, .84) * (.55 + .5 * l), clamp(dust * dash * uChalk.w, 0., .95));
  }
  color = vec4(pow(c * uLook.z, vec3(1. / 2.2)), 1.) * m;
}`
const SHADE = `${HEAD}
void main(){
  vec2 v = p; float wide = uLook.y, m = 0.;
  if (min(high(v), low(v)) < -wide * 1.6) discard;
  for (int i = 0; i < 9; i++) {
    float t = float(i) * 2.4, r = sqrt(float(i) / 9.) * wide; vec2 o = v + vec2(cos(t), sin(t)) * r;
    m += textureLod(uMask, at(o), uLook.x).r * smoothstep(-wide * .5, wide * .5, high(o)) * smoothstep(-wide * .5, wide * .5, low(o));
  }
  color = vec4(vec3(.17, .12, .08), 1.) * (m / 9.) * uLook.z;
}`
const FULL = `#version 300 es
in vec2 q; void main(){ gl_Position = vec4(q * 2. - 1., 0., 1.); }`
const TABLE = `#version 300 es
precision highp float; uniform vec3 uCam; uniform vec2 uSize; uniform sampler2D uLinen; uniform vec4 uLook; out vec4 color;
float hash(vec2 v){ return fract(sin(dot(v, vec2(12.9898, 78.233))) * 43758.5453); }
float soft(vec2 v){ vec2 i = floor(v), f = fract(v); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
void main(){
  vec2 s = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y), t = vec2(s.x - uCam.y, uCam.z - s.y) / uCam.x, n = s / uSize;
  float weave = texture(uLinen, t / 26.).r;
  float l = 1. + (weave - .5) * .20;
  // Folds left by the cupboard: the cloth was folded in four and has been smoothed out by hand.
  float fx = t.x - 47.5 - .5 * sin(t.y * .05), fy = t.y + 21. - .4 * sin(t.x * .06), gx = t.x + 52.;
  l += .030 * (exp(-pow(fx - .35, 2.) * 3.) - 1.25 * exp(-pow(fx + .35, 2.) * 3.)) + .028 * (exp(-pow(fy - .35, 2.) * 3.) - 1.25 * exp(-pow(fy + .35, 2.) * 3.)) + .024 * (exp(-pow(gx - .4, 2.) * 2.4) - 1.25 * exp(-pow(gx + .4, 2.) * 2.4));
  l += .010 * smoothstep(-9., 0., -abs(fx)) * sign(fx) + .010 * smoothstep(-9., 0., -abs(fy)) * sign(fy);
  l += .010 * (soft(t * .06 + 3.) + .5 * soft(t * .15) - .75);
  // One soft window at the upper left.
  float d = length((n - vec2(.36, .24)) * vec2(1., .82)); l *= 1.02 - .12 * smoothstep(.2, 1.15, d);
  // Leaves outside move in the light.
  float leaf = soft(t * .045 + vec2(uLook.x * .11, uLook.x * .05)) * .6 + soft(t * .09 - vec2(uLook.x * .07, 0.)) * .4;
  l *= .985 + .022 * smoothstep(.36, .70, leaf);
  vec3 c = min(vec3(.945, .926, .886) * l, 1.);
  color = vec4(c + (hash(s) - .5) / 255., 1.);
}`

const lin = (hex: string) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2) as [number, number, number]
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t)
/** One dyed cloth, washed out in three strengths, and the red edge that denim weavers put on their best cloth. */
export const CLOTHS = { shop: '#3f5f9c', road: '#7d97c4', factory: '#b9c7dd', worker: '#d8412f', band: '#b9c7dd' }
const DYE = lin(CLOTHS.shop)

/** Everything the page lays over the cloth, in pixels. */
export type Spots = {
  camera: Camera; pose: Pose; shape: Shape; w: number
  piece: Partial<Record<PieceId, Point>>
  /** The hole of the price tag, and where its string is tied. */
  tag: Point; tie: Point; turn: number; show: number
  tape: { x: number; low: number; high: number }
  /** The chalk on its line; `n` points away from the workers' cloth, `edge` is the far side of the shirt. */
  chalk: { at: Point; turn: number; n: Point; edge: number }
  /** Just below the workers' strip, and beside the new cloth at the hem. */
  strip: Point; band: Point
}
type Hooks = { onFrame: (spots: Spots) => void; onReady: () => void }

export class ClothScene {
  private gl: WebGL2RenderingContext
  private programs: Record<'cloth' | 'shade' | 'table', { id: WebGLProgram; at: Record<string, WebGLUniformLocation | null> }>
  private textures: WebGLTexture[] = []
  private raf = 0; private last = 0; private time = 0; private ready = false; private dead = false
  private size = { w: 1, h: 1, ratio: 1 }
  private clear = 0
  private goal: Pose; private pose: Pose; private cam: Camera = { k: 6, x: 0, y: 0 }
  private hang: Hang; private line = 0; private lineAt = 0
  private pointer = 0; private sway = 0.2
  private watch: ResizeObserver
  private snap = true

  constructor(private canvas: HTMLCanvasElement, private state: State, private hooks: Hooks, private still: boolean) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' })
    if (!gl) throw new Error('no webgl2')
    this.gl = gl
    this.goal = poseOf(state); this.pose = { ...this.goal }; this.hang = hangOf(state, 'wide')
    const make = (vertex: string, fragment: string) => {
      const id = gl.createProgram()!
      for (const [kind, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
        const shader = gl.createShader(kind)!
        gl.shaderSource(shader, text); gl.compileShader(shader); gl.attachShader(id, shader)
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? 'shader')
      }
      gl.bindAttribLocation(id, 0, 'q'); gl.linkProgram(id)
      const at: Record<string, WebGLUniformLocation | null> = {}
      for (const name of ['uTurn', 'uMove', 'uCam', 'uSize', 'uLow', 'uHigh', 'uTint', 'uLook', 'uA', 'uB', 'uMask', 'uKnit', 'uLinen', 'uChalk', 'uSleeve']) at[name] = gl.getUniformLocation(id, name)
      return { id, at }
    }
    this.programs = { cloth: make(QUAD, CLOTH), shade: make(QUAD, SHADE), table: make(FULL, TABLE) }
    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    this.tile(3, knit()); this.tile(4, linen())
    void Promise.all([lightA, lightB, maskUrl].map((url, unit) => this.load(unit, url))).then(() => {
      if (this.dead) return
      this.ready = true; this.wake(); hooks.onReady()
    }).catch(() => {})
    this.watch = new ResizeObserver(() => this.measure())
    this.watch.observe(canvas)
    document.addEventListener('visibilitychange', this.back)
    this.measure()
  }

  private bind(unit: number) {
    const { gl } = this, texture = gl.createTexture()!
    this.textures[unit] = texture
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, texture); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
  }
  private tile(unit: number, { data, size }: { data: Uint8Array; size: number }) {
    const { gl } = this
    this.bind(unit)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, size, size, 0, gl.RED, gl.UNSIGNED_BYTE, data)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.generateMipmap(gl.TEXTURE_2D)
    const sharp = gl.getExtension('EXT_texture_filter_anisotropic')
    if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 4)
  }
  private async load(unit: number, url: string) {
    const image = new Image()
    image.src = url; await image.decode()
    if (this.dead) return
    const { gl } = this
    this.bind(unit)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, image)
    for (const [name, value] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR]] as const) gl.texParameteri(gl.TEXTURE_2D, name, value)
    gl.generateMipmap(gl.TEXTURE_2D)
  }

  private measure() {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1, ratio = Math.min(2, window.devicePixelRatio || 1)
    if (w === this.size.w && h === this.size.h && ratio === this.size.ratio) return
    this.size = { w, h, ratio }
    this.canvas.width = Math.round(w * ratio); this.canvas.height = Math.round(h * ratio)
    this.snap = true
    this.wake()
  }
  /** Lower edge of the words, in pixels from the top; on an upright phone the shirt lies below them. */
  room(clear: number) { if (Math.abs(clear - this.clear) > 1) { this.clear = clear; this.wake() } }
  set(state: State) { this.state = state; this.goal = poseOf(state); this.wake() }
  setStill(still: boolean) { this.still = still; this.wake() }
  /** The light leans a little towards the hand. */
  lean(x: number) { this.pointer = x }
  private back = () => { if (!document.hidden) this.wake() }
  dispose() {
    document.removeEventListener('visibilitychange', this.back)
    this.dead = true; cancelAnimationFrame(this.raf); this.watch.disconnect()
    this.textures.forEach((texture) => this.gl.deleteTexture(texture))
    // React may take a canvas away and give it straight back, and a lost context does not return: let go only once the page is gone.
    const { canvas, gl } = this
    setTimeout(() => { if (!canvas.isConnected) gl.getExtension('WEBGL_lose_context')?.loseContext() }, 0)
  }

  private wake() { if (!this.raf && !this.dead) { this.last = 0; this.raf = requestAnimationFrame(this.tick) } }
  private tick = (now: number) => {
    this.raf = 0
    const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 0.016
    this.last = now
    const quiet = this.still || worldPrefersReducedMotion(), moving = this.step(dt, quiet || this.snap)
    this.snap = false
    if (!quiet && !isWorldPaused()) this.time += dt
    this.draw()
    if (!this.dead && !document.hidden && (moving || (!quiet && !isWorldPaused()))) this.raf = requestAnimationFrame(this.tick)
    else if (!this.dead) setTimeout(() => { if (!document.hidden && !quiet) this.wake() }, 600)
  }
  /** Eases everything towards where it should be. Says whether anything is still on its way. */
  private step(dt: number, jump: boolean) {
    const { w, h } = this.size, to = cameraOf(this.state, w, h, this.clear)
    let left = 0
    const ease = (a: number, b: number, rate: number, unit: number) => { const v = jump ? b : a + (b - a) * (1 - Math.exp(-rate * dt)); left = Math.max(left, Math.abs(b - v) / unit); return left && Math.abs(b - v) / unit < 0.002 ? b : v }
    // Scale and place are eased as one zoom, so the shirt does not swing while the camera moves in.
    const c = this.cam, k = ease(c.k, to.k, 4.2, to.k), share = Math.abs(to.k - c.k) < 1e-6 ? 1 - Math.exp(-4.2 * dt) : (k - c.k) / (to.k - c.k)
    this.cam = jump ? to : { k, x: c.x + (to.x - c.x) * share, y: c.y + (to.y - c.y) * share }
    left = Math.max(left, Math.abs(this.cam.x - to.x) / 400, Math.abs(this.cam.y - to.y) / 400)
    const p = this.pose, g = this.goal
    this.pose = {
      price: ease(p.price, g.price, 9, 30), strip: ease(p.strip, g.strip, this.state.at === 'guess' && !this.state.told ? 16 : 4.4, 4), extra: ease(p.extra, g.extra, 3, 0.3), band: ease(p.band, g.band, 3, 1.3),
      apart: ease(p.apart, g.apart, 4.2, 1), lift: ease(p.lift, g.lift, 2.6, 1), shade: ease(p.shade, g.shade, 5, 1), red: ease(p.red, g.red, 7, 1),
    }
    const hang = hangOf(this.state, shapeOf(w, h)), rate = this.state.at === 'raise' ? 18 : 6
    this.hang = { x: ease(this.hang.x, hang.x, rate, 40), y: ease(this.hang.y, hang.y, rate, 40), tx: ease(this.hang.tx, hang.tx, rate, 40), ty: ease(this.hang.ty, hang.ty, rate, 40), turn: ease(this.hang.turn, hang.turn, rate, 30), show: ease(this.hang.show, hang.show, 9, 1) }
    // The visitor's own line stays on the cloth after the answer.
    const { at, told, guess } = this.state, drawn = at === 'guess' && (!told || guess !== null)
    this.line = ease(this.line, drawn ? 1 : 0, 6, 1)
    if (at === 'guess') this.lineAt = told ? (guess ?? this.lineAt) : this.pose.strip
    // The strip never holds less than what was added to it.
    this.pose.strip = Math.max(this.pose.strip, this.pose.extra + 0.02)
    this.sway += (0.17 + 0.1 * Math.sin(this.time * 0.35) + this.pointer * 0.22 - this.sway) * (1 - Math.exp(-3 * dt))
    return left > 0.002
  }

  private draw() {
    const { gl, size: { w, h, ratio }, cam, pose } = this
    gl.viewport(0, 0, this.canvas.width, this.canvas.height)
    const table = this.programs.table
    gl.useProgram(table.id)
    gl.uniform3f(table.at.uCam, cam.k * ratio, cam.x * ratio, cam.y * ratio); gl.uniform2f(table.at.uSize, w * ratio, h * ratio)
    gl.uniform1i(table.at.uLinen, 4); gl.uniform4f(table.at.uLook, this.time, 0, 0, 0)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    const pieces = piecesOf(pose)
    if (this.ready) {
      const whole: Piece = { ...pieces.find((piece) => piece.id === 'shop')!, low: null, high: null }, open = Math.min(1, pose.apart * 9)
      if (open < 1) { this.shadow(whole, 1 - open, 1); }
      for (const piece of pieces) {
        const alone = piece.id === 'band' ? Math.min(1, pose.band * 2) : piece.id === 'worker' ? Math.max(open, Math.min(1, pose.lift * 3), Math.min(1, pose.extra * 8), Math.min(1, (pose.price - PRICE) / 3)) : open
        if (alone > 0.01) this.shadow(piece, alone, piece.id === 'worker' && pose.lift > 0 ? 1 + pose.lift * 0.5 : 1)
        this.cloth(piece, open)
      }
    }
    this.hooks.onFrame(this.spots(pieces))
  }
  private put(program: { id: WebGLProgram; at: Record<string, WebGLUniformLocation | null> }, piece: Piece, low: Cut | null, dx = 0, dy = 0, teeth = 0.34) {
    const { gl, size: { w, h }, cam } = this, { place } = piece, at = program.at
    gl.useProgram(program.id)
    gl.uniform4f(at.uTurn, Math.cos(place.turn), Math.sin(place.turn), place.scale, 0); gl.uniform4f(at.uMove, place.px, place.py, place.x + dx, place.y + dy)
    gl.uniform3f(at.uCam, cam.k, cam.x, cam.y); gl.uniform2f(at.uSize, w, h)
    const straight = (cut: Cut | null, own: boolean) => (own ? 0 : cut ? teeth : 0)
    const upper = piece.high, plain = piece.id === 'worker' || piece.id === 'band'
    gl.uniform4f(at.uHigh, upper?.x ?? 0, upper?.y ?? 0, upper?.c ?? 1, straight(upper, plain))
    gl.uniform4f(at.uLow, low?.x ?? 0, low?.y ?? 0, low?.c ?? -1, straight(low, piece.id === 'factory' || !!(low && low.c === this.firstCut)))
    const chalk = sleeveCut(Math.min(1, this.lineAt / PRICE))
    gl.uniform4f(at.uChalk, chalk.x, chalk.y, chalk.c, this.line); gl.uniform3f(at.uSleeve, upper?.sleeve ? 1 : 0, low?.sleeve ? 1 : 0, chalk.sleeve ? 1 : 0)
    gl.uniform1i(at.uA, 0); gl.uniform1i(at.uB, 1); gl.uniform1i(at.uMask, 2); gl.uniform1i(at.uKnit, 3)
  }
  private firstCut = 0
  private shadow(piece: Piece, strength: number, height: number) {
    const { gl } = this, program = this.programs.shade, scale = piece.place.scale
    // Close and dark under the edge, wide and faint further out; the window is at the upper left.
    for (const [dx, dy, wide, level, dark] of [[0.22, -0.28, 0.5, 2, 0.34], [0.95, -1.35, 2.3, 4, 0.30]] as const) {
      this.put(program, piece, piece.low, dx * height, dy * height)
      gl.uniform4f(program.at.uLook, level, (wide * height) / scale, dark * strength, 0)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }
  }
  private cloth(piece: Piece, open: number) {
    const { gl, cam, size, pose } = this, program = this.programs.cloth
    this.firstCut = piece.id === 'factory' ? piece.low?.c ?? 0 : this.firstCut
    // While the shirt is whole each piece reaches a little under the next, so that no seam shows the table.
    const low = piece.low && open < 1 ? { ...piece.low, c: piece.low.c - 0.7 * (1 - open) } : piece.low
    this.put(program, piece, low)
    const tint = piece.id === 'worker' ? mix(mix(DYE, lin(CLOTHS.factory), pose.shade), lin(CLOTHS.worker), pose.red) : piece.id === 'band' ? lin(CLOTHS.band) : mix(DYE, lin(CLOTHS[piece.id]), pose.shade)
    gl.uniform3f(program.at.uTint, tint[0] * 1.24, tint[1] * 1.24, tint[2] * 1.24)
    gl.uniform4f(program.at.uLook, this.sway, 1 / (cam.k * size.ratio * piece.place.scale), 1, piece.id === 'worker' || piece.id === 'band' ? 1 : open)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }

  private spots(pieces: Piece[]): Spots {
    const { cam, pose, hang, size: { w, h } } = this, worker = pieces.find((piece) => piece.id === 'worker')!, shape = shapeOf(w, h), tape = TAPE[shape]
    const line = Math.min(1, this.lineAt / PRICE), cut = sleeveCut(line), { at, from, to } = handleOf(this.lineAt), a = toScreen(cam, from), b = toScreen(cam, to)
    const [x, low] = toScreen(cam, [tape.x, tape.low]), [, high] = toScreen(cam, [tape.x, tape.high])
    return {
      camera: cam, pose, shape, w,
      piece: Object.fromEntries(pieces.map((piece) => [piece.id, toScreen(cam, centreOf(piece))])),
      tag: toScreen(cam, [hang.x, hang.y]), tie: toScreen(cam, [hang.tx, hang.ty]), turn: hang.turn, show: hang.show,
      tape: { x, low, high },
      chalk: { at: toScreen(cam, at), turn: (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI - 90, n: [cut.x, -cut.y], edge: toScreen(cam, [25, 0])[0] },
      band: toScreen(cam, [-27.6, HEM - 1.7]),
      strip: toScreen(cam, transform(worker.place, [-34.6, 2.2])),
    }
  }
  /** Which cloth lies under a point of the screen, and where on the pattern. */
  under(x: number, y: number): { id: PieceId; at: Point } | null {
    const point = toTable(this.cam, x, y)
    for (const piece of piecesOf(this.pose).reverse()) {
      const at = back(piece.place, point), margin = piece.id === 'worker' ? 1.6 : 0
      if ((!piece.high || holds(piece.high, at, margin)) && (!piece.low || !holds(piece.low, at)) && at[0] > -42 && at[0] < 42 && at[1] > -36.5 && at[1] < 35.5) return { id: piece.id, at }
    }
    return null
  }
  /** The same for a hand that holds the scissors and may have left the cloth. */
  pattern(x: number, y: number): Point { return toTable(this.cam, x, y) }
  capture() { this.draw(); return this.canvas.toDataURL('image/jpeg', 0.9) }
}

/** A square of fine jersey: little V-shaped stitches in columns, each a bit different from the next. */
function knit(size = 256, columns = 42, rows = 56) {
  const data = new Uint8Array(size * size), random = noise(7), lanes = Array.from({ length: columns }, () => random()), lines = Array.from({ length: rows }, () => random())
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = (x / size) * columns, v = (y / size) * rows, i = Math.floor(u), f = Math.abs(u - i - 0.5) * 2, w = v + f * 0.8, row = Math.floor(w) % rows
    const loop = Math.sin((w - Math.floor(w)) * Math.PI), groove = Math.min(1, (1 - f) * 2.4) * Math.min(1, f * 3 + 0.45)
    data[y * size + x] = Math.max(0, Math.min(255, 255 * (0.2 + 0.5 * loop * groove + 0.13 * lanes[i] + 0.1 * lines[row] + 0.07 * random())))
  }
  return { data, size }
}
/** Washed linen: threads of uneven thickness crossing over and under, here and there a slub. */
function linen(size = 512, threads = 172) {
  const data = new Uint8Array(size * size), random = noise(3)
  const strand = () => { const base = random(), slub = random() > 0.8 ? 0.5 : 0, at = random() * size, long = 24 + random() * 70; return { base, slub, at, long, phase: random() * 6 } }
  const warp = Array.from({ length: threads }, strand), weft = Array.from({ length: threads }, strand)
  const tone = (s: ReturnType<typeof strand>, along: number) => { const d = Math.abs(((along - s.at + size * 1.5) % size) - size / 2); return 0.34 + 0.34 * s.base + s.slub * Math.exp(-((d / s.long) ** 2)) + 0.05 * Math.sin((along / size) * 12.566 + s.phase) }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = (x / size) * threads, v = (y / size) * threads, i = Math.floor(u), j = Math.floor(v), over = (i + j) % 2 === 0
    const round = Math.sin((over ? u - i : v - j) * Math.PI)
    data[y * size + x] = Math.max(0, Math.min(255, 255 * (0.1 + 0.62 * (over ? tone(warp[i], y) : tone(weft[j], x)) * (0.72 + 0.28 * round) + 0.12 + 0.05 * random())))
  }
  return { data, size }
}
function noise(seed: number) { let n = seed; return () => { n = (n * 16807) % 2147483647; return n / 2147483647 } }
