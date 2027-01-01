import { Collector } from '~/components/cabinet/collect'
import { worldPrefersReducedMotion } from '~/lib/world-motion'
import { aligned, canTurn, clamp, ease, GOAL, PITCH, REST, STATIONS, STEP, supported, TRAVEL } from './model'
import type { Bench } from './scene'
import {
  CHAPTERS,
  START,
  TRACK_SECONDS,
  poseFrom,
  resolveStudy,
  original,
  stopAngle,
  publish,
  type Chapter,
  type Pose,
} from './pose'
import { done, Hands } from './hands'
import { distinct, legal, clearance } from './mechanisms'
export type { Chapter } from './pose'
import { contacts, Sound } from './sound'

type Motion = { age: number; seconds: number; update: (t: number) => void }
type Drag = {
  id: number
  x: number
  y: number
  travel: number
  angle: number
  h: number
  i: number
  sx: number
  sy: number
  moved: boolean
}
const mix = (a: number, b: number, t: number) => (t <= 0 ? a : t >= 1 ? b : a + (b - a) * ease(t))

export class Workshop {
  chapter: Chapter
  readonly pose: Pose
  sound = new Sound()
  change = () => {}
  // Never infer an individual action from an incoming pose or the demo.
  private byHand = new Set<number>()
  private collector = new Collector()
  private demo = false
  private queued = false
  private stopped = false
  private time = 0
  private frame = 0
  private motion?: Motion
  private camera?: Motion
  private drag?: Drag
  private hand = new Map<number, { x: number; y: number }>()
  private pinch = 0
  private focused = 0
  private stage?: Bench
  private words = ''
  private fresh: boolean

  private studies: Hands
  constructor(pose: Pose, fresh: boolean) {
    this.fresh = fresh
    this.pose = pose
    this.chapter = this.pose.step
    this.stopped = this.pose.block > 0
    this.studies = new Hands(this.pose, this.sound, (seconds, update) => this.move(seconds, update))
    resolveStudy(this.pose)
  }
  private get limit() {
    return stopAngle(this.chapter)
  }
  // When switching chapters, clear the key or return the plug before
  // accepting the next gesture so a pin can never cross a moving tooth.
  private get ready() {
    const { angle, travel, heights } = this.pose
    if (!original(this.chapter)) return true
    if (this.chapter === 'line') return travel === 0
    if (angle > 0) return this.chapter === 'turn' && travel === TRAVEL
    return travel > 0 || heights.every(y => y === REST)
  }
  get status() {
    const p = this.pose,
      seated = p.travel === TRAVEL,
      open = p.angle >= this.limit - 0.001
    const count = p.heights.filter((y, i) => aligned(i, y)).length
    return {
      chapter: this.chapter,
      seated,
      open,
      count,
      blocked: this.stopped,
      shown: original(this.chapter)
        ? this.demo || (!this.motion && (this.chapter === 'inside' ? seated : open))
        : this.demo || done(p),
      touched: distinct(p.touched),
      valid: legal(p.cuts),
      compared: p.compared,
      first: this.chapter === 'gap' ? clearance(p.sample).first : -1,
      caught: p.spool === 1,
      selected: p.key,
      visited: p.visited,
      opened: p.opened,
      house: p.door,
      rejected: p.rejected,
      swapped: p.swap === 1,
      pointing: p.pick >= 0,
      past: p.history >= 1,
      lifted: p.history >= 0.62,
    }
  }
  get share() {
    return publish(this.pose)
  }
  private tell(force = false) {
    const stamp = JSON.stringify(this.status)
    if (force || stamp !== this.words) {
      this.words = stamp
      this.change()
    }
  }
  capture = () => this.stage?.capture(this.pose) ?? null

  /** Draw only while something changes. Pause the clock between frames on a hidden page. */
  private request = () => {
    if (!this.stage || this.frame || document.hidden) return
    this.frame = requestAnimationFrame(this.tick)
  }
  private tick = (now: number) => {
    this.frame = 0
    // Keep wall time through slow refreshes. For longer stalls bound the
    // jump below the 181 ms between two consecutive pin lifts. The clock
    // resets on visibility changes, so a hidden page never fast-forwards.
    const dt = this.time ? clamp((now - this.time) / 1000, 0, 0.16) : 1 / 60
    this.time = now
    const p = this.pose
    for (const type of ['motion', 'camera'] as const) {
      const task = this[type]
      if (!task) continue
      task.age += dt
      const t = worldPrefersReducedMotion() ? 1 : clamp(task.age / task.seconds)
      task.update(t)
      if (t === 1) this[type] = undefined
    }
    if (this.queued && this.ready) this.show()
    resolveStudy(p)
    this.stage?.draw(p, !!(this.motion || this.camera || this.drag))
    this.tell(!this.motion && !this.camera && !this.drag)
    if (this.motion || this.camera) this.request()
    else this.time = 0
  }
  private move(seconds: number, update: Motion['update']) {
    if (worldPrefersReducedMotion()) {
      this.motion = undefined
      update(1)
    } else this.motion = { seconds, age: 0, update }
    this.request()
  }
  private pins(heights: number[], sound = false) {
    const p = this.pose
    heights.forEach((y, i) => {
      const hit = aligned(i, y)
      if (hit && sound && !p.on[i]) this.sound.play(false, i)
      p.on[i] = Number(hit)
    })
    p.heights = heights
  }
  private insert(travel: number, audible = true) {
    const p = this.pose
    if (p.angle > 0) return
    const to = clamp(travel, 0, TRAVEL)
    if (audible) for (const { i } of contacts(p.travel, to)) this.sound.play(false, i)
    p.travel = to
    this.pins(supported(to))
  }
  private twist(angle: number, byVisitor = this.collector.manual) {
    const p = this.pose
    if (!canTurn(p.heights) || (this.chapter === 'turn' && p.travel < TRAVEL)) return
    const value = clamp(angle, 0, this.limit)
    if (!this.demo && value === 0) this.stopped = false
    if (value > 0 && p.angle === 0) this.pins([...GOAL])
    if (value === this.limit && p.angle < this.limit) {
      this.sound.hit('latch')
      if (byVisitor && this.chapter === 'line' && !this.demo && this.byHand.size === GOAL.length) {
        this.byHand.clear()
        const bench = this.stage
        void this.collector.give({
          id: 'lock',
          onKey: () => {
            if (!bench || this.stage !== bench || this.chapter !== 'line') return false
            bench.keepKey()
            return true
          },
        })
      }
      if (!worldPrefersReducedMotion()) this.stage?.impact()
    }
    p.angle = value
  }
  private neutral() {
    this.motion = undefined
    this.demo = false
    this.queued = false
    this.drag = undefined
    this.stopped = false
    this.pose.pick = -1
    this.pose.block = 0
    this.pose.stroke = 1
    this.pose.tool = -1
    this.pose.carry = null
    this.pose.trial = -1
    this.pose.swing = 0
  }

  go = (step: Chapter) => {
    this.byHand.clear()
    const p = this.pose,
      old = this.chapter,
      previous = { ...p }
    this.neutral()
    this.sound.stop()
    this.chapter = step
    this.focused = 0
    this.hand.clear()
    if (!original(old) || !original(step)) {
      const swap = old !== step
      const next = poseFrom({}, step)
      if ((step === 'wafer' || step === 'master') && (old === 'master' || old === 'wafer') && swap) {
        next.door = previous.door
        next.visited = previous.visited
        next.opened = previous.opened
      }
      Object.assign(p, next)
      p.enter = swap ? 0 : 1
      resolveStudy(p)
      this.camera = swap
        ? {
            seconds: TRACK_SECONDS,
            age: 0,
            update: t => {
              p.enter = ease(t)
            },
          }
        : undefined
      if (step === 'gap') this.studies.takeUp(swap ? TRACK_SECONDS : 0)
      this.tell(true)
      this.request()
      return
    }
    p.step = step
    p.enter = 1
    const view = CHAPTERS.indexOf(step)
    this.camera = {
      seconds: 1.22,
      age: 0,
      update: t => {
        p.view = mix(previous.view, view, t)
        p.slice = mix(previous.slice, clamp(view), (t - 0.14) / 0.74)
        p.zoom = mix(previous.zoom, 1, t)
      },
    }
    // Always undo the turn before the key begins to slide. The pins move with
    // the edge of the very same key during withdrawal and re-entry.
    const head = previous.angle > 0 ? 0.46 : 0,
      before = previous.travel
    const start = step === 'inside' && old === 'turn' && before === TRAVEL ? 1.08 : head
    const manual = before === 0 && previous.heights.some(h => h !== REST)
    const duration = start + (manual ? 0.62 : 1.01)
    this.move(duration, t => {
      const now = t * duration
      p.angle = head ? mix(previous.angle, 0, now / head) : 0
      if (now < head) return
      const progress = t === 1 ? 1 : clamp((now - start) / (duration - start))
      if (manual) {
        this.pins(previous.heights.map(y => mix(y, REST, progress / 0.65)))
        // The short lead-in stays outside the first pin.
        p.travel = step === 'turn' ? START * ease((progress - 0.65) / 0.35) : 0
      } else this.insert(mix(before, step === 'turn' ? START : 0, progress))
    })
    this.tell(true)
  }
  /** The step bar will operate the same mechanism if the visitor opts to watch. */
  show = () => {
    this.byHand.clear()
    if (!original(this.chapter)) {
      this.neutral()
      this.demo = !done(this.pose)
      this.studies.show()
      this.tell(true)
      return
    }
    if (!this.ready) {
      this.queued = true
      return
    }
    this.neutral()
    const p = this.pose,
      a = p.angle,
      from = p.travel
    this.demo = true
    if (this.chapter === 'line') {
      const heights = p.heights.slice()
      const toLift = heights.flatMap((h, i) => (aligned(i, h) ? [] : [i]))
      const lift = toLift.length ? toLift.length * 0.181 + 0.17 : 0
      const duration = lift + (lift ? 0.57 : 0) + 0.83
      this.move(duration, t => {
        const now = duration * t
        if (lift) {
          const raised = heights.slice()
          for (const [j, i] of toLift.entries()) raised[i] = mix(heights[i], GOAL[i], (now - 0.181 * j) / 0.337)
          this.pins(raised, true)
        }
        this.twist(mix(a, this.limit, t === 1 ? 1 : (now - duration + 0.83) / 0.83))
      })
    } else {
      const slide = from === TRAVEL ? 0 : 1.03
      const duration = slide + (this.chapter === 'turn' ? 0.74 : 0)
      this.move(duration || 0.01, t => {
        const now = t * duration
        if (slide) this.insert(mix(from, TRAVEL, now / slide))
        if (this.chapter === 'turn') this.twist(mix(a, this.limit, t === 1 ? 1 : (now - slide - 0.08) / 0.66))
      })
    }
    this.tell(true)
  }
  private pull() {
    this.neutral()
    const { angle, travel } = this.pose,
      delay = angle ? 0.46 : 0
    this.move(1 + delay, t => {
      const now = t * (1 + delay)
      this.pose.angle = delay ? mix(angle, 0, now / delay) : 0
      if (now >= delay) this.insert(mix(travel, 0, now - delay))
    })
  }
  tryTurn = () => {
    if (!this.ready) return
    this.neutral()
    const p = this.pose
    if (!canTurn(p.heights)) {
      this.stopped = true
      this.move(0.83, t => {
        p.block = 0.35 * t + Math.sin(Math.PI * t) * 0.78
      })
    } else {
      const from = p.angle,
        to = from > this.limit * 0.95 ? 0 : this.limit
      const byVisitor = this.collector.manual
      this.move(0.83, t => this.twist(mix(from, to, t), byVisitor))
    }
    this.tell(true)
  }
  private lift(i: number, y: number, byVisitor = this.collector.manual) {
    const p = this.pose
    if (p.angle !== 0) return
    const old = p.on[i]
    p.heights[i] = Math.abs(y - GOAL[i]) < STEP * 0.71 ? GOAL[i] : clamp(y, REST, GOAL[i] + STEP * 2)
    p.on[i] = Number(aligned(i, p.heights[i]))
    if (!p.on[i]) this.byHand.delete(i)
    if (!old && p.on[i]) {
      if (byVisitor) this.byHand.add(i)
      this.sound.play(false, i)
    }
  }
  private tapPin(i: number) {
    const p = this.pose,
      from = p.heights[i],
      to = p.on[i] ? REST : GOAL[i]
    const byVisitor = this.collector.manual
    this.move(0.31, t => this.lift(i, mix(from, to, t), byVisitor))
  }
  private distance() {
    const [a, b] = [...this.hand.values()]
    return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y))
  }
  private down = (e: PointerEvent) => {
    if (e.button !== 0 || !this.stage || !this.ready) return
    const canvas = e.currentTarget as HTMLCanvasElement
    canvas.setPointerCapture(e.pointerId)
    this.hand.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (this.hand.size > 1) {
      this.drag = undefined
      this.pose.carry = null
      this.pose.pick = -1
      this.request()
      this.pinch = this.distance() / this.pose.zoom
      return
    }
    const x = e.clientX - canvas.getBoundingClientRect().left,
      p = this.pose
    const study = !original(this.chapter)
      ? this.studies.start(this.stage, x, e.clientY - canvas.getBoundingClientRect().top)
      : null
    const i = study?.i ?? (this.chapter === 'line' ? this.stage.nearest(x) : -1)
    if (this.chapter === 'cut' && i < 0) return
    if (this.chapter === 'line' && i < 0 && p.angle === 0) return
    this.neutral()
    if (p.step === 'gap' && p.pressure < 1) this.studies.sweep(p.sample)
    if (this.chapter === 'line' || this.chapter === 'cut') {
      p.pick = i
      this.focused = Math.max(0, i)
    }
    const stroke = this.stage.stroke
    this.drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      travel: p.travel,
      angle: p.angle,
      h: study?.base ?? p.heights[i],
      i,
      sx: stroke.x,
      sy: stroke.y,
      moved: false,
    }
    this.request()
  }
  private pointer = (e: PointerEvent) => {
    if (!this.stage) return
    const d = this.drag,
      p = this.pose
    if (this.hand.has(e.pointerId)) this.hand.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (this.hand.size > 1) {
      p.zoom = clamp(this.distance() / this.pinch, 1, 2.5)
      this.request()
      return
    }
    if (!d || d.id !== e.pointerId) {
      if ((this.chapter === 'line' || this.chapter === 'cut') && e.pointerType === 'mouse' && !p.angle) {
        const i = this.stage.nearest(e.clientX - (e.currentTarget as HTMLCanvasElement).getBoundingClientRect().left)
        if (i !== p.pick) {
          p.pick = i
          this.request()
        }
      }
      return
    }
    const dx = e.clientX - d.x,
      dy = e.clientY - d.y
    if (!d.moved && Math.hypot(dx, dy) < 3) return
    d.moved = true
    if (!original(this.chapter)) {
      const rect = (e.currentTarget as HTMLCanvasElement).getBoundingClientRect()
      this.studies.drag(
        this.stage,
        d.i,
        d.h,
        e.clientX - rect.left,
        e.clientY - rect.top,
        dx,
        dy,
        e.pointerType === 'touch',
      )
    } else if (this.chapter === 'line') {
      const spacing = this.stage.points[1].x - this.stage.points[0].x
      if (d.angle > 0) this.twist(d.angle + dy * 0.018)
      else if (d.i >= 0) {
        const target = d.h - dy / Math.max(13, spacing / PITCH)
        // Catch the joint when a finger sweeps past it. Regripping lets
        // the visitor deliberately go one step too far in either direction.
        this.lift(d.i, d.h < GOAL[d.i] ? Math.min(target, GOAL[d.i]) : target)
      }
    } else if (this.chapter === 'turn' && (d.angle > 0 || (d.travel === TRAVEL && Math.abs(dy) > Math.abs(dx)))) {
      this.twist(d.angle + ((dy + dx * 0.32) * this.limit) / (this.stage.tall ? 86 : 132))
    } else {
      const k = (dx * d.sx + dy * d.sy) / (d.sx * d.sx + d.sy * d.sy)
      const to = d.travel + k * TRAVEL
      this.insert(to > TRAVEL - 0.18 ? TRAVEL : to)
      if (p.travel === TRAVEL && d.travel !== TRAVEL) {
        d.x = e.clientX
        d.y = e.clientY
        d.travel = TRAVEL
      }
    }
    this.request()
  }
  private up = (e: PointerEvent) => {
    this.hand.delete(e.pointerId)
    const d = this.drag,
      p = this.pose
    if (!d || d.id !== e.pointerId) return
    this.drag = undefined
    p.pick = -1
    if (!original(this.chapter) && this.stage) {
      const rect = (e.currentTarget as HTMLCanvasElement).getBoundingClientRect()
      this.studies.release(
        this.stage,
        d.i,
        e.clientX - rect.left,
        e.clientY - rect.top,
        !d.moved && e.type === 'pointerup',
        e.type === 'pointercancel',
      )
    } else if (!d.moved && e.type === 'pointerup') {
      if (this.chapter === 'line') {
        if (p.angle > 0.001) this.tryTurn()
        else if (d.i >= 0) this.tapPin(d.i)
      } else if (p.angle > this.limit * 0.95 || (this.chapter === 'inside' && p.travel === TRAVEL)) this.pull()
      else this.show()
    } else if (p.angle > 0 && p.angle < this.limit) {
      const a = p.angle
      const byVisitor = this.collector.manual
      this.move(0.25, t => this.twist(mix(a, a > this.limit * 0.45 ? this.limit : 0, t), byVisitor))
    }
    this.request()
  }
  private leave = () => {
    if (!this.drag && this.pose.pick >= 0) {
      this.pose.pick = -1
      this.request()
    }
  }
  private wheel = (e: WheelEvent) => {
    e.preventDefault()
    this.pose.zoom = clamp(this.pose.zoom * Math.exp(-e.deltaY * 0.0012), 1, 2.5)
    this.request()
  }
  private keyboard = (e: KeyboardEvent) => {
    if (e.metaKey || e.altKey || e.ctrlKey) return
    const up = e.key === 'ArrowUp',
      down = e.key === 'ArrowDown',
      action = e.key === 'Enter' || e.key === ' '
    if (
      !up &&
      !down &&
      !action &&
      !((this.chapter === 'line' || !original(this.chapter)) && ['ArrowLeft', 'ArrowRight'].includes(e.key))
    )
      return
    e.preventDefault()
    if (!this.ready || (e.repeat && action)) return
    this.neutral()
    const p = this.pose
    if (!original(this.chapter)) {
      this.focused = this.studies.key(e.key, this.focused, action)
    } else if (this.chapter === 'line') {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft')
        this.focused = clamp(this.focused + (e.key === 'ArrowRight' ? 1 : -1), 0, STATIONS.length - 1)
      p.pick = this.focused
      if (action) this.tryTurn()
      else if (up || down) {
        this.lift(this.focused, p.heights[this.focused] + (up ? STEP : -STEP))
      }
    } else if (action) {
      if (p.angle > this.limit * 0.95 || (this.chapter === 'inside' && p.travel === TRAVEL)) this.pull()
      else this.show()
    } else if (p.angle > 0) this.pull()
    else this.insert(p.travel + (up ? 1 : -1))
    this.request()
  }
  private visible = () => {
    this.time = 0
    if (document.hidden) {
      this.sound.stop()
      return
    }
    this.request()
  }
  mount(canvas: HTMLCanvasElement, stage: Bench) {
    const endCollection = this.collector.listen()
    this.stage = stage
    const resize = () => {
      if (!canvas.clientWidth || !canvas.clientHeight) return
      stage.resize(canvas.clientWidth, canvas.clientHeight)
      this.request()
    }
    resize()
    const size = new ResizeObserver(resize)
    size.observe(canvas)
    let posterFrame = 0
    if (this.fresh && !this.camera && !this.motion && !worldPrefersReducedMotion()) {
      this.insert(0, false)
      this.move(1.21, t => this.insert(START * ease(t), false))
    }
    // The shell confirms two readable frames. Shared and reduced-motion
    // positions can be still after just one. Re-present the cached image
    // only until the poster starts fading. Moving frames present themselves.
    const poster = canvas.closest('.experience-stage')?.querySelector<HTMLElement>('.canvas-loading--poster')
    const confirmPicture = () => {
      if (!poster?.isConnected || poster.dataset.phase !== 'hold') return
      if (!this.frame && stage.width) stage.present()
      posterFrame = requestAnimationFrame(confirmPicture)
    }
    if (poster)
      posterFrame = requestAnimationFrame(() => {
        posterFrame = requestAnimationFrame(confirmPicture)
      })
    const controller = new AbortController()
    const opts = { signal: controller.signal }
    canvas.addEventListener('pointerdown', this.down, opts)
    canvas.addEventListener('pointermove', this.pointer, opts)
    canvas.addEventListener('pointerup', this.up, opts)
    canvas.addEventListener('pointercancel', this.up, opts)
    canvas.addEventListener('pointerleave', this.leave, opts)
    canvas.addEventListener('keydown', this.keyboard, opts)
    canvas.addEventListener('blur', this.leave, opts)
    canvas.addEventListener('wheel', this.wheel, { ...opts, passive: false })
    window.addEventListener('pointerdown', this.sound.wake, { ...opts, capture: true })
    window.addEventListener('keydown', this.sound.wake, { ...opts, capture: true })
    document.addEventListener('visibilitychange', this.visible, opts)
    return () => {
      endCollection()
      controller.abort()
      size.disconnect()
      cancelAnimationFrame(this.frame)
      cancelAnimationFrame(posterFrame)
      this.stage = undefined
      this.frame = 0
      stage.dispose()
      this.sound.close()
    }
  }
}
