/** Draws the picture: loads the painted valley, keeps the clouds at a size the computer can manage, and moves things smoothly. */
import { clamp, journey, layout, mix, ramp, skyAt, sunshine, townAt, wind, type Kind, type Layout } from './model'
import { CELLS, CLOUDS, GLASS, NOISE, SHAPE, SIDE, SKY, SMOKE, SMOKE_VERTEX, VERTEX, WALL } from './shaders'
import { CHIMNEYS, STRIP, VIEW } from './valley'
import { strain } from '~/lib/frame-pace'

export type Place = 'side' | 'window'
export type Pose = { place: Place; kind: Kind; s: number; /** The first picture has the town further to the right, clear of the title. */ open?: boolean }
/** What is on the screen in this frame, for the words and buttons that follow it. */
export type Shown = Layout & { place: Place; kind: Kind; s: number; foot: number; town: number; blend: number }

const BLOCK = 64
/** Cloud pixels for each pixel of the page along one side, and steps through the cloud. */
const LEVELS = [[1, 60], [.82, 54], [.66, 46], [.52, 40], [.4, 34], [.3, 28]] as const
const PUFFS = 14

type Program = { id: WebGLProgram; at: (name: string) => WebGLUniformLocation | null }
type Target = { frame: WebGLFramebuffer; image: WebGLTexture; width: number; height: number }

export class Picture {
  private gl: WebGL2RenderingContext
  private programs = new Map<string, Program>()
  private images: Record<string, WebGLTexture> = {}
  private noise: WebGLTexture
  private clouds: Target[] = []
  /** The solid form of the cold front's cloud, and how grown it was when last worked out. */
  private shape: WebGLTexture | null = null
  private shaped = -1
  private scene: Target | null = null
  private raf = 0
  private last = 0
  private time = 40
  private age = 0
  private level = 1
  private late = 0
  private counted = 0
  private settle = 30
  private fresh = true
  private wide = 0
  private slide = 0
  private flash = 0
  private nextFlash = 3
  private lastFoot = 0
  private lastWall = 0
  private puffs = new Float32Array(CHIMNEYS.length * PUFFS * 4)
  private smoke: { x: number; y: number; age: number }[] = []
  private buffer: WebGLBuffer
  private arrays: WebGLVertexArrayObject
  private empty: WebGLVertexArrayObject
  private half = false
  private gone = false
  /** Where the picture is, and what it is on its way from. `t` runs from 0 to 1. */
  private now = { s: 0, blend: 0, town: 0, grow: 1 }
  private from = { s: 0, blend: 0, town: 0, grow: 1 }
  private t = 1
  private long = 1.3
  pose: Pose
  /** No drifting, no lightning, no camera moves. */
  still = false
  /** Called once a frame, after drawing. */
  after: (shown: Shown) => void = () => {}
  /** Called when lightning strikes, 0 far away to 1 overhead. */
  thunder: (near: number) => void = () => {}

  constructor(private canvas: HTMLCanvasElement, pose: Pose, private art: { stripSun: string; stripDull: string; stripExtra: string; viewSun: string; viewDull: string; viewExtra: string }) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' })
    if (!gl) throw new Error('WebGL2 is not available')
    this.gl = gl; this.pose = pose
    this.half = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float'); gl.getExtension('OES_texture_half_float_linear')
    this.noise = this.makeNoise(); this.empty = gl.createVertexArray()!
    this.buffer = gl.createBuffer()!; this.arrays = gl.createVertexArray()!; gl.bindVertexArray(this.arrays); gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer); gl.bufferData(gl.ARRAY_BUFFER, this.puffs.byteLength, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null)
    if (typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches) this.level = 2
    this.now = this.goal(); this.load('strip')
    canvas.addEventListener('webglcontextlost', this.lost)
  }

  start() { cancelAnimationFrame(this.raf); this.last = 0; this.raf = requestAnimationFrame(this.frame) }

  stop() {
    this.gone = true; cancelAnimationFrame(this.raf); this.canvas.removeEventListener('webglcontextlost', this.lost)
    // The page may put a new picture on the same canvas at once, so the context itself stays usable.
    const { gl } = this; for (const image of [this.noise, this.shape, ...Object.values(this.images)]) gl.deleteTexture(image)
    for (const target of [...this.clouds, this.scene]) if (target) { gl.deleteTexture(target.image); gl.deleteFramebuffer(target.frame) }
    for (const { id } of this.programs.values()) gl.deleteProgram(id)
    gl.deleteBuffer(this.buffer); gl.deleteVertexArray(this.arrays); gl.deleteVertexArray(this.empty)
  }

  /** Go to a pose. `seconds` 0 jumps there; a hand that drags jumps too. */
  go(pose: Pose, seconds = 0) {
    const place = this.pose.place !== pose.place; this.pose = pose; if (pose.place === 'window') this.load('view')
    if (place) { this.fresh = true; this.settle = 30 }
    if (seconds <= 0 || this.still || place) { this.t = 1; this.now = this.goal(); return }
    this.from = { ...this.now }; this.t = 0; this.long = seconds
  }

  /** Draws once more and hands the picture over, for a share card. */
  capture = () => { try { this.draw(0); return this.canvas.toDataURL('image/jpeg', .9) } catch { return null } }

  private lost = (event: Event) => { event.preventDefault(); cancelAnimationFrame(this.raf) }

  private goal() {
    const l = layout(this.canvas.clientWidth || 1, this.canvas.clientHeight || 1)
    // The cloud grows as the front is pushed; in the first picture it stands ready.
    const { open, kind, s } = this.pose, grow = open || kind === 'warm' ? 1 : ramp(journey('cold', l)[0] - 30, -30, s)
    return { s, blend: kind === 'warm' ? 1 : 0, town: townAt(open ? 'open' : kind, l) / l.width, grow }
  }

  private program(name: string, fragment: string, vertex = VERTEX): Program {
    const known = this.programs.get(name); if (known) return known
    const { gl } = this, id = gl.createProgram()!
    for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(kind)!; gl.shaderSource(shader, source); gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(`${name}: ${gl.getShaderInfoLog(shader)}`)
      gl.attachShader(id, shader)
    }
    gl.linkProgram(id); if (!gl.getProgramParameter(id, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`${name}: ${gl.getProgramInfoLog(id)}`)
    const places = new Map<string, WebGLUniformLocation | null>()
    const made = { id, at: (key: string) => { if (!places.has(key)) places.set(key, gl.getUniformLocation(id, key)); return places.get(key)! } }
    this.programs.set(name, made); return made
  }

  private makeNoise() {
    const { gl } = this, image = gl.createTexture()!, frame = gl.createFramebuffer()!, p = this.program('noise', NOISE)
    gl.bindTexture(gl.TEXTURE_3D, image); gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RGBA8, BLOCK, BLOCK, BLOCK)
    for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT], [gl.TEXTURE_WRAP_R, gl.REPEAT]]) gl.texParameteri(gl.TEXTURE_3D, key, value)
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.viewport(0, 0, BLOCK, BLOCK); gl.useProgram(p.id); gl.uniform1f(p.at('uSize'), BLOCK)
    for (let i = 0; i < BLOCK; i++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, image, 0, i); gl.uniform1f(p.at('uLayer'), (i + .5) / BLOCK); gl.drawArrays(gl.TRIANGLES, 0, 3) }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(frame); return image
  }

  private form(common: Record<string, number | readonly number[]>) {
    const { gl } = this, [w, h, n] = CELLS, grow = this.now.grow
    if (this.now.blend > .995 || (this.shape && Math.abs(grow - this.shaped) < .0015)) return
    if (!this.shape) {
      this.shape = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_3D, this.shape); gl.texStorage3D(gl.TEXTURE_3D, 1, this.half ? gl.RGBA16F : gl.RGBA8, w, h, n)
      for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_3D, key, value)
    }
    const frame = gl.createFramebuffer()!, p = this.program('shape', SHAPE); gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.viewport(0, 0, w, h)
    this.use(p, { ...common, uKind: 0, uCells: CELLS }, {})
    for (let i = 0; i < n; i++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.shape, 0, i); gl.uniform1f(p.at('uLayer'), i); gl.drawArrays(gl.TRIANGLES, 0, 3) }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(frame); this.shaped = grow
  }

  private load(set: 'strip' | 'view') {
    const { gl } = this
    for (const part of ['Sun', 'Dull', 'Extra'] as const) {
      const key = `${set}${part}` as keyof typeof this.art; if (this.images[key]) continue
      const image = this.images[key] = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, image); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]))
      const picture = new Image(); picture.crossOrigin = 'anonymous'; picture.decoding = 'async'
      picture.onload = () => {
        if (this.gone) return
        gl.bindTexture(gl.TEXTURE_2D, image); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture); gl.generateMipmap(gl.TEXTURE_2D)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      }
      picture.src = this.art[key]
    }
  }

  private target(old: Target | null | undefined, width: number, height: number, fine: boolean, mips = false): Target {
    if (old && old.width === width && old.height === height) return old
    const { gl } = this; if (old) { gl.deleteFramebuffer(old.frame); gl.deleteTexture(old.image) }
    const image = gl.createTexture()!, frame = gl.createFramebuffer()!; gl.bindTexture(gl.TEXTURE_2D, image)
    gl.texStorage2D(gl.TEXTURE_2D, mips ? Math.floor(Math.log2(Math.max(width, height))) + 1 : 1, fine ? gl.RGBA16F : gl.RGBA8, width, height)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, image, 0)
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE && fine) { gl.deleteFramebuffer(frame); gl.deleteTexture(image); this.half = false; return this.target(null, width, height, false, mips) }
    this.fresh = true; return { frame, image, width, height }
  }

  private use(p: Program, numbers: Record<string, number | readonly number[]>, images: Record<string, WebGLTexture>) {
    const { gl } = this; gl.useProgram(p.id)
    for (const key in numbers) {
      const at = p.at(key), v = numbers[key]; if (!at) continue
      if (typeof v === 'number') { if (key === 'uSteps') gl.uniform1i(at, v); else gl.uniform1f(at, v) } else if (v.length === 2) gl.uniform2f(at, v[0], v[1]); else if (v.length === 3) gl.uniform3f(at, v[0], v[1], v[2]); else gl.uniform4f(at, v[0], v[1], v[2], v[3])
    }
    let unit = 0
    for (const key in images) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(key === 'uNoise' || key === 'uShape' ? gl.TEXTURE_3D : gl.TEXTURE_2D, images[key]); gl.uniform1i(p.at(key), unit++) }
  }

  private frame = (stamp: number) => {
    this.raf = requestAnimationFrame(this.frame)
    const dt = this.last ? Math.min((stamp - this.last) / 1000, .1) : .016; this.last = stamp
    if (!this.canvas.clientWidth || !this.canvas.clientHeight) return
    this.watch(dt); this.draw(dt)
  }

  /** Fewer cloud pixels when frames come late. */
  private watch(dt: number) {
    if (this.settle-- > 0 || '__film' in globalThis) return
    this.counted++; if (strain(dt) > .0205) this.late++
    if (this.counted < 40) return
    if (this.late > 11 && this.level < LEVELS.length - 1) { this.level++; this.settle = 20 }
    this.counted = this.late = 0
  }

  private draw(dt: number) {
    const { gl, canvas } = this, l = layout(canvas.clientWidth, canvas.clientHeight), { width, height } = l
    const ratio = Math.min(devicePixelRatio || 1, 2, Math.sqrt((this.level > 3 ? 1.6e6 : 3.4e6) / (width * height))), w = Math.round(width * ratio), h = Math.round(height * ratio)
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; if (this.t >= 1) this.now = this.goal() }
    if (this.wide !== width) { this.wide = width; this.now = this.goal(); this.t = 1; this.fresh = true }
    const step = this.still ? 0 : dt; this.time += step; this.age++
    const goal = this.goal()
    if (this.t < 1) { this.t = Math.min(1, this.t + dt / this.long); const k = ramp(0, 1, this.t); for (const key of ['s', 'blend', 'town', 'grow'] as const) this.now[key] = mix(this.from[key], goal[key], k) } else this.now = goal
    const { s, blend } = this.now, town = this.now.town * width, foot = town + s * l.along, moved = foot - this.lastFoot; this.lastFoot = foot
    if (!this.fresh) this.slide += moved / l.up
    this.strike(step, s)
    const shown: Shown = { ...l, place: this.pose.place, kind: this.pose.kind, s, foot, town, blend }
    const common = { uView: [width, height], uTime: this.time, uGround: l.ground, uUp: l.up, uFoot: foot, uTown: town, uKind: blend, uAge: this.age % 64, uFlash: this.flash, uGrow: this.now.grow }
    gl.disable(gl.BLEND); gl.bindVertexArray(this.empty)
    if (this.pose.place === 'side') this.side(l, w, h, ratio, foot, town, moved, common, step); else this.window(l, w, h, common)
    this.fresh = false; this.after(shown)
  }

  private side(l: Layout, w: number, h: number, ratio: number, foot: number, town: number, moved: number, common: Record<string, number | readonly number[]>, step: number) {
    const { gl } = this, [share, steps] = LEVELS[this.level], cw = Math.round(l.width * share * (l.tall ? 1.25 : 1)), ch = Math.round(l.height * share * (l.tall ? 1.25 : 1)), { blend, s } = this.now
    const a = this.target(this.clouds[0], cw, ch, this.half), b = this.target(this.clouds[1], cw, ch, this.half); this.clouds = [b, a]
    const keep = this.fresh ? 0 : this.t < 1 ? .55 : Math.abs(moved) > .3 ? .66 : .9, puffs = mix(mix(1, .75, blend), .8, ramp(0, 200, s))
    this.form(common); gl.bindFramebuffer(gl.FRAMEBUFFER, b.frame); gl.viewport(0, 0, cw, ch)
    this.use(this.program('clouds', CLOUDS), { ...common, uRes: [cw, ch], uPuffs: puffs, uSteps: steps, uShift: [-moved / l.width, 0], uKeep: keep }, { uNoise: this.noise, uShape: this.shape ?? this.noise, uBefore: a.image }); gl.drawArrays(gl.TRIANGLES, 0, 3)
    const sw = l.strip * STRIP.aspect
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h)
    const strip = [town - sw * STRIP.town, l.ground - l.strip * STRIP.ground, sw, l.strip] as const, blow = mix(wind('cold', s), wind('warm', s), blend)
    this.use(this.program('side', SIDE), { ...common, uRes: [w, h], uStrip: strip, uSlide: this.slide, uPuffs: puffs, uWind: blow, uLine: 1 }, { uNoise: this.noise, uClouds: b.image, uSunny: this.images.stripSun, uDull: this.images.stripDull, uExtra: this.images.stripExtra }); gl.drawArrays(gl.TRIANGLES, 0, 3)
    this.blow(step, blow, strip, ratio, l, mix(sunshine('cold', s), sunshine('warm', s), blend))
  }

  /** Every puff keeps the wind it met on its way, so the plume bends when the wind turns. */
  private blow(step: number, wind: number, strip: readonly number[], ratio: number, l: Layout, light: number) {
    const { gl, puffs, smoke } = this, life = 5.4, size = l.strip / 400
    if (!smoke.length) for (let i = 0; i < CHIMNEYS.length * PUFFS; i++) { const age = life * ((i % PUFFS) + (i * .37) % 1) / PUFFS; smoke.push({ x: wind * 15 * age, y: 16 * age, age }) }
    smoke.forEach((p, i) => {
      p.age += step; if (p.age > life) { p.age -= life; p.x = p.y = 0 }
      const k = p.age / life; p.x += step * wind * (7 + 21 * k) * (1 + .4 * Math.sin(i)); p.y += step * (18 - 11 * k) * (1 - .35 * Math.abs(wind) * k)
      const [u, v] = CHIMNEYS[Math.floor(i / PUFFS)], j = i * 4
      puffs[j] = strip[0] + u * strip[2] + p.x * size + Math.sin(i * 2.1 + p.age) * 1.6 * k; puffs[j + 1] = strip[1] + v * strip[3] - p.y * size; puffs[j + 2] = (4 + 21 * k) * size; puffs[j + 3] = .34 * ramp(0, .06, k) * (1 - ramp(.35, 1, k))
    })
    const p = this.program('smoke', SMOKE, SMOKE_VERTEX), tone = mix(.62, .97, clamp(light)); gl.useProgram(p.id); gl.uniform2f(p.at('uView'), l.width, l.height); gl.uniform1f(p.at('uDpr'), ratio); gl.uniform3f(p.at('uTint'), tone, tone * .985, tone * .96)
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(this.arrays); gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer); gl.bufferSubData(gl.ARRAY_BUFFER, 0, puffs); gl.drawArrays(gl.POINTS, 0, smoke.length); gl.bindVertexArray(this.empty); gl.disable(gl.BLEND)
  }

  private window(l: Layout, w: number, h: number, common: Record<string, number | readonly number[]>) {
    const { gl } = this, { width, height, tall, low } = l, k = [1, .9, .75, .6, .5, .4][this.level], sw = Math.round(w * k), sh = Math.round(h * k), sky = skyAt(this.pose.kind, this.now.s)
    const lens = tall ? height * .57 : Math.max(width * .63, height * (low ? 1.2 : .98)), eye = height * (tall ? .64 : low ? .66 : .64), pane = lens / VIEW.lens
    const sun = tall ? [-.02, .40] : [.19, .385]
    // The wall of cloud is drawn small and gathered over several frames, like the clouds of the side view.
    const share = LEVELS[this.level][0] * (tall ? 1.25 : 1), cw = Math.round(width * share), ch = Math.round(height * share), a = this.target(this.clouds[0], cw, ch, this.half), b = this.target(this.clouds[1], cw, ch, this.half), lenses = [width / 2, eye, lens, 0], moved = Math.abs(sky.wall - this.lastWall) / Math.max(4, Math.abs(sky.wall)); this.clouds = [b, a]; this.lastWall = sky.wall
    gl.bindFramebuffer(gl.FRAMEBUFFER, b.frame); gl.viewport(0, 0, cw, ch)
    if (sky.wall < 420 && sky.wall > -34) { this.use(this.program('wall', WALL), { ...common, uRes: [cw, ch], uLens: lenses, uWall: sky.wall, uKeep: this.fresh ? 0 : moved > .004 ? .6 : .9, uSteps: LEVELS[this.level][1] - 8 }, { uNoise: this.noise, uBefore: a.image }); gl.drawArrays(gl.TRIANGLES, 0, 3) }
    this.scene = this.target(this.scene, sw, sh, false, true); gl.bindFramebuffer(gl.FRAMEBUFFER, this.scene.frame); gl.viewport(0, 0, sw, sh)
    this.use(this.program('sky', SKY), { ...common, uRes: [sw, sh], uLens: lenses, uWall: sky.wall, uPuffs: sky.puffs, uCirrus: sky.cirrus, uVeil: sky.veil, uAlto: sky.alto, uNimbo: sky.nimbo, uRain: sky.rain, uSun: sky.sun, uSunAt: sun, uPane: [width / 2 - pane / 2, eye - pane * VIEW.aspect * VIEW.horizon, pane, pane * VIEW.aspect] }, { uNoise: this.noise, uClouds: b.image, uSunny: this.images.viewSun, uDull: this.images.viewDull, uExtra: this.images.viewExtra }); gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.bindTexture(gl.TEXTURE_2D, this.scene.image); gl.generateMipmap(gl.TEXTURE_2D)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h)
    this.use(this.program('glass', GLASS), { ...common, uRes: [w, h], uWet: clamp(sky.rain * 1.1), uSun: sky.sun }, { uNoise: this.noise, uScene: this.scene.image }); gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  /** A soft flash inside the cloud now and then, never two close together. */
  private strike(step: number, s: number) {
    this.flash *= Math.exp(-step * 5.5); if (this.flash < .004) this.flash = 0
    if (!step || this.pose.kind !== 'cold') return
    const near = ramp(-150, -10, s) * (1 - ramp(70, 130, s)); if (near < .05) return
    this.nextFlash -= step * (.4 + .6 * near); if (this.nextFlash > 0) return
    this.nextFlash = 5 + 6 * Math.random(); this.flash = .5 + .4 * near; this.thunder(near)
  }
}
