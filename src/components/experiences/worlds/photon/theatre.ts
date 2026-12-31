/** Runs the picture: which view is on, how many photons have landed, what the visitor's hand does. */
import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { ACROSS_SCREEN, ACROSS_SLITS, BEAM, Bench, FAR } from './bench'
import { Exposure, WAYS } from './exposure'
import { chance, clamp, colourOf, HALF_TALL, HALF_WIDE, mix, PHOTONS, spread, stripe, visibility, wavesApart, type Slits } from './optics'
import { lightTarget, Stage } from './stage'
import { shots, type Shot } from './view'
import { Waves } from './waves'
import { strain } from '~/lib/frame-pace'

export type ModeId = 'watch' | 'block' | 'spy' | 'ways' | 'tune'
export type Spy = 'off' | 'on' | 'unread'
export type Hand = { yaw: number; pitch: number; zoom: number }
export const still = (): Hand => ({ yaw: 0, pitch: 0, zoom: 1 })
export type Live = {
  mode: ModeId
  /** Photons landed, as a share of the way from 1 to 100,000 on a scale of tens. */
  dots: number
  playing: boolean
  /** Seconds for ten times as many photons. */
  pace: number
  open: Slits['open']
  spy: Spy
  knows: number
  /** Place on the screen that the two ways lead to, in millimetres. */
  spot: number
  wavelength: number
  gap: number
  width: number
  hand: Hand
  still: boolean
}
export const photonsAt = (dots: number) => Math.round(PHOTONS ** clamp(dots))
export const dotsFor = (photons: number) => Math.log(Math.max(1, photons)) / Math.log(PHOTONS)
/** Photons sent in the views that compare one exposure with the next. */
export const SENT = 20_000

export class Theatre {
  readonly stage: Stage
  readonly bench: Bench
  readonly exposure: Exposure
  readonly waves: Waves
  onTick: (delta: number) => void = () => {}
  /** New photons since the last frame, for the sound. */
  onLand: (count: number, x: number) => void = () => {}
  onTap: (what: 'left' | 'right') => void = () => {}
  onSpot: (x: number) => void = () => {}
  private mirror = lightTarget(2, 2, { depthBuffer: true, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter })
  private camera = new T.PerspectiveCamera(40, 1, 1, 400)
  private under = new T.PerspectiveCamera(40, 1, 1, 400)
  private raf = 0
  private last = 0
  private slow = 0
  private counted = 0
  private quality = 1
  private wide = 1
  private tall = 1
  private seconds = 0
  private light: boolean
  private closed = false
  private slits: Slits
  private wanted = ''
  /** A new exposure: the old record goes dark, then photons land again. */
  private again = { t: -1, from: '' }
  private shown = { shut: [0, 0] as [number, number], meter: 0, lid: 0, ways: 0, marks: 0, record: 1, pulse: 0, lamps: [0, 0] as [number, number], tint: new T.Color(), aim: null as null | Shot }
  private watch: ResizeObserver
  private stopHands: () => void
  private seed = 1905
  /** Photons that land after the exposure is done, a few a second, so that the source never seems to be off. */
  private stray = 0
  /** Photons a second just now, smoothed. */
  private rate = 0
  private bare = false

  constructor(private canvas: HTMLCanvasElement, private host: HTMLElement, readonly live: Live) {
    this.light = window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 600
    this.stage = new Stage(canvas, 4); this.bench = new Bench(this.stage.gl, this.light); this.exposure = new Exposure(this.light ? 1536 : 2048); this.waves = new Waves(this.light)
    this.stage.gl.shadowMap.enabled = true; this.stage.gl.shadowMap.type = T.PCFShadowMap; this.bench.shadow.autoUpdate = false; this.bench.shadow.needsUpdate = true
    this.bench.scene.add(this.waves.group); this.bench.record.add(this.exposure.flashes); this.exposure.flashes.position.z = 0.12
    this.bench.screen.uniforms.uDots.value = this.exposure.target.texture; this.bench.tableLook.uMirror.value = this.mirror.texture
    this.slits = this.asked(); this.wanted = this.key(); this.exposure.renew(this.slits, this.seed); this.bench.set(live.gap, live.width)
    if (live.mode !== 'watch') this.exposure.land(this.goal(), -9)
    this.watch = new ResizeObserver(() => this.fit()); this.watch.observe(host); this.stopHands = this.hands(); this.fit()
    this.last = performance.now()
    const loop = (now: number) => { this.raf = requestAnimationFrame(loop); if (document.hidden) { this.last = now; return } this.step(now) }
    this.raf = requestAnimationFrame(loop)
  }
  get narrow() { return this.wide <= 720 || this.wide / this.tall < 0.9 }

  /** What the visitor has asked for, as slits. */
  private asked(): Slits {
    const { mode, wavelength, gap, width, open, spy, knows } = this.live
    return { wavelength, gap, width, open: mode === 'block' ? open : 'both', knows: mode === 'spy' && spy !== 'off' ? knows : 0 }
  }
  /** Changes that call for a new exposure; sliders bend the running one instead. */
  private key() { const { mode, open, spy } = this.live; return `${mode === 'block' ? open : 'both'}|${mode === 'spy' && spy !== 'off' ? spy : ''}` }
  private goal() { const { mode, dots, open } = this.live; return mode === 'watch' ? photonsAt(dots) : mode === 'block' && open !== 'both' ? SENT / 2 : mode === 'ways' ? 30_000 : mode === 'tune' ? 40_000 : SENT }
  /** Photons caught in the dark stripe next to the middle one. */
  inDark() { const at = stripe(this.live) / 2; return this.exposure.count(at - 0.1, at + 0.1) }

  private fit() {
    const box = this.host.getBoundingClientRect(); if (box.width < 2 || box.height < 2) return
    this.wide = box.width; this.tall = box.height
    const budget = (this.light ? 1.5e6 : 3.4e6) * this.quality, ratio = Math.min(clamp(window.devicePixelRatio || 1, 1.25, 2), Math.sqrt(budget / (box.width * box.height)))
    this.stage.resize(box.width, box.height, ratio); const w = this.stage.gl.domElement.width, h = this.stage.gl.domElement.height; this.mirror.setSize(w >> 1, h >> 1); this.bench.tableLook.uSize.value.set(w, h)
  }
  private step(now: number) {
    const delta = Math.min(0.1, (now - this.last) / 1000); this.last = now; if (delta <= 0) return
    // A machine that cannot keep up gets a softer picture instead of a jerky one.
    this.slow = mix(this.slow || strain(delta), strain(delta), 0.05); if (this.counted++ % 20 === 0) this.bare = this.host.closest('.experience-page')?.getAttribute('data-overlays-hidden') === 'true'
    if (this.counted > 90 && this.slow > 0.0235 && this.quality > 0.3) { this.quality *= 0.72; this.counted = 0; this.slow = 0; this.fit() }
    this.onTick(delta); this.paint(delta)
  }

  private expose(delta: number) {
    const l = this.live, e = this.exposure, a = this.again, key = this.key(), asked = this.asked()
    if (key !== this.wanted) { this.wanted = key; if (l.still) { this.slits = asked; e.renew(asked, ++this.seed); e.land(this.goal(), -9); a.t = -1; this.shown.record = 1 } else a.t = 0 }
    if (a.t >= 0 && a.t < 0.3) { a.t += delta; this.shown.record = clamp(1 - a.t / 0.26); if (a.t >= 0.3) { this.slits = asked; e.renew(asked, ++this.seed); this.shown.record = 1 } return }
    const s = this.slits; if (a.t >= 0 || l.still || (l.mode === 'watch' && l.dots < 1)) this.stray = 0
    if (s.wavelength !== asked.wavelength || s.gap !== asked.gap || s.width !== asked.width || s.knows !== asked.knows) { this.slits = asked; e.arrange(asked) }
    let goal = this.goal()
    if (a.t >= 0) { a.t += delta; const run = clamp((a.t - 0.3) / 2.4); goal = Math.max(1, Math.round(goal ** (0.25 + 0.75 * run))); if (run >= 1) a.t = -1 }
    else if (l.mode !== 'watch' && !l.still && (goal > e.landed || e.landed - goal > 2000)) { const n = e.landed; goal = goal > n ? Math.min(goal, Math.ceil(n + Math.max(20, n) * delta * 3.5)) : Math.max(goal, Math.floor(n - n * delta * 5)) }
    if (e.landed >= goal && a.t < 0 && !l.still && (l.mode !== 'watch' || l.dots >= 1)) { this.stray = Math.min(1900, this.stray + delta * 3.5); goal += Math.floor(this.stray) }
    const fresh = e.land(goal, this.seconds); this.rate = mix(this.rate, Math.max(0, fresh) / delta, clamp(delta * 3))
    if (fresh > 0) { const n = e.landed - 1; this.shown.pulse = 1; if (s.knows > 0) this.shown.lamps[e.way[n]] = 1; this.onLand(fresh, e.x[n] / HALF_WIDE) }
  }

  private paint(delta: number) {
    const l = this.live, n = this.shown, b = this.bench, e = this.exposure, gl = this.stage.gl, ease = (from: number, to: number, speed: number) => l.still ? to : Math.abs(to - from) < 0.0008 ? to : T.MathUtils.damp(from, to, speed, delta)
    this.seconds += delta; this.expose(delta)
    const spying = l.mode === 'spy' && l.spy !== 'off', blocked = l.mode === 'block' ? l.open : 'both'
    n.shut = [ease(n.shut[0], blocked === 'right' ? 1 : 0, 9), ease(n.shut[1], blocked === 'left' ? 1 : 0, 9)]; n.meter = ease(n.meter, spying ? 1 : 0, 6); n.lid = ease(n.lid, l.spy === 'unread' ? 1 : 0, 7); n.ways = ease(n.ways, l.mode === 'ways' ? 1 : 0, 4)
    n.marks = ease(n.marks, spying ? clamp(l.knows * 1.5) : 0, 6); n.pulse *= Math.exp(-delta * 9); n.lamps = [n.lamps[0] * Math.exp(-delta * 8), n.lamps[1] * Math.exp(-delta * 8)]
    b.set(l.gap, l.width); b.pose(n.shut, n.meter, n.lid)

    const tint = n.tint.setRGB(...colourOf(l.wavelength)), busy = clamp(Math.log10(1 + e.landed) / 5), dense = e.landed / 14_000
    b.glow(tint, n.marks, n.pulse, 0.62 + 1.1 * n.pulse * (0.35 + 0.65 * busy) + 1.1 * n.ways, 900 * n.record * (0.04 + 0.96 * dense / (0.5 + dense)), n.lamps, WAYS)
    const u = b.screen.uniforms; u.uTint.value.copy(tint); u.uLeft.value.copy(tint).lerp(WAYS[0], n.marks); u.uRight.value.copy(tint).lerp(WAYS[1], n.marks); u.uGain.value = 2.8 / (1 + 0.26 * dense); u.uSeen.value = n.record
    const dark = stripe(l) / 2; u.uMark.value.set(dark, 0.1, ease(u.uMark.value.z, l.mode === 'block' ? 1 : 0, 5))
    const apart = wavesApart(l, l.spot), sum = (1 + Math.cos(2 * Math.PI * apart)) / 2; u.uSum.value.set(l.spot, sum * chance({ ...this.slits, open: 'both', knows: 1 }, l.spot) / 2, 0, n.ways)
    e.light(this.seconds, l.wavelength, n.marks, (1 - clamp((Math.log10(1 + this.rate) - 0.8) / 1.3)) * (this.stray > 0 ? 0.6 : 1), this.stage.gl.domElement.height)

    const shot = this.aim(delta), across = ACROSS_SCREEN
    this.waves.update(this.seconds, n.ways, tint, { half: (l.gap * ACROSS_SLITS) / 2, stripe: stripe(l) * across, spread: spread(l) * across }, { x: l.spot, apart }, { width: this.wide, height: this.tall, line: this.narrow ? 3.6 : 5.5 })
    film({ camera: this.camera, live: l, theatre: this, bench: b, exposure: e, shot, seconds: this.seconds, wide: this.wide, tall: this.tall, delta })
    this.stage.fade = l.still ? 1 : Math.min(1, this.stage.fade + delta / 1.1)

    e.paint(gl); this.reflect(gl)
    gl.setRenderTarget(this.stage.light); gl.setClearColor(0, 1); gl.clear(); gl.render(b.scene, this.camera); this.stage.show()
  }

  /** The same scene from under the table, for the reflection in it. */
  private reflect(gl: T.WebGLRenderer) {
    const c = this.camera, u = this.under, flip = new T.Matrix4().makeScale(1, -1, 1); c.updateMatrixWorld(); this.bench.table.visible = false
    // Turned upside down as well, so that faces keep their winding; undone when the table looks it up.
    u.matrixAutoUpdate = false; u.matrixWorldAutoUpdate = false; u.matrixWorld.multiplyMatrices(flip, c.matrixWorld).multiply(new T.Matrix4().makeScale(1, -1, 1)); u.matrixWorldInverse.copy(u.matrixWorld).invert(); u.projectionMatrix.copy(c.projectionMatrix); u.projectionMatrix.elements[9] *= -1; u.projectionMatrixInverse.copy(u.projectionMatrix).invert()
    gl.setRenderTarget(this.mirror); gl.setClearColor(0, 1); gl.clear(); gl.render(this.bench.scene, u); this.bench.table.visible = true
  }

  /** Moves the camera to where this view is seen from, plus what the hand adds. */
  private aim(delta: number) {
    const l = this.live, to = shots(l.mode, this.narrow, this.wide / this.tall, l.mode === 'watch' && this.opening, this.bare), n = this.shown, rate = l.still || !n.aim ? 0 : 2.6
    if (!n.aim) n.aim = { ...to }; const s = n.aim
    for (const k of Object.keys(to) as (keyof Shot)[]) s[k] = rate ? T.MathUtils.damp(s[k], to[k], rate, delta) : to[k]
    const h = l.hand, drift = l.still ? 0 : Math.sin(this.seconds * 0.13) * 0.9, yaw = ((s.yaw + h.yaw + drift) * Math.PI) / 180, pitch = (clamp(s.pitch + h.pitch + (l.still ? 0 : Math.sin(this.seconds * 0.17 + 1) * 0.35), 2, 84) * Math.PI) / 180, away = s.away * h.zoom, c = this.camera
    c.position.set(s.x + Math.sin(yaw) * Math.cos(pitch) * away, Math.max(1.5, s.y + Math.sin(pitch) * away), s.z + Math.cos(yaw) * Math.cos(pitch) * away); c.lookAt(s.x, s.y, s.z)
    c.fov = s.fov; c.aspect = this.wide / this.tall; c.near = 1.5; c.far = 420
    c.setViewOffset(this.wide, this.tall, -s.right * this.wide, -s.down * this.tall, this.wide, this.tall); c.updateProjectionMatrix(); return s
  }
  /** True while the large title is up. */
  opening = true

  private hands() {
    const on = this.canvas, held = new Map<number, { x: number; y: number }>(); let moved = 0, pinch = 0, grab = false
    const ray = new T.Raycaster(), spotAt = (e: PointerEvent) => {
      const box = on.getBoundingClientRect(); ray.setFromCamera(new T.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2), this.camera)
      const plane = (z: number) => ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 0, 1), -z), new T.Vector3()); return { screen: plane(-FAR), slits: plane(0) }
    }
    const down = (e: PointerEvent) => {
      held.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0; pinch = 0; on.setPointerCapture?.(e.pointerId)
      const p = spotAt(e).screen; grab = this.live.mode === 'ways' && held.size === 1 && !!p && Math.abs(p.x) < HALF_WIDE * ACROSS_SCREEN && Math.abs(p.y - BEAM) < HALF_TALL * ACROSS_SCREEN; if (grab && p) this.onSpot(p.x / ACROSS_SCREEN)
    }
    const move = (e: PointerEvent) => {
      const was = held.get(e.pointerId); if (!was) return
      const dx = e.clientX - was.x, dy = e.clientY - was.y; held.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved += Math.abs(dx) + Math.abs(dy); const h = this.live.hand
      if (grab) { const p = spotAt(e).screen; if (p) this.onSpot(p.x / ACROSS_SCREEN); return }
      if (held.size === 2) { const [a, b] = [...held.values()], far = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) h.zoom = clamp((h.zoom * pinch) / far, 0.45, 1.5); pinch = far; return }
      h.yaw = clamp(h.yaw - dx * 0.16, -58, 58); h.pitch = clamp(h.pitch + dy * 0.12, -22, 52)
    }
    const up = (e: PointerEvent) => {
      const tap = held.has(e.pointerId) && moved < 7; held.delete(e.pointerId); pinch = 0; grab = false
      if (tap && this.live.mode === 'block') { const p = spotAt(e).slits; if (p && Math.abs(p.y - BEAM) < 7 && Math.abs(p.x) < 6) this.onTap(p.x < 0 ? 'left' : 'right') }
    }
    const wheel = (e: WheelEvent) => { e.preventDefault(); const h = this.live.hand; h.zoom = clamp(h.zoom * Math.exp(e.deltaY * 0.0011), 0.45, 1.5) }
    on.addEventListener('pointerdown', down); on.addEventListener('pointermove', move); on.addEventListener('pointerup', up); on.addEventListener('pointercancel', up); on.addEventListener('wheel', wheel, { passive: false })
    return () => { on.removeEventListener('pointerdown', down); on.removeEventListener('pointermove', move); on.removeEventListener('pointerup', up); on.removeEventListener('pointercancel', up); on.removeEventListener('wheel', wheel) }
  }
  /** Chance of a photon landing at the chosen place, against the brightest place on the screen. */
  likely() { return chance({ ...this.asked() }, this.live.spot) / (2 * (1 + visibility(0))) }
  snapshot(): string | null { try { this.paint(1 / 60); return this.canvas.toDataURL('image/jpeg', 0.92) } catch { return null } }
  dispose() { if (this.closed) return; this.closed = true; cancelAnimationFrame(this.raf); this.watch.disconnect(); this.stopHands(); this.waves.dispose(); this.exposure.dispose(); this.bench.dispose(); this.mirror.dispose(); this.stage.dispose() }
}
