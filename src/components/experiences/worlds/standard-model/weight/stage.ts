/**
 * The one picture behind the words: a bathroom scale, the way down through the foot on it, one proton, and the scale
 * again with that proton over it. Everything moves on a clock of its own; the page only says where to be.
 */
import frame from './art/frame.json'
import { FAR, kgAt, levelAt, NEAR, SECONDS, widthAt, type Level } from './journey'
import { PICTURE, PROTON, VERTEX } from './shaders'
import { bodyKg } from './weight-model'

export type Scene = 'scale' | 'dive' | 'take' | 'full'
export type Room = { left: number; top: number; right: number; bottom: number }
export type Places = { dial: [number, number, number]; bottle: [number, number]; ball: [number, number, number] }
export type Art = Record<'day' | 'bare' | 'lit' | 'near' | 'skin1' | 'skin2' | 'cell1' | 'cell2' | 'crowd' | 'water1' | 'water2', string>

/** Metres across the bathroom picture at the floor; the same number as in tools/bath.py. */
const REGION = 1.92, PROTON_RADIUS = 0.84e-15
const PLATES = [['near', 0.125 * REGION], ['skin1', 3.4e-2], ['skin2', 2.4e-3], ['cell1', 1.5e-4], ['cell2', 1.4e-5], ['crowd', 1e-7], ['water1', 5e-9], ['water2', 8e-10]] as const
/** What has to be in view: left, bottom, right, top in metres round the middle of the platform. */
const ALONE = [-0.172, -0.170, 0.172, 0.318], WITH_BOTTLE = [-0.172, -0.170, 0.285, 0.318]

const clamp = (x: number, a = 0, b = 1) => Math.min(Math.max(x, a), b)
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const mix = (a: number, b: number, t: number) => a + (b - a) * t

function noise(size = 40) {
  // Three channels of tileable value noise, each the sum of three sizes.
  const data = new Uint8Array(size ** 3 * 4)
  let seed = 7; const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let ch = 0; ch < 3; ch++) {
    const sum = new Float32Array(size ** 3)
    for (const [cells, weight] of [[5, 0.56], [10, 0.29], [20, 0.15]] as const) {
      const grid = Float32Array.from({ length: cells ** 3 }, random), at = (x: number, y: number, z: number) => grid[(x % cells) + cells * ((y % cells) + cells * (z % cells))]
      const line = Array.from({ length: size }, (_, i) => { const f = i / size * cells, k = Math.floor(f), t = f - k; return [k, t * t * (3 - 2 * t)] as const })
      let n = 0
      for (const [z, w] of line) for (const [y, v] of line) for (const [x, u] of line) {
        const low = mix(mix(at(x, y, z), at(x + 1, y, z), u), mix(at(x, y + 1, z), at(x + 1, y + 1, z), u), v), high = mix(mix(at(x, y, z + 1), at(x + 1, y, z + 1), u), mix(at(x, y + 1, z + 1), at(x + 1, y + 1, z + 1), u), v)
        sum[n++] += mix(low, high, w) * weight
      }
    }
    let least = 1, most = 0; for (const s of sum) { least = Math.min(least, s); most = Math.max(most, s) }
    for (let i = 0; i < sum.length; i++) data[i * 4 + ch] = Math.round(((sum[i] - least) / (most - least)) * 255)
  }
  return data
}

/** Eight protons and eight neutrons pushed together. The first one is the proton the dive goes into: in front, in the middle. */
export function oxygenNucleus(): { x: number; y: number; z: number; proton: boolean }[] {
  const near = 1.62, balls = Array.from({ length: 16 }, (_, i) => { const a = i * 2.399, h = 1 - (2 * i + 1) / 16, r = Math.sqrt(1 - h * h) * 3; return { x: Math.cos(a) * r, y: Math.sin(a) * r, z: h * 3, proton: i % 2 === 0 } })
  for (let step = 0; step < 500; step++) {
    for (const b of balls) { b.x *= 0.985; b.y *= 0.985; b.z *= 0.985 }
    for (let i = 0; i < 16; i++) for (let j = i + 1; j < 16; j++) {
      const a = balls[i], b = balls[j], dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.hypot(dx, dy, dz) || 1e-6
      if (d < near) { const k = (near - d) / d / 2; a.x -= dx * k; a.y -= dy * k; a.z -= dz * k; b.x += dx * k; b.y += dy * k; b.z += dz * k }
    }
  }
  const front = balls.filter(b => b.proton).sort((a, b) => b.z - Math.hypot(b.x, b.y) - (a.z - Math.hypot(a.x, a.y)))[0]
  return [front, ...balls.filter(b => b !== front)].map(b => ({ ...b, x: b.x - front.x, y: b.y - front.y }))
}

export class Stage {
  /** No long moves: cuts and still frames. */
  calm = false
  onLevel: (level: Level) => void = () => {}
  onArrive: () => void = () => {}
  onEmpty: () => void = () => {}
  onFrame: (now: { kg: number; places: Places; log: number; speed: number; energy: number }) => void = () => {}
  onReady: () => void = () => {}
  private gl: WebGL2RenderingContext
  private picture: WebGLProgram; private proton: WebGLProgram
  private where = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>()
  private ball: { texture: WebGLTexture; frame: WebGLFramebuffer; size: number }
  private textures = new Map<string, WebGLTexture>()
  private pending = 0; private last = 0; private gone = false; private clock = 0; private inner = 0
  private width = 1; private height = 1; private ratio = 1; private slow = 0
  private room: Room = { left: 0, top: 0, right: 1, bottom: 1 }; private goalRoom = this.room
  private scene: Scene = 'scale'
  private seconds = 0; private auto = false; private pace = 1; private level: Level = 'foot'; private speed = 0
  private energy = 1; private holding = false; private drain = 0; private emptied = false
  private daylight = 1; private feet = 1; private inside = 0; private pose = 0; private flash = 0; private burst = 0
  private kg = 0; private swing = 0; private glow = 0; private nucleus = oxygenNucleus(); private lost = false

  private canvas = document.createElement('canvas')

  constructor(host: HTMLElement, private art: Art) {
    const canvas = this.canvas, gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' })
    if (!gl) throw new Error('No WebGL 2')
    this.gl = gl; host.appendChild(canvas)
    const made = this.build(); this.picture = made.picture; this.proton = made.proton; this.ball = made.ball
    canvas.addEventListener('webglcontextlost', this.onLost); canvas.addEventListener('webglcontextrestored', this.onBack)
    document.addEventListener('visibilitychange', this.wake)
    this.fetchArt()
  }
  private onLost = (e: Event) => { e.preventDefault(); this.lost = true; cancelAnimationFrame(this.pending); this.pending = 0 }
  private onBack = () => { this.lost = false; this.where.clear(); this.textures.clear(); const made = this.build(); this.picture = made.picture; this.proton = made.proton; this.ball = made.ball; this.fetchArt(); this.wake() }

  private build() {
    const gl = this.gl, compile = (fragment: string) => {
      const p = gl.createProgram()!
      for (const [kind, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]] as const) { const s = gl.createShader(kind)!; gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s); if (!gl.isContextLost() && !gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader') }
      gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); if (!gl.isContextLost() && !gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link'); return p
    }
    const picture = compile(PICTURE), proton = compile(PROTON), buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    const n = 40, field = gl.createTexture()!; gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_3D, field); gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, n, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, noise(n))
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, k, gl.REPEAT)
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    const size = Math.min(window.innerWidth, window.innerHeight) < 560 ? 380 : 600, texture = gl.createTexture()!, target = gl.createFramebuffer()!
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texture); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); this.plain(false)
    gl.bindFramebuffer(gl.FRAMEBUFFER, target); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    return { picture, proton, ball: { texture, frame: target, size } }
  }
  /** `floor`: the tiles go on past the edge of the picture, mirrored. */
  private plain(mips: boolean, floor = false) {
    const gl = this.gl, edge = floor ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, edge); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, edge)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR)
  }
  private at(p: WebGLProgram, name: string) { let m = this.where.get(p); if (!m) this.where.set(p, m = new Map()); if (!m.has(name)) m.set(name, this.gl.getUniformLocation(p, name)); return m.get(name)! }

  /** The opening picture first; the others in the order in which they are needed. */
  private async fetchArt() {
    for (const names of [['day'], ['near', 'skin1', 'skin2', 'cell1'], ['cell2', 'crowd', 'water1', 'water2'], ['bare', 'lit']] as (keyof Art)[][]) await Promise.all(names.map(name => this.fetchOne(name).catch(() => {})))
  }
  private async fetchOne(name: keyof Art) {
    const image = new Image(); image.crossOrigin = 'anonymous'; image.src = this.art[name]; await image.decode()
    if (this.gone || this.lost) return
    const gl = this.gl, t = gl.createTexture()!; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image)
    this.plain(true, name === 'day' || name === 'bare' || name === 'lit'); gl.generateMipmap(gl.TEXTURE_2D); this.textures.set(name, t); if (name === 'day') { this.onReady(); this.wake() }
  }

  /** `room` is the part of the page, in CSS pixels, that words and buttons leave free. */
  resize(width: number, height: number, room: Room) {
    const same = this.width === Math.max(width, 1) && this.height === Math.max(height, 1)
    this.width = Math.max(width, 1); this.height = Math.max(height, 1); this.goalRoom = room; if (!same || this.calm) this.room = { ...room }
    this.fit(); this.wake()
  }
  private fit() {
    const most = Math.sqrt(3.2e6 / (this.width * this.height)); this.ratio = Math.min(window.devicePixelRatio || 1, 2, most) * (this.slow > 1 ? 0.6 : this.slow > 0 ? 0.78 : 1)
    const w = Math.round(this.width * this.ratio), h = Math.round(this.height * this.ratio)
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h }
  }

  /** `fresh`: the page opened here. `again`: the visitor asked for this step from the start. */
  go(scene: Scene, how: { fresh?: boolean; again?: boolean } = {}) {
    const before = this.scene; this.scene = scene; this.holding = false; this.drain = 0; this.burst = 0; this.still = 0
    if (scene === 'scale') { this.auto = false; if (this.inside > 0.5) this.seconds = 0; else if (this.seconds > 0) { this.auto = true; this.pace = -14 } this.energy = 1; this.emptied = false }
    if (scene === 'dive') { this.energy = 1; this.seconds = this.calm || how.again || before !== 'scale' ? 0.01 : Math.min(this.seconds, 1); this.inside = 0; this.daylight = this.feet = 1; this.auto = true; this.pace = 1 }
    if (scene === 'take') { this.seconds = SECONDS; this.auto = false; this.emptied = false; this.energy = 1 }
    if (scene === 'full') { this.seconds = SECONDS; this.auto = false; this.burst = before === 'take' ? 0.0001 : 0; if (!this.burst) { this.energy = 1; this.inside = 1; this.daylight = this.feet = 1 } }
    if (this.calm || how.fresh) this.settle()
    else if (scene === 'take' && this.inside < 0.02) { const t = this.goal(); this.daylight = t.daylight; this.feet = t.feet; this.pose = t.pose }
    this.wake()
  }
  /** To the bottom at once, for somebody who does not want to wait. */
  rush() { this.auto = true; this.pace = this.calm ? 99 : 7; this.wake() }
  nudge(seconds: number) { if (this.scene !== 'dive') return; this.auto = false; this.seconds = clamp(this.seconds + seconds, 0, SECONDS); if (this.seconds >= SECONDS) this.onArrive(); this.wake() }
  hold(on: boolean) { if (this.scene !== 'take' || (on && this.energy <= 0)) return; this.holding = on; this.wake() }
  /** Do it for them. */
  empty() { this.drain = this.calm ? 99 : 1.45; this.wake() }
  private settle() { const t = this.goal(); this.daylight = t.daylight; this.feet = t.feet; this.inside = t.inside; this.pose = t.pose }
  private goal() {
    const { scene } = this, low = this.scene === 'take'
    return { daylight: low ? mix(0.12, 0.034, this.energy) : scene === 'full' ? 0.13 : 1, feet: low ? 0 : 1, inside: scene === 'scale' || scene === 'dive' ? 0 : 1, pose: low ? 1 : 0 }
  }

  wake = () => { if (!this.pending && !this.gone && !this.lost && !document.hidden) { this.last = 0; this.pending = requestAnimationFrame(this.tick) } }
  sleep() { cancelAnimationFrame(this.pending); this.pending = 0 }
  private beats: number[] = []
  private tick = (now: number) => {
    this.pending = document.hidden ? 0 : requestAnimationFrame(this.tick)
    const dt = this.last ? Math.min((now - this.last) / 1000, 0.1) : 1 / 60
    if (this.last) this.watch(now - this.last)
    this.last = now; this.move(dt); this.draw()
  }
  /** Twice, if this machine cannot keep up, the picture gets coarser. */
  private watch(ms: number) {
    this.beats.push(ms); if (this.beats.length < 50) return
    const middle = this.beats.sort((a, b) => a - b)[25]; this.beats = []; if (middle > 24 && middle < 200 && this.slow < 2) { this.slow++; this.fit() }
  }

  private move(dt: number) {
    this.clock += dt; this.inner += dt * (0.25 + 1.5 * this.energy)
    const drift = 1 - Math.exp(-dt * 3.2); for (const side of ['left', 'top', 'right', 'bottom'] as const) this.room[side] = mix(this.room[side], this.goalRoom[side], drift)
    const before = widthAt(this.seconds)
    if (this.auto) {
      if (this.calm && this.pace === 1) { const stops = [0, 3, 5.6, 7.3, 9.6, 12.4, 15, 17.6, SECONDS]; this.still += dt; if (this.still > 2.6) { this.still = 0; this.seconds = stops.find(s => s > this.seconds + 0.05) ?? SECONDS } }
      else this.seconds = clamp(this.seconds + dt * this.pace, 0, SECONDS)
      if (this.pace > 0 && this.seconds >= SECONDS) { this.auto = false; this.onArrive() }
      if (this.pace < 0 && this.seconds <= 0) this.auto = false
    }
    this.speed = mix(this.speed, (widthAt(this.seconds) - before) / dt, 0.35)
    const level = levelAt(widthAt(this.seconds)); if (level !== this.level) { this.level = level; this.onLevel(level) }
    if (this.scene === 'take' && (this.holding || this.drain) && this.energy > 0) {
      this.energy = Math.max(0, this.energy - dt * (this.drain || 1) / 5.4)
      if (this.energy === 0 && !this.emptied) { this.emptied = true; this.holding = false; this.drain = 0; this.onEmpty() }
    }
    if (this.burst > 0) { this.burst += dt; this.energy = Math.max(this.energy, smooth(0, 1.5, this.burst)); if (this.burst > 5) this.burst = 0 }
    const goal = this.goal(), later = this.burst > 0 && this.burst < 1.25, ease = (rate: number) => this.calm ? 1 : 1 - Math.exp(-dt * rate)
    if (!later) { this.daylight = mix(this.daylight, goal.daylight, ease(this.scene === 'take' ? 3 : 1.9)); this.feet = mix(this.feet, goal.feet, ease(this.scene === 'take' ? 6 : 2.6)); this.pose = mix(this.pose, goal.pose, ease(3)) }
    this.inside = mix(this.inside, goal.inside, ease(goal.inside ? 2.6 : 5)); if (Math.abs(this.inside - goal.inside) < 0.002) this.inside = goal.inside
    this.glow = mix(this.glow, this.scene === 'full' && !later ? 1 : 0, ease(this.scene === 'full' ? 1.1 : 6))
    this.flash = this.burst > 0 ? 0.30 * Math.exp(-(((this.burst - 1.35) / 0.42) ** 2)) : 0
    // The pointer is a weight on a spring; somebody alive is never quite still on it.
    const on = this.scene === 'take' || this.burst > 0 ? kgAt(this.energy) : bodyKg, alive = this.scene === 'take' ? 0 : 0.13 * Math.sin(this.clock * 1.7) + 0.09 * Math.sin(this.clock * 3.9)
    if (this.calm) this.kg = on
    else for (let k = 0; k < 4; k++) { const h = dt / 4; this.swing += ((on + alive - this.kg) * 62 - this.swing * 7.2) * h; this.kg += this.swing * h }
  }
  private still = 0

  private pixels() {
    const { width, height, room } = this, free = { w: Math.max(room.right - room.left, 60), h: Math.max(room.bottom - room.top, 60) }
    const place = (box: number[]) => { const each = Math.min(free.w / (box[2] - box[0]), free.h / (box[3] - box[1])), x = room.left + free.w / 2 - (box[0] + box[2]) / 2 * each, y = room.top + free.h / 2 + (box[1] + box[3]) / 2 * each; return { each, x, y } }
    const a = place(ALONE), b = place(WITH_BOTTLE), p = this.pose, each = mix(a.each, b.each, p), x = mix(a.x, b.x, p), y = mix(a.y, b.y, p)
    const span = Math.min(width, height), end = Math.min(free.w * 0.43, free.h * 0.43), c = [room.left + free.w / 2, room.top + free.h / 2]
    return { each, x, y, span, end, c }
  }

  private draw() {
    const { gl } = this, day = this.textures.get('day'); if (!day || this.lost) return
    const k = this.ratio, s = this.pixels(), log = widthAt(this.seconds), t = (FAR - log) / (FAR - NEAR)
    const per = 10 ** mix(Math.log10(s.each), Math.log10(s.end / PROTON_RADIUS), t), inside = smooth(0, 1, this.inside)
    // Where the picture of the bathroom lies. On the way in it grows round the instep; coming out it settles round the ball.
    const point = ([u, v]: number[], box: { left: number; top: number; wide: number }) => [box.left + u * box.wide, box.top + v * box.wide * frame.aspect]
    const wide0 = REGION * s.each, home = { wide: wide0, left: s.x - frame.platform[0] * wide0, top: s.y - frame.platform[1] * wide0 * frame.aspect }
    const step = point(frame.instep, home), pull = smooth(0, 0.07, t), aim = [mix(step[0], s.c[0], pull), mix(step[1], s.c[1], pull)], ball0 = point(frame.orb, home)
    let box = home
    if (this.inside === 0) { const wide = REGION * per; box = { wide, left: aim[0] - frame.instep[0] * wide, top: aim[1] - frame.instep[1] * wide * frame.aspect } }
    else { const wide = wide0 * (1 + 0.55 * (1 - inside)); box = { wide, left: ball0[0] - frame.orb[0] * wide, top: ball0[1] - frame.orb[1] * wide * frame.aspect } }
    const orbSize = Math.abs(frame.orbEdge[0] - frame.orb[0]) * wide0, strength = smooth(-14.22, -14.50, log)
    const bloom = this.burst > 0 ? smooth(0.7, 2.4, this.burst) : this.scene === 'full' ? 1 : 0
    const orb = { x: mix(aim[0], ball0[0], inside), y: mix(aim[1], ball0[1], inside), r: 10 ** mix(Math.log10(PROTON_RADIUS * per), Math.log10(orbSize), inside) * (1 + 1.5 * bloom), on: strength * (1 - bloom) * (this.scene === 'scale' ? 1 - inside : 1) }

    // The three points inside the proton. Without energy they come to rest on the scale.
    const q = [0, 1, 2].map(i => { const a = this.inner * 0.62 + i * 2.0944, j = this.inner; return [Math.cos(a) * 0.43 + 0.10 * Math.sin(j * 1.9 + i * 2.3) + 0.05 * Math.sin(j * 4.7 + i), Math.sin(a) * 0.40 + 0.09 * Math.cos(j * 1.6 + i * 1.7) + 0.05 * Math.cos(j * 5.3 + i * 2), 0.30 * Math.sin(a * 0.7 + i * 1.9 + j * 0.31)] })
    const lying = smooth(0.16, 0, this.energy), floor = point(frame.platform, box), bed = [[-0.030, 0.010], [0.026, 0.020], [0.002, -0.026]]

    if ((orb.on > 0.002 || (this.inside < 1 && log < -13)) && this.textures.size) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.ball.frame); gl.viewport(0, 0, this.ball.size, this.ball.size); gl.useProgram(this.proton)
      gl.uniform1i(this.at(this.proton, 'uNoise'), 7); gl.uniform1f(this.at(this.proton, 'uT'), this.inner); gl.uniform1f(this.at(this.proton, 'uE'), this.energy); gl.uniform1i(this.at(this.proton, 'uSteps'), this.ball.size > 400 ? 28 : 18)
      gl.uniform3fv(this.at(this.proton, 'uQ[0]'), new Float32Array(q.flat())); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    }

    const p = this.picture, u = (name: string) => this.at(p, name), set = (name: string, ...v: number[]) => { const at = u(name); if (v.length === 1) gl.uniform1f(at, v[0]); else if (v.length === 2) gl.uniform2f(at, v[0], v[1]); else if (v.length === 3) gl.uniform3f(at, v[0], v[1], v[2]); else gl.uniform4f(at, v[0], v[1], v[2], v[3]) }
    gl.viewport(0, 0, this.canvas.width, this.canvas.height); gl.useProgram(p)
    const bind = (unit: number, name: string, t: WebGLTexture) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u(name), unit) }
    gl.uniform1i(u('uNoise'), 7); set('uGlow', this.textures.has('bare') ? this.glow * inside * (0.86 + 0.10 * Math.sin(this.clock * 1.4)) : 0)
    bind(0, 'uDay', day); bind(1, 'uBare', this.textures.get('bare') ?? day); bind(2, 'uLit', this.textures.get('lit') ?? day); bind(3, 'uBall', this.ball.texture)
    set('uRes', this.canvas.width, this.canvas.height); set('uT', this.clock % 100); set('uBox', box.left * k, box.top * k, box.wide * k); set('uAspect', frame.aspect)
    const flicker = 1 + 0.05 * Math.sin(this.inner * 2.3) + 0.03 * Math.sin(this.inner * 5.1)
    const room = this.inside === 0 ? 0 : inside, dim = this.daylight
    set('uRoom', dim, this.feet, this.textures.has('lit') ? this.energy ** 1.15 * flicker * Math.max((1 - bloom) * 0.78, this.glow * 0.42) : 0, room)
    const cold = smooth(0.5, 0.05, dim); set('uDawn', mix(1, 0.72, cold), mix(1, 0.86, cold), mix(1, 1.10, cold))
    set('uDial', frame.centre[0], frame.centre[1]); set('uDialX', frame.right[0] - frame.centre[0], (frame.right[1] - frame.centre[1])); set('uDialY', frame.up[0] - frame.centre[0], (frame.up[1] - frame.centre[1]))
    const angle = (-90 - (270 - frame.zero) - Math.max(this.kg, -1.5) * frame.perKg) * Math.PI / 180; set('uHand', angle, frame.marks * 0.93 / frame.unit, 0)

    set('uC', aim[0] * k, aim[1] * k); set('uRush', this.calm ? 0 : clamp(Math.abs(this.speed) * 0.075 - 0.02, 0, 0.26)); set('uZoom', -log)
    const corner = Math.hypot(Math.max(aim[0], this.width - aim[0]), Math.max(aim[1], this.height - aim[1])), full = corner / 0.36
    let under = -1, over = -1, sizes = PLATES.map(([, w]) => w * per), here = sizes.map((size, i) => this.textures.has(PLATES[i][0]) ? smooth(0.13, 0.46, size / full) : 0)
    for (let i = 0; i < PLATES.length; i++) if (here[i] > 0) { under = over; over = i }
    if (under >= 0 && here[over] >= 1 && sizes[over] >= full) under = -1
    const plate = (name: string, unit: number, sampler: string, i: number) => { if (i < 0) return set(name, 1, 0, 1, 0.3); bind(unit, sampler, this.textures.get(PLATES[i][0])!); set(name, sizes[i] * k, here[i], 1, sizes[i] >= full ? 0.499 : 0.22) }
    if (over < 0 || under < 0) { bind(4, 'uP0', day); bind(5, 'uP1', day) }
    plate('uA', 4, 'uP0', under); plate('uB', 5, 'uP1', over)
    set('uBath', under >= 1 || (over >= 0 && here[over] >= 1 && sizes[over] >= full) ? 0 : 1)
    set('uAir', smooth(-9.42, -9.75, log), smooth(-9.55, -10.9, log), smooth(-9.45, -9.9, log) * (1 - smooth(-13.6, -14.1, log)), smooth(-10.4, -11.6, log) * (1 - smooth(-13.15, -13.55, log)))
    const nuc = smooth(-13.1, -13.5, log) * (1 - smooth(-14.42, -14.60, log)); set('uNucleus', nuc)
    if (nuc > 0) {
      const fm = per * 1e-15, order = this.nucleus.map((b, i) => ({ b, i })).sort((a, c) => a.b.z - c.b.z), data = new Float32Array(64)
      order.forEach(({ b, i }, n) => { const j = i ? 0.10 : 0, a = this.clock; data.set([(aim[0] + (b.x + j * Math.sin(a * 2.1 + i * 2)) * fm) * k, (aim[1] + (b.y + j * Math.cos(a * 1.7 + i * 3)) * fm) * k, 0.84 * fm * k, i === 0 ? 0 : (b.proton ? 1 : -1) * (0.4 + i * 0.37)], n * 4) })
      gl.uniform4fv(u('uNucleon[0]'), data)
    }
    gl.uniform1i(u('uNucleons'), 16)
    set('uOrb', orb.x * k, orb.y * k, orb.r * k, orb.on); set('uEnergy', this.energy); set('uFlash', this.flash); set('uBeads', orb.on)
    const beads = new Float32Array(12); q.forEach((b, i) => { const x = orb.x + b[0] * orb.r, y = orb.y - b[1] * orb.r, fx = floor[0] + bed[i][0] * s.each, fy = floor[1] - bed[i][1] * s.each; beads.set([mix(x, fx, lying) * k, mix(y, fy, lying) * k, Math.max(orb.r * mix(0.056, 0.050, lying) * (1 + 0.16 * b[2] * (1 - lying)), 3) * k, 0], i * 4) })
    gl.uniform4fv(u('uQuark[0]'), beads); gl.drawArrays(gl.TRIANGLES, 0, 3)

    const dial = point(frame.centre, box), bottle = point(frame.bottle, box)
    this.onFrame({ kg: this.kg, log, speed: this.speed, energy: this.energy, places: { dial: [dial[0], dial[1], frame.rim / frame.unit * Math.abs(frame.right[0] - frame.centre[0]) * box.wide], bottle: [bottle[0], bottle[1] - 0.125 * s.each], ball: [orb.x, orb.y, orb.r] } })
  }
  snapshot(): string | null { try { this.draw(); return this.canvas.toDataURL('image/jpeg', 0.92) } catch { return null } }
  dispose() {
    this.gone = true; this.sleep(); document.removeEventListener('visibilitychange', this.wake)
    this.canvas.removeEventListener('webglcontextlost', this.onLost); this.canvas.removeEventListener('webglcontextrestored', this.onBack)
    this.gl.getExtension('WEBGL_lose_context')?.loseContext(); this.canvas.remove()
  }
}
