import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { AXLE, FRONT } from './experiments'
import { Undercarriage, TOP_Y, DOWN_Y, SIDE_Z } from './wheels'
import { Lens, type Screen } from './camera'
import { discard, type Point } from './geometry'
import { Seat, Spring, Streak } from './indicators'
import { haloMaterial, Light } from './light'
import { CIRCLE, CREST, DROP, HILL_END, mix, RISE, smooth, VALLEY, type Rail } from './model'
import { Park } from './park'
import { POSTS } from './line'
import { loopView, type Ride } from './ride'
import { pennant, shoreline } from './shore'
import { sky } from './sunset'
import { leadIn, loopSupports, onRail, rails, trestles } from './track'
import { Coaches, TrainMesh, GAUGE } from './train'

export type Marks = {
  car: Screen
  second: Screen
  left: Screen
  right: Screen
  loop: Screen
  opposite: Screen
  peak: Screen
  handle: Screen
  contacts: Screen[]
  pins: Screen[]
}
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
  private axle
  private illustration?: { train: TrainMesh; seat: Seat }
  private streak = new Streak()
  private flag
  private flag2
  private height = 0
  private radius = 0
  private park?: Park
  private lastRoute?: object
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
    this.axle = new Undercarriage(mat)
    this.coast.add(this.axle.group)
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
    return { pair, shape: ride.shape, last: ride.droplet.train.s, from: 0, onTop: false }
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
    if (ride.park && !this.park) {
      this.park = new Park(light.material, glow, this.fleet, this.closeFleet)
      world.add(this.park.group)
    }
    if (this.park) {
      this.park.group.visible = ride.park
      if (ride.park) this.park.update(ride, lens)
    }
    const c = ride.circuit
    const night =
      page === 'ride' ? 0.2 + 0.8 * smooth((c.train.s / c.route.station - 0.236) / 0.771) : page === 'build' ? c.light * 0.49 : 0
    sky.uniforms.night.value = glow.uniforms.night.value = night
    sky.uniforms.festival.value = glow.uniforms.festival.value =
      page === 'build' ? c.light : page === 'ride' ? 0.32 + 0.68 * smooth(c.train.s / c.route.station + 0.105) : -1
    const atLoops = loopView(page),
      x = lens.position[0]
    const joint = lens.screen([HILL_END, VALLEY, 0])
    this.coast.visible = !ride.park && (x < 146 || (x < 191 && joint.x >= -6))
    const spring = page === 'spring',
      wheels = page === 'wheels',
      crown = page === 'top'
    // In both high, nearly horizontal cutaways the lower edge of the
    // frame clears the headland. Keep the distant sailboats and sea.
    const highDetail = (wheels || crown) && !lens.transition && lens.eye.position.y > 15
    this.sea.land.visible = !highDetail
    const near = !ride.park && lens.focus > 0.56 && x < 30
    const study = (spring || crown) && lens.focus > 0.45
    if (study && !this.illustration) {
      const train = new TrainMesh(new Coaches(true, true), light.material, glow),
        seat = new Seat(light.material)
      train.lead.add(seat.group)
      this.world.add(train.group)
      this.illustration = { train, seat }
    }
    if (this.illustration) {
      const { train: cut, seat } = this.illustration
      cut.group.visible = study
      if (study) {
        const g = crown ? ride.weight : ride.riderLoad
        const travel = crown ? ride.droplet.rail.end * 0.5 - FRONT : train.s
        const h = seat.set(g, crown ? smooth(ride.fall) : smooth(-g * 2))
        cut.group.position.x = crown ? DROP : 0
        cut.position(crown ? ride.droplet.rail : course.rail, travel, {
          speed: crown ? ride.crownSpeed : train.v,
          time: ride.time,
          height: h,
        })
      }
    }
    const wheelS = train.s + FRONT + AXLE
    const assembly = this.axle.group
    assembly.visible = wheels && lens.focus > 0.54
    if (assembly.visible) {
      const p = course.rail.at(wheelS)
      assembly.position.set(...onRail(course.rail, wheelS, ride.axle.gap, GAUGE))
      assembly.rotation.z = p.angle
      this.axle.update(ride.axle.off, wheelS)
    }
    if (this.coast.visible) {
      const { rail } = course
      this.lift.visible = !near
      this.chain.visible = near
      if (near) this.chain.runChain?.(train.s)
      const showHill = !near
      if (showHill && (this.height !== course.height || this.radius !== course.radius)) {
        clear(this.farHill)
        this.farHill.add(
          rails(rail, course.valley, course.finish, light.material, glow),
          trestles(rail, course.valley, course.finish, light.material),
        )
        this.flag2.mast.position.set(88, course.height - 0.41, -1)
        this.height = course.height
        this.radius = course.radius
      }
      this.farHill.visible = showHill
      this.flag2.mast.visible = showHill && !spring && !wheels
      this.train.group.visible = !near && !study && !assembly.visible
      this.closeTrain.group.visible = near
      const active = near ? this.closeTrain : this.train
      if (active.group.visible) active.position(rail, train.s, { speed: ride.climbing ? 3 : train.v, time: ride.time })
      this.streak.mesh.visible = page === 'drop'
      if (page === 'drop') this.streak.set(rail, train)
      this.flag.wave(ride.time)
      if (showHill) this.flag2.wave(ride.time + 3)
    }
    const showEntrance = !(wheels && highDetail) && !ride.park && (x > 74 || (x > 35 && joint.x > 0 && joint.x < lens.w + 6))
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

      loops.pair.forEach(({ group, spring, car }, i) => {
        group.visible = !ride.park && (i ? x > 104 : showEntrance)
        if (!group.visible) return
        const result = i === 0 ? ride.circle : ride.droplet
        car.group.visible = !study || !i
        if (car.group.visible) car.position(result.rail, i ? travel : result.train.s, { speed: result.train.v, time: ride.time })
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
    if (ride.park && this.lastRoute !== c.route) {
      this.shadowStamp = ''
      this.lastRoute = c.route
    }
    const stamp = [
      ride.park ? c.train.s : 0,
      ride.park && lens.focus > 0.41,
      movingLift,
      near,
      atLoops,
      this.coast.visible,
      showEntrance,
      x > 104,
      lens.transition && page === 'top' ? lens.progress : 0,
      course.height,
      course.radius,
      train.s,
      page,
      ride.shape,
      ride.circle.train.s,
      ride.droplet.train.s,
      study,
      assembly.visible,
      ride.axle.off,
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
      const detail = study || assembly.visible
      if (ride.park) {
        const close = lens.focus > 0.415
        this.park?.castShadows(ride, () =>
          light.shadow(gl, world, close ? [c.route.rail.at(c.train.s).x + 30, 15, 0] : [103, 17, 0], close ? 154 : 334),
        )
      } else
        light.shadow(
          gl,
          world,
          detail ? lens.position : atLoops ? [(CIRCLE + DROP) / 2, 13, 0] : near ? [-6, 30, 0] : [43, 18, 0],
          detail ? (wheels ? 3.75 : 11) : atLoops ? 63 : near ? 25 : 189,
        )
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
      pins: ride.park ? c.route.heights.map((v, i) => mark([POSTS[i], v, 0])) : [],
      handle: mark(onRail(course.rail, train.s + FRONT + 1.03, -0.055, 0.942)),
      contacts: assembly.visible
        ? [
            [0, TOP_Y, 0.052],
            [0.207, 0, SIDE_Z],
            [0, DOWN_Y, 0.053],
          ].map((p) => mark(assembly.localToWorld(new T.Vector3(...p)).toArray()))
        : [],
    }
    film({ ride, lens, marks: this.marks, gl, world, frame: this.frame++, delta: dt })
  }
  capture(ride: Ride) {
    const { gl, lens, glow, sky } = this
    this.draw(ride, 0)
    const camera = lens.postcard(ride)
    const take = () => gl.domElement.toDataURL('image/jpeg', 0.91)
    if (camera === lens.eye) return take()
    const render = (eye: T.PerspectiveCamera) => {
      sky.update(eye)
      glow.uniforms.scale.value = gl.domElement.height * eye.projectionMatrix.elements[5] * 0.5
      gl.render(this.world, eye)
    }
    try {
      render(camera)
      return take()
    } finally {
      render(lens.eye)
    }
  }
  dispose() {
    discard(this.world)
    this.fleet.dispose()
    this.closeFleet.dispose()
    this.glow.dispose()
    this.streak.material.dispose()
    this.park?.dispose()
    this.light.dispose()
    this.sky.dispose()
    this.gl.dispose()
  }
}
