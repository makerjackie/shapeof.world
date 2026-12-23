/** The black hole without its gas, in front of the Milky Way. Drag the hole, or drag the sky. */
import { LOOK, downFS, postFS, quadVS, skyFS, starFS, starVS, upFS } from './galaxy-shaders'
import { makeProgram, unpack, useProgram, type Program } from './gl'
import { Lens, SAMPLES } from './lens'

type V = [number, number, number]
type Q = [number, number, number, number]
const RAD = Math.PI / 180
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm = (a: V): V => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
const sum = (...parts: [number, V][]): V => { const o: V = [0, 0, 0]; for (const [k, v] of parts) { o[0] += k * v[0]; o[1] += k * v[1]; o[2] += k * v[2] } return o }
const rotate = (v: V, axis: V, t: number): V => { const c = Math.cos(t); return sum([c, v], [Math.sin(t), cross(axis, v)], [dot(axis, v) * (1 - c), axis]) }
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const qmul = (a: Q, b: Q): Q => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]
const qnorm = (q: Q): Q => { const l = Math.hypot(...q); return [q[0] / l, q[1] / l, q[2] / l, q[3] / l] }
const qaxis = (a: V, t: number): Q => [a[0] * Math.sin(t / 2), a[1] * Math.sin(t / 2), a[2] * Math.sin(t / 2), Math.cos(t / 2)]
const qrot = (q: Q, v: V): V => { const u: V = [q[0], q[1], q[2]], t = cross(u, v), d: V = [2 * t[0], 2 * t[1], 2 * t[2]], w = cross(u, d); return [v[0] + q[3] * d[0] + w[0], v[1] + q[3] * d[1] + w[1], v[2] + q[3] * d[2] + w[2]] }
/** Turn that carries the axes to right, up and backwards. */
const qfrom = (r: V, u: V, f: V): Q => {
  const m = [r, u, [-f[0], -f[1], -f[2]]], t = m[0][0] + m[1][1] + m[2][2]
  if (t > 0) { const s = 2 * Math.sqrt(t + 1); return qnorm([(m[1][2] - m[2][1]) / s, (m[2][0] - m[0][2]) / s, (m[0][1] - m[1][0]) / s, s / 4]) }
  const i = m[0][0] > m[1][1] ? (m[0][0] > m[2][2] ? 0 : 2) : m[1][1] > m[2][2] ? 1 : 2, j = (i + 1) % 3, k = (i + 2) % 3, s = 2 * Math.sqrt(1 + m[i][i] - m[j][j] - m[k][k]), q: Q = [0, 0, 0, (m[j][k] - m[k][j]) / s]
  q[i] = s / 4; q[j] = (m[i][j] + m[j][i]) / s; q[k] = (m[i][k] + m[k][i]) / s
  return qnorm(q)
}
const slerp = (a: Q, b: Q, t: number): Q => {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], k = 1
  if (d < 0) { k = -1; d = -d }
  const o = Math.acos(Math.min(1, d)), s = Math.sin(o), x = d > .9999 ? 1 - t : Math.sin((1 - t) * o) / s, y = (d > .9999 ? t : Math.sin(t * o) / s) * k
  return qnorm([a[0] * x + b[0] * y, a[1] * x + b[1] * y, a[2] * x + b[2] * y, a[3] * x + b[3] * y])
}

/** Sky frame: x points at the centre of the Milky Way, z at its north pole. */
const CENTRE: V = [1, 0, 0]
const LAP = 60, MEETING = 13.5
/** Where the detailed picture of the centre sits in the sky. */
const PATCH = { uPc: [.9823574395995557, -.11355185268810905, .14859285855822085], uPr: [-.18677361255678668, -.5555215100434794, .8102539537277803], uPu: [.009459308425714838, .8237122244024977, .5669291779878655], uPh: [.3066851700379009, .17490638603724037] }

type Target = { t: WebGLTexture; f: WebGLFramebuffer; w: number; h: number }
type Cell = { from: number; to: number; c: V; r: number }
type Stars = { list: Cell[]; flux: Float32Array; data: Uint8Array }

/** Undoes scripts/…/pack-stars: distances between neighbours on a 14-bit grid, then colour and brightness, each in its own block. */
export function unpackStars(packed: ArrayBuffer): { x: Uint16Array; y: Uint16Array; rgbm: Uint8Array } {
  const b = new Uint8Array(packed), n = new DataView(packed).getUint32(0, true), x = new Uint16Array(n), y = new Uint16Array(n), rgbm = new Uint8Array(4 * n)
  let key = 0
  for (let i = 0; i < n; i++) {
    key += b[4 + i] | b[4 + n + i] << 8 | b[4 + 2 * n + i] << 16
    x[i] = key & 16383; y[i] = key >>> 14
    for (let k = 0; k < 4; k++) rgbm[4 * i + k] = b[4 + (3 + k) * n + i]
  }
  return { x, y, rgbm }
}

const GRID = 8
/** Sorts the stars into 384 patches, brightest first, so only what can reach the screen is sent to be drawn. */
function sortStars(packed: ArrayBuffer): Stars {
  const { x, y, rgbm } = unpackStars(packed), n = x.length, D = new Float32Array(n * 3), id = new Uint16Array(n), count = new Uint32Array(6 * GRID * GRID + 1)
  const patch = (d: V) => { const m = d.map(Math.abs), k = m[0] >= m[1] && m[0] >= m[2] ? 0 : m[1] >= m[2] ? 1 : 2, q = (v: number) => Math.min(GRID - 1, Math.floor((Math.atan(v / m[k]) * 4 / Math.PI + 1) / 2 * GRID)); return ((d[k] > 0 ? 0 : 3) + k) * GRID * GRID + q(d[(k + 1) % 3]) * GRID + q(d[(k + 2) % 3]) }
  const short = (v: number) => Math.round((v + .5) / 8192 * 32767 - 32767)
  const byLight = new Uint32Array(n), tally = new Uint32Array(257)
  for (let i = 0; i < n; i++) tally[256 - rgbm[4 * i + 3]]++
  for (let i = 1; i < 257; i++) tally[i] += tally[i - 1]
  for (let i = 0; i < n; i++) byLight[tally[255 - rgbm[4 * i + 3]]++] = i
  for (let i = 0; i < n; i++) {
    let X = short(x[i]) / 32767, Y = short(y[i]) / 32767
    const z = 1 - Math.abs(X) - Math.abs(Y)
    if (z < 0) { const was = X; X = (1 - Math.abs(Y)) * (was >= 0 ? 1 : -1); Y = (1 - Math.abs(was)) * (Y >= 0 ? 1 : -1) }
    const d = norm([X, Y, z]); D.set(d, 3 * i); count[(id[i] = patch(d)) + 1]++
  }
  for (let i = 1; i < count.length; i++) count[i] += count[i - 1]
  const at = count.slice(), data = new Uint8Array(n * 8), short16 = new Int16Array(data.buffer), flux = new Float32Array(n), mid = new Float64Array(count.length * 3), wide = new Float32Array(count.length)
  for (let o = 0; o < n; o++) {
    const i = byLight[o], j = at[id[i]]++
    short16[4 * j] = short(x[i]); short16[4 * j + 1] = short(y[i]); data.set(rgbm.subarray(4 * i, 4 * i + 4), 8 * j + 4)
    flux[j] = 2 ** (rgbm[4 * i + 3] / 255 * 14 - 6)
    for (let k = 0; k < 3; k++) mid[3 * id[i] + k] += D[3 * i + k]
  }
  const centre = (c: number): V => norm([mid[3 * c], mid[3 * c + 1], mid[3 * c + 2]])
  const middles = Array.from({ length: count.length - 1 }, (_, c) => centre(c))
  for (let i = 0; i < n; i++) wide[id[i]] = Math.max(wide[id[i]], Math.acos(Math.min(1, dot([D[3 * i], D[3 * i + 1], D[3 * i + 2]], middles[id[i]]))))
  const list = middles.flatMap((c, i) => count[i + 1] > count[i] ? [{ from: count[i], to: count[i + 1], c, r: wide[i] + .002 }] : [])
  return { list, flux, data }
}

export class Galaxy {
  ready = false
  /** 0: the black hole is there. 1: it has been taken away. */
  gone = 0
  calm = false
  held = false
  onHold: ((held: boolean) => void) | null = null
  private readonly gl: WebGL2RenderingContext
  private readonly P: Record<'sky' | 'dot' | 'arc' | 'down' | 'up' | 'post', Program>
  private readonly lens = new Lens()
  private readonly forward: WebGLTexture
  private readonly back: WebGLTexture
  private sky: WebGLTexture | null = null; private core: WebGLTexture | null = null; private fine: WebGLTexture | null = null
  private stars: Stars | null = null
  private readonly bare: WebGLVertexArrayObject
  private vaoDot: WebGLVertexArrayObject | null = null; private vaoArc: WebGLVertexArrayObject | null = null
  private scene: Target | null = null; private mips: Target[] = []
  private W = 1; private H = 1; private cssW = 1; private cssH = 1; private upright = false; private tan: [number, number] = [1, 1]; private focal = 1
  private scale: number; private slow = 0; private seen = 0
  private cam: Q = [0, 0, 0, 1]; private hole: V = CENTRE; private r = 30
  private clock = MEETING - 6
  private user: { cam: Q; hole: V } | null = null
  private idle = 1e9; private share = 1; private zoom = 1
  private hold: { kind: 'hole' | 'sky'; x: number; y: number; px: number; py: number } | null = null
  private spin = { kind: 'hole' as 'hole' | 'sky', axis: [0, 0, 1] as V, w: 0 }
  private readonly points = new Map<number, [number, number]>(); private pinch = 0
  private readonly stop = new AbortController()

  constructor(readonly canvas: HTMLCanvasElement, private readonly small: boolean) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' })
    if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) throw new Error('WebGL2 float rendering is not available')
    this.gl = gl
    gl.getExtension('OES_texture_half_float_linear')
    this.scale = Math.min(window.devicePixelRatio || 1, 2)
    this.bare = gl.createVertexArray()!
    gl.bindVertexArray(this.bare)
    this.P = { sky: makeProgram(gl, 'sky', quadVS, skyFS), dot: makeProgram(gl, 'dot', starVS(0), starFS(0)), arc: makeProgram(gl, 'arc', starVS(1), starFS(1)), down: makeProgram(gl, 'down', quadVS, downFS), up: makeProgram(gl, 'up', quadVS, upFS), post: makeProgram(gl, 'post', quadVS, postFS) }
    const table = () => { const t = this.texture(gl.NEAREST, gl.NEAREST); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, SAMPLES, 1); return t }
    this.forward = table(); this.back = table()
    this.listen()
  }

  private texture(min: number, mag: number, wrap: number = this.gl.CLAMP_TO_EDGE, wrapT: number = this.gl.CLAMP_TO_EDGE) {
    const gl = this.gl, t = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mag)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrapT)
    return t
  }

  async load(folder: string) {
    const gl = this.gl, { signal } = this.stop
    const picture = async (name: string) => {
      const answer = await fetch(folder + name, { signal })
      if (!answer.ok) throw new Error(`${name}: ${answer.status}`)
      const b = await createImageBitmap(await answer.blob(), { colorSpaceConversion: 'none' }), max = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE) as number, this.small ? 4096 : 16384)
      return b.width > max ? createImageBitmap(b, { resizeWidth: max, resizeHeight: Math.round(b.height * max / b.width), resizeQuality: 'high' }) : b
    }
    const [a, b, c, packed] = await Promise.all([picture('sky.webp'), picture('centre.webp'), picture('grain.webp'), unpack(folder + 'stars.gz', signal)])
    if (gl.isContextLost()) return
    const wide = gl.getExtension('EXT_texture_filter_anisotropic')
    const send = (image: ImageBitmap, format: number, wrap: number, wrapT: number) => {
      const t = this.texture(gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, wrap, wrapT)
      gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(image.width, image.height))) + 1, format, image.width, image.height)
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, image); gl.generateMipmap(gl.TEXTURE_2D)
      if (wide) gl.texParameterf(gl.TEXTURE_2D, wide.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(wide.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number))
      image.close()
      return t
    }
    this.sky = send(a, gl.SRGB8_ALPHA8, gl.REPEAT, gl.CLAMP_TO_EDGE); this.core = send(b, gl.SRGB8_ALPHA8, gl.CLAMP_TO_EDGE, gl.CLAMP_TO_EDGE); this.fine = send(c, gl.RGBA8, gl.REPEAT, gl.REPEAT)
    const stars = this.stars = sortStars(packed)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, stars.data, gl.STATIC_DRAW)
    const layout = (each: number) => { const v = gl.createVertexArray()!; gl.bindVertexArray(v); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.SHORT, true, 8, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, 8, 4); gl.vertexAttribDivisor(0, each); gl.vertexAttribDivisor(1, each); return v }
    this.vaoDot = layout(0); this.vaoArc = layout(1)
    gl.bindVertexArray(this.bare)
    this.ready = true
  }

  resize(cssW = this.cssW, cssH = this.cssH) {
    const gl = this.gl
    this.cssW = Math.max(2, cssW); this.cssH = Math.max(2, cssH); this.upright = this.cssH > this.cssW * 1.05
    const W = Math.round(this.cssW * this.scale), H = Math.round(this.cssH * this.scale), shape = W / H
    // the ring always fits: 43 degrees across on a phone, 54 degrees tall on a desktop
    if (shape >= 1) { const y = Math.tan(27 * RAD) * Math.min(1, 1.6 / shape + .12); this.tan = [y * shape, y] } else { const x = Math.tan(21.5 * RAD) * Math.max(1, shape / .62); this.tan = [x, x / shape] }
    this.focal = H / 2 / this.tan[1]
    if (W === this.W && H === this.H && this.scene) return
    this.W = this.canvas.width = W; this.H = this.canvas.height = H
    for (const m of [this.scene, ...this.mips]) if (m) { gl.deleteTexture(m.t); gl.deleteFramebuffer(m.f) }
    const format = gl.getExtension('EXT_color_buffer_float') ? gl.R11F_G11F_B10F : gl.RGBA16F
    const target = (w: number, h: number): Target => {
      const t = this.texture(gl.LINEAR, gl.LINEAR), f = gl.createFramebuffer()!
      gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0)
      return { t, f, w, h }
    }
    this.scene = target(W, H); this.mips = []
    for (let i = 0, w = W, h = H; i < 6; i++) { w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); this.mips.push(target(w, h)) }
  }

  /** Lets go of what the visitor did and starts shortly before the hole meets the centre of the Milky Way. */
  restart(clock = MEETING - 6) { this.user = null; this.share = 1; this.zoom = 1; this.spin.w = 0; this.clock = this.calm ? MEETING - 2.2 : clock; this.r = this.path(this.clock).r }

  private path(t: number) {
    // a figure of eight through the centre; time runs slowly at the crossing
    const w = 2 * Math.PI / LAP, x = w * (t - MEETING), ph = x - .3 * Math.sin(2 * x), sx = Math.sin(ph), sy = Math.sin(2 * ph)
    const roll = ((this.upright ? 57 : 24) + 2.2 * Math.sin(w * t * .5 + .6)) * RAD
    const off = this.upright ? [-4 * sx - 4.5 * sy, -29 * sx] : [27 * sx, -10 * sx + 8 * sy], at = this.upright ? [0, 1.5] : [4.5, 1.5]
    const r0 = norm(cross(CENTRE, [0, 0, 1])), u0 = cross(r0, CENTRE)
    const right = sum([Math.cos(roll), r0], [-Math.sin(roll), u0]), up = sum([Math.sin(roll), r0], [Math.cos(roll), u0])
    const place = (x: number, y: number) => norm(sum([1, CENTRE], [Math.tan(x * RAD), right], [Math.tan(y * RAD), up]))
    const f = place(off[0] * .16 - at[0], off[1] * .16 - at[1]), r = norm(sum([1, right], [-dot(right, f), f]))
    return { cam: qfrom(r, cross(r, f), f), hole: place(off[0], off[1]), r: 27 + 13 * (1 - Math.exp(-(off[0] ** 2 + off[1] ** 2) / 260)) }
  }

  private listen() {
    const { canvas } = this, { signal } = this.stop
    canvas.addEventListener('pointerdown', event => {
      canvas.setPointerCapture(event.pointerId); this.points.set(event.pointerId, this.spot(event))
      if (this.points.size === 2) { this.pinch = this.spread(); this.hold = null; return }
      if (!this.user || this.share > 0) this.user = { cam: [...this.cam], hole: [...this.hole] }
      this.share = 0; this.idle = 0; this.spin.w = 0
      const [x, y] = this.spot(event), near = Math.acos(Math.min(1, dot(qrot(this.cam, this.local(x, y)), this.hole)))
      this.hold = { kind: near < this.lens.ring * 1.15 ? 'hole' : 'sky', x, y, px: x, py: y }
      this.held = true; this.onHold?.(true)
    }, { signal })
    canvas.addEventListener('pointermove', event => {
      if (this.points.has(event.pointerId)) this.points.set(event.pointerId, this.spot(event))
      if (this.points.size === 2) { const d = this.spread(); if (this.pinch) this.zoomBy(d / this.pinch); this.pinch = d; return }
      if (this.hold) [this.hold.x, this.hold.y] = this.spot(event)
    }, { signal })
    const drop = (event: PointerEvent) => { this.points.delete(event.pointerId); this.pinch = 0; if (!this.points.size) { this.hold = null; this.held = false; this.onHold?.(false) } }
    canvas.addEventListener('pointerup', drop, { signal }); canvas.addEventListener('pointercancel', drop, { signal })
    canvas.addEventListener('wheel', event => { event.preventDefault(); this.zoomBy(Math.exp(-event.deltaY * .0012)) }, { passive: false, signal })
  }
  private spot(event: PointerEvent): [number, number] { const box = this.canvas.getBoundingClientRect(); return [event.clientX - box.left, event.clientY - box.top] }
  private spread() { const [a, b] = [...this.points.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]) }
  zoomBy(k: number) { this.zoom = Math.min(2.2, Math.max(.6, this.zoom * k)) }
  /** Moves the hole across the picture, for the keyboard. */
  nudge(x: number, y: number) { if (!this.user || this.share > 0) this.user = { cam: [...this.cam], hole: [...this.hole] }; this.share = 0; this.idle = 0; this.drag('hole', norm([-y, x, 0]), Math.hypot(x, y) * RAD) }
  private local(x: number, y: number) { return norm([(x / this.cssW * 2 - 1) * this.tan[0], (1 - y / this.cssH * 2) * this.tan[1], -1]) }
  private drag(kind: 'hole' | 'sky', axis: V, t: number) {
    const user = this.user!
    if (kind === 'hole') user.hole = norm(rotate(user.hole, qrot(user.cam, axis), t))
    else { const q = qaxis(qrot(user.cam, axis), -t); user.cam = qnorm(qmul(q, user.cam)); user.hole = norm(qrot(q, user.hole)) }
  }

  step(dt: number) {
    if (this.user) {
      const hold = this.hold
      if (hold) {
        this.idle = 0
        const k = 1 - Math.exp(-dt * 16), nx = hold.px + (hold.x - hold.px) * k, ny = hold.py + (hold.y - hold.py) * k
        const a = this.local(hold.px, hold.py), b = this.local(nx, ny), c = cross(a, b), s = Math.hypot(...c), t = s < 1e-9 ? 0 : Math.atan2(s, dot(a, b)), axis: V = s < 1e-9 ? [0, 0, 1] : [c[0] / s, c[1] / s, c[2] / s]
        hold.px = nx; hold.py = ny
        this.drag(hold.kind, axis, t); this.spin = { kind: hold.kind, axis, w: dt > 0 ? t / dt : 0 }
      } else {
        this.idle += dt
        if (this.spin.w > 1e-4) { this.drag(this.spin.kind, this.spin.axis, this.spin.w * dt); this.spin.w *= Math.exp(-dt * 1.7) }
      }
      this.share = this.calm ? 0 : smooth(9, 17, this.idle)
    }
    if (!this.calm) this.clock += dt * (this.user ? this.share : 1)
    const s = this.path(this.clock)
    if (this.user && this.share < 1) { this.cam = slerp(this.user.cam, s.cam, this.share); this.hole = norm(sum([1 - this.share, this.user.hole], [this.share, s.hole])) } else { this.user = null; this.cam = s.cam; this.hole = s.hole }
    if (this.share >= 1) this.zoom += (1 - this.zoom) * (1 - Math.exp(-dt * .25))
    const want = s.r / this.zoom
    this.r += (want - this.r) * (dt > 0 ? 1 - Math.exp(-dt * 5) : 1)
  }

  private drawStars(common: Record<string, unknown>, f: V) {
    const gl = this.gl, stars = this.stars!, { lens, hole: h, focal } = this, size = LOOK.starSize * RAD, point = LOOK.point * (this.scale > 1.5 ? 1.12 : 1)
    const half = Math.atan(Math.hypot(...this.tan)) + .02, faintest = .004 * 6.2832 * point * point / ((focal / 2005) ** 2 * LOOK.stars), runs: [number, number][][] = [[], []], arcs: Cell[] = []
    const table = lens.back, at = (th: number) => { const x = Math.min(SAMPLES - 1.001, Math.max(0, (th + Math.PI) / (2 * Math.PI) * (SAMPLES - 1))), i = x | 0, t = x - i; return [table[4 * i] + (table[4 * i + 4] - table[4 * i]) * t, table[4 * i + 1] + (table[4 * i + 5] - table[4 * i + 1]) * t] }
    const brighter = (c: Cell, least: number) => { let a = c.from, b = c.to; while (a < b) { const m = (a + b) >> 1; if (stars.flux[m] > least) a = m + 1; else b = m } return a - c.from }
    const aside = Math.acos(Math.min(1, dot(h, f)))
    for (const c of stars.list) {
      const ct = Math.min(1, dot(c.c, h)), th = Math.acos(Math.max(-1, ct)), near = Math.max(.004, th - c.r), sn = Math.sin(Math.min(near, 1.57))
      const A = at(th)[0], e = norm(sum([1, c.c], [-ct, h])), image = sum([Math.cos(A), h], [Math.sin(A), e]), [a1, m1] = at(near), wide = Math.max(1, Math.sin(a1) / sn)
      if (th < c.r + .35 || Math.acos(Math.max(-1, Math.min(1, dot(image, f)))) < half + c.r * wide) { const n = brighter(c, faintest / Math.max(1, m1 * wide)); if (n) runs[0].push([c.from, n]) }
      // the second image, on the far side of the hole inside the ring
      if (aside < half + lens.ring) { const [a2, m2] = at(-near), n = brighter(c, faintest / (m2 * Math.sin(a2) / sn)); if (n) runs[1].push([c.from, n]) }
      if (th < c.r + .05) arcs.push(c)
    }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE)
    for (const kind of ['dot', 'arc'] as const) for (const image of [0, 1]) {
      useProgram(gl, this.P[kind], { ...common, uRes: [this.W, this.H], uFocal: focal, uGain: LOOK.stars, uBoost: 1, uSize: size, uPsf: point, uImg: image ? -1 : 1 } as never)
      gl.bindVertexArray(kind === 'dot' ? this.vaoDot : this.vaoArc)
      if (kind === 'dot') for (const [i, n] of runs[image]) gl.drawArrays(gl.POINTS, i, n)
      else for (const c of arcs) { gl.vertexAttribPointer(0, 2, gl.SHORT, true, 8, 8 * c.from); gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, 8, 8 * c.from + 4); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, c.to - c.from) }
    }
    gl.disable(gl.BLEND); gl.bindVertexArray(this.bare)
  }

  draw() {
    const gl = this.gl, scene = this.scene
    if (!this.ready || !scene) return
    // a lighter black hole at the same distance bends light like a full one further off
    const far = this.r * Math.exp(this.gone * 13)
    if (this.lens.update(far)) for (const [t, data] of [[this.forward, this.lens.forward], [this.back, this.lens.back]] as const) { gl.bindTexture(gl.TEXTURE_2D, t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, SAMPLES, 1, gl.RGBA, gl.FLOAT, data) }
    const r = qrot(this.cam, [1, 0, 0]), u = qrot(this.cam, [0, 1, 0]), f = qrot(this.cam, [0, 0, -1])
    const common = { uForward: this.forward, uBack: this.back, uShadow: this.lens.shadow, uLmax: this.lens.span, uCam: [...r, ...u, ...f], uTan: this.tan, uHole: this.hole }
    const pass = (target: Target | null, program: Program, values: Record<string, unknown>) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target?.f ?? null); gl.viewport(0, 0, target?.w ?? this.W, target?.h ?? this.H)
      useProgram(gl, program, values as never); gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    gl.disable(gl.BLEND); gl.bindVertexArray(this.bare)
    pass(scene, this.P.sky, { ...common, uSky: this.sky, uCore: this.core, uFine: this.fine, uWob: LOOK.wobble / 360, uGrain: LOOK.grain, uPx: 1 / this.focal, uExposure: LOOK.exposure / .62, ...PATCH })
    this.drawStars(common, f)
    let from = scene
    this.mips.forEach((m, i) => { pass(m, this.P.down, { uT: from.t, uS: [1 / from.w, 1 / from.h], uFirst: i ? 0 : 1 }); from = m })
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE)
    for (let i = this.mips.length - 1; i > 0; i--) { const s = this.mips[i]; pass(this.mips[i - 1], this.P.up, { uT: s.t, uS: [1 / s.w, 1 / s.h], uW: .62 }) }
    gl.disable(gl.BLEND)
    pass(null, this.P.post, { uT: scene.t, uB: this.mips[0].t, uBloom: LOOK.bloom * .25 })
  }

  /** Fewer pixels when frames come late. `ms`: time since the last frame. */
  pace(ms: number) {
    if (++this.seen < 60) return
    this.slow = ms > 21 && ms < 200 ? this.slow + 1 : Math.max(0, this.slow - .34)
    if (this.slow > 24 && this.scale > .8) { this.scale = Math.max(.8, this.scale * .82); this.slow = 0; this.seen = 0; this.resize() }
  }

  dispose() { this.stop.abort(); this.gl.getExtension('WEBGL_lose_context')?.loseContext() }
}
