import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { Lens, type Screen } from './camera'
import { discard, type Point } from './geometry'
import { Seat, Spring, Streak } from './indicators'
import { haloMaterial, Light } from './light'
import { CIRCLE, CREST, DROP, HILL_END, mix, RISE, smooth, VALLEY, type Rail } from './model'
import { loopView, type Ride } from './ride'
import { pennant, shoreline } from './shore'
import { sky } from './sunset'
import { leadIn, loopSupports, onRail, rails, trestles } from './track'
import { Coaches, TrainMesh } from './train'

export type Marks = { car: Screen; second: Screen; left: Screen; right: Screen; loop: Screen; opposite: Screen; peak: Screen }
function clear(group: T.Group) {
  discard(group)
  group.clear()
}

export class Scene {
  readonly lens = new Lens()
  private world = new T.Scene()
  private gl: T.WebGLRenderer
  private sky
  private light: Light
  private glow = haloMaterial()
  private sea
  private coast = new T.Group()
  private lift = new T.Group()
  private chain: ReturnType<typeof rails>
  private farHill = new T.Group()
  private fleet: Coaches
  private closeFleet: Coaches
  private train
  private closeTrain
  private streak = new Streak()
  private flag
  private flag2
  private height = 0
  private loops: ReturnType<Scene['makeLoops']> | null = null
  private shadowStamp = ''
  private motionDpr = 1
  private stillDpr = 1
  private drawDpr = 1
  private sampleSeconds = 0
  private sampleFrames = 0
  private reduced = false
  private frame = 0
  marks!: Marks
  constructor(canvas: HTMLCanvasElement, ride: Ride) {
    const gl = (this.gl = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      stencil: false,
    }))
    gl.info.autoReset = false
    this.sky = sky(gl)
    this.light = new Light(this.sky, window.innerWidth > 800 ? 2048 : 1536)
    const mat = this.light.material,
      rail = ride.course.rail
    this.lens.eye.layers.enable(1)
    this.sea = shoreline(mat, this.glow)
    this.fleet = new Coaches(false)
    this.closeFleet = new Coaches(true)
    this.train = new TrainMesh(this.fleet, mat, this.glow)
    this.closeTrain = new TrainMesh(this.closeFleet, mat, this.glow)
    this.flag = pennant(mat, 1.08)
    this.flag.mast.position.set(0.61, CREST - 0.32, -1.05)
    this.flag2 = pennant(mat, 1.17)
    const joint = -23.4
    this.chain = rails(rail, joint, 0, mat, this.glow, true)
    this.lift.add(rails(rail, joint, 0, mat, this.glow))
    this.coast.add(
      rails(rail, rail.start, joint, mat, this.glow),
      this.lift,
      this.chain,
      trestles(rail, rail.start, ride.course.valley, mat, true),
      rails(rail, 0, ride.course.valley, mat, this.glow),
      this.farHill,
      this.train.group,
      this.closeTrain.group,
      this.flag.mast,
      this.flag2.mast,
      this.streak.mesh,
    )
    this.world.add(this.sky.picture, this.sea.group, this.coast)
  }

  private buildRing(group: T.Group, rail: Rail) {
    const mat = this.light.material
    clear(group)
    // Both projections share a horizontal tangent. The first exit feeds straight into
    // the second entrance, even as the latter slides away during a pinch.
    const start = leadIn(rail)
    const end = rail.end + (rail.side === 1 ? 0 : 62)
    group.add(rails(rail, start, end, mat, this.glow), loopSupports(rail, start, end, mat))
  }
  private makeLoops(ride: Ride) {
    const mat = this.light.material
    const pair = [CIRCLE, DROP].map((x, i) => {
      const group = new T.Group(),
        track = new T.Group(),
        spring = new Spring(mat)
      const car = new TrainMesh(this.fleet, mat, this.glow)
      group.position.x = x
      group.add(track, spring.group, car.group)
      this.buildRing(track, i ? ride.droplet.rail : ride.circle.rail)
      this.world.add(group)
      return { group, spring, car, track }
    })
    const seat = new Seat(mat)
    const detail = new TrainMesh(this.closeFleet, mat, this.glow)
    seat.group.position.y = VALLEY + RISE
    pair[1].group.add(detail.group, seat.group)
    return { pair, seat, detail, shape: ride.shape, last: ride.droplet.train.s, from: 0, onTop: false }
  }
  resize(w: number, h: number) {
    const ratio = window.devicePixelRatio || 1
    this.motionDpr = Math.min(ratio, 2, Math.max(1, Math.sqrt(1.6e6 / (w * h))))
    this.stillDpr = Math.min(Math.max(1.5, ratio), 2, Math.max(1, Math.sqrt(3e6 / (w * h))))
    this.lens.w = w
    this.lens.h = h
    this.reduced = false
    this.sampleFrames = this.sampleSeconds = 0
    this.drawDpr = this.motionDpr
    this.gl.setDrawingBufferSize(w, h, this.drawDpr)
  }

  private resolution(still: boolean, dt: number) {
    const { gl, lens } = this
    // The film recorder can supply a higher resolution for cover photographs.
    if (gl.getPixelRatio() !== this.drawDpr) return
    if (still) {
      this.reduced = false
      this.sampleFrames = this.sampleSeconds = 0
    } else if (!this.reduced && dt > 0) {
      this.sampleSeconds += dt
      if (++this.sampleFrames === 12) {
        // Change resolution at most once on a run. Keep the native pixel grid for
        // short spikes, then supersample the very last frame after motion stops.
        this.reduced = this.sampleSeconds > 12 / (lens.upright || lens.low ? 48 : 58)
        this.sampleFrames = this.sampleSeconds = 0
      }
    }
    const target = still ? this.stillDpr : this.motionDpr * (this.reduced ? 0.82 : 1)
    if (this.drawDpr !== target) {
      this.drawDpr = target
      gl.setDrawingBufferSize(lens.w, lens.h, target)
    }
  }

  draw(ride: Ride, dt: number, settled = true) {
    const { gl, lens, world, sky, light, glow } = this,
      { course, train, page } = ride
    lens.update(ride, dt)
    this.resolution(settled && !lens.transition, dt)
    const atLoops = loopView(page),
      x = lens.position[0]
    const joint = lens.screen([HILL_END, VALLEY, 0])
    this.coast.visible = x < 146 || (x < 191 && joint.x >= -6)
    const near = lens.focus > 0.56 && x < 30
    if (this.coast.visible) {
      const { rail } = course
      this.lift.visible = !near
      this.chain.visible = near
      if (near) this.chain.runChain?.(train.s)
      const showHill = !near
      if (showHill && this.height !== course.height) {
        clear(this.farHill)
        this.farHill.add(
          rails(rail, course.valley, course.finish, light.material, glow),
          trestles(rail, course.valley, course.finish, light.material),
        )
        this.flag2.mast.position.set(88, course.height - 0.41, -1)
        this.height = course.height
      }
      this.farHill.visible = showHill
      this.flag2.mast.visible = showHill
      this.train.group.visible = !near
      this.closeTrain.group.visible = near
      const active = near ? this.closeTrain : this.train
      active.position(rail, train.s)
      this.streak.mesh.visible = page === 'drop'
      if (page === 'drop') this.streak.set(rail, train)
      this.flag.wave(ride.time)
      if (showHill) this.flag2.wave(ride.time + 3)
    }
    const showEntrance = x > 74 || (x > 35 && joint.x > 0 && joint.x < lens.w + 6)
    if ((atLoops || showEntrance) && !this.loops) this.loops = this.makeLoops(ride)
    if (this.loops) {
      const loops = this.loops
      if (atLoops && loops.shape !== ride.shape) {
        this.buildRing(loops.pair[1].track, ride.droplet.rail)
        loops.shape = ride.shape
      }
      const inspect = page === 'top'
      if (inspect !== loops.onTop) {
        loops.from = loops.last
        loops.onTop = inspect
      }
      const travel = (loops.last =
        inspect || (loops.from > 0 && lens.transition && page === 'loops')
          ? mix(loops.from, ride.droplet.train.s, smooth(lens.progress / 0.88))
          : ride.droplet.train.s)
      loops.detail.group.visible = inspect && lens.focus > 0.33
      loops.seat.group.visible = inspect && lens.progress > 0.86
      if (inspect) {
        loops.seat.set(ride.weight, smooth(ride.fall))
        loops.detail.position(ride.droplet.rail, travel)
      }
      loops.pair.forEach(({ group, spring, car }, i) => {
        group.visible = i ? x > 104 : showEntrance
        if (!group.visible) return
        const result = i === 0 ? ride.circle : ride.droplet
        car.group.visible = !loops.detail.group.visible || !i
        if (car.group.visible) car.position(result.rail, i ? travel : result.train.s)
        spring.group.visible = page === 'loops'
        spring.set(ride.reading(result))
      })
    }
    this.sea.move(ride.time)
    sky.update(lens.eye)
    sky.uniforms.seconds.value = ride.time
    sky.uniforms.focus.value = lens.focus
    glow.uniforms.scale.value = gl.domElement.height * lens.eye.projectionMatrix.elements[5] * 0.5
    const movingLift = near && (ride.climbing || gl.domElement.dataset.active === 'lift')
    const stamp = [
      movingLift,
      near,
      atLoops,
      this.coast.visible,
      showEntrance,
      x > 104,
      lens.transition && page === 'top' ? lens.progress : 0,
      course.height,
      train.s,
      page,
      ride.shape,
      ride.circle.train.s,
      ride.droplet.train.s,
      this.loops?.seat.group.visible,
    ].join('/')
    gl.info.reset()
    if (stamp !== this.shadowStamp) {
      // During the haul only the silhouette is needed by the light. The camera
      // still sees the full bogies, trim and stitching, even while dragging.
      if (movingLift) {
        this.train.position(course.rail, train.s)
        this.train.group.visible = true
        this.closeTrain.group.visible = false
      }
      light.shadow(gl, world, atLoops ? [(CIRCLE + DROP) / 2, 13, 0] : near ? [-6, 30, 0] : [43, 18, 0], atLoops ? 63 : near ? 25 : 189)
      if (movingLift) {
        this.train.group.visible = false
        this.closeTrain.group.visible = true
      }
      this.shadowStamp = stamp
    }
    gl.render(world, lens.eye)
    const apex = VALLEY + RISE,
      side = ride.droplet.rail
    const peak = onRail(side, side.end / 2, 1)
    peak[0] += DROP
    // At the widest point the tangent is vertical. Solve θ(u)=π/2 on the half-loop.
    const u = 1 / (Math.hypot(1, ride.shape) + 1 - ride.shape)
    const edge = onRail(side, side.end * 0.5 * u, -0.62)
    const other = onRail(side, side.end * (1 - 0.5 * u), -0.62)
    edge[0] += DROP
    other[0] += DROP
    const mark = (p: Point) => lens.screen(p)
    this.marks = {
      car: mark(onRail(course.rail, train.s + 3.675, 1, 0.32)),
      second: mark([88.69, course.height + 4.79, -1]),
      left: mark([CIRCLE, apex + 2.15, 0]),
      right: mark([DROP, apex + 2.15, 0]),
      loop: mark(edge),
      opposite: mark(other),
      peak: mark(peak),
    }
    film({ ride, lens, marks: this.marks, gl, world, frame: this.frame++, delta: dt })
  }
  capture(ride: Ride) {
    this.draw(ride, 0)
    return this.gl.domElement.toDataURL('image/jpeg', 0.9)
  }
  dispose() {
    discard(this.world)
    this.fleet.dispose()
    this.closeFleet.dispose()
    this.glow.dispose()
    this.streak.material.dispose()
    this.light.dispose()
    this.sky.dispose()
    this.gl.dispose()
  }
}
