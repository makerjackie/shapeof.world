/** Runs the picture: which act is on, where the eye is, what the visitor's hand does. */
import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { skyGlsl, SUN, surroundings } from './light'
import { Quarry, type RockTable } from './quarry'
import { Phone, type PartName } from './phone'
import { glassCoat, Screen, touchCoat } from './screen'
import { Stage } from './stage'

export type ModeId = 'open' | 'pull' | 'weigh' | 'rock'
export type Hand = { yaw: number; pitch: number; zoom: number }
export const still = (): Hand => ({ yaw: 0, pitch: 0, zoom: 1 })
export type Live = { mode: ModeId; opening: boolean; apart: number; hand: Hand; playing: boolean; still: boolean }
export type Files = { phone: string; paint: string; rocks: string; skin: string; one: string; row: string; table: RockTable }
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t, ease = (t: number) => { const c = clamp(t, 0, 1); return c * c * (3 - 2 * c) }

/** How far each thing travels when the phone comes apart, in centimetres, and when it starts and stops. */
const LAYERS: Record<PartName, { to: [number, number, number]; from?: number; until?: number; turn?: [number, number, number] }> = {
  glass: { to: [0, 0, 13.6] }, border: { to: [0, 0, 13.6] }, touch: { to: [0, 0, 11.6] }, screen: { to: [0, 0, 9.6] }, oled: { to: [0, 0, 9.6] }, frame: { to: [0, 0, 5.6] },
  screws: { to: [0, 0, 2.6], from: 0.2 }, cable: { to: [0, 0, 1.0], from: 0.25 }, shield: { to: [0, 0, 2.5], from: 0.3 }, board: { to: [0, 0, 0] }, chips: { to: [0, 0, 0] }, bits: { to: [0, 0, 0] }, port: { to: [0, 0, 0] }, battery: { to: [0, 0, -.6], from: 0.1 },
  speaker: { to: [0, 0, 0] }, speakercone: { to: [0, 0, 0.9], from: 0.4 }, motor: { to: [0, 0, 0] }, mass: { to: [0, 0, 0.65], from: 0.4 }, motorlid: { to: [0, 0, 1.3], from: 0.35 }, camera: { to: [0, 0, 2.0], from: 0.2, turn: [0, Math.PI, 0] }, lens: { to: [0, 0, 2.9], from: 0.3, turn: [0, Math.PI, 0] },
  coil: { to: [0, 0, -4.4] }, back: { to: [0, 0, -7.6] },
}

export class Theatre {
  readonly stage: Stage
  readonly phone = new Phone()
  readonly screen = new Screen()
  readonly quarry: Quarry
  readonly scene = new T.Scene()
  readonly camera = new T.PerspectiveCamera(26, 1, 3, 80000)
  onTick: (delta: number) => void = () => {}
  ready = false
  private raf = 0
  private last = 0
  private slow = 0
  private counted = 0
  private quality = 1
  private wide = 1
  private tall = 1
  private seconds = 0
  private closed = false
  private light: boolean
  private env: T.WebGLRenderTarget
  private rig = new T.Group()
  private watch: ResizeObserver
  private stopHands: () => void
  private sky: T.Mesh

  constructor(private canvas: HTMLCanvasElement, private host: HTMLElement, files: Files, readonly live: Live, private marks: ReadonlyMap<string, HTMLElement>) {
    this.light = window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 600
    this.stage = new Stage(canvas, 4); this.stage.fade = 0; this.stage.exposure = 1
    this.env = surroundings(this.stage.gl); this.scene.environment = this.env.texture
    const sun = new T.DirectionalLight(0xffb27a, 3.0); sun.position.copy(SUN).multiplyScalar(100); const fill = new T.DirectionalLight(0xfff4ea, 2.0); fill.position.set(-60, 70, 80); this.scene.add(sun, fill)
    this.sky = new T.Mesh(new T.SphereGeometry(70000, 32, 24), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec3 vD;${skyGlsl} void main() { vec3 d = normalize(vD); gl_FragColor = vec4(d.y > 0. ? airAt(d) : mix(airAt(vec3(d.x, 0., d.z)) * .55, vec3(.05, .035, .03), smoothstep(0., -.2, d.y)), 1.); }` })); this.quarry = new Quarry(!this.light); this.quarry.heap.position.set(-6, 0, -74); this.sky.frustumCulled = false; this.scene.add(this.sky, this.quarry.group, this.rig); this.rig.add(this.phone.group)
    this.watch = new ResizeObserver(() => this.fit()); this.watch.observe(host); this.stopHands = this.hands(); this.fit()
    void Promise.all([this.phone.open(files.phone, files.paint, !this.light), this.quarry.open(files, files.table, !this.light)]).then(() => { if (this.closed) return; const p = this.phone.parts; p.screen.mesh.material = this.screen.material; p.glass.mesh.material = glassCoat(this.env.texture); p.glass.mesh.renderOrder = 5; p.touch.mesh.material = touchCoat(); p.touch.mesh.renderOrder = 4; this.ready = true })
    this.last = performance.now(); const loop = (now: number) => { this.raf = requestAnimationFrame(loop); if (document.hidden) { this.last = now; return } this.step(now) }; this.raf = requestAnimationFrame(loop)
  }
  get narrow() { return this.wide < 720 || this.wide / this.tall < 0.9 }
  private fit() {
    const box = this.host.getBoundingClientRect(); if (box.width < 2 || box.height < 2) return
    this.wide = box.width; this.tall = box.height; const budget = (this.light ? 1.5e6 : 3.4e6) * this.quality; this.stage.resize(box.width, box.height, Math.min(clamp(window.devicePixelRatio || 1, 1.5, 2), Math.sqrt(budget / (box.width * box.height))))
    this.camera.aspect = box.width / box.height
  }
  private step(now: number) {
    const delta = Math.min(0.1, (now - this.last) / 1000); this.last = now; if (delta <= 0) return
    this.slow = mix(this.slow || delta, delta, 0.05); this.counted++
    if (this.counted > 90 && this.stage.fade > 0.99 && this.slow > 0.0215 && this.quality > 0.3) { this.quality *= 0.75; this.counted = 0; this.slow = 0; this.fit() }
    this.onTick(delta); this.seconds += delta; this.stage.fade = Math.min(1, this.stage.fade + (this.ready ? delta * 1.6 : 0)); this.paint(delta)
  }
  /** Puts every layer where the slider wants it. */
  private spread(apart: number) {
    for (const [name, l] of Object.entries(LAYERS) as [PartName, (typeof LAYERS)[PartName]][]) {
      const p = this.phone.parts[name]; if (!p) continue; const k = ease((apart - (l.from ?? 0)) / ((l.until ?? 1) - (l.from ?? 0))), m = p.mesh
      m.position.set(l.to[0] * k, l.to[1] * k, l.to[2] * k); if (l.turn) { const c = this.phone.parts.camera.middle; m.rotation.set(0, l.turn[1] * k, 0); m.position.x += c.x - Math.cos(l.turn[1] * k) * c.x; m.position.z += Math.sin(l.turn[1] * k) * c.x }
    }
  }
  private paint(delta: number) {
    const { live, camera: c } = this; this.screen.step(delta); if (!this.ready) return
    this.spread(live.apart); const g = this.rig; g.position.set(0, 24, 0); this.phone.group.position.set(0, 0, -3 * live.apart); g.rotation.set(0.10 + live.hand.pitch, 0.86 + live.hand.yaw + Math.sin(this.seconds * 0.25) * 0.03, 0, 'YXZ')
    const beside = live.opening && !this.narrow, far = (this.narrow ? 92 : 52) / live.hand.zoom; c.position.set(0, 27.5, far); c.lookAt(0, 24, 0); const sx = beside ? 0.17 : 0; c.setViewOffset(this.wide, this.tall, -sx * this.wide, (this.narrow ? -0.05 : 0.02) * this.tall, this.wide, this.tall); c.updateProjectionMatrix()
    const gl = this.stage.gl; this.quarry.shadows(gl, this.quarry.heap.position, 60, 'a'); gl.setRenderTarget(this.stage.light); gl.clear(); gl.render(this.scene, c); this.stage.show()
    film({ live, theatre: this, camera: c })
  }
  snapshot() { this.paint(0); try { return this.canvas.toDataURL('image/jpeg', 0.9) } catch { return null } }
  private hands() {
    const el = this.canvas, down = new Map<number, [number, number]>(); let gap = 0
    const press = (e: PointerEvent) => { down.set(e.pointerId, [e.clientX, e.clientY]); el.setPointerCapture(e.pointerId); gap = 0 }
    const move = (e: PointerEvent) => { const was = down.get(e.pointerId); if (!was) return; const h = this.live.hand; if (down.size === 1) { h.yaw += (e.clientX - was[0]) * 0.007; h.pitch = clamp(h.pitch + (e.clientY - was[1]) * 0.005, -1.2, 1.2) } down.set(e.pointerId, [e.clientX, e.clientY]); if (down.size === 2) { const [a, b] = [...down.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) h.zoom = clamp(h.zoom * d / gap, 0.6, 3); gap = d } }
    const lift = (e: PointerEvent) => { down.delete(e.pointerId); gap = 0 }, wheel = (e: WheelEvent) => { e.preventDefault(); this.live.hand.zoom = clamp(this.live.hand.zoom * Math.exp(-e.deltaY * 0.0012), 0.6, 3) }
    el.addEventListener('pointerdown', press); el.addEventListener('pointermove', move); el.addEventListener('pointerup', lift); el.addEventListener('pointercancel', lift); el.addEventListener('wheel', wheel, { passive: false })
    return () => { el.removeEventListener('pointerdown', press); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', lift); el.removeEventListener('pointercancel', lift); el.removeEventListener('wheel', wheel) }
  }
  dispose() { this.closed = true; cancelAnimationFrame(this.raf); this.watch.disconnect(); this.stopHands(); this.phone.dispose(); this.quarry.dispose(); this.screen.dispose(); this.env.dispose(); this.stage.dispose() }
}
