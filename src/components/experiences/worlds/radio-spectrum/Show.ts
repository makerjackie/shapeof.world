/** Holds what is being looked at: which eyes, where from, what stands where. The page talks to this, and it draws. */
import * as T from 'three'
import { mixAt, LOW, HIGH, PLACE, type Eye } from './eyes'
import { loadHouse, type Model } from './load'
import { Paint, type Size } from './Paint'
import { START, type Things } from './plan'
import type { Player } from './Stage'

export const MODES = ['eyes', 'router', 'phone', 'oven'] as const
export type Mode = (typeof MODES)[number]
/** Where the camera looks (house coordinates), from how far, how many metres fit in height or width, and where on the picture the point sits. */
type Shot = { x: number; y: number; z: number; far: number; tall: number; az: number; el: number; cx: number; cy: number }
const mix = (a: number, b: number, k: number) => a + (b - a) * k
export class Show implements Player {
  id = 'house'; readonly camera = new T.PerspectiveCamera(21, 1, 0.3, 120); mode: Mode = 'eyes'; paint: Paint | null = null; model: Model | null = null
  /** Place on the scale, wanted and shown. */
  want = PLACE.wifi; at = PLACE.wifi; time = 0; things: Things = START; show: [number, number] = [1, 1]; private shown: [number, number] = [1, 1]
  /** Turned by hand. */
  az = 0; el = 0; zoom = 1; running = true; private shot: Shot | null = null; private open = 0; onReady: () => void = () => {}; onDraw: (dt: number) => void = () => {}; private turn = 0; private ask = false; failed = false
  constructor(readonly small: boolean, readonly still: boolean) {}
  private load() { if (this.ask) return; const turn = ++this.turn; this.ask = true; this.failed = false; loadHouse().then(m => { if (turn !== this.turn) m.dispose(); else { this.model = m; this.onReady() } }, () => { if (turn === this.turn) { this.failed = true; this.onReady() } }) }
  furnish(t: Things) { this.things = t; this.paint?.furnish(t) }
  private wanted(s: Size): Shot {
    const a = s.width / s.height, low = s.height < 520 && a > 1
    if (s.tall) return { x: 4.8, y: 1.2, z: 3.8, far: 27, tall: Math.max(10.9 / a, 15), az: 0, el: 0.15, cx: 0, cy: -0.20 }
    const tall = Math.max(low ? 11.2 : 11.6, 17.6 / a); return { x: 4.8, y: 1.2, z: 3.75, far: 26, tall, az: -0.10, el: 0.148, cx: a > 1.25 ? 0.30 : 0.1, cy: low ? 0.06 : 0.085 }
  }
  private aim(size: Size, dt: number) {
    const w = this.wanted(size), s = this.shot ??= { ...w }, k = dt ? 1 - Math.exp(-dt * 3.2) : 1; for (const key of Object.keys(w) as (keyof Shot)[]) s[key] = mix(s[key], w[key], this.still ? 1 : k)
    const c = this.camera, az = s.az + this.az, el = s.el + this.el, sway = this.still ? 0 : 0.010 * Math.sin(this.time * 0.21); c.position.set(s.x + s.far * Math.sin(az + sway) * Math.cos(el), s.z + s.far * Math.sin(el), -(s.y - s.far * Math.cos(az + sway) * Math.cos(el))); c.up.set(0, 1, 0); c.lookAt(s.x, s.z, -s.y)
    c.fov = 2 * Math.atan(s.tall / this.zoom / 2 / s.far) * 180 / Math.PI; c.aspect = size.width / size.height; c.near = Math.max(0.05, s.far - 14); c.far = s.far + 14; c.updateProjectionMatrix(); c.projectionMatrix.elements[8] = -s.cx; c.projectionMatrix.elements[9] = -s.cy; c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); c.updateMatrixWorld()
  }
  draw(gl: T.WebGLRenderer, size: Size, dt: number) {
    this.load(); if (!this.model) { gl.setRenderTarget(null); gl.clear(); this.onDraw(dt); return }
    const p = this.paint ??= new Paint(gl, this.model, this.small, this.things); this.time += dt; this.open = this.still ? 1 : Math.min(1, this.open + dt * 1.4)
    this.at = mix(this.at, this.want, dt ? 1 - Math.exp(-dt * 14) : 1); if (Math.abs(this.at - this.want) < 1e-4) this.at = this.want
    for (const i of [0, 1] as const) this.shown[i] = mix(this.shown[i], this.show[i], dt ? 1 - Math.exp(-dt * 6) : 1)
    this.aim(size, dt); const { a, b, k } = mixAt(this.at)
    p.frame(size, { a, b, k, along: (this.at - LOW) / (HIGH - LOW), camera: this.camera, time: this.time, fine: 1, show: this.shown, star: 1, lamps: 1, bloom: 0.1, shut: this.open }, this.running && !document.hidden); this.onDraw(dt)
  }
  get eye(): Eye { const { a, b, k } = mixAt(this.want); return k < 0.5 ? a : b }
  dispose() { this.turn++; this.ask = false; this.paint?.dispose(); this.model?.dispose(); this.paint = null; this.model = null }
}
