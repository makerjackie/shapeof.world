import { readBoolean, readNumber, readOption } from '~/lib/share-state'
import { END, START } from './model'
import { clamp, HOME, lerp, smooth, type Chapter, type Pose } from './projection'

const circle = 2 * Math.PI
const wrap = (yaw: number) => yaw - circle * Math.round(yaw / circle)

export const atPass = (travel: number) => lerp(START, END, travel) >= 0
const sideView = (yaw: number) => Math.abs(Math.cos(yaw)) < .145

export function restore(values: Record<string, string>) {
  // The old equation gallery had unrelated camera and slide parameters.
  // Only the new itinerary carries "trip".
  const step = readOption(values, 'trip', ['court', 'walk', 'cross'] as const, 'court')
  const yaw = step === 'court' ? 0 : readNumber(values, 'az', 0, { min: -Math.PI, max: Math.PI })
  const travel = step === 'cross' ? readNumber(values, 'at', 0, { min: 0, max: 1 }) : 0
  return { step, yaw, travel, seen: step === 'walk' && (sideView(yaw) || readBoolean(values, 'seen', false)) }
}

export type Visit = ReturnType<typeof restore>
type Transition = { from: Pose; to: Pose; elapsed: number; duration: number }

export class Journey {
  pose: Pose
  private motion: Transition | null = null
  private step: Chapter
  private seen: boolean
  private grip: { x: number; y: number; yaw: number; travel: number } | null = null
  onChange?: (v: Visit) => void
  onFrame?: () => void

  constructor(v: Visit) {
    this.step = v.step
    this.seen = v.seen
    this.pose = { yaw: v.yaw, travel: v.travel, compare: +(v.step === 'walk'), centre: +(v.step === 'cross') }
  }

  private tell() {
    this.onChange?.({ step: this.step, seen: this.seen, travel: this.pose.travel, yaw: wrap(this.pose.yaw) })
  }

  private checkView(previous: Pose) {
    if (this.step === 'walk' && !this.seen) {
      // A quick swipe can go from one side to the other between two frames.
      const crossed = Math.cos(previous.yaw) * Math.cos(this.pose.yaw) <= 0
      if (sideView(this.pose.yaw) || crossed || Math.abs(previous.yaw - this.pose.yaw) >= Math.PI) {
        this.seen = true
        this.tell()
      }
    } else if (this.step === 'cross') {
      if (atPass(previous.travel) !== atPass(this.pose.travel)
        || (previous.travel >= .999) !== (this.pose.travel >= .999)) this.tell()
    }
  }

  private move(to: Pose, duration: number) {
    this.motion = { from: { ...this.pose }, to, duration, elapsed: 0 }
    this.onFrame?.()
  }

  enter(step: Chapter) {
    this.grip = null
    this.step = step
    this.seen = step === 'walk' && sideView(this.pose.yaw)
    const yaw = this.pose.yaw
    this.move({ ...HOME, yaw: step === 'court' ? yaw - wrap(yaw) : yaw,
      compare: +(step === 'walk'), centre: +(step === 'cross') }, 1.12)
    this.tell()
  }

  show() {
    this.grip = null
    if (this.step === 'walk') {
      const turn = this.pose.yaw
      const edge = (Math.floor(turn / Math.PI) + .5) * Math.PI
      this.move({ ...HOME, yaw: edge, compare: 1 }, 1.54)
    } else if (this.step === 'cross') {
      this.move({ ...HOME, yaw: this.pose.yaw, travel: 1, centre: 1 }, 1.6)
    }
    this.tell()
  }

  tick(dt: number) {
    const m = this.motion
    if (!m) return false
    m.elapsed = Math.min(m.duration, m.elapsed + dt)
    const f = smooth(0, m.duration, m.elapsed)
    const previous = { ...this.pose }
    for (const k of ['yaw','travel','compare','centre'] as const) this.pose[k] = lerp(m.from[k], m.to[k], f)
    this.checkView(previous)
    if (m.elapsed === m.duration) {
      this.motion = null
      this.pose = { ...m.to, yaw: wrap(m.to.yaw) }
      this.tell()
    }
    return true
  }

  get moving() { return !!this.motion }

  press(x: number, y: number) {
    this.grip = { x, y, yaw: this.pose.yaw, travel: this.pose.travel }
  }

  drag(x: number, y: number, width: number, height: number) {
    const at = this.grip
    if (!at) return
    const dx = x - at.x, dy = at.y - y
    if (Math.abs(dx) + Math.abs(dy) < 3 && this.step === 'court') return
    if (this.step === 'court') {
      this.enter(Math.abs(dx) > Math.abs(dy) ? 'walk' : 'cross')
      this.grip = at
    }
    if (this.step === 'walk') {
      this.orbit(at.yaw + dx / Math.min(width * .73, height * .92) * Math.PI)
    } else {
      this.push(at.travel + dy / Math.min(height * .53, 400))
      // Rebase on the clamped position so reversing at a stop responds at once.
      at.y = y
      at.travel = this.pose.travel
    }
  }

  release() {
    if (!this.grip) return
    this.grip = null
    this.tell()
  }

  private orbit(yaw: number) {
    const previous = { ...this.pose }
    this.pose.yaw = yaw
    // A hand can take over even if the two subjects are still moving apart.
    if (this.motion) {
      this.motion.from.yaw = this.motion.to.yaw = yaw
    }
    this.checkView(previous)
    this.onFrame?.()
  }

  push(travel: number) {
    const previous = { ...this.pose }
    this.pose.travel = clamp(travel)
    if (this.motion) this.motion.from.travel = this.motion.to.travel = this.pose.travel
    this.checkView(previous)
    this.onFrame?.()
  }

  nudge(delta: number) {
    if (this.step === 'court') this.enter('cross')
    if (this.step === 'walk') this.orbit(this.pose.yaw + delta * Math.PI)
    else this.push(this.pose.travel + delta)
    this.tell()
  }
}
