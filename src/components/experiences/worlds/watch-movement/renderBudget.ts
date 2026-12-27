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
    if (seconds > 1 / 24) {
      this.late++
      this.spent += Math.min(.18, seconds)
    } else {
      this.late = Math.max(0, this.late - 2)
      if (!this.late) this.spent = 0
    }
    return this.late >= 7 && this.spent >= .52
  }
}

/** The same upper bound for the mechanism, camera and withdrawal of the
 * teaching stop. A hidden tab discards its first interval on return. */
export const frameSeconds = (dt: number) => Math.min(dt, .2)
