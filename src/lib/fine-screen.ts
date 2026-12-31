import { Average } from '~/lib/fine-filter'
import { strain } from '~/lib/frame-pace'
import { safeLocalStorage, safeSessionStorage } from '~/lib/storage'

/**
 * Every step of an edge shows on a screen with big pixels (`devicePixelRatio` under 1.5: most Windows desktops, many
 * external monitors). There a world draws more pixels than the screen has and the browser shrinks the picture, for as
 * long as the computer keeps up; if it does not, the size goes back down, in the end to what the world used before.
 * Phones and sharp screens are left exactly as they are.
 *
 *   private fine = new Fine()
 *   const ratio = this.fine.ratio(width, height, usual)    // where the world sets its size; `usual` is its own choice
 *   if (this.fine.tick(delta)) this.fit()                  // once a frame, before the world's own check for slow frames
 *   this.fine.show(renderer)                               // once a frame, when the picture is finished
 *
 * In a React scene use `useFine` from world-kit instead.
 */
const DENSE = 1.5
/** Pixels drawn for each pixel of the page, along one side, at most. */
const BEST = 2
/** Pixels of the whole picture at most; up to a screen of LARGE pixels (2560 × 1600) twice as many as the screen has. A 4K screen is drawn as before. */
const MOST = 4.5e6, LARGE = 4.2e6
/** A frame that takes longer than this many seconds has missed its turn on a 60 Hz screen. */
const MISSED = 0.0215
/** Frames in one measurement, and how many pass after a change before the next one starts. */
const FRAMES = 36, SETTLE = 14
/** Missed frames in one measurement: with MANY at once, SOME twice in a row, or one fewer than that three times, fewer pixels are drawn. A picture that arrives costs one or two. */
const SOME = 4, MANY = 12, WORN = 6
/** Measurements in a row without trouble before more pixels are tried again, and how often. One that fails is the last. */
const PATIENCE = 8, TRIES = 2
/** The share that stands for: no more pixels than usual, only averaged. */
const BARE = 0.001
/** What the worlds seen so far on this computer found out: the share to begin with, and "!" when one of them ran smoothly at it. */
const KEY = 'oneworld:fine', known = () => safeLocalStorage.get(KEY) ?? ''
/** How many worlds of this visit tried more pixels and had to go all the way back. After FAILS of them the computer is taken at its word. */
const FAILED = 'oneworld:fine-failed', FAILS = 2, failed = () => Number(safeSessionStorage.get(FAILED)) || 0

export class Fine {
  /** How much of the finest picture is drawn, by pixels. 0 = the world's own choice. */
  private share: number
  private top = 0
  private usual = 1
  private wanted = false
  /** The world's own size has clearly more pixels than the screen. */
  private full = false
  private times: number[] = []
  private missed = 0
  private stopped = false
  private skip = SETTLE
  /** Missed frames of the last few measurements, the older ones counting less. */
  private worn = 0
  private calm = 0
  private tries = 0
  private dense = 1
  private last = -1
  private average: Average | null = null

  /**
   * `begin`: how much of the finest picture to begin with. A heavy world begins with less and works its way up, so that
   * nobody sees it stutter first.
   */
  constructor(begin = 1) {
    // Small computers always begin at the bottom.
    const share = Number.parseFloat(known()), small = typeof navigator !== 'undefined' && navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 4
    this.share = Math.min(begin, share >= 0 && share <= 1 ? share : small ? 0 : 1)
  }

  /** More pixels than usual are being drawn right now. */
  get on() { return this.wanted && this.share > 0 }

  /** The size to draw at, in pixels per CSS pixel, for a picture this large on the page. */
  ratio(width: number, height: number, usual: number) {
    const dpr = typeof window === 'undefined' ? 2 : window.devicePixelRatio || 1, touch = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches
    const area = Math.max(1, width * height), screen = area * dpr * dpr
    this.usual = usual; this.top = Math.min(BEST, Math.sqrt((screen < LARGE ? Math.max(MOST, screen * 2) : MOST) / area)); this.dense = 1
    // A picture that already has every pixel of the screen gains nothing from a few more, it only gets softer. One that has many more gains from being averaged well.
    this.full = usual >= dpr * 1.24; this.wanted = dpr < DENSE && !touch && (this.full || this.top > usual * (usual >= dpr ? 1.2 : 1.05))
    if (!this.on) return usual
    this.settle(this.share); const finer = this.top * Math.sqrt(this.share), ratio = finer > usual * 1.08 ? finer : usual
    if (this.on) this.dense = ratio / dpr
    return ratio
  }

  /** Takes the time since the last frame, in seconds. True when the size has to be set again. */
  tick(seconds: number) {
    // A scene's own clock is read whenever its code gets to run, a few milliseconds early or late. The page knows when the frame was really due.
    const now = typeof document === 'undefined' ? null : document.timeline?.currentTime
    if (typeof now === 'number') { const before = this.last; this.last = now; if (now === before) return false; if (before >= 0) seconds = (now - before) / 1000 }
    // Someone recording a film wants every picture as fine as it gets, however long it takes.
    if (!this.wanted || (this.share <= 0 && (this.tries >= TRIES || failed() >= FAILS)) || '__film' in globalThis) return false
    if (!(seconds > 0)) return false
    // One long stop: the page was away, or something was being made ready. More of them mean that every frame takes this long.
    if (seconds > 0.25 && !this.stopped) { this.rest(); this.stopped = true; return false }
    if (this.skip > 0) { this.skip -= Math.max(1, seconds * SETTLE); return false }
    seconds = strain(seconds)
    if (seconds > MISSED) this.missed += seconds > 0.1 ? 2 : 1
    // A computer that is far too slow is not made to wait for the rest of the measurement.
    if (this.times.push(seconds) < FRAMES && this.missed < MANY) return false
    const { missed } = this, mean = this.times.reduce((a, b) => a + b, 0) / this.times.length; this.times = []; this.missed = 0; this.stopped = false
    this.worn = this.worn * 0.65 + Math.min(missed, SOME); this.calm = missed < 2 ? this.calm + 1 : 0
    if (this.calm === 3 && this.share > 0 && !(known().endsWith('!') && Number.parseFloat(known()) >= this.share)) safeLocalStorage.set(KEY, `${this.share.toFixed(3)}!`)
    if (this.share > 0 && (missed >= MANY || this.worn > WORN)) {
      const climbed = this.tries > 0; if (climbed) this.tries = TRIES
      this.change(this.share * Math.min(0.72, Math.max(0.25, 0.016 / mean))); if (climbed && this.share <= 0) safeSessionStorage.set(FAILED, String(failed() + 1))
      return true
    }
    if (this.share < 1 && this.calm >= PATIENCE && this.tries < TRIES && (this.share > 0 || failed() < FAILS)) { this.tries++; return this.change(Math.min(1, Math.max(((this.usual * 1.25) / this.top) ** 2, this.share / 0.6))) }
    return false
  }

  /** The finishing touch, on the canvas itself. Nothing happens where the picture is drawn as usual. */
  show(on: WebGLRenderingContext | WebGL2RenderingContext | { getContext(): WebGLRenderingContext | WebGL2RenderingContext }) {
    // At exactly twice the size the browser averages by itself.
    if (!this.on || this.dense < 1.05 || Math.abs(this.dense - 2) < 0.01) return
    const gl = 'getContext' in on ? on.getContext() : on; if (!('texStorage2D' in gl)) return
    if (this.average?.gl !== gl) this.average = new Average(gl)
    this.average.draw(this.dense)
  }

  /** Measures afresh: a new scene has begun. */
  rest() { this.times = []; this.missed = 0; this.skip = SETTLE; this.worn = this.calm = 0 }

  /** Too little left to be seen: the world's own size, at first still averaged if that is worth it, and in the end just as it was. */
  private settle(share: number) { this.share = this.top * Math.sqrt(share) > this.usual * 1.08 ? share : this.full && share > 0 && (this.share > BARE || share === this.share) ? BARE : 0 }

  private change(share: number) {
    this.settle(share)
    if (!known().endsWith('!')) safeLocalStorage.set(KEY, this.share.toFixed(3))
    this.rest(); return true
  }
}
