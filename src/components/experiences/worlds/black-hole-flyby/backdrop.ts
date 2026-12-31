/** The Milky Way behind everything: the ESO photographs with their stars taken out, and every star drawn again as its own bent image. */
import type { GasView } from './engine'
import { LOOK, arcFS, arcVS, dotFS, dotVS, downFS, quadVS, skyFS, upFS } from './backdrop-shaders'
import { makeProgram, unpack, useProgram, type Program } from './gl'
import { Lens, SAMPLES } from './lens'
import { dot, unit as norm, type V3 } from './turns'

type V = V3

/** Where the detailed picture of the centre sits in the sky. */
const PATCH = { uPc: [.9823574395995557, -.11355185268810905, .14859285855822085], uPr: [-.18677361255678668, -.5555215100434794, .8102539537277803], uPu: [.009459308425714838, .8237122244024977, .5669291779878655], uPh: [.3066851700379009, .17490638603724037] }

type Target = { t: WebGLTexture; f: WebGLFramebuffer; w: number; h: number }
type Cell = { from: number; to: number; c: V; r: number }
type Stars = { list: Cell[]; flux: Float32Array; data: Uint8Array }

/** Undoes tools/pack-stars: distances between neighbours on a 14-bit grid, then colour and brightness, each in its own block. */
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
    flux[j] = 2 ** ((rgbm[4 * i + 3] / 255 * 14 - 6) * LOOK.steep)
    for (let k = 0; k < 3; k++) mid[3 * id[i] + k] += D[3 * i + k]
  }
  const centre = (c: number): V => norm([mid[3 * c], mid[3 * c + 1], mid[3 * c + 2]])
  const middles = Array.from({ length: count.length - 1 }, (_, c) => centre(c))
  for (let i = 0; i < n; i++) wide[id[i]] = Math.max(wide[id[i]], Math.acos(Math.min(1, dot([D[3 * i], D[3 * i + 1], D[3 * i + 2]], middles[id[i]]))))
  const list = middles.flatMap((c, i) => count[i + 1] > count[i] ? [{ from: count[i], to: count[i + 1], c, r: wide[i] + .002 }] : [])
  return { list, flux, data }
}

/** How the disc lies in the sky: rows are the sky's axes, written in the frame of the disc. */
export type SkyTurn = readonly [V3, V3, V3]

export class Backdrop {
  /** The wide picture has arrived; the stars and the fine picture of the centre follow. */
  ready = false
  complete = false
  scene: Target | null = null
  mips: Target[] = []
  private readonly P: Record<'sky' | 'dot' | 'arc' | 'down' | 'up', Program>
  private readonly lens = new Lens()
  private readonly forward: WebGLTexture
  private readonly back: WebGLTexture
  private sky: WebGLTexture | null = null; private core: WebGLTexture; private fine: WebGLTexture; private detail = 0
  private stars: Stars | null = null
  private starBuffer: WebGLBuffer | null = null
  private vaoDot: WebGLVertexArrayObject | null = null; private vaoArc: WebGLVertexArrayObject | null = null
  private readonly stop = new AbortController()

  constructor(private readonly gl: WebGL2RenderingContext, private readonly empty: WebGLVertexArrayObject, private readonly small: boolean) {
    this.P = { sky: makeProgram(gl, 'sky', quadVS, skyFS), dot: makeProgram(gl, 'dot', dotVS, dotFS), arc: makeProgram(gl, 'arc', arcVS, arcFS), down: makeProgram(gl, 'star glow down', quadVS, downFS), up: makeProgram(gl, 'star glow up', quadVS, upFS) }
    const table = () => { const t = this.texture(gl.NEAREST, gl.NEAREST); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, SAMPLES, 1); return t }
    this.forward = table(); this.back = table()
    const grey = () => { const t = this.texture(gl.LINEAR, gl.LINEAR, gl.REPEAT, gl.REPEAT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([64, 128, 128, 255])); return t }
    this.core = grey(); this.fine = grey()
  }

  /** What a drawing of the bare sky needs. */
  get maps() { return { uSky: this.sky, uCore: this.core, uFine: this.fine, uDetail: this.detail, uWob: LOOK.wobble / 360, uGrain: LOOK.grain, uBand: LOOK.band, ...PATCH } }

  get programs() { return Object.values(this.P) }
  /** Angle from the middle of the hole to the bright ring of starlight. */
  get ring() { return this.lens.ring }

  private texture(min: number, mag: number, wrap: number = this.gl.CLAMP_TO_EDGE, wrapT: number = this.gl.CLAMP_TO_EDGE) {
    const gl = this.gl, t = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mag)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrapT)
    return t
  }

  /** The wide picture first, so that there is a sky within a moment; then the rest. */
  async load(folder: string, onStep: () => void) {
    const gl = this.gl, { signal } = this.stop
    const images = new Set<ImageBitmap>()
    let abandoned = false
    const picture = async (name: string) => {
      const answer = await fetch(folder + name, { signal })
      if (!answer.ok) throw new Error(`${name}: ${answer.status}`)
      const b = await createImageBitmap(await answer.blob(), { colorSpaceConversion: 'none' }), max = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE) as number, this.small ? 4096 : 16384)
      let bitmap = b
      if (b.width > max) {
        try { bitmap = await createImageBitmap(b, { resizeWidth: max, resizeHeight: Math.round(b.height * max / b.width), resizeQuality: 'high' }) }
        finally { b.close() }
      }
      if (abandoned || signal.aborted) {
        bitmap.close()
        throw new DOMException('Sky no longer needed', 'AbortError')
      }
      images.add(bitmap)
      return bitmap
    }
    const wide = gl.getExtension('EXT_texture_filter_anisotropic')
    const send = (image: ImageBitmap, format: number, wrap: number, wrapT: number) => {
      const t = this.texture(gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, wrap, wrapT)
      gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(image.width, image.height))) + 1, format, image.width, image.height)
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, image); gl.generateMipmap(gl.TEXTURE_2D)
      if (wide) gl.texParameterf(gl.TEXTURE_2D, wide.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(wide.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number))
      image.close()
      images.delete(image)
      return t
    }
    try {
      const first = this.ready ? null : picture('sky.webp')
      const rest = Promise.all([picture('centre.webp'), picture('grain.webp'), unpack(folder + 'stars.gz', signal)])
      // The extra files can finish (or fail) before the wide picture.
      rest.catch(() => {})
      if (first) {
        const panorama = await first
        if (signal.aborted || gl.isContextLost()) return
        this.sky = send(panorama, gl.SRGB8_ALPHA8, gl.REPEAT, gl.CLAMP_TO_EDGE)
        this.ready = true
        onStep()
      }
      const [b, c, packed] = await rest
      if (signal.aborted || gl.isContextLost()) return
      const stars = sortStars(packed)
      gl.deleteTexture(this.core)
      gl.deleteTexture(this.fine)
      this.core = send(b, gl.SRGB8_ALPHA8, gl.CLAMP_TO_EDGE, gl.CLAMP_TO_EDGE)
      this.fine = send(c, gl.RGBA8, gl.REPEAT, gl.REPEAT)
      this.detail = 1
      this.starBuffer = gl.createBuffer()
      gl.bindBuffer(gl.ARRAY_BUFFER, this.starBuffer)
      gl.bufferData(gl.ARRAY_BUFFER, stars.data, gl.STATIC_DRAW)
      const layout = (each: number) => {
        const v = gl.createVertexArray()!
        gl.bindVertexArray(v)
        gl.enableVertexAttribArray(0)
        gl.vertexAttribPointer(0, 2, gl.SHORT, true, 8, 0)
        gl.enableVertexAttribArray(1)
        gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, 8, 4)
        gl.vertexAttribDivisor(0, each)
        gl.vertexAttribDivisor(1, each)
        return v
      }
      this.vaoDot = layout(0)
      this.vaoArc = layout(1)
      gl.bindVertexArray(this.empty)
      this.stars = stars
      this.complete = true
      onStep()
    } finally {
      // Decodes can finish after another file failed or the route changed.
      abandoned = true
      for (const image of images) image.close()
    }
  }

  /** `glow`: how much wider this picture is than the one the glow of the stars was painted for. */
  resize(W: number, H: number, glow = 1) {
    const gl = this.gl
    if (this.scene?.w === W && this.scene.h === H) return
    for (const m of [this.scene, ...this.mips]) if (m) { gl.deleteTexture(m.t); gl.deleteFramebuffer(m.f) }
    const target = (w: number, h: number): Target => {
      const t = this.texture(gl.LINEAR, gl.LINEAR), f = gl.createFramebuffer()!
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R11F_G11F_B10F, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0)
      return { t, f, w, h }
    }
    this.scene = target(W, H); this.mips = []
    for (let i = 0, w = Math.round(W / glow), h = Math.round(H / glow); i < 5; i++) { w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); this.mips.push(target(w, h)) }
  }

  /**
   * Draws the sky into `scene`, as if there were no gas. `turn`: how the sky is hung around the disc.
   * The bending is the exact one for a hole that does not spin, seen from where the eye is; a moving eye sees everything crowd forward.
   */
  draw(view: GasView, turn: SkyTurn) {
    const gl = this.gl, scene = this.scene
    if (!this.ready || !scene) return
    const D = Math.hypot(...view.p), W = scene.w, H = scene.h, aspect = W / H
    // a lighter black hole at the same distance bends light like a full one further off
    const far = Math.min(4e6, D / Math.max(view.mass, 1e-9))
    if (this.lens.update(Math.max(1.0005, far))) for (const [t, data] of [[this.forward, this.lens.forward], [this.back, this.lens.back]] as const) { gl.bindTexture(gl.TEXTURE_2D, t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, SAMPLES, 1, gl.RGBA, gl.FLOAT, data) }
    const inSky = (v: V3): V => [dot(turn[0], v), dot(turn[1], v), dot(turn[2], v)]
    const hole = inSky([-view.p[0] / D, -view.p[1] / D, -view.p[2] / D]), r = inSky(view.r), u = inSky(view.u), f = inSky(view.f), beta = inSky(view.beta)
    const gamma = 1 / Math.sqrt(1 - dot(beta, beta)), tan = [view.tanY * aspect, view.tanY] as const, focal = H / 2 / view.tanY
    const common = { uForward: this.forward, uBack: this.back, uShadow: this.lens.shadow, uLmax: this.lens.span, uCam: [...r, ...u, ...f], uTan: tan, uShift: view.shift, uHole: hole, uBeta: beta, uGam: gamma, uBlue: view.colourShift / Math.sqrt(1 - view.mass / D) + 1 - view.colourShift }
    const pass = (target: Target, program: Program, values: Record<string, unknown>) => { gl.bindFramebuffer(gl.FRAMEBUFFER, target.f); gl.viewport(0, 0, target.w, target.h); useProgram(gl, program, values as never); gl.drawArrays(gl.TRIANGLES, 0, 3) }
    gl.disable(gl.BLEND); gl.bindVertexArray(this.empty)
    pass(scene, this.P.sky, { ...common, ...this.maps, uPx: 1 / focal, uExposure: LOOK.exposure / .62 })
    if (this.stars) this.drawStars(common, view, hole, beta, gamma, focal, [r, u, f], tan, W, H)
    let from = scene
    this.mips.forEach((m, i) => { pass(m, this.P.down, { uT: from.t, uS: [.5 / m.w, .5 / m.h], uFirst: i ? 0 : 1 }); from = m })
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE)
    for (let i = this.mips.length - 1; i > 0; i--) { const s = this.mips[i]; pass(this.mips[i - 1], this.P.up, { uT: s.t, uS: [1 / s.w, 1 / s.h], uW: .62 }) }
    gl.disable(gl.BLEND)
  }

  private drawStars(common: Record<string, unknown>, view: GasView, h: V, beta: V, gamma: number, focal: number, [, , f]: [V, V, V], tan: readonly [number, number], W: number, H: number) {
    const gl = this.gl, stars = this.stars!, lens = this.lens
    // A sharper screen gets finer stars, not just the same ones with more pixels in them.
    const point = LOOK.point * Math.max(1, H / 1300) ** .7, shiftUp = (1 + Math.hypot(...beta)) / (1 - Math.hypot(...beta)), faintest = .004 * 6.2832 * point * point / ((focal / 2005) ** 2 * LOOK.stars * shiftUp)
    // widest angle from the middle of the picture to a corner, in the frame of someone hovering
    const reach = Math.hypot(tan[0] * (1 + Math.abs(view.shift[0])), tan[1] * (1 + Math.abs(view.shift[1])))
    const rest = (d: V): V => { const k = dot(beta, d), q = gamma * (1 - k), a = gamma * gamma / (gamma + 1) * k - gamma; return [(d[0] + a * beta[0]) / q, (d[1] + a * beta[1]) / q, (d[2] + a * beta[2]) / q] }
    const speed = Math.hypot(...beta), fr = norm(rest(f)), half = Math.min(Math.PI, Math.atan(reach) * Math.sqrt((1 + speed) / (1 - speed)) + .03)
    const table = lens.back, at = (th: number) => { const x = Math.min(SAMPLES - 1.001, Math.max(0, (th + Math.PI) / (2 * Math.PI) * (SAMPLES - 1))), i = x | 0, t = x - i; return [table[4 * i] + (table[4 * i + 4] - table[4 * i]) * t, table[4 * i + 1] + (table[4 * i + 5] - table[4 * i + 1]) * t] }
    const brighter = (c: Cell, least: number) => { let a = c.from, b = c.to; while (a < b) { const m = (a + b) >> 1; if (stars.flux[m] > least) a = m + 1; else b = m } return a - c.from }
    const runs: [number, number][][] = [[], []], arcs: Cell[] = [], aside = Math.acos(Math.max(-1, Math.min(1, dot(h, fr))))
    for (const c of stars.list) {
      const ct = Math.min(1, dot(c.c, h)), th = Math.acos(Math.max(-1, ct)), near = Math.max(.004, th - c.r), sn = Math.sin(Math.min(near, 1.57))
      const A = at(th)[0], s = Math.sqrt(Math.max(1e-9, 1 - ct * ct)), e: V = [(c.c[0] - ct * h[0]) / s, (c.c[1] - ct * h[1]) / s, (c.c[2] - ct * h[2]) / s], ca = Math.cos(A), sa = Math.sin(A)
      const image: V = [ca * h[0] + sa * e[0], ca * h[1] + sa * e[1], ca * h[2] + sa * e[2]], [a1, m1] = at(near), wide = Math.max(1, Math.sin(a1) / sn)
      if (th < c.r + .35 || Math.acos(Math.max(-1, Math.min(1, dot(image, fr)))) < half + c.r * wide) { const n = brighter(c, faintest / Math.max(1, m1 * wide)); if (n) runs[0].push([c.from, n]) }
      // the second image, on the far side of the hole inside the ring
      if (aside < half + lens.ring) { const [a2, m2] = at(-near), n = brighter(c, faintest / (m2 * Math.sin(a2) / sn)); if (n) runs[1].push([c.from, n]) }
      if (th < c.r + .05) arcs.push(c)
    }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE)
    // Arc offsets are set afresh for each cell. ARRAY_BUFFER is global,
    // not part of the VAO: the hull or its late shadow map can change it.
    gl.bindBuffer(gl.ARRAY_BUFFER, this.starBuffer)
    for (const kind of ['dot', 'arc'] as const) for (const image of [0, 1]) {
      useProgram(gl, this.P[kind], { ...common, uRes: [W, H], uFocal: focal, uGain: LOOK.stars, uSteep: LOOK.steep, uBoost: 1, uSize: LOOK.starSize * Math.PI / 180, uPsf: point, uImg: image ? -1 : 1 } as never)
      gl.bindVertexArray(kind === 'dot' ? this.vaoDot : this.vaoArc)
      if (kind === 'dot') for (const [i, n] of runs[image]) gl.drawArrays(gl.POINTS, i, n)
      else for (const c of arcs) { gl.vertexAttribPointer(0, 2, gl.SHORT, true, 8, 8 * c.from); gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, 8, 8 * c.from + 4); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, c.to - c.from) }
    }
    gl.disable(gl.BLEND); gl.bindVertexArray(this.empty)
  }

  dispose() {
    this.stop.abort()
    this.gl.deleteVertexArray(this.vaoDot)
    this.gl.deleteVertexArray(this.vaoArc)
    this.gl.deleteBuffer(this.starBuffer)
  }
}
