/** Draws the black hole with its glowing disc. Every view of this world except the Milky Way one goes through here. */
import { Fine } from '~/lib/fine-screen'
import { BLUE_NOISE } from './blue-noise'
import { makeProgram, makeTarget, makeTexture, openGl, useProgram, type Program, type Uniform } from './gl'
import * as S from './shaders'
import { Ship } from './ship'

export type V3 = readonly [number, number, number]
export type GasView = {
  /** The eye, in black-hole radii, and which way it looks. The disc lies in the xy plane. */
  p: V3; f: V3; r: V3; u: V3
  /** Tangent of half the vertical field of view. */
  tanY: number
  /** Where the line of sight meets the screen: 0, 0 is the middle, 1 the edge. */
  shift: readonly [number, number]
  /** Speed of the eye relative to someone hovering at the same place, in light speeds. */
  beta: V3
  /** 1: the real black hole. 0: light goes straight. */
  mass: number
  exposure: number
  /** Telescope smear in black-hole radii (standard deviation), and how far the picture is coloured like the 2019 photo. */
  smear: number
  photo: number
  photoExposure: number
  tint: number
  colourShift: number
  stars: number
  /** 1: the outer disc is drawn as clouds with depth, for standing close to it. 0: a thin sheet. */
  cloud: number
  fade: number
  ship: number
}

export const LOOK = { peak: 2800, inner: .40, glow: .15, sheet: .75, streak: 6, swell: 1.5, light: 9, ember: .015, thick: .09, bloom: .17, exposure: 1.9 }
type Level = { w: number; h: number; d: WebGLTexture; u: WebGLTexture; df: WebGLFramebuffer; uf: WebGLFramebuffer }
type Rig = { c: WebGLTexture; m: WebGLTexture; cf: WebGLFramebuffer }

const halton = (i: number, base: number) => { let f = 1, r = 0; while (i > 0) { f /= base; r += f * (i % base); i = Math.floor(i / base) } return r }
const CYCLE = 38, NOISE = 128, SKY = 256

export class GasRenderer {
  readonly gl: WebGL2RenderingContext
  private programs: Record<'noise' | 'geo' | 'light' | 'sky' | 'march' | 'taa' | 'down' | 'up' | 'gauss' | 'final', Program>
  private blue: WebGLTexture
  private noise: WebGLTexture | null = null
  private sky: WebGLTexture | null = null
  private geo: WebGLTexture; private geoTarget: WebGLFramebuffer
  private lit: WebGLTexture; private litTarget: WebGLFramebuffer
  private readonly gw: number; private readonly gh: number
  private rig: Rig | null = null
  private history: WebGLTexture[] = []; private historyTargets: WebGLFramebuffer[] = []
  private levels: Level[] = []
  private soft: { w: number; h: number; t: WebGLTexture; f: WebGLFramebuffer; a: WebGLTexture; af: WebGLFramebuffer }[] = []
  private turn = 0; private frame = 0; private reset = true
  private before: GasView | null = null
  W = 0; H = 0; w = 0; h = 0
  private cssW = 1; private cssH = 1
  readonly fine = new Fine(); private quality = 1; private ceiling = 1.13; private slow = 0; private seen = 0
  readonly small: boolean
  /** Set to render at a fixed share of full size (screenshots, posters). */
  fixedScale = 0
  gasTime = 104
  ship: Ship | null = null
  /** Colour of the disc: 1 as it is drawn by default, more is whiter and bluer. */
  warmth = 1
  /** Contrast of the streaks in the gas; seen from above it has to be softer than from the side. */
  streak = 1
  private readonly empty: WebGLVertexArrayObject

  constructor(readonly canvas: HTMLCanvasElement, small: boolean) {
    const gl = openGl(canvas)
    if (!gl) throw new Error('WebGL2 float rendering is not available')
    this.gl = gl
    this.small = small
    this.empty = gl.createVertexArray()!
    gl.bindVertexArray(this.empty)
    const make = (name: string, fragment: string) => makeProgram(gl, name, S.VS, fragment)
    this.programs = {
      noise: make('noise', S.NOISE3D), geo: make('geo', S.GEO), light: make('light', S.LIGHT), sky: make('sky', S.SKY), march: make('march', S.MARCH),
      taa: make('taa', S.TAA), down: make('down', S.DOWN), up: make('up', S.UP), gauss: make('gauss', S.GAUSS), final: make('final', S.FINAL),
    }
    this.blue = makeTexture(gl, 64, 64, { format: gl.R8, filter: gl.NEAREST })
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 64, 64, gl.RED, gl.UNSIGNED_BYTE, Uint8Array.from(atob(BLUE_NOISE), c => c.charCodeAt(0)))
    this.gw = small ? 1024 : 1536; this.gh = small ? 480 : 704
    this.geo = makeTexture(gl, this.gw, this.gh, { levels: 8, wrapS: gl.REPEAT }); this.geoTarget = makeTarget(gl, this.geo)
    this.lit = makeTexture(gl, this.gw / 2, this.gh / 2, { levels: 7, wrapS: gl.REPEAT }); this.litTarget = makeTarget(gl, this.lit)
  }

  /** True once the shaders have compiled; drawing before that would block the page. */
  get compiled() {
    const parallel = this.gl.getExtension('KHR_parallel_shader_compile')
    return !parallel || Object.values(this.programs).every(item => this.gl.getProgramParameter(item.program, parallel.COMPLETION_STATUS_KHR))
  }

  private draw(item: Program, target: WebGLFramebuffer | null, w: number, h: number, values: Record<string, Uniform>) {
    const gl = this.gl
    gl.bindFramebuffer(gl.FRAMEBUFFER, target)
    gl.viewport(0, 0, w, h)
    useProgram(gl, item, values)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  prepare() {
    const gl = this.gl, P = this.programs
    this.noise = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_3D, this.noise)
    gl.texStorage3D(gl.TEXTURE_3D, 7, gl.RGBA8, NOISE, NOISE, NOISE)
    for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, wrap, gl.REPEAT)
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_NEAREST)
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    const scratch = gl.createFramebuffer()!
    for (let z = 0; z < NOISE; z++) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, scratch)
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.noise, 0, z)
      this.draw(P.noise, scratch, NOISE, NOISE, { uZ: (z + .5) / NOISE, uS: NOISE })
    }
    gl.bindTexture(gl.TEXTURE_3D, this.noise)
    gl.generateMipmap(gl.TEXTURE_3D)
    this.sky = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, this.sky)
    gl.texStorage2D(gl.TEXTURE_CUBE_MAP, 8, gl.RGBA16F, SKY, SKY)
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    for (let i = 0; i < 6; i++) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, scratch)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, this.sky, 0)
      this.draw(P.sky, scratch, SKY, SKY, { uFace: i, uS: SKY, uN: this.noise })
    }
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, this.sky)
    gl.generateMipmap(gl.TEXTURE_CUBE_MAP)
    gl.deleteFramebuffer(scratch)
  }

  /** Fetches the spaceship; until then the picture is drawn without it. */
  async fetchShip() {
    if (this.ship) return
    this.ship = new Ship(this.gl, this.empty, this.small)
    this.ship.resize(this.W, this.H)
    await this.ship.load()
  }

  resize(cssW = this.cssW, cssH = this.cssH) {
    this.cssW = Math.max(2, cssW); this.cssH = Math.max(2, cssH)
    const gl = this.gl
    const dpr = this.fine.ratio(this.cssW, this.cssH, Math.min(window.devicePixelRatio || 1, 2, Math.sqrt((this.small ? 1.7e6 : 3.4e6) / (this.cssW * this.cssH))))
    const W = Math.max(2, Math.round(this.cssW * dpr)), H = Math.max(2, Math.round(this.cssH * dpr))
    const scale = this.fixedScale || Math.min(1, Math.sqrt((this.small ? .5e6 : 1.05e6) * this.quality / (W * H)))
    const w = Math.max(2, Math.round(W * scale)), h = Math.max(2, Math.round(H * scale))
    if (W !== this.W || H !== this.H) {
      this.W = W; this.H = H; this.canvas.width = W; this.canvas.height = H
      this.freeFull()
      this.history = [makeTexture(gl, W, H), makeTexture(gl, W, H)]
      this.historyTargets = this.history.map(texture => makeTarget(gl, texture))
      let bw = W, bh = H
      for (let i = 0; i < 7; i++) {
        bw = Math.max(2, bw >> 1); bh = Math.max(2, bh >> 1)
        const d = makeTexture(gl, bw, bh), u = makeTexture(gl, bw, bh)
        this.levels.push({ w: bw, h: bh, d, u, df: makeTarget(gl, d), uf: makeTarget(gl, u) })
      }
      this.reset = true
      this.ship?.resize(W, H)
    }
    if (w !== this.w || h !== this.h || !this.rig) {
      this.w = w; this.h = h
      if (this.rig) { gl.deleteTexture(this.rig.c); gl.deleteTexture(this.rig.m); gl.deleteFramebuffer(this.rig.cf) }
      const c = makeTexture(gl, w, h, { filter: gl.NEAREST }), m = makeTexture(gl, w, h)
      this.rig = { c, m, cf: makeTarget(gl, c, m) }
    }
  }

  private freeFull() {
    const gl = this.gl
    this.history.forEach(t => gl.deleteTexture(t)); this.historyTargets.forEach(f => gl.deleteFramebuffer(f))
    this.levels.forEach(l => { gl.deleteTexture(l.d); gl.deleteTexture(l.u); gl.deleteFramebuffer(l.df); gl.deleteFramebuffer(l.uf) })
    this.freeSoft()
    this.levels = []
  }

  private freeSoft() {
    const gl = this.gl
    this.soft.forEach(l => { gl.deleteTexture(l.t); gl.deleteTexture(l.a); gl.deleteFramebuffer(l.f); gl.deleteFramebuffer(l.af) })
    this.soft = []
  }

  /** Next frame starts fresh instead of blending with the last one. */
  cut() { this.reset = true; this.ship?.cut() }

  /** Fewer rays when frames come late, more again after a calm spell. `ms` is the time since the last frame. */
  pace(ms: number) {
    if (this.fixedScale) return
    if (this.fine.tick(ms / 1000)) { this.slow = 16; this.seen = 0; this.resize(); return }
    if (ms > 200 || ++this.seen <= 40) return
    this.slow = this.slow ? this.slow + (ms - this.slow) * .04 : 16
    if (this.slow > 21 && !this.fine.on && this.quality > .26) { this.ceiling = this.quality * .95; this.quality *= .84; this.slow = 16; this.seen = 0; this.resize() }
    else if (this.slow < 17.6 && this.seen > 600 && this.quality * 1.12 < this.ceiling) { this.quality = Math.min(1, this.quality * 1.12); this.seen = 0; this.resize() }
  }

  private rays(view: GasView, w: number, h: number, before: GasView, jitter: readonly [number, number], gasStep: number, tall = this.H): Record<string, Uniform> {
    const gamma = (b: V3) => 1 / Math.sqrt(1 - b[0] * b[0] - b[1] * b[1] - b[2] * b[2])
    return {
      uGeo: this.geo, uLight: this.lit, uBlue: this.blue, uN: this.noise, uSky: this.sky, uRes: [w, h], uJit: jitter,
      uTan: [view.tanY * w / h, view.tanY], uShift: view.shift, uCam: view.p, uF: view.f, uR: view.r, uU: view.u, uBeta: view.beta, uGam: gamma(view.beta),
      uPCam: before.p, uPF: before.f, uPR: before.r, uPU: before.u, uPBeta: before.beta, uPGam: gamma(before.beta), uPTan: [before.tanY * w / h, before.tanY], uPShift: before.shift,
      uFrame: this.frame % 1024, uCyc: CYCLE, uPix: 2 * view.tanY / tall, uDt: gasStep, uTime: this.gasTime, uMass: view.mass, uTint: view.tint, uShiftOn: view.colourShift,
      uTPeak: LOOK.peak * this.warmth, uInner: LOOK.inner, uGlow: LOOK.glow, uSheet: LOOK.sheet, uStreak: LOOK.streak * this.streak, uSwell: LOOK.swell, uCloud: view.cloud, uLightGain: LOOK.light, uEmber: LOOK.ember, uThk: LOOK.thick, uStars: view.stars,
    }
  }

  /** `gasStep`: how far the gas moves on since the last frame, in units of (black-hole radius / light speed). */
  render(view: GasView, gasStep: number, toScreen = true) {
    const gl = this.gl, P = this.programs, rig = this.rig
    if (!rig || !this.noise) return
    // orbits slow down with the square root of the mass
    const step = gasStep * Math.sqrt(view.mass)
    this.gasTime = (this.gasTime + step) % (CYCLE * 64)
    const time = this.gasTime
    this.draw(P.geo, this.geoTarget, this.gw, this.gh, { uN: this.noise, uSize: [this.gw, this.gh], uTime: time, uCyc: CYCLE, uLod: this.small ? .55 : 0 })
    gl.bindTexture(gl.TEXTURE_2D, this.geo); gl.generateMipmap(gl.TEXTURE_2D)
    this.draw(P.light, this.litTarget, this.gw / 2, this.gh / 2, { uGeo: this.geo, uSize: [this.gw / 2, this.gh / 2], uTime: time, uThk: LOOK.thick })
    gl.bindTexture(gl.TEXTURE_2D, this.lit); gl.generateMipmap(gl.TEXTURE_2D)
    const before = this.before && !this.reset ? this.before : view
    const jitter = [halton(this.frame % 32 + 1, 2) - .5, halton(this.frame % 32 + 1, 3) - .5] as const
    const rush = Math.min(1, Math.abs(view.mass - before.mass) * 60)
    this.draw(P.march, rig.cf, this.w, this.h, this.rays(view, this.w, this.h, before, jitter, step))
    const now = this.turn ^ 1
    this.draw(P.taa, this.historyTargets[now], this.W, this.H, { uC: rig.c, uM: rig.m, uH: this.history[this.turn], uLo: [this.w, this.h], uHi: [this.W, this.H], uJit: jitter, uReset: this.reset ? 1 : 0, uRush: rush })
    this.turn = now; this.reset = false
    const picture = this.history[now]

    // the telescope's smear, done at a size where it spans only a few pixels
    let softTexture: WebGLTexture = picture, softShare = 0
    const sigma = view.smear > 0 ? view.smear / Math.hypot(...view.p) * this.H / 2 / view.tanY : 0
    if (sigma > .3) {
      const k = Math.min(5, Math.max(0, Math.floor(Math.log2(sigma / 2.2))))
      while (this.soft.length <= k) {
        const i = this.soft.length, w = Math.max(2, this.W >> i), h = Math.max(2, this.H >> i), t = makeTexture(gl, w, h), a = makeTexture(gl, w, h)
        this.soft.push({ w, h, t, a, f: makeTarget(gl, t), af: makeTarget(gl, a) })
      }
      let source = picture, sw = this.W, sh = this.H
      for (let i = 0; i < k; i++) { const l = this.levels[i]; this.draw(P.down, l.df, l.w, l.h, { uT: source, uPx: [1 / sw, 1 / sh], uFirst: 0 }); source = l.d; sw = l.w; sh = l.h }
      const s = this.soft[k], already = (4 ** k - 1) * .42, rest = Math.sqrt(Math.max(.16, (sigma * sigma - already) / 4 ** k))
      this.draw(P.gauss, s.af, s.w, s.h, { uT: source, uDir: [1, 0], uSig: rest })
      this.draw(P.gauss, s.f, s.w, s.h, { uT: s.a, uDir: [0, 1], uSig: rest })
      softTexture = s.t; softShare = Math.min(1, (sigma - .3) / .7)
    }

    let source = picture, sw = this.W, sh = this.H
    this.levels.forEach((l, i) => { this.draw(P.down, l.df, l.w, l.h, { uT: source, uPx: [1 / sw, 1 / sh], uFirst: i ? 0 : 1 }); source = l.d; sw = l.w; sh = l.h })
    for (let i = this.levels.length - 2; i >= 0; i--) {
      const l = this.levels[i], next = this.levels[i + 1]
      this.draw(P.up, l.uf, l.w, l.h, { uT: i === this.levels.length - 2 ? next.d : next.u, uB: l.d, uPx: [1 / next.w, 1 / next.h], uSize: [l.w, l.h], uMix: .62 })
    }
    const ship = view.ship > 0 && this.ship?.ready ? this.ship : null
    if (ship) {
      const around = (face: Pick<GasView, 'f' | 'r' | 'u'>) => ({ ...view, ...face, tanY: 1, shift: [0, 0] as const })
      ship.reflect((target, size, face) => this.draw(P.march, target, size, size, this.rays(around(face), size, size, around(face), [0, 0], 0, size)))
      ship.draw(view, this.W / this.H, LOOK.exposure * view.exposure)
    }
    if (toScreen) {
      this.draw(P.final, null, this.W, this.H, {
        uC: picture, uB: this.levels[0].u, uS: softTexture, uK: ship?.picture ?? this.blue, uBlue: this.blue, uHi: [this.W, this.H], uExp: LOOK.exposure * view.exposure, uBloom: LOOK.bloom, uFade: view.fade, uAsp: this.W / this.H,
        uSoft: softShare, uPhoto: view.photo, uPhotoExp: view.photoExposure, uShip: ship?.picture ? view.ship : 0,
      })
    }
    this.before = view
    this.frame++
  }

  dispose() {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
