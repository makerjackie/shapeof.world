/** Watch it learn: first the picture alone, filling the page; then from the side, with every mistake standing up. */
import * as T from 'three'
import type { Act, Page } from './act'
import { Brush, sheet } from './brush'
import type { Learner } from './learner'
import { shape, WIDTH } from './net'
import { read, spread } from './pictures'
import { Skyline } from './skyline'
import { Fill, type Stage } from './stage'
import type { Live } from './theatre'
import { corners, ease, type View } from './view'

export class Learn implements Act {
  readonly scene = new T.Scene()
  readonly room = new Fill('varying vec2 vUv; void main() { gl_FragColor = vec4(vec3(.0011, .0014, .0022) * (1.4 - vUv.y), 1.); }', {})
  ready = false
  private sky: Skyline | null = null
  private truth: T.CanvasTexture | null = null
  private paint: T.WebGLRenderTarget | null = null
  private brush: Brush
  private fresh = -1
  private rise = 0
  private aspect = 0
  private asked = ''
  private closed = false
  private settled = 0
  private since = 0
  constructor(private stage: Stage, private learner: Learner, private onPicture: (c: HTMLCanvasElement) => void) { this.brush = new Brush(stage.gl, WIDTH) }
  enter(live: Live, page: Page) { this.lay(live, page, true) }
  leave() {}
  /** Cuts the painting to the shape of the page and starts a lesson with it. */
  private lay(live: Live, page: Page, again = false) {
    const wanted = page.wide / page.tall, near = this.aspect && Math.abs(Math.log(wanted / this.aspect)) < 0.35
    if (this.asked && near && !again) return
    const key = `${near ? this.aspect : wanted}`; if (!near) this.aspect = wanted
    if (this.asked === key && this.sky) { this.begin(live); return }
    this.asked = key; this.ready = false
    void spread('girl', this.aspect, page.bare ? 0 : page.free.top).then(({ canvas, finer }) => {
      if (this.closed || this.asked !== key) return
      const picture = read(canvas), a = shape(picture), rows = Math.round((page.light ? 92 : 124) * Math.min(1, a > 1 ? 1 : 1.35)), gl = this.stage.gl
      this.clear(); this.truth = new T.CanvasTexture(canvas); this.truth.flipY = false; this.truth.colorSpace = T.NoColorSpace; this.truth.generateMipmaps = false; this.truth.minFilter = T.LinearFilter
      this.paint = sheet(gl, picture.wide, picture.high); this.sky = new Skyline(this.paint.texture, this.truth, 2 * a, 2, Math.round(rows * a), rows); this.scene.add(this.sky.mesh)
      this.lesson = { picture, finest: 12 * finer }; this.onPicture(canvas); this.begin(live); this.ready = true
    }).catch(() => { this.asked = '' })
  }
  private lesson: { picture: ReturnType<typeof read>; finest: number } | null = null
  /** Starts from nothing. */
  begin(live: Live) { if (!this.lesson) return; this.learner.begin({ width: WIDTH, ...this.lesson, seed: 3 }); this.learner.playing = live.playing || live.still; this.rise = live.opened ? this.rise : 0 }
  step(delta: number, live: Live, page: Page, stage: Stage) {
    this.lay(live, page); const { sky, learner, paint } = this; if (!sky || !paint) return true
    // With reduced motion the picture waits until it is finished.
    if (learner.fresh !== this.fresh && learner.moment && (this.since += delta) > page.pace && !(live.still && learner.hurrying)) { this.since = 0; this.brush.load(learner.moment.numbers); this.brush.paint(paint); this.fresh = learner.fresh; this.settled = 0 }
    const want = live.opened ? 1 : 0; this.rise = live.still ? want : Math.abs(want - this.rise) < 0.002 ? want : this.rise + (want - this.rise) * (1 - Math.exp(-2.4 * delta))
    this.settled += delta; if (this.settled < 1.2) sky.measure(stage.gl, live.still || learner.looking ? 0 : Math.exp(-delta * 9))
    const u = sky.look.uniforms; u.uRise.value = (page.narrow ? 0.72 : 0.95) * ease(this.rise); u.uHeat.value = ease(this.rise * 1.4); u.uEdge.value = ease(this.rise * 1.5)
    const step = learner.moment?.step ?? 0; sky.spark(learner.looking || learner.done || !learner.playing ? null : learner.looked, live.opened ? 0.55 * this.rise : 0, page.tall * 0.011)
    stage.glowing = 0.13 * ease(this.rise); return this.settled < 1.5 || this.rise !== want || step < 4
  }
  view(live: Live, page: Page): View {
    const a = this.aspect || 1.6, n = page.narrow, f = page.free
    if (!live.opened) return { points: corners(a * 0.965, 0.965), yaw: 0, pitch: 0, fov: 30, room: [0, 1, 0, 1], cover: true, turn: [-0.07, 0.07, -0.05, 0.05] }
    // Around her, not around the whole sheet.
    const x = n ? 0 : a * 0.34, w = n ? a * 0.92 : 0.86, y = n ? -0.28 : 0, h = n ? 0.66 : 0.92
    if (page.bare) return n ? { points: corners(a, 0.98), yaw: 8, pitch: -30, fov: 32, room: [-0.08, 1.08, 0.04, 0.98] } : { points: corners(0.98, 0.98, new T.Vector3(a * 0.33, 0, 0)), yaw: 15, pitch: -34, fov: 32, room: [0.12, 0.88, 0, 1.06] }
    return n ? { points: corners(w, h, new T.Vector3(x, y, 0)), yaw: 14, pitch: -47, fov: 34, room: [0.02, 0.98, f.top, f.bottom] } : { points: corners(w, h, new T.Vector3(x, y, 0)), yaw: 24, pitch: -50, fov: 32, room: [0.335, 0.915, 0.13, 0.82] }
  }
  private clear() { if (this.sky) { this.scene.remove(this.sky.mesh); this.sky.dispose(); this.sky = null } this.truth?.dispose(); this.paint?.dispose() }
  dispose() { this.closed = true; this.clear(); this.brush.dispose(); this.room.dispose() }
}
