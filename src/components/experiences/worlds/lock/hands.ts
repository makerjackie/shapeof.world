import { worldPrefersReducedMotion } from '~/lib/world-motion'
import { binding, clearance, distinct, legal, MANAGER, opens, KEYS, SAMPLES } from './mechanisms'
import { clamp, ease, TRAVEL } from './model'
import { FILE_CONTACT, FILE_SECONDS, type Pose } from './pose'
import type { Bench } from './scene'
import { contacts, type Sound } from './sound'

type Move = (duration: number, update: (t: number) => void) => void
const slide = (a: number, b: number, t: number) => a + (b - a) * ease(t)

export function done(p: Pose) {
  switch (p.step) {
    case 'cut':
      return distinct(p.touched) === 5 && legal(p.cuts)
    case 'gap':
      return p.compared
    case 'spool':
      return p.spool === 1
    case 'master':
      return p.visited === 7
    case 'wafer':
      return p.swap === 1
    case 'wood':
      return p.history === 1
    default:
      return false
  }
}

export class Hands {
  constructor(
    private p: Pose,
    private sound: Sound,
    private move: Move,
  ) {}
  private touch(i: number, d: number) {
    const p = this.p
    if (i < 0 || d === p.cuts[i]) return false
    p.touched |= 1 << i
    p.cuts[i] = d
    p.tool = i
    p.stroke = 0
    return true
  }
  private stroke(t: number) {
    const p = this.p
    if (p.stroke < FILE_CONTACT && t >= FILE_CONTACT) this.sound.hit('file', p.tool)
    p.stroke = clamp(t)
    if (p.stroke === 1) p.tool = -1
  }
  adjust(i: number, d: number) {
    const before = this.p.tool === i ? Math.min(this.p.stroke, 0.41) : 0
    if (this.touch(i, clamp(Math.round(d), 0, 9))) {
      this.p.stroke = before
      this.move(FILE_SECONDS * (1 - before), t => this.stroke(before + (1 - before) * t))
    }
  }
  /** Once the camera has come to rest, take up the play in the plug.
   * A shared still already shows the contact, so it needs no lead-in. */
  takeUp(delay: number) {
    this.p.pressure = 0
    const duration = delay + 0.52
    this.move(duration, t => this.sweep(this.p.sample, t === 1 ? 1 : ease((t * duration - delay) / 0.52)))
  }
  sweep(t: number, pressure = 1) {
    const p = this.p
    const before = clearance(p.sample).first
    const held = p.pressure === 1
    p.sample = clamp(t)
    p.pressure = pressure
    const next = clearance(p.sample).first
    if (pressure === 1 && (before !== next || next !== clearance(0).first)) p.compared = true
    if (pressure === 1 && (!held || before !== next)) this.sound.hit('wall', next)
  }
  private press(t: number) {
    const p = this.p
    if (binding(p.spool).slack > 0 && binding(t).slack === 0) this.sound.hit('wall', 3)
    p.spool = clamp(t)
  }
  private exchange(t: number) {
    const p = this.p
    const next = clamp(t)
    const position = (f: number) => TRAVEL * clamp((Math.abs(f - 0.5) - 0.047) / 0.453)
    const from = position(p.swap),
      to = position(next)
    for (const { i } of contacts(from, to)) this.sound.play(false, i)
    if (worldPrefersReducedMotion() && Math.abs(p.swap - next) > 0.5) this.sound.play(false, 0)
    p.swap = next
  }
  private lift(t: number) {
    const p = this.p
    t = clamp(t)
    const wood = t >= 0.95 && p.history < 0.95
    if (wood) this.sound.hit('wood')
    if (t === 1 && p.history < 1) this.sound.hit('stop', 0, wood ? 0.107 : 0)
    p.history = t
  }
  private trial(door: number, t: number) {
    const p = this.p
    if (p.trial !== door) {
      p.trial = door
      p.door = door
      p.rejected = false
      p.swing = 0
      p.opened &= ~(1 << door)
    }
    if (p.swing < 0.452 && t >= 0.452) {
      const works = opens(door, KEYS[p.key])
      p.rejected = !works
      if (works) {
        p.opened |= 1 << door
        if (p.key === MANAGER) p.visited |= 1 << door
      }
      this.sound.play(works, 3)
    }
    p.swing = t
    if (t === 1) {
      p.trial = -1
      p.swing = 0
      p.carry = null
    }
  }
  test(door: number) {
    const p = this.p
    p.door = door
    p.trial = -1
    this.move(0.93, t => this.trial(door, t))
  }
  show() {
    const p = this.p
    switch (p.step) {
      case 'cut': {
        const from = p.cuts.slice()
        const goal = [6, 2, 7, 3, 6]
        const use = from.flatMap((d, i) => ((p.touched >> i) & 1 && legal(from) ? [] : [i]))
        if (!use.length) return
        // Choose a fresh valid depth at a touched position if a neighbour
        // was too deep. An automatic example always ends with a valid key.
        const final = from.map((d, i) => (use.includes(i) ? (goal[i] === d ? 4 : goal[i]) : d))
        let n = 0
        this.move(use.length * 0.44 + 0.13, t => {
          const time = t * (use.length + 0.3)
          while (n < use.length && time >= n) {
            const i = use[n]
            if (n && t < 1) this.stroke(1)
            this.touch(i, final[i])
            n++
          }
          if (n > 0) this.stroke(clamp((time - n + 1) / 0.97))
        })
        return
      }
      case 'gap': {
        const from = p.sample
        const to = from > 0.64 ? 0 : 1
        const count = Math.max(1, Math.round(Math.abs(to - from) * (SAMPLES.length - 1)))
        this.move(0.56 * count, t => {
          // Release between rows, then let the whole plug settle against
          // the next wall. Hand dragging holds the load continuously.
          const n = t * count
          const phase = n - Math.floor(n)
          const sample = from + ((to - from) * (Math.floor(n) + ease((phase - 0.16) / 0.52))) / count
          this.sweep(t === 1 ? to : sample, ease((Math.abs(phase - 0.42) - 0.055) / 0.277))
        })
        return
      }
      case 'spool': {
        const from = p.spool
        this.move(0.83, t => this.press(slide(from, from === 1 ? 0 : 1, t)))
        return
      }
      case 'master': {
        p.key = MANAGER
        p.carry = null
        const remaining = [0, 1, 2].filter(i => !((p.visited >> i) & 1))
        if (!remaining.length) remaining.push(0, 1, 2)
        let n = 0
        this.move(remaining.length * 0.856, t => {
          const now = t * remaining.length
          while (n < remaining.length && now >= n + 1) this.trial(remaining[n++], 1)
          if (n < remaining.length) this.trial(remaining[n], now - n)
        })
        return
      }
      case 'wafer': {
        const from = p.swap
        this.move(1.58, t => this.exchange(slide(from, from === 1 ? 0 : 1, t)))
        return
      }
      case 'wood': {
        const from = p.history
        this.move(2.14, t => this.lift(from + (from === 1 ? -1 : 1 - from) * t))
      }
    }
  }
  start(stage: Bench, x: number, y: number) {
    const p = this.p
    p.rejected = false
    if (p.step === 'master') {
      const i = stage.keyAt(x, y)
      if (i >= 0) p.key = i
      p.carry = null
      return { i, base: 0 }
    }
    if (p.step === 'cut') {
      const i = stage.nearest(x)
      p.pick = i
      return { i, base: p.cuts[i] }
    }
    return {
      i: 0,
      base: p.step === 'gap' ? p.sample : p.step === 'wafer' ? p.swap : p.step === 'wood' ? p.history : p.spool,
    }
  }
  drag(stage: Bench, i: number, base: number, x: number, y: number, dx: number, dy: number, touch: boolean) {
    const p = this.p
    const width = Math.min(stage.width * 0.65, 490)
    switch (p.step) {
      case 'cut':
        this.adjust(i, base + dy / Math.max(9, Math.min(stage.height * 0.018, 16)))
        break
      case 'gap':
        this.sweep(base + (base === 0 ? Math.abs(dx) : base === 1 ? -Math.abs(dx) : dx) / width)
        break
      case 'spool':
        this.press(base + dx / (width * 0.37))
        break
      case 'wafer':
        this.exchange(base + dx / (width * 0.62))
        break
      case 'wood':
        this.lift(base - dy / Math.min(stage.height * 0.35, 262))
        break
      case 'master':
        if (i < 0) break
        p.carry = stage.pickup(x, y - (touch ? Math.min(45, stage.height * 0.076) : 0))
        p.door = stage.doorAt(x, y, true)
    }
  }
  release(stage: Bench, i: number, x: number, y: number, tap: boolean, cancelled: boolean) {
    const p = this.p
    if (p.step === 'master') {
      const door = stage.doorAt(x, y)
      if (!cancelled && door >= 0 && (i >= 0 || tap)) this.test(door)
      else p.carry = null
    } else if (p.step === 'cut') {
      if (tap && i >= 0) this.adjust(i, p.cuts[i] < 9 ? p.cuts[i] + 1 : 0)
    } else if (tap) this.show()
  }
  key(key: string, focus: number, action: boolean) {
    const p = this.p
    const horizontal = key === 'ArrowLeft' || key === 'ArrowRight'
    const dir = key === 'ArrowRight' || key === 'ArrowUp' ? 1 : -1
    if (p.step === 'master') {
      p.rejected = false
      if (action) this.test(p.door)
      else if (horizontal) p.door = (p.door + dir + 3) % 3
      else p.key = (p.key - dir + 4) % 4
      p.pick = p.door
    } else if (p.step === 'cut') {
      if (horizontal) focus = clamp(focus + dir, 0, 4)
      else if (action) this.show()
      else this.adjust(focus, p.cuts[focus] - dir)
      p.pick = focus
    } else if (action) this.show()
    else if (p.step === 'gap') this.sweep(p.sample + dir * 0.25)
    else if (p.step === 'spool') this.press(p.spool + dir * 0.25)
    else if (p.step === 'wood') this.lift((Math.round(p.history * 10) + dir) / 10)
    else if (p.step === 'wafer') this.exchange((Math.round(p.swap * 10) + dir) / 10)
    return focus
  }
}
