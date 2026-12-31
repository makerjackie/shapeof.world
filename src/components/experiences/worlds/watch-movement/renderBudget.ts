import { strain } from '~/lib/frame-pace'

/** Keep a reflective surface on a small GPU. Only suspend expensive passes
 * when the renderer repeatedly misses even 24 fps. Do not inspect a GPU
 * fingerprint, and do not switch quality back and forth in mid-repair. */
export class RenderBudget {
  private warm = 3
  private late = 0
  private spent = 0
  reset() {
    this.warm = 3
    this.late = this.spent = 0
  }
  over(seconds: number): boolean {
    if (!(seconds > 0 && seconds < 2)) { this.reset(); return false }
    if (this.warm) { this.warm--; return false }
    if (strain(seconds) > 1 / 24) {
      this.late++
      this.spent += Math.min(.18, seconds)
    } else {
      this.late = Math.max(0, this.late - 2)
      if (!this.late) this.spent = 0
    }
    return this.late >= 7 && this.spent >= .52
  }
}

/** On dense screens the lens and the metal finishes are fill limited. Leave
 * the first frames after a resize out of the measurement. Only step down
 * during motion: a change reallocates all the targets in the lens. */
export class MotionResolution {
  private frames = -8
  private elapsed = 0
  private last = -1
  private peak = 0
  private previousPeak = 0

  reset() {
    this.frames = -8
    this.last = -1
    this.elapsed = 0
    this.peak = this.previousPeak = 0
  }

  sample(seconds: number, dpr: number, now?: CSSNumberish | null) {
    if (dpr <= 1.5) return
    // Match the browser's frame timestamps even if a callback ran late.
    // Keep the movement itself on the unmodified simulation clock.
    if (typeof now === 'number') {
      if (this.last >= 0) seconds = (now - this.last) / 1000
      this.last = now
    }
    if (!(seconds > 0 && seconds < .25)) { this.reset(); return }
    seconds = strain(seconds)
    if (++this.frames <= 0) return
    this.peak = Math.max(this.peak, seconds)
    this.elapsed += Math.min(seconds, 1 / 30)
    if (this.frames < 30) return
    const mean = this.elapsed / this.frames
    // One missed refresh in every 30 still averages 58 fps. Look for a
    // miss in both windows. Above 60 fps only react to longer stalls.
    const recurring = Math.min(this.peak, this.previousPeak)
    this.previousPeak = this.peak
    this.peak = this.elapsed = this.frames = 0
    if (mean < 1 / 58 && recurring <= (mean > 1 / 60 ? .02 : .03)) return
    // Cost scales with pixel area. Leave a little room for compositing.
    this.reset()
    return Math.max(1.5, Math.floor(8 * dpr / Math.sqrt(64 * Math.max(mean, 1 / 60))) / 8)
  }
}

/** The same upper bound for the mechanism, camera and withdrawal of the
 * teaching stop. A hidden tab discards its first interval on return. */
export const frameSeconds = (dt: number) => Math.min(dt, .2)
