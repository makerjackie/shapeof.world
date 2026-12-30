import { readBoolean, readNumber, readOption, readPattern, type ShareState } from '~/lib/share-state'
import { hand, imageOf, inHand, resting, Shot, shotPattern, type Cast, type Cue, type Toss } from './balls'
import { mix, type V } from './geometry'
import { END, START } from './model'
import { clamp, frame, HOME, lerp, limits, smooth, type Chapter, type Pose } from './projection'

const circle = 2 * Math.PI
const wrap = (yaw: number) => yaw - circle * Math.round(yaw / circle)
const towards = (from: number, target: number) => from + wrap(target - from)
const windowSeat = -2.76
const sideView = (yaw: number) => Math.abs(Math.cos(yaw)) < .145
export const atPass = (travel: number) => lerp(START, END, travel) >= 0
export const shaping = (step: Chapter) => step === 'size' || step === 'length' || step === 'edge'
export const chapters = ['court','walk','throw','cross','back','size','length','edge','close'] as const
// After the last drop, give the explanation five seconds alone. The text
// stays on screen when the controls come back, until the visitor moves on.
export const blackout = 1.38, equation = 3.54, finished = equation + 5
const shapeFields = { size: 'wormholeSize', throat: 'wormholeThroat', edge: 'wormholeEdge' } as const

function setup(step: Chapter, yaw: number): Pose {
  const shape = step === 'size' || step === 'length'
  return { ...HOME, yaw, throat: step === 'edge' ? 2.3 : HOME.throat, compare: +(step === 'walk'), pitch: +(step === 'throw'),
    centre: +(step === 'cross' || step === 'back' || shape), turn: +shape,
    travel: +(step === 'back' || shape), open: step === 'close' ? .954 : 1 }
}

export function restore(values: Record<string, string>) {
  // Only this world's namespaced fields describe a visit to the courtyard.
  const step = readOption(values, 'wormhole', chapters, 'court')
  const shape = shaping(step)
  const pose = setup(step, step === 'court' ? 0 :
    readNumber(values, 'wormholeAz', (shape && step !== 'edge') || step === 'back' ? windowSeat : 0, { min: -Math.PI, max: Math.PI }))
  if (step === 'cross') pose.travel = readNumber(values, 'wormholeAt', 0, { min: 0, max: 1 })
  if (step === 'back') pose.turn = readNumber(values, 'wormholeTurn', 0, { min: -1, max: 1 })
  if (shape) for (const key of ['size','throat','edge'] as const) {
    const [min,max] = limits[key]
    pose[key] = readNumber(values, shapeFields[key], pose[key], { min,max })
  }
  const end = step === 'close' ? readNumber(values, 'wormholeEnd', 0, { min: 0, max: finished }) : 0
  if (end > 0) pose.open = 1 - smooth(0,blackout,end)
  const seen = (step === 'walk' && sideView(pose.yaw)) || (step !== 'court' && readBoolean(values, 'wormholeSeen', false))
  const shots: string[] = []
  if (step !== 'court' && step !== 'walk') for (let i=0; i<4; i++) {
    const shot = readPattern(values, 'wormholeBall' + i, shotPattern, '')
    if (shot) shots.push(shot)
  }
  return { ...pose, step, end, holding: false, seen, shots, userBearing: step !== 'court' && readBoolean(values, 'wormholeHand', false) }
}

export type Visit = ReturnType<typeof restore>
type Transition = { from: Pose; to: Pose; elapsed: number; duration: number; next?: Pose }
type Contact = {
  x: number; y: number; px: number; py: number; yaw: number; travel: number
  turn: number; size: number; edge: number; throat: number; radius: number
  grab: boolean; throwing: boolean; moved: boolean
}

export class Journey {
  pose: Pose
  private motion: Transition | null = null
  private step: Chapter
  private seen: boolean
  private grip: Contact | null = null
  private width = 1440
  private height = 900
  private pinch?: { size: number; span: number }
  private hand?: V
  private lifted = 0
  private pending?: Toss
  private shots: Shot[]
  private demonstration = 0
  private released = false
  private demoAfterMove = false
  private holding = false
  private userBearing = false
  end: number
  onChange?: (v: Visit) => void
  onFrame?: () => void
  onCue?: Cue

  constructor(v: Visit) {
    const { step, seen, shots, end, holding, userBearing, ...pose } = v
    this.step = step
    this.userBearing = userBearing
    this.holding = holding
    this.seen = seen
    this.pose = pose
    this.end = end
    this.shots = shots.map(Shot.read).filter((s): s is Shot => !!s)
  }

  resize(width: number, height: number) {
    this.width = width
    this.height = height
  }

  get latest() { return this.shots.at(-1) }
  get moving() { return !!this.motion || !!this.pending || (!!this.hand && this.lifted < 1) || this.demonstration > 0 || (this.end > 0 && this.end < finished)
    || this.shots.some(s => s.moving) }
  get silent() { return this.end >= finished }
  get shown() {
    if (this.step === 'cross') return this.pose.travel >= .999
    if (this.step === 'back') return Math.abs(this.pose.turn) >= .999
    if (this.step === 'close') return this.silent
    if (this.step === 'throw') return !!this.latest
    return this.seen
  }

  share(): ShareState {
    const { step, pose: p } = this
    if (step === 'court') return {}
    const state: ShareState = { wormhole: step, wormholeAz: wrap(p.yaw) }
    if (this.seen) state.wormholeSeen = true
    if (this.userBearing) state.wormholeHand = true
    if (step === 'cross') state.wormholeAt = p.travel
    if (step === 'back') state.wormholeTurn = p.turn
    if (shaping(step)) {
      state[shapeFields.size] = p.size
      state[shapeFields.throat] = p.throat
      state[shapeFields.edge] = p.edge
    }
    if (this.end > 0) state.wormholeEnd = this.end
    this.shots.forEach((s,i) => { state['wormholeBall' + i] = s.encode() })
    return state
  }

  private tell() {
    this.onChange?.({ ...this.pose, step: this.step, seen: this.seen, end: this.end, holding: this.holding,
      yaw: wrap(this.pose.yaw), userBearing: this.userBearing, shots: this.shots.map(s => s.encode()) })
  }

  private checkView(previous: Pose) {
    if (this.step === 'walk' && !this.seen) {
      // A quick swipe can go from one side to the other between frames.
      const crossed = Math.cos(previous.yaw) * Math.cos(this.pose.yaw) <= 0
      if (sideView(this.pose.yaw) || crossed || Math.abs(previous.yaw - this.pose.yaw) >= Math.PI) {
        this.seen = true
        this.tell()
      }
    } else if (this.step === 'cross') {
      const crossed = atPass(previous.travel) !== atPass(this.pose.travel)
      if (crossed) this.onCue?.('cross', .64, 0)
      if (crossed || (previous.travel >= .999) !== (this.pose.travel >= .999)) this.tell()
    }
  }

  private move(to: Pose, duration: number, next?: Pose) {
    this.motion = { from: { ...this.pose }, to, duration, elapsed: 0, next }
    this.onFrame?.()
  }

  enter(step: Chapter) {
    this.grip = null
    this.hand = this.pinch = this.pending = undefined
    this.lifted = 0
    this.demonstration = this.end = 0
    this.released = this.demoAfterMove = false
    this.holding = false
    const old = this.step
    if (step === 'court') this.userBearing = false
    this.step = step
    if (step === 'court' || step === 'walk' || step === 'throw' && old !== 'throw') this.shots = []
    this.seen = step === 'walk' && sideView(this.pose.yaw)
    const yaw = this.pose.yaw
    const view = step === 'court' || step === 'close' || step === 'edge' ? 0 :
      (step === 'throw' && !this.userBearing) || shaping(step) || (step === 'back' && old !== 'cross') ? windowSeat : yaw
    const to = setup(step, towards(yaw,view))
    if (to.turn && this.pose.turn < 0) to.turn = -1
    if (step === 'edge' && old === 'length') to.throat = this.pose.throat
    // From the snow we walk round the mouth and step backwards into
    // the same courtyard. Do not cut between the two backgrounds.
    if (this.pose.turn && to.travel === 0) {
      // See the repeated images from both ends without superimposing
      // different skies on a ray. Keep the stretched length all the way.
      const align = towards(yaw+Math.PI*this.pose.turn,to.yaw)
      this.move({ ...HOME, travel: 1, centre: 1, yaw: align, throat: to.throat },1.04,to)
    } else this.move(to, step === 'throw' ? 1.38 : 1.12)
    this.tell()
  }

  show() {
    this.grip = null
    if (this.motion && !this.seen && (shaping(this.step) || this.step === 'throw' || this.step === 'back')) {
      this.demoAfterMove = true
      return
    }
    const yaw = this.pose.yaw
    switch (this.step) {
      case 'walk': {
        const edge = (Math.floor(yaw / Math.PI) + .5) * Math.PI
        this.move({ ...HOME, yaw: edge, compare: 1 }, 1.54)
        break
      }
      case 'throw': this.toss(.64,.46,2.74); break
      case 'cross': this.move({ ...HOME, yaw, travel: 1, centre: 1 }, 1.6); break
      case 'back':
        this.move({ ...setup('back',towards(yaw,windowSeat)), turn: this.pose.turn < 0 ? -1 : 1 }, 1.52)
        break
      case 'size': case 'length': case 'edge': {
        const to = { ...(this.motion?.next ?? this.motion?.to ?? this.pose) }
        if (this.step === 'size') to.size = .687
        if (this.step === 'length') to.throat = 2.86
        if (this.step === 'edge') to.edge = .29
        this.seen = true
        this.move(to,1.37)
        break
      }
      case 'close':
        if (this.hold()) this.demonstration = .48
        break
    }
    this.tell()
  }

  private animate(dt: number) {
    const m = this.motion
    if (!m) return
    const previous = { ...this.pose }
    m.elapsed = Math.min(m.duration, m.elapsed + dt)
    const f = smooth(0, m.duration, m.elapsed)
    for (const key of Object.keys(HOME) as (keyof Pose)[]) this.pose[key] = lerp(m.from[key],m.to[key],f)
    this.checkView(previous)
    if (m.elapsed === m.duration) {
      this.motion = null
      this.pose = { ...m.to, yaw: wrap(m.to.yaw) }
      if (m.next) this.move({ ...m.next, yaw: wrap(m.next.yaw) }, 1.23)
      this.tell()
    }
  }

  tick(dt: number, calm = false) {
    const moving = this.moving
    this.animate(calm ? 2 : dt)
    if (calm && this.motion) this.animate(2)
    if (this.hand && this.lifted < 1) {
      this.lifted = calm ? 1 : Math.min(1,this.lifted+dt/.231)
    }
    if (this.pending && this.lifted >= 1) {
      if (this.shots.length === 4) this.shots.shift()
      this.shots.push(new Shot(this.pending))
      this.hand = this.pending = undefined
      this.lifted = 0
      this.tell()
    }
    const { latest, step } = this
    const back = step === 'back' || shaping(step) || step === 'close' || step === 'cross' && atPass(this.pose.travel)
    if (latest && moving) {
      const phase = Math.floor(latest.age * 5) + Math.floor(latest.returning * 5)
      const landed = latest.landed, thawing = latest.thawing, home = latest.homeAgain
      for (const s of this.shots) {
        if (calm && back) s.settle(s === latest)
        else s.advance(dt, s === latest && back, this.onCue)
      }
      if (phase !== Math.floor(latest.age * 5) + Math.floor(latest.returning * 5)
          || landed !== latest.landed || thawing !== latest.thawing || home !== latest.homeAgain) this.tell()
    }
    if (!this.motion && this.demoAfterMove) {
      this.demoAfterMove = false
      this.show()
    }
    if (!this.motion && this.released) this.drop()
    if (!this.motion && this.demonstration > 0) {
      this.demonstration = Math.max(0, this.demonstration - dt)
      if (!this.demonstration) this.drop()
    }
    if (this.end > 0 && !this.silent) {
      const before = this.end
      this.end = Math.min(finished,this.end + dt)
      this.pose.open = 1 - smooth(0,blackout,this.end)
      if (before < blackout && this.end >= blackout) this.onCue?.('close', .42, 0)
      if (Math.floor(before * 5) !== Math.floor(this.end * 5) || before < equation && this.end >= equation || this.silent) this.tell()
    }
    return moving
  }

  cast(): Cast {
    const cast: Cast = { bodies: [], snow: [], wet: [] }
    for (const s of this.shots) s.put(cast)
    const { pose, latest, width, height } = this
    if (pose.pitch > .01) {
      const visible = this.hand || !latest ? 1 : smooth(7.18,7.87,latest.age)
      const entrance = visible * smooth(.57,1,pose.pitch)
      if (entrance > .001) {
        const onFloor = resting(width,height)
        const view = frame(width,height,pose)
        const grip = this.hand ? mix(onFloor,this.hand,smooth(0,1,this.lifted)) : onFloor
        grip[0] -= (1-entrance)*.279
        const ball = inHand(grip,view.angle,smooth(0,.48,entrance))
        ball.spin += grip[0]/ball.radius + .43
        cast.bodies.push(ball)
        cast.wet.push(ball.p[0],ball.p[2],0,entrance*(1-this.lifted))
      }
    }
    return cast
  }

  private toss(x: number, y: number, speed: number) {
    const { width, height, pose } = this
    const v = frame(width,height,pose)
    const aim = { x: clamp(x,-1,1), y: clamp(y,-1,1), speed, angle: wrap(v.angle),
      hand: this.hand || hand(width,height) }
    this.hand = aim.hand
    this.pending = aim
    this.onFrame?.()
    this.tell()
  }

  hold() {
    if (this.step !== 'close' || this.end || this.holding) return false
    if (this.motion) (this.motion.next ?? this.motion.to).open = 1
    else this.pose.open = 1
    this.holding = true
    this.onFrame?.()
    this.tell()
    return true
  }

  drop() {
    if (!this.holding) return
    if (this.motion) { this.released = true; return }
    this.released = this.holding = false
    this.end = .0001
    this.demonstration = 0
    this.onCue?.('close',0,0)
    this.onFrame?.()
    this.tell()
  }

  press(x: number, y: number) {
    this.demoAfterMove = false
    const { pose, width, height } = this
    const view = frame(width,height,pose)
    const radius = Math.hypot(x-view.cx,height-y-view.cy)
    if (this.step === 'close' && (this.end || (!this.motion && radius > view.aperture+24))) return
    if (this.step === 'close' && !this.hold()) return
    this.grip = { x, y, px:x, py:y, yaw:pose.yaw, travel:pose.travel, turn:pose.turn,
      size:pose.size, throat:pose.throat, edge:pose.edge, radius, grab:false, throwing:false, moved:false }
    if (this.step === 'throw') {
      const ball = imageOf(inHand(resting(width,height),view.angle,1),view)
      this.grip.grab = !!ball && Math.hypot(x-ball.x,height-y-ball.y) <= Math.max(43,ball.radius + 24)
      this.grip.throwing = this.grip.grab || radius <= view.aperture * 1.06
      if (this.grip.grab) {
        this.lifted = 0
        this.hand = hand(width,height)
      }
      this.onFrame?.()
    }
  }

  drag(x: number, y: number, width: number, height: number) {
    const at = this.grip
    if (!at || this.pinch) return
    this.resize(width,height)
    const dx = x - at.x, dy = at.y - y
    if (Math.abs(dx)+Math.abs(dy)<3 && !at.moved) return
    at.moved = true
    at.px = x
    at.py = y
    if (this.step === 'court') {
      this.enter(Math.abs(dx) > Math.abs(dy) ? 'walk' : 'cross')
      this.grip = at
    }
    const view = frame(width,height,this.pose)
    const r = view.aperture
    if (this.step === 'walk' || this.step === 'throw' && !at.throwing) {
      this.orbit(at.yaw + dx / Math.min(width*.73,height*.92) * Math.PI)
    } else if (this.step === 'throw' && at.grab) {
      const grip = hand(width,height)
      this.lifted = Math.max(this.lifted,clamp(Math.hypot(dx,dy)/(.455*r)))
      const reach = 1.16/view.f * Math.min(1,.72*r/Math.hypot(dx,dy))
      grip[0] = clamp(grip[0]+dx*reach,-.8,.8)
      grip[1] = clamp(grip[1]+dy*reach,-.67,.62)
      this.hand = grip
      this.onFrame?.()
    } else if (this.step === 'cross') {
      this.push(at.travel + dy / Math.min(height*.53,400))
      // Rebase on the limit so reversing is immediately visible.
      at.y = y
      at.travel = this.pose.travel
    } else if (this.step === 'back') {
      const amount = -dx / Math.min(width*.69,height*.83)
      this.turn(at.turn + amount,at.yaw,at.turn)
    } else if (shaping(this.step)) {
      if (this.step === 'size') {
        const delta = Math.hypot(x-view.cx,height-y-view.cy) - at.radius
        this.reshape('size',at.size + delta * this.pose.size/r)
      }
      if (this.step === 'length') this.reshape('throat',at.throat - 2.69*dy/r)
      if (this.step === 'edge') this.reshape('edge',at.edge + .323*dx/r)
    }
  }

  scale(span: number) {
    if (this.step !== 'size') return
    if (!this.pinch) this.pinch = { size: this.pose.size, span: Math.max(span,1) }
    this.reshape('size',this.pinch.size * span/this.pinch.span)
  }

  release(cancelled = false) {
    const at = this.grip
    this.grip = null
    this.pinch = undefined
    if (!at) return
    if (this.step === 'close') this.drop()
    if (this.step === 'throw' && at.throwing && !cancelled) {
      const view = frame(this.width,this.height,this.pose)
      const dx = (at.px-view.cx)/view.aperture, dy = (this.height-at.py-view.cy)/view.aperture
      const reach = Math.hypot(at.px-at.x, at.py-at.y) / view.aperture
      if (at.grab && !at.moved) this.toss(.64,.46,2.74)
      else this.toss(dx,dy,clamp(2.44+reach*.367,2.44,3.66))
    }
    if (!this.pending) { this.hand = undefined; this.lifted = 0 }
    this.tell()
  }

  private orbit(yaw: number) {
    this.userBearing = true
    const previous = { ...this.pose }
    this.pose.yaw = yaw
    if (this.motion) this.motion.from.yaw = this.motion.to.yaw = yaw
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

  private turn(turn: number, yaw: number, start: number) {
    this.motion = null
    const a = clamp(turn,-1,1)
    const target = towards(yaw,windowSeat)
    const progress = smooth(Math.abs(start),1.00001,Math.abs(a))
    this.pose = { ...setup('back',lerp(yaw,target,progress)), turn:a }
    this.onFrame?.()
  }

  private reshape(key: 'size' | 'throat' | 'edge', n: number) {
    const [lo, hi] = limits[key]
    const value = clamp(n,lo,hi)
    if (value !== this.pose[key] && (value === lo || value === hi)) this.onCue?.('limit', .66, 0)
    this.pose[key] = value
    // A gesture supersedes only the parameter it touches. An in-flight
    // camera move must not jump to its destination when a finger lands.
    if (this.motion) {
      this.motion.from[key] = this.motion.to[key] = this.pose[key]
      if (this.motion.next) this.motion.next[key] = this.pose[key]
    }
    this.seen = true
    this.onFrame?.()
  }

  nudge(delta: number) {
    if (this.step === 'court') this.enter('cross')
    const p = this.pose
    if (this.step === 'walk') this.orbit(p.yaw + delta * Math.PI)
    if (this.step === 'throw') this.toss(delta > 0 ? .58 : -.58,.29,2.67)
    if (this.step === 'cross') this.push(p.travel + delta)
    if (this.step === 'back') this.turn(p.turn+delta*(p.turn<0?-1:1),p.yaw,p.turn)
    if (this.step === 'size') this.reshape('size',p.size+delta)
    if (this.step === 'length') this.reshape('throat',p.throat+delta*4.63)
    if (this.step === 'edge') this.reshape('edge',p.edge+delta*.61)
    this.tell()
  }
}
