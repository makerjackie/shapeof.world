import { haptic, markWorldContact } from '~/lib/app-bridge'
import { observeWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import { radius } from './cluster'
import { Caucus } from './court'
import type { Quorum } from './decision'
import { departure, LIFT } from './flight'
import { framing, GROUP_MM, oak, options } from './layout'
import {
  aim,
  clamp,
  dance,
  DEG,
  FAR,
  interpolatePose,
  mix,
  NEAR,
  pointToSite,
  SECOND,
  smooth,
  wrap,
  type Point,
  type Pose,
  type Shot,
  type Site,
} from './model'
import { nearSound } from './pass'
import { duration, forward, meeting, stage, type View } from './progress'
import { Projector } from './projector'
import { vector } from './route'
import type { SoundFrame } from './sound'
import { hollow, Walk } from './walk'

type Drag = Point & { id: number }
type Output = {
  manual?: () => boolean
  measured?: () => void
  publish: (view: View) => void
  listen: (sound: SoundFrame) => void
  fail: () => void
}

export class Orchard {
  private projector: Projector
  private observer: ResizeObserver
  private unwatch: () => void
  private abort = new AbortController()
  private calm = worldPrefersReducedMotion()
  private frame = framing(1, 1)
  private v: View
  private current: Pose
  private turn: { from: Pose; at: number } | null = null
  private movedAt = -Infinity
  private travel = 1
  private now = 0
  private elapsed = 0
  private last = 0
  private raf = 0
  private demo: { start: Site; t: number } | null = null
  private drag: Drag | null = null
  private resizeEntrance: { from: number; amount: number; moved: boolean } | null = null
  private hand = { x: -999, y: -999, press: 0, on: false }
  private focus = { x: 0, y: 0 }
  private pan = { x: 0, y: 0 }
  private walk: Walk
  private ownTrail = false
  private reveal = 0
  private direction = 0.67
  private guide = -1
  private vote: Caucus
  private nextVoteUpdate = 0
  private side = 0
  private steer = 0
  private seek: { t: number; from: number; to: number } | null = null
  private dirty = true
  private mark = 0

  constructor(
    private canvas: HTMLCanvasElement,
    view: View,
    private output: Output,
  ) {
    this.v = { ...view }
    this.current = aim(view.site)
    this.walk = new Walk(view.trail, view.revealed)
    this.ownTrail = !view.trail && !view.revealed
    this.reveal = Number(this.walk.reveal)
    this.direction = this.walk.angle
    this.vote = new Caucus(view.better, view.votes)
    this.side = view.better
    this.steer = view.steer
    this.projector = new Projector(canvas, this.calm, this.wake, this.failed)
    this.projector.prepare(view.shot)
    this.observer = new ResizeObserver(this.fit)
    this.observer.observe(canvas)
    this.fit()
    this.unwatch = observeWorldReducedMotion(() => {
      this.calm = worldPrefersReducedMotion()
      if (this.calm) {
        this.travel = 1
        if (this.demo) this.update(SECOND)
        if (this.guide >= 0) this.walk.complete()
        if (this.seek) this.v.time = this.seek.to
        this.guide = -1
        this.seek = this.demo = null
        this.pan = { x: 0, y: 0 }
        this.side = this.v.better
      }
      this.dirty = true
      this.wake()
    })
    const options = { signal: this.abort.signal }
    canvas.addEventListener('pointerdown', this.down, options)
    canvas.addEventListener('pointermove', this.move, options)
    canvas.addEventListener('pointerleave', this.up, options)
    canvas.addEventListener('pointerup', this.up, options)
    canvas.addEventListener('pointercancel', this.up, options)
    canvas.addEventListener('lostpointercapture', this.up, options)
    canvas.addEventListener('keydown', this.key, options)
    document.addEventListener(
      'visibilitychange',
      () => {
        this.last = 0
        this.wake()
      },
      options,
    )
  }
  private failed = () => {
    if (!this.abort.signal.aborted) this.output.fail()
  }
  private fit = () => {
    const w = this.canvas.clientWidth,
      h = this.canvas.clientHeight
    if (!w || !h) return
    this.frame = framing(w, h)
    this.projector.fit(this.frame)
    this.wake()
  }
  private publish() {
    const v = this.v
    if (v.shot === 'measure') {
      v.trail = this.walk.trail
      v.revealed = this.walk.reveal
    }
    if (v.shot === 'vote') {
      v.votes = this.vote.checkpoint()
      this.nextVoteUpdate = this.now + 0.12
    }
    v.shown = stage(v, this.reveal)
    this.output.publish({ ...v })
    this.mark = v.time
    this.dirty = false
  }
  enter(shot: Shot) {
    if (shot === 'flight') markWorldContact() // The lift recording starts on the first frame.
    const v = this.v
    if (!this.calm && !this.projector.pending && this.canvas.style.opacity) {
      this.draw()
      this.projector.hold(this.frame)
    }
    this.projector.prepare(shot)
    this.hand.on = false
    this.hand.press = 0
    this.drag = null
    this.resizeEntrance = null
    this.demo = null
    this.turn = null
    this.seek = null
    this.movedAt = -Infinity
    this.guide = -1
    this.steer = 0
    this.canvas.style.cursor = ''
    this.focus = { x: 0, y: 0 }
    this.v = { ...v, shot, shown: false, time: 0, steer: 0, trail: '', revealed: false, votes: '' }
    if (shot === 'measure') {
      this.walk = new Walk()
      this.ownTrail = true
      this.direction = this.walk.angle
      this.reveal = 0
    }
    if (shot === 'vote') {
      this.vote = new Caucus(v.better)
      this.side = v.better
    }
    this.elapsed = 0
    this.current = aim(this.v.site)
    this.travel = this.calm ? 1 : 0
    this.last = 0
    this.publish()
    this.wake()
  }
  show() {
    const { shot, site, need, time } = this.v
    if (shot === 'dance') {
      if (this.calm) this.update(SECOND)
      else {
        this.pivot()
        this.demo = { start: site, t: 0 }
      }
      this.v.shown = true
    } else if (shot === 'measure') {
      this.ownTrail = false
      if (this.calm || this.guide >= 0 || this.walk.reveal) {
        this.walk.complete()
        this.reveal = 1
      } else this.guide = 0
    } else if (shot === 'vote') this.swap()
    else {
      const to = forward(shot, need, this.seek?.to ?? time, this.calm)
      if (this.calm) this.advance(to)
      else this.seek = { t: 0, from: time, to }
    }
    this.dirty = true
    this.wake()
  }
  threshold(need: Quorum) {
    if (this.v.shot !== 'quorum') return
    this.v.need = need
    this.v.time = 0
    if (this.calm) this.advance(meeting(need, 0).reached)
    this.seek = null
    this.publish()
    this.wake()
  }
  // Fire once as we cross the cue, even when a button advances to a
  // still. Entering a shared link partway through does not replay it.
  private advance(time: number) {
    const { shot, need, time: before } = this.v
    this.v.time = time
    if (shot === 'quorum') {
      const { reached } = meeting(need, time)
      if (before < reached && time >= reached) haptic('tap', 0.82)
    }
    if (shot === 'flight' && before < LIFT && time >= LIFT) haptic('thud', 0.68)
  }
  private part(on: boolean) {
    if (on && !this.hand.on) haptic('tick', 0.52)
    this.hand.on = on
  }
  private pivot() {
    this.turn = { from: this.current, at: this.now }
    this.elapsed = 0
  }
  private update(site: Site) {
    if (this.elapsed > 0) this.pivot()
    this.v.site = site
    this.v.shown = true
    this.dirty = true
    this.movedAt = this.now
    this.wake()
  }
  private swap() {
    this.vote.swap()
    this.v.better = this.vote.better
    this.v.shown = true
    if (this.calm) {
      this.vote.advance(1, true)
      this.side = this.v.better
    }
    this.dirty = true
    this.wake()
  }
  private follow(x: number, y: number) {
    if (this.walk.reveal) return
    this.ownTrail &&= !!this.output.manual?.()
    this.walk.visit(x, y)
    if (this.ownTrail && this.walk.reveal) this.output.measured?.()
  }
  private step(x: number, y: number) {
    if (this.walk.reveal) return
    const area = hollow(this.frame, this.reveal, this.pan)
    this.follow(
      0.5 + (x - area.x + this.pan.x * 0.17) / area.width,
      0.5 + (y - area.y + this.pan.y * 0.17) / area.height,
    )
    this.movedAt = this.now
    this.dirty = true
    this.wake()
  }
  private where(e: PointerEvent) {
    const rect = this.canvas.getBoundingClientRect()
    const x = e.clientX - rect.left,
      y = e.clientY - rect.top
    const f = this.frame
    const tree = oak(f, this.v.site)
    let over = true
    if (this.v.shot === 'dance') {
      over = Math.abs(x - tree.x) < Math.max(26, tree.side * 0.58) && y > tree.y - tree.side && y < tree.y + 16
    } else if (this.v.shot === 'vote') {
      const { first, second, unit } = options(f)
      over = [first, second].some((p) => Math.hypot(x - p.x, y - p.y) < unit * 0.57)
    } else if (this.v.shot === 'measure') {
      const area = hollow(f, this.reveal, this.pan)
      over = !this.walk.reveal && Math.hypot((x - area.x) / area.width, (y - area.y) / area.height) < 0.479
    }
    return { x, y, tree, over }
  }
  private down = (e: PointerEvent) => {
    if (!e.isPrimary || e.button !== 0) return
    const shot = this.v.shot
    if (shot === 'cluster') {
      this.move(e)
      return
    }
    const { x, y, tree, over } = this.where(e)
    if (!over) return
    if (!['scout', 'dance', 'measure', 'vote'].includes(shot)) return
    e.preventDefault()
    this.canvas.setPointerCapture(e.pointerId)
    this.canvas.style.cursor = 'grabbing'
    this.drag = { id: e.pointerId, x, y }
    if (shot === 'dance') {
      this.drag.x -= tree.x
      this.drag.y -= tree.y
    }
    if (shot === 'vote') {
      // Either opening can be pulled. Preview both sizes while held, but
      // change the two values in the experiment only on release.
      this.resizeEntrance = { from: this.side, amount: 0, moved: false }
      this.side = mix(this.side, 1 - this.v.better, 0.084)
    }
    this.demo = null
    this.movedAt = this.now
    if (shot === 'dance') this.pivot()
    if (shot === 'measure') {
      this.guide = -1
      this.step(x, y)
    }
    if (shot === 'scout') this.move(e)
    this.wake()
  }
  private move = (e: PointerEvent) => {
    if (!e.isPrimary) return
    const { x, y, over } = this.where(e)
    const { cx, cy, minR, maxR, anchorX, anchorY, mm, width, height } = this.frame
    const held = this.drag?.id === e.pointerId
    if (!this.calm) {
      const span = Math.min(width, height)
      this.focus.x = (0.5 - x / width) * span * 0.033
      this.focus.y = (0.5 - y / height) * span * 0.018
    }
    switch (this.v.shot) {
      case 'cluster': {
        const f = (y - anchorY - this.pan.y) / (GROUP_MM * mm)
        this.part(f >= -0.06 && f <= 1.04 && Math.abs(x - anchorX - this.pan.x) < mm * (radius(f) + 18))
        if (this.hand.on) {
          this.hand.x = x
          this.hand.y = y
        }
        this.canvas.style.cursor = this.hand.on ? 'pointer' : ''
        break
      }
      case 'scout':
        if (held || e.pointerType === 'mouse') this.steer = clamp(2.4 * (x / width - 0.5), -1, 1)
        break
      case 'measure':
        if (held) this.step(x, y)
        else this.canvas.style.cursor = over ? 'grab' : ''
        break
      case 'dance':
        if (this.drag && held)
          this.update(pointToSite(x - this.drag.x - cx, cy - y + this.drag.y, minR, maxR, this.v.site.bearing))
        else this.canvas.style.cursor = over ? 'grab' : ''
        break
      case 'vote': {
        const grip = this.resizeEntrance
        if (this.drag && held && grip) {
          const { unit } = options(this.frame)
          const travel = Math.hypot(x - this.drag.x, y - this.drag.y)
          grip.moved ||= travel > 7
          grip.amount = clamp(travel / (unit * 0.52))
          this.side = mix(grip.from, 1 - this.v.better, smooth(grip.amount))
        } else this.canvas.style.cursor = over ? 'grab' : ''
        break
      }
    }
    this.wake()
  }
  private up = (e: PointerEvent) => {
    if (!e.isPrimary) return
    if (e.type === 'pointerleave' || e.pointerType === 'touch') {
      this.focus.x = 0
      this.focus.y = 0
      this.steer = 0
    }
    if (this.drag?.id === e.pointerId) {
      if (e.type === 'pointerleave' && this.canvas.hasPointerCapture(e.pointerId)) return
      if (this.resizeEntrance) {
        const { moved, amount } = this.resizeEntrance
        this.resizeEntrance = null
        if (e.type === 'pointerup' && (!moved || amount > 0.38)) this.swap()
        else if (this.calm) this.side = this.v.better
      }
      this.drag = null
      this.canvas.style.cursor = ''
      if (this.v.shot === 'dance' && this.elapsed === 0) this.pivot()
      this.dirty = true
    }
    if (this.v.shot === 'cluster' && e.pointerType === 'mouse' && e.type === 'pointerup') return
    this.hand.on = false
    this.wake()
  }

  private key = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    const v = this.v
    if (e.key === 'Enter') {
      if (v.shot === 'vote') this.swap()
      else if (v.shot === 'cluster') {
        const { anchorX, anchorY, mm } = this.frame
        this.hand.x = anchorX
        this.hand.y = anchorY + 155 * mm
        this.part(!this.hand.on)
      } else if (v.shot === 'measure' && !this.walk.reveal) this.show()
      else if (v.shot === 'scout' || v.shot === 'flight') this.enter(v.shot)
      else return
    } else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      const dx = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
      const dy = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0
      if (v.shot === 'dance') {
        this.demo = null
        this.update({ metres: clamp(v.site.metres - 50 * dy, NEAR, FAR), bearing: wrap(v.site.bearing + dx * 5 * DEG) })
      } else if (v.shot === 'measure') {
        this.guide = -1
        this.follow(this.walk.point.x + dx * 0.083, this.walk.point.y + dy * 0.056)
        this.movedAt = this.now
      } else if (v.shot === 'scout' && dx) this.steer = clamp(this.steer + dx * 0.36, -1, 1)
      else return
    } else return
    e.preventDefault()
    this.dirty = true
    this.wake()
  }
  private danceMotion(dt: number) {
    if (this.demo) {
      const { start } = this.demo,
        f = smooth((this.demo.t += dt / 1.2))
      this.update({
        metres: Math.round(mix(start.metres, SECOND.metres, f) / 10) * 10,
        bearing: mix(start.bearing, SECOND.bearing, f),
      })
      if (f >= 1) this.demo = null
    }
    const still = this.calm || !!this.demo || this.travel < 1 || (this.drag !== null && this.now - this.movedAt <= 0.46)
    if (!still) {
      if (this.elapsed === 0 && !this.turn) this.pivot()
      this.elapsed += dt
    }
    let target = still ? aim(this.v.site, this.calm) : dance(this.v.site, this.elapsed)
    if (this.turn && !this.calm) {
      const t = (this.now - this.turn.at) / 0.24
      if (t < 1) target = interpolatePose(this.turn.from, target, t)
      else this.turn = null
    }
    if (!still && target.waggle > 0.08 && (target.rocking > 0) !== (this.current.rocking > 0)) haptic('tick', 0.2)
    this.current = target
  }
  private updateWalk(dt: number) {
    if (this.guide >= 0 && !this.walk.reveal) {
      this.guide += dt
      this.walk.demonstrate(this.guide / 5.4)
      this.movedAt = this.now
      if (this.guide >= 5.4) this.walk.complete()
    }
    if (this.walk.reveal) {
      this.reveal = this.calm ? 1 : clamp(this.reveal + dt / 1.4)
      this.canvas.style.cursor = ''
      this.guide = -1
    }
    this.direction += wrap(this.walk.angle - this.direction) * (this.calm ? 1 : 1 - Math.exp(-dt * 22))
    if (this.walk.trail !== this.v.trail || this.walk.reveal !== this.v.revealed) this.dirty = true
  }

  private wake = () => {
    if (!this.raf && !document.hidden && !this.abort.signal.aborted && !this.projector.pending)
      this.raf = requestAnimationFrame(this.tick)
  }
  private tick = (stamp: number) => {
    this.raf = 0
    if (this.projector.pending || document.hidden) {
      this.last = 0
      return
    }
    // If the browser skips a refresh, resume where the eye left off.
    // A single update stays shorter than a half-swing of the abdomen.
    const dt = this.last ? clamp((stamp - this.last) / 1000, 0, 1 / 30) : 0
    this.last = stamp
    const v = this.v,
      end = duration(v.shot, v.need)
    if (!this.calm) {
      this.now += dt
      this.travel = clamp(this.travel + dt / 1.08)
      if (this.seek) {
        const { from, to } = this.seek
        const t = (this.seek.t += dt / 1.32)
        this.advance(t >= 1 ? to : mix(from, to, smooth(t)))
        if (t >= 1) this.seek = null
      } else if (end && this.travel > 0.46) this.advance(clamp(v.time + dt, 0, end))
      if (v.shot === 'vote') {
        this.vote.advance(dt)
        if (this.vote.changing && this.now >= this.nextVoteUpdate) this.dirty = true
        if (!this.resizeEntrance) this.side = mix(this.side, v.better, 1 - Math.exp(-dt * 6.64))
      }
      this.pan.x = mix(this.pan.x, this.focus.x, 1 - Math.exp(-dt * 7.54))
      this.pan.y = mix(this.pan.y, this.focus.y, 1 - Math.exp(-dt * 7.54))
    }
    if (v.shot === 'scout') {
      const next = mix(v.steer, this.steer, this.calm ? 1 : 1 - Math.exp(-dt * 5.38))
      if (this.calm && next !== v.steer) this.dirty = true
      v.steer = next
    }
    if (v.shot === 'dance') this.danceMotion(dt)
    if (v.shot === 'measure') this.updateWalk(dt)
    this.hand.press = mix(
      this.hand.press,
      Number(this.hand.on),
      this.calm ? 1 : 1 - Math.exp(-dt * (this.hand.on ? 20 : 7)),
    )
    if (v.shot === 'quorum' && meeting(v.need, v.time).count !== meeting(v.need, this.mark).count) this.dirty = true
    if (
      this.dirty ||
      stage(v, this.reveal) !== v.shown ||
      Math.abs(v.time - this.mark) >= 0.18 ||
      (v.time === end && v.time !== this.mark)
    )
      this.publish()
    this.draw()
    this.hear()
    const quiet =
      end &&
      v.time === end &&
      v.shot !== 'quorum' &&
      Math.hypot(this.pan.x - this.focus.x, this.pan.y - this.focus.y) < 0.03
    if (!this.calm && (!quiet || this.travel < 1)) this.wake()
  }
  private hear() {
    const { shot, time: t, need, steer } = this.v
    const v = shot === 'scout' ? vector(t, steer) : null
    const q = shot === 'quorum' ? meeting(need, t) : null
    const air = shot === 'flight' ? departure(t) : null
    const flyby = air && !this.calm ? nearSound(this.frame, t) : null
    const close = shot === 'dance' || shot === 'vote'
    this.output.listen({
      shot,
      time: t,
      speed: v?.speed ?? 0,
      wing: v?.wing ?? 0,
      turn: flyby?.turn ?? steer,
      sweep: flyby?.sweep ?? 0,
      warmth: q?.heat ?? 0,
      atSwarm: q?.home ?? (shot === 'cluster' || close ? 1 : 0),
      pulse: shot === 'dance' ? this.current.waggle : shot === 'vote' ? 0.16 : 0,
      walk: shot === 'measure' && this.now - this.movedAt < 0.16 && !this.calm ? 1 : 0,
      distance: close ? 0.21 : air ? 2.4 + air.sky * 2.9 + air.entrance * 8 : 2.4 - this.hand.press * 0.53,
    })
  }
  private draw() {
    const moving =
      !this.calm &&
      (this.v.shot === 'measure'
        ? this.now - this.movedAt < 0.133
        : !this.demo && (!this.drag || this.now - this.movedAt > 0.46) && this.travel >= 1)
    this.projector.draw({
      view: this.v,
      frame: this.frame,
      time: this.now,
      travel: this.travel,
      pose: this.current,
      elapsed: this.elapsed,
      calm: this.calm,
      moving,
      active: !!this.drag,
      hand: this.hand,
      pan: this.pan,
      walk: this.walk,
      direction: this.direction,
      reveal: this.reveal,
      vote: this.vote,
      better: this.side,
    })
  }
  snapshot() {
    if (this.projector.pending) return null
    this.draw()
    return this.canvas.toDataURL('image/jpeg', 0.91)
  }
  dispose() {
    this.abort.abort()
    this.unwatch()
    this.observer.disconnect()
    cancelAnimationFrame(this.raf)
    this.projector.dispose()
  }
}
