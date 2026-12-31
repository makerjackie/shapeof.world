import { worldPrefersReducedMotion } from '~/lib/world-motion'
import { strain } from '~/lib/frame-pace'
import { film } from '~/components/experiences/world-kit/film'
import cypressUrl from './art/cypress.webp?url'
import flowUrl from './art/flow.webp?url'
import landUrl from './art/land.webp?url'
import skyUrl from './art/sky.webp?url'
import { makeProgram, pictureTexture, use, type Program, type Value } from './gl'
import { AWAY, HandField, LIGHTS, SKY, TALL, WHIRL, WHIRL_2, borrowedHand, flight, frameFor, place, relief, smooth, type Frame, type StepId } from './model'
import { sheetFragment, sheetVertex, strokeFragment, strokeVertex, wallFragment, wallVertex } from './paint.glsl'

const SEGMENTS = 9
/** How far the painted sky goes on past the canvas, mirrored, for tall and wide screens. It is gone when the canvas hangs on the wall. */
const SPILL = 0.13
const NIGHT = [0.035, 0.05, 0.13], WALL = [0.875, 0.85, 0.795]
/** Seconds for one stroke to be laid, drift and fade. */
const LIFE = 9
/** Seconds of the flight in, and of stepping back out. */
const FLY_IN = 11, FLY_OUT = 2.2

export type Scene = { step: StepId; done: boolean }
type Sheet = { vao: WebGLVertexArrayObject; count: number }

const random = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }

async function picture(url: string, exact = false) {
  const answer = await fetch(url)
  if (!answer.ok) throw new Error(`${url}: ${answer.status}`)
  return createImageBitmap(await answer.blob(), exact ? { premultiplyAlpha: 'none', colorSpaceConversion: 'none' } : { premultiplyAlpha: 'premultiply' })
}

/** Lays the strokes: broad ones first, then middling, then fine ones, thickest around the stars and in the whirls. */
export function layStrokes(share = 1) {
  const next = random(1889), made: { key: number; row: number[] }[] = []
  const near = (x: number, y: number) => {
    let most = 0
    for (const [lx, ly, r] of LIGHTS) most = Math.max(most, Math.exp(-(((x - lx) ** 2 + (y - ly) ** 2) / (r * r * 1.1))))
    return most
  }
  const add = (x: number, y: number, long: number, wide: number, layer: number, drift: number) => {
    const chance = next(), z = relief(x, y) + (layer - 1) * 0.004 + chance * 0.007
    made.push({ key: z, row: [x, y, z, next(), long, wide, next(), drift] })
  }
  const grid = (step: number, long: number, wide: number, layer: number, keep: (light: number) => number, shrink = 0.45) => {
    for (let y = -SPILL; y < SKY + step * 0.5; y += step) for (let x = -SPILL; x < 1 + SPILL; x += step) {
      const px = x + (next() - 0.3) * step * 1.3, py = y + (next() - 0.3) * step * 1.3, light = near(px, py)
      if (next() > keep(light) * share) continue
      const size = (0.75 + next() * 0.5) * (1 - shrink * light)
      add(px, py, long * size, wide * (0.8 + next() * 0.45) * (1 - shrink * 0.7 * light), layer, long * 0.8 * (1 - 0.55 * light))
    }
  }
  grid(0.0125, 0.05, 0.0112, 0, () => 1)
  grid(0.0088, 0.036, 0.0066, 1, () => 0.95)
  grid(0.0072, 0.026, 0.0043, 2, () => 0.62)
  for (const [lx, ly, r] of LIGHTS) for (let i = 0, count = Math.round(90 + r * 4200) * share; i < count; i++) {
    const far = Math.sqrt(next()) * r * 1.05, turn = next() * Math.PI * 2
    add(lx + Math.cos(turn) * far, ly + Math.sin(turn) * far, 0.013 * (0.6 + next() * 0.7), 0.0032 * (0.8 + next() * 0.5), 2.6, 0.007)
  }
  for (const [at, r, count] of [[WHIRL, 0.075, 900], [WHIRL_2, 0.045, 420]] as const) for (let i = 0; i < count * share; i++) {
    const far = Math.sqrt(next()) * r, turn = next() * Math.PI * 2
    add(at[0] + Math.cos(turn) * far, at[1] + Math.sin(turn) * far, 0.021 * (0.6 + next() * 0.7), 0.0036 * (0.8 + next() * 0.5), 2.6, 0.016)
  }
  for (let i = 0; i < 1500 * share; i++) {
    const far = Math.sqrt(next()) * 0.17, turn = next() * Math.PI * 2
    add(WHIRL[0] + Math.cos(turn) * far, WHIRL[1] + Math.sin(turn) * far, 0.036 * (0.7 + next() * 0.6), 0.0086 * (0.8 + next() * 0.5), 0.4, 0.026)
  }
  // Far ones first, so that near paint covers far paint without a depth buffer.
  made.sort((a, b) => a.key - b.key)
  const rows = new Float32Array(made.length * 8)
  made.forEach(({ row }, i) => rows.set(row, i * 8))
  return rows
}

export class Painter {
  readonly canvas = document.createElement('canvas')
  private gl: WebGL2RenderingContext
  private strokes!: Program; private sheets!: Program; private wall!: Program
  private pictures: Record<'sky' | 'flow' | 'land' | 'cypress', WebGLTexture> | null = null
  private handPicture!: WebGLTexture
  private ribbon!: Sheet; private skySheet!: Sheet; private wideSheet!: Sheet; private plain!: Sheet
  private count = 0
  private hand = new HandField(); private handBytes = new Uint8Array(this.hand.cols * this.hand.rows * 4)
  private scene: Scene; private frame: Frame | null = null; private aim: Frame
  private flat = 0; private photo = 0; private dive = 0; private back = 0; private clock = 0.37; private time = 0; private shown = 0
  private left = 0; private holding = false; private loose = false; private last: [number, number] | null = null
  private borrowed = -1; private touched = -99
  private raf = 0; private before = 0; private scale = 1; private slow = 0; private grow = 1
  private width = 1; private height = 1; private top = 56
  private watch: ResizeObserver; private gone = false
  /** The flight has arrived. */
  onArrive: () => void = () => {}
  /** The hand has let go, and the sky is on its way back. */
  onLetGo: () => void = () => {}
  onReady: () => void = () => {}

  constructor(private host: HTMLElement, scene: Scene, private onLost: () => void) {
    this.scene = scene
    const gl = this.canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' })
    if (!gl) throw new Error('WebGL 2 is not available')
    this.gl = gl
    this.canvas.className = 'sn-canvas'
    host.appendChild(this.canvas)
    this.strokes = makeProgram(gl, 'strokes', strokeVertex, strokeFragment)
    this.sheets = makeProgram(gl, 'sheets', sheetVertex, sheetFragment)
    this.wall = makeProgram(gl, 'wall', wallVertex, wallFragment)
    this.build()
    this.measure()
    this.aim = this.frameNow(); this.frame = { ...this.aim }
    this.settleAtOnce()
    if (!worldPrefersReducedMotion()) this.dive = 0
    this.watch = new ResizeObserver(() => { this.measure(); this.aim = this.frameNow(); this.frame = { ...this.aim }; this.draw() })
    this.watch.observe(host)
    this.canvas.addEventListener('webglcontextlost', this.lost)
    document.addEventListener('visibilitychange', this.idle)
    void this.load()
  }

  private async load() {
    const [sky, flow, land, cypress] = await Promise.all([picture(skyUrl), picture(flowUrl, true), picture(landUrl), picture(cypressUrl)])
    if (this.gone) return
    const { gl } = this
    this.pictures = { sky: pictureTexture(gl, sky, true), flow: pictureTexture(gl, flow, false), land: pictureTexture(gl, land, true), cypress: pictureTexture(gl, cypress, true) }
    for (const used of [sky, flow, land, cypress]) used.close()
    this.idle()
    this.onReady()
  }

  private build() {
    const { gl } = this
    const buffer = (data: Float32Array) => { const made = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, made); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); return made }
    const attribute = (at: number, size: number, stride: number, offset: number, each = 0) => { gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, size, gl.FLOAT, false, stride * 4, offset * 4); gl.vertexAttribDivisor(at, each) }
    // One ribbon, drawn once for each stroke.
    const corners: number[] = []
    for (let i = 0; i <= SEGMENTS; i++) corners.push(i / SEGMENTS, -1, i / SEGMENTS, 1)
    const small = Math.min(this.host.clientWidth, this.host.clientHeight) < 560
    const rows = layStrokes(small ? 0.8 : 1)
    const vao = gl.createVertexArray()!
    gl.bindVertexArray(vao); buffer(new Float32Array(corners)); attribute(0, 2, 2, 0)
    buffer(rows); attribute(1, 4, 8, 0, 1); attribute(2, 4, 8, 4, 1)
    this.ribbon = { vao, count: corners.length / 2 }; this.count = rows.length / 8
    const sheet = (cols: number, lines: number, depth: (u: number, v: number) => number): Sheet => {
      const points: number[] = []
      const spot = (c: number, r: number) => points.push(c / cols, r / lines, depth(c / cols, r / lines))
      for (let r = 0; r < lines; r++) for (let c = 0; c < cols; c++) { spot(c, r); spot(c + 1, r); spot(c, r + 1); spot(c, r + 1); spot(c + 1, r); spot(c + 1, r + 1) }
      const made = gl.createVertexArray()!
      gl.bindVertexArray(made); buffer(new Float32Array(points)); attribute(0, 2, 3, 0); attribute(1, 1, 3, 2)
      return { vao: made, count: points.length / 3 }
    }
    this.skySheet = sheet(110, 72, (u, v) => relief(u, v * SKY) - 0.006)
    this.wideSheet = sheet(130, 90, (u, v) => relief(-SPILL + u * (1 + 2 * SPILL), -SPILL + v * (SKY + SPILL)) - 0.006)
    this.plain = sheet(6, 40, () => 0)
    gl.bindVertexArray(null)
    this.handPicture = gl.createTexture()!
    this.sendHand(true)
  }

  private sendHand(first = false) {
    const { gl, hand, handBytes } = this
    for (let i = 0; i < hand.w.length; i++) { handBytes[i * 4] = hand.x[i] * 127.5 + 127.5; handBytes[i * 4 + 1] = hand.y[i] * 127.5 + 127.5; handBytes[i * 4 + 2] = hand.w[i] * 255; handBytes[i * 4 + 3] = 255 }
    gl.bindTexture(gl.TEXTURE_2D, this.handPicture)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    if (!first) { gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, hand.cols, hand.rows, gl.RGBA, gl.UNSIGNED_BYTE, handBytes); return }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, hand.cols, hand.rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, handBytes)
    for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, name, value)
  }

  private measure() {
    this.width = Math.max(1, this.host.clientWidth); this.height = Math.max(1, this.host.clientHeight)
    this.top = parseFloat(getComputedStyle(this.host).getPropertyValue('--experience-safe-top')) || 56
    const dense = Math.min(window.devicePixelRatio || 1, 2), most = 3.4e6
    const by = Math.min(dense, Math.sqrt(most / (this.width * this.height))) * this.scale
    this.canvas.width = Math.round(this.width * by); this.canvas.height = Math.round(this.height * by)
  }
  private frameNow() { return frameFor(this.width, this.height, this.scene.step, this.top) }

  /** Where each slow change is heading. */
  private goals() {
    const { step, done } = this.scene, quiet = this.time - this.touched > 5 && this.left < 0.02
    return {
      flat: step === 'flat' ? Number(done) : step === 'hand' ? Number(!this.loose) : 0,
      photo: Number(quiet && this.dive < 0.02 && ((step === 'flat' && !done) || step === 'whole')),
      dive: Number(step === 'fly'), back: Number(step === 'whole'),
      still: step === 'flat' || step === 'whole',
    }
  }
  private settleAtOnce() { const goal = this.goals(); this.flat = goal.flat; this.photo = goal.photo; this.back = goal.back; this.dive = goal.dive; if (goal.dive) this.onArrive() }

  set(scene: Scene) {
    const fresh = scene.step !== this.scene.step
    this.scene = scene
    if (fresh) {
      this.borrowed = -1; this.last = null; this.holding = false; this.touched = -99
      // Coming back to this step starts it over; leaving it gives the sky back.
      this.loose = false
      if (scene.step !== 'sky') this.hand.clear()
      if (scene.step === 'hand' && this.flat < 0.5) this.flat = Math.max(this.flat, 0)
      if (scene.step === 'fly') this.dive = 0
    }
    this.aim = this.frameNow()
    if (worldPrefersReducedMotion()) { this.frame = { ...this.aim }; this.settleAtOnce() }
    this.idle()
  }

  /** The spot of the painting under a place on the page. */
  private spot(clientX: number, clientY: number): [number, number] {
    const box = this.canvas.getBoundingClientRect(), lens = this.lens()
    const sx = ((clientX - box.left) / box.width) * 2 - 1, sy = 1 - ((clientY - box.top) / box.height) * 2
    const ray = [(sx + lens.shift[0]) / lens.size[0], (sy + lens.shift[1]) / lens.size[1], -1], m = lens.turn
    // The turn is a rotation, so its transpose undoes it.
    const way = [0, 1, 2].map(k => m[k * 3] * ray[0] + m[k * 3 + 1] * ray[1] + m[k * 3 + 2] * ray[2])
    let z = 0, x = 0.5, y = 0.3
    for (let i = 0; i < 6; i++) {
      const t = (z - lens.eye[2]) / way[2], k = (AWAY - z) / AWAY
      x = (lens.eye[0] + way[0] * t) / k + 0.5; y = TALL / 2 - (lens.eye[1] + way[1] * t) / k
      z += (relief(x, y) - z) * 0.6
    }
    return [x, y]
  }
  press(clientX: number, clientY: number) { this.borrowed = -1; this.holding = true; this.last = this.spot(clientX, clientY); this.idle() }
  /** Returns how far the hand has gone since the last call, in painting units. */
  sweep(clientX: number, clientY: number) {
    if (!this.holding) return 0
    const now = this.spot(clientX, clientY), from = this.last ?? now, far = Math.hypot(now[0] - from[0], now[1] - from[1])
    if (far < 0.002) return 0
    this.brush(from, now); this.last = now
    return far
  }
  private brush(from: [number, number], to: [number, number]) {
    this.hand.push(...from, ...to, this.dive > 0.7 ? 0.03 : this.width < 560 ? 0.062 : 0.068)
    this.left = 1; this.touched = this.time
    this.idle()
  }
  lift() {
    if (!this.holding) return
    this.holding = false; this.last = null
    if (this.scene.step === 'hand' && this.left > 0.3 && !this.loose) { this.loose = true; this.onLetGo() }
  }
  /** Shows the gesture for someone who has not tried it. */
  borrow() { if (worldPrefersReducedMotion()) { for (let i = 1; i <= 24; i++) this.brush(borrowedHand((i - 1) / 24, this.width < this.height), borrowedHand(i / 24, this.width < this.height)); this.holding = true; this.lift(); return } this.borrowed = 0; this.idle() }

  private lens() {
    const frame = this.frame!, u = this.dive, at = flight(u)
    const sway = u === 0 && this.photo < 1 && !worldPrefersReducedMotion() ? (1 - this.photo) * 0.014 : 0
    const eye = [at.eye[0] + sway * Math.sin(this.time * 0.17), at.eye[1] + sway * 0.4 * Math.sin(this.time * 0.13), at.eye[2]]
    const aspect = this.width / this.height, upright = aspect < 0.95
    // From a long lens at the canvas to a wide one inside it, late enough that the sides of the canvas stay out of view.
    const open = upright ? 0.8 * aspect : 0.74, half = Math.exp(Math.log(frame.half / AWAY) * (1 - at.wide) + Math.log(open) * at.wide)
    const size = [1 / half, aspect / half], keep = 1 - at.wide
    const shift = [((frame.x - 0.5) / frame.half) * keep, (-(frame.y - TALL / 2) / frame.half) * aspect * keep]
    const [cy, sy, cp, sp, cr, sr] = [Math.cos(at.yaw), Math.sin(at.yaw), Math.cos(at.pitch), Math.sin(at.pitch), Math.cos(at.roll), Math.sin(at.roll)]
    // Columns of roll * pitch * yaw.
    const yaw = [[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]], pitch = [[1, 0, 0], [0, cp, sp], [0, -sp, cp]], roll = [[cr, sr, 0], [-sr, cr, 0], [0, 0, 1]]
    const times = (a: number[][], b: number[][]) => a.map(row => [0, 1, 2].map(c => row[0] * b[0][c] + row[1] * b[1][c] + row[2] * b[2][c]))
    const m = times(roll, times(pitch, yaw)), turn = new Float32Array(9)
    for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) turn[c * 3 + r] = m[r][c]
    return { eye, turn, size, shift }
  }

  private step(dt: number) {
    const still = worldPrefersReducedMotion(), goal = this.goals()
    const toward = (now: number, to: number, up: number, down = up) => still ? to : now < to ? Math.min(to, now + dt / up) : Math.max(to, now - dt / down)
    this.time += dt
    if (this.borrowed >= 0) {
      const from = this.borrowed, to = Math.min(1, from + dt / 2.4), upright = this.width < this.height
      this.brush(borrowedHand(from, upright), borrowedHand(to, upright)); this.borrowed = to
      if (to >= 1) { this.borrowed = -1; this.holding = true; this.lift() }
    }
    if (this.left > 0) { this.left = this.hand.settle(dt, this.holding || this.borrowed >= 0); this.sendHand() }
    this.flat = toward(this.flat, goal.flat, 1.5, this.scene.step === 'hand' ? 5.5 : 1.8)
    this.photo = toward(this.photo, goal.photo, 0.9, 0.35)
    this.back = toward(this.back, goal.back, 1.8)
    const was = this.dive
    this.dive = toward(this.dive, goal.dive, FLY_IN, FLY_OUT)
    if (goal.dive && was < 0.94 && this.dive >= 0.94) this.onArrive()
    this.shown = toward(this.shown, 1, 0.9)
    if (!still && !(goal.still && this.left < 0.02 && (this.flat === goal.flat || goal.photo))) this.clock += dt / LIFE
    const f = this.frame!, k = still ? 1 : 1 - Math.exp(-dt / 0.42)
    f.x += (this.aim.x - f.x) * k; f.y += (this.aim.y - f.y) * k; f.half += (this.aim.half - f.half) * k
  }

  private loop = (now: number) => {
    const dt = this.before ? Math.min(0.05, (now - this.before) / 1000) : 1 / 60
    // Fewer pixels on a machine that cannot keep up.
    if (this.before && this.shown === 1) {
      this.slow = Math.max(0, this.slow + (strain(now - this.before) > 23 ? 1 : -1.5))
      if (this.slow > 45 && this.scale > 0.55) { this.scale *= 0.8; this.grow = Math.max(0.72, this.grow - 0.1); this.slow = 0; this.measure() }
    }
    this.before = now
    this.step(dt); this.draw()
    this.raf = requestAnimationFrame(this.loop)
  }
  private idle = () => {
    if (document.hidden) { cancelAnimationFrame(this.raf); this.raf = 0; this.before = 0; return }
    if (!this.raf && this.pictures) this.raf = requestAnimationFrame(this.loop)
  }

  private draw() {
    const { gl, pictures } = this
    if (!pictures || !this.frame) return
    film(this)
    const lens = this.lens(), fade = smooth(this.shown), back = smooth(this.back)
    const view: Record<string, Value> = { uEye: lens.eye, uTurn: lens.turn, uLens: lens.size, uShift: lens.shift }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.canvas.width, this.canvas.height)
    const ground = NIGHT.map((v, i) => v + (WALL[i] - v) * back)
    gl.clearColor(ground[0], ground[1], ground[2], 1); gl.clear(gl.COLOR_BUFFER_BIT)
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    const sheet = (of: Sheet, values: Record<string, Value>) => { use(gl, this.sheets, { ...view, uSway: 0, uTime: this.time, uBlur: 0, uShow: fade, uFoot: 0, uMend: 0, uNight: NIGHT, uDepth: [0, 0], ...values }); gl.bindVertexArray(of.vao); gl.drawArrays(gl.TRIANGLES, 0, of.count) }
    if (back > 0) { use(gl, this.wall, { ...view, uShow: back }); gl.bindVertexArray(this.plain.vao); gl.drawArrays(gl.TRIANGLES, 0, this.plain.count) }
    const sky = { uPicture: pictures.sky, uFrom: [0, 0], uTo: [1, SKY] }
    const photo = smooth(this.photo), spill = 1 - smooth(this.back * 2.5), wide = { uFrom: [-SPILL, -SPILL], uTo: [1 + SPILL, SKY] }
    if (photo < 1) {
      if (spill > 0) sheet(this.wideSheet, { ...sky, ...wide, uBlur: 4.2, uShow: fade * spill })
      else sheet(this.skySheet, { ...sky, uBlur: 4.2 })
      use(gl, this.strokes, { ...view, uSky: pictures.sky, uFlow: pictures.flow, uHand: this.handPicture, uClock: this.clock, uFlat: smooth(this.flat), uGrow: this.grow * fade, uSpill: spill })
      gl.bindVertexArray(this.ribbon.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, this.ribbon.count, this.count)
    }
    // The photograph, mirrored past its edges too until it hangs on the wall.
    if (photo > 0) { if (spill > 0) sheet(this.wideSheet, { ...sky, ...wide, uBlur: 0.3, uShow: photo * fade }); else sheet(this.skySheet, { ...sky, uShow: photo * fade }) }
    const foot = this.width / this.height < 0.95 ? 1 - back : 0
    const row = (y: number) => y / 1920
    sheet(this.plain, { uPicture: pictures.land, uFrom: [0, row(750)], uTo: [1, row(1520)], uDepth: [0.1, 0.75], uFoot: foot, uMend: 1 - back })
    const alive = worldPrefersReducedMotion() ? 0 : 1 - photo
    sheet(this.plain, { uPicture: pictures.cypress, uFrom: [row(220), row(60)], uTo: [row(900), row(1520)], uDepth: [0.8, 0.8], uSway: 0.0045 * alive, uFoot: foot * 0.9 })
    gl.bindVertexArray(null)
  }

  /** At the end of the way in. */
  get arrived() { return this.dive >= 0.94 }
  snapshot() { if (!this.pictures) return null; this.draw(); return this.canvas.toDataURL('image/jpeg', 0.92) }
  private lost = (event: Event) => { event.preventDefault(); cancelAnimationFrame(this.raf); this.onLost() }
  dispose() {
    this.gone = true
    cancelAnimationFrame(this.raf); this.watch.disconnect()
    document.removeEventListener('visibilitychange', this.idle); this.canvas.removeEventListener('webglcontextlost', this.lost)
    this.canvas.remove(); this.gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
