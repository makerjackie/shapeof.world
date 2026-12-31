/** Runs the picture: which act is on, where the eye is, what the visitor's hand does. */
import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { Fine } from '~/lib/fine-screen'
import { strain } from '~/lib/frame-pace'
import { GLASS } from './colours'
import { Candle, Duck, Token } from './duck'
import { Dust } from './dust'
import { Frame } from './frame'
import { Ball, Block } from './glass'
import { FLAT_SAFE, GROUND, GUARDS, TOWN } from './ink'
import { CANDLE, Light, SAFE, SHEET, SUN } from './light'
import { held, nameOf, type Cut, type Pose } from './poses'
import { canReturn, isInside, level, slide, type Piece, type Vault } from './reach'
import { openRoom, outside, type Room, type RoomFiles } from './room'
import { ballCut, chain, clamp, corners, cut, ease, edges, folded, mix, moved, reachOf, shadow, squares, turnIn } from './space'
import { Sheet } from './sheet'
import { Stage } from './stage'

export type ModeId = 'pass' | 'reach' | 'shadow' | 'fold'
export type Place = 'paper' | 'room'
export type Hand = { yaw: number; pitch: number; zoom: number }
export const still = (): Hand => ({ yaw: 0, pitch: 0, zoom: 1 })
export type Live = {
  mode: ModeId
  place: Place
  /** True until the visitor does something: the large title is on screen. */
  opening: boolean
  shape: 'cube' | 'ball'
  pose: Pose
  /** How far the thing has been pushed: -1 not here yet, 0 halfway, 1 gone again. */
  push: number
  /** On paper: hide everything outside the sheet, as its people see it. */
  bare: boolean
  /** Turns of the cube, 0 to 1 for a full circle, and a tilt by hand. */
  turn: number
  tip: number
  fold: number
  /** How far the duck is held away in the direction its world does not have, 0 to 1. */
  away: number
  duck: { paper: [number, number]; room: [number, number] }
  hand: Hand
  playing: boolean
  still: boolean
}
export type Report = { cut: { name: Cut; sides: number; corners: number }; size: number; edge: { real: number; least: number; most: number }; out: boolean; stuck: boolean; hits: number }

const RAD = Math.PI / 180
const HALF4 = 0.24, BALL4 = 0.40, HALF3 = 0.088, BALL3 = 0.125, AWAY = 0.12, DUCK_DEEP = 0.045
const HERE = new T.Vector3(0.36, 1.50, -1.2), SKY = new T.Vector3(SHEET.x + 0.02, SHEET.y + 0.075, SHEET.z)
/** Seconds for one push, one full turn, one folding. */
const PUSH = 11, TURN = 26, FOLD = 9
export const FLOOR = { paper: SHEET.y - SHEET.h / 2 + GROUND * SHEET.h, room: 0 }
export const VAULT: Record<Place, Vault> = {
  paper: { middle: [SHEET.x + FLAT_SAFE.x, SHEET.y + FLAT_SAFE.y], outer: [FLAT_SAFE.outer, FLAT_SAFE.outer], inner: [FLAT_SAFE.inner, FLAT_SAFE.inner], deep: 0 },
  room: { middle: [SAFE.x, SAFE.y], outer: [SAFE.outer, SAFE.outer], inner: [SAFE.inner, SAFE.inner], deep: 0.005 },
}
export const PIECE: Record<Place, Piece> = { paper: { half: [0.043, 0.036], deep: 0.006 }, room: { half: [0.087, 0.0825], deep: DUCK_DEEP } }
/** Where the duck may be carried. */
const FIELD: Record<Place, [number, number, number, number]> = { paper: [SHEET.x - 0.41, SHEET.x + 0.41, FLOOR.paper + 0.036, SHEET.y + 0.26], room: [-0.75, 1.5, 0.0835, 1.7] }
export const START: Live['duck'] = { paper: [VAULT.paper.middle[0], VAULT.paper.middle[1] - FLAT_SAFE.inner + 0.0365], room: [SAFE.x, SAFE.y - SAFE.inner + 0.0835] }
const GOAL: Live['duck'] = { paper: [SHEET.x - 0.055, SHEET.y - 0.02], room: [-0.02, 0.42] }

type Shot = { at: readonly [number, number, number]; yaw: number; pitch: number; fov: number; far: number; /** Distance, sideways and upward shift on an upright phone. */ tall: readonly [number, number, number]; aside: number; lift: number }
const SHOTS: Record<string, Shot> = {
  'pass-room': { at: [0.60, 1.32, -1.5], yaw: -3, pitch: 1.5, fov: 40, far: 3.4, tall: [4.15, 0, -0.14], aside: 0.30, lift: -0.02 },
  'pass-paper': { at: [SHEET.x, SHEET.y - 0.01, SHEET.z], yaw: -33, pitch: 7, fov: 36, far: 1.86, tall: [2.65, -0.02, -0.17], aside: 0.25, lift: -0.03 },
  'reach-room': { at: [0.42, 0.45, -1.7], yaw: -11, pitch: 7, fov: 38, far: 2.0, tall: [3.4, -0.01, -0.10], aside: 0.24, lift: 0.08 },
  'reach-paper': { at: [SHEET.x + 0.02, SHEET.y - 0.05, SHEET.z], yaw: -40, pitch: 10, fov: 36, far: 1.74, tall: [2.55, -0.02, -0.17], aside: 0.28, lift: -0.02 },
  'shadow-room': { at: [0.62, 1.30, -1.5], yaw: -3, pitch: 1.5, fov: 40, far: 3.5, tall: [3.95, 0, -0.13], aside: 0.30, lift: -0.02 },
  'shadow-paper': { at: [SHEET.x, SHEET.y - 0.01, SHEET.z + 0.12], yaw: -36, pitch: 11, fov: 36, far: 1.80, tall: [2.5, 0, -0.15], aside: 0.26, lift: -0.03 },
  'fold-room': { at: [0.55, 1.30, -1.4], yaw: -14, pitch: 2, fov: 40, far: 3.55, tall: [4.25, 0, -0.10], aside: 0.30, lift: -0.02 },
  'fold-paper': { at: [SHEET.x, SHEET.y, SHEET.z + 0.04], yaw: -36, pitch: 12, fov: 36, far: 1.78, tall: [2.4, 0, -0.12], aside: 0.27, lift: -0.02 },
}

export class Theatre {
  readonly stage: Stage
  onTick: (delta: number) => void = () => {}
  onSound: (what: 'knock' | 'quack' | 'slip' | 'back' | 'drop', steel: boolean) => void = () => {}
  report: Report = { cut: { name: 'none', sides: 0, corners: 0 }, size: 0, edge: { real: 0, least: 0, most: 0 }, out: false, stuck: false, hits: 0 }
  private light = new Light()
  private scene = new T.Scene()
  private camera = new T.PerspectiveCamera(40, 1, 0.05, 30)
  private room: Room | null = null
  private sky = outside()
  private sheet: Sheet
  private block3: Block
  private block4: Block
  private ball3: Ball
  private ball4: Ball
  private lantern: Frame
  private ghost4: Frame
  private flatNet: Frame
  private net: Frame
  private duck: Duck | null = null
  private token: Token
  private candle: Candle
  private dust: Dust
  private env = new T.WebGLCubeRenderTarget(256, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter })
  private eyes = new T.CubeCamera(0.05, 20, this.env)
  private envKey = -9
  private cast: T.WebGLRenderTarget
  private dark: T.WebGLRenderTarget
  private castScene = new T.Scene()
  private castCamera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 6)
  private darkCamera = new T.PerspectiveCamera()
  private shot = { at: new T.Vector3(), eye: new T.Vector3(), yaw: 0, pitch: 0, fov: 40, far: 3, x: 0, y: 0 }
  private set = false
  private raf = 0
  private last = 0
  private slow = 0
  private counted = 0
  private quality = 1; private fine = new Fine()
  private wide = 1
  private tall = 1
  private seconds = 0
  private spin = 0
  private key = ''
  private night = 0
  private fall = 0
  private wasStuck = false
  private held: [number, number] | null = null
  private wanted: [number, number] | null = null
  private errand = -1
  private rest = 0
  private fright = 0
  private closed = false
  private small: boolean
  private watch: ResizeObserver
  private stopHands: () => void

  constructor(private canvas: HTMLCanvasElement, private host: HTMLElement, files: RoomFiles & { skin: string }, readonly live: Live) {
    this.small = window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 600
    this.stage = new Stage(canvas, 4); const l = this.light
    const flat = (n: number) => new T.WebGLRenderTarget(n, n, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, depthBuffer: false })
    this.cast = flat(this.small ? 512 : 1024); this.dark = flat(this.small ? 512 : 1024); l.uniforms.uCastPixels.value = this.cast.width; l.uniforms.uCast.value = this.cast.texture; l.uniforms.uDark.value = this.dark.texture; l.uniforms.uEnv.value = this.env.texture as unknown as T.CubeTexture
    this.sheet = new Sheet(l, this.small ? 0.5 : 0.75); this.block3 = new Block(l, 3, HALF3); this.block4 = new Block(l, 4, HALF4); this.ball3 = new Ball(l, BALL3, true); this.ball4 = new Ball(l, BALL4, false)
    this.lantern = new Frame(l, 12, 6); this.ghost4 = new Frame(l, 32, 24); this.flatNet = new Frame(l, 24, 6); this.net = new Frame(l, 96, 48); this.token = new Token(l); this.candle = new Candle(l, 0.7552); this.dust = new Dust(l, this.small ? 260 : 620)
    this.block4.at.copy(HERE); this.ball4.at.copy(HERE); this.ghost4.at.copy(HERE); this.net.at.copy(HERE); this.eyes.position.copy(l.uniforms.uEnvAt.value)
    this.scene.add(this.sky, this.sheet.mesh, this.block3.mesh, this.block4.mesh, this.ball3.mesh, this.ball4.mesh, this.lantern.group, this.ghost4.group, this.flatNet.group, this.net.group, this.token.group, this.candle.group, this.dust.points)
    this.castScene.add(this.block3.shade, this.block4.shade, this.ball3.shade, this.ball4.shade, this.lantern.shade, this.ghost4.shade, this.flatNet.shade, this.net.shade, this.token.shade)
    this.watch = new ResizeObserver(() => this.fit()); this.watch.observe(host); this.stopHands = this.hands(); this.fit()
    void Promise.all([openRoom(files, l), new T.TextureLoader().loadAsync(files.skin)]).then(([room, skin]) => {
      if (this.closed) { room.dispose(); skin.dispose(); return }
      skin.colorSpace = T.NoColorSpace; this.room = room; this.scene.add(room.room); this.sheet.light(room); this.duck = new Duck(l, room.duck, skin); this.scene.add(this.duck.group); this.castScene.add(this.duck.shade)
      // The site holds its poster until it sees a picture. The first frame needs the lit room, including its reflections.
      this.last = performance.now()
      const loop = (now: number) => { this.raf = requestAnimationFrame(loop); if (document.hidden) { this.last = now; return } this.step(now) }
      this.raf = requestAnimationFrame(loop)
    }).catch(() => { this.failed() })
  }
  failed: () => void = () => {}
  get narrow() { return this.wide <= 720 || this.wide / this.tall < 0.9 }

  private fit() {
    const box = this.host.getBoundingClientRect(); if (box.width < 2 || box.height < 2) return
    this.wide = box.width; this.tall = box.height
    const budget = (this.small ? 1.5e6 : 3.4e6) * this.quality, ratio = this.fine.ratio(box.width, box.height, Math.min(clamp(window.devicePixelRatio || 1, 1, 2), Math.sqrt(budget / (box.width * box.height))))
    this.stage.resize(box.width, box.height, ratio); this.set = false
  }
  private step(now: number) {
    const delta = Math.min(0.1, (now - this.last) / 1000); this.last = now; if (delta <= 0) return
    if (this.fine.tick(delta)) { this.counted = 0; this.slow = 0; this.fit() }
    // A machine that cannot keep up gets a softer picture instead of a jerky one.
    this.slow = mix(this.slow || strain(delta), strain(delta), 0.05); this.counted++
    if (this.counted > 80 && this.slow > 0.0215 && this.quality > 0.3) { this.quality *= 0.72; this.counted = 0; this.slow = 0; this.fit() }
    this.play(delta); this.onTick(delta); this.paint(delta); this.fine.show(this.stage.gl)
  }

  /** Time passes by itself until the visitor takes over. */
  private play(delta: number) {
    const l = this.live; if (!l.still) this.seconds += delta
    if (!l.playing || l.still) return
    if (l.mode === 'pass') {
      if (l.opening) { l.push = Math.sin(this.seconds * 0.22 - 0.35) * 0.4; return }
      if (l.push < 1) { l.push = Math.min(1, l.push + delta * 2 / PUSH); this.rest = 0; return }
      // A ball looks the same from every side, so once is enough; a cube comes back held another way.
      this.rest += delta; if (l.shape === 'ball') l.playing = false; else if (this.rest > 1.6) { l.push = -1; const next = { corner: 'edge', edge: 'flat', flat: 'corner', tumble: 'tumble' } as const; l.pose = next[l.pose] }
    } else if (l.mode === 'shadow') {
      // It lingers wherever one box sits squarely inside the other, which is what the words are about, and hurries between.
      const between = Math.sin(l.turn * Math.PI * 2) ** 2; l.turn = (l.turn + delta / TURN * (0.3 + 1.5 * between)) % 1
    }
    else if (l.mode === 'fold') { l.fold = Math.min(1, l.fold + delta / FOLD); if (l.fold >= 1) l.playing = false }
    else this.fetch(delta)
  }
  /** Shows how it is done: away, across, back. */
  private fetch(delta: number) {
    const l = this.live; if (this.errand < 0) this.errand = 0
    this.errand += delta; const t = this.errand, from = START[l.place], to = GOAL[l.place]
    if (t < 1.3) { l.away = ease(t / 1.3); this.wanted = null } else if (t < 3.1) { l.away = 1; const k = ease((t - 1.3) / 1.8); this.wanted = [mix(from[0], to[0], k), mix(from[1], to[1], k)] } else if (t < 4.6) { l.away = 1 - ease((t - 3.1) / 1.5); this.wanted = [...to] } else { l.away = 0; l.playing = false; this.wanted = null; this.errand = -1 }
  }
  /** Puts the duck back in the locked box. */
  lock() { this.was = true; const l = this.live; l.duck = { paper: [...START.paper], room: [...START.room] }; l.away = 0; this.errand = -1; this.fall = 0; this.wanted = null; this.report.hits = 0 }

  private paint(delta: number) {
    const l = this.live, { stage, light } = this, u = light.uniforms, key = `${l.mode}-${l.place}`
    if (this.key !== key) { this.key = key; this.sheet.show(l.mode === 'reach' ? 'vault' : l.mode === 'pass' || l.place === 'room' ? 'town' : 'blank') }
    const dusk = key === 'shadow-paper' ? 1 : 0; this.night = l.still ? dusk : this.night + clamp(dusk - this.night, -delta / 1.1, delta / 1.1); const n = ease(this.night)
    u.uDay.value = 1 - 0.955 * n; u.uCandle.value = n * (l.still ? 1 : 1 + 0.035 * Math.sin(this.seconds * 11) + 0.03 * Math.sin(this.seconds * 17.3)); (this.sky.material as T.ShaderMaterial).uniforms.uDay.value = 1 - 0.97 * n; stage.exposure = mix(0.92, 1.12, n)
    this.candle.group.visible = n > 0.01; this.candle.tick(this.seconds); this.dust.points.visible = n < 0.9; this.dust.tick(this.seconds, this.stage.light.height)
    this.shapes(delta, key); this.look(delta, key)
    this.sheet.tick(delta); const looking = this.gaze(); this.fright = T.MathUtils.damp(this.fright, looking.fright, 5, delta)
    this.sheet.people(l.mode === 'reach' ? GUARDS : TOWN, { look: looking.at, fright: this.fright, time: l.still ? 0.4 : this.seconds }, l.place === 'paper' && (l.mode === 'shadow' || l.mode === 'fold') ? 0 : 1)
    film({ camera: this.camera, live: l, report: this.report, stage, light: u, shot: this.shot, glass: this.block4, delta })
    this.draw()
  }

  private shapes(delta: number, key: string) {
    const l = this.live, r = this.report, u = this.light.uniforms, show = (k: string) => key === k
    if (l.playing && !l.still && l.pose === 'tumble') this.spin += delta
    const cube = l.shape === 'cube', p3 = this.block3, p4 = this.block4
    p3.mesh.visible = p3.shade.visible = show('pass-paper') && cube && !l.bare; p4.mesh.visible = p4.shade.visible = show('pass-room') && cube
    this.ball3.mesh.visible = this.ball3.shade.visible = show('pass-paper') && !cube && !l.bare; this.ball4.mesh.visible = this.ball4.shade.visible = show('pass-room') && !cube
    for (const [f, k] of [[this.lantern, 'shadow-paper'], [this.ghost4, 'shadow-room'], [this.flatNet, 'fold-paper'], [this.net, 'fold-room']] as const) f.group.visible = f.shade.visible = show(k)
    this.sheet.cut(null); u.uCastOn.value = 1; u.uDarkOn.value = show('shadow-paper') ? 1 : 0
    let cast: T.Vector3 = HERE, reach = 0.62
    if (show('pass-paper')) {
      if (cube) {
        const turn = held(3, l.pose, this.spin), far = reachOf(turn, HALF3) * 1.22, depth = -l.push * far
        p3.at.set(SKY.x, SKY.y, SHEET.z + depth); p3.set(turn); p3.clip = SHEET.z; this.sheet.cut({ cube: HALF3, n: p3.shape.n, at: p3.at, height: -depth })
        const sides = cut(turn, HALF3, -depth).length; r.cut = { name: (['none', 'none', 'none', 'triangle', 'square', 'pentagon', 'hexagon'] as Cut[])[sides] ?? 'many', sides, corners: sides }
      } else {
        const depth = -l.push * BALL3 * 1.35; this.ball3.at.set(SKY.x, SKY.y, SHEET.z + depth); this.ball3.clip = SHEET.z; this.ball3.set(0); this.ball3.mesh.visible = this.ball3.shade.visible = !l.bare; const size = ballCut(BALL3, depth); r.size = size * 2; this.sheet.cut({ ball: size, at: this.ball3.at, depth: depth / BALL3 }); r.cut = { name: size > 0 ? 'many' : 'none', sides: 0, corners: 0 }
      }
      cast = cube ? p3.at : this.ball3.at; reach = 0.2; u.uCastOn.value = l.bare ? 0 : 1
    } else if (show('pass-room')) {
      if (cube) { const turn = chain(held(4, l.pose, this.spin), turnIn(4, 0, 2, l.still ? 0.4 : this.seconds * 0.16)), h = -l.push * reachOf(turn, HALF4) * 1.12; p4.set(turn, h); r.cut = nameOf(4, p4.faces, HALF4, l.pose); p4.mesh.visible = p4.shade.visible = p4.faces.length > 0; u.uCastOn.value = p4.faces.length ? 1 : 0 }
      else { const h = l.push * BALL4 * 1.2; this.ball4.set(h); r.size = this.ball4.radius * 2; r.cut = { name: r.size > 0 ? 'many' : 'none', sides: 0, corners: 0 }; u.uCastOn.value = r.size > 0 ? 1 : 0 }
    } else if (l.mode === 'shadow') { this.shadows(); if (l.place === 'paper') { u.uCastOn.value = 0 } }
    else if (l.mode === 'fold') { this.nets(); if (l.place === 'paper') { cast = this.flatNet.at; reach = 0.34 } else reach = 0.8 }
    const c = this.carry(delta); if (c) { cast = c.at; reach = c.reach; u.uCastOn.value = c.on }
    u.uCastAt.value.copy(cast); u.uCastWide.value = reach
  }

  private shadows() {
    const l = this.live, r = this.report, a = l.turn * Math.PI * 2, tint = (k: number) => GLASS[k]
    if (l.place === 'paper') {
      const half = 0.056, turn = chain(turnIn(3, 0, 2, a), turnIn(3, 1, 2, l.tip)), all = corners(3).map(c => moved(turn, c.map(x => x * half))); this.lantern.at.set(SHEET.x, SHEET.y, SHEET.z + 0.262)
      this.lantern.set(edges(3).map(([i, j]) => [all[i], 0.0026, all[j], 0.0026] as const), this.tinted(3, all, tint))
      const lamp = CANDLE.z - this.lantern.at.z, seen = all.map(p => shadow([p[0], p[1], p[2]], lamp, SHEET.z - this.lantern.at.z).at), long = edges(3).map(([i, j]) => Math.hypot(seen[i][0] - seen[j][0], seen[i][1] - seen[j][1])); r.edge = { real: half * 2, least: Math.min(...long), most: Math.max(...long) }
    } else {
      const half = 0.155, lamp = half * 2.65, turn = chain(turnIn(4, 0, 3, a), turnIn(4, 1, 3, l.tip)), all = corners(4).map(c => shadow(moved(turn, c.map(x => x * half)), lamp)), own = l.still ? 0.42 : 0.42 + Math.sin(this.seconds * 0.17) * 0.22
      const c = Math.cos(own), s = Math.sin(own), at = all.map(({ at: p }) => [p[0] * c + p[2] * s, p[1], p[2] * c - p[0] * s])
      this.ghost4.set(edges(4).map(([i, j]) => [at[i], 0.0062 * all[i].scale, at[j], 0.0062 * all[j].scale] as const), this.tinted(4, at, tint))
      const long = edges(4).map(([i, j]) => Math.hypot(...at[i].map((x, k) => x - at[j][k]))); r.edge = { real: half * 2, least: Math.min(...long), most: Math.max(...long) }
    }
  }
  /** Only the two opposite sides along the last direction are coloured, red and blue, so the eye can follow them. */
  private tinted(n: 3 | 4, at: readonly (readonly number[])[], tint: (k: number) => readonly number[]) { return squares(n).flatMap(q => ([1, -1] as const).filter(s => q.every(i => ((i >> (n - 1)) & 1) === (s > 0 ? 1 : 0))).map(s => ({ corners: q.map(i => at[i]), tint: tint(s > 0 ? 0 : 3) }))) }

  private nets() {
    const l = this.live, angle = ease(l.fold) * Math.PI / 2, order = [2, 0, 1, 4, 5, 7, 6, 3]
    if (l.place === 'paper') {
      const half = 0.06, up = half * (1 - ease(l.fold)); this.flatNet.at.set(SHEET.x, SHEET.y + up, SHEET.z + 0.0045)
      const sides = folded(3, half, angle), rods: (readonly [number[], number, number[], number])[] = [], panes = sides.map((s, i) => { const m = [0, 1, 2].map(k => s.corners.reduce((x, p) => x + p[k], 0) / 4), at = s.corners.map(p => p.map((x, k) => m[k] + (x - m[k]) * 0.965)); for (const [a, b] of edges(2)) rods.push([at[a], 0.0021, at[b], 0.0021]); return { corners: [at[0], at[1], at[3], at[2]], tint: GLASS[order[i]] } }); this.flatNet.set(rods, panes)
    } else {
      const half = 0.128, up = half * (1 - ease(l.fold)), lamp = half * 5.4, own = l.still ? 0.3 : 0.3 + Math.sin(this.seconds * 0.2) * 0.25, c = Math.cos(own), s = Math.sin(own); this.net.at.set(HERE.x, HERE.y - 0.03 + up, HERE.z)
      const rods: (readonly [number[], number, number[], number])[] = [], panes: { corners: number[][]; tint: readonly number[] }[] = []
      folded(4, half, angle).forEach((side, i) => {
        const m = [0, 1, 2, 3].map(k => side.corners.reduce((x, p) => x + p[k], 0) / 8), cast = side.corners.map(p => shadow(p.map((x, k) => m[k] + (x - m[k]) * 0.955), lamp)), at = cast.map(({ at: p }) => [p[0] * c + p[2] * s, p[1], p[2] * c - p[0] * s])
        for (const [a, b] of edges(3)) rods.push([at[a], 0.0034 * cast[a].scale, at[b], 0.0034 * cast[b].scale]); for (const q of squares(3)) panes.push({ corners: q.map(j => at[j]), tint: GLASS[order[i]] })
      }); this.net.set(rods, panes)
    }
  }

  /** The duck: stopped by walls while it is level, free to cross them once it is away, and falling when let go. */
  private carry(delta: number) {
    const l = this.live, r = this.report, on = l.mode === 'reach', paper = l.place === 'paper'
    this.token.group.visible = this.token.shade.visible = on && paper
    if (!this.duck) return null
    if (!on || paper) this.duck.set([START.room[0], START.room[1], SAFE.z], 1, 0, 0.8, 0.5, 0); this.duck.shade.visible = on && !paper
    if (!on) return null
    const v = VAULT[l.place], p = PIECE[l.place], f = FIELD[l.place], pos = l.duck[l.place], off = l.away * AWAY
    const goal = this.wanted ?? this.held
    if (goal) {
      const to = [clamp(goal[0], f[0], f[1]), clamp(goal[1], f[2], f[3])], swift = l.still ? 1 : 1 - Math.exp(-delta * 16), step = [mix(pos[0], to[0], swift), mix(pos[1], to[1], swift)], s = slide(v, p, pos, step, off); l.duck[l.place] = [s.at[0], s.at[1]]
      if (s.hit && !this.wasStuck && Math.hypot(to[0] - s.at[0], to[1] - s.at[1]) > 0.01) { r.hits++; this.onSound('knock', !paper) } this.wasStuck = s.hit; this.fall = 0
    } else {
      this.wasStuck = false
      if (off < 0.004) { const drop = paper ? 1.1 : 5; this.fall += drop * delta; const s = slide(v, p, pos, [pos[0], Math.max(f[2], pos[1] - this.fall * delta)], 0), hit = s.hit || s.at[1] <= f[2] + 1e-5; l.duck[l.place] = [s.at[0], s.at[1]]; if (hit) { if (this.fall > (paper ? 0.12 : 0.6)) this.onSound('drop', !paper); this.fall = 0 } } else this.fall = 0
    }
    // Coming back inside a wall is not possible: it waits just outside our space.
    const now = l.duck[l.place], free = canReturn(v, p, now), least = v.deep + p.deep + 0.002; r.stuck = !free && off < least + 0.003
    const away = free ? off : Math.max(off, least); r.out = !isInside(v, now) && free
    if (paper) { this.token.set(now[0], now[1], SHEET.z + 0.0012 + away * 1.25); this.wentLevel(level(v, p, away)); return { at: new T.Vector3(now[0], now[1], SHEET.z + away * 1.25 - 0.001), reach: 0.2, on: 1 } }
    const left = Math.sqrt(Math.max(0, 1 - (away / DUCK_DEEP) ** 2)), inside = isInside(v, now), at = [now[0], now[1], SAFE.z + (inside ? 0.02 : 0.12)]; this.duck.set(at, left, clamp(away / DUCK_DEEP - 0.4), inside ? 0.75 : 1.15, inside ? 0.45 : 1, this.seconds); this.duck.shade.visible = left > 0.01
    this.wentLevel(left > 0.01); return { at: new T.Vector3(...at as [number, number, number]), reach: 0.24, on: left > 0.01 ? 1 : 0 }
  }
  private was = true
  private wentLevel(now: boolean) {
    if (now === this.was) return
    this.was = now
    this.onSound(!now ? 'slip' : this.report.out ? 'quack' : 'back', false)
  }

  /** What the flat people look at, and how much it scares them. */
  private gaze() {
    const l = this.live, on = (x: number, y: number): [number, number] => [(x - SHEET.x) / SHEET.w + 0.5, (y - SHEET.y) / SHEET.h + 0.5]
    if (l.mode === 'reach') { const d = l.duck.paper, gone = l.place === 'paper' && l.away * AWAY > 0.008; return { at: on(d[0], d[1]), fright: l.place === 'paper' && (gone || this.report.out) ? 1 : 0 } }
    if (l.mode === 'pass' && l.place === 'paper') { const here = this.report.cut.name !== 'none'; return { at: here ? on(SKY.x, SKY.y) : [0.5 + Math.sin(this.seconds * 0.4) * 0.5, 0.35] as [number, number], fright: here ? 0.45 + 0.55 * (1 - Math.abs(l.push)) : 0 } }
    return { at: [0.5 + Math.sin(this.seconds * 0.4) * 0.5, 0.4] as [number, number], fright: 0 }
  }

  private look(delta: number, key: string) {
    const l = this.live, s = l.bare && key === 'pass-paper' ? { ...SHOTS[key], yaw: -6, pitch: 2, tall: [3.0, 0, -0.17] as const } : SHOTS[key], tall = this.narrow, low = this.tall <= 510 && !tall, c = this.shot, hand = l.hand, fast = this.set && !l.still ? 1 - Math.exp(-delta * 2.6) : 1, quick = this.set && !l.still ? 1 - Math.exp(-delta * 9) : 1
    const open = l.opening && !tall ? 1 : 0, bare = this.host.closest('.experience-page')?.getAttribute('data-overlays-hidden') === 'true', aside = tall ? s.tall[1] : bare ? s.aside * 0.45 : s.aside + open * 0.07, lift = tall ? (bare ? 0 : s.tall[2] - (l.opening ? 0.12 : 0)) : s.lift, far = tall ? s.tall[0] * clamp(0.56 / (this.wide / this.tall), 0.94, 1.15) : s.far * (low ? 1.12 : 1) * clamp(1.5 / (this.wide / this.tall), 1, 1.25)
    // Left alone, the view finds its own way back.
    this.rested = this.holding ? 0 : this.rested + delta
    if (this.rested > 1.6 && (hand.yaw || hand.pitch)) { const back = l.still ? 0 : Math.exp(-delta * 1.3 * ease((this.rested - 1.6) / 1.2)); hand.yaw = Math.abs(hand.yaw) < 0.02 ? 0 : hand.yaw * back; hand.pitch = Math.abs(hand.pitch) < 0.02 ? 0 : hand.pitch * back }
    if (!this.set) { c.yaw = s.yaw; c.pitch = s.pitch }
    c.at.lerp(new T.Vector3(...s.at), fast); c.fov = mix(c.fov, s.fov, fast); c.far = mix(c.far, far * (key === 'fold-room' ? 1 - 0.30 * ease(l.fold) : key === 'fold-paper' ? 1 - 0.22 * ease(l.fold) : 1), fast); c.x = mix(c.x, aside, fast); c.y = mix(c.y, lift, fast); c.yaw = mix(c.yaw, s.yaw + hand.yaw, quick); c.pitch = mix(c.pitch, s.pitch + hand.pitch, quick)
    this.set = true
    const sway = l.still ? 0 : Math.sin(this.seconds * 0.19) * 1.6, yaw = (c.yaw + sway) * RAD, pitch = clamp(c.pitch, -20, 60) * RAD, d = c.far / hand.zoom
    c.eye.set(c.at.x + Math.sin(yaw) * Math.cos(pitch) * d, c.at.y + Math.sin(pitch) * d, c.at.z + Math.cos(yaw) * Math.cos(pitch) * d); c.eye.x = clamp(c.eye.x, -3.1, 3.45); c.eye.y = clamp(c.eye.y, 0.14, 2.75); c.eye.z = clamp(c.eye.z, -2.1, 3.3)
    const k = this.camera; k.position.copy(c.eye); k.up.set(0, 1, 0); k.lookAt(c.at); k.fov = c.fov; k.aspect = this.wide / this.tall; k.updateProjectionMatrix(); k.projectionMatrix.elements[8] -= c.x; k.projectionMatrix.elements[9] -= c.y; k.projectionMatrixInverse.copy(k.projectionMatrix).invert(); k.updateMatrixWorld()
  }

  private draw() {
    const { stage, light } = this, { gl } = stage, u = light.uniforms, once = this.night
    if (Math.abs(once - this.envKey) > 0.045 || (once !== this.envKey && (once === 0 || once === 1))) {
      // What glass and metal mirror: the room as it is lit now, without the things floating in it.
      this.envKey = once; const hidden = this.scene.children.filter(o => o !== this.sky && o !== this.sheet.mesh && o !== this.room?.room && o.visible); hidden.forEach(o => { o.visible = false }); const on = u.uCastOn.value; u.uCastOn.value = 0; gl.setClearColor(0, 1); gl.autoClear = true; const own = u.uEnv.value; u.uEnv.value = null; this.eyes.update(gl, this.scene); u.uEnv.value = own; gl.autoClear = false; u.uCastOn.value = on; hidden.forEach(o => { o.visible = true })
    }
    if (u.uCastOn.value > 0) {
      const c = this.castCamera, at = u.uCastAt.value, e = u.uCastWide.value; c.left = c.bottom = -e; c.right = c.top = e; c.position.copy(at).addScaledVector(SUN, -3); c.up.set(0, 1, 0); c.lookAt(at); c.updateProjectionMatrix(); c.updateMatrixWorld(); u.uCastFrom.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)
      const map = u.uCast.value; u.uCast.value = null; gl.setRenderTarget(this.cast); gl.setClearColor(0xffffff, 1); gl.clear(); gl.render(this.castScene, c); u.uCast.value = map
    }
    if (u.uDarkOn.value > 0) {
      const c = this.darkCamera, near = 0.02, k = near / (CANDLE.z - SHEET.z); c.position.copy(CANDLE); c.rotation.set(0, 0, 0); c.updateMatrixWorld(); c.projectionMatrix.makePerspective((SHEET.x - SHEET.w / 2 - CANDLE.x) * k, (SHEET.x + SHEET.w / 2 - CANDLE.x) * k, (SHEET.y + SHEET.h / 2 - CANDLE.y) * k, (SHEET.y - SHEET.h / 2 - CANDLE.y) * k, near, 2); c.projectionMatrixInverse.copy(c.projectionMatrix).invert()
      const map = u.uDark.value; u.uDark.value = null; gl.setRenderTarget(this.dark); gl.setClearColor(0xffffff, 1); gl.clear(); gl.render(this.castScene, c); u.uDark.value = map
    }
    gl.setRenderTarget(stage.light); gl.setClearColor(0, 1); gl.clear(); gl.render(this.scene, this.camera); stage.show()
  }

  /** A point of the picture as a place in the room, on the plane where the duck moves. */
  private point(x: number, y: number, z: number): [number, number] {
    const box = this.canvas.getBoundingClientRect(), p = new T.Vector3((x - box.left) / box.width * 2 - 1, 1 - (y - box.top) / box.height * 2, 0.5).unproject(this.camera), eye = this.camera.position, k = (z - eye.z) / (p.z - eye.z); return [eye.x + (p.x - eye.x) * k, eye.y + (p.y - eye.y) * k]
  }
  private duckPlane() { const l = this.live, a = l.away * AWAY; return l.place === 'paper' ? SHEET.z + a * 1.25 : SAFE.z + 0.05 }
  /** Is this point of the picture on the thing the hand can turn or carry? */
  touches(x: number, y: number): 'duck' | 'turn' | null {
    const l = this.live; if (l.mode === 'reach') { const p = this.point(x, y, this.duckPlane()), d = l.duck[l.place], near = (l.place === 'paper' ? 0.062 : 0.125) * (this.small ? 1.35 : 1); return Math.hypot(p[0] - d[0], p[1] - d[1]) < near ? 'duck' : null }
    if (l.mode === 'shadow') { const at = l.place === 'paper' ? this.lantern.at : HERE, p = this.point(x, y, at.z); return Math.hypot(p[0] - at.x, p[1] - at.y) < (l.place === 'paper' ? 0.12 : 0.42) ? 'turn' : null }
    return null
  }
  onHand: (what: 'duck' | 'turn' | 'look') => void = () => {}
  private holding = false
  /** Seconds since a hand last turned the room. */
  private rested = 9
  /** Turns the room by hand, heavier towards the end. The sheet is never seen from the side, where it would only be a line. */
  private swing(yaw: number, pitch: number) {
    const l = this.live, h = l.hand, s = SHOTS[`${l.mode}-${l.place}`], paper = l.place === 'paper' && !l.bare, [left, right, low, high] = paper ? [-60 - s.yaw, 16 - s.yaw, -6 - s.pitch, 34 - s.pitch] : [-38, 38, -12, 30]
    const push = (at: number, by: number, a: number, b: number) => clamp(at + by * clamp((by > 0 ? b - at : at - a) / 14, 0.06, 1), a, b)
    h.yaw = push(h.yaw, yaw, left, right); h.pitch = push(h.pitch, pitch, low, high)
  }
  private hands() {
    const { canvas } = this, down = new Map<number, { x: number; y: number }>(); let gap = 0, what: 'duck' | 'turn' | null = null, grip = [0, 0]
    const scale = (k: number) => { const h = this.live.hand; h.zoom = clamp(h.zoom * k, 0.75, 2.4) }
    const press = (e: PointerEvent) => {
      down.set(e.pointerId, { x: e.clientX, y: e.clientY }); canvas.setPointerCapture(e.pointerId); gap = 0; if (down.size > 1) { what = null; this.held = null; return }
      what = this.touches(e.clientX, e.clientY); this.onHand(what ?? 'look')
      if (what === 'duck') { const l = this.live, p = this.point(e.clientX, e.clientY, this.duckPlane()), d = l.duck[l.place]; l.playing = false; this.wanted = null; this.errand = -1; grip = [d[0] - p[0], d[1] - p[1]]; this.held = [...d] }
      if (what === 'turn') this.live.playing = false
    }
    const move = (e: PointerEvent) => {
      const before = down.get(e.pointerId); if (!before) { if (e.pointerType === 'mouse') canvas.style.cursor = this.touches(e.clientX, e.clientY) ? 'pointer' : ''; return }
      down.set(e.pointerId, { x: e.clientX, y: e.clientY }); const dx = e.clientX - before.x, dy = e.clientY - before.y, l = this.live
      if (down.size === 2) { const [a, b] = [...down.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (gap) scale(d / gap); gap = d; return }
      if (what === 'duck') { const p = this.point(e.clientX, e.clientY, this.duckPlane()); this.held = [p[0] + grip[0], p[1] + grip[1]]; return }
      if (what === 'turn') { l.turn = (((l.turn + dx / 620) % 1) + 1) % 1; l.tip = clamp(l.tip + dy / 190, -1.55, 1.55); return }
      const per = 0.24 * (this.narrow ? 1.5 : 1); this.holding = true; this.swing(-dx * per, dy * per * 0.8)
    }
    const lift = (e: PointerEvent) => { down.delete(e.pointerId); gap = 0; this.holding = false; if (!down.size) { what = null; this.held = null } }, wheel = (e: WheelEvent) => { e.preventDefault(); scale(Math.exp(-e.deltaY * 0.0011)) }
    canvas.addEventListener('pointerdown', press); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift); canvas.addEventListener('wheel', wheel, { passive: false })
    return () => { canvas.removeEventListener('pointerdown', press); canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerup', lift); canvas.removeEventListener('pointercancel', lift); canvas.removeEventListener('wheel', wheel) }
  }

  snapshot(): string | null { if (!this.room) return null; try { this.paint(1 / 60); return this.canvas.toDataURL('image/jpeg', 0.92) } catch { return null } }
  dispose() {
    this.closed = true; cancelAnimationFrame(this.raf); this.watch.disconnect(); this.stopHands(); this.room?.dispose(); this.duck?.dispose()
    for (const x of [this.sheet, this.block3, this.block4, this.ball3, this.ball4, this.lantern, this.ghost4, this.flatNet, this.net, this.token, this.candle, this.dust, this.env, this.cast, this.dark, this.stage]) x.dispose(); this.sky.geometry.dispose(); (this.sky.material as T.Material).dispose()
  }
}
