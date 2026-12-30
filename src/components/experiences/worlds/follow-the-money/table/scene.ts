/**
 * The table from above: a ticket, a pair of scissors, five hands and one lamp. One world unit is one CSS pixel on the
 * table top, the origin is the middle of the stage. Every strip's place follows from one number, `g`: 0 lies in the note,
 * 1 is in somebody's hand. Turning it back brings the strip home, so any step can be entered from any other.
 */
import * as T from 'three'
import { markWorldContact } from '~/lib/app-bridge'
import { cancelWorldFrame, requestWorldFrame } from '~/lib/world-playback'
import type { Locale } from '../money-model'
import { HANDS, type Land } from '../split'
import { layoutFor, type Layout } from './layout'
import { dash, noteArt } from './note-art'
import { PICTURES, SPRITES, WOOD } from './sprites'
import { TINTS } from './tints'

const NU = 7, NV = 22, FOV = 26, SPEED = 1 / 1.75, BACK = 1 / 1.05
export type View = { cuts: number; reach: number; away: readonly boolean[]; home: boolean; painted: boolean; parts: readonly number[]; land: Land; locale: Locale; shop: boolean; aside: boolean }
/** Where a strip lies on the screen, how far it is turned, how strongly its label shows, and its free end for labels that do not fit on it. */
export type Box = { x: number; y: number; w: number; h: number; turn: number; on: number; end: { x: number; y: number; dx: number; dy: number } }
type Cue = 'snip' | 'fly' | 'take' | 'back'
type Events = { onCut: () => void; onStrips: (boxes: Box[]) => void; onLayout: (layout: Layout) => void; onCue: (cue: Cue) => void; onGrab: (busy: boolean) => void }

const clamp = (v: number) => Math.min(1, Math.max(0, v))
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const ease = (t: number) => (t < .5 ? 4 * t * t * t : 1 - (2 - 2 * t) ** 3 / 2)
const out = (t: number) => 1 - (1 - t) ** 3
const part = (t: number, from: number, to: number) => clamp((t - from) / (to - from))
const RAD = Math.PI / 180

type Strip = { mesh: T.Mesh<T.BufferGeometry, T.MeshLambertMaterial>; tint: { value: T.Color }; fade: { value: number }; g: number; goal: number; wait: number; paint: number; open: number; hand: T.Group; palm: T.Mesh; fist: T.Mesh; thumb: T.Mesh; peek: number }

export class TableScene {
  layout!: Layout
  private gl: T.WebGLRenderer
  private scene = new T.Scene()
  private camera = new T.PerspectiveCamera(FOV, 1, 10, 9000)
  private lamp = new T.DirectionalLight('#fff0d6', 2.5)
  private table: T.Mesh<T.PlaneGeometry, T.MeshLambertMaterial>
  private strips: Strip[] = []
  private blades: T.Mesh[] = []
  private scissors = new T.Group()
  private bowl: T.Mesh
  private served = 0
  private line: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>
  private art = new Map<string, T.CanvasTexture>()
  private loader = new T.TextureLoader()
  private view: View
  private parts: number[]
  private from: number[]
  private morph = 1
  private aside = 0
  private time = 0
  private last = 0
  private frame = 0
  private top = 66
  /** The cut in hand: how far it has gone, how far the hand has asked it to go, and how many are finished. */
  private cut = { done: 0, at: 0, want: 0, auto: false, snip: 0, rest: 0, show: 0, x: 0, y: 0, ready: false }
  private drag: { id: number; from: number; start: number; moved: number } | null = null
  private gone = false
  private still = false
  private size = ''

  constructor(private canvas: HTMLCanvasElement, view: View, private on: Events, still: boolean) {
    this.view = view; this.parts = [...view.parts]; this.from = [...view.parts]; this.still = still
    const gl = this.gl = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' })
    gl.setClearColor('#6d4526'); gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap
    this.scene.add(new T.AmbientLight('#ffe9cf', 1.02), this.lamp, this.lamp.target)
    this.lamp.castShadow = true
    this.table = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshLambertMaterial({ color: '#e7c7c0' })); this.table.receiveShadow = true; this.scene.add(this.table)
    this.texture(WOOD, (map) => { map.wrapS = map.wrapT = T.MirroredRepeatWrapping; this.table.material.map = map; this.table.material.needsUpdate = true; this.fit() })
    const plane = new T.PlaneGeometry(1, 1)
    const sprite = (url: string, cast = true) => {
      const m = new T.Mesh(plane, new T.MeshLambertMaterial({ transparent: true, alphaTest: .45, visible: false, side: T.DoubleSide })); m.castShadow = cast; m.receiveShadow = true
      this.texture(url, (map) => { m.material.map = map; m.material.visible = true; m.material.needsUpdate = true }); return m
    }
    HANDS.forEach((hand, i) => {
      const geometry = new T.BufferGeometry(), n = (NU + 1) * (NV + 1), index: number[] = []
      geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage)); geometry.setAttribute('uv', new T.BufferAttribute(new Float32Array(n * 2), 2)); geometry.setAttribute('normal', new T.BufferAttribute(new Float32Array(n * 3), 3))
      for (let v = 0; v < NV; v++) for (let u = 0; u < NU; u++) { const a = v * (NU + 1) + u; index.push(a, a + 1, a + NU + 2, a, a + NU + 2, a + NU + 1) }
      geometry.setIndex(index)
      const tint = { value: new T.Color('#fff') }, fade = { value: 0 }
      const material = new T.MeshLambertMaterial({ side: T.DoubleSide })
      material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, { uTint: tint, uFade: fade })
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uTint; uniform float uFade;')
          .replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.931, .854, .716), uFade) * uTint;')
      }
      const mesh = new T.Mesh(geometry, material); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; this.scene.add(mesh)
      const group = new T.Group(), palm = sprite(SPRITES[`${hand}Open`]), fist = sprite(SPRITES[`${hand}Hold`]), thumb = sprite(SPRITES[`${hand}Thumb`], false)
      group.add(palm, fist, thumb); group.visible = false; this.scene.add(group)
      this.strips.push({ mesh, tint, fade, g: 0, goal: 0, wait: 0, paint: 0, open: 0, hand: group, palm, fist, thumb, peek: 0 })
    })
    this.blades = [sprite(SPRITES.scissorsB), sprite(SPRITES.scissorsA)]; this.scissors.add(...this.blades); this.scissors.visible = false; this.scene.add(this.scissors)
    this.bowl = sprite(PICTURES.meal); this.served = view.home && !view.painted ? 1 : 0; this.scene.add(this.bowl)
    const dashes = new T.CanvasTexture(dash('#7c2416')); dashes.wrapT = T.RepeatWrapping; dashes.colorSpace = T.SRGBColorSpace
    this.line = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: dashes, transparent: true, depthWrite: false })); this.scene.add(this.line)
    this.cut.done = view.cuts; this.set(view, true)
    canvas.addEventListener('pointerdown', this.down); canvas.addEventListener('pointermove', this.move); canvas.addEventListener('pointerup', this.up); canvas.addEventListener('pointercancel', this.up)
    this.frame = requestWorldFrame(this.tick)
  }

  private texture(url: string, use: (map: T.Texture) => void) {
    this.loader.load(url, (map) => { if (this.gone) return map.dispose(); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4; use(map) })
  }

  set(view: View, now = false) {
    const before = this.view, wasHome = before.home
    this.view = view
    if (view.parts.some((p, i) => p !== before.parts[i])) { this.from = [...this.parts]; this.morph = now || this.still ? 1 : 0 }
    if (this.cut.done !== view.cuts || view.home) Object.assign(this.cut, { done: view.cuts, at: 0, want: 0, auto: false, ready: false })
    let order = 0, lifting = false
    this.strips.forEach((strip, i) => {
      const goal = view.away[i] ? 1 : 0
      if (goal !== strip.goal) { strip.goal = goal; strip.wait = this.still ? 0 : order++ * (goal ? .16 : .09); if (goal && !now) lifting = true }
      if (now) { strip.g = goal; strip.paint = goal || view.painted ? 1 : 0 }
    })
    // One turn of the paper can release two strips on the same frame.
    if (lifting) this.on.onCue('fly')
    if (view.home && !wasHome && !now) this.on.onCue('back')
    this.print(); this.size = ''
  }

  private print() {
    const { land, locale } = this.view, lying = this.layout?.lying ?? true
    if (!this.layout) return
    const long = Math.min(2048, Math.ceil(Math.max(this.layout.note.w, this.layout.note.h) * this.gl.getPixelRatio() / 256 + .5) * 256), key = [land, locale, lying, long].join()
    let map = this.art.get(key)
    if (!map) { this.art.forEach((old) => old.dispose()); this.art.clear(); map = new T.CanvasTexture(noteArt(land, locale, lying, long)); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8; this.art.set(key, map) }
    for (const { mesh } of this.strips) if (mesh.material.map !== map) { const first = !mesh.material.map; mesh.material.map = map; if (first) mesh.material.needsUpdate = true }
  }

  private fit() {
    const box = this.canvas.getBoundingClientRect(), w = Math.max(2, box.width), h = Math.max(2, box.height), dpr = Math.min(2, devicePixelRatio || 1)
    const probe = parseFloat(getComputedStyle(this.canvas).getPropertyValue('--ftm-top')) || 66, key = [w, h, dpr, probe, this.view.shop, this.view.aside, !!this.table.material.map].join()
    if (key === this.size) return
    const first = !this.layout
    this.size = key; this.top = probe; this.gl.setPixelRatio(dpr); this.gl.setSize(w, h, false)
    this.layout = layoutFor(w, h, this.top, this.view.shop, this.view.aside)
    const far = h / 2 / Math.tan(FOV / 2 * RAD); this.camera.aspect = w / h; this.camera.position.set(0, 0, far); this.camera.far = far + 50; this.camera.near = far * .4; this.camera.updateProjectionMatrix()
    const span = Math.max(w, h) * .62, shadow = this.lamp.shadow, side = w > 900 ? 2048 : 1024
    Object.assign(shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 1, far: 4000 }); shadow.camera.updateProjectionMatrix()
    if (shadow.mapSize.x !== side) { shadow.mapSize.set(side, side); shadow.map?.dispose(); shadow.map = null }
    shadow.radius = 5; shadow.bias = -.0006
    const cover = Math.max(w, h * 1.4) * 1.12; this.table.scale.set(cover, cover / 1.4, 1)
    this.print(); if (first) this.aside = this.view.aside ? 1 : 0
    this.on.onLayout(this.layout)
  }

  private edge(i: number) { let sum = 0; for (let k = 0; k < i; k++) sum += this.parts[k]; return i >= 5 ? 1 : sum }
  /** Middle of the note, in table units. */
  private middle(): [number, number] { const { note, w, h } = this.layout; return [note.x - w / 2, h / 2 - note.y] }

  // ------------------------------------------------------------------ hand on the scissors
  private along(e: PointerEvent) { return this.layout.lying ? -e.clientY : -e.clientX }
  private canCut() { return !this.view.home && this.cut.done < this.view.reach && !this.gone }
  private down = (e: PointerEvent) => {
    if (!this.canCut() || !this.cut.ready || this.drag) return
    this.drag = { id: e.pointerId, from: this.along(e), start: this.cut.at, moved: 0 }
    this.canvas.setPointerCapture(e.pointerId); this.on.onGrab(true)
  }
  private move = (e: PointerEvent) => {
    if (this.drag?.id !== e.pointerId) return
    const { note, lying } = this.layout, d = this.along(e) - this.drag.from
    this.drag.moved = Math.max(this.drag.moved, Math.abs(d))
    this.cut.want = Math.max(this.cut.want, clamp(this.drag.start + d / (lying ? note.h : note.w) * 1.06))
  }
  private up = (e: PointerEvent) => {
    if (this.drag?.id !== e.pointerId) return
    const tapped = this.drag.moved < 7
    this.drag = null; this.on.onGrab(false)
    if (tapped || this.cut.want > .55) this.finishCut()
  }
  /** Finishes this cut without the hand: a tap, the keyboard or the button. */
  finishCut() {
    if (!this.canCut()) return
    markWorldContact()
    this.cut.auto = true
  }
  setStill(still: boolean) { this.still = still }

  // ------------------------------------------------------------------ every frame
  private tick = (now: number) => {
    if (this.gone) return
    this.frame = requestWorldFrame(this.tick)
    const dt = Math.min(.05, this.last ? (now - this.last) / 1000 : 0); this.last = now
    this.fit(); this.step(dt); this.gl.render(this.scene, this.camera)
  }

  private step(dt: number) {
    const { view, layout: L, cut, still } = this
    if (!still) this.time += dt
    const t = this.time
    // The lamp swings a little on its cord, and every shadow on the table leans with it.
    this.lamp.position.set(-620 + Math.sin(t * .52) * 90, 760 + Math.sin(t * .37 + 1) * 60, 1500)
    this.aside = still ? (view.aside ? 1 : 0) : mix(this.aside, view.aside ? 1 : 0, 1 - Math.exp(-dt * 5))
    if (this.morph < 1) this.morph = Math.min(1, this.morph + dt / .9)
    this.parts = view.parts.map((p, i) => mix(this.from[i], p, ease(this.morph)))

    // Scissors.
    const active = this.canCut()
    if (active) {
      cut.rest += dt
      if (cut.auto) cut.want = Math.min(1, cut.want + dt / (still ? .01 : .85))
      const before = cut.at; cut.at = still ? cut.want : Math.min(cut.want, mix(cut.at, cut.want, 1 - Math.exp(-dt * 16)) + dt * .06)
      cut.snip += Math.abs(cut.at - before) * 7
      if (Math.floor(cut.snip) !== Math.floor(cut.snip - Math.abs(cut.at - before) * 7)) this.on.onCue('snip')
      if (cut.at > .985) {
        const i = cut.done; this.strips[i].open = 1; if (i === 3) this.strips[4].open = 0
        this.drag = null; Object.assign(cut, { done: i + 1, at: 0, want: 0, auto: false, ready: false, rest: 0 }); this.on.onGrab(false); this.on.onCut()
      }
    }
    const next = this.edge(cut.done + 1), [mx, my] = this.middle(), { note } = L
    const across = L.lying ? note.h : note.w, tip = cut.at
    const tx = L.lying ? mx - note.w / 2 + next * note.w : mx + note.w / 2 - tip * note.w, ty = L.lying ? my - note.h / 2 + tip * note.h : my + note.h / 2 - next * note.h
    const waiting = active && cut.at < .01 && !this.drag, nudge = waiting && !still ? Math.max(0, Math.sin(cut.rest * 2.1 - 1)) ** 3 : 0
    const reachIn = L.scissors * .85 - nudge * L.scissors * .16, px = L.lying ? tx : tx + reachIn, py = L.lying ? ty - reachIn : ty
    if (active && !cut.ready) { if (cut.show < .02) { cut.x = px + (L.lying ? 40 : 190); cut.y = py - (L.lying ? 260 : 60) } cut.ready = Math.hypot(cut.x - px, cut.y - py) < 26 || still }
    cut.show = still ? (active ? 1 : 0) : mix(cut.show, active && this.strips.every((s) => s.g < .02 || s.g > .3) ? 1 : active ? cut.show : 0, 1 - Math.exp(-dt * 9))
    const glide = still || cut.at > .01 ? 1 : 1 - Math.exp(-dt * 6.5)
    if (active && cut.show > .3) { cut.x = mix(cut.x, px, glide); cut.y = mix(cut.y, py, glide) }
    this.scissors.visible = cut.show > .02
    if (this.scissors.visible) {
      const s = L.scissors, bite = cut.at > .001 ? .5 + .5 * Math.cos(cut.snip * Math.PI * 2) : .72 + nudge * .28
      this.scissors.position.set(cut.x, cut.y, 26); this.scissors.rotation.z = L.lying ? 0 : Math.PI / 2; this.scissors.scale.setScalar(mix(1.12, 1, cut.show))
      this.blades.forEach((b, i) => { b.scale.set(2.3 * s, 4.6 * s, 1); b.rotation.z = (i ? -1 : 1) * mix(.035, .23, bite); b.position.set(0, 0, i * 5); (b.material as T.MeshLambertMaterial).opacity = clamp(cut.show * 1.4) })
    }
    this.line.visible = active && cut.show > .05
    if (this.line.visible) {
      const len = across * (1 - tip); this.line.material.opacity = cut.show * .9; this.line.scale.set(5, Math.max(1, len), 1); this.line.rotation.z = L.lying ? 0 : Math.PI / 2
      this.line.position.set(L.lying ? tx : mx - note.w / 2 + len / 2, L.lying ? my + note.h / 2 - len / 2 : ty, 9); this.line.material.map!.repeat.set(1, len / 17)
    }

    // The bowl stands on a corner of the note until the cutting starts.
    const here = view.home && !view.painted ? 1 : 0
    this.served = still ? here : mix(this.served, here, 1 - Math.exp(-dt * (here ? 4 : 7)))
    this.bowl.visible = this.served > .004
    if (this.bowl.visible) { const { x, y, size } = L.bowl, off = (1 - this.served) * (L.w - x + size); this.bowl.scale.set(size * BOWL, size, 1); this.bowl.position.set(x - L.w / 2 + off, L.h / 2 - y, 24) }

    // Strips and hands.
    const boxes: Box[] = []
    this.strips.forEach((strip, i) => {
      if (strip.wait > 0) strip.wait -= dt
      else { const was = strip.g; strip.g = still ? strip.goal : clamp(strip.g + (strip.goal ? dt * SPEED : -dt * BACK)); if (strip.goal && was < .56 && strip.g >= .56) this.on.onCue('take') }
      const colour = strip.goal ? part(strip.g, .6, .95) : view.painted ? 1 : 0
      strip.paint = still ? colour : strip.goal ? Math.max(strip.paint, colour) : mix(strip.paint, colour, 1 - Math.exp(-dt * 6))
      strip.tint.value.set('#fff').lerp(WASH[i], strip.paint); strip.fade.value = strip.paint * (view.home ? .88 : .86)
      if (active && i === cut.done) strip.open = cut.at; else if (!strip.goal) strip.open = 0
      strip.peek = active && (i === cut.done || (i === 4 && cut.done === 3)) ? part(cut.at, .3, 1) : 0
      boxes.push(this.bend(strip, i, active && i === cut.done + 1 ? cut.at : 0))
    })
    this.on.onStrips(boxes)
  }

  /** Puts one strip where its number says, curls it, and brings its hand along. */
  private bend(strip: Strip, i: number, nextTo: number): Box {
    const { layout: L, time: t } = this, { note } = L, R = L.hands[i], lying = L.lying, [mx, my] = this.middle()
    const a = this.edge(i), b = this.edge(i + 1), long = lying ? note.w : note.h, wide = lying ? note.h : note.w, own = (b - a) * long, g = strip.g
    const fly = ease(part(g, 0, .55)), pull = ease(part(g, .62, 1)), held = part(g, .5, .6), up = Math.sin(Math.PI * fly), k = mix(1, R.shrink, fly), turn = mix(0, R.turn, fly) * RAD, cos = Math.cos(turn), sin = Math.sin(turn)
    const hx = lying ? mx - long / 2 + (a + b) / 2 * long : mx, hy = lying ? my : my + long / 2 - (a + b) / 2 * long
    // The strip hangs from the fingers: work back from the point they hold to its middle.
    const fw = (lying ? own : wide) * R.shrink, fh = (lying ? wide : own) * R.shrink, rc = Math.cos(R.turn * RAD), rs = Math.sin(R.turn * RAD), gx = R.hold.x * fw, gy = R.hold.y * fh
    const fromCss = (p: { x: number; y: number }) => [p.x - L.w / 2, L.h / 2 - p.y] as const, [ex, ey] = fromCss(R.meet), [qx, qy] = fromCss(R.park)
    const fx = mix(ex, qx, pull), fy = mix(ey, qy, pull), cx = mix(hx, fx - (rc * gx - rs * gy), fly), cy = mix(hy, fy - (rs * gx + rc * gy), fly) - (lying ? up * L.h * .035 : 0)
    const position = strip.mesh.geometry.attributes.position as T.BufferAttribute, uv = strip.mesh.geometry.attributes.uv as T.BufferAttribute, S = note.h / 420, open = strip.open * (1 - fly), order = i === 4 ? 1 : 0
    for (let v = 0, n = 0; v <= NV; v++) for (let u = 0; u <= NU; u++, n++) {
      const U = u / NU, V = v / NV, X = a + (b - a) * U, o = Math.max(0, open - V), q = Math.max(0, nextTo - V)
      let da = (U - .5) * own + (u === NU && i < 4 && g === 0 ? .7 : 0), z = 3 + order * .2
      if (o > 0) { z += 62 * S * o ** 1.5 * (.25 + .75 * U); da -= o * long * .022 * (.5 + U) }
      if (q > 0) { z += 20 * S * q ** 1.5 * (1 - U); da += q * long * .004 }
      // A draught lifts the corners.
      const corner = (Math.abs(X - .5) * 2) ** 3 * (Math.abs(V - .5) * 2) ** 2
      z += (1 - fly) * (1.2 + corner * (9 + 5 * Math.sin(t * .9 + X * 3)) * S)
      if (up > .001) z += up * (150 + 34 * Math.sin(V * 4.4 + t * 6.5 + i) + 16 * Math.sin(U * 3.2 - t * 4.2)) * S
      if (fly > .5) z += part(fly, .5, 1) * (6 + (6 + 5 * Math.sin(V * 3 + i)) * (1 - held * .5))
      const dc = (V - .5) * wide, x = lying ? da : -dc, y = lying ? dc : -da
      position.setXYZ(n, cx + k * (cos * x - sin * y), cy + k * (sin * x + cos * y), z)
      uv.setXY(n, lying ? X : 1 - V, lying ? V : 1 - X)
    }
    position.needsUpdate = uv.needsUpdate = true; strip.mesh.geometry.computeVertexNormals()

    // For the label. A strip turned past 45 degrees is read along its length.
    const lw = (lying ? own : wide) * k, lh = (lying ? wide : own) * k, deg = R.turn * fly, onSide = Math.abs(deg) > 45, away = fly > .5
    const alongY = away ? Math.abs(R.hold.y) > Math.abs(R.hold.x) : lying, ux = alongY ? 0 : away ? -Math.sign(R.hold.x) : 1, uy = alongY ? (away ? -Math.sign(R.hold.y) : -1) : 0
    const box: Box = {
      // On a phone the fingers cover one end of the strip; the label keeps to the other.
      x: cx + L.w / 2 - (L.shape === 'tall' ? R.hold.x * lw * .16 * fly : 0), y: L.h / 2 - cy, w: onSide ? lh : lw, h: onSide ? lw : lh, turn: onSide ? Math.sign(deg) * 90 - deg : -deg, on: strip.paint * (strip.goal ? 1 : 1 - part(g, .02, .3)),
      end: { x: cx + (cos * ux * lw - sin * uy * lh) / 2 + L.w / 2, y: L.h / 2 - cy - (sin * ux * lw + cos * uy * lh) / 2, dx: cos * ux - sin * uy, dy: -(sin * ux + cos * uy) },
    }

    // The hand comes in open, closes on the strip and draws back.
    const inside = Math.max(out(part(g, 0, .4)), strip.peek * .62), hand = strip.hand
    hand.visible = inside > .002
    if (!hand.visible) return box
    const arm = R.arm * RAD, far = L.hand * 4.6 * (1 - inside), closed = held > .5, s = L.hand, spin = arm + Math.PI / 2, flip = i % 2 ? -1 : 1
    const breath = this.still ? 0 : Math.sin(t * 1.1 + i * 1.7) * 1.6
    const wx = fx + Math.cos(arm) * (far + breath), wy = fy + Math.sin(arm) * (far + breath), ox = GRIP.x * s * flip, oy = GRIP.y * s
    hand.position.set(wx - (Math.cos(spin) * ox - Math.sin(spin) * oy), wy - (Math.sin(spin) * ox + Math.cos(spin) * oy), 0); hand.rotation.z = spin
    strip.palm.visible = !closed; strip.fist.visible = strip.thumb.visible = closed
    const eye = this.camera.position.z
    ;[strip.palm, strip.fist, strip.thumb].forEach((mesh, j) => {
      const z = j === 2 ? 34 : mix(5, 60, up * .3) , keep = j === 2 && closed ? (eye - z) / (eye - 5) : 1
      mesh.scale.set(FRAME.w * s * flip * keep, FRAME.h * s * keep, 1)
      // The thumb lies higher than the hand; seen from the lamp it must still meet the hand exactly.
      const px = FRAME.x * s * flip, py = FRAME.y * s, X = hand.position.x + Math.cos(spin) * px - Math.sin(spin) * py, Y = hand.position.y + Math.sin(spin) * px + Math.cos(spin) * py, dx = X * keep - hand.position.x, dy = Y * keep - hand.position.y
      mesh.position.set(Math.cos(spin) * dx + Math.sin(spin) * dy, -Math.sin(spin) * dx + Math.cos(spin) * dy, j === 2 ? z : 5)
    })
    return box
  }

  /** The table as it looks now, for the share card. */
  capture(): string | null { this.gl.render(this.scene, this.camera); return this.canvas.toDataURL('image/jpeg', .9) }

  dispose() {
    this.gone = true; cancelWorldFrame(this.frame)
    this.canvas.removeEventListener('pointerdown', this.down); this.canvas.removeEventListener('pointermove', this.move); this.canvas.removeEventListener('pointerup', this.up); this.canvas.removeEventListener('pointercancel', this.up)
    this.scene.traverse((o) => { if (o instanceof T.Mesh) { o.geometry.dispose(); const m = o.material as T.MeshLambertMaterial; m.map?.dispose(); m.dispose() } })
    this.lamp.shadow.map?.dispose(); this.gl.dispose()
  }
}

const WASH = TINTS.map((c) => new T.Color(c))
/** The painted hands: the frame around the wrist and the point where thumb and fingers meet, in decimetres. */
const FRAME = { w: 6.4 * 1400 / 2480, h: 6.4, x: .15, y: -1 }
/** Width of the painted bowl for one of height. */
const BOWL = 271 / 300
const GRIP = { x: -.12, y: .86 }
