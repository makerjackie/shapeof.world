import { coast, escapeIterations, pointAt, type Frame, type Point } from './mandelbrot-model'
import { real } from './precision'

export const POUR = 1.86
export const RISE = 4.18
export const FINISH = 5.84
const NEVER = 1e6
type Patch = { left: number; top: number; right: number; bottom: number }

/** A jittered sample in each cell. Positions and times survive between
 * strokes. On a turn of the phone the same fraction of the sea stays sown. */
export class Spray {
  readonly cols: number
  readonly rows: number
  /** (launch time, first escape, local x, local y). Times are seconds. */
  readonly seeds: Float32Array
  private patch?: Patch
  time = 0
  filledAt?: number
  until = 0
  private origin?: Point

  constructor(private f: Frame, previous?: Spray) {
    const spacing = Math.max(6, Math.sqrt(f.w*f.h / 11600))
    this.cols = Math.ceil(f.w / spacing)
    this.rows = Math.ceil(f.h / spacing)
    this.seeds = new Float32Array(this.cols*this.rows*4)
    const camera = coast(f)
    const limit = f.w < 760 || f.h < 520 ? 640 : 1152
    let seed = 75831
    const jitter = () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
      return .14 + .72 * seed / 4294967296
    }
    for (let y = 0; y < this.rows; ++y) {
      for (let x = 0; x < this.cols; ++x) {
        const i = (y*this.cols + x)*4
        this.seeds[i+2] = jitter()
        this.seeds[i+3] = jitter()
        const u = (x + this.seeds[i+2]) / this.cols
        const v = (y + this.seeds[i+3]) / this.rows
        const p = pointAt(f, camera, { x: u*f.w, y: v*f.h })
        const n = escapeIterations(real(p.re), real(p.im), limit+1)
        this.seeds[i+1] = n > limit ? 0 : n
        this.seeds[i] = previous ? previous.seeds[4*(Math.floor(u*previous.cols) + previous.cols*Math.floor(v*previous.rows))] : NEVER
      }
    }
    if (previous) {
      this.filledAt = previous.filledAt
      this.time = previous.time
      this.until = previous.until
    }
  }

  get active() { return this.until > this.time }
  get full() { return this.filledAt === undefined ? -1 : this.time - this.filledAt }

  // Several input events can arrive between frames. Upload their union
  // once, without touching the rest of the seed texture.
  takePatch() {
    const patch = this.patch
    this.patch = undefined
    return patch
  }

  // Distance to the whole stroke segment so quick swipes leave no holes.
  brush(to: Point, from = to) {
    if (this.filledAt !== undefined) return
    const { w, h } = this.f
    const r = Math.min(w,h)*.168
    const dx = to.x - from.x, dy = to.y - from.y
    const norm = Math.max(.1, dx*dx + dy*dy)
    const x1 = Math.max(0, Math.floor((Math.min(from.x, to.x)-r)*this.cols/w))
    const x2 = Math.min(this.cols, Math.ceil((Math.max(from.x, to.x)+r)*this.cols/w))
    const y1 = Math.max(0, Math.floor((Math.min(from.y, to.y)-r)*this.rows/h))
    const y2 = Math.min(this.rows, Math.ceil((Math.max(from.y, to.y)+r)*this.rows/h))
    const patch = this.patch ?? { left: x2, top: y2, right: x1, bottom: y1 }
    for (let y = y1; y < y2; ++y) {
      for (let x = x1; x < x2; ++x) {
        const i = (y*this.cols + x)*4
        const u = (x+this.seeds[i+2])*w/this.cols - from.x
        const v = (y+this.seeds[i+3])*h/this.rows - from.y
        const t = Math.min(1, Math.max(0, (u*dx+v*dy)/norm))
        const a = (u-dx*t)**2 + (v-dy*t)**2
        if (a < r*r*(.51+.55*this.seeds[i+2])) {
          const time = this.time + .22*a/(r*r) + .105*this.seeds[i+3]
          if (time >= this.seeds[i]) continue
          this.seeds[i] = time
          patch.left = Math.min(patch.left, x)
          patch.top = Math.min(patch.top, y)
          patch.right = Math.max(patch.right, x + 1)
          patch.bottom = Math.max(patch.bottom, y + 1)
        }
      }
    }
    this.origin = to
    this.until = this.time + 2.8
    if (patch.left < patch.right) this.patch = patch
  }

  // In reduced motion, expose the point-by-point image first. The
  // visitor requests the relief with a second press.
  fill(pause = false) {
    if (this.filledAt !== undefined) return
    const { w, h } = this.f
    const p = this.origin ?? { x: .7*w, y: .31*h }
    const span = Math.hypot(Math.max(p.x,w-p.x), Math.max(p.y,h-p.y))
    this.filledAt = this.time
    for (let i = 0; i < this.seeds.length; i += 4) {
      const x = (i/4 % this.cols + this.seeds[i+2])*w/this.cols
      const y = (Math.floor(i/4 / this.cols) + this.seeds[i+3])*h/this.rows
      const delay = POUR*(Math.hypot(x-p.x,y-p.y)/span) + .38*this.seeds[i+3]
      this.seeds[i] = Math.min(this.seeds[i], this.time + delay)
    }
    this.until = this.time + (pause ? RISE : FINISH)
    this.patch = { left: 0, top: 0, right: this.cols, bottom: this.rows }
  }

  develop() {
    if (this.filledAt !== undefined) this.until = this.filledAt + FINISH
  }

  tick(dt: number, calm: boolean) {
    this.time = calm ? this.until : Math.min(this.until, this.time+dt)
  }
}
