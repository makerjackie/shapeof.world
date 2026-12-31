/** Draws the whole picture: the Milky Way bent round the hole, the glowing disc in front of it, and the ship. */
import { Fine } from '~/lib/fine-screen'
import { strain } from '~/lib/frame-pace'
import { Backdrop, type SkyTurn } from './backdrop'
import { cubeFS, quadVS } from './backdrop-shaders'
import { BLUE_NOISE } from './blue-noise'
import { isCompiled, makeProgram, makeTarget, makeTexture, openGl, useProgram, type Program, type Uniform } from './gl'
import * as S from './shaders'
import { Ship, SHIP } from './ship'
import type { V3 } from './turns'

export type { V3 } from './turns'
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
  /** Brightness of the Milky Way. */
  stars: number
  /** 1: the glowing disc is there. 0: only the hole. */
  gas: number
  /** 1: the outer disc is drawn as clouds with depth, for standing close to it. 0: a thin sheet. */
  cloud: number
  fade: number
  ship: number
}

export const LOOK = { peak: 2800, inner: .40, glow: .15, sheet: .75, streak: 10, swell: 2.6, beam: 2.8, flow: [2, 2, 1.2], light: 9, ember: .015, thick: .09, bloom: .28, exposure: 1.9, sky: .46, skyGlow: .16, mirror: 1.4, key: 150, skyTone: [.76, .94, 1.2, .72] }
type Level = { w: number; h: number; d: WebGLTexture; u: WebGLTexture; df: WebGLFramebuffer; uf: WebGLFramebuffer }
/** The Milky Way's centre stands nearly behind the hole for an eye at azimuth 20°, a little above the disc, and its band crosses the disc at a slant. */
const HANG = hang(32, 2, -40)
type Rig = { c: WebGLTexture; m: WebGLTexture; cf: WebGLFramebuffer }

/** Turns the sky so that its centre lies behind the hole for an eye at `az`, `el` (degrees), with the band leaning by `lean` against the disc. */
export function hang(az: number, el: number, lean: number): SkyTurn {
  const D = Math.PI / 180, a = az * D, e = el * D, l = lean * D
  const x: V3 = [-Math.cos(a) * Math.cos(e), -Math.sin(a) * Math.cos(e), -Math.sin(e)], side: V3 = [Math.sin(a), -Math.cos(a), 0]
  const up: V3 = [side[1] * x[2] - side[2] * x[1], side[2] * x[0] - side[0] * x[2], side[0] * x[1] - side[1] * x[0]]
  const z = up.map((u, i) => u * Math.cos(l) - side[i] * Math.sin(l)) as unknown as V3
  return [x, [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]], z]
}

/**
 * Pixels of the picture at most: all that a phone's screen has, and a large window at twice the density. Rays are far
 * fewer. Each frame sends them a little to the side of the last, and where nothing moves they add up to every pixel.
 */
const MOST = { small: 4.2e6, large: 6e6 }
/** The glow keeps the reach it was painted with, at pictures of this many pixels. */
const PAINTED = { small: 1.7e6, large: 3.4e6 }
/** Frames judged at a time, a longer one than which was something being made ready, and how many pass after a change. */
const FRAMES = 30, HITCH = 120, SETTLE = 24
/** What this screen could keep up with the last time: whoever comes back does not wait for it again. */
let settled = { quality: 1, sharp: 1 }

const halton = (i: number, base: number) => { let f = 1, r = 0; while (i > 0) { f /= base; r += f * (i % base); i = Math.floor(i / base) } return r }
const CYCLE = 38, NOISE = 128, SKY = 256

export class GasRenderer {
  readonly gl: WebGL2RenderingContext
  private programs: Record<'noise' | 'geo' | 'light' | 'cube' | 'march' | 'taa' | 'down' | 'up' | 'gauss' | 'final', Program>
  private blue: WebGLTexture
  private noise: WebGLTexture | null = null
  private sky: WebGLTexture | null = null
  private geo: WebGLTexture; private geoTarget: WebGLFramebuffer
  private lit: WebGLTexture; private litTarget: WebGLFramebuffer
  private readonly gw: number; private readonly gh: number
  private geoTime = NaN; private litTime = NaN
  private rig: Rig | null = null
  private history: WebGLTexture[] = []; private historyTargets: WebGLFramebuffer[] = []
  private levels: Level[] = []
  private soft: { w: number; h: number; t: WebGLTexture; f: WebGLFramebuffer; a: WebGLTexture; af: WebGLFramebuffer }[] = []
  private turn = 0; private frame = 0; private reset = true
  private before: GasView | null = null
  W = 0; H = 0; w = 0; h = 0
  private cssW = 1; private cssH = 1
  readonly fine = new Fine()
  /** Share of the rays, and of the pixels of the picture itself, that this machine can keep up with. */
  private quality = settled.quality; private sharp = settled.sharp
  private frames: number[] = []; private skip = SETTLE; private late = 0; private easy = 0; private tries = 0
  /** How much wider this picture is than the one the glow was painted for. */
  private glow = 1
  /** 1: the eye stands still. And frames since then: how much there is to add to. */
  private calm = 0; private rested = 0
  readonly small: boolean
  /** Set to render at a fixed share of full size (screenshots, posters). */
  fixedScale = 0
  gasTime = 104
  ship: Ship | null = null
  readonly backdrop: Backdrop
  /** How the Milky Way is hung around the disc. */
  turnOfSky: SkyTurn = HANG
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
      noise: make('noise', S.NOISE3D), geo: make('geo', S.GEO), light: make('light', S.LIGHT), cube: makeProgram(gl, 'cube', quadVS, cubeFS), march: make('march', S.MARCH),
      taa: make('taa', S.TAA), down: make('down', S.DOWN), up: make('up', S.UP), gauss: make('gauss', S.GAUSS), final: make('final', S.FINAL),
    }
    this.backdrop = new Backdrop(gl, this.empty, small)
    this.blue = makeTexture(gl, 64, 64, { format: gl.R8, filter: gl.NEAREST })
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 64, 64, gl.RED, gl.UNSIGNED_BYTE, Uint8Array.from(atob(BLUE_NOISE), c => c.charCodeAt(0)))
    this.gw = small ? 1024 : 1536; this.gh = small ? 480 : 704
    this.geo = makeTexture(gl, this.gw, this.gh, { levels: 8, wrapS: gl.REPEAT }); this.geoTarget = makeTarget(gl, this.geo)
    this.lit = makeTexture(gl, this.gw / 2, this.gh / 2, { levels: 7, wrapS: gl.REPEAT }); this.litTarget = makeTarget(gl, this.lit)
  }

  /** True once the shaders have compiled; drawing before that would block the page. */
  get compiled() { return isCompiled(this.gl, [...Object.values(this.programs), ...this.backdrop.programs]) }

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
    gl.deleteFramebuffer(scratch)
  }

  /** Fetches the Milky Way; until then the picture is drawn on black. */
  async fetchSky(folder: string, onStep: () => void) {
    await this.backdrop.load(folder, () => { this.mirrorSky(); onStep() })
  }

  /** The sky as a small cube, for what the ship mirrors. */
  private mirrorSky() {
    const gl = this.gl, scratch = gl.createFramebuffer()!, m = this.turnOfSky, inSky = (v: V3) => m.map(row => row[0] * v[0] + row[1] * v[1] + row[2] * v[2])
    const sides: [V3, V3, V3][] = [[[0, 0, -1], [0, -1, 0], [1, 0, 0]], [[0, 0, 1], [0, -1, 0], [-1, 0, 0]], [[1, 0, 0], [0, 0, 1], [0, 1, 0]], [[1, 0, 0], [0, 0, -1], [0, -1, 0]], [[1, 0, 0], [0, -1, 0], [0, 0, 1]], [[-1, 0, 0], [0, -1, 0], [0, 0, -1]]]
    sides.forEach((side, i) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, scratch)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, this.sky, 0)
      this.draw(this.programs.cube, scratch, SKY, SKY, { ...this.backdrop.maps, uCam: side.flatMap(inSky), uPx: 2 / SKY })
    })
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, this.sky)
    gl.generateMipmap(gl.TEXTURE_CUBE_MAP)
    gl.deleteFramebuffer(scratch)
  }

  /** Fetches the spaceship; until then the picture is drawn without it. */
  async fetchShip(changed: () => void) {
    if (this.ship) return
    this.ship = new Ship(this.gl, this.empty, this.small)
    this.fitShip()
    await this.ship.load(changed)
  }

  resize(cssW = this.cssW, cssH = this.cssH) {
    this.cssW = Math.max(2, cssW); this.cssH = Math.max(2, cssH)
    const gl = this.gl
    const area = this.cssW * this.cssH, screen = window.devicePixelRatio || 1, kind = this.small ? 'small' : 'large'
    const dpr = this.fine.ratio(this.cssW, this.cssH, Math.min(screen, 3, Math.sqrt(MOST[kind] * this.sharp / area)))
    const W = Math.max(2, Math.round(this.cssW * dpr)), H = Math.max(2, Math.round(this.cssH * dpr))
    this.glow = this.fine.on ? 1 : Math.max(1, dpr / Math.min(screen, 2, Math.sqrt(PAINTED[kind] / area)))
    const scale = this.fixedScale || Math.min(1, Math.sqrt((this.small ? .5e6 : 1.05e6) * this.quality / (W * H)))
    const w = Math.max(2, Math.round(W * scale)), h = Math.max(2, Math.round(H * scale))
    if (W !== this.W || H !== this.H) {
      const history = [makeTexture(gl, W, H), makeTexture(gl, W, H)], targets = history.map(texture => makeTarget(gl, texture))
      // The same picture with more or fewer pixels carries on from what is there: nobody sees it change.
      const same = this.history.length > 0 && !this.reset && Math.abs(W / H - this.W / this.H) < .01
      if (same) {
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.historyTargets[this.turn]); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, targets[this.turn])
        gl.blitFramebuffer(0, 0, this.W, this.H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.LINEAR)
        // Safari takes a picture that is deleted while it is read from off the target that is drawn to: every other frame stayed black.
        gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      }
      this.W = W; this.H = H; this.canvas.width = W; this.canvas.height = H
      this.freeFull()
      this.history = history; this.historyTargets = targets
      let bw = Math.round(W / this.glow), bh = Math.round(H / this.glow)
      for (let i = 0; i < 7; i++) {
        bw = Math.max(2, bw >> 1); bh = Math.max(2, bh >> 1)
        const d = makeTexture(gl, bw, bh), u = makeTexture(gl, bw, bh)
        this.levels.push({ w: bw, h: bh, d, u, df: makeTarget(gl, d), uf: makeTarget(gl, u) })
      }
      this.reset = !same; this.rested = 0
      this.backdrop.resize(W, H, this.glow)
    }
    this.fitShip()
    if (w !== this.w || h !== this.h || !this.rig) {
      this.w = w; this.h = h
      if (this.rig) { gl.deleteTexture(this.rig.c); gl.deleteTexture(this.rig.m); gl.deleteFramebuffer(this.rig.cf) }
      const c = makeTexture(gl, w, h, { filter: gl.NEAREST }), m = makeTexture(gl, w, h)
      this.rig = { c, m, cf: makeTarget(gl, c, m) }
    }
  }

  /** Its girders are thinner than a pixel, so an ordinary screen gets a finer drawing of the ship, scaled down. */
  private fitShip() {
    const extra = !this.small && !this.ship?.inside && this.quality > .6 && this.W < this.cssW * 1.35
    const fine = extra ? Math.max(1, Math.min(1.5, Math.sqrt(2.35e6 / (this.W * this.H)))) : 1
    this.ship?.resize(Math.round(this.W * fine), Math.round(this.H * fine))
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

  /** Draws the last frame once more, for reading it back. */
  again() { if (this.before) this.render(this.before, 0) }

  /** Next frame starts fresh instead of blending with the last one. */
  cut() { this.reset = true; this.ship?.cut() }

  /**
   * Fewer rays when frames come late, more again after a calm spell. `ms` is the time since the last frame. The middle
   * one of many frames decides: while a world opens, a few always take long, and they say nothing about the ones to come.
   */
  pace(ms: number) {
    if (this.fixedScale) return
    if (this.fine.tick(ms / 1000)) { this.settle(); this.resize(); return }
    if (ms > HITCH) { this.frames.length = 0; this.skip = SETTLE; return }
    if (this.skip > 0) { this.skip--; return }
    if (this.frames.push(strain(ms)) < FRAMES) return
    const middle = this.frames.sort((a, b) => a - b)[FRAMES >> 1]
    this.frames.length = 0
    this.late = middle > 21 ? this.late + 1 : 0; this.easy = middle < 17.6 ? this.easy + 1 : 0
    if (!this.fine.on && (this.late > 1 || middle > 25)) {
      // As far down as the frames are late, in one go: nobody should watch it stutter towards the right size.
      const far = Math.min(.85, Math.max(.5, 17 / middle)), rays = this.quality > .7, picture = this.sharp > .42
      if (!rays && !picture && this.quality <= .4) return
      // first fewer rays, which only takes a moment longer to add up; then a smaller picture; then fewer still
      if (rays || !picture) this.quality *= far
      if (picture && (!rays || middle > 28)) this.sharp *= rays ? Math.sqrt(far) : far
      settled = { quality: this.quality, sharp: this.sharp }
      this.settle(); this.resize()
    } else if (this.easy > 11 && this.tries < 3 && (this.quality < 1 || this.sharp < 1)) {
      // What was too much a while ago may do now: the phone was busy with something else, or it has cooled down.
      if (this.sharp < 1) this.sharp = Math.min(1, this.sharp * 1.25); else this.quality = Math.min(1, this.quality * 1.25)
      settled = { quality: this.quality, sharp: this.sharp }
      this.tries++; this.settle(); this.resize()
    }
  }

  private settle() { this.frames.length = 0; this.skip = SETTLE; this.late = this.easy = 0 }

  /** How far the picture has moved since the last frame, in pixels, for an eye that turned or went on. */
  private moved(view: GasView, before: GasView) {
    const pixel = 2 * view.tanY / this.H, away = Math.hypot(...view.p)
    const turned = Math.hypot(view.f[0] - before.f[0], view.f[1] - before.f[1], view.f[2] - before.f[2]) + Math.hypot(view.u[0] - before.u[0], view.u[1] - before.u[1], view.u[2] - before.u[2])
    const went = Math.hypot(view.p[0] - before.p[0], view.p[1] - before.p[1], view.p[2] - before.p[2]) / away
    return (turned + went + Math.abs(view.tanY - before.tanY) + Math.abs(view.mass - before.mass)) / pixel
  }

  private rays(view: GasView, w: number, h: number, before: GasView, jitter: readonly [number, number], gasStep: number, tall = this.H): Record<string, Uniform> {
    const gamma = (b: V3) => 1 / Math.sqrt(1 - b[0] * b[0] - b[1] * b[1] - b[2] * b[2])
    return {
      uGeo: this.geo, uLight: this.lit, uBlue: this.blue, uN: this.noise, uRes: [w, h], uJit: jitter,
      uTan: [view.tanY * w / h, view.tanY], uShift: view.shift, uCam: view.p, uF: view.f, uR: view.r, uU: view.u, uBeta: view.beta, uGam: gamma(view.beta),
      uPCam: before.p, uPF: before.f, uPR: before.r, uPU: before.u, uPBeta: before.beta, uPGam: gamma(before.beta), uPTan: [before.tanY * w / h, before.tanY], uPShift: before.shift,
      uFrame: this.frame % 1024, uCyc: CYCLE, uPix: 2 * view.tanY / tall, uDt: gasStep, uTime: this.gasTime, uMass: view.mass, uTint: view.tint, uShiftOn: view.colourShift,
      uTPeak: LOOK.peak * this.warmth, uBeam: LOOK.beam, uInner: LOOK.inner, uGlow: LOOK.glow, uSheet: LOOK.sheet, uStreak: LOOK.streak * this.streak, uSwell: LOOK.swell, uCloud: view.cloud, uLightGain: LOOK.light, uEmber: LOOK.ember, uThk: LOOK.thick, uKey: 1,
    }
  }

  /** `gasStep`: how far the gas moves on since the last frame, in units of (black-hole radius / light speed). */
  render(view: GasView, gasStep: number, toScreen = true) {
    const gl = this.gl, P = this.programs, rig = this.rig
    if (!rig || !this.noise) return
    // orbits slow down with the square root of the mass
    const step = gasStep * Math.sqrt(view.mass), gas = view.gas > 0, sky = view.stars > 0 && this.backdrop.ready
    this.gasTime = (this.gasTime + step) % (CYCLE * 64)
    if (gas || view.ship > 0) this.stir(view.cloud > 0)
    if (this.soft.length && !view.smear) this.freeSoft()
    const ship = view.ship > 0 && this.ship?.ready ? this.ship : null
    if (!ship && this.ship?.picture) this.ship.releaseTargets()
    if (ship) {
      this.fitShip()
      const around = (face: Pick<GasView, 'f' | 'r' | 'u'>) => ({ ...view, ...face, tanY: 1, shift: [0, 0] as const })
      ship.vault = { map: this.sky, light: SHIP.cold.map(k => k * LOOK.mirror * view.stars) }
      ship.reflect(view, (target, size, face) => this.draw(P.march, target, size, size, { ...this.rays(around(face), size, size, around(face), [0, 0], 0, size), uKey: LOOK.key }))
      // close in, the disc fills half the sky and would burn the hull out
      ship.draw(view, this.W / this.H, LOOK.exposure * view.exposure * Math.min(1, .5 + .1 * Math.max(0, Math.hypot(...view.p) - 4)))
    }
    let softTexture: WebGLTexture = this.history[this.turn], softShare = 0
    if (gas) {
      const before = this.before && !this.reset ? this.before : view
      const jitter = [halton(this.frame % 32 + 1, 2) - .5, halton(this.frame % 32 + 1, 3) - .5] as const
      const rush = Math.min(1, Math.abs(view.mass - before.mass) * 60)
      this.calm += (Math.min(1, Math.max(0, 1.6 - this.moved(view, before))) - this.calm) * .3
      this.rested = this.calm > .5 ? this.rested + 1 : 0
      this.draw(P.march, rig.cf, this.w, this.h, this.rays(view, this.w, this.h, before, jitter, step))
      const now = this.turn ^ 1
      this.draw(P.taa, this.historyTargets[now], this.W, this.H, { uC: rig.c, uM: rig.m, uH: this.history[this.turn], uLo: [this.w, this.h], uHi: [this.W, this.H], uJit: jitter, uReset: this.reset ? 1 : 0, uRush: rush, uCalm: this.calm, uRested: this.rested })
      this.turn = now; this.reset = false
      const picture = softTexture = this.history[now]

      // the telescope's smear, done at a size where it spans only a few pixels
      const smear = view.smear > 0 ? view.smear / Math.hypot(...view.p) * this.H / 2 / view.tanY : 0
      if (smear > .3) {
        const k = Math.min(5, Math.max(0, Math.floor(Math.log2(smear / this.glow / 2.2)))), sigma = k ? smear / this.glow : smear
        if (!this.soft[k]) {
          const { w, h } = k ? this.levels[k - 1] : { w: this.W, h: this.H }, t = makeTexture(gl, w, h), a = makeTexture(gl, w, h)
          this.soft[k] = { w, h, t, a, f: makeTarget(gl, t), af: makeTarget(gl, a) }
        }
        let source = picture, sw = this.W, sh = this.H
        for (let i = 0; i < k; i++) { const l = this.levels[i]; this.draw(P.down, l.df, l.w, l.h, { uT: source, uPx: [1 / sw, 1 / sh], uStep: [sw / l.w, sh / l.h], uFirst: 0 }); source = l.d; sw = l.w; sh = l.h }
        const s = this.soft[k], already = (4 ** k - 1) * .42, rest = Math.sqrt(Math.max(.16, (sigma * sigma - already) / 4 ** k))
        this.draw(P.gauss, s.af, s.w, s.h, { uT: source, uDir: [1, 0], uSig: rest })
        this.draw(P.gauss, s.f, s.w, s.h, { uT: s.a, uDir: [0, 1], uSig: rest })
        softTexture = s.t; softShare = Math.min(1, (smear - .3) / .7)
      }

      let source = picture, sw = this.W, sh = this.H
      this.levels.forEach((l, i) => { this.draw(P.down, l.df, l.w, l.h, { uT: source, uPx: [1 / sw, 1 / sh], uStep: [sw / l.w, sh / l.h], uFirst: i ? 0 : 1, uK: ship?.picture ?? this.blue, uShip: !i && ship?.picture ? view.ship : 0, uExp: LOOK.exposure * view.exposure }); source = l.d; sw = l.w; sh = l.h })
      for (let i = this.levels.length - 2; i >= 0; i--) {
        const l = this.levels[i], next = this.levels[i + 1]
        this.draw(P.up, l.uf, l.w, l.h, { uT: i === this.levels.length - 2 ? next.d : next.u, uB: l.d, uPx: [1 / next.w, 1 / next.h], uSize: [l.w, l.h], uMix: .62 })
      }
    } else this.reset = true
    if (sky) this.backdrop.draw(view, this.turnOfSky)
    if (toScreen) {
      const back = this.backdrop
      this.draw(P.final, null, this.W, this.H, {
        uC: this.history[this.turn], uB: this.levels[0].u, uS: softTexture, uK: ship?.picture ?? this.blue, uBlue: this.blue, uHi: [this.W, this.H], uExp: LOOK.exposure * view.exposure, uBloom: LOOK.bloom, uFade: view.fade, uAsp: this.W / this.H,
        uSoft: softShare, uPhoto: view.photo, uPhotoExp: view.photoExposure, uShip: ship?.picture ? view.ship : 0, uGas: gas ? view.gas : 0,
        uSkyT: sky ? back.scene!.t : this.blue, uSkyB: sky ? back.mips[0].t : this.blue, uStars: sky ? view.stars * LOOK.sky : 0, uSkyGlow: LOOK.skyGlow, uSkyTone: LOOK.skyTone,
      })
    }
    this.before = view
    this.frame++
  }

  /** Moves the gas on: its density and the light that falls on it, as two maps of the disc. */
  private stir(volumetric: boolean) {
    const gl = this.gl, P = this.programs, uTime = this.gasTime
    // At rest the maps are identical from frame to frame. A distant disc
    // has no cloud shadows and never samples the second atlas.
    if (this.geoTime !== uTime) {
      this.draw(P.geo, this.geoTarget, this.gw, this.gh, { uN: this.noise, uSize: [this.gw, this.gh], uTime, uCyc: CYCLE, uLod: this.small ? .55 : 0, uFlow: LOOK.flow })
      gl.bindTexture(gl.TEXTURE_2D, this.geo); gl.generateMipmap(gl.TEXTURE_2D)
      this.geoTime = uTime
    }
    if (!volumetric || this.litTime === uTime) return
    this.litTime = uTime
    this.draw(P.light, this.litTarget, this.gw / 2, this.gh / 2, { uGeo: this.geo, uSize: [this.gw / 2, this.gh / 2], uTime, uThk: LOOK.thick })
    gl.bindTexture(gl.TEXTURE_2D, this.lit); gl.generateMipmap(gl.TEXTURE_2D)
  }

  dispose() {
    this.ship?.dispose()
    this.backdrop.dispose()
    // give the memory back, unless the same canvas has been taken into use again
    setTimeout(() => { if (!this.canvas.isConnected) this.gl.getExtension('WEBGL_lose_context')?.loseContext() })
  }
}
